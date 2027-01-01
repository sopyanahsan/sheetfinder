// Seeds the canonical 11-entry SheetFinder fixture (same dataset as the FigCraft design).
// Usage: npm run seed                       → seeds the default workspace in the local PGlite DB
//        npm run seed -- --force           → replaces all entries of that workspace with the fixture
//        npm run seed -- --workspace <uuid> [--force]
//        npm run seed -- --data <dir> [--workspace <uuid>] [--force]
//
// Without SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY the script uses the local PGlite database in
// data/pglite (same as `npm run dev`). E2E tests pass an explicit --data dir and workspace id.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA } from './design/data.mjs';
import { createLocalSupabase, clientFor } from '../server/local-supabase.js';
import { createRepo } from '../server/repo.js';
import { extractDriveFileId } from '../server/link.js';
import { todosFromNotes } from '../shared/todos.js';
import { buildXlsx } from './make-xlsx.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const force = args.includes('--force');
const optionOf = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const dataDir = path.resolve(ROOT, optionOf('--data', path.join('data', 'pglite')));
let workspaceId = optionOf('--workspace', process.env.SHEETFINDER_WORKSPACE || '00000000-0000-4000-8000-000000000000');
workspaceId = workspaceId.toLowerCase();

const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, Mei: 4, Jun: 5, Jul: 6, Agu: 7, Sep: 8, Okt: 9, Nov: 10, Des: 11 };

/** "20 Des 2026" → ISO string at 07:30 UTC (created dates use 04:00 UTC). */
function parseDisplayDate(label, hour) {
  const [d, m, y] = String(label).trim().split(/\s+/);
  const month = MONTHS[m];
  if (month === undefined || !d || !y) return null;
  return new Date(Date.UTC(Number(y), month, Number(d), hour, hour === 4 ? 0 : 30, 0)).toISOString();
}

const host = await createLocalSupabase({ dataDir });
const repo = createRepo(clientFor(host));

const ws = await repo.createWorkspace(workspaceId);
if (!ws.ok) {
  console.error('Gagal membuat workspace:', ws.message);
  await host.close();
  process.exit(1);
}
const existing = await repo.count(workspaceId);

if (existing.ok && existing.data > 0 && !force) {
  console.log(`Workspace ${workspaceId} sudah berisi ${existing.data} entri di ${dataDir}.`);
  console.log('Jalankan "npm run seed -- --force" bila ingin mengganti semuanya dengan data contoh (11 entri).');
  await host.close();
  process.exit(0);
}

const now = new Date();
const nowIso = now.toISOString();
let filesCreated = 0;
let filesKept = 0;

// Sample workbooks for the "ok" local entries so verification (Cek lokasi) finds them on disk.
// Entries that are meant to be missing (D:\Arsip\...) are intentionally NOT created.
for (const e of DATA) {
  if (e.kind === 'local' && e.status === 'ok') {
    fs.mkdirSync(path.dirname(e.location), { recursive: true });
    if (!fs.existsSync(e.location)) {
      const xlsx = buildXlsx([
        ['Contoh data — SheetFinder'],
        [`File contoh untuk "${e.name}" (${e.job}).`],
        ['Dibuat otomatis oleh "npm run seed". Pindahkan atau hapus file ini lalu klik "Cek lokasi" di SheetFinder untuk mencoba status File hilang.'],
        ['Nama spreadsheet', e.name],
        ['Pekerjaan', e.job],
        ['Tag', e.tags.join(', ') || '—'],
        ['Todolist', (e.todos ?? []).map((t) => `${t.done ? '[x]' : '[ ]'} ${t.text}`).join('; ') || '—'],
      ], 'Contoh');
      fs.writeFileSync(e.location, xlsx);
      filesCreated += 1;
    } else {
      filesKept += 1;
    }
  }
}

const rows = DATA.map((e) => ({
  name: e.name,
  job: e.job,
  priority: e.priority ?? 'biasa',
  sourceType: e.kind,
  locationPath: e.location,
  driveFileId: e.kind === 'link' ? extractDriveFileId(e.location) : null,
  tags: e.tags,
  todos: Array.isArray(e.todos) ? e.todos : todosFromNotes(e.notes),
  locationStatus: e.status,
  openCount: e.openCount,
  lastOpenedAt: e.rank != null ? new Date(now.getTime() - e.rank * 3600 * 1000).toISOString() : null,
  lastVerifiedAt: e.kind === 'local' ? nowIso : null,
  createdAt: parseDisplayDate(e.created, 4) ?? nowIso,
  updatedAt: parseDisplayDate(e.updated, 7) ?? nowIso,
}));

let inserted = 0;
if (force) {
  // Replace: delete the workspace's rows (spreadsheets + managed jobs), then insert the fixture.
  const cleared = await repo.clearWorkspace(workspaceId);
  if (!cleared.ok) {
    console.error('Gagal mengosongkan workspace:', cleared.message);
    await host.close();
    process.exit(1);
  }
}
// insertMany restores the fixture's historical openCount/lastOpenedAt (and updatedAt), which the
// create RPC intentionally does not accept from public API input.
const res = await repo.insertMany(workspaceId, rows);
if (!res.ok) {
  console.error('Seed gagal:', res.message);
  await host.close();
  process.exit(1);
}
inserted = res.data;

// Managed job names (unique, canonical casing from the fixture).
for (const name of new Set(rows.map((r) => r.job))) {
  const res = await repo.ensureJob(workspaceId, name, nowIso);
  if (!res.ok) {
    console.error('Seed pekerjaan gagal:', res.message);
    await host.close();
    process.exit(1);
  }
}

const local = rows.filter((r) => r.sourceType === 'local').length;
const missing = rows.filter((r) => r.locationStatus === 'missing').length;
console.log(`Seed selesai: ${inserted} entri (${local} lokal, ${rows.length - local} link, ${missing} file hilang) → workspace ${workspaceId} (${dataDir})`);
console.log(`File contoh: ${filesCreated} dibuat, ${filesKept} sudah ada.`);
for (const e of DATA.filter((d) => d.kind === 'local' && d.status === 'ok')) console.log(`  • ${e.location}`);
await host.close();
