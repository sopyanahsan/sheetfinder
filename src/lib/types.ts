import type { TodoItem } from './todos';
export type { TodoItem };

export type ViewId = 'all' | 'link' | 'cloud' | 'frequent';
export type TabId = 'all' | Priority;
export type SortId = 'last_opened' | 'name' | 'job' | 'created';
export type LocationType = 'local' | 'link';
export type LocationStatus = 'ok' | 'link' | 'unchecked' | 'missing';
export type LayoutMode = 'grid' | 'list';
export type Priority = 'urgent' | 'penting' | 'biasa' | 'nanti';
export type ToastKind = 'success' | 'error' | 'info';
/** One heatmap bucket: local calendar day (`YYYY-MM-DD`) and its valid content-update count. */
export interface ActivityDay {
  date: string;
  count: number;
}
export type DrawerSection = 'activity' | 'data' | 'about';

/** Public API shape (camelCase) returned by every /api/spreadsheets* route. */
export interface SpreadsheetItem {
  id: number;
  name: string;
  job: string;
  sourceType: LocationType;
  locationPath: string;
  /** Google Drive / Sheets file id for Drive links; null for local files and other links. */
  driveFileId: string | null;
  tags: string[];
  todos: TodoItem[];
  /** Last content fingerprint the server recorded for this entry (null = never seen). */
  contentHash?: string | null;
  /** Fingerprint source: sheet / text / binary / link. */
  contentKind?: string | null;
  /** Running count of valid content updates (opened AND hash changed). */
  contentUpdates?: number;
  priority: Priority;
  locationStatus: LocationStatus;
  fileExt: string;
  completeness: number;
  openCount: number;
  lastOpenedAt: string | null;
  lastVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A managed job / project in the catalog (including ones no spreadsheet uses yet). */
export interface Job {
  id: number;
  name: string;
  createdAt: string;
  count: number;
}

export interface JobRenameResult {
  job: Job;
  /** How many spreadsheets were moved to the new name. */
  updated: number;
}

export interface Meta {
  total: number;
  local: number;
  link: number;
  healthy: number;
  missing: number;
  unchecked: number;
  jobs: string[];
  tags: string[];
  lastVerifiedAt: string | null;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: Record<string, unknown> };
  item?: SpreadsheetItem;
}

/** Result of a failed API call; `status` is 0 when the server could not be reached. */
export interface ApiFailure {
  code: string;
  message: string;
  status: number;
  details: Record<string, unknown>;
  item?: SpreadsheetItem;
}

export interface WorkspaceInfo {
  workspaceId: string;
  createdAt: string;
}

/** Request body for POST/PATCH /api/spreadsheets (camelCase, mirrors the response). */
export interface SpreadsheetInput {
  name: string;
  job: string;
  sourceType: LocationType;
  locationPath: string;
  tags: string[];
  todos: TodoItem[];
  priority: Priority;
  allowDuplicate?: boolean;
  allowMissing?: boolean;
}

/** Form state inside SpreadsheetModal (snake_case field names are local to the form only). */
export interface DraftInput {
  name: string;
  job: string;
  location_type: LocationType;
  location: string;
  tags: string[];
  todos: TodoItem[];
  priority: Priority;
  allow_duplicate?: boolean;
  allow_missing?: boolean;
}

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  text: string;
}

export interface FilterState {
  query: string;
  job: string;
  status: '' | LocationStatus;
  tag: string;
}

export interface CriteriaStep {
  key: 'name' | 'job' | 'location' | 'tag' | 'todos';
  label: string;
  state: 'done' | 'error' | 'todo';
}

export interface BackupFile {
  app?: string;
  version?: number;
  exported_at?: string;
  items?: unknown[];
  [key: string]: unknown;
}
