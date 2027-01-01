import { describe, expect, it } from 'vitest';
import {
  canonicalGrid,
  contentHash,
  diffCells,
  diffTextFiles,
  hasContentChanged,
  hashCells,
  hashFileBytes,
  isRevisionChanged,
  localDayKey,
  normalizeCell,
} from '../shared/file-content.js';
import { buildXlsx, looksLikeZip, parseWorksheet, readXlsx } from '../shared/xlsx.js';
import {
  contentKindOf,
  fingerprintFileBytes,
  fingerprintOnlineSheet,
  sheetExportUrl,
} from '../server/content.js';
import {
  activityMapOf,
  buildHeatMonth,
  heatCellLabel,
  heatLevel,
  shiftMonth,
  shortMonthTitle,
} from '../src/lib/heatmap';

describe('content-change detection (shared/file-content.js)', () => {
  it('hasContentChanged: only a different non-empty fingerprint counts', () => {
    expect(hasContentChanged('h1', 'h1')).toBe(false);
    expect(hasContentChanged('h1', 'h2')).toBe(true);
    // First observation counts (never seen before); an empty/missing fingerprint never counts.
    expect(hasContentChanged(null, 'h1')).toBe(true);
    expect(hasContentChanged(undefined, 'h1')).toBe(true);
    expect(hasContentChanged('h1', '')).toBe(false);
    expect(hasContentChanged('h1', null)).toBe(false);
  });

  it('hashCells ignores formatting-only differences but catches real content edits', () => {
    const base = hashCells([
      ['Nama', 'Nilai'],
      ['Ani', 10],
      ['Budi', 20],
    ]);
    // Numeric strings, surrounding whitespace and trailing empty cells are not content changes.
    const same = hashCells([
      [' Nama ', 'Nilai', null, ''],
      ['Ani', '10'],
      ['Budi', 20, null],
      [],
    ]);
    expect(same).toBe(base);
    // Editing a value, adding a row or changing a label produces a new fingerprint.
    expect(hashCells([['Nama', 'Nilai'], ['Ani', 11], ['Budi', 20]])).not.toBe(base);
    expect(hashCells([['Nama', 'Nilai'], ['Ani', 10], ['Budi', 20], ['Citra', 30]])).not.toBe(base);
    expect(hashCells([['Nama', 'Nilai'], ['Ani', 10]])).not.toBe(base);
  });

  it('canonicalGrid trims trailing empty columns/rows and pads rows to equal width', () => {
    expect(canonicalGrid([
      ['a', 1, null],
      ['b'],
      [],
      ['c', 2, ''],
    ])).toEqual([
      ['a', 1],
      ['b', null],
      [null, null],
      ['c', 2],
    ]);
    expect(normalizeCell(' 42 ')).toBe(42);
    expect(normalizeCell('  hi ')).toBe('hi');
    expect(normalizeCell('')).toBeNull();
    expect(normalizeCell({ text: 'x' })).toBe('x');
  });

  it('diffCells returns null when nothing changed and lists added/removed/changed cells otherwise', () => {
    expect(diffCells([['a', 1]], [['a', '1', null], []])).toBeNull();
    const diff = diffCells(
      [['Nama', 'Nilai'], ['Ani', 10]],
      [['Nama', 'Nilai'], ['Ani', 12], ['Budi', 20]],
    );
    expect(diff).not.toBeNull();
    expect(diff?.added).toBe(2);
    expect(diff?.removed).toBe(0);
    expect(diff?.changed).toBe(1);
    expect(diff?.changes).toContainEqual({ r: 1, c: 1, before: 10, after: 12 });
    expect(diff?.changes).toContainEqual({ r: 2, c: 0, before: null, after: 'Budi' });
    const removed = diffCells([['a'], ['b']], [['a']]);
    expect(removed?.removed).toBe(1);
  });

  it('diffTextFiles compares CSV text after newline normalisation', () => {
    const same = diffTextFiles('a,b\r\n1,2\r\n', 'a,b\n1,2\n');
    expect(same.changed).toBe(false);
    const changed = diffTextFiles('a,b\n1,2\n', 'a,b\n1,3\n');
    expect(changed.changed).toBe(true);
    expect(changed.summary.changed).toBe(1);
  });

  it('hashFileBytes handles text and binary payloads', () => {
    const enc = new TextEncoder();
    const a = hashFileBytes('data.csv', enc.encode('a,b\n1,2'));
    const b = hashFileBytes('data.csv', enc.encode('a,b\n1,2\n'));
    expect(a?.kind).toBe('text');
    expect(a?.hash).toBe(b?.hash);
    const bin1 = hashFileBytes('x.bin', new Uint8Array([1, 2, 3]));
    const bin2 = hashFileBytes('x.bin', new Uint8Array([1, 2, 4]));
    expect(bin1?.kind).toBe('binary');
    expect(bin1?.hash).not.toBe(bin2?.hash);
    expect(hashFileBytes('empty.csv', new Uint8Array())).toBeNull();
  });

  it('isRevisionChanged falls back to the provider revision timestamp without a stored hash', () => {
    expect(isRevisionChanged({ prevHash: 'a' }, { hash: 'a' })).toBe(false);
    expect(isRevisionChanged({ prevHash: 'a' }, { hash: 'b' })).toBe(true);
    expect(isRevisionChanged({ prevUpdatedAt: 't1' }, { hash: 'x', updatedAt: 't1' })).toBe(false);
    expect(isRevisionChanged({ prevUpdatedAt: 't1' }, { hash: 'x', updatedAt: 't2' })).toBe(true);
    expect(isRevisionChanged({}, { hash: '' })).toBe(false);
  });

  it('contentHash is deterministic and canonicalJson sorts keys', () => {
    expect(contentHash({ a: 1, b: 2 })).toBe(contentHash({ b: 2, a: 1 }));
    expect(contentHash('x')).not.toBe(contentHash('y'));
    expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('xlsx reader (shared/xlsx.js)', () => {
  it('round-trips a workbook built by buildXlsx and parses cell types', async () => {
    const bytes = await buildXlsx('Data', [
      ['Nama', 'Nilai', 'Aktif'],
      ['Ani', 10, true],
      ['Budi', 20, false],
    ]);
    expect(looksLikeZip(bytes)).toBe(true);
    const read = await readXlsx(bytes);
    expect(read.sheetName).toBe('Data');
    expect(read.cells[0]).toEqual(['Nama', 'Nilai', 'Aktif']);
    expect(read.cells[1]).toEqual(['Ani', '10', true]);
    expect(hashCells(read.cells)).toBe(
      hashCells([['Nama', 'Nilai', 'Aktif'], ['Ani', 10, true], ['Budi', 20, false]]),
    );
  });

  it('parseWorksheet maps shared strings, inline strings and numeric refs by column', () => {
    const xml = [
      '<worksheet><sheetData>',
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>5</v></c></row>',
      '<row r="2"><c r="B2" t="inlineStr"><is><t>Halo</t></is></c></row>',
      '</sheetData></worksheet>',
    ].join('');
    const cells = parseWorksheet(xml, ['Judul']);
    expect(cells).toEqual([
      ['Judul', null, '5'],
      [null, 'Halo'],
    ]);
  });
});

describe('server content fingerprinting (server/content.js)', () => {
  it('recognises Google Sheets and Drive export URLs only', () => {
    expect(sheetExportUrl('https://docs.google.com/spreadsheets/d/ABC123/edit#gid=7')).toEqual({
      exportUrl: 'https://docs.google.com/spreadsheets/d/ABC123/export?format=csv&gid=7',
      id: 'ABC123',
    });
    expect(sheetExportUrl('https://drive.google.com/file/d/FILE123/view')).toEqual({
      exportUrl: 'https://drive.google.com/uc?export=download&id=FILE123',
      id: 'FILE123',
    });
    expect(sheetExportUrl('https://onedrive.live.com/x/file.xlsx')).toBeNull();
    expect(sheetExportUrl('not a url')).toBeNull();
  });

  it('fingerprints an xlsx workbook from its cell content (ignores zip metadata)', async () => {
    const grid = [['Nama', 'Nilai'], ['Ani', 10]];
    const fp = await fingerprintFileBytes('laporan.xlsx', await buildXlsx('Sheet1', grid));
    expect(fp?.kind).toBe('sheet');
    expect(fp?.hash).toBe(hashCells(grid));
    const edited = await fingerprintFileBytes('laporan.xlsx', await buildXlsx('Sheet1', [['Nama', 'Nilai'], ['Ani', 11]]));
    expect(edited?.hash).not.toBe(fp?.hash);
    expect(await fingerprintFileBytes('kosong.csv', new Uint8Array())).toBeNull();
  });

  it('fetches public CSV exports and refuses HTML login pages', async () => {
    const enc = new TextEncoder();
    const okFetch = async () => new Response(enc.encode('Nama,Nilai\nAni,10\n'), { headers: { 'content-type': 'text/csv' } });
    const fp = await fingerprintOnlineSheet('https://docs.google.com/spreadsheets/d/ABC/edit', { fetchImpl: okFetch });
    expect(fp?.hash).toBe(hashCells('Nama,Nilai\nAni,10\n'));
    expect(fp?.kind).toBe('text');

    const loginFetch = async () => new Response('<html>Sign in</html>', { headers: { 'content-type': 'text/html' } });
    expect(await fingerprintOnlineSheet('https://docs.google.com/spreadsheets/d/ABC/edit', { fetchImpl: loginFetch })).toBeNull();

    const failFetch = async () => {
      throw new Error('network');
    };
    expect(await fingerprintOnlineSheet('https://docs.google.com/spreadsheets/d/ABC/edit', { fetchImpl: failFetch })).toBeNull();
    expect(await fingerprintOnlineSheet('https://onedrive.live.com/x/file.xlsx', { fetchImpl: okFetch })).toBeNull();
    expect(contentKindOf('data.csv')).toBe('text');
    expect(contentKindOf('data.xlsx')).toBe('xlsx');
    expect(contentKindOf('data.pdf')).toBe('binary');
  });
});

describe('heatmap helpers (src/lib/heatmap.ts)', () => {
  const counts = new Map<string, number>([
    ['2026-01-02', 1],
    ['2026-01-05', 3],
    ['2026-01-09', 8],
  ]);

  it('heatLevel: empty days are 0 and more valid updates always mean a brighter level', () => {
    expect(heatLevel(0)).toBe(0);
    expect(heatLevel(1, 8)).toBe(1);
    expect(heatLevel(2, 8)).toBe(2);
    expect(heatLevel(4, 8)).toBe(3);
    expect(heatLevel(8, 8)).toBe(4);
    for (let n = 1; n < 10; n += 1) {
      expect(heatLevel(n + 1, 10)).toBeGreaterThanOrEqual(heatLevel(n, 10));
    }
  });

  it('buildHeatMonth covers every calendar day of the month (28/29/30/31)', () => {
    const jan = buildHeatMonth(2026, 0, counts, '2026-01-15');
    expect(jan.title).toBe('Januari 2026');
    const janCells = jan.weeks.flat();
    expect(janCells.filter((c) => c.inMonth)).toHaveLength(31);
    expect(jan.weeks.every((w) => w.length === 7)).toBe(true);
    // January 2026 starts on a Thursday -> 3 leading outside-month cells (Mon-first weeks).
    expect(jan.weeks[0][0].inMonth).toBe(false);
    expect(jan.weeks[0][3]).toMatchObject({ key: '2026-01-01', day: 1, inMonth: true, isToday: false });
    expect(jan.total).toBe(12);
    expect(jan.activeDays).toBe(3);
    const byKey = new Map(janCells.map((c) => [c.key, c]));
    expect(byKey.get('2026-01-02')?.level).toBe(1);
    expect(byKey.get('2026-01-05')?.level).toBeGreaterThanOrEqual(3);
    expect(byKey.get('2026-01-09')?.level).toBe(4);
    expect(byKey.get('2026-01-15')?.isToday).toBe(true);
    expect(byKey.get('2026-01-20')?.isFuture).toBe(true);
    expect(byKey.get('2026-01-04')?.count).toBe(0);

    const feb2026 = buildHeatMonth(2026, 1, new Map(), '2026-01-15');
    expect(feb2026.weeks.flat().filter((c) => c.inMonth)).toHaveLength(28);
    const feb2024 = buildHeatMonth(2024, 1, new Map(), '2024-01-15');
    expect(feb2024.weeks.flat().filter((c) => c.inMonth)).toHaveLength(29);
    const apr = buildHeatMonth(2026, 3, new Map(), '2026-01-15');
    expect(apr.weeks.flat().filter((c) => c.inMonth)).toHaveLength(30);
  });

  it('outside-month cells never carry activity even if counts exist for them', () => {
    const feb = buildHeatMonth(2026, 1, counts, '2026-02-10');
    expect(feb.weeks.flat().filter((c) => c.inMonth).every((c) => c.count === 0)).toBe(true);
    expect(feb.total).toBe(0);
  });

  it('labels, activityMapOf, month navigation and short titles', () => {
    const map = activityMapOf([
      { date: '2026-01-02', count: 2 },
      { date: '2026-01-02', count: 1 },
      { date: '2026-01-03', count: 0 },
    ]);
    expect(map.get('2026-01-02')).toBe(3);
    expect(map.has('2026-01-03')).toBe(false);
    const jan = buildHeatMonth(2026, 0, map, '2026-01-02');
    const cell = jan.weeks.flat().find((c) => c.key === '2026-01-02')!;
    expect(heatCellLabel(cell)).toBe('2 Januari 2026: 3 update isi file');
    const quiet = jan.weeks.flat().find((c) => c.key === '2026-01-04')!;
    expect(heatCellLabel(quiet)).toBe('4 Januari 2026: tidak ada update isi file');
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shortMonthTitle(2026, 0)).toBe('Jan 2026');
  });
});
