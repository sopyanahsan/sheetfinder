// Server bootstrap: binds to 127.0.0.1 only and serves the built frontend from dist/ when present.
//
// Storage:
//   * SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY set → Supabase Postgres (same client as Vercel).
//   * otherwise                                    → local PGlite Postgres in data/pglite, used only
//                                                    to develop/test the API on this machine.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createRepo } from './repo.js';
import { startLocalSupabase, clientFor } from './local-supabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// `.env` in the project root (created from `.env.example`) is read without a dependency; real
// environment variables (shell / Vercel) always win because Node does not overwrite them.
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  try { process.loadEnvFile(envFile); } catch { /* malformed .env: keep going with the real environment */ }
}

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = process.env.SHEETFINDER_DATA_DIR || path.join(ROOT, 'data', 'pglite');
const STATIC_DIR = process.env.SHEETFINDER_STATIC_DIR || path.join(ROOT, 'dist');

let localHost = null;
let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
  // createApp() builds the real Supabase client from the environment.
} else {
  localHost = await startLocalSupabase({ dataDir: DATA_DIR });
  supabase = clientFor(localHost);
}

const { app, close } = createApp({
  supabase,
  repo: supabase ? createRepo(supabase) : undefined,
  staticDir: STATIC_DIR,
  close: async () => { if (localHost) await localHost.close(); },
});

const server = app.listen(PORT, HOST, () => {
  console.log(`SheetFinder berjalan di http://${HOST}:${PORT}`);
  if (localHost) console.log(`Database: PGlite lokal (${DATA_DIR})`);
  else console.log(`Database: Supabase (${process.env.SUPABASE_URL})`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} sudah dipakai. Tutup proses lain atau jalankan dengan PORT lain, contoh: PORT=3001 npm start`);
  } else {
    console.error('Gagal menjalankan server:', err.message);
  }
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
