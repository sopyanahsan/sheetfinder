// Re-export shim: the shared link/Drive/workspace helpers live in shared/link.js (plain ESM JS,
// loadable by Node/Vercel without TypeScript support). Server code imports either path.
export * from '../shared/link.js';
