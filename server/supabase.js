// Supabase access layer: one client per process, created with the SERVICE ROLE key and only
// ever used on the server (Vercel functions / local Node server). Browser code never imports
// this file.
//
// The database schema lives in supabase/migrations/001_sheetfinder.sql. Every query in
// repo.js is scoped by workspace_id; nothing here reads a workspace from the request body.
import { createClient } from '@supabase/supabase-js';

/** Reads SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (never VITE_*: that would ship the key to browsers). */
export function readSupabaseConfig(env = process.env) {
  const url = String(env.SUPABASE_URL ?? '').trim();
  const serviceRoleKey = String(env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const missing = [];
  if (!url) missing.push('SUPABASE_URL');
  if (!serviceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (missing.length) {
    throw new Error(
      `Konfigurasi Supabase belum lengkap: ${missing.join(', ')}. Isi di .env (lokal) atau di Project Settings → Environment Variables (Vercel).`,
    );
  }
  return { url, serviceRoleKey };
}

/** Creates the server-side Supabase client. `options.fetch` lets tests route REST calls to a local Postgres. */
export function createSupabaseClient({ url, serviceRoleKey, fetch: customFetch } = readSupabaseConfig()) {
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(customFetch ? { global: { fetch: customFetch } } : {}),
  });
}

/**
 * Turns a PostgREST/Postgres error into a short Indonesian message that is safe to show users.
 * Unknown errors return `null` so the route handler falls back to a generic message.
 */
export function dbErrorMessage(error) {
  const code = String(error?.code ?? '');
  const message = String(error?.message ?? '');
  if (code === '42P01' || /does not exist/i.test(message) && /relation|table|function/i.test(message)) {
    return 'Database Supabase belum siap. Jalankan migrasi supabase/migrations/001_sheetfinder.sql di SQL Editor Supabase.';
  }
  if (code === '23503' && /workspaces/i.test(message)) {
    return 'Workspace tidak ditemukan. Muat ulang halaman untuk membuat workspace baru.';
  }
  if (code === '23514' || code === '23502' || code === '22P02') {
    return 'Data ditolak oleh aturan database. Periksa kembali isian lalu coba lagi.';
  }
  if (code === 'PGRST301' || code === 'PGRST302' || /invalid api key|jwt/i.test(message)) {
    return 'Kunci Supabase tidak valid. Periksa SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di pengaturan server.';
  }
  return null;
}

/** True when `error` is Postgres' unique-violation / duplicate-object conflict. */
export function isUniqueViolation(error) {
  return error?.code === '23505';
}
