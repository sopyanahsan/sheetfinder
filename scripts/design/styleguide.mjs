// Design System board: tokens, badges, typography, components and motion rules.
import { C, F, STATUS, EXT, hexA, fr, R, T, I, iconBtn, pill, badge, ring, segmentedMeter } from './kit.mjs';
import { screenFrame, tabletFrame, stepperCard } from './screens.mjs';

const XL = 42; // left margin inside the board
const XR = 1238; // right edge of content
const W = XR - XL;

const sectionLabel = (x, y, str) => T('Section · ' + str, x, y, str, { size: 10, style: 'SemiBold', color: '#8A93A0', ls: 1.1 });

function panel(name, x, y, w, h, children) {
  return fr(name, x, y, w, h, { fills: [C.card], cornerRadius: 22, strokes: ['#FFFFFF0F'], strokeWeight: 1, strokeAlign: 'inside' }, children);
}

function swatchCard(col, y, row, i) {
  const x = XL + i * 241;
  const dark = ['#141718', '#1C2022', '#181B1C'].includes(col.hex);
  return fr('Swatch ' + col.name, x, y, 231, 78, { fills: [C.card], cornerRadius: 16, strokes: ['#FFFFFF0F'], strokeWeight: 1, strokeAlign: 'inside' }, [
    R('Color', 14, 19, 40, 40, col.hex, 12, { strokes: ['#FFFFFF26'], strokeWeight: 1, strokeAlign: 'inside', ...(col.ring ? { strokes: [col.ring], strokeWeight: 2 } : {}) }),
    T('Name', 66, 16, col.name, { size: 12.5, style: 'SemiBold', color: '#FFFFFF' }),
    T('Hex', 66, 34, col.hex, { family: F.mono, size: 10.5, color: '#9CA3AF' }),
    T('Usage', 66, 49, col.usage, { size: 9.5, color: '#8A93A0', w: 158 }),
  ]);
}

export function buildStyleGuideScreen() {
  const kids = [];

  // ---- header
  kids.push(T('DS/Title', XL, 28, 'SheetFinder · Design System', { family: F.ui, size: 28, style: 'Bold', ls: -0.7 }));
  kids.push(T('DS/Subtitle', XL, 66, 'Token, komponen, dan pola gerak yang dipakai di seluruh layar SheetFinder.', { size: 11.5, color: '#9CA3AF' }));
  kids.push(badge('DS/Version', XR - 122, 34, 122, 24, 'v1.0 · Des 2026', { bg: '#B4FF291A', color: C.lime, border: '#B4FF2940', size: 10 }));
  kids.push(R('DS/Header divider', XL, 92, W, 1, '#FFFFFF0F'));

  // ---- colors
  kids.push(sectionLabel(XL, 106, 'WARNA'));
  const colors = [
    { name: 'Lime', hex: '#B4FF29', usage: 'Aksen, CTA utama, status aktif' },
    { name: 'Ink', hex: '#141718', usage: 'Latar tablet & teks gelap' },
    { name: 'Card', hex: '#1C2022', usage: 'Kartu gelap, modal, input' },
    { name: 'Inner', hex: '#181B1C', usage: 'Kartu detail, stepper' },
    { name: 'Light', hex: '#F4F5F7', usage: 'Panel daftar, nav pill' },
    { name: 'Muted', hex: '#9CA3AF', usage: 'Teks sekunder di latar gelap' },
    { name: 'Purple', hex: '#C58BFF', usage: 'Status Link, chip pekerjaan' },
    { name: 'Amber', hex: '#FFD24D', usage: 'Belum dicek, perhatian 50–79%' },
    { name: 'Red', hex: '#FF4D5E', usage: 'File hilang, error, kritis <50%' },
    { name: 'Blue', hex: '#7CC4FF', usage: 'Chip pekerjaan, badge CSV' },
  ];
  colors.forEach((c, i) => kids.push(swatchCard(c, 128 + Math.floor(i / 5) * 86, Math.floor(i / 5), i % 5)));

  // ---- typography
  kids.push(sectionLabel(XL, 312, 'TIPOGRAFI'));
  const typo = [
    { sample: 'Semua Spreadsheet', o: { family: F.ui, size: 28, style: 'Bold', ls: -0.7, color: '#FFFFFF' }, meta: 'Judul halaman · Figtree Bold 28 · -0.7' },
    { sample: 'Rekap Penjualan Q4', o: { family: F.ui, size: 21, style: 'Bold', ls: -0.4, color: '#FFFFFF' }, meta: 'Judul kartu detail · Figtree Bold 21 · -0.4' },
    { sample: 'Rekap penjualan kuartal keempat.', o: { size: 12.5, style: 'Regular', color: '#D1D5DB' }, meta: 'Isi & catatan · Inter Regular 12.5 · 150%' },
    { sample: 'KELENGKAPAN DATA · 5/5 LENGKAP', o: { size: 9.5, style: 'SemiBold', color: '#9CA3AF', ls: 0.8 }, meta: 'Label mikro · Inter SemiBold 9.5 · +0.8' },
    { sample: 'C:\\Users\\lenovo\\Documents\\Kerja\\penjualan.xlsx', o: { family: F.mono, size: 11.5, color: '#E5E7EB' }, meta: 'Path & URL · Consolas 11.5' },
  ];
  kids.push(panel('DS/Typography', XL, 334, 628, 266, [
    ...typo.flatMap((t, i) => [
      T(`Sample ${i + 1}`, 20, 16 + i * 46, t.sample, t.o),
      T(`Meta ${i + 1}`, 350, 22 + i * 46, t.meta, { size: 9.5, style: 'Regular', color: '#8A93A0', w: 260 }),
    ]),
    R('Divider', 20, 232, 588, 1, '#FFFFFF0F'),
    T('Font note', 20, 240, 'Produksi: Plus Jakarta Sans + Inter (fontsource). Di FigCraft memakai Figtree sebagai pengganti Plus Jakarta Sans.', { size: 9, style: 'Regular', color: '#8A93A0', w: 588 }),
  ]));

  // ---- status badges
  const rx = 686;
  const statusCards = [
    { key: 'ok', style: { bg: STATUS.ok.bgDark, color: STATUS.ok.textOnDark, dot: STATUS.ok.color, border: STATUS.ok.borderDark } },
    { key: 'link', style: { bg: STATUS.link.bgDark, color: STATUS.link.textOnDark, dot: STATUS.link.color, border: STATUS.link.borderDark } },
    { key: 'missing', style: { bg: STATUS.missing.bgDark, color: STATUS.missing.textOnDark, dot: STATUS.missing.color, border: STATUS.missing.borderDark } },
    { key: 'unchecked', style: { bg: STATUS.unchecked.bgDark, color: STATUS.unchecked.textOnDark, dot: STATUS.unchecked.color, border: STATUS.unchecked.borderDark } },
  ];
  kids.push(sectionLabel(rx, 312, 'BADGE STATUS'));
  const darkBadges = [];
  const lightBadges = [];
  let bx = 18, lx = 18;
  for (const b of statusCards) {
    const label = STATUS[b.key].label;
    const bw = Math.round(label.length * 9.5 * 0.56 + 30);
    darkBadges.push(badge('Dark ' + label, bx, 34, bw, 22, label, { ...b.style, size: 9.5 }));
    lightBadges.push(badge('Light ' + label, lx, 64, bw, 22, label, { bg: STATUS[b.key].liteBg, color: STATUS[b.key].liteText, dot: STATUS[b.key].liteDot, border: STATUS[b.key].liteBorder, size: 9.5 }));
    bx += bw + 8;
    lx += bw + 8;
  }
  kids.push(panel('DS/Status badges', rx, 334, 552, 100, [
    T('Dark caption', 18, 14, 'Di kartu gelap', { size: 9, style: 'Medium', color: '#8A93A0' }),
    ...darkBadges,
    ...lightBadges,
  ]));

  // ---- file type badges + radius tokens
  const extKids = [];
  ['XLSX', 'XLS', 'CSV', 'GS', 'LINK'].forEach((ext, i) => {
    const ex = EXT[ext];
    extKids.push(fr('Ext ' + ext, 18 + i * 46, 32, 36, 36, { fills: [ex.bg], cornerRadius: 10, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center' }, [
      T('Ext label', 0, 0, ext, { family: F.ui, size: ext.length > 2 ? 8.5 : 10, style: 'ExtraBold', color: ex.text }),
    ]));
  });
  const radii = ['40 tablet', '30 panel', '26 kartu', '24 detail', '16 baris', '12 input', '8 ikon'];
  let rxp = 18;
  radii.forEach((r) => {
    const w = Math.round(r.length * 5.1 + 20);
    extKids.push(fr('Radius ' + r, rxp, 98, w, 24, { fills: ['#252A2E'], cornerRadius: 12, strokes: ['#FFFFFF0F'], strokeWeight: 1, strokeAlign: 'inside', layout: 'horizontal', mainAlign: 'center', crossAlign: 'center' }, [
      T('Label', 0, 0, r, { size: 9.5, style: 'Medium', color: '#D1D5DB' }),
    ]));
    rxp += w + 6;
  });
  kids.push(panel('DS/Type & radius', rx, 444, 552, 156, [
    T('Ext caption', 18, 13, 'BADGE TIPE FILE · 36×36 · RADIUS 10', { size: 9, style: 'Medium', color: '#8A93A0', ls: 0.4 }),
    ...extKids,
    T('Radius caption', 18, 80, 'SKALA RADIUS (PX)', { size: 9, style: 'Medium', color: '#8A93A0', ls: 0.4 }),
  ]));

  // ---- components & motion
  kids.push(sectionLabel(XL, 620, 'KOMPONEN & GERAK'));

  // buttons
  kids.push(fr('DS/Buttons', XL, 642, 268, 150, { fills: [C.card], cornerRadius: 22, strokes: ['#FFFFFF0F'], strokeWeight: 1, strokeAlign: 'inside' }, [
    T('Caption', 16, 12, 'TOMBOL & AKSI', { size: 9, style: 'Medium', color: '#8A93A0', ls: 0.4 }),
    pill('Primary', 16, 38, 132, 34, 'Buka sekarang', { fill: C.lime, color: C.ink, icon: 'arrowUpRight', iconColor: C.ink, size: 11.5, style: 'Bold', gap: 6 }),
    pill('Ghost', 156, 38, 66, 34, 'Batal', { fill: null, color: C.soft, border: '#FFFFFF26', size: 11.5, style: 'SemiBold' }),
    ...['copy', 'folder', 'edit', 'trash', 'refresh'].map((ic, i) => iconBtn('Icon ' + ic, 16 + i * 36, 86, 30, ic, { bg: '#2A2F33', color: ic === 'trash' ? '#FF9BA4' : C.soft, border: null, radius: 15, iconWeight: 1.5 })),
    T('Note', 16, 126, 'Primary lime · sekunder ghost · ikon bulat 30px.', { size: 9.5, style: 'Regular', color: '#8A93A0', w: 236 }),
  ]));

  // progress rings
  const rings = [
    { x: 18, pct: 91, color: C.lime, state: 'Sehat', stateColor: C.lime },
    { x: 84, pct: 70, color: C.amber, state: 'Perhatian', stateColor: C.amber },
    { x: 150, pct: 34, color: C.red, state: 'Kritis', stateColor: '#FF8A94' },
  ];
  kids.push(fr('DS/Rings', 320, 642, 236, 150, { fills: [C.card], cornerRadius: 22, strokes: ['#FFFFFF0F'], strokeWeight: 1, strokeAlign: 'inside' }, [
    T('Caption', 16, 12, 'PROGRESS RING', { size: 9, style: 'Medium', color: '#8A93A0', ls: 0.4 }),
    ...rings.flatMap((r, i) => [
      ring(`Ring ${r.pct}`, r.x, 34, 52, 5, r.pct, r.color),
      T(`Value ${r.pct}`, r.x, 92, r.pct + '%', { family: F.ui, size: 11, style: 'Bold', color: '#FFFFFF', w: 52, align: 'center' }),
      T(`State ${r.pct}`, r.x - 2, 108, r.state, { size: 8.5, style: 'Medium', color: r.stateColor, w: 56, align: 'center' }),
    ]),
    T('Rule', 16, 128, 'lime ≥80 · amber 50–79 · merah <50', { size: 9, style: 'Regular', color: '#8A93A0' }),
  ]));

  // segmented meters
  const meters = [
    { label: 'Campuran · 9 sehat / 2 hilang', counts: { healthy: 9, missing: 2 } },
    { label: 'Semua hilang · 2 entri', counts: { missing: 2 } },
    { label: 'Kosong · 20 sel redup', counts: {} },
  ];
  kids.push(fr('DS/Segmented meters', 566, 642, 300, 150, { fills: [C.card], cornerRadius: 22, strokes: ['#FFFFFF0F'], strokeWeight: 1, strokeAlign: 'inside' }, [
    T('Caption', 16, 12, 'SEGMENTED METER', { size: 9, style: 'Medium', color: '#8A93A0', ls: 0.4 }),
    ...meters.flatMap((m, i) => [
      T(`Meter label ${i + 1}`, 16, 30 + i * 34, m.label, { size: 9.5, style: 'Medium', color: '#9CA3AF' }),
      segmentedMeter(`Meter ${i + 1}`, 16, 45 + i * 34, 268, 8, m.counts),
    ]),
    T('Rule', 16, 132, '20 sel · celah 3px · hexmix(base → aksen)', { size: 9, style: 'Regular', color: '#8A93A0' }),
  ]));

  // milestone steps
  kids.push(fr('DS/Milestone', 876, 642, 362, 150, { fills: [C.card], cornerRadius: 22, strokes: ['#FFFFFF0F'], strokeWeight: 1, strokeAlign: 'inside' }, [
    T('Caption', 16, 12, 'MILESTONE STEPS · 5 KRITERIA', { size: 9, style: 'Medium', color: '#8A93A0', ls: 0.4 }),
    stepperCard({
      x: 16, y: 30, w: 330, steps: ['done', 'done', 'error', 'done', 'todo'], count: '3/5 lengkap',
      countColor: '#FF8A94', hint: 'Lengkapi: Lokasi, Catatan.', hintColor: '#FF8A94', title: 'KELENGKAPAN DATA · STOK GUDANG 2025',
    }),
  ]));

  kids.push(T('Motion note', XL, 802, 'Gerak: spring 0.55 dtk + stagger 0.035 dtk/digit (Odometer) · soft 0.7 dtk (ring) · sel meter berurutan 18 ms · warna status 0.35 dtk · hanya dipicu perubahan nilai, tanpa loop.', { size: 9.5, style: 'Regular', color: '#8A93A0', w: W }));

  return screenFrame('09 · Design System', [tabletFrame(kids)]);
}
