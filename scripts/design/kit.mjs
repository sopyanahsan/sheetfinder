// Design kit for the SheetFinder FigCraft document.
// Every builder returns a plain object accepted by FigCraft's create_node tool.

export const C = {
  lime: '#B4FF29',
  limeHover: '#C4FF54',
  dark: '#141718',
  card: '#1C2022',
  cardHover: '#24292C',
  inner: '#181B1C',
  light: '#F4F5F7',
  frameBorder: '#0B0D0F',
  bar: '#2A2F33',
  summary: '#212528',
  white: '#FFFFFF',
  muted: '#9CA3AF',
  soft: '#D1D5DB',
  dim: '#8A93A0',
  ink: '#111415',
  purple: '#C58BFF',
  amber: '#FFD24D',
  red: '#FF4D5E',
  blue: '#7CC4FF',
  green: '#B4FF29',
};

export const F = {
  ui: 'Figtree', // stand-in for Plus Jakarta Sans inside FigCraft
  body: 'Inter',
  mono: 'Consolas',
};

export const STATUS = {
  ok: { label: 'Terverifikasi', color: '#B4FF29', textOnDark: '#B4FF29', bgDark: '#B4FF291F', borderDark: '#B4FF2940', liteBg: '#EAF7D2', liteText: '#3E6B0E', liteDot: '#7DB81C', liteBorder: '#B4FF2973' },
  link: { label: 'Link', color: '#C58BFF', textOnDark: '#D3ADFF', bgDark: '#C58BFF1F', borderDark: '#C58BFF40', liteBg: '#F0E6FF', liteText: '#6B3FBF', liteDot: '#9B6BE0', liteBorder: '#C58BFF59' },
  missing: { label: 'File hilang', color: '#FF4D5E', textOnDark: '#FF8A94', bgDark: '#FF4D5E1F', borderDark: '#FF4D5E45', liteBg: '#FFE4E6', liteText: '#C0263A', liteDot: '#FF4D5E', liteBorder: '#FF4D5E4D' },
  unchecked: { label: 'Belum dicek', color: '#FFD24D', textOnDark: '#FFD24D', bgDark: '#FFD24D1F', borderDark: '#FFD24D40', liteBg: '#FFF3D1', liteText: '#946200', liteDot: '#E0A100', liteBorder: '#FFD24D66' },
};

export const EXT = {
  XLSX: { bg: '#DCFCE7', text: '#166534' },
  XLS: { bg: '#DCFCE7', text: '#166534' },
  CSV: { bg: '#DBEAFE', text: '#1D4ED8' },
  GS: { bg: '#D7F5E4', text: '#0B7A43' },
  LINK: { bg: '#EDE4FF', text: '#6D3FD1' },
};

const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

export function hexA(hex, alpha) {
  return hex + hex2(alpha * 255).toUpperCase();
}

export function hexmix(a, b, p) {
  const pa = [1, 3, 5].map((i) => parseInt(a.substr(i, 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.substr(i, 2), 16));
  return '#' + pa.map((v, i) => hex2(v + (pb[i] - v) * p)).join('').toUpperCase();
}

export function fr(name, x, y, w, h, props = {}, children = []) {
  return {
    type: 'frame', name, x, y, width: w, height: h,
    props: { fills: [], clip: false, ...props },
    ...(children.length ? { children } : {}),
  };
}

export function R(name, x, y, w, h, fill, radius = 0, extra = {}) {
  return {
    type: 'rectangle', name, x, y, width: w, height: h,
    props: { fills: fill == null ? [] : Array.isArray(fill) ? fill : [fill], cornerRadius: radius, ...extra },
  };
}

export function E(name, x, y, w, h, fill, extra = {}) {
  return { type: 'ellipse', name, x, y, width: w, height: h, props: { fills: [fill], ...extra } };
}

export function T(name, x, y, str, o = {}) {
  const { size = 12, color = '#FFFFFF', style = 'Regular', family = F.body, w, h, align, valign, lh, ls, auto, opacity } = o;
  const props = {
    fontFamily: family, fontSize: size, fontStyle: style, fills: [color],
    ...(lh !== undefined ? { lineHeight: lh } : {}),
    ...(ls !== undefined ? { letterSpacing: ls } : {}),
  };
  const node = { type: 'text', name, x, y, text: str, props };
  if (w !== undefined) {
    node.width = w;
    props.textAutoResize = auto || (h !== undefined ? 'none' : 'height');
  }
  if (h !== undefined) node.height = h;
  if (align) props.textAlign = align;
  if (opacity !== undefined) props.opacity = opacity;
  return node;
}

export const ICONS = {
  search: 'M7 1.8a5.2 5.2 0 1 0 0 10.4A5.2 5.2 0 0 0 7 1.8zM11 11l3 3',
  plus: 'M8 3v10M3 8h10',
  refresh: 'M13.3 8.2a5.3 5.3 0 1 1-1.6-4M13.2 2.2v3h-3',
  download: 'M8 2v8.2M4.8 7.2L8 10.4l3.2-3.2M2.5 13h11',
  upload: 'M8 10.4V2.2M4.8 5.4L8 2.2l3.2 3.2M2.5 13h11',
  clock: 'M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8zM8 4.6V8l2.4 1.5',
  copy: 'M6 5.5h6.5v8H6zM10 5.5V3H3.5v8H6',
  folder: 'M2 4.5h4l1.3 1.5H14v6.5H2z',
  edit: 'M2.5 13.5l.7-3.2 7.6-7.6 2.5 2.5-7.6 7.6zM9.6 3.9l2.5 2.5',
  trash: 'M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 9h5.8l.6-9M6.7 7v4M9.3 7v4',
  chevronDown: 'M4 6l4 4 4-4',
  chevronRight: 'M6 4l4 4-4 4',
  arrowLeft: 'M13 8H3M7 4L3 8l4 4',
  arrowUpRight: 'M4 12L12 4M6 4h6v6',
  sort: 'M4 3v10M2 11l2 2 2-2M9 5h5M9 8h3.5M9 11h2',
  check: 'M3 8.5l3.2 3.2L13 4.5',
  close: 'M4 4l8 8M12 4l-8 8',
  grid: 'M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z',
  alert: 'M8 2l6 11H2zM8 6.2v3.3M8 11.4v.2',
  info: 'M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8zM8 7.2v3.8M8 5v.2',
  link: 'M6.5 9.5l3-3M7.5 4.5l1.2-1.2a3 3 0 0 1 4.2 4.2L11.7 8.7M8.5 11.5l-1.2 1.2a3 3 0 0 1-4.2-4.2L4.3 7.3',
  bolt: 'M9 1.5L3.5 9H8l-1 5.5L12.5 7H8z',
  dots: 'M3 8h.2M8 8h.2M13 8h.2',
  table: 'M2 3h12v10H2zM2 6.5h12M2 10h12M6 3v10',
  list: 'M2.6 4h.2M2.6 8h.2M2.6 12h.2M6 4h7.4M6 8h7.4M6 12h7.4',
};

export function I(name, x, y, color, icon, opts = {}) {
  const { weight = 1.6 } = opts;
  return {
    type: 'vector', name, x, y, path: ICONS[icon],
    props: { fills: [], strokes: [color], strokeWeight: weight, strokeAlign: 'center', startCap: 'round', endCap: 'round', strokeJoin: 'round' },
  };
}

export function iconBtn(name, x, y, size, icon, o = {}) {
  const { bg = C.card, color = C.soft, border = '#FFFFFF1A', iconColor, radius, iconWeight = 1.6 } = o;
  return fr(name, x, y, size, size, {
    fills: bg ? [bg] : [],
    cornerRadius: radius ?? size / 2,
    ...(border ? { strokes: [border], strokeWeight: 1, strokeAlign: 'inside' } : {}),
    layout: 'horizontal', mainAlign: 'center', crossAlign: 'center',
  }, [I(name + ' icon', 0, 0, iconColor || color, icon, { weight: iconWeight })]);
}

export function pill(name, x, y, w, h, label, o = {}) {
  const { fill = C.card, color = C.white, border, icon, iconColor, size = 11.5, style = 'SemiBold', family = F.body, gap = 6, radius = h / 2, iconWeight = 1.7 } = o;
  return fr(name, x, y, w, h, {
    fills: fill ? [fill] : [],
    ...(border ? { strokes: [border], strokeWeight: 1, strokeAlign: 'inside' } : {}),
    cornerRadius: radius, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center', gap, clip: false,
  }, [
    ...(icon ? [I(name + ' icon', 0, 0, iconColor || color, icon, { weight: iconWeight })] : []),
    T(name + ' label', 0, 0, label, { size, color, style, family }),
  ]);
}

// Approximate pill width for a status/count badge so labels never clip.
export function badgeW(label, withDot = true, size = 9.5) {
  return Math.round([...label].length * size * 0.56 + (withDot ? 10 : 0) + 20);
}

export function badge(name, x, y, w, h, label, o = {}) {
  const { bg, color, dot, border, size = 10, weight = 5, style = 'SemiBold' } = o;
  return fr(name, x, y, w, h, {
    fills: bg ? [bg] : [],
    ...(border ? { strokes: [border], strokeWeight: 1, strokeAlign: 'inside' } : {}),
    cornerRadius: h / 2, layout: 'horizontal', mainAlign: 'center', crossAlign: 'center', gap: weight,
  }, [
    ...(dot ? [E(name + ' dot', 0, 0, 5, 5, dot)] : []),
    T(name + ' label', 0, 0, label, { size, color, style }),
  ]);
}

// Progress ring adapted from the live-activity-timer widget.
export function ring(name, x, y, size, sw, pct, color, track = '#2A2F33') {
  const c = size / 2;
  const r = c - sw / 2 - 1;
  const top = `${c} ${c - r}`;
  const bottom = `${c} ${c + r}`;
  const trackPath = `M${top} A${r} ${r} 0 1 1 ${bottom} A${r} ${r} 0 1 1 ${top}`;
  const children = [{
    type: 'vector', name: 'track', x: 0, y: 0, path: trackPath,
    props: { fills: [], strokes: [track], strokeWeight: sw, strokeAlign: 'center', startCap: 'round', endCap: 'round' },
  }];
  if (pct > 0) {
    const p = Math.min(pct, 100) / 100;
    let d = trackPath;
    if (p < 0.9999) {
      const ang = (-90 + 360 * p) * Math.PI / 180;
      const ex = (c + r * Math.cos(ang)).toFixed(2);
      const ey = (c + r * Math.sin(ang)).toFixed(2);
      d = `M${top} A${r} ${r} 0 ${p > 0.5 ? 1 : 0} 1 ${ex} ${ey}`;
    }
    children.push({
      type: 'vector', name: 'value', x: 0, y: 0, path: d,
      props: { fills: [], strokes: [color], strokeWeight: sw, strokeAlign: 'center', startCap: 'round', endCap: 'round' },
    });
  }
  return fr(name, x, y, size, size, { fills: [] }, children);
}

// 20-cell meter adapted from the live-activity charge widget.
export function allocateCells(counts, total = 20) {
  const keys = ['healthy', 'unchecked', 'missing'];
  const sum = keys.reduce((a, k) => a + (counts[k] || 0), 0);
  if (!sum) return [];
  const raw = keys.map((k) => ({ k, value: ((counts[k] || 0) / sum) * total, n: 0 }));
  for (const r of raw) r.n = Math.floor(r.value);
  let used = raw.reduce((a, r) => a + r.n, 0);
  const byRemainder = [...raw].sort((a, b) => (b.value - b.n) - (a.value - a.n));
  let idx = 0;
  while (used < total) { byRemainder[idx % raw.length].n += 1; used += 1; idx += 1; }
  // every present status gets at least one cell
  for (const r of raw) {
    if ((counts[r.k] || 0) > 0 && r.n === 0) {
      const donor = [...raw].filter((x) => x.n > 1).sort((a, b) => b.n - a.n)[0];
      if (donor) { donor.n -= 1; r.n += 1; }
    }
  }
  return raw;
}

export function segmentedMeter(name, x, y, w, h, counts) {
  const total = 20;
  const gap = 3;
  const cw = (w - gap * (total - 1)) / total;
  const palette = {
    healthy: { base: '#1E2622', accent: '#B4FF29' },
    unchecked: { base: '#2A281F', accent: '#FFD24D' },
    missing: { base: '#2A1C1F', accent: '#FF4D5E' },
  };
  const cells = [];
  const sum = (counts.healthy || 0) + (counts.unchecked || 0) + (counts.missing || 0);
  if (sum === 0) {
    for (let i = 0; i < total; i++) cells.push(R(`${name} cell ${i + 1}`, i * (cw + gap), 0, cw, h, '#202528', 2.5));
    return fr(name, x, y, w, h, { fills: [] }, cells);
  }
  let i = 0;
  for (const { k, n } of allocateCells(counts, total)) {
    for (let j = 0; j < n; j++) {
      const p = 0.32 + 0.68 * ((j + 1) / n);
      cells.push(R(`${name} cell ${i + 1}`, i * (cw + gap), 0, cw, h, hexmix(palette[k].base, palette[k].accent, p), 2.5));
      i += 1;
    }
  }
  return fr(name, x, y, w, h, { fills: [] }, cells);
}
