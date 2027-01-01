// Type declarations for shared/file-content.js (content-change detection).

export type CellValue = string | number | boolean | null;

export interface CellChange {
  r: number;
  c: number;
  before: CellValue;
  after: CellValue;
}

export interface CellDiff {
  changes: CellChange[];
  added: number;
  removed: number;
  changed: number;
}

export interface TextDiff {
  changed: boolean;
  before: string | null;
  after: string | null;
  summary: { added: number; removed: number; changed: number };
}

export interface ContentFingerprint {
  hash: string;
  kind: 'text' | 'binary' | 'sheet';
  cells?: CellValue[][];
}

export const MAX_SHEET_CELLS: number;
export const MAX_TEXT_CHARS: number;
export const DIFF_MAX_ROWS: number;
export const DIFF_MAX_COLS: number;

export function fnv1a(input: string): string;
export function djb2(input: string): string;
export function contentHash(value: unknown): string;
export function canonicalJson(value: unknown): string;
export function normalizeCell(raw: unknown): CellValue;
export function diffCells(prevRows: unknown[][] | null | undefined, nextRows: unknown[][] | null | undefined): CellDiff | null;
export function hasContentChanged(prevHash: string | null | undefined, nextHash: string | null | undefined): boolean;
export function clipGrid(rows: unknown[][] | null | undefined): CellValue[][];
export function canonicalGrid(rows: unknown[][] | null | undefined): CellValue[][];
export function hashCells(content: unknown): string;
export function hashFileBytes(name: string, bytes: Uint8Array | ArrayBuffer): ContentFingerprint | null;
export function contentHashOfBytes(bytes: Uint8Array | ArrayBuffer): string;
export function bytesToHex(bytes: Uint8Array): string;
export function diffTextFiles(prevText: string | null | undefined, nextText: string | null | undefined): TextDiff;
export function isTextFormat(ext: string): boolean;
export function isRevisionChanged(
  prev: { prevHash?: string | null; prevUpdatedAt?: string | null },
  next: { hash?: string | null; updatedAt?: string | null },
): boolean;
export function localDayKey(date: Date | number | string): string;
