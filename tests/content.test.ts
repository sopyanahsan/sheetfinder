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
  addUtcDays,
  buildHeatCalendar,
  heatDayLabel,
  mondayOfUtc,
  utcDay,
  utcDayKey,
  weeksForWidth,
  HEAT_DEFAULT_WEEKS,
  HEAT_FULL_BRIGHT_COUNT,
  HEAT_MAX_WEEKS,
  HEAT_MIN_WEEKS,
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

describe('heat heat-calendar helpers (src/lib/heatmap.ts)', () => {
  it('utcDay / utcDayKey / addUtcDays / mondayOfUtc use UTC calendar days', () => {
    expect(utcDayKey(utcDay('2026-01-15'))).toBe('2026-01-15');
    expect(utcDay('2026-01-15T23:59:59Z').toISOString()).toBe('2026-01-15T00:00:00.000Z');
    expect(utcDayKey(addUtcDays(utcDay('2026-01-31'), 1))).toBe('2026-02-01');
    // 2026-01-15 is a Thursday: the Monday of that week is 2026-01-12.
    expect(utcDayKey(mondayOfUtc(utcDay('2026-01-15')))).toBe('2026-01-12');
    expect(utcDayKey(mondayOfUtc(utcDay('2026-01-18')))).toBe('2026-01-12');
    expect(utcDayKey(mondayOfUtc(utcDay('2026-01-19')))).toBe('2026-01-19');
  });

  it('weeksForWidth fills a panel with 11px cells + 1.5px gaps, clamped to 8..48 weeks', () => {
    expect(weeksForWidth(0)).toBe(HEAT_DEFAULT_WEEKS);
    expect(weeksForWidth(Number.NaN)).toBe(HEAT_DEFAULT_WEEKS);
    expect(weeksForWidth(100)).toBe(HEAT_MIN_WEEKS);
    // 338px panel: floor((338 + 1.5) / 12.5) = 27 weeks.
    expect(weeksForWidth(338)).toBe(27);
    // 647px panel fills the 48-week cap (~1 year of activity).
    expect(weeksForWidth(647)).toBe(HEAT_MAX_WEEKS);
  });

  it('activityMapOf merges duplicate dates and ignores zero/negative buckets', () => {
    const map = activityMapOf([
      { date: '2026-01-02', count: 2 },
      { date: '2026-01-02', count: 1 },
      { date: '2026-01-03', count: 0 },
      { date: '2026-01-04', count: -3 },
    ]);
    expect(map.get('2026-01-02')).toBe(3);
    expect(map.has('2026-01-03')).toBe(false);
    expect(map.has('2026-01-04')).toBe(false);
  });

  it('buildHeatCalendar: Monday-first weekly grid (weeks x 7) ending on the given UTC day', () => {
    const model = buildHeatCalendar(
      [
        { date: '2026-01-12', count: 1 }, // Monday of the last week
        { date: '2026-01-15', count: 3 }, // Thursday = endDate
        { date: '2026-01-16', count: 9 }, // after endDate -> hidden/ignored
        { date: '2025-12-01', count: 5 }, // before the grid -> ignored
      ],
      '2026-01-15',
      4,
    );
    expect(model.weeks).toBe(4);
    expect(model.values).toHaveLength(4);
    expect(model.values.every((row) => row.length === 7)).toBe(true);
    // 4 columns ending on the week of Thu 2026-01-15 -> grid starts Mon 2025-12-22.
    expect(model.startKey).toBe('2025-12-22');
    expect(model.endKey).toBe('2026-01-15');
    expect(model.maxCount).toBe(HEAT_FULL_BRIGHT_COUNT);
    expect(HEAT_FULL_BRIGHT_COUNT).toBe(25);
    expect(model.total).toBe(4);
    expect(model.activeDays).toBe(2);
    expect(model.counts[3][0]).toBe(1);
    expect(model.counts[3][3]).toBe(3);
    // Future days of the current week stay empty even if the API sent a count for them.
    expect(model.counts[3][4]).toBe(0);
    // Absolute scale: 25 updates/day = 1 (full bright); 3 updates = 3/25; 1 update = 1/25.
    expect(model.values[3][3]).toBeCloseTo(3 / 25);
    expect(model.values[3][0]).toBeCloseTo(1 / 25);
    expect(model.values[3][4]).toBe(0);
    expect(model.counts.flat().filter((c) => c > 0)).toHaveLength(2);
  });

  it('buildHeatCalendar: absolute scale 0..25 (25 = full bright, 0 = dark, >25 saturates)', () => {
    const empty = buildHeatCalendar([], '2026-01-15', 2);
    expect(empty.maxCount).toBe(25);
    expect(empty.total).toBe(0);
    expect(empty.activeDays).toBe(0);
    expect(empty.values.flat().every((v) => v === 0)).toBe(true);

    // 1 update is dim (1/25), 7 updates = 7/25 (tooltip round-trips to 7), 25 updates = full bright.
    const light = buildHeatCalendar([{ date: '2026-01-15', count: 1 }], '2026-01-15', 1);
    expect(light.values[0][3]).toBeCloseTo(1 / 25);
    const busy = buildHeatCalendar([{ date: '2026-01-15', count: 7 }], '2026-01-15', 1);
    expect(busy.values[0][3]).toBeCloseTo(7 / 25);
    expect(Math.round(busy.values[0][3] * busy.maxCount)).toBe(7);
    const bright = buildHeatCalendar([{ date: '2026-01-15', count: 25 }], '2026-01-15', 1);
    expect(bright.values[0][3]).toBe(1);
    // More than 25 updates stays at full brightness but the day total keeps the real count.
    const over = buildHeatCalendar([{ date: '2026-01-15', count: 40 }], '2026-01-15', 1);
    expect(over.values[0][3]).toBe(1);
    expect(over.maxCount).toBe(25);
    expect(over.total).toBe(40);
  });

  it('heatDayLabel formats UTC day keys in Indonesian short months', () => {
    expect(heatDayLabel('2026-01-15')).toBe('15 Jan 2026');
    expect(heatDayLabel('2026-08-01')).toBe('1 Agu 2026');
    expect(heatDayLabel('2026-12-31')).toBe('31 Des 2026');
  });
});
