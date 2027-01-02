// API contract tests for the Express server (node:test, real HTTP).
// The database is the real Postgres schema from supabase/migrations/001_sheetfinder.sql running in
// PGlite behind a small PostgREST-compatible host; the API talks to it through the real
// @supabase/supabase-js client. File existence checks and the launcher are stubbed so tests behave
// identically on any machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import { startLocalSupabase, clientFor } from '../server/local-supabase.js';
import { createRepo } from '../server/repo.js';
import { verifyAll } from '../server/verify.js';

const NOW = '2026-12-29T10:00:00.000Z';
const WS_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const WS_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const LINK_GS = 'https://docs.google.com/spreadsheets/d/TestSheet1234567890/edit';
const DRIVE_FILE = 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view?usp=sharing';
const LINK_ONE = 'https://onedrive.live.com/x/Produksi/produksi-bulanan.xlsx';
const LINK_OTHER = 'https://example.com/files/budget.xlsx';

/** Spins up the real app against a fresh PGlite database with fake filesystem checks + a recording launcher. */
async function makeTestApp(t, { existing = [], slow = [], launchOk = true, verifyOptions = {}, verifyLocal = true, readLocalContent = null, readOnlineContent = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sheetfinder-test-'));
  const existingKeys = new Set(existing.map((p) => p.toLowerCase()));
  const slowKeys = new Set(slow.map((p) => p.toLowerCase()));
  const calls = { launched: [], revealed: [] };
  const state = { launchOk, launchMessage: undefined, revealOk: true };

  const host = await startLocalSupabase();
  const supabase = clientFor(host);
  const fakeExistsSync = (p) => /^[A-Za-z]:\\$/.test(p) || existingKeys.has(String(p).toLowerCase()) || fs.existsSync(p);
  const fakeStat = (p) => {
    const key = String(p).toLowerCase();
    if (slowKeys.has(key)) return new Promise(() => {});
    if (existingKeys.has(key)) return Promise.resolve({ isFile: () => true });
    // Real files created by a test (e.g. backup import fixtures in a temp dir) are checked on disk.
    return fs.promises.stat(key).then((s) => ({ isFile: () => s.isFile() })).catch((err) => { throw err; });
  };

  // The Supabase client comes from the verified helper. Pass a fixed clock; a test can override
  // process.env.SHEETFINDER_TEST_NOW to move time forward (e.g. for the default sort order).
  const prevNow = process.env.SHEETFINDER_TEST_NOW;
  process.env.SHEETFINDER_TEST_NOW = NOW;
  const appObj = createApp({
    supabase,
    
    now: () => new Date(process.env.SHEETFINDER_TEST_NOW || NOW),
    verifyLocal,
    launcher: {
      launchFile: async (p) => {
        calls.launched.push(p);
        return state.launchOk ? { ok: true } : { ok: false, code: 'OPEN_FAILED', message: state.launchMessage || 'no app' };
      },
      revealInExplorer: async (p) => {
        calls.revealed.push(p);
        return state.revealOk ? { ok: true } : { ok: false, code: 'REVEAL_FAILED', message: 'no explorer' };
      },
    },
    verifyOptions: {
      ...verifyOptions,
      checkOptions: { existsSync: fakeExistsSync, stat: fakeStat, ...(verifyOptions.checkOptions || {}) },
    },
    ...(readLocalContent ? { readLocalContent } : {}),
    ...(readOnlineContent ? { readOnlineContent } : {}),
  });
  // Register the two workspaces used by the API tests (posts through the public init route).
  const server = appObj.app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;

  t.after(async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await appObj.close();
    await host.close();
    fs.rmSync(dir, { recursive: true, force: true });
    if (prevNow === undefined) delete process.env.SHEETFINDER_TEST_NOW; else process.env.SHEETFINDER_TEST_NOW = prevNow;
  });

  return { base, calls, state, dir, appObj, host };
}

async function req(base, method, url, body, { workspace = WS_A, headers = {} } = {}) {
  const init = { method, headers: { ...headers } };
  if (workspace) init.headers['X-Workspace-Id'] = workspace;
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(base + url, init);
  const text = await res.text();
  let json = null;
  if (text) {
    try { json = JSON.parse(text); } catch { json = null; }
  }
  return { status: res.status, headers: res.headers, json, text };
}

const validLocal = (over = {}) => ({
  name: 'Rekap Penjualan',
  job: 'Laporan Q4',
  sourceType: 'local',
  locationPath: 'C:/Data/Kerja/rekap.xlsx',
  tags: ['penjualan', 'q4'],
  todos: [{ id: 't1', text: 'Catatan singkat.', done: false }],
  ...over,
});

const validLink = (over = {}) => ({
  name: 'Anggaran 2027',
  job: 'Anggaran',
  sourceType: 'link',
  locationPath: LINK_GS,
  tags: ['anggaran'],
  todos: [],
  ...over,
});

/** snake_case / legacy aliases still accepted in request bodies. */
const legacyLocal = (over = {}) => ({
  name: 'Rekap Penjualan',
  job: 'Laporan Q4',
  location_type: 'local',
  location: 'C:/Data/Kerja/rekap.xlsx',
  tags: ['penjualan', 'q4'],
  notes: 'Catatan singkat.',
  ...over,
});

test('POST /api/workspace/init creates a workspace and returns camelCase ids', async (t) => {
  const { base } = await makeTestApp(t);
  const init = await req(base, 'POST', '/api/workspace/init', undefined, { workspace: null });
  assert.equal(init.status, 201);
  assert.match(init.json.workspaceId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  // createdAt comes from the database's own clock (default now()), normalized to UTC `...Z`.
  assert.match(init.json.createdAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.equal(new Date(init.json.createdAt).getTime(), init.json.createdAt ? Date.parse(init.json.createdAt) : 0);
  assert.deepEqual(Object.keys(init.json).sort(), ['createdAt', 'workspaceId']);

  const second = await req(base, 'POST', '/api/workspace/init', undefined, { workspace: null });
  assert.notEqual(second.json.workspaceId, init.json.workspaceId);

  // A fresh workspace is empty and isolated.
  const list = await req(base, 'GET', '/api/spreadsheets', undefined, { workspace: init.json.workspaceId });
  assert.equal(list.status, 200);
  assert.deepEqual(list.json.items, []);
  assert.equal(list.json.meta.total, 0);
});

test('every /api route except health and workspace init requires a valid X-Workspace-Id header', async (t) => {
  const { base } = await makeTestApp(t);

  const health = await req(base, 'GET', '/api/health', undefined, { workspace: null });
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);

  const routes = [
    ['GET', '/api/spreadsheets'],
    ['POST', '/api/spreadsheets'],
    ['PATCH', '/api/spreadsheets/1'],
    ['POST', '/api/spreadsheets/1/open'],
    ['DELETE', '/api/spreadsheets/1'],
    ['POST', '/api/verify'],
    ['GET', '/api/jobs'],
    ['GET', '/api/export'],
    ['POST', '/api/import'],
  ];
  for (const [method, url] of routes) {
    const missing = await req(base, method, url, method === 'GET' || method === 'DELETE' ? undefined : {}, { workspace: null });
    assert.equal(missing.status, 400, `${method} ${url} without header`);
    assert.equal(missing.json.error.code, 'MISSING_WORKSPACE');
    const invalid = await req(base, method, url, method === 'GET' || method === 'DELETE' ? undefined : {}, { workspace: 'not-a-uuid' });
    assert.equal(invalid.status, 400, `${method} ${url} bad header`);
    assert.equal(invalid.json.error.code, 'INVALID_WORKSPACE');
  }

  // workspace_id in the query string or body is ignored: without the header it is still a 400.
  const viaQuery = await req(base, 'GET', `/api/spreadsheets?workspace_id=${WS_A}`, undefined, { workspace: null });
  assert.equal(viaQuery.status, 400);
  const viaBody = await req(base, 'POST', '/api/spreadsheets', { ...validLink(), workspaceId: WS_A, workspace_id: WS_A }, { workspace: null });
  assert.equal(viaBody.status, 400);

  // An unknown but well-formed workspace UUID is accepted on read (empty workspace) — the no-account flow.
  const fresh = await req(base, 'GET', '/api/spreadsheets', undefined, { workspace: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' });
  assert.equal(fresh.status, 200);
  assert.equal(fresh.json.meta.total, 0);
});

test('workspaces are isolated: reads and writes in one workspace never see another', async (t) => {
  const p = 'C:/Data/Kerja/isolasi.xlsx';
  const { base } = await makeTestApp(t, { existing: [p] });

  const a = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Milik A', locationPath: p }));
  assert.equal(a.status, 201);
  const aId = a.json.id;

  // Same location in workspace B is not a duplicate (duplicate checks are per workspace).
  const b = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Milik B', locationPath: p }), { workspace: WS_B });
  assert.equal(b.status, 201);

  const listA = await req(base, 'GET', '/api/spreadsheets');
  const listB = await req(base, 'GET', '/api/spreadsheets', undefined, { workspace: WS_B });
  assert.deepEqual(listA.json.items.map((it) => it.name), ['Milik A']);
  assert.deepEqual(listB.json.items.map((it) => it.name), ['Milik B']);

  // Workspace B cannot read/update/open/delete workspace A's row by id.
  assert.equal((await req(base, 'PATCH', `/api/spreadsheets/${aId}`, validLocal({ name: 'Bajak' }), { workspace: WS_B })).status, 404);
  assert.equal((await req(base, 'POST', `/api/spreadsheets/${aId}/open`, undefined, { workspace: WS_B })).status, 404);
  assert.equal((await req(base, 'DELETE', `/api/spreadsheets/${aId}`, undefined, { workspace: WS_B })).status, 404);
  const after = await req(base, 'GET', '/api/spreadsheets');
  assert.equal(after.json.items[0].name, 'Milik A');

  // Jobs and tags are per workspace too.
  const jobsA = await req(base, 'GET', '/api/jobs');
  const jobsB = await req(base, 'GET', '/api/jobs', undefined, { workspace: WS_B });
  assert.deepEqual(jobsA.json.jobs.map((j) => j.name), ['Laporan Q4']);
  assert.deepEqual(jobsB.json.jobs.map((j) => j.name), ['Laporan Q4']);
  assert.equal(jobsA.json.jobs[0].count, 1);
  assert.equal(jobsB.json.jobs[0].count, 1);

  // Import never trusts workspace ids inside the backup file.
  const imported = await req(base, 'POST', '/api/import', {
    workspaceId: WS_A, workspace_id: WS_A, mode: 'merge',
    items: [{ name: 'Impor B', job: 'Baru', sourceType: 'link', locationPath: 'https://example.com/import-b', workspaceId: WS_A, workspace_id: WS_A }],
  }, { workspace: WS_B });
  assert.equal(imported.status, 200);
  assert.equal(imported.json.added, 1);
  const listA2 = await req(base, 'GET', '/api/spreadsheets');
  const listB2 = await req(base, 'GET', '/api/spreadsheets', undefined, { workspace: WS_B });
  assert.equal(listA2.json.items.some((it) => it.name === 'Impor B'), false);
  assert.equal(listB2.json.items.some((it) => it.name === 'Impor B'), true);
});

test('GET /api/spreadsheets returns items, derived fields, meta counts and default sort', async (t) => {
  const p1 = 'C:/Data/Kerja/rekap.xlsx';
  const p2 = 'C:/Data/Kerja/hilang.xlsx';
  const { base } = await makeTestApp(t, { existing: [p1] });

  const a = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Alpha', locationPath: p1 }));
  assert.equal(a.status, 201);
  const b = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Beta' }));
  assert.equal(b.status, 201);
  const c = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Gamma', locationPath: p2, allowMissing: true }));
  assert.equal(c.status, 201);

  // Open Alpha and Beta so they have lastOpenedAt; never-opened Gamma goes last.
  await req(base, 'POST', `/api/spreadsheets/${a.json.id}/open`);
  await req(base, 'POST', `/api/spreadsheets/${b.json.id}/open`);

  const list = await req(base, 'GET', '/api/spreadsheets');
  assert.equal(list.status, 200);
  // Alpha & Beta share the same lastOpenedAt (fixed clock) → name A–Z; never-opened Gamma goes last.
  assert.deepEqual(list.json.items.map((it) => it.name), ['Alpha', 'Beta', 'Gamma']);
  const alpha = list.json.items.find((it) => it.name === 'Alpha');
  assert.equal(alpha.fileExt, 'xlsx');
  assert.equal(alpha.completeness, 5);
  assert.equal(alpha.openCount, 1);
  assert.equal(alpha.locationStatus, 'ok');
  assert.equal(alpha.lastOpenedAt, NOW);
  assert.equal(alpha.createdAt, NOW);
  assert.equal(alpha.driveFileId, null);
  // camelCase only: no snake_case keys leak into the response.
  for (const key of ['location_type', 'location', 'location_status', 'open_count', 'last_opened_at', 'created_at', 'updated_at', 'file_ext', 'drive_file_id']) {
    assert.equal(key in alpha, false, key);
  }

  const beta = list.json.items.find((it) => it.name === 'Beta');
  assert.equal(beta.fileExt, 'gs');
  assert.equal(beta.locationStatus, 'link');
  assert.equal(beta.completeness, 4); // no todos
  assert.equal(beta.driveFileId, 'TestSheet1234567890');

  assert.deepEqual(
    { ...list.json.meta },
    {
      total: 3,
      local: 2,
      link: 1,
      healthy: 2,
      missing: 1,
      unchecked: 0,
      jobs: ['Anggaran', 'Laporan Q4'],
      tags: ['anggaran', 'penjualan', 'q4'],
      lastVerifiedAt: NOW,
    },
  );

  // Server-side filters/sort still work for API consumers.
  const byName = await req(base, 'GET', '/api/spreadsheets?sort=name&type=link');
  assert.deepEqual(byName.json.items.map((it) => it.name), ['Beta']);
  const search = await req(base, 'GET', '/api/spreadsheets?q=rekap%20q4');
  assert.deepEqual(search.json.items.map((it) => it.name), ['Alpha']);
});

test('POST validates input, accepts comma-separated tags, snake_case aliases and normalizes fields', async (t) => {
  const p = 'C:/Data/Kerja/valid.xlsx';
  const { base } = await makeTestApp(t, { existing: [p, 'C:/Data/Kerja/alias.xlsx'] });

  const empty = await req(base, 'POST', '/api/spreadsheets', {});
  assert.equal(empty.status, 422);
  assert.equal(empty.json.error.code, 'VALIDATION_ERROR');
  assert.ok(empty.json.error.details.name);
  assert.ok(empty.json.error.details.job);
  assert.ok(empty.json.error.details.sourceType);
  assert.ok(empty.json.error.details.locationPath);

  const cases = [
    validLocal({ locationPath: 'relatif\\file.xlsx' }),
    validLocal({ locationPath: 'C:/bad\u0007name.xlsx' }),
    validLink({ locationPath: 'ftp://example.com/file.xlsx' }),
    validLink({ locationPath: 'javascript:alert(1)' }),
    validLink({ locationPath: 'https://docs.google.com/spreadsheets/' }),
    validLink({ locationPath: 'https://drive.google.com/drive/my-drive' }),
    validLink({ locationPath: 'https://onedrive.live.com/' }),
    validLink({ locationPath: 'https://1drv.ms' }),
    validLocal({ name: '   ' }),
    validLocal({ job: 'x'.repeat(81) }),
    validLocal({ locationPath: 'C:/a.xlsx', tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }),
    validLocal({ locationPath: 'C:/a.xlsx', tags: ['x'.repeat(25)] }),
    validLocal({ locationPath: 'C:/a.xlsx', notes: 'n'.repeat(1001) }),
    validLocal({ locationPath: 'C:/a.xlsx', todos: Array.from({ length: 51 }, (_, i) => ({ id: `t${i}`, text: `Todo ${i}` })) }),
    validLocal({ locationPath: 'C:/a.xlsx', todos: [{ id: 't1', text: '   ' }] }),
    validLocal({ locationPath: 'C:/a.xlsx', todos: [{ id: 't1', text: 'x'.repeat(201) }] }),
    validLocal({ locationPath: 'C:/a.xlsx', todos: 'bukan array' }),
    validLocal({ locationPath: 'C:/a.xlsx', priority: 'tinggi' }),
    validLocal({ locationPath: 'C:/a.xlsx', priority: 1 }),
  ];
  for (const body of cases) {
    const res = await req(base, 'POST', '/api/spreadsheets', body);
    assert.equal(res.status, 422, JSON.stringify(body).slice(0, 120));
    assert.equal(res.json.error.code, 'VALIDATION_ERROR');
  }

  const ok = await req(base, 'POST', '/api/spreadsheets', validLocal({
    name: '  Rekap  ', job: '  Q4  ', locationPath: `  ${p}  `, tags: ' Penjualan, q4 , PENJUALAN,  ',
    todos: [{ id: 'a', text: '  Cek data  ', done: true }, { text: 'Tanpa id' }],
    priority: 'urgent',
  }));
  assert.equal(ok.status, 201);
  assert.equal(ok.json.name, 'Rekap');
  assert.equal(ok.json.job, 'Q4');
  assert.equal(ok.json.locationPath, p);
  assert.equal(ok.json.priority, 'urgent');
  assert.deepEqual(ok.json.tags, ['penjualan', 'q4']);
  assert.deepEqual(ok.json.todos, [
    { id: 'a', text: 'Cek data', done: true },
    { id: ok.json.todos[1].id, text: 'Tanpa id', done: false },
  ]);
  assert.ok(ok.json.todos[1].id.length > 0);
  assert.equal('notes' in ok.json, false);
  assert.equal(ok.json.locationStatus, 'ok');

  // snake_case aliases still work for older clients.
  const legacy = await req(base, 'POST', '/api/spreadsheets', legacyLocal({ name: 'Alias Lama', locationPath: undefined, location: 'C:/Data/Kerja/alias.xlsx' }));
  assert.equal(legacy.status, 201, JSON.stringify(legacy.json));
  assert.equal(legacy.json.sourceType, 'local');
  assert.equal(legacy.json.locationPath, 'C:/Data/Kerja/alias.xlsx');

  const noTags = await req(base, 'POST', '/api/spreadsheets', {
    name: 'Tanpa tag', job: 'Lain', sourceType: 'link', locationPath: LINK_OTHER,
  });
  assert.equal(noTags.status, 201);
  assert.deepEqual(noTags.json.tags, []);
  assert.deepEqual(noTags.json.todos, []);
  assert.equal(noTags.json.priority, 'biasa');
  assert.equal(noTags.json.fileExt, 'link');
  assert.equal(noTags.json.driveFileId, null);
  assert.equal(noTags.json.completeness, 3); // name, job, location; no tag, no todo
});

test('todos replace notes: legacy notes convert to todo items, PATCH toggles/adds/removes todos', async (t) => {
  const p = 'C:/Data/Kerja/todo.xlsx';
  const { base } = await makeTestApp(t, { existing: [p] });

  // Legacy Catatan text (one item per line) is converted when todos is absent.
  const legacy = await req(base, 'POST', '/api/spreadsheets', {
    name: 'Legacy', job: 'Laporan Q4', sourceType: 'local', locationPath: p, notes: 'Baris satu\nBaris dua',
  });
  assert.equal(legacy.status, 201, JSON.stringify(legacy.json));
  assert.deepEqual(legacy.json.todos, [
    { id: 'legacy-1', text: 'Baris satu', done: false },
    { id: 'legacy-2', text: 'Baris dua', done: false },
  ]);
  assert.equal('notes' in legacy.json, false);
  assert.equal(legacy.json.completeness, 4); // name, job, location, todos; no tag

  // PATCH replaces the whole checklist (toggle done, add new, drop an item).
  const patched = await req(base, 'PATCH', `/api/spreadsheets/${legacy.json.id}`, {
    name: 'Legacy', job: 'Laporan Q4', sourceType: 'local', locationPath: p, tags: ['todo'],
    todos: [{ id: 'legacy-1', text: 'Baris satu (revisi)', done: true }, { id: 'new-1', text: 'Todo baru', done: false }],
  });
  assert.equal(patched.status, 200, JSON.stringify(patched.json));
  assert.deepEqual(patched.json.todos, [
    { id: 'legacy-1', text: 'Baris satu (revisi)', done: true },
    { id: 'new-1', text: 'Todo baru', done: false },
  ]);
  assert.equal(patched.json.completeness, 5);

  // Explicit todos win over legacy notes when both are sent.
  const both = await req(base, 'POST', '/api/spreadsheets', {
    name: 'Both', job: 'Laporan Q4', sourceType: 'link', locationPath: LINK_OTHER, notes: 'abaikan ini',
    todos: [{ id: 'x1', text: 'Pakai todos', done: false }],
  });
  assert.deepEqual(both.json.todos, [{ id: 'x1', text: 'Pakai todos', done: false }]);
});

test('link entries store drive_file_id only for Google Drive links; local entries never do', async (t) => {
  const p = 'C:/Data/Kerja/lokal-drive.xlsx';
  const { base } = await makeTestApp(t, { existing: [p, LINK_GS, DRIVE_FILE, 'https://drive.google.com/open?id=1OpenIdValue1234567890', LINK_ONE, LINK_OTHER] });

  const gs = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Sheets', locationPath: LINK_GS }));
  assert.equal(gs.json.driveFileId, 'TestSheet1234567890');
  const file = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Drive file', locationPath: DRIVE_FILE }));
  assert.equal(file.json.driveFileId, '1AbCdEfGhIjKlMnOpQrStUvWxYz012345');
  const openId = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Drive open', locationPath: 'https://drive.google.com/open?id=1OpenIdValue1234567890' }));
  assert.equal(openId.json.driveFileId, '1OpenIdValue1234567890');
  const one = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'OneDrive', locationPath: LINK_ONE }));
  assert.equal(one.status, 201);
  assert.equal(one.json.driveFileId, null);
  const other = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Lain', locationPath: LINK_OTHER }));
  assert.equal(other.json.driveFileId, null);
  const local = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Lokal', locationPath: p, driveFileId: '1AbCdEfGhIjKlMnOpQrStUvWxYz012345' }));
  assert.equal(local.status, 201);
  assert.equal(local.json.driveFileId, null);

  // Switching an entry to a Drive link sets driveFileId; switching back to local clears it.
  const patched = await req(base, 'PATCH', `/api/spreadsheets/${local.json.id}`, validLink({ name: 'Jadi link', locationPath: 'https://docs.google.com/spreadsheets/d/1OtherSheetId987654321/edit' }));
  assert.equal(patched.status, 200);
  assert.equal(patched.json.sourceType, 'link');
  assert.equal(patched.json.driveFileId, '1OtherSheetId987654321');
  const back = await req(base, 'PATCH', `/api/spreadsheets/${local.json.id}`, validLocal({ name: 'Jadi lokal', locationPath: p }));
  assert.equal(back.json.sourceType, 'local');
  assert.equal(back.json.driveFileId, null);
});

test('POST rejects duplicate locations (case-insensitive) unless allowDuplicate is set', async (t) => {
  const p = 'C:/Data/Kerja/Sama.xlsx';
  const { base } = await makeTestApp(t, { existing: [p, LINK_GS.toUpperCase()] });
  const first = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Pertama', locationPath: p }));
  assert.equal(first.status, 201);

  const dup = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Kedua', locationPath: 'c:/data/kerja/sama.XLSX', job: 'Pekerjaan Lain' }));
  assert.equal(dup.status, 409);
  assert.equal(dup.json.error.code, 'DUPLICATE_LOCATION');
  assert.equal(dup.json.error.message, 'Sudah tercatat untuk pekerjaan Laporan Q4.');
  assert.equal(dup.json.error.details.existing.id, first.json.id);

  const dupLink = await req(base, 'POST', '/api/spreadsheets', validLink({ locationPath: LINK_GS.replace('docs.google.com', 'Docs.Google.com') }));
  assert.equal(dupLink.status, 201);
  const dupLink2 = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Lagi' }));
  assert.equal(dupLink2.status, 409);
  assert.equal(dupLink2.json.error.code, 'DUPLICATE_LOCATION');

  const allowed = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Kedua', locationPath: p, allowDuplicate: true }));
  assert.equal(allowed.status, 201);
  const list = await req(base, 'GET', '/api/spreadsheets');
  assert.equal(list.json.meta.total, 3);
});

test('POST reports FILE_NOT_FOUND for missing local files unless allowMissing is set', async (t) => {
  const { base } = await makeTestApp(t);
  const missing = 'C:/Data/Kerja/belum-ada.xlsx';
  const res = await req(base, 'POST', '/api/spreadsheets', validLocal({ locationPath: missing }));
  assert.equal(res.status, 409);
  assert.equal(res.json.error.code, 'FILE_NOT_FOUND');
  assert.equal(res.json.error.message, 'File tidak ditemukan saat ini. Tetap simpan?');
  assert.equal(res.json.error.details.status, 'missing');

  const forced = await req(base, 'POST', '/api/spreadsheets', validLocal({ locationPath: missing, allowMissing: true }));
  assert.equal(forced.status, 201);
  assert.equal(forced.json.locationStatus, 'missing');
  assert.equal(forced.json.completeness, 4);
  assert.equal(forced.json.lastVerifiedAt, NOW);
});

test('PATCH (and PUT alias) updates an entry, keeps unchanged missing paths valid and still catches duplicates', async (t) => {
  const good = 'C:/Data/Kerja/good.xlsx';
  const gone = 'C:/Data/Kerja/gone.xlsx';
  const { base } = await makeTestApp(t, { existing: [good] });

  const a = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'A', locationPath: good, priority: 'urgent' }));
  const b = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'B', locationPath: gone, allowMissing: true }));
  const bId = b.json.id;
  assert.equal(a.json.priority, 'urgent');
  assert.equal(b.json.priority, 'biasa');

  // Same missing path → allowed even without allowMissing.
  const keep = await req(base, 'PATCH', `/api/spreadsheets/${bId}`, validLocal({ name: 'B baru', locationPath: gone, job: 'Job Baru' }));
  assert.equal(keep.status, 200);
  assert.equal(keep.json.name, 'B baru');
  assert.equal(keep.json.job, 'Job Baru');
  assert.equal(keep.json.locationStatus, 'missing');
  assert.equal(keep.json.openCount, 0);
  assert.equal(keep.json.priority, 'biasa');
  // PATCH without priority keeps a previously urgent entry urgent.
  const keepUrgent = await req(base, 'PATCH', `/api/spreadsheets/${a.json.id}`, validLocal({ name: 'A baru', locationPath: good, priority: undefined }));
  assert.equal(keepUrgent.status, 200);
  assert.equal(keepUrgent.json.priority, 'urgent');
  // PATCH cycles through all four priority levels.
  for (const level of ['urgent', 'penting', 'biasa', 'nanti']) {
    const pRes = await req(base, 'PATCH', `/api/spreadsheets/${bId}`, validLocal({ name: 'B baru', locationPath: gone, priority: level, allowMissing: true }));
    assert.equal(pRes.status, 200);
    assert.equal(pRes.json.priority, level);
  }
  // Legacy priority "normal" is accepted and mapped to "biasa" (B aja).
  const legacyNormal = await req(base, 'PATCH', `/api/spreadsheets/${a.json.id}`, validLocal({ name: 'A baru', locationPath: good, priority: 'normal' }));
  assert.equal(legacyNormal.status, 200);
  assert.equal(legacyNormal.json.priority, 'biasa');
  // Leave B on the default level for the rest of this test.
  await req(base, 'PATCH', `/api/spreadsheets/${bId}`, validLocal({ name: 'B baru', locationPath: gone, priority: 'biasa', allowMissing: true }));

  // New missing path → 409 unless allowMissing.
  const changed = await req(base, 'PATCH', `/api/spreadsheets/${bId}`, validLocal({ name: 'B baru', locationPath: 'C:/Data/Kerja/lain.xlsx' }));
  assert.equal(changed.status, 409);
  assert.equal(changed.json.error.code, 'FILE_NOT_FOUND');
  const changedOk = await req(base, 'PATCH', `/api/spreadsheets/${bId}`, validLocal({ name: 'B baru', locationPath: 'C:/Data/Kerja/lain.xlsx', allowMissing: true }));
  assert.equal(changedOk.status, 200);
  assert.equal(changedOk.json.locationStatus, 'missing');

  // Duplicate of another row → 409.
  const dup = await req(base, 'PATCH', `/api/spreadsheets/${bId}`, validLocal({ name: 'B', locationPath: good }));
  assert.equal(dup.status, 409);
  assert.equal(dup.json.error.code, 'DUPLICATE_LOCATION');
  assert.equal(dup.json.error.details.existing.id, a.json.id);

  // Switching to link sets status link and clears lastVerifiedAt.
  const asLink = await req(base, 'PATCH', `/api/spreadsheets/${bId}`, validLink({ name: 'B link' }));
  assert.equal(asLink.status, 200);
  assert.equal(asLink.json.sourceType, 'link');
  assert.equal(asLink.json.locationStatus, 'link');
  assert.equal(asLink.json.fileExt, 'gs');
  assert.equal(asLink.json.lastVerifiedAt, null);

  // PUT alias still works.
  const put = await req(base, 'PUT', `/api/spreadsheets/${bId}`, validLink({ name: 'B put' }));
  assert.equal(put.status, 200);
  assert.equal(put.json.name, 'B put');

  const bad = await req(base, 'PATCH', `/api/spreadsheets/${bId}`, validLocal({ job: '' }));
  assert.equal(bad.status, 422);
  const notFound = await req(base, 'PATCH', '/api/spreadsheets/9999', validLocal({ locationPath: good }));
  assert.equal(notFound.status, 404);
  assert.equal(notFound.json.error.code, 'NOT_FOUND');
  const badId = await req(base, 'PATCH', '/api/spreadsheets/abc', validLocal({ locationPath: good }));
  assert.equal(badId.status, 404);
});

test('DELETE removes entries and returns 404 for unknown ids', async (t) => {
  const { base } = await makeTestApp(t);
  const a = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Hapus aku' }));
  const del = await req(base, 'DELETE', `/api/spreadsheets/${a.json.id}`);
  assert.equal(del.status, 204);
  assert.equal(del.text, '');
  const again = await req(base, 'DELETE', `/api/spreadsheets/${a.json.id}`);
  assert.equal(again.status, 404);
  assert.equal(again.json.error.code, 'NOT_FOUND');
  const list = await req(base, 'GET', '/api/spreadsheets');
  assert.equal(list.json.items.length, 0);
  assert.equal(list.json.meta.total, 0);
});

test('open: links return URL, local files use the launcher, missing files return top-level item', async (t) => {
  const good = 'C:/Data/Kerja/buka.xlsx';
  const gone = 'C:/Data/Kerja/hilang.xlsx';
  const { base, calls, state } = await makeTestApp(t, { existing: [good] });

  const link = await req(base, 'POST', '/api/spreadsheets', validLink());
  const local = await req(base, 'POST', '/api/spreadsheets', validLocal({ locationPath: good }));
  const missing = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Hilang', locationPath: gone, allowMissing: true }));

  const openLink = await req(base, 'POST', `/api/spreadsheets/${link.json.id}/open`);
  assert.equal(openLink.status, 200);
  assert.equal(openLink.json.ok, true);
  assert.equal(openLink.json.url, LINK_GS);
  assert.equal(openLink.json.item.openCount, 1);
  assert.equal(openLink.json.item.lastOpenedAt, NOW);
  assert.equal(calls.launched.length, 0);

  const openLocal = await req(base, 'POST', `/api/spreadsheets/${local.json.id}/open`);
  assert.equal(openLocal.status, 200);
  assert.deepEqual(calls.launched, [good]);
  assert.equal(openLocal.json.item.openCount, 1);
  assert.equal(openLocal.json.item.lastOpenedAt, NOW);

  // Launcher failure → 502 OPEN_FAILED; the open count must not change.
  state.launchOk = false;
  state.launchMessage = 'Tidak ada aplikasi default.';
  const failed = await req(base, 'POST', `/api/spreadsheets/${local.json.id}/open`);
  assert.equal(failed.status, 502);
  assert.equal(failed.json.error.code, 'OPEN_FAILED');
  assert.equal(failed.json.error.message, 'Tidak ada aplikasi default.');
  state.launchOk = true;

  // Missing file → 409, status persisted, item present at top level and inside error.details.
  const miss = await req(base, 'POST', `/api/spreadsheets/${missing.json.id}/open`);
  assert.equal(miss.status, 409);
  assert.equal(miss.json.error.code, 'FILE_NOT_FOUND');
  assert.equal(miss.json.error.message, 'File tidak ditemukan di lokasi ini.');
  assert.equal(miss.json.item.locationStatus, 'missing');
  assert.equal(miss.json.error.details.item.locationStatus, 'missing');
  assert.equal(miss.json.item.openCount, 0);

  const list = await req(base, 'GET', '/api/spreadsheets');
  const localAfter = list.json.items.find((it) => it.id === local.json.id);
  assert.equal(localAfter.openCount, 1);
  assert.equal(list.json.meta.missing, 1);
});

test('open on a hosted server (no disk access) returns the path instead of launching', async (t) => {
  const good = 'C:/Data/Kerja/hosted.xlsx';
  const { base, calls } = await makeTestApp(t, { existing: [good], verifyLocal: false });
  const local = await req(base, 'POST', '/api/spreadsheets', validLocal({ locationPath: good, allowMissing: true }));
  assert.equal(local.status, 201);
  // Without disk access a local row starts as unchecked; the browser decides what to do with it.
  assert.equal(local.json.locationStatus, 'unchecked');
  assert.equal(local.json.driveFileId, null);

  const opened = await req(base, 'POST', `/api/spreadsheets/${local.json.id}/open`);
  assert.equal(opened.status, 200);
  assert.equal(opened.json.ok, true);
  assert.equal(opened.json.path, good);
  assert.equal(opened.json.serverOpen, false);
  assert.equal(opened.json.item.openCount, 1);
  assert.deepEqual(calls.launched, []);

  const reveal = await req(base, 'POST', `/api/spreadsheets/${local.json.id}/reveal`);
  assert.equal(reveal.status, 501);
  assert.equal(reveal.json.error.code, 'NOT_SUPPORTED');

  const list = await req(base, 'GET', '/api/spreadsheets');
  assert.equal(list.json.items[0].locationStatus, 'unchecked');
  assert.equal(list.json.meta.unchecked, 1);
});

test('reveal: only local existing files reach Explorer', async (t) => {
  const good = 'C:/Data/Kerja/reveal.xlsx';
  const gone = 'C:/Data/Kerja/gone.xlsx';
  const { base, calls } = await makeTestApp(t, { existing: [good] });
  const link = await req(base, 'POST', '/api/spreadsheets', validLink());
  const local = await req(base, 'POST', '/api/spreadsheets', validLocal({ locationPath: good }));
  const missing = await req(base, 'POST', '/api/spreadsheets', validLocal({ locationPath: gone, allowMissing: true }));

  const notLocal = await req(base, 'POST', `/api/spreadsheets/${link.json.id}/reveal`);
  assert.equal(notLocal.status, 400);
  assert.equal(notLocal.json.error.code, 'NOT_LOCAL');

  const ok = await req(base, 'POST', `/api/spreadsheets/${local.json.id}/reveal`);
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.json, { ok: true });
  assert.deepEqual(calls.revealed, [good]);

  const miss = await req(base, 'POST', `/api/spreadsheets/${missing.json.id}/reveal`);
  assert.equal(miss.status, 409);
  assert.equal(miss.json.error.code, 'FILE_NOT_FOUND');
  assert.equal(miss.json.item.locationStatus, 'missing');

  const unknown = await req(base, 'POST', '/api/spreadsheets/12345/reveal');
  assert.equal(unknown.status, 404);
});

test('POST /api/verify returns aggregate counts and persisted items', async (t) => {
  const good = 'C:/Data/Kerja/ada.xlsx';
  const gone = 'C:/Data/Kerja/tidak-ada.xlsx';
  const { base } = await makeTestApp(t, { existing: [good] });
  await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Ada', locationPath: good }));
  await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Hilang', locationPath: gone, allowMissing: true }));
  await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Link' }));

  const res = await req(base, 'POST', '/api/verify');
  assert.equal(res.status, 200);
  assert.equal(res.json.healthy, 2); // ada.xlsx + the link
  assert.equal(res.json.missing, 1);
  assert.equal(res.json.unchecked, 0);
  assert.equal(res.json.lastVerifiedAt, NOW);
  assert.equal(res.json.items.length, 3);
  assert.equal(res.json.items.find((it) => it.name === 'Ada').locationStatus, 'ok');
  assert.equal(res.json.items.find((it) => it.name === 'Hilang').locationStatus, 'missing');
  assert.equal(res.json.items.find((it) => it.name === 'Link').locationStatus, 'link');
  assert.ok(res.json.items.find((it) => it.name === 'Ada').lastVerifiedAt);
  assert.ok(!('meta' in res.json));
});

test('verifyAll enforces the overall deadline and marks remaining paths unchecked', async () => {
  const host = await startLocalSupabase();
  try {
    const repo = createRepo(clientFor(host));
    const ws = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
    const created = await repo.createWorkspace(ws);
    assert.equal(created.ok, true);
    const at = NOW;
    const paths = ['C:/Slow/a.xlsx', 'C:/Slow/b.xlsx', 'C:/Slow/c.xlsx'];
    const insertSlow = (name, locationPath) => repo.insert(ws, {
      name, job: 'Slow', sourceType: 'local', locationPath, driveFileId: null, tags: [], todos: [],
      locationStatus: 'unchecked', lastVerifiedAt: null, createdAt: at, updatedAt: at,
    });
    for (const locationPath of paths) assert.equal((await insertSlow(locationPath, locationPath)).ok, true);

    const summary = await verifyAll(repo, ws, {
      concurrency: 1,
      timeoutMs: 80,
      overallTimeoutMs: 20,
      existsSync: () => true,
      stat: () => new Promise(() => {}),
    });
    assert.equal(summary.ok, true);
    assert.equal(summary.healthy, 0);
    assert.equal(summary.missing, 0);
    assert.equal(summary.unchecked, 3);
    const listed = await repo.list(ws);
    assert.ok(listed.data.every((it) => it.locationStatus === 'unchecked'));

    // With a generous deadline and a slow-then-fast pool, each worker still finishes.
    assert.equal((await repo.clearWorkspace(ws)).ok, true);
    await insertSlow('Slow', paths[0]);
    await insertSlow('Fast', paths[1]);
    const mixed = await verifyAll(repo, ws, {
      concurrency: 2,
      timeoutMs: 30,
      overallTimeoutMs: 5000,
      existsSync: () => true,
      stat: (p) => (p === paths[0] ? new Promise(() => {}) : Promise.resolve({ isFile: () => true })),
    });
    assert.deepEqual({ healthy: mixed.healthy, missing: mixed.missing, unchecked: mixed.unchecked }, { healthy: 1, missing: 0, unchecked: 1 });
  } finally {
    await host.close();
  }
});

test('GET /api/export and POST /api/import: backup envelope and merge-only import', async (t) => {
  // Use a case that really exists on this OS: Windows checks are case-insensitive, Linux is not.
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sheetfinder-lokal-'));
  t.after(() => fs.rmSync(baseDir, { recursive: true, force: true }));
  const lateFile = path.join(baseDir, process.platform === 'win32' ? 'Lokal.XLSX' : 'lokal.xlsx');
  fs.writeFileSync(lateFile, 'x');
  const { base } = await makeTestApp(t, { existing: [lateFile] });
  const lok = await req(base, 'POST', '/api/spreadsheets', validLocal({ locationPath: lateFile, name: 'Lokal', priority: 'urgent' }));
  assert.equal(lok.status, 201, JSON.stringify(lok.json));
  await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Link' }));

  const exp = await req(base, 'GET', '/api/export');
  assert.equal(exp.status, 200);
  assert.match(exp.headers.get('content-disposition'), /^attachment; filename="sheetfinder-backup-\d{4}-\d{2}-\d{2}\.json"$/);
  assert.equal(exp.json.app, 'sheetfinder');
  assert.equal(exp.json.version, 1);
  assert.equal(exp.json.exported_at, NOW);
  assert.equal(exp.json.items.length, 2);
  const exported = exp.json.items.find((it) => it.name === 'Lokal');
  // Backups keep the stable snake_case v1 format so older files stay importable.
  assert.deepEqual(Object.keys(exported).sort(), [
    'created_at', 'job', 'last_opened_at', 'location_path', 'name', 'open_count', 'priority', 'source_type', 'tags', 'todos', 'updated_at',
  ]);
  assert.equal(exported.priority, 'urgent');
  assert.equal(exported.notes, undefined);
  assert.deepEqual(exported.todos, [{ id: 't1', text: 'Catatan singkat.', done: false }]);
  assert.equal('id' in exported, false);
  assert.equal('workspace_id' in exported, false);

  // Prepare a real file for the new local entry (import re-checks the actual disk).
  const newFile = path.join(baseDir, 'baru.xlsx');
  fs.writeFileSync(newFile, 'x');

  const imported = await req(base, 'POST', '/api/import', {
    mode: 'merge',
    items: [
      // Duplicate location (case-insensitive) → skipped.
      { ...validLocal({ name: 'Duplikat', locationPath: lateFile.toLowerCase() === lateFile ? lateFile.replace('lokal', 'LOKAL') : lateFile.toUpperCase() }) },
      // Invalid → counted, not imported.
      { name: '', job: 'X', sourceType: 'local', locationPath: 'C:\\x.xlsx' },
      { name: 'Link jahat', job: 'X', sourceType: 'link', locationPath: 'ftp://nope' },
      // New link (camelCase) and new existing local file (snake_case) → added.
      { name: 'Baru Link', job: 'Baru', sourceType: 'link', locationPath: 'https://example.com/new-sheet', tags: [' Import ', 'BARU'], notes: 'dari backup', priority: 'urgent', openCount: 4, lastOpenedAt: NOW },
      { name: 'Baru Lokal', job: 'Baru', location_type: 'local', location: newFile, priority: 'normal' },
    ],
  });
  assert.equal(imported.status, 200);
  assert.deepEqual({ added: imported.json.added, skipped: imported.json.skipped, invalid: imported.json.invalid }, { added: 2, skipped: 1, invalid: 2 });
  assert.equal(imported.json.items.length, 4);

  const newLink = imported.json.items.find((it) => it.name === 'Baru Link');
  assert.deepEqual(newLink.tags, ['import', 'baru']);
  assert.equal(newLink.priority, 'urgent');
  assert.equal(newLink.openCount, 4);
  assert.equal(newLink.lastOpenedAt, NOW);
  assert.equal(newLink.locationStatus, 'link');
  assert.equal(newLink.sourceType, 'link');
  // Legacy notes in an old backup are imported as a todo item.
  assert.deepEqual(newLink.todos, [{ id: 'legacy-1', text: 'dari backup', done: false }]);
  const newLocal = imported.json.items.find((it) => it.name === 'Baru Lokal');
  assert.equal(newLocal.priority, 'biasa');
  assert.equal(newLocal.locationStatus, 'ok');
  assert.ok(newLocal.lastVerifiedAt);

  // Importing the same payload again adds nothing (all merged rows now exist → skipped or invalid).
  const again = await req(base, 'POST', '/api/import', { mode: 'merge', items: [
    { name: 'Baru Link', job: 'Baru', sourceType: 'link', locationPath: 'https://example.com/new-sheet' },
    { name: 'Baru Lokal', job: 'Baru', sourceType: 'local', locationPath: newFile },
  ] });
  assert.equal(again.status, 200);
  assert.equal(again.json.added, 0);
  assert.equal(again.json.skipped, 2);

  const replace = await req(base, 'POST', '/api/import', { mode: 'replace', items: [] });
  assert.equal(replace.status, 400);
  assert.equal(replace.json.error.code, 'UNSUPPORTED_MODE');

  for (const body of [{}, [], { app: 'other', items: [] }, { version: 2, items: [] }, { app: 'sheetfinder', items: 'nope' }]) {
    const bad = await req(base, 'POST', '/api/import', body);
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.code, 'INVALID_BACKUP');
  }
});

test('managed jobs: list with counts, add, duplicate and validation errors', async (t) => {
  const p = 'C:/Data/Kerja/anggaran.xlsx';
  const { base } = await makeTestApp(t, { existing: [p] });
  await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Satu', job: 'Laporan Q4', locationPath: p }));
  await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Dua', job: 'anggaran' }));

  // Every entry job is registered automatically (first casing wins) and jobs sort A–Z.
  const initial = await req(base, 'GET', '/api/jobs');
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.json.jobs.map((j) => [j.name, j.count]), [['anggaran', 1], ['Laporan Q4', 1]]);
  assert.ok(initial.json.jobs.every((j) => Number.isInteger(j.id) && j.createdAt === NOW));

  // Adding an entry with different casing reuses the canonical job name.
  const third = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Tiga', job: 'ANGGARAN', locationPath: 'https://example.com/3' }));
  assert.equal(third.status, 201);
  assert.equal(third.json.job, 'anggaran');

  const added = await req(base, 'POST', '/api/jobs', { name: '  Operasional Toko  ' });
  assert.equal(added.status, 201);
  assert.equal(added.json.name, 'Operasional Toko');
  assert.equal(added.json.count, 0);

  const dup = await req(base, 'POST', '/api/jobs', { name: 'operasional toko' });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.error.code, 'DUPLICATE_JOB');
  assert.equal(dup.json.error.details.existing, 'Operasional Toko');

  const list = await req(base, 'GET', '/api/jobs');
  assert.deepEqual(list.json.jobs.map((j) => [j.name, j.count]), [['anggaran', 2], ['Laporan Q4', 1], ['Operasional Toko', 0]]);
  const meta = await req(base, 'GET', '/api/spreadsheets');
  assert.deepEqual(meta.json.meta.jobs, ['anggaran', 'Laporan Q4', 'Operasional Toko']);

  for (const body of [{}, { name: '' }, { name: '   ' }, { name: 'x'.repeat(81) }, { name: 123 }, { name: 'a\u0000b' }]) {
    const bad = await req(base, 'POST', '/api/jobs', body);
    assert.equal(bad.status, 422, JSON.stringify(body));
    assert.equal(bad.json.error.code, 'VALIDATION_ERROR');
  }
});

test('managed jobs: rename moves entries, keeps case-only renames and rejects conflicts', async (t) => {
  const p = 'C:/Data/Kerja/a.xlsx';
  const { base } = await makeTestApp(t, { existing: [p] });
  await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Satu', job: 'Laporan Q4', locationPath: p }));
  await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Dua', job: 'Laporan Q4' }));
  await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Tiga', job: 'Anggaran', locationPath: 'https://example.com/tiga' }));
  const jobs = (await req(base, 'GET', '/api/jobs')).json.jobs;
  const q4 = jobs.find((j) => j.name === 'Laporan Q4');
  const anggaran = jobs.find((j) => j.name === 'Anggaran');

  const renamed = await req(base, 'PUT', `/api/jobs/${q4.id}`, { name: '  Laporan Q4 2027  ' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.json.updated, 2);
  assert.equal(renamed.json.job.name, 'Laporan Q4 2027');
  assert.equal(renamed.json.job.count, 2);
  assert.equal(renamed.json.job.id, q4.id);

  const list = await req(base, 'GET', '/api/spreadsheets');
  assert.deepEqual(list.json.items.map((it) => [it.name, it.job]).sort(), [
    ['Dua', 'Laporan Q4 2027'], ['Satu', 'Laporan Q4 2027'], ['Tiga', 'Anggaran'],
  ]);
  assert.deepEqual(list.json.meta.jobs, ['Anggaran', 'Laporan Q4 2027']);

  // Case-only rename is allowed and updates the entries too.
  const recased = await req(base, 'PUT', `/api/jobs/${q4.id}`, { name: 'laporan q4 2027' });
  assert.equal(recased.status, 200);
  assert.equal(recased.json.job.name, 'laporan q4 2027');
  assert.equal(recased.json.updated, 2);

  // Renaming to another existing job (case-insensitive) is a conflict and changes nothing.
  const conflict = await req(base, 'PUT', `/api/jobs/${q4.id}`, { name: 'ANGGARAN' });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.json.error.code, 'DUPLICATE_JOB');
  assert.equal(conflict.json.error.details.existing, 'Anggaran');

  const bad = await req(base, 'PUT', `/api/jobs/${q4.id}`, { name: '  ' });
  assert.equal(bad.status, 422);
  assert.equal(bad.json.error.code, 'VALIDATION_ERROR');
  assert.equal((await req(base, 'PUT', `/api/jobs/${anggaran.id}`, {})).status, 422);

  assert.equal((await req(base, 'PUT', '/api/jobs/99999', { name: 'Apa Saja' })).status, 404);
  assert.equal((await req(base, 'PUT', '/api/jobs/abc', { name: 'Apa Saja' })).status, 404);

  const still = await req(base, 'GET', '/api/jobs');
  assert.deepEqual(still.json.jobs.map((j) => [j.name, j.count]), [['Anggaran', 1], ['laporan q4 2027', 2]]);
});

test('managed jobs: delete unused, require moveTo when in use, reassign entries on move', async (t) => {
  const p = 'C:/Data/Kerja/a.xlsx';
  const { base } = await makeTestApp(t, { existing: [p] });
  await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Satu', job: 'Laporan Q4', locationPath: p }));
  await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Dua', job: 'Laporan Q4' }));
  const unused = (await req(base, 'POST', '/api/jobs', { name: 'Kosong' })).json;
  const target = (await req(base, 'POST', '/api/jobs', { name: 'Arsip' })).json;
  const jobs = (await req(base, 'GET', '/api/jobs')).json.jobs;
  const q4 = jobs.find((j) => j.name === 'Laporan Q4');

  // Unused job deletes freely.
  const delUnused = await req(base, 'DELETE', `/api/jobs/${unused.id}`);
  assert.equal(delUnused.status, 200);
  assert.deepEqual(delUnused.json, { ok: true, moved: 0 });

  // In-use job without moveTo → 409 JOB_IN_USE with the affected count.
  const blocked = await req(base, 'DELETE', `/api/jobs/${q4.id}`);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.json.error.code, 'JOB_IN_USE');
  assert.equal(blocked.json.error.details.count, 2);

  const missingTarget = await req(base, 'DELETE', `/api/jobs/${q4.id}?moveTo=${encodeURIComponent('Tidak Ada')}`);
  assert.equal(missingTarget.status, 404);
  assert.equal(missingTarget.json.error.code, 'MOVE_TARGET_NOT_FOUND');

  const selfTarget = await req(base, 'DELETE', `/api/jobs/${q4.id}?moveTo=${encodeURIComponent('laporan q4')}`);
  assert.equal(selfTarget.status, 422);
  assert.equal(selfTarget.json.error.code, 'INVALID_MOVE_TARGET');

  // Nothing changed after the failed attempts.
  const before = await req(base, 'GET', '/api/jobs');
  assert.deepEqual(before.json.jobs.map((j) => [j.name, j.count]), [['Arsip', 0], ['Laporan Q4', 2]]);

  // Moving to another job (case-insensitive) reassigns every entry and removes the old job.
  // `move_to` (snake_case) is still accepted as an alias of `moveTo`.
  const moved = await req(base, 'DELETE', `/api/jobs/${q4.id}?move_to=${encodeURIComponent('arsip')}`);
  assert.equal(moved.status, 200);
  assert.deepEqual(moved.json, { ok: true, moved: 2 });

  const after = await req(base, 'GET', '/api/jobs');
  assert.deepEqual(after.json.jobs.map((j) => [j.name, j.count]), [['Arsip', 2]]);
  const list = await req(base, 'GET', '/api/spreadsheets');
  assert.deepEqual([...new Set(list.json.items.map((it) => it.job))], ['Arsip']);
  assert.deepEqual(list.json.meta.jobs, ['Arsip']);
  assert.equal(target.name, 'Arsip');

  assert.equal((await req(base, 'DELETE', '/api/jobs/99999')).status, 404);
  assert.equal((await req(base, 'DELETE', '/api/jobs/abc')).status, 404);
});

test('managed jobs: backup includes unused jobs and import restores them', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sheetfinder-jobs-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = await makeTestApp(t, { existing: ['C:/Data/Kerja/a.xlsx'] });
  await req(source.base, 'POST', '/api/spreadsheets', validLocal({ name: 'Satu', job: 'Laporan Q4', locationPath: 'C:/Data/Kerja/a.xlsx' }));
  await req(source.base, 'POST', '/api/jobs', { name: 'Cadangan Kosong' });
  const exp = await req(source.base, 'GET', '/api/export');
  assert.equal(exp.status, 200);
  assert.deepEqual([...exp.json.jobs].sort(), ['Cadangan Kosong', 'Laporan Q4']);

  const target = await makeTestApp(t);
  const imported = await req(target.base, 'POST', '/api/import', {
    items: [],
    jobs: ['Cadangan Kosong', '  Laporan Q4  ', 'x'.repeat(81), 42, ''],
  });
  assert.equal(imported.status, 200);
  const jobs = (await req(target.base, 'GET', '/api/jobs')).json.jobs;
  assert.deepEqual(jobs.map((j) => [j.name, j.count]), [['Cadangan Kosong', 0], ['Laporan Q4', 0]]);
});

test('workspace cascade: deleting a workspace row removes its spreadsheets and jobs', async () => {
  const host = await startLocalSupabase();
  try {
    const db = clientFor(host);
    const ws = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
    const repo = createRepo(db);
    assert.equal((await repo.createWorkspace(ws)).ok, true);
    const inserted = await repo.insert(ws, {
      name: 'Cascade', job: 'Proyek', sourceType: 'link', locationPath: 'https://example.com/c', driveFileId: null,
      tags: [], todos: [], locationStatus: 'link', lastVerifiedAt: null, createdAt: NOW, updatedAt: NOW,
    });
    assert.equal(inserted.ok, true);
    const { error } = await db.from('workspaces').delete().eq('id', ws);
    assert.equal(error, null);
    assert.equal((await repo.count(ws)).ok, true);
    assert.equal((await repo.list(ws)).data.length, 0);
    assert.deepEqual((await repo.listJobs(ws)).data, []);
  } finally {
    await host.close();
  }
});

test('without Supabase configuration the API answers 503 SUPABASE_NOT_CONFIGURED instead of crashing', async (t) => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  let appObj;
  try {
    appObj = createApp({ verifyLocal: false });
  } finally {
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
  const server = appObj.app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  });
  const health = await fetch(`${base}/api/health`).then((r) => r.json());
  assert.equal(health.ok, true);
  assert.equal(health.storage, 'unconfigured');
  const list = await fetch(`${base}/api/spreadsheets`, { headers: { 'X-Workspace-Id': WS_A } });
  assert.equal(list.status, 503);
  assert.equal((await list.json()).error.code, 'SUPABASE_NOT_CONFIGURED');
  const init = await fetch(`${base}/api/workspace/init`, { method: 'POST' });
  assert.equal(init.status, 503);
});

test('unknown endpoints, malformed JSON and oversized payloads use the API error shape', async (t) => {
  const { base } = await makeTestApp(t);
  const health = await req(base, 'GET', '/api/health', undefined, { workspace: null });
  assert.equal(health.json.ok, true);
  assert.equal(health.json.storage, 'supabase');

  const unknown = await req(base, 'GET', '/api/tidak-ada');
  assert.equal(unknown.status, 404);
  assert.equal(unknown.json.error.code, 'NOT_FOUND');

  const malformed = await req(base, 'POST', '/api/spreadsheets', '{bukan json');
  assert.equal(malformed.status, 400);
  assert.equal(malformed.json.error.code, 'INVALID_JSON');

  const huge = await req(base, 'POST', '/api/spreadsheets', JSON.stringify({ name: 'x'.repeat(1_100_000) }));
  assert.equal(huge.status, 413);
  assert.equal(huge.json.error.code, 'PAYLOAD_TOO_LARGE');
});


// ---------------------------------------------------------------- content-change activity (heatmap)
test('activity: readable content counts only changed hashes; unreadable opens count as fallback', async (t) => {
  const { base } = await makeTestApp(t);
  const created = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Heatmap link', locationPath: LINK_OTHER }));
  assert.equal(created.status, 201);
  const id = created.json.id;
  assert.equal(created.json.contentUpdates, 0);
  assert.equal(created.json.contentHash, null);

  // Open without any readable fingerprint (private/unsupported link): the open itself counts.
  const plain = await req(base, 'POST', `/api/spreadsheets/${id}/open`, {});
  assert.equal(plain.status, 200);
  assert.equal(plain.json.contentChanged, true);
  assert.equal(plain.json.activity.valid, true);
  assert.equal(plain.json.activity.hash, null);
  assert.equal(plain.json.item.openCount, 1);
  assert.equal(plain.json.item.contentUpdates, 1);
  assert.equal(plain.json.item.contentHash, null);

  // First fingerprint: content changed (never seen before) -> valid update + open.
  const first = await req(base, 'POST', `/api/spreadsheets/${id}/open`, { contentHash: 'hash-v1', contentKind: 'sheet' });
  assert.equal(first.json.contentChanged, true);
  assert.equal(first.json.activity.valid, true);
  assert.equal(first.json.item.openCount, 2);
  assert.equal(first.json.item.contentUpdates, 2);
  assert.equal(first.json.item.contentHash, 'hash-v1');

  // Same hash again: opening without changing content must NOT count.
  const same = await req(base, 'POST', `/api/spreadsheets/${id}/open`, { contentHash: 'hash-v1', contentKind: 'sheet' });
  assert.equal(same.json.contentChanged, false);
  assert.equal(same.json.activity.valid, false);
  assert.equal(same.json.item.openCount, 3);
  assert.equal(same.json.item.contentUpdates, 2);

  // Malformed hashes are ignored -> no fingerprint -> the open counts as a fallback update,
  // and the last readable fingerprint is preserved.
  const bad = await req(base, 'POST', `/api/spreadsheets/${id}/open`, { contentHash: 'bad hash!!' });
  assert.equal(bad.json.contentChanged, true);
  assert.equal(bad.json.item.openCount, 4);
  assert.equal(bad.json.item.contentUpdates, 3);
  assert.equal(bad.json.item.contentHash, 'hash-v1');

  // New hash: valid update again.
  const second = await req(base, 'POST', `/api/spreadsheets/${id}/open`, { contentHash: 'hash-v2', contentKind: 'sheet' });
  assert.equal(second.json.contentChanged, true);
  assert.equal(second.json.item.openCount, 5);
  assert.equal(second.json.item.contentUpdates, 4);
  assert.equal(second.json.item.contentHash, 'hash-v2');

  // GET /api/activity: default range ends today and the day bucket holds 4 counted updates.
  const all = await req(base, 'GET', '/api/activity');
  assert.equal(all.status, 200);
  assert.equal(all.json.to, '2026-12-29');
  assert.equal(all.json.from, '2025-12-29');
  assert.equal(all.json.days.length, 366);
  const today = all.json.days.find((d) => d.date === '2026-12-29');
  assert.equal(today.count, 4);
  assert.equal(all.json.days.filter((d) => d.count > 0).length, 1);
  assert.ok(all.json.days.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.count >= 0));

  const range = await req(base, 'GET', '/api/activity?from=2026-12-29&to=2026-12-29');
  assert.deepEqual(range.json.days, [{ date: '2026-12-29', count: 4 }]);

  // Workspaces are isolated: another workspace sees an empty heatmap.
  const other = await req(base, 'GET', '/api/activity', undefined, { workspace: WS_B });
  assert.equal(other.json.days.every((d) => d.count === 0), true);

  // Invalid range is rejected, and the endpoint requires the workspace header.
  const badRange = await req(base, 'GET', '/api/activity?from=2026-12-30&to=2026-12-29');
  assert.equal(badRange.status, 422);
  assert.equal(badRange.json.error.code, 'INVALID_RANGE');
  const noHeader = await req(base, 'GET', '/api/activity', undefined, { workspace: null });
  assert.equal(noHeader.status, 400);
});

test('activity: server-side fingerprints (online export + local file baseline) drive the same rule', async (t) => {
  let online = { hash: 'srv-online-1', kind: 'sheet', summary: 'Isi spreadsheet berubah' };
  let localHash = { hash: 'loc-1', kind: 'text', summary: 'Isi file teks berubah' };
  const localPath = 'C:/Data/Kerja/aktivitas.xlsx';
  const { base } = await makeTestApp(t, {
    existing: [localPath],
    readOnlineContent: async () => online,
    readLocalContent: async () => localHash,
  });

  // Online link: the server reads the public export when the browser sends no hash.
  const link = await req(base, 'POST', '/api/spreadsheets', validLink({ name: 'Sheets server', locationPath: LINK_GS }));
  assert.equal(link.status, 201);
  const o1 = await req(base, 'POST', `/api/spreadsheets/${link.json.id}/open`, {});
  assert.equal(o1.json.contentChanged, true);
  assert.equal(o1.json.item.contentUpdates, 1);
  online = { hash: 'srv-online-1', kind: 'sheet', summary: '' };
  const o2 = await req(base, 'POST', `/api/spreadsheets/${link.json.id}/open`, {});
  assert.equal(o2.json.contentChanged, false);
  assert.equal(o2.json.item.openCount, 2);
  assert.equal(o2.json.item.contentUpdates, 1);
  online = { hash: 'srv-online-2', kind: 'sheet', summary: '' };
  const o3 = await req(base, 'POST', `/api/spreadsheets/${link.json.id}/open`, {});
  assert.equal(o3.json.contentChanged, true);
  assert.equal(o3.json.item.openCount, 3);
  assert.equal(o3.json.item.contentUpdates, 2);

  // Local file on a server that can read the disk: the baseline is stored when the entry is added
  // (no update counted); only a later open with a DIFFERENT hash bumps the heatmap.
  const local = await req(base, 'POST', '/api/spreadsheets', validLocal({ name: 'Lokal aktivitas', locationPath: localPath }));
  assert.equal(local.status, 201);
  const l1 = await req(base, 'POST', `/api/spreadsheets/${local.json.id}/open`, {});
  assert.equal(l1.json.contentChanged, false);
  assert.equal(l1.json.item.openCount, 1);
  assert.equal(l1.json.item.contentUpdates, 0);
  localHash = { hash: 'loc-2', kind: 'text', summary: '' };
  const l2 = await req(base, 'POST', `/api/spreadsheets/${local.json.id}/open`, {});
  assert.equal(l2.json.contentChanged, true);
  assert.equal(l2.json.item.openCount, 2);
  assert.equal(l2.json.item.contentUpdates, 1);
  const l3 = await req(base, 'POST', `/api/spreadsheets/${local.json.id}/open`, {});
  assert.equal(l3.json.contentChanged, false);
  assert.equal(l3.json.item.openCount, 3);
  assert.equal(l3.json.item.contentUpdates, 1);

  const activity = await req(base, 'GET', '/api/activity?from=2026-12-29&to=2026-12-29');
  assert.deepEqual(activity.json.days, [{ date: '2026-12-29', count: 3 }]);
});
