// Link/Drive/OneDrive validation, workspace-link helpers and small HTTP/date helpers.
// The runtime implementation is plain ESM JavaScript in shared/link.js so the same file works in
// the Vite bundle, in Node scripts/tests, and in Vercel's serverless function (which cannot load
// `src/lib/link.ts` directly). Types are declared in shared/link.d.ts.
export * from '../../shared/link.js';
