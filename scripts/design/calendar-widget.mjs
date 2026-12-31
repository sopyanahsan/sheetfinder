// Frame 11: the Calendar + Clock summary widget, shown at its real 348px width, at the
// full-row width it takes between 961 and 1279px, and at 2x for detail review.
import { C, F, hexA, fr, R, E, T, ring } from './kit.mjs';

const W = 1360;
const H = 910;
const CARD_BG = '#1C2022F5';

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const DEC_2026 = [
  [30, 1, 2, 3, 4, 5, 6],
  [7, 8, 9, 10, 11, 12, 13],
  [14, 15, 16, 17, 18, 19, 20],
  [21, 22, 23, 24, 25, 26, 27],
  [28, 29, 30, 31, 1, 2, 3],
];

function sectionLabel(text, y) {
  return T('Section/' + text, 40, y, text, { size: 11, style: 'SemiBold', color: '#8A93A0' });
}

function divider(y) {
  return R('Divider', 40, y, 1280, 1, '#FFFFFF10');
}

function cardSurface(name, x, y, w, h) {
  return fr(name, x, y, w, h, {
    fills: [CARD_BG], cornerRadius: 24, strokes: ['#FFFFFF12'], strokeWeight: 1, strokeAlign: 'inside', clip: true,
  });
}

// ---------------------------------------------------------------- KPI card placeholder
function kpiCard(x, y, w, h) {
  const kids = [];
  const inner = w - 36;
  const kpis = [['Total Spreadsheet', '11'], ['File Lokal', '7'], ['Link Online', '4']];
  kpis.forEach(([label, value], i) => {
    const kx = 18 + i * (inner / 3 + 8);
    kids.push(T(`KPI/${i + 1} label`, kx, 11, label, { size: 10.5, style: 'Medium', color: C.muted }));
    kids.push(T(`KPI/${i + 1} value`, kx, 23, value, { family: F.ui, size: 23, style: 'Bold', color: C.white, ls: -0.6 }));
  });

  const bars = [
    { label: 'Administrasi HR', count: 3, pct: 1 },
    { label: 'Anggaran 2027', count: 2, pct: 2 / 3 },
    { label: 'Laporan Q4', count: 2, pct: 2 / 3 },
  ];
  const bw = (inner - 24) / 3.19;
  const widths = [bw, bw * 1.25, bw * 0.94];
  let bx = 18;
  bars.forEach((b, i) => {
    kids.push(T(`Bars/${i + 1} label`, bx, 58, b.label, { size: 10, style: 'Medium', color: C.muted }));
    kids.push(T(`Bars/${i + 1} count`, bx + widths[i] - 22, 58, String(b.count), { size: 10, style: 'SemiBold', color: C.soft, w: 22, align: 'right' }));
    const track = [];
    track.push(R(`Bars/${i + 1} fill`, 1, 1, Math.max(4, (widths[i] - 2) * b.pct), 6, C.lime, 3));
    kids.push(fr(`Bars/${i + 1} track`, bx, 73, widths[i], 8, { fills: [C.bar], cornerRadius: 4, clip: true }, track));
    bx += widths[i] + 12;
  });

  const chips = [['AH', '#7CE0C3'], ['AZ', '#7CC4FF'], ['LP', '#FFD24D'], ['MS', '#C58BFF']];
  chips.forEach(([initials, color], i) => {
    kids.push(fr(`Job chip ${initials}`, 18 + i * 19, 90, 22, 22, {
      fills: [color], cornerRadius: 11, strokes: [C.card], strokeWeight: 2, strokeAlign: 'inside', clip: true,
    }, [T('Initials', 0, 5.5, initials, { family: F.ui, size: 8.5, style: 'ExtraBold', color: C.ink, w: 22, align: 'center' })]));
  });
  kids.push(T('Job chips more', 103, 93.5, '+2 pekerjaan lain', { size: 9.5, style: 'Medium', color: C.muted }));

  return fr('KPI Card', x, y, w, h, {
    fills: [CARD_BG], cornerRadius: 24, strokes: ['#FFFFFF12'], strokeWeight: 1, strokeAlign: 'inside', clip: true,
  }, kids);
}

// ---------------------------------------------------------------- Jam Kerja placeholder
function workCard(x, y, w, h) {
  const kids = [];
  const inner = w - 36;
  kids.push(ring('Work/Progress ring', 18, 12, 38, 3.5, 100, C.lime));
  kids.push(T('Work/Label', 66, 10, 'Jam Kerja', { size: 11.5, style: 'SemiBold', color: '#E5E7EB' }));
  kids.push(T('Work/Clock', 66, 22, '23:14:23', { family: F.ui, size: 25, style: 'Bold', ls: -0.4, lh: 30 }));

  kids.push(fr('Work/Badge', w - 18 - 28 - 10 - 70, 12, 70, 20, {
    fills: [hexA(C.muted, 0.12)], cornerRadius: 10, strokes: [hexA(C.muted, 0.3)], strokeWeight: 1, strokeAlign: 'inside',
    layout: 'horizontal', mainAlign: 'center', crossAlign: 'center', gap: 5,
  }, [E('Badge dot', 0, 0, 5, 5, C.muted), T('Badge label', 0, 0, 'Selesai', { size: 9.5, style: 'SemiBold', color: C.muted })]));
  kids.push(fr('Work/Info', w - 18 - 28, 12, 28, 28, {
    fills: [C.cardHover], cornerRadius: 14, strokes: ['#FFFFFF1A'], strokeWeight: 1, strokeAlign: 'inside',
    layout: 'horizontal', mainAlign: 'center', crossAlign: 'center',
  }, [T('Info glyph', 0, 0, 'i', { family: F.ui, size: 11, style: 'Bold', color: C.soft })]));

  const segW = (inner - 8 * 3) / 9;
  for (let i = 0; i < 9; i++) {
    const fill = i === 3 ? C.amber : C.lime;
    kids.push(fr(`Work/Seg ${i + 1}`, 18 + i * (segW + 3), 59, segW, 8, { fills: [C.bar], cornerRadius: 2.5, clip: true }, [
      R('Fill', 0, 0, segW, 8, fill, 2.5),
    ]));
  }

  const pillW = 104;
  const miniW = (inner - pillW - 18) / 3;
  const minis = [['09.00', 'Masuk', C.lime], ['12.00', 'Istirahat', C.amber], ['18.00', 'Pulang', C.purple]];
  minis.forEach(([value, label, dot], i) => {
    const mx = 18 + i * (miniW + 6);
    kids.push(fr(`Work/Mini ${label}`, mx, 77, miniW, 36, {
      fills: ['#22272A'], cornerRadius: 13, strokes: ['#FFFFFF0D'], strokeWeight: 1, strokeAlign: 'inside',
    }, [
      T('Value', 6, 9.5, value, { family: F.ui, size: 15, style: 'Bold', lh: 18 }),
      E('Dot', 40, 15, 6, 6, dot),
      T('Label', 50, 11.5, label, { size: 9.5, style: 'Medium', color: C.soft }),
    ]));
  });
  kids.push(fr('Work/Status pill', 18 + inner - pillW, 78, pillW, 34, {
    fills: [C.light], cornerRadius: 17, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center',
  }, [T('Pill label', 0, 0, 'Selesai', { family: F.ui, size: 10.5, style: 'Bold', color: C.ink })]));

  return fr('Jam Kerja Card', x, y, w, h, {
    fills: [C.card], cornerRadius: 24, strokes: ['#FFFFFF12'], strokeWeight: 1, strokeAlign: 'inside', clip: true,
  }, kids);
}

// ---------------------------------------------------------------- calendar month table
function monthTable(name, ox, oy, w, rows, rowH, options) {
  const { thH, thFont, tdFont, tdLine, padTop, title, titleFont, titleLine, todayW, todayH, todayFont, todayRadius } = options;
  const kids = [];
  kids.push(T(name + '/Title', ox, oy, title, { family: F.ui, size: titleFont, style: 'Bold', color: C.white, ls: -0.2, lh: titleLine }));

  const cw = w / 7;
  const thY = oy + titleLine;
  WEEKDAYS.forEach((d, i) => {
    kids.push(T(`${name}/Weekday ${d}`, ox + i * cw, thY, d, {
      size: thFont, style: 'SemiBold', color: '#8A93A0', w: cw, align: 'center', lh: thH,
    }));
  });

  const gridTop = thY + padTop;
  rows.forEach((row, r) => {
    row.forEach((day, c) => {
      const isOutside = (r === 0 && c === 0) || (r === 4 && c >= 4);
      const cy = gridTop + r * rowH + (rowH - tdLine) / 2;
      kids.push(T(`${name}/Day ${r}-${c}`, ox + c * cw, cy, String(day), {
        size: tdFont, style: 'Medium', color: isOutside ? '#808A96' : C.soft, w: cw, align: 'center', lh: tdLine,
      }));
    });
  });

  // Today: 31 Desember 2026, row 4 (index 4), Thursday (column 3, Monday-first).
  const todayCx = ox + (3 + 0.5) * cw;
  const todayCy = gridTop + 4 * rowH + rowH / 2;
  kids.push(fr(name + '/Today', todayCx - todayW / 2, todayCy - todayH / 2, todayW, todayH, {
    fills: [C.lime], cornerRadius: todayRadius, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center',
  }, [T('Today label', 0, 0, '31', { family: F.ui, size: todayFont, style: 'ExtraBold', color: C.ink })]));

  return kids;
}

// ---------------------------------------------------------------- compact calendar card (348 × 122, or 2x)
function calendarCompactCard(x, y, s = 1) {
  const w = 348 * s;
  const h = 122 * s;
  const padX = 16 * s;
  const padY = 9 * s;
  const gap = 14 * s;
  const contentW = w - padX * 2;
  const monthW = (contentW - gap) * (1.22 / 2.12);
  const kids = [];
  kids.push(...monthTable('Calendar/Compact', padX, padY, monthW, DEC_2026, 16 * s, {
    title: 'Desember 2026', titleFont: 12 * s, titleLine: 14 * s,
    thH: 10 * s, thFont: 9 * s, padTop: 10 * s,
    tdFont: 10 * s, tdLine: 13 * s,
    todayW: 19 * s, todayH: 15 * s, todayFont: 9.5 * s, todayRadius: 5 * s,
  }));

  // Right column: label, clock, weekday, full date; centered in the 104px content box.
  const nowX = padX + monthW + gap;
  kids.push(E('Clock/Dot', nowX, padY + 6.5 * s, 5 * s, 5 * s, C.lime));
  kids.push(T('Clock/Label', nowX + 10 * s, padY + 3.5 * s, 'Waktu lokal', { size: 9.5 * s, style: 'Medium', color: C.muted, lh: 11 * s }));
  kids.push(T('Clock/Time', nowX, padY + 18 * s, '23:14', { family: F.ui, size: 28 * s, style: 'Bold', color: C.white, ls: -0.9 * s, lh: 29 * s }));
  kids.push(T('Clock/Seconds', nowX + 80 * s, padY + 33 * s, ':23', { family: F.ui, size: 11.5 * s, style: 'SemiBold', color: C.muted, lh: 14 * s }));
  kids.push(T('Date/Weekday', nowX, padY + 66 * s, 'Kamis', { family: F.ui, size: 10 * s, style: 'Bold', color: C.lime, lh: 13 * s }));
  kids.push(T('Date/Full', nowX, padY + 79 * s, '31 Desember 2026', { size: 10 * s, style: 'Medium', color: C.soft, lh: 13 * s }));

  return fr(s > 1 ? 'Calendar Card (2x detail)' : 'Calendar Clock Card', x, y, w, h, {
    fills: [C.card], cornerRadius: 24 * s, strokes: ['#FFFFFF12'], strokeWeight: 1, strokeAlign: 'inside', clip: true,
  }, kids);
}

// ---------------------------------------------------------------- wide (full-row) calendar card, 925 × 122
function calendarWideCard(x, y, w = 925) {
  const h = 122;
  const padX = 16;
  const padY = 9;
  const monthW = 340;
  const nowX = padX + monthW + 30;
  const rowH = 15.2;
  const kids = [];

  kids.push(...monthTable('Calendar/Wide', padX, padY, monthW, DEC_2026, rowH, {
    title: 'Desember 2026', titleFont: 14, titleLine: 16,
    thH: 12, thFont: 9.5, padTop: 12,
    tdFont: 11, tdLine: 12,
    todayW: 21, todayH: 15, todayFont: 10.5, todayRadius: 5,
  }));

  // Clock at the left of the wide half, date flush to the right edge with a hairline divider.
  kids.push(E('WideClock/Dot', nowX, padY + 30, 5, 5, C.lime));
  kids.push(T('WideClock/Label', nowX + 10, padY + 27, 'Waktu lokal', { size: 10, style: 'Medium', color: C.muted, lh: 12 }));
  kids.push(T('WideClock/Time', nowX, padY + 39, '23:14', { family: F.ui, size: 34, style: 'Bold', color: C.white, ls: -1.1, lh: 36 }));
  kids.push(T('WideClock/Seconds', nowX + 96, padY + 57, ':23', { family: F.ui, size: 13, style: 'SemiBold', color: C.muted, lh: 16 }));

  const borderX = w - padX - 141;
  kids.push(R('Wide/Divider', borderX, padY + 10, 1, 84, '#FFFFFF12'));
  const dateX = borderX + 24;
  kids.push(T('WideDate/Weekday', dateX, padY + 36, 'Kamis', { family: F.ui, size: 14, style: 'Bold', color: C.white, lh: 18 }));
  kids.push(T('WideDate/Full', dateX, padY + 56, '31 Desember 2026', { size: 13, style: 'Medium', color: C.muted, lh: 17 }));

  return fr('Calendar Clock Card (wide)', x, y, w, h, {
    fills: [C.card], cornerRadius: 24, strokes: ['#FFFFFF12'], strokeWeight: 1, strokeAlign: 'inside', clip: true,
  }, kids);
}

// ---------------------------------------------------------------- token list + rules
function tokenList(x, y) {
  const kids = [T('Tokens/Title', x, y, 'Token yang dipakai', { size: 11, style: 'Bold', color: C.white })];
  const rows = [
    ['#B4FF29', 'Lime', 'Hari ini, titik waktu, aksen'],
    ['#1C2022', 'Card', 'Permukaan kartu (96% opasitas)'],
    ['#FFFFFF', 'White', 'Jam dan judul bulan'],
    ['#D1D5DB', 'Soft', 'Tanggal dan angka kalender'],
    ['#9CA3AF', 'Muted', 'Label waktu lokal'],
    ['#8A93A0', 'Dim', 'Header hari'],
    ['#808A96', 'Outside', 'Tanggal bulan lain'],
  ];
  rows.forEach(([color, name, use], i) => {
    const ry = y + 20 + i * 18;
    kids.push(R(`Swatch ${name}`, x, ry + 1, 10, 10, color, 3, { strokes: [color === '#1C2022' ? '#FFFFFF26' : color], strokeWeight: 1, strokeAlign: 'inside' }));
    kids.push(T(`Token ${name}`, x + 16, ry, name, { size: 10, style: 'SemiBold', color: C.soft, w: 54 }));
    kids.push(T(`Hex ${name}`, x + 72, ry, color, { family: F.mono, size: 9.5, style: 'Regular', color: C.dim, w: 62 }));
    kids.push(T(`Use ${name}`, x + 134, ry, use, { size: 10, style: 'Regular', color: C.muted }));
  });
  return kids;
}

function ruleList(x, y, w) {
  const kids = [T('Rules/Title', x, y, 'Aturan dan perilaku', { size: 11, style: 'Bold', color: C.white })];
  const rules = [
    'Satu jam saja: 23:14:23, detik lebih kecil dan meredup.',
    'Tanggal lengkap: Kamis, 31 Desember 2026.',
    'Kalender Senin sampai Minggu; hari ini blok lime 19 × 15.',
    'Kalender 5 atau 6 baris; bulan pendek tetap 5 baris.',
    'Tinggi 122 px, radius 24 px, sejajar dua kartu lain.',
    '1280 px ke atas: tiga kartu sejajar.',
    '961–1279 px: Jam Kerja tetap di kanan, kalender melebar di baris kedua.',
    '960 px ke bawah: tiga kartu menumpuk; jam dan tanggal tetap di kanan kalender.',
    'Jam berdetak tiap detik dari waktu perangkat; kalender dihitung ulang saat hari berganti.',
  ];
  let ry = y + 24;
  rules.forEach((text, i) => {
    kids.push(E(`Rule dot ${i + 1}`, x + 1, ry + 5, 4, 4, C.lime));
    kids.push(T(`Rule ${i + 1}`, x + 12, ry, text, { size: 10.5, style: 'Regular', color: C.soft, w: w - 12, lh: 16 }));
    ry += 23;
  });
  return kids;
}

export function buildCalendarWidgetScreen() {
  const kids = [];

  kids.push(T('Header/Title', 40, 32, 'Widget Kalender & Jam', { family: F.ui, size: 30, style: 'Bold', ls: -0.7 }));
  kids.push(T('Header/Subtitle', 40, 75, 'Kartu baru di baris ringkasan, di samping Jam Kerja. Satu jam, kalender bulan berjalan, tanggal lengkap.', { size: 12.5, style: 'Regular', color: C.muted }));
  kids.push(fr('Header/Tag', 1184, 38, 136, 24, {
    fills: ['#1C2022'], cornerRadius: 12, strokes: ['#FFFFFF12'], strokeWeight: 1, strokeAlign: 'inside',
    layout: 'horizontal', mainAlign: 'center', crossAlign: 'center',
  }, [T('Tag label', 0, 0, 'Frame 11 · v1', { size: 10, style: 'SemiBold', color: C.soft })]));
  kids.push(divider(106));

  kids.push(sectionLabel('A. Baris ringkasan 1360 px: tiga kartu sejajar, tinggi 122 px', 122));
  kids.push(kpiCard(40, 146, 406, 122));
  kids.push(workCard(460, 146, 502, 122));
  kids.push(calendarCompactCard(976, 146, 1));
  kids.push(divider(290));

  kids.push(sectionLabel('B. Mode lebar 925 px: kartu memenuhi baris saat viewport 961–1279 px', 306));
  kids.push(calendarWideCard(40, 326, 925));
  kids.push(...tokenList(992, 322));
  kids.push(divider(470));

  kids.push(sectionLabel('C. Mode ringkas 2× untuk detail (348 × 122 px menjadi 696 × 244 px)', 486));
  kids.push(calendarCompactCard(40, 506, 2));
  kids.push(...ruleList(770, 506, 550));

  kids.push(divider(868));
  kids.push(T('Footer/Left', 40, 879, 'SheetFinder · Widget Kalender & Jam', { size: 10, style: 'Medium', color: C.dim }));
  kids.push(T('Footer/Right', 1132, 879, '1360 × 910 · 2× preview', { size: 10, style: 'Medium', color: C.dim }));

  return fr('11 · Widget Kalender & Jam', 0, 0, W, H, { fills: [C.dark], clip: true }, kids);
}
