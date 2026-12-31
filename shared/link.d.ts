// Type declarations for shared/link.js (plain ESM JS so Vercel's Node runtime can load it
// without TypeScript support).

export type SourceType = 'local' | 'link';
export type LinkKind =
  | 'gs' | 'gdrive' | 'gdoc' | 'gslides' | 'gforms'
  | 'cognitoforms' | 'msforms' | 'jotform' | 'typeform'
  | 'airtable' | 'notion' | 'miro' | 'canva'
  | 'onedrive' | 'sharepoint' | 'dropbox' | 'link';

export function isValidHttpUrl(value: unknown): boolean;
export function extractDriveFileId(url: unknown): string | null;
export function isGoogleDriveLink(url: unknown): boolean;
export function isOneDriveLink(url: unknown): boolean;
export function detectLinkKind(url: unknown): LinkKind;
export const LINK_KIND_LABELS: Record<LinkKind, string>;
export function linkKindLabel(kind: LinkKind): string;
export function isCloudLink(url: unknown): boolean;

export const DRIVE_URL_HINT: string;
export const ONEDRIVE_URL_HINT: string;

export function locationError(sourceType: SourceType, location: string): string | null;
export function isValidUuid(value: unknown): value is string;
export function normalizeUuid(value: unknown): string | null;
export function resolvePublicAppUrl(env?: Record<string, string | undefined>): string;
export function buildWorkspaceLink(workspaceId: string, baseUrl?: string): string;
export function parseWorkspaceFromSearch(search: string): string | null;
export function apiError(res: any, status: number, code: string, message: string, details?: unknown): any;
export function localDateStamp(date?: Date): string;
