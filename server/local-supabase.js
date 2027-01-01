// Local/test host for the Supabase client without any Supabase credentials.
//
// A real `@supabase/supabase-js` client is pointed at a tiny in-process HTTP server that
// implements the subset of PostgREST the app uses (select / insert / update / delete / upsert /
// maybeSingle / count / order / in / eq / neq / is / ilike / limit / rpc) on top of PGlite — an
// in-memory build of PostgreSQL. Tests and `npm run seed` therefore exercise the real SQL
// migration (tables, constraints, RPC functions, cascade deletes) end to end.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { PGlite } from '@electric-sql/pglite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, '..', 'supabase', 'migrations');
const migrationFiles = () => fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();

const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

/** PostgREST-style value: `eq.5`, `in.(1,2)`, `is.null`, `ilike.*abc*`… → SQL comparison. */
function comparison(column, raw) {
  const col = quoteIdent(column);
  const text = String(raw);
  const dot = text.indexOf('.');
  const op = dot < 0 ? 'eq' : text.slice(0, dot);
  // PostgREST reads filter operands via URLSearchParams: `+` becomes a space, other escapes are
  // decoded (so `\b`/`\d` arrivals from unencoded backslashes are normalised the same way).
  const value = (dot < 0 ? text : text.slice(dot + 1)).replace(/\+/g, ' ');
  switch (op) {
    case 'eq': return { sql: `${col} = $1`, value };
    case 'neq': return { sql: `${col} <> $1`, value };
    case 'gt': return { sql: `${col} > $1`, value };
    case 'gte': return { sql: `${col} >= $1`, value };
    case 'lt': return { sql: `${col} < $1`, value };
    case 'lte': return { sql: `${col} <= $1`, value };
    case 'is': return { sql: value.toLowerCase() === 'null' ? `${col} is null` : `${col} is $1`, value: value.toLowerCase() === 'null' ? undefined : value };
    case 'in': {
      const m = /^\((.*)\)$/s.exec(value);
      const items = (m ? m[1] : '').split(',').map((v) => v.trim()).filter(Boolean).map((v) => v.replace(/^"(.*)"$/, '$1'));
      if (!items.length) return { sql: 'false' };
      return { sql: `${col} = any($1::text[])`, value: items };
    }
    case 'like':
    case 'ilike': {
      // PostgREST uses `*` as the LIKE wildcard; everything else is passed through untouched.
      return { sql: `${col} ${op === 'ilike' ? 'ilike' : 'like'} $1`, value: value.replace(/\*/g, '%') };
    }
    default: throw new Error(`operator ${op} not supported by the test host`);
  }
}

function buildWhere(params) {
  const clauses = [];
  const values = [];
  for (const [key, list] of params.raw.entries()) {
    for (const raw of list) {
      if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict', 'single', 'head'].includes(key)) continue;
      if (key.startsWith('and(') || key.startsWith('or(')) continue;
      const { sql, value } = comparison(key, raw);
      if (!sql) continue;
      if (value === undefined) { clauses.push(sql); continue; }
      values.push(value);
      clauses.push(sql.replace('$1', `$${values.length}`));
    }
  }
  return { sql: clauses.length ? `where ${clauses.join(' and ')}` : '', values };
}

function buildOrder(order) {
  if (!order) return '';
  const parts = order.split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
    const [col, dir, nulls] = p.split('.');
    // supabase-js sends `nullsfirst` / `nullslast` (PostgREST v11+) as a third order segment.
    const nullsPart = nulls === 'nullsfirst' ? ' nulls first' : nulls === 'nullslast' ? ' nulls last' : '';
    return `${quoteIdent(col)} ${dir === 'desc' ? 'desc' : 'asc'}${nullsPart}`;
  });
  return parts.length ? `order by ${parts.join(', ')}` : '';
}

// Supabase/PostgREST reads json/jsonb RPC arguments into the function's declared parameter types
// (a timestamptz from an ISO string, text[] from a JSON array) before calling it. Mirror that:
// send those as plain text and cast the placeholder (`$1::timestamptz`, `$1::text[]`).
const ARG_TYPES = {
  p_last_verified_at: 'timestamptz',
  p_created_at: 'timestamptz',
  p_updated_at: 'timestamptz',
  p_at: 'timestamptz',
  p_tags: 'text[]',
  p_names: 'text[]',
  p_todos: 'jsonb',
  p_at: 'timestamptz',
};
function normalizeRpcValue(_fn, key, value) {
  const type = ARG_TYPES[key];
  if (value === null || value === undefined) return { value: null, cast: null };
  if (type === 'jsonb') {
    return { value: JSON.stringify(value), cast: 'jsonb' };
  }
  if (type === 'text[]') {
    const list = Array.isArray(value) ? value.map((v) => String(v ?? '')) : [String(value)];
    return { value: `{${list.map((v) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')}}`, cast: 'text[]' };
  }
  if (type) return { value: String(value), cast: type };
  return { value: normalizeValue(value), cast: null };
}

function normalizeValue(value) {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (value && typeof value === 'object') return JSON.stringify(value);
  return value;
}

function errorBody(err) {
  return {
    message: err?.message ?? String(err),
    code: err?.code ?? null,
    details: err?.detail ?? null,
    hint: err?.hint ?? null,
  };
}

/**
 * In-process PostgREST-compatible host backed by PGlite with the real migration applied.
 * @param {{ loadMigration?: boolean, dataDir?: string }} [opts]
 */
export async function startLocalSupabase({ loadMigration = true, dataDir } = {}) {
  const pg = dataDir ? new PGlite(dataDir) : new PGlite();
  if (loadMigration) {
    for (const file of migrationFiles()) {
      await pg.exec(fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    }
  }
  // Match PostgREST's UTC output so ISO strings round-trip the same way as on Supabase.
  await pg.exec("set time zone 'UTC';");

  async function exec(request) {
    const method = request.method.toUpperCase();
    const table = request.table;
    if (request.fn) return rpc(request);
    const cols = request.select === '*' || !request.select ? '*' : request.select.split(',').map((c) => quoteIdent(c.trim())).join(', ');
    const where = buildWhere(request.filters);
    const values = [...where.values];
    const push = (v) => { values.push(normalizeValue(v)); return `$${values.length}`; };

    if (method === 'GET' || method === 'HEAD') {
      if (request.head) {
        const countSql = `select count(*)::int as count from public.${quoteIdent(table)} ${where.sql}`;
        const res = await pg.query(countSql, values);
        return { status: 200, body: null, count: res.rows[0]?.count ?? 0 };
      }
      const sql = `select ${cols} from public.${quoteIdent(table)} ${where.sql} ${buildOrder(request.order)} ${request.limit ? `limit ${Number(request.limit)}` : ''}`;
      const res = await pg.query(sql, values);
      return { status: 200, rows: res.rows };
    }

    if (method === 'POST') {
      const rows = Array.isArray(request.body) ? request.body : [request.body];
      if (!rows.length) return { status: 201, rows: [] };
      const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
      const tuples = rows.map((row) => `(${keys.map((k) => push(row[k] ?? null)).join(', ')})`).join(', ');
      let sql = `insert into public.${quoteIdent(table)} (${keys.map(quoteIdent).join(', ')}) values ${tuples}`;
      if (request.onConflict) {
        const conflictKeys = request.onConflict.split(',').map((c) => c.trim());
        const updatable = keys.filter((k) => !conflictKeys.includes(k));
        const action = request.ignoreDuplicates
          ? 'do nothing'
          : (updatable.length ? `do update set ${updatable.map((k) => `${quoteIdent(k)} = excluded.${quoteIdent(k)}`).join(', ')}` : 'do nothing');
        sql += ` on conflict (${conflictKeys.map(quoteIdent).join(', ')}) ${action}`;
      }
      sql += ` returning ${cols}`;
      const res = await pg.query(sql, values);
      return { status: 201, rows: res.rows };
    }

    if (method === 'PATCH') {
      const keys = Object.keys(request.body ?? {});
      if (!keys.length) return { status: 200, rows: [] };
      const sets = keys.map((k) => `${quoteIdent(k)} = ${push(request.body[k])}`).join(', ');
      const sql = `update public.${quoteIdent(table)} set ${sets} ${where.sql} returning ${cols}`;
      const res = await pg.query(sql, values);
      return { status: 200, rows: res.rows };
    }

    if (method === 'DELETE') {
      const sql = `delete from public.${quoteIdent(table)} ${where.sql} returning ${cols}`;
      const res = await pg.query(sql, values);
      return { status: 200, rows: res.rows };
    }
    throw new Error(`method ${method} not supported by the test host`);
  }

  async function rpc(request) {
    const args = request.body ?? {};
    // Only pass the arguments the function actually declares: PostgREST looks up overloads by
    // argument names, so an extra key (e.g. p_kind) would fail to resolve on an older signature.
    const decl = await pg.query(
      "select p.proname, pg_get_function_arguments(p.oid) as args from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1",
      [request.fn],
    );
    const declared = new Set();
    for (const row of decl.rows) {
      for (const part of String(row.args).split(',')) {
        const name = part.trim().replace(/^(in|out|inout|variadic)\s+/i, '').split(/\s+/)[0];
        if (name) declared.add(name);
      }
    }
    const keys = Object.keys(args).filter((k) => !declared.size || declared.has(k));
    if (!keys.length) {
      const res = await pg.query(`select * from public.${quoteIdent(request.fn)}()`);
      return { status: 200, data: res.rows };
    }
    const values = keys.map((k) => normalizeRpcValue(request.fn, k, args[k]));
    const params = keys
      .map((k, i) => `${quoteIdent(k)} => $${i + 1}${values[i].cast ? `::${values[i].cast}` : ''}`)
      .join(', ');
    const res = await pg.query(`select * from public.${quoteIdent(request.fn)}(${params})`, values.map((v) => v.value));
    // Scalar-returning functions (`returns integer`, `returns timestamptz`) come back as one column named after the function.
    if (res.fields?.length === 1 && res.fields[0].name === request.fn) {
      return { status: 200, data: res.rows.length ? res.rows[0]?.[request.fn] ?? null : null };
    }
    return { status: 200, data: res.rows };
  }

  let lastQuery = null;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    // PostgREST decodes query values exactly once. Node's URLSearchParams already gives us the
    // decoded value, so rebuild the raw value from the percent-encoded query string (otherwise a
    // location like `C:\Data\file.xlsx` arrives with the backslashes stripped as escape chars).
    const rawSearch = new Map();
    for (const part of url.search.slice(1).split('&')) {
      if (!part) continue;
      const eq = part.indexOf('=');
      const k = eq < 0 ? part : part.slice(0, eq);
      const v = eq < 0 ? '' : part.slice(eq + 1);
      if (!rawSearch.has(k)) rawSearch.set(k, []);
      rawSearch.get(k).push(decodeURIComponent(v.replace(/\+/g, ' ')));
    }
    const params = {
      raw: rawSearch,
      get: (k) => (rawSearch.has(k) ? rawSearch.get(k)[0] : null),
      has: (k) => rawSearch.has(k),
    };
    const parts = url.pathname.split('/').filter(Boolean); // ["rest", "v1", ...]
    const isRpc = parts[2] === 'rpc';
    const table = isRpc ? null : parts.slice(2).join('/');
    const select = params.get('select');
    const rawBody = await new Promise((resolve) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    });
    const parsedBody = rawBody ? JSON.parse(rawBody) : null;
    lastQuery = { method: req.method, path: url.pathname, search: url.search, body: parsedBody };
    const request = {
      method: req.method,
      table,
      fn: isRpc ? parts[3] : null,
      select: select ?? '*',
      filters: params,
      order: params.get('order'),
      limit: params.get('limit'),
      head: req.method === 'HEAD' || params.has('head'),
      onConflict: params.get('on_conflict') ?? (req.headers['x-upsert'] === 'true' ? 'id' : null),
      ignoreDuplicates: (req.headers.prefer ?? '').includes('resolution=ignore-duplicates'),
      body: parsedBody,
    };
    const wantsObject = (req.headers.accept ?? '').includes('application/vnd.pgrst.object+json');
    try {
      const out = await exec(request);
      if (out.rows !== undefined) {
        if (wantsObject) {
          if (out.rows.length === 1) return send(res, 200, out.rows[0]);
          return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `Results contain ${out.rows.length} rows` });
        }
        return send(res, out.status, out.rows, false, out.count);
      }
      return send(res, out.status, out.data ?? (out.body ?? (out.data === null ? null : undefined)));
    } catch (err) {
      return send(res, 400, errorBody(err));
    }
  });

  function send(res, status, payload, _isError = false, count) {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('content-profile', 'public');
    res.setHeader('content-range', `0-0/${count !== undefined ? count : (status === 201 || (status === 200 && status !== 204) ? (Array.isArray(payload) ? payload.length : 0) : '*')}`);
    if (status === 204 || payload === undefined) { res.end(); return; }
    res.end(JSON.stringify(payload));
  }

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}`;

  return {
    url,
    pg,
    serviceRoleKey: 'local-test-service-role-key',
    get lastQuery() { return lastQuery; },
    async close() {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
      await pg.close();
    },
  };
}

export const createLocalSupabase = startLocalSupabase;

/** A real supabase-js client connected to the local PostgREST-compatible host. */
export function clientFor(host) {
  return createClient(host.url, host.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
