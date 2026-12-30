// Desktop screens for SheetFinder, composed from the dashboard reference and the widget kit.
// Layout v2: compact KPI/readiness strip on top, one full-width panel below that can show
// the filtered entries as preview cards (Grid) or preview rows (List). Every number comes
// from data.mjs, which mirrors the selectors the app will implement.
import { C, F, STATUS, EXT, hexA, fr, R, E, T, I, iconBtn, pill, badge, badgeW, ring, segmentedMeter } from './kit.mjs';
import { DATA, viewData, searchData, sortDefault, summarize, completeness, shortLocation } from './data.mjs';

export const SCREEN_W = 1360;
export const SCREEN_H = 910;
const X0 = 42;
const X1 = 1238;
const CONTENT_CX = 640;

// vertical rhythm inside the tablet frame (y relative to the tablet frame)
const KPI_Y = 136;
const KPI_H = 122;
const KPI_W = 688;
const READY_X = 746;
const READY_W = 492;
const FILTER_Y = 266;
const PANEL_Y = 310;
const PANEL_W = 1196;
const PANEL_H = 486;

// panel content grids (coordinates relative to the main panel)
const GRID = { padX: 16, top: 48, cols: 4, cw: 282, stepX: 294, ch: 138, stepY: 147 };
const LIST = { padX: 16, top: 50, rw: 1164, rh: 52, pitch: 57 };

const NAV_TABS = [
  { id: 'all', label: 'Semua', w: 76 },
  { id: 'local', label: 'Lokal', w: 66 },
  { id: 'link', label: 'Link', w: 60 },
  { id: 'frequent', label: 'Sering Dibuka', w: 116 },
  { id: 'attention', label: 'Perlu Dicek', w: 104 },
];

// ---------------------------------------------------------------- top bar
function topBar(active) {
  const kids = [];
  kids.push(fr('Brand/Logo', X0, 44, 28, 28, { fills: [C.lime], cornerRadius: 8, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center' }, [
    I('Logo mark', 0, 0, C.ink, 'table', { weight: 1.7 }),
  ]));
  kids.push(T('Brand/Name', 78, 45, 'SheetFinder', { family: F.ui, size: 18, style: 'Bold', ls: -0.3 }));

  const totalW = NAV_TABS.reduce((a, t) => a + t.w, 0) + 8;
  const pillX = CONTENT_CX - totalW / 2;
  const pillKids = [];
  let cx = 4;
  for (const t of NAV_TABS) {
    const isActive = t.id === active;
    pillKids.push(fr(`Nav/Tab ${t.label}`, cx, 4, t.w, 32, {
      fills: isActive ? [C.lime] : [], cornerRadius: 16,
      layout: 'horizontal', mainAlign: 'center', crossAlign: 'center', gap: 6,
    }, [
      ...(isActive ? [E('Active dot', 0, 0, 5, 5, C.ink)] : []),
      T('Nav label', 0, 0, t.label, { size: 12, style: 'SemiBold', color: isActive ? C.ink : '#5B6470' }),
    ]));
    cx += t.w;
  }
  kids.push(fr('Nav Pill', pillX, 38, totalW, 40, {
    fills: [C.light], cornerRadius: 20,
    effects: [{ type: 'dropShadow', color: '#00000059', offset: [0, 8], radius: 18 }],
  }, pillKids));

  const utils = [['refresh', 'Verifikasi lokasi'], ['download', 'Ekspor JSON'], ['upload', 'Impor JSON'], ['clock', 'Aktivitas']];
  utils.forEach(([ic, label], i) => {
    const ux = X1 - (utils.length - i) * 32 - (utils.length - 1 - i) * 6;
    kids.push(iconBtn('Utility/' + label, ux, 42, 32, ic, { bg: C.card, color: '#CBD2DA', border: '#FFFFFF1A' }));
  });
  return kids;
}

function pageHeader(title) {
  return [
    T('Header/Title', X0, 90, title, { family: F.ui, size: 28, style: 'Bold', ls: -0.6 }),
    iconBtn('Header/Sort', 1014, 91, 36, 'sort', { bg: C.card, color: C.soft, border: '#FFFFFF1A' }),
    pill('Header/Add', 1060, 91, 178, 36, 'Tambah spreadsheet', { fill: C.card, color: '#FFFFFF', border: '#FFFFFF26', icon: 'plus', iconColor: C.lime, size: 12, style: 'SemiBold', gap: 7 }),
  ];
}

// ---------------------------------------------------------------- compact KPI strip
function kpiCard(s) {
  const kids = [];
  const cols = [18, 236, 454];
  s.kpis.forEach((k, i) => {
    kids.push(T(`KPI ${i + 1} label`, cols[i], 11, k.label, { size: 10.5, color: '#9CA3AF', style: 'Medium' }));
    kids.push(T(`KPI ${i + 1} value`, cols[i], 23, String(k.value), { family: F.ui, size: 23, style: 'Bold', color: k.color || '#FFFFFF', ls: -0.6 }));
  });
  const barCols = [{ x: 18, w: 196 }, { x: 226, w: 246 }, { x: 486, w: 184 }];
  s.bars.forEach((b, i) => {
    const bc = barCols[i];
    kids.push(T(`Bars/${i + 1} label`, bc.x, 57, b.label, { size: 10, color: '#9CA3AF', style: 'Medium' }));
    kids.push(T(`Bars/${i + 1} count`, bc.x + bc.w - 22, 57, String(b.count), { size: 10, color: '#D1D5DB', style: 'SemiBold', w: 22, align: 'right' }));
    const trackKids = [];
    if (b.pct > 0) trackKids.push(R(`Bars/${i + 1} fill`, 1, 1, Math.max(4, (bc.w - 2) * (b.pct / 100)), 6, C.lime, 3));
    kids.push(fr(`Bars/${i + 1} track`, bc.x, 72, bc.w, 8, { fills: [C.bar], cornerRadius: 4, clip: true }, trackKids));
  });
  if (s.chips.length) {
    const step = 19, size = 22;
    s.chips.forEach((ch, i) => {
      kids.push(fr(`Job chip ${ch.initials}`, 18 + i * step, 90, size, size, {
        fills: [ch.color], cornerRadius: size / 2, strokes: ['#1C2022'], strokeWeight: 2, strokeAlign: 'inside', clip: true,
      }, [
        T('Initials', 0, 6, ch.initials, { family: F.ui, size: 8.5, style: 'ExtraBold', color: C.ink, w: size, align: 'center' }),
      ]));
    });
    const more = s.otherJobs > 0 ? `+${s.otherJobs} pekerjaan lain` : `${s.jobs.length} pekerjaan`;
    kids.push(T('Job chips more', 18 + s.chips.length * step + 9, 94, more, { size: 9.5, color: '#9CA3AF', style: 'Medium' }));
  } else {
    kids.push(T('Job chips empty', 18, 94, 'Belum ada pekerjaan untuk ditampilkan', { size: 9.5, color: '#6B7280', style: 'Medium' }));
  }
  return fr('KPI Card', X0, KPI_Y, KPI_W, KPI_H, { fills: ['#1C2022F5'], cornerRadius: 24, strokes: ['#FFFFFF12'], strokeWeight: 1, strokeAlign: 'inside', clip: true }, kids);
}

function readinessCard(s, viewId) {
  const kids = [];
  const { pct, ringColor, badge: bd, mini } = s;
  kids.push(ring('Readiness/Progress ring', 18, 12, 38, 3.5, pct, pct > 0 ? ringColor : '#2A2F33'));
  kids.push(T('Readiness/Label', 66, 10, 'Kesiapan Koleksi', { size: 11.5, color: '#E5E7EB', style: 'SemiBold' }));
  kids.push(T('Readiness/Value', 66, 21, pct + '%', { family: F.ui, size: 25, style: 'Bold', color: pct === 0 ? '#9CA3AF' : '#FFFFFF', ls: -0.8 }));
  const bw = badgeW(bd.label, true, 9.5);
  kids.push(badge('Readiness/Status badge', READY_W - 18 - 28 - 8 - bw, 12, bw, 20, bd.label, { bg: hexA(bd.color, 0.12), color: bd.color, dot: bd.color, border: hexA(bd.color, 0.3), size: 9.5 }));
  kids.push(iconBtn('Readiness/Info', READY_W - 18 - 28, 10, 28, 'info', { bg: C.cardHover, color: C.soft, border: '#FFFFFF1A', iconWeight: 1.5 }));
  kids.push(segmentedMeter('Readiness/Meter', 18, 57, READY_W - 36, 8, { healthy: s.healthy, unchecked: s.unchecked, missing: s.missing }));

  const activeMini = viewId === 'local' ? 'local' : viewId === 'link' ? 'link' : viewId === 'attention' ? 'missing' : null;
  const miniCards = [
    { key: 'local', label: 'Lokal', value: mini.local, dot: C.lime },
    { key: 'link', label: 'Link', value: mini.link, dot: C.purple },
    { key: 'missing', label: 'Hilang', value: mini.missing, dot: C.red },
  ];
  const cw = 107, gap = 8, baseY = 116;
  miniCards.forEach((m, i) => {
    const active = m.key === activeMini;
    const h = active ? 40 : 36;
    const y = baseY - h;
    const textColor = active ? C.ink : m.value === 0 ? '#6B7280' : '#FFFFFF';
    kids.push(fr('Readiness/Mini ' + m.label, 18 + i * (cw + gap), y, cw, h, {
      fills: [active ? C.lime : '#252A2E'], cornerRadius: 13,
      ...(active ? {} : { strokes: ['#FFFFFF0D'], strokeWeight: 1, strokeAlign: 'inside' }),
      clip: true,
    }, [
      T('Value', 10, Math.round(h / 2 - 9), String(m.value), { family: F.ui, size: 15, style: 'Bold', color: textColor }),
      E('Dot', cw - 50, h / 2 - 3, 6, 6, active ? C.ink : m.dot),
      T('Label', cw - 41, h / 2 - 7, m.label, { size: 9.5, style: 'Medium', color: active ? '#2F3A16' : '#9CA3AF', w: 34 }),
    ]));
  });
  kids.push(pill('Readiness/Check button', 366, 78, 108, 34, 'Cek lokasi', { fill: C.light, color: C.ink, icon: 'refresh', iconColor: C.ink, size: 11, style: 'Bold', gap: 5 }));
  return fr('Readiness Card', READY_X, KPI_Y, READY_W, KPI_H, { fills: [C.card], cornerRadius: 24, strokes: ['#FFFFFF12'], strokeWeight: 1, strokeAlign: 'inside', clip: true }, kids);
}

// ---------------------------------------------------------------- filters
function filterBar({ activeCount = 0, query = '' } = {}) {
  const kids = [
    T('Filters/Label', X0, FILTER_Y + 11, 'Active filters', { size: 11.5, color: C.soft, style: 'Medium' }),
    badge('Filters/Badge', 126, FILTER_Y + 8, 22, 20, String(activeCount), { bg: activeCount ? C.lime : C.light, color: C.ink, size: 10.5, style: 'Bold' }),
  ];
  const controls = [
    { type: 'select', label: 'Semua pekerjaan' },
    { type: 'select', label: 'Semua status' },
    { type: 'select', label: 'Semua tag' },
    { type: 'search', label: 'Cari nama, pekerjaan, tag, path…' },
  ];
  const startX = 156, gap = 10, w = (X1 - startX - gap * 3) / 4;
  controls.forEach((c, i) => {
    const x = startX + i * (w + gap);
    const inner = [];
    if (c.type === 'select') {
      inner.push(T('Value', 14, 10, c.label, { size: 11.5, style: 'Medium', color: C.soft }));
      inner.push(I('Chevron', w - 26, 10, '#9CA3AF', 'chevronDown'));
    } else if (query) {
      inner.push(I('Search icon', 12, 10, C.lime, 'search'));
      inner.push(T('Query', 34, 10, query, { size: 11.5, style: 'SemiBold', color: '#F3F4F6' }));
      inner.push(I('Clear', w - 26, 10, '#9CA3AF', 'close'));
    } else {
      inner.push(I('Search icon', 12, 10, '#9CA3AF', 'search'));
      inner.push(T('Placeholder', 34, 10, c.label, { size: 11.5, style: 'Medium', color: '#8A93A0' }));
    }
    const active = c.type === 'search' && query;
    kids.push(fr('Filters/' + (c.type === 'search' ? 'Search' : c.label), x, FILTER_Y, w, 36, {
      fills: ['#1C2022'], cornerRadius: 18, strokes: [active ? '#B4FF2980' : c.type === 'search' ? '#FFFFFF1F' : '#FFFFFF1A'], strokeWeight: 1, strokeAlign: 'inside',
    }, inner));
  });
  return kids;
}

// ---------------------------------------------------------------- preview helpers
// Five pips = the five completeness criteria (Nama, Pekerjaan, Lokasi, Tag, Catatan):
// a compact form of the MilestoneSteps widget that fits every preview card and row.
export function completenessPips(e, x, y) {
  const comp = completeness(e);
  const color = comp.done === 5 ? '#3E6B0E' : comp.hasError ? '#C0263A' : '#946200';
  const kids = [];
  comp.steps.forEach((st, i) => {
    const px = x + i * 9;
    if (st === 'done') kids.push(E(`Pip ${i + 1}`, px, y, 7, 7, C.lime, { strokes: ['#7DB81C'], strokeWeight: 1, strokeAlign: 'inside' }));
    else if (st === 'error') kids.push(E(`Pip ${i + 1}`, px, y, 7, 7, C.red, { strokes: ['#D93647'], strokeWeight: 1, strokeAlign: 'inside' }));
    else kids.push(E(`Pip ${i + 1}`, px, y, 7, 7, '#FFFFFF', { strokes: ['#BFC7D1'], strokeWeight: 1, strokeAlign: 'inside' }));
  });
  kids.push(T('Completeness count', x + 5 * 9 + 2, y - 2, `${comp.done}/5`, { size: 9, style: 'SemiBold', color }));
  return kids;
}

function extBadge(e, x, y, size) {
  const ex = EXT[e.ext] || EXT.LINK;
  return fr('Type badge', x, y, size, size, { fills: [ex.bg], cornerRadius: 10, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center' }, [
    T('Ext', 0, 0, e.ext, { family: F.ui, size: e.ext.length > 2 ? 8 : 9.5, style: 'ExtraBold', color: ex.text }),
  ]);
}

function actionCluster(e, rightEdge, y) {
  const missing = e.status === 'missing';
  const pw = missing ? 88 : 60;
  const trashX = rightEdge - 24;
  const editX = trashX - 5 - 24;
  const copyX = editX - 5 - 24;
  const pX = copyX - 6 - pw;
  return [
    pill('Primary action', pX, y, pw, 25, missing ? 'Perbaiki' : 'Buka', {
      fill: C.lime, color: C.ink, icon: missing ? 'edit' : 'arrowUpRight', iconColor: C.ink, size: 10.5, style: 'Bold', gap: 4,
    }),
    iconBtn('Action/Copy', copyX, y, 24, 'copy', { bg: '#EEF1F4', color: '#374151', border: null, radius: 12, iconWeight: 1.6 }),
    iconBtn('Action/Edit', editX, y, 24, 'edit', { bg: '#EEF1F4', color: '#374151', border: null, radius: 12, iconWeight: 1.6 }),
    iconBtn('Action/Trash', trashX, y, 24, 'trash', { bg: '#EEF1F4', color: '#C0263A', border: null, radius: 12, iconWeight: 1.6 }),
  ];
}

// ---------------------------------------------------------------- Grid card (282 × 134)
function gridCard(e, x, y) {
  const st = STATUS[e.status];
  const missing = e.status === 'missing';
  const cw = GRID.cw, ch = GRID.ch;
  const bw = badgeW(st.label, true, 9);
  // Row 1 = type badge + name; row 2 = job (left) + status badge (right), so long names
  // like "Absensi Karyawan Desember" never collide with the badge.
  const kids = [
    extBadge(e, 12, 10, 34),
    T('Name', 54, 9, e.name, { size: 12.5, style: 'Bold', color: '#141718', w: cw - 54 - 12 }),
    T('Job', 54, 28, e.job, { size: 10, style: 'Medium', color: '#6B7280', w: cw - 54 - 12 - bw - 10 }),
    badge('Status', cw - 12 - bw, 26, bw, 20, st.label, { bg: st.liteBg, color: st.liteText, dot: st.liteDot, border: st.liteBorder, size: 9 }),
    fr('Path box', 12, 50, cw - 24, 22, { fills: [missing ? '#FFE9EA' : '#EDF0F3'], cornerRadius: 7 }, [
      T('Path', 7, 5, shortLocation(e), { family: F.mono, size: 9, color: missing ? '#A82335' : '#4B5563', w: cw - 24 - 14 }),
    ]),
  ];

  // tags (max 3, then +N) on the left; completeness pips on the right
  const pipsX = cw - 12 - 61;
  const tags = e.tags.slice(0, 3);
  let tx = 12;
  if (!tags.length) {
    kids.push(T('Tags empty', 12, 82, 'Tanpa tag', { size: 9.5, style: 'Medium', color: '#9CA3AF' }));
  } else {
    tags.forEach((tag) => {
      const w = Math.max(30, Math.round(tag.length * 5.2 + 16));
      kids.push(badge('Tag/' + tag, tx, 78, w, 20, tag, { bg: '#EEF1F4', color: '#5B6470', size: 9.5, style: 'Medium' }));
      tx += w + 4;
    });
    if (e.tags.length > 3) kids.push(T('Tags more', tx, 82, `+${e.tags.length - 3}`, { size: 9.5, style: 'SemiBold', color: '#6B7280' }));
  }
  kids.push(...completenessPips(e, pipsX, 84));

  kids.push(R('Divider', 12, 102, cw - 24, 1, '#0000000F'));
  const statText = e.openCount > 0 ? `${e.lastLabel} · ${e.openCount}×` : 'Belum dibuka';
  kids.push(T('Last opened', 12, 112, statText, { size: 9.5, style: 'Medium', color: '#6B7280', w: missing ? 76 : 104 }));
  kids.push(...actionCluster(e, cw - 12, 107));

  return fr(`Card · ${e.name}`, x, y, cw, ch, {
    fills: [missing ? '#FFF8F8' : '#FFFFFF'], cornerRadius: 16,
    strokes: [missing ? '#FF4D5E59' : '#0000000F'], strokeWeight: 1, strokeAlign: 'inside',
    effects: [{ type: 'dropShadow', color: '#0000000F', offset: [0, 2], radius: 6 }],
  }, kids);
}

// ---------------------------------------------------------------- List row (1164 × 52)
function listRow(e, x, y) {
  const st = STATUS[e.status];
  const missing = e.status === 'missing';
  const rw = LIST.rw, rh = LIST.rh;
  const bw = badgeW(st.label, true, 9);
  const kids = [
    extBadge(e, 10, 9, 34),
    T('Name', 54, 7, e.name, { size: 12.5, style: 'Bold', color: '#141718', w: 240 }),
    T('Job', 54, 24, e.job, { size: 10, style: 'Medium', color: '#6B7280', w: 240 }),
    badge('Status', 306, 8, bw, 20, st.label, { bg: st.liteBg, color: st.liteText, dot: st.liteDot, border: st.liteBorder, size: 9 }),
    T('Last opened', 306, 31, e.lastLabel, { size: 9.5, style: 'Medium', color: '#6B7280' }),
    T('Path', 470, 9, shortLocation(e), { family: F.mono, size: 10, color: missing ? '#A82335' : '#4B5563', w: 300 }),
    I('Copy path icon', 776, 9, missing ? '#C0263A' : '#6B7280', 'copy', { weight: 1.5 }),
  ];

  const tags = e.tags.slice(0, 4);
  let tx = 470;
  if (!tags.length) {
    kids.push(T('Tags empty', 470, 29, 'Tanpa tag', { size: 9, style: 'Medium', color: '#9CA3AF' }));
  } else {
    tags.forEach((tag) => {
      const w = Math.max(28, Math.round(tag.length * 5.0 + 14));
      kids.push(badge('Tag/' + tag, tx, 27, w, 18, tag, { bg: '#EEF1F4', color: '#5B6470', size: 9, style: 'Medium' }));
      tx += w + 4;
    });
    if (e.tags.length > 4) kids.push(T('Tags more', tx, 30, `+${e.tags.length - 4}`, { size: 9, style: 'SemiBold', color: '#6B7280' }));
  }

  kids.push(T('Opens', 820, 8, e.openCount > 0 ? `Dibuka ${e.openCount}×` : 'Belum dibuka', { size: 10, style: 'SemiBold', color: e.openCount > 0 ? '#141718' : '#6B7280' }));
  kids.push(...completenessPips(e, 820, 31));
  kids.push(...actionCluster(e, rw - 12, 13));

  return fr(`Row · ${e.name}`, x, y, rw, rh, {
    fills: [missing ? '#FFF8F8' : '#FFFFFF'], cornerRadius: 14,
    strokes: [missing ? '#FF4D5E59' : '#0000000F'], strokeWeight: 1, strokeAlign: 'inside',
    effects: [{ type: 'dropShadow', color: '#0000000F', offset: [0, 2], radius: 6 }],
  }, kids);
}

// ---------------------------------------------------------------- MilestoneSteps widget (Design System board)
export const STEP_LABELS = ['Nama', 'Pekerjaan', 'Lokasi', 'Tag', 'Catatan'];

export function stepperCard({ x, y, w = 254, steps, count, countColor = C.lime, hint, hintColor = '#8A93A0', title = 'KELENGKAPAN DATA' }) {
  const h = 112;
  const kids = [
    T('Label', 12, 11, title, { size: 9, style: 'SemiBold', color: '#9CA3AF', ls: 0.6 }),
    T('Count', 12, 11, count, { size: 9.5, style: 'SemiBold', color: countColor, w: w - 24, align: 'right' }),
  ];
  const first = 20, last = w - 20, step = (last - first) / 4;
  const cy = 43;
  const done = (s) => s === 'done';
  for (let i = 0; i < 4; i++) {
    const a = first + i * step + 11, b = first + (i + 1) * step - 11;
    kids.push(R(`Link ${i + 1}-${i + 2}`, a, cy - 1, b - a, 2, done(steps[i]) && done(steps[i + 1]) ? C.lime : '#2A2F36', 1));
  }
  steps.forEach((state, i) => {
    const cx = first + i * step;
    if (state === 'done') {
      kids.push(E(`Node ${i + 1}`, cx - 9, cy - 9, 18, 18, C.lime));
      kids.push({ type: 'vector', name: `Check ${i + 1}`, x: cx - 5.5, y: cy - 4.9, path: 'M1.2 5l2.4 2.5L8.8 2.6', props: { fills: [], strokes: [C.ink], strokeWeight: 1.7, strokeAlign: 'center', startCap: 'round', endCap: 'round', strokeJoin: 'round' } });
    } else if (state === 'error') {
      kids.push(E(`Node ${i + 1}`, cx - 9, cy - 9, 18, 18, C.red));
      kids.push(I(`Cross ${i + 1}`, cx - 4.5, cy - 4.5, C.ink, 'close', { weight: 1.8 }));
    } else {
      kids.push(E(`Node ${i + 1}`, cx - 9, cy - 9, 18, 18, '#181B1C', { strokes: ['#3A4148'], strokeWeight: 1.5, strokeAlign: 'inside' }));
    }
    const color = state === 'done' ? '#D1D5DB' : state === 'error' ? '#FF8A94' : '#6B7280';
    kids.push(T(`Step ${STEP_LABELS[i]}`, cx - 28, 58, STEP_LABELS[i], { size: 8, style: 'Medium', color, w: 56, align: 'center' }));
  });
  kids.push(T('Hint', 12, 86, hint, { size: 9.5, style: 'Medium', color: hintColor }));
  return fr('Widget · MilestoneSteps', x, y, w, h, { fills: ['#1C2124'], cornerRadius: 16, strokes: ['#FFFFFF0D'], strokeWeight: 1, strokeAlign: 'inside' }, kids);
}

// ---------------------------------------------------------------- full-width panel
function layoutToggle(mode) {
  const seg = (key, label, icon, x) => {
    const on = mode === key;
    return fr('Toggle/' + label, x, 2, 61, 26, {
      fills: on ? [C.lime] : [], cornerRadius: 13, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center', gap: 4,
    }, [
      I(label + ' icon', 0, 0, on ? C.ink : '#6B7280', icon, { weight: 1.5 }),
      T('Label', 0, 0, label, { size: 10.5, style: 'SemiBold', color: on ? C.ink : '#6B7280' }),
    ]);
  };
  return fr('Layout toggle · ' + mode, 976, 11, 128, 30, { fills: ['#E4E8ED'], cornerRadius: 15 }, [
    seg('grid', 'Grid', 'grid', 2),
    seg('list', 'List', 'list', 65),
  ]);
}

function mainPanel({ s, title, rows, mode, empty, activeTab }) {
  const kids = [];
  const notchX = 432, notchW = 332;
  kids.push(fr('Notch/Left ear', notchX - 16, 0, 16, 16, { fills: [C.dark], cornerRadius: [0, 0, 0, 16] }));
  kids.push(fr('Notch/Right ear', notchX + notchW, 0, 16, 16, { fills: [C.dark], cornerRadius: [0, 0, 16, 0] }));
  const tabs = [
    { key: 'all', label: 'Semua', count: s.tabs.all, w: 84 },
    { key: 'verified', label: 'Terverifikasi', count: s.tabs.verified, w: 118 },
    { key: 'missing', label: 'File Hilang', count: s.tabs.missing, w: 104 },
  ];
  const onTab = activeTab || 'all';
  const notchKids = [];
  let tx = 8;
  tabs.forEach((t) => {
    const on = t.key === onTab;
    notchKids.push(fr('Notch tab ' + t.label, tx, 6, t.w, 24, {
      fills: on ? [C.lime] : [], cornerRadius: 12, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center',
    }, [T('Tab text', 0, 0, `${t.label} · ${t.count}`, { size: 11, style: 'SemiBold', color: on ? C.ink : '#A7AEB8' })]));
    tx += t.w + 2;
  });
  kids.push(fr('Notch/Tabs', notchX, 0, notchW, 36, { fills: [C.dark], cornerRadius: [0, 0, 22, 22], clip: true }, notchKids));

  // header row: title + count on the left, layout toggle + export/reset on the right
  const titleW = Math.round([...title].length * 8.3);
  kids.push(T('List/Title', 16, 13, title, { size: 15, style: 'Bold', color: '#141718', ls: -0.2 }));
  const countLabel = `${s.n} item`;
  kids.push(badge('List/Count', 16 + titleW + 10, 13, badgeW(countLabel, false, 10.5), 22, countLabel, { bg: '#E2E5EA', color: '#6B7280', size: 10.5, style: 'SemiBold' }));
  kids.push(layoutToggle(mode));
  kids.push(iconBtn('Panel/Export CSV', 1114, 11, 30, 'download', { bg: '#FFFFFF', color: '#374151', border: '#E5E7EB', iconWeight: 1.6 }));
  kids.push(iconBtn('Panel/Reset filters', 1150, 11, 30, 'refresh', { bg: '#FFFFFF', color: '#374151', border: '#E5E7EB', iconWeight: 1.6 }));

  if (empty) {
    const ec = PANEL_W / 2;
    kids.push(fr('Empty/Icon wrap', ec - 34, 104, 68, 68, { fills: ['#E6E9EE'], cornerRadius: 34, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center' }, [
      I('Empty/Icon', 0, 0, '#4B5563', 'search', { weight: 1.8 }),
    ]));
    kids.push(T('Empty/Title', ec - 280, 188, 'Tidak ada spreadsheet yang cocok', { family: F.ui, size: 19, style: 'Bold', color: '#141718', w: 560, align: 'center', ls: -0.3 }));
    kids.push(T('Empty/Desc', ec - 260, 222, 'Coba kata kunci lain, atau reset filter untuk melihat semua spreadsheet yang tercatat.', { size: 12, style: 'Regular', color: '#6B7280', w: 520, align: 'center', lh: '150%' }));
    kids.push(pill('Empty/Reset', ec - 72, 276, 144, 36, 'Reset filter', { fill: C.ink, color: '#FFFFFF', icon: 'refresh', iconColor: C.lime, size: 11.5, style: 'Bold', gap: 6 }));
    kids.push(pill('Empty/Add', ec - 94, 320, 188, 34, 'Tambah spreadsheet', { fill: '#FFFFFF', color: C.ink, border: '#1417181F', icon: 'plus', iconColor: C.ink, size: 11, style: 'SemiBold', gap: 6 }));
  } else if (mode === 'grid') {
    rows.slice(0, GRID.cols * 3).forEach((e, i) => {
      const col = i % GRID.cols, row = Math.floor(i / GRID.cols);
      kids.push(gridCard(e, GRID.padX + col * GRID.stepX, GRID.top + row * GRID.stepY));
    });
  } else {
    rows.slice(0, 7).forEach((e, i) => kids.push(listRow(e, LIST.padX, LIST.top + i * LIST.pitch)));
  }

  return fr('Main Panel', X0, PANEL_Y, PANEL_W, PANEL_H, { fills: [C.light], cornerRadius: 30, clip: true, effects: [{ type: 'innerShadow', color: '#00000010', offset: [0, 2], radius: 8 }] }, kids);
}

// ---------------------------------------------------------------- frames
export function tabletFrame(children) {
  return fr('Tablet Frame', 40, 40, 1280, 830, {
    fills: [C.dark], cornerRadius: 40, strokes: [C.frameBorder], strokeWeight: 14, strokeAlign: 'inside', clip: true,
    effects: [
      { type: 'dropShadow', color: '#0000008C', offset: [0, 28], radius: 60, spread: -8 },
      { type: 'dropShadow', color: '#00000038', offset: [0, 8], radius: 18 },
    ],
  }, [
    R('Glow lime', -60, -130, 500, 380, [{ type: 'radialGradient', stops: ['#B4FF291C', '#B4FF2900'] }], 190),
    R('Glow white', 860, -150, 560, 400, [{ type: 'radialGradient', stops: ['#FFFFFF0D', '#FFFFFF00'] }], 200),
    ...children,
  ]);
}

export function screenFrame(name, children) {
  return fr(name, 0, 0, SCREEN_W, SCREEN_H, {
    fills: [{ type: 'radialGradient', stops: [{ position: 0, color: '#ECEEF2' }, { position: 0.6, color: '#D5D8DE' }, { position: 1, color: '#BCC1C9' }] }],
    clip: true,
  }, children);
}

function viewChildren({ viewId, title, activeTab = 'all', dataset, mode = 'grid', query = '' }) {
  const s = summarize(viewId, dataset);
  return [
    ...topBar(viewId),
    ...pageHeader(title),
    kpiCard(s),
    readinessCard(s, viewId),
    ...filterBar({ activeCount: query ? 1 : 0, query }),
    mainPanel({ s, title, rows: dataset, mode, activeTab, empty: dataset.length === 0 }),
  ];
}

function viewFrame(name, cfg) {
  return screenFrame(name, [tabletFrame(viewChildren(cfg))]);
}

export function buildAllGridScreen() {
  return viewFrame('01 · Semua — Grid', { viewId: 'all', title: 'Semua Spreadsheet', dataset: viewData('all'), mode: 'grid' });
}

export function buildAllListScreen() {
  return viewFrame('02 · Semua — List', { viewId: 'all', title: 'Semua Spreadsheet', dataset: viewData('all'), mode: 'list' });
}

export function buildLocalScreen() {
  return viewFrame('03 · Lokal — Grid', { viewId: 'local', title: 'File Lokal', dataset: viewData('local'), mode: 'grid' });
}

export function buildLinkScreen() {
  return viewFrame('04 · Link — List', { viewId: 'link', title: 'Link Online', dataset: viewData('link'), mode: 'list' });
}

export function buildFrequentScreen() {
  return viewFrame('05 · Sering Dibuka — Grid', { viewId: 'frequent', title: 'Sering Dibuka', dataset: viewData('frequent'), mode: 'grid' });
}

export function buildAttentionScreen() {
  return viewFrame('06 · Perlu Dicek — Grid', { viewId: 'attention', title: 'Perlu Dicek', dataset: viewData('attention'), mode: 'grid', activeTab: 'missing' });
}

export function buildEmptyScreen() {
  const query = 'stok gudang 2024';
  const dataset = searchData(viewData('all'), query);
  return viewFrame('07 · Pencarian Kosong — Grid', { viewId: 'all', title: 'Semua Spreadsheet', dataset, mode: 'grid', query });
}

// ---------------------------------------------------------------- add modal
function fieldLabel(y, label, helper) {
  const kids = [
    T('Label', 24, y, label, { size: 11, style: 'SemiBold', color: '#E5E7EB' }),
  ];
  if (helper) kids.push(T('Helper', 480 - 24 - 220, y + 1, helper, { size: 10, style: 'Regular', color: '#6B7280', w: 220, align: 'right' }));
  return kids;
}

function inputBox(y, h, inner) {
  return fr('Input', 24, y, 432, h, { fills: ['#141718'], cornerRadius: 12, strokes: ['#FFFFFF1A'], strokeWeight: 1, strokeAlign: 'inside' }, inner);
}

function buildModal() {
  const kids = [];
  kids.push(T('Modal/Title', 24, 20, 'Tambah Spreadsheet', { family: F.ui, size: 21, style: 'Bold', ls: -0.4 }));
  kids.push(T('Modal/Subtitle', 24, 52, 'Catat lokasi spreadsheet untuk pekerjaan ini.', { size: 11.5, color: '#9CA3AF' }));
  kids.push(iconBtn('Modal/Close', 424, 20, 32, 'close', { bg: C.cardHover, color: C.soft, border: '#FFFFFF14', iconWeight: 1.6 }));

  kids.push(...fieldLabel(82, 'Nama spreadsheet'));
  kids.push(inputBox(100, 40, [T('Value', 14, 12, 'Rekap Cuti 2027', { size: 12.5, style: 'Medium', color: '#F3F4F6' })]));

  kids.push(...fieldLabel(152, 'Pekerjaan / proyek', 'wajib'));
  kids.push(inputBox(170, 40, [
    T('Value', 14, 12, 'Administrasi HR', { size: 12.5, style: 'Medium', color: '#F3F4F6' }),
    I('Chevron', 432 - 26, 12, '#9CA3AF', 'chevronDown'),
  ]));

  kids.push(...fieldLabel(222, 'Tipe lokasi'));
  kids.push(fr('Type toggle', 24, 240, 432, 40, { fills: ['#141718'], cornerRadius: 12, strokes: ['#FFFFFF1A'], strokeWeight: 1, strokeAlign: 'inside' }, [
    pill('Type/Lokal', 4, 4, 210, 32, 'Lokal', { fill: C.lime, color: C.ink, icon: 'folder', iconColor: C.ink, size: 11.5, style: 'Bold', radius: 9, gap: 6 }),
    pill('Type/Link', 218, 4, 210, 32, 'Link', { fill: null, color: '#9CA3AF', icon: 'link', iconColor: '#9CA3AF', size: 11.5, style: 'SemiBold', radius: 9, gap: 6 }),
  ]));

  kids.push(...fieldLabel(292, 'Path file', 'Path absolut Windows'));
  kids.push(inputBox(310, 40, [T('Value', 14, 13, 'C:\\Users\\lenovo\\Documents\\Kerja\\HR\\rekap-cuti-2027.xlsx', { family: F.mono, size: 11, color: '#F3F4F6' })]));

  kids.push(...fieldLabel(362, 'Tag', 'Pisahkan dengan koma'));
  const tagKids = [];
  let tx = 10;
  ['hr', 'cuti', '2027'].forEach((tag) => {
    const w = Math.round(tag.length * 6.2 + 22);
    tagKids.push(badge('Tag/' + tag, tx, 8, w, 24, tag, { bg: C.cardHover, color: C.soft, size: 10.5, style: 'SemiBold' }));
    tx += w + 5;
  });
  tagKids.push(R('Caret', tx + 2, 11, 1.5, 18, C.lime, 0.75));
  tagKids.push(T('Placeholder', tx + 10, 13, 'Tambah tag…', { size: 10.5, color: '#6B7280' }));
  kids.push(inputBox(380, 40, tagKids));

  kids.push(...fieldLabel(432, 'Catatan', 'Opsional'));
  kids.push(inputBox(450, 72, [T('Value', 14, 12, 'Rekap cuti karyawan untuk perencanaan kuota 2027.', { size: 12, color: '#F3F4F6', w: 404, lh: '150%' })]));

  kids.push(fr('Modal/Callout', 24, 536, 432, 36, { fills: ['#B4FF290F'], cornerRadius: 12, strokes: ['#B4FF2933'], strokeWeight: 1, strokeAlign: 'inside' }, [
    I('Check', 12, 10, C.lime, 'check', { weight: 1.7 }),
    T('Callout text', 34, 10, 'Setelah disimpan, entri langsung terpilih dan siap dibuka.', { size: 10.5, style: 'Medium', color: '#C9D3BF' }),
  ]));

  kids.push(R('Modal/Divider', 24, 588, 432, 1, '#FFFFFF0F'));
  kids.push(pill('Modal/Cancel', 184, 602, 88, 36, 'Batal', { fill: null, color: C.soft, border: '#FFFFFF1F', size: 11.5, style: 'SemiBold' }));
  kids.push(pill('Modal/Save', 280, 602, 176, 36, 'Simpan Spreadsheet', { fill: C.lime, color: C.ink, icon: 'check', iconColor: C.ink, size: 11.5, style: 'Bold', gap: 6 }));

  return fr('Modal · Tambah Spreadsheet', 440, 124, 480, 662, {
    fills: [C.card], cornerRadius: 28, strokes: ['#FFFFFF14'], strokeWeight: 1, strokeAlign: 'inside',
    effects: [{ type: 'dropShadow', color: '#000000B3', offset: [0, 30], radius: 70 }],
  }, kids);
}

export function buildModalScreen() {
  const bg = viewChildren({ viewId: 'all', title: 'Semua Spreadsheet', dataset: viewData('all'), mode: 'grid' })
    .map((node) => ({ ...node, props: { ...(node.props || {}), opacity: 0 } }));
  return screenFrame('08 · Modal Tambah Spreadsheet', [
    tabletFrame(bg),
    R('Overlay', 0, 0, SCREEN_W, SCREEN_H, '#060708C4'),
    buildModal(),
  ]);
}

// ---------------------------------------------------------------- drawer + toast
function drawerRow(e, i, right, rightColor) {
  const ex = EXT[e.ext] || EXT.LINK;
  return fr(`Drawer row ${i + 1} · ${e.name}`, 0, i * 44, 352, 44, {}, [
    fr('Ext', 12, 8, 28, 28, { fills: [ex.bg], cornerRadius: 8, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center' }, [
      T('Ext label', 0, 0, e.ext, { family: F.ui, size: e.ext.length > 2 ? 7.5 : 8.5, style: 'ExtraBold', color: ex.text }),
    ]),
    T('Name', 50, 6, e.name, { size: 11.5, style: 'Bold', color: '#FFFFFF', w: 190 }),
    T('Job', 50, 22, e.job, { size: 9.5, style: 'Medium', color: '#8A93A0', w: 190 }),
    T('Right', 352 - 12 - 100, 14, right, { size: 9.5, style: 'SemiBold', color: rightColor || '#9CA3AF', w: 100, align: 'right' }),
    ...(i > 0 ? [R('Divider', 50, 0, 290, 1, '#FFFFFF0A')] : []),
  ]);
}

function drawerList(name, y, rows) {
  return fr(name, 24, y, 352, rows.length * 44, {
    fills: ['#181B1C'], cornerRadius: 18, strokes: ['#FFFFFF0F'], strokeWeight: 1, strokeAlign: 'inside', clip: true,
  }, rows.map((r, i) => drawerRow(r.e, i, r.right, r.rightColor)));
}

function drawerPanel() {
  const recent = sortDefault(DATA.filter((d) => d.rank != null)).slice(0, 5);
  const frequent = [...DATA].filter((d) => d.openCount > 0).sort((a, b) => (b.openCount - a.openCount) || ((a.rank ?? 1e9) - (b.rank ?? 1e9))).slice(0, 5);
  const missing = sortDefault(DATA.filter((d) => d.status === 'missing'));
  const tabs = [
    { label: 'Aktivitas', x: 4, w: 92, on: true },
    { label: 'Data & Backup', x: 100, w: 124, on: false },
    { label: 'Tentang', x: 228, w: 90, on: false },
  ];
  const kids = [
    T('Drawer/Title', 24, 24, 'Aktivitas', { family: F.ui, size: 20, style: 'Bold', ls: -0.4 }),
    T('Drawer/Subtitle', 24, 54, 'Jejak nyata dari data yang tersimpan di database lokal.', { size: 11, style: 'Regular', color: '#9CA3AF' }),
    iconBtn('Drawer/Close', 344, 22, 32, 'close', { bg: C.cardHover, color: C.soft, border: '#FFFFFF14', iconWeight: 1.6 }),
    fr('Drawer/Tabs', 24, 82, 352, 36, { fills: ['#141718'], cornerRadius: 18, strokes: ['#FFFFFF1A'], strokeWeight: 1, strokeAlign: 'inside' }, tabs.map((t) => fr('Drawer tab ' + t.label, t.x, 4, t.w, 28, {
      fills: t.on ? [C.lime] : [], cornerRadius: 14, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center',
    }, [T('Tab label', 0, 0, t.label, { size: 11, style: 'SemiBold', color: t.on ? C.ink : '#9CA3AF' })]))),

    T('Section recent', 24, 134, '5 TERAKHIR DIBUKA', { size: 9.5, style: 'SemiBold', color: '#8A93A0', ls: 0.7 }),
    drawerList('Drawer/Recent', 152, recent.map((e) => ({ e, right: e.lastLabel }))),

    T('Section frequent', 24, 388, '5 PALING SERING DIBUKA', { size: 9.5, style: 'SemiBold', color: '#8A93A0', ls: 0.7 }),
    drawerList('Drawer/Frequent', 406, frequent.map((e) => ({ e, right: `${e.openCount}× dibuka`, rightColor: C.lime }))),

    T('Section missing', 24, 642, 'PERLU DICEK · FILE HILANG', { size: 9.5, style: 'SemiBold', color: '#8A93A0', ls: 0.7 }),
    drawerList('Drawer/Missing', 660, missing.map((e) => ({ e, right: 'File hilang', rightColor: '#FF8A94' }))),

    T('Drawer/Footer', 24, 766, `Dihitung langsung dari database lokal · ${DATA.length} entri`, { size: 9.5, style: 'Regular', color: '#8A93A0' }),
  ];
  return fr('Drawer · Aktivitas', 866, 0, 400, 830, {
    fills: [C.card], cornerRadius: [28, 0, 0, 28], strokes: ['#FFFFFF14'], strokeWeight: 1, strokeAlign: 'inside', clip: true,
    effects: [{ type: 'dropShadow', color: '#00000080', offset: [-12, 0], radius: 40 }],
  }, kids);
}

export function buildDrawerScreen() {
  const bg = viewChildren({ viewId: 'all', title: 'Semua Spreadsheet', dataset: viewData('all'), mode: 'grid' });
  const toast = fr('Toast · Sukses', 480, 842, 400, 44, {
    fills: [C.card], cornerRadius: 22, strokes: ['#B4FF2966'], strokeWeight: 1, strokeAlign: 'inside',
    effects: [{ type: 'dropShadow', color: '#000000A6', offset: [0, 14], radius: 34 }],
  }, [
    fr('Toast/Icon wrap', 12, 9, 26, 26, { fills: ['#B4FF291F'], cornerRadius: 13, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center' }, [
      I('Toast/Icon', 0, 0, C.lime, 'check', { weight: 1.7 }),
    ]),
    T('Toast/Text', 48, 14, 'Verifikasi selesai · 9 lokasi sehat, 2 file hilang.', { size: 11.5, style: 'SemiBold', color: '#FFFFFF', w: 300 }),
    I('Toast/Close', 368, 15, '#9CA3AF', 'close'),
  ]);
  return screenFrame('10 · Drawer Aktivitas & Toast', [
    tabletFrame([...bg, R('Overlay', 0, 0, 1280, 830, '#060708B3'), drawerPanel()]),
    toast,
  ]);
}
