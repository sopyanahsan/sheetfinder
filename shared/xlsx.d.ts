// Type declarations for shared/xlsx.js (minimal .xlsx reader/writer).

export interface XlsxReadResult {
  sheetName: string;
  cells: Array<Array<string | number | boolean | null>>;
}

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  offset: number;
}

export function readZipDirectory(bytes: Uint8Array): ZipEntry[];
export function xmlUnescape(text: string): string;
export function parseSharedStrings(xml: string | null): string[];
export function columnIndex(ref: string): number;
export function parseWorksheet(xml: string | null, sharedStrings?: string[]): Array<Array<string | number | boolean | null>>;
export function readXlsx(input: Uint8Array | ArrayBuffer): Promise<XlsxReadResult>;
export function looksLikeZip(bytes: Uint8Array): boolean;
export function buildXlsx(sheetName: string, grid: unknown[][]): Promise<Uint8Array>;
