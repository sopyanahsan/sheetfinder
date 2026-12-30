// Re-export shim: the shared link/Drive/workspace helpers live in src/lib/link.ts so the React
// app and the API validate identically. Server code imports either path.
export * from '../src/lib/link.ts';
