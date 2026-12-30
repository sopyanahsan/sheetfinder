// Boots a throwaway SheetFinder instance for Playwright: fresh seeded PGlite database in
// tests/.tmp-e2e/pglite/, built frontend from dist/ (built on demand), listening on
// 127.0.0.1:3210.
//
// The 11 fixture entries live in one fixed workspace (E2E_WORKSPACE_ID). The e2e spec tells the
// browser to use it via `?w=<uuid>` or localStorage; the API still requires X-Workspace-Id.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { createRepo } from '../server/repo.js';
import { startLocalSupabase, clientFor } from '../server/local-supabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 3210);
const HOST = '127.0.0.1';
const TMP_DIR = path.join(ROOT, 'tests', '.tmp-e2e');
const DATA_DIR = path.join(TMP_DIR, 'pglite');
const DIST = path.join(ROOT, 'dist');
export const E2E_WORKSPACE_ID = '11111111-1111-4111-8111-111111111111'; // keep in sync with tests/e2e/app.spec.ts

fs.rmSync(TMP_DIR, { recursive: true, force: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

const seed = spawnSync(
  process.execPath,
  [path.join(ROOT, 'scripts', 'seed.js'), '--data', DATA_DIR, '--workspace', E2E_WORKSPACE_ID, '--force'],
  { stdio: 'inherit' },
);
if (seed.status !== 0) process.exit(seed.status ?? 1);

/** Newest mtime among the frontend inputs that feed `vite build`. */
function newestSourceMtime() {
  let newest = 0;
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else newest = Math.max(newest, fs.statSync(full).mtimeMs);
    }
  };
  walk(path.join(ROOT, 'src'));
  for (const file of ['index.html', 'vite.config.ts', 'package.json', 'tsconfig.json']) {
    const full = path.join(ROOT, file);
    if (fs.existsSync(full)) newest = Math.max(newest, fs.statSync(full).mtimeMs);
  }
  return newest;
}

const distIndex = path.join(DIST, 'index.html');
const distStale = !fs.existsSync(distIndex) || fs.statSync(distIndex).mtimeMs < newestSourceMtime();
if (distStale) {
  console.log(fs.existsSync(distIndex) ? 'dist/ lebih lama dari sumber — membangun ulang…' : 'dist/ belum ada — menjalankan build terlebih dahulu…');
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const build = spawnSync(process.execPath, [viteBin, 'build'], { cwd: ROOT, stdio: 'inherit' });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

const host = await startLocalSupabase({ dataDir: DATA_DIR });
const supabase = clientFor(host);
const { app, close } = createApp({
  supabase,
  repo: createRepo(supabase),
  staticDir: DIST,
  close: async () => { await host.close(); },
});
const server = app.listen(PORT, HOST, () => {
  console.log(`SheetFinder e2e berjalan di http://${HOST}:${PORT} (PGlite: ${DATA_DIR}, workspace: ${E2E_WORKSPACE_ID})`);
});
server.on('error', (err) => {
  console.error('Server e2e gagal:', err.message);
  process.exit(1);
});

let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  server.close(() => {
    Promise.resolve().then(close).catch(() => {}).finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
