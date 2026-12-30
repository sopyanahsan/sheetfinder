// Vercel serverless entry: every /api/* request is rewritten here by vercel.json and handled by
// the same Express app used locally (server/app.js), backed by Supabase Postgres via
// SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (server-side only, never VITE_*).
//
// The Vercel filesystem is read-only except /tmp and the server cannot see the user's disk:
//   * local-file status verification reports `unchecked` (see server/verify.js);
//   * /open for a local file returns its path with `serverOpen: false` (the browser hands it to the
//     OS or copies it) and /reveal answers 501 NOT_SUPPORTED;
//   * PGlite is never used here — missing Supabase env vars make /api answer 503 JSON.
import { createApp } from '../server/app.js';

let cached = null;

function getApp() {
  if (cached) return cached;
  const env = process.env;
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    cached = { app: null };
    return cached;
  }
  cached = createApp({ verifyLocal: false, staticDir: null });
  return cached;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export default function handler(req, res) {
  try {
    const { app } = getApp();
    if (!app) {
      return sendJson(res, 503, {
        error: {
          code: 'SUPABASE_NOT_CONFIGURED',
          message: 'Konfigurasi Supabase belum lengkap (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). Isi di Project Settings → Environment Variables.',
        },
      });
    }
    return app(req, res);
  } catch (err) {
    console.error('[sheetfinder] vercel handler error:', err);
    if (!res.headersSent) {
      return sendJson(res, 500, { error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan di server.' } });
    }
    return undefined;
  }
}
