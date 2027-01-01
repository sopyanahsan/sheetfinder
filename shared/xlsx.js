// .xlsx reader: minimal ZIP central-directory + DEFLATE (via zlib) implementation that pulls the
// shared strings and first worksheet out of an Office Open XML spreadsheet, plus the write side
// used by tests. No external dependency: the API (Vercel Node runtime) and the browser bundle both
// import this file (in the browser, inflateRaw is provided by the native DecompressionStream).
//
// Only what SheetFinder needs: cell values (shared strings, inline strings, numbers, booleans,
// error text) as a row-major grid. Styles/dates stay as their stored serial numbers, which is
// enough for content-change detection.

/** ZIP local file header signature. */
const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;

function u16(b, o) { return b[o] | (b[o + 1] << 8); }
function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) | (b[o + 3] << 24) >>> 0; }

/** Finds the End Of Central Directory record (comment may follow it). */
function findEocd(b) {
  const min = Math.max(0, b.length - 22 - 0xffff);
  for (let i = b.length - 22; i >= min; i -= 1) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) return i;
  }
  return -1;
}

/**
 * Reads the ZIP directory: `[{ name, method, compressedSize, size, offset }]`.
 * @param {Uint8Array} bytes
 */
export function readZipDirectory(bytes) {
  const eocd = findEocd(bytes);
  if (eocd < 0) throw new Error('Bukan file ZIP/XLSX yang valid.');
  const count = u16(bytes, eocd + 10);
  const cdOffset = u32(bytes, eocd + 16);
  const entries = [];
  let p = cdOffset;
  for (let i = 0; i < count; i += 1) {
    if (p + 46 > bytes.length || u32(bytes, p) !== CENTRAL_SIG) throw new Error('Direktori ZIP rusak.');
    const method = u16(bytes, p + 10);
    const compressedSize = u32(bytes, p + 20);
    const size = u32(bytes, p + 24);
    const nameLen = u16(bytes, p + 28);
    const extraLen = u16(bytes, p + 30);
    const commentLen = u16(bytes, p + 32);
    const offset = u32(bytes, p + 42);
    const name = decodeUtf8(bytes.subarray(p + 46, p + 46 + nameLen));
    entries.push({ name, method, compressedSize, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Extracts one entry's raw (un-inflated) bytes from its local header. */
function entryData(bytes, entry) {
  const o = entry.offset;
  if (u32(bytes, o) !== LOCAL_SIG) throw new Error('Header lokal ZIP rusak.');
  const nameLen = u16(bytes, o + 26);
  const extraLen = u16(bytes, o + 28);
  const start = o + 30 + nameLen + extraLen;
  return bytes.subarray(start, start + entry.compressedSize);
}

/**
 * Inflates a raw DEFLATE stream using zlib when available (Node) or the native
 * DecompressionStream (browser). Falls back to null when neither exists.
 * @param {Uint8Array} data
 * @returns {Promise<Uint8Array | null>}
 */
async function inflateRaw(data) {
  const zlib = await loadZlib();
  if (zlib?.inflateRawSync) {
    return new Uint8Array(zlib.inflateRawSync(data));
  }
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }
  return null;
}

let zlibPromise;
/** Node's zlib, or null in the browser (kept dynamic so Vite never bundles it). */
function loadZlib() {
  if (!zlibPromise) {
    zlibPromise = (async () => {
      if (typeof process === 'undefined' || !process.versions?.node) return null;
      try {
        const name = 'node:zlib';
        const mod = await import(/* @vite-ignore */ name);
        return mod.default ?? mod;
      } catch {
        return null;
      }
    })();
  }
  return zlibPromise;
}

/** Reads a named entry as UTF-8 text, or null when it does not exist. */
async function readEntryText(bytes, entries, name) {
  const entry = entries.find((e) => e.name === name);
  if (!entry) return null;
  const data = entryData(bytes, entry);
  if (entry.method === 0) return decodeUtf8(data);
  if (entry.method === 8) {
    const raw = await inflateRaw(data);
    return raw ? decodeUtf8(raw) : null;
  }
  return null;
}

function decodeUtf8(bytes) {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
  return out;
}

/** Unescapes the five XML entities used in OOXML text + numeric character references. */
export function xmlUnescape(text) {
  return String(text)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function safeCodePoint(n) {
  try { return String.fromCodePoint(n); } catch { return ''; }
}

/** Concatenates every `<t>` run inside an `<si>`/`<is>` element body (rich text runs included). */
function runsText(body) {
  let out = '';
  const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
  let m;
  while ((m = re.exec(body)) !== null) out += xmlUnescape(m[1]);
  return out;
}

/** Parses `xl/sharedStrings.xml` into a string list. */
export function parseSharedStrings(xml) {
  const out = [];
  if (!xml) return out;
  const re = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = re.exec(xml)) !== null) out.push(runsText(m[1]));
  return out;
}

/** "AB12" → column index 27 (0-based). */
export function columnIndex(ref) {
  let n = 0;
  for (let i = 0; i < ref.length; i += 1) {
    const c = ref.charCodeAt(i);
    if (c < 65 || c > 90) break;
    n = n * 26 + (c - 64);
  }
  return n - 1;
}

/** Parses a worksheet XML string into a row-major grid of primitive cell values. */
export function parseWorksheet(xml, sharedStrings = []) {
  const rows = [];
  if (!xml) return rows;
  const rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let rm;
  while ((rm = rowRe.exec(xml)) !== null) {
    const rowAttrs = rm[1];
    const rAttr = /\br="(\d+)"/.exec(rowAttrs);
    const rowIndex = rAttr ? Number(rAttr[1]) - 1 : rows.length;
    const cells = [];
    const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    while ((cm = cellRe.exec(rm[2])) !== null) {
      const attrs = cm[1] ?? '';
      const body = cm[2] ?? '';
      const ref = /\br="([A-Z]+)\d+"/.exec(attrs);
      const col = ref ? columnIndex(ref[1]) : cells.length;
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? 'n';
      let value = null;
      if (type === 'inlineStr') {
        value = runsText(body);
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(body);
        if (v) {
          const raw = xmlUnescape(v[1]);
          if (type === 's') value = sharedStrings[Number(raw)] ?? '';
          else if (type === 'b') value = raw === '1';
          else if (type === 'str' || type === 'e') value = raw;
          else value = raw;
        } else if (type === 'str' && /<t(?:\s[^>]*)?>/.test(body)) {
          value = runsText(body);
        }
      }
      while (cells.length < col) cells.push(null);
      cells[col] = value;
    }
    while (rows.length < rowIndex) rows.push([]);
    rows[rowIndex] = cells;
  }
  return rows;
}

/** Picks the first worksheet path from workbook.xml + rels, falling back to sheet1.xml. */
async function firstSheetPath(bytes, entries, read) {
  const wb = await read('xl/workbook.xml');
  const rels = await read('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const sheet = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(wb) ?? /<sheet\b[^>]*\bid="([^"]+)"/.exec(wb);
    if (sheet) {
      const relRe = /<Relationship\b[^>]*>/g;
      let m;
      while ((m = relRe.exec(rels)) !== null) {
        const tag = m[0];
        const id = /\bId="([^"]+)"/.exec(tag)?.[1];
        if (id !== sheet[1]) continue;
        const target = /\bTarget="([^"]+)"/.exec(tag)?.[1];
        if (!target) continue;
        const clean = target.replace(/^\/+/, '');
        return clean.startsWith('xl/') ? clean : `xl/${clean.replace(/^\.\//, '')}`;
      }
    }
  }
  return 'xl/worksheets/sheet1.xml';
}

/**
 * Reads the first worksheet of an .xlsx file as a cell grid.
 * @param {Uint8Array | ArrayBuffer} input
 * @returns {Promise<{ sheetName: string, cells: (string | number | boolean | null)[][] }>}
 */
export async function readXlsx(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const entries = readZipDirectory(bytes);
  const read = (name) => readEntryText(bytes, entries, name);
  const shared = parseSharedStrings(await read('xl/sharedStrings.xml'));
  const sheetPath = await firstSheetPath(bytes, entries, read);
  const xml = await read(sheetPath);
  if (!xml) throw new Error('Worksheet tidak ditemukan di dalam file .xlsx.');
  const nameMatch = /<sheet\b[^>]*\bname="([^"]+)"/.exec((await read('xl/workbook.xml')) ?? '');
  return {
    sheetName: nameMatch ? xmlUnescape(nameMatch[1]) : 'Sheet1',
    cells: parseWorksheet(xml, shared),
  };
}

/**
 * True when the bytes look like an Office Open XML zip (.xlsx/.xlsm/.ods are zips too).
 * @param {Uint8Array} bytes
 */
export function looksLikeZip(bytes) {
  return bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5 || bytes[2] === 7);
}

// ---------------------------------------------------------------- writer (tests / local fixtures)

function xmlEscape(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colName(index) {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Builds a minimal ZIP/DEFLATE (.xlsx) from a cell grid. Used by tests to create real files. */
export async function buildXlsx(sheetName, grid) {
  const zlib = await loadZlib();
  if (!zlib?.deflateRawSync) throw new Error('buildXlsx membutuhkan Node (zlib).');
  const shared = [];
  const sharedIndex = new Map();
  const intern = (s) => {
    if (!sharedIndex.has(s)) { sharedIndex.set(s, shared.length); shared.push(s); }
    return sharedIndex.get(s);
  };
  const rows = [];
  for (let r = 0; r < grid.length; r += 1) {
    const cells = [];
    const row = grid[r] ?? [];
    for (let c = 0; c < row.length; c += 1) {
      const v = row[c];
      if (v === null || v === undefined || v === '') continue;
      const ref = `${colName(c)}${r + 1}`;
      if (typeof v === 'number') cells.push(`<c r="${ref}"><v>${v}</v></c>`);
      else if (typeof v === 'boolean') cells.push(`<c r="${ref}" t="b"><v>${v ? 1 : 0}</v></c>`);
      else cells.push(`<c r="${ref}" t="s"><v>${intern(String(v))}</v></c>`);
    }
    rows.push(`<row r="${r + 1}">${cells.join('')}</row>`);
  }
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>'],
    ['xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.join('')}</sheetData></worksheet>`],
    ['xl/sharedStrings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${shared.length}" uniqueCount="${shared.length}">${shared.map((s) => `<si><t>${xmlEscape(s)}</t></si>`).join('')}</sst>`],
  ];
  const chunks = [];
  const central = [];
  let offset = 0;
  const push = (arr) => { chunks.push(arr); offset += arr.length; };
  for (const [name, text] of files) {
    const nameBytes = new TextEncoder().encode(name);
    const raw = new TextEncoder().encode(text);
    const comp = new Uint8Array(zlib.deflateRawSync(raw));
    const local = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, LOCAL_SIG, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(8, 8, true);
    dv.setUint32(18, comp.length, true);
    dv.setUint32(22, raw.length, true);
    dv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    const start = offset;
    push(local);
    push(comp);
    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, CENTRAL_SIG, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, start, true);
    cd.set(nameBytes, 46);
    central.push(cd);
  }
  const cdStart = offset;
  for (const cd of central) push(cd);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, EOCD_SIG, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, offset - cdStart, true);
  ev.setUint32(16, cdStart, true);
  push(eocd);
  const out = new Uint8Array(offset);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}
