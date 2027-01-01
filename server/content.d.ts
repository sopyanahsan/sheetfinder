// Type declarations for server/content.js (content-change fingerprinting).
import type { ContentFingerprint } from '../shared/file-content.js';

export interface ServerFingerprint {
  hash: string;
  kind: string;
  summary: string;
}

export const MAX_FINGERPRINT_BYTES: number;
export const MAX_LINK_BYTES: number;

export function contentKindOf(name: string): 'xlsx' | 'text' | 'binary';
export function fingerprintFileBytes(name: string, bytes: Uint8Array | Buffer): Promise<ServerFingerprint | null>;
export function fingerprintLocalFile(
  name: string,
  locationPath: string,
  opts?: { fs?: unknown },
): Promise<ServerFingerprint | null>;
export function sheetExportUrl(url: string): { exportUrl: string; id: string | null } | null;
export function fingerprintOnlineSheet(
  url: string,
  opts?: { fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<ServerFingerprint | null>;
export function activitySummary(fp: { kind?: string }): string;

export type { ContentFingerprint };
