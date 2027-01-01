import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCsv,
  copyText,
  csvCell,
  exportCsvDownload,
  parseBackupText,
} from '../src/lib/download';
import {
  EMPTY_FORM,
  formFromItem,
  hasErrors,
  isValidLinkUrl,
  isValidLocalPath,
  parseTagsClient,
  validateForm,
} from '../src/lib/validation';
import {
  clamp,
  ease3,
  expo,
  io,
  md,
  mix,
  prefersReducedMotion,
  roll2Cells,
  rollDuration,
  soft,
  spring,
  st,
  st2,
  tw,
} from '../src/lib/motion';
import { ApiError, createSpreadsheet, fetchSpreadsheets, importBackup, openSpreadsheet } from '../src/lib/api';
import { FIXTURE, NOW } from './fixtures';

const NOW_ISO = new Date(NOW).toISOString();
const byId = (id: number) => FIXTURE.find((it) => it.id === id)!;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('CSV export (buildCsv)', () => {
  it('neutralizes spreadsheet formulas and quotes delimiters/newlines', () => {
    expect(csvCell('biasa')).toBe('biasa');
    expect(csvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvCell('+cmd')).toBe("'+cmd");
    expect(csvCell('-1+1')).toBe("'-1+1");
    expect(csvCell('@import')).toBe("'@import");
    expect(csvCell('\tTab')).toBe("'\tTab");
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('kata "kutip"')).toBe('"kata ""kutip"""');
    expect(csvCell('baris1\nbaris2')).toBe('"baris1\nbaris2"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(7)).toBe('7');
  });

  it('writes a UTF-8 BOM, the fixed header and exactly the rows passed in', () => {
    const csv = buildCsv([byId(1), byId(2)]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0]).toBe('nama,pekerjaan,tipe,lokasi,status,tag,todolist,terakhir dibuka,jumlah dibuka');
    expect(lines).toHaveLength(4); // header + 2 rows + trailing empty from final CRLF
    expect(lines[3]).toBe('');
    // Row 1: local existing file, several tags with commas → quoted; done todo marked [x].
    expect(lines[1]).toContain('Rekap Penjualan Q4,Laporan Penjualan Q4,XLSX,');
    expect(lines[1]).toContain(',Terverifikasi,"penjualan, q4, final",[x] Versi final yang dipakai saat meeting mingguan.,');
    expect(lines[1]).toContain(`,${byId(1).lastOpenedAt},7`);
    // Row 2: link → status "Online", file extension GS, unchecked todo marked [ ].
    expect(lines[2]).toContain('Anggaran Operasional 2027,Anggaran 2027,GS,https://docs.google.com/');
    expect(lines[2]).toContain(',Link,"anggaran, 2027",[ ] Dibagikan ke tim finance lewat Google Sheets.,');
    expect(lines[2]).toContain(`,${byId(2).lastOpenedAt},5`);
    expect(buildCsv([]).slice(1)).toBe('nama,pekerjaan,tipe,lokasi,status,tag,todolist,terakhir dibuka,jumlah dibuka\r\n');
    // Never-opened rows leave the last-opened column empty and still carry the open count 0.
    const never = buildCsv([byId(10)]).split('\r\n')[1];
    expect(never.endsWith(',,0')).toBe(true);
  });

  it('exportCsvDownload names the file after the view and local date and clicks a link', () => {
    const created: Blob[] = [];
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      created.push(blob);
      return 'blob:test';
    });
    URL.revokeObjectURL = vi.fn();
    const clicks: string[] = [];
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
      clicks.push(`${this.download}|${this.getAttribute('href')}`);
    };
    try {
      const name = exportCsvDownload(FIXTURE, 'all', new Date(NOW));
      expect(name).toBe('sheetfinder-all-2026-12-29.csv');
      expect(clicks).toEqual(['sheetfinder-all-2026-12-29.csv|blob:test']);
      expect(created[0].type).toBe('text/csv;charset=utf-8');
      expect(document.querySelectorAll('a[download]')).toHaveLength(0);
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      HTMLAnchorElement.prototype.click = origClick;
    }
  });
});

describe('backup parsing (parseBackupText)', () => {
  it('accepts a SheetFinder envelope or a bare items array wrapper', () => {
    const ok = parseBackupText(JSON.stringify({ app: 'sheetfinder', version: 1, exported_at: NOW_ISO, items: [{ name: 'A' }] }));
    expect(ok).toEqual({ ok: true, items: [{ name: 'A' }], exportedAt: NOW_ISO });
    expect(parseBackupText(JSON.stringify({ items: [] }))).toEqual({ ok: true, items: [], exportedAt: undefined });
  });

  it('returns specific Indonesian errors for unusable files', () => {
    expect(parseBackupText('{bukan json')).toEqual({ ok: false, error: 'File bukan JSON yang valid.' });
    expect(parseBackupText('[]')).toEqual({ ok: false, error: 'File backup tidak dikenali.' });
    expect(parseBackupText('"teks"')).toEqual({ ok: false, error: 'File backup tidak dikenali.' });
    expect(parseBackupText('null')).toEqual({ ok: false, error: 'File backup tidak dikenali.' });
    expect(parseBackupText(JSON.stringify({ app: 'aplikasi-lain', items: [] }))).toEqual({ ok: false, error: 'File ini bukan backup SheetFinder.' });
    expect(parseBackupText(JSON.stringify({ app: 'sheetfinder', version: 2, items: [] }))).toEqual({ ok: false, error: 'Versi backup tidak dikenal (2).' });
    expect(parseBackupText(JSON.stringify({ app: 'sheetfinder', items: 'nope' }))).toEqual({ ok: false, error: 'File backup tidak memiliki daftar items.' });
  });
});

describe('clipboard copy (copyText)', () => {
  it('uses navigator.clipboard when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await expect(copyText('C:\\Data\\file.xlsx')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('C:\\Data\\file.xlsx');
  });

  it('falls back to execCommand and reports failure', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    const exec = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });
    await expect(copyText('halo')).resolves.toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');

    exec.mockReturnValue(false);
    await expect(copyText('halo')).resolves.toBe(false);
    expect(document.querySelectorAll('textarea')).toHaveLength(0);
  });

  it('falls back when clipboard.writeText rejects', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    const exec = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });
    await expect(copyText('halo')).resolves.toBe(true);
    expect(exec).toHaveBeenCalled();
  });
});

describe('form validation & tag parsing (client mirror of the server)', () => {
  it('parses comma-separated tags: trim, lowercase, dedupe, ignore empties', () => {
    expect(parseTagsClient(' Penjualan, q4 , PENJUALAN,  , final ')).toEqual({ tags: ['penjualan', 'q4', 'final'] });
    expect(parseTagsClient('')).toEqual({ tags: [] });
    expect(parseTagsClient(['A', 'a', ' b '])).toEqual({ tags: ['a', 'b'] });
    expect(parseTagsClient(Array.from({ length: 10 }, (_, i) => `t${i}`).join(','))).toEqual({
      tags: Array.from({ length: 10 }, (_, i) => `t${i}`),
    });
    expect(parseTagsClient(Array.from({ length: 11 }, (_, i) => `t${i}`).join(',')).error).toBe('Maksimal 10 tag.');
    expect(parseTagsClient(`${'x'.repeat(25)}`).error).toBe('Setiap tag maksimal 24 karakter.');
  });

  it('accepts absolute Windows / UNC paths and http(s) URLs only', () => {
    expect(isValidLocalPath('C:\\Data\\Kerja\\rekap.xlsx')).toBe(true);
    expect(isValidLocalPath('D:/Arsip/Stok/stok.xlsx')).toBe(true);
    expect(isValidLocalPath('\\\\server\\share\\file.xlsx')).toBe(true);
    expect(isValidLocalPath('relatif\\file.xlsx')).toBe(false);
    expect(isValidLocalPath('C:relatif.xlsx')).toBe(false);
    expect(isValidLocalPath('C:\\bad\u0007name.xlsx')).toBe(false);
    expect(isValidLocalPath('')).toBe(false);

    expect(isValidLinkUrl('https://docs.google.com/spreadsheets/d/abc/edit')).toBe(true);
    expect(isValidLinkUrl('http://example.com/a')).toBe(true);
    expect(isValidLinkUrl('ftp://example.com/a.xlsx')).toBe(false);
    expect(isValidLinkUrl('javascript:alert(1)')).toBe(false);
    expect(isValidLinkUrl('https://example.com/a b')).toBe(false);
    expect(isValidLinkUrl('bukan url')).toBe(false);
  });

  it('validateForm returns Indonesian field errors and no errors for a valid local/link draft', () => {
    // The add form defaults to a public link (no local path option).
    expect(EMPTY_FORM.location_type).toBe('link');
    const empty = validateForm(EMPTY_FORM);
    expect(empty).toEqual({
      name: 'Nama spreadsheet wajib diisi.',
      job: 'Pekerjaan / proyek wajib diisi.',
      location: 'URL wajib diisi.',
    });
    expect(hasErrors(empty)).toBe(true);

    expect(validateForm({ ...EMPTY_FORM, name: 'x'.repeat(121), job: 'y'.repeat(81), location: 'https://example.com/a', todos: [{ id: 't1', text: 'z'.repeat(201), done: false }] })).toEqual({
      name: 'Nama spreadsheet maksimal 120 karakter.',
      job: 'Pekerjaan / proyek maksimal 80 karakter.',
      todos: 'Setiap todo maksimal 200 karakter.',
    });
    const tooManyTodos = Array.from({ length: 51 }, (_, i) => ({ id: `t${i}`, text: `Todo ${i}`, done: false }));
    expect(validateForm({ ...EMPTY_FORM, name: 'A', job: 'B', location: 'https://example.com/a', todos: tooManyTodos }).todos)
      .toBe('Maksimal 50 todo.');
    // Blank todo rows are ignored (cleaned before validation/saving).
    expect(validateForm({ ...EMPTY_FORM, name: 'A', job: 'B', location: 'https://example.com/a', todos: [{ id: 't1', text: '   ', done: false }] })).toEqual({});

    expect(validateForm({ ...EMPTY_FORM, name: 'A', job: 'B', location_type: 'local', location: 'relatif.xlsx' }).location)
      .toBe('Path lokal harus absolut, contoh C:\\Folder\\file.xlsx atau \\\\server\\share\\file.xlsx.');
    expect(validateForm({ ...EMPTY_FORM, name: 'A', job: 'B', location_type: 'link', location: 'ftp://x' }).location)
      .toBe('URL harus diawali http:// atau https:// dan valid.');
    expect(validateForm({ ...EMPTY_FORM, name: 'A', job: 'B', location_type: 'link', location: '' }).location).toBe('URL wajib diisi.');
    expect(validateForm({ ...EMPTY_FORM, name: 'A', job: 'B', location_type: 'link', location: `https://example.com/${'x'.repeat(500)}` }).location)
      .toBe('URL maksimal 500 karakter.');
    expect(validateForm({ ...EMPTY_FORM, name: 'A', job: 'B', location_type: 'link', location: 'https://example.com/a' })).toEqual({});

    const valid = formFromItem(byId(1));
    expect(valid.tagsInput).toBe('penjualan, q4, final');
    expect(valid.todos).toEqual(byId(1).todos);
    expect(validateForm(valid)).toEqual({});
    expect(hasErrors({})).toBe(false);
  });
});

describe('motion helpers', () => {
  it('easing functions are anchored at 0 and 1 and clamped', () => {
    expect(clamp(5)).toBe(1);
    expect(clamp(-2, -3, 3)).toBe(-2);
    expect(mix(10, 20, 0.25)).toBe(12.5);
    for (const fn of [expo, spring, soft, io, ease3]) {
      expect(fn(0)).toBe(0);
      expect(fn(1)).toBe(1);
      expect(fn(-1)).toBe(0);
      expect(fn(2)).toBe(1);
    }
    expect(spring(0.5)).toBeGreaterThan(0.5);
    expect(spring(0.5)).toBeLessThan(1.2);
    expect(md(-1, 10)).toBe(9);
    expect(md(13, 10)).toBe(3);
  });

  it('st/st2 phase helpers and tw sequence interpolation', () => {
    expect(st(0.2, 1, 0.5)).toEqual({ k: 0, l: 0, pre: 1 });
    expect(st(2.25, 1, 0.5)).toEqual({ k: 1, l: 0.75, pre: 0 });
    expect(st2(0.2, 1, 0.5)).toEqual({ k: 0, l: 99 });
    expect(st2(1.25, 1, 0.5)).toEqual({ k: 1, l: 0.75 });
    const vals = [1, 3, 2];
    // Before the offset the first value is held.
    expect(tw(0, 1, 0.5, vals, 0.5, ease3)).toBe(1);
    // After several periods the sequence loops.
    expect(tw(100.9, 1, 0.5, vals, 0.5, ease3)).toBeCloseTo(2, 1);
  });

  it('roll2Cells rolls digits, fades characters and settles on the final string', () => {
    const settled = roll2Cells('11', '7', 5);
    const digit = settled.find((c) => c.kind === 'digit' && c.char === '7');
    expect(digit).toBeDefined();
    // 1 → 7 takes the shortest path backwards by 4 (1 → 0 → 9 → 8 → 7): 1 − 4 + 10 = 7.
    expect(digit!.pos).toBeCloseTo(7, 5);
    // A settled string never shows a fading character: any fade cell has collapsed to width 0.
    expect(settled.filter((c) => c.kind === 'fade').every((c) => c.width === 0)).toBe(true);
    expect(settled.find((c) => c.kind === 'fade')?.char).toBe(' ');
    expect(roll2Cells('OK', 'OK', 5).map((c) => [c.kind, c.char])).toEqual([['static', 'O'], ['static', 'K']]);

    const mid = roll2Cells('0', '9', 0.15);
    expect(mid[0].kind).toBe('digit');
    expect(mid[0].pos).toBeGreaterThan(0);
    expect(mid[0].pos).toBeLessThan(9);

    // Rolling from nothing to text fades the new characters in (width grows).
    const fromBlank = roll2Cells('', 'AB', 0.05);
    expect(fromBlank.map((c) => c.kind)).toEqual(['fade', 'fade']);
    expect(fromBlank[0].width).toBeGreaterThan(0);
    expect(fromBlank[0].width).toBeLessThan(1);

    // To nothing: widths shrink to zero.
    const toBlank = roll2Cells('AB', '', 5);
    expect(toBlank.map((c) => c.width)).toEqual([0, 0]);

    // Shortest-direction rotation: 9 → 1 goes forward through 0 (+2), 1 → 9 goes backward (-2).
    const nineToOne = roll2Cells('9', '1', 0).find((c) => c.kind === 'digit')!;
    expect(nineToOne.pos).toBeCloseTo(19, 5);
    // Mid-flight 9 → 1 moves forward past the 0/10 boundary (towards 21 = 1 + 2·10); 1 → 9 moves backwards below 11.
    expect(roll2Cells('9', '1', 0.3).find((c) => c.kind === 'digit')!.pos).toBeGreaterThan(19);
    expect(roll2Cells('9', '1', 5).find((c) => c.kind === 'digit')!.pos).toBeCloseTo(21, 5);
    expect(roll2Cells('1', '9', 0.3).find((c) => c.kind === 'digit')!.pos).toBeLessThan(11);
    expect(rollDuration('11', '111')).toBeCloseTo(0.55 + 2 * 0.035 + 0.08, 5);
  });

  it('prefersReducedMotion reflects matchMedia when available', () => {
    const orig = window.matchMedia;
    try {
      window.matchMedia = ((q: string) => ({ matches: q.includes('reduce') })) as unknown as typeof window.matchMedia;
      expect(prefersReducedMotion()).toBe(true);
      window.matchMedia = ((q: string) => ({ matches: !q.includes('reduce') })) as unknown as typeof window.matchMedia;
      expect(prefersReducedMotion()).toBe(false);
    } finally {
      window.matchMedia = orig;
    }
  });
});

describe('typed API client', () => {
  it('unwraps successful responses and sends JSON bodies only when needed', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const body = url === '/api/spreadsheets' && init?.method === 'POST'
        ? byId(1)
        : { items: FIXTURE, meta: { total: 11 } };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));

    const list = await fetchSpreadsheets();
    expect(list.items).toHaveLength(11);
    expect(calls[0].url).toBe('/api/spreadsheets');
    expect(calls[0].init?.method).toBeUndefined();
    expect((calls[0].init?.headers as Record<string, string>)['Content-Type']).toBeUndefined();

    const created = await createSpreadsheet({
      name: 'A', job: 'B', location_type: 'link', location: 'https://example.com', tags: [],
      todos: [{ id: 't1', text: 'Cek data', done: false }], priority: 'normal',
    });
    expect(created.id).toBe(1);
    expect(calls[1].init?.method).toBe('POST');
    expect((calls[1].init?.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(JSON.parse(String(calls[1].init?.body))).toMatchObject({
      name: 'A', job: 'B', sourceType: 'link', todos: [{ id: 't1', text: 'Cek data', done: false }], priority: 'normal',
    });
  });

  it('turns error responses into ApiError with code, status, details and top-level item', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      item: byId(10),
      error: { code: 'FILE_NOT_FOUND', message: 'File tidak ditemukan di lokasi ini.', details: { item: byId(10) } },
    }), { status: 409, headers: { 'Content-Type': 'application/json' } })));

    const err = await openSpreadsheet(10).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'FILE_NOT_FOUND', status: 409, message: 'File tidak ditemukan di lokasi ini.' });
    expect(err.details.item.locationStatus).toBe('missing');
    expect(err.item.id).toBe(10);
  });

  it('handles 204 responses, non-JSON errors and network failures', async () => {
    const responses = [
      new Response(null, { status: 204 }),
      new Response('<html>oops</html>', { status: 500 }),
      new Response(JSON.stringify({ error: { code: 'INVALID_BACKUP', message: 'File backup tidak valid.', details: {} } }), { status: 400 }),
    ];
    vi.stubGlobal('fetch', vi.fn(async () => responses.shift()!));
    const { deleteSpreadsheet } = await import('../src/lib/api');
    await expect(deleteSpreadsheet(1)).resolves.toBeUndefined();
    await expect(fetchSpreadsheets()).rejects.toMatchObject({ code: 'HTTP_500', status: 500, message: 'Permintaan gagal (HTTP 500).' });
    await expect(importBackup([{ name: 'x' }])).rejects.toMatchObject({ code: 'INVALID_BACKUP', status: 400, message: 'File backup tidak valid.' });

    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }));
    await expect(fetchSpreadsheets()).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0, message: 'Tidak dapat terhubung ke server.' });
  });
});
