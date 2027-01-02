"use client";

// Glyph Ember — ASCII fire licking up from a white-hot bed of glyphs.
// API-compatible React Bits Pro component (MIT-licensed project copy). Zero dependencies
// beyond React: the fire is a 2D canvas simulation of rising heat, glowing glyphs, sparks
// and smoke, drawn with a density-ramp charset.
import {
  type CSSProperties,
  type ForwardedRef,
  type ReactNode,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { cn } from "@/lib/utils";

export interface GlyphEmberHandle {
  /** Stokes the fire at a horizontal position between 0 and 1 (e.g. on form submit). */
  stoke: (x: number) => void;
}

export interface GlyphEmberProps {
  /** Colour of the flame body and colour of its hot core, blended in OKLab. */
  colors?: [string, string];
  /** Colour behind the fire. */
  backgroundColor?: string;
  /** glow adds light for dark backgrounds, ink prints coloured glyphs for light ones. */
  mode?: "auto" | "glow" | "ink";
  /** Dense ASCII ramp; characters are sorted by how much ink each one uses. */
  charset?: string;
  /** Font used to draw the glyphs. Use a font that is already loaded on the page. */
  fontFamily?: string;
  /** Height of the glyphs in pixels. Smaller glyphs give a finer, denser fire. */
  glyphSize?: number;
  /** Horizontal gap between glyph columns, from 0.6 (packed) to 3 (sparse). */
  spacing?: number;
  /** How high the flames reach, as a fraction of the height. */
  height?: number;
  /** Heat of the bed feeding the fire, from 0 to 2. */
  fuel?: number;
  /** How much the rising heat swirls and licks, from 0 (straight) to 2. */
  turbulence?: number;
  /** Sideways draft from -1 (left) to 1 (right), with slow natural gusts. */
  wind?: number;
  /** How fast individual glyphs shimmer between neighbouring characters, 0 to 1. */
  flicker?: number;
  /** How many sparks drift up from the bed, 0 to 1. */
  sparks?: number;
  /** How much faint smoke the flame tips leave behind as they cool, 0 to 1. */
  smoke?: number;
  /** Slow breathing of the fire's heat, 0 (steady) to 1. */
  pulse?: number;
  /** Overall animation speed. */
  speed?: number;
  /** Soft bloom around the hottest glyphs, 0 to 3. */
  glow?: number;
  /** Overall exposure. */
  intensity?: number;
  /** Respond to the pointer. */
  interactive?: boolean;
  /** The pointer snuffs the flames it touches. */
  snuff?: boolean;
  /** Radius of the snuffed zone around the pointer, in pixels. */
  snuffRadius?: number;
  /** How strongly the pointer smothers the flames, 0 to 1. */
  snuffStrength?: number;
  /** Clicking stokes the fire like a bellows. */
  clickStoke?: boolean;
  /** Strength of a stoke, 0 to 3. */
  stokeStrength?: number;
  /** Freeze the fire. Reduced-motion users always get a still frame. */
  paused?: boolean;
  /** Resolution scale from 0.25 to 1. Lower values are cheaper on large screens. */
  quality?: number;
  /** Content placed over the background. */
  children?: ReactNode;
  /** Classes for the root element. It fills its parent, with a 240px minimum height. */
  className?: string;
  /** Inline styles for the root element. */
  style?: CSSProperties;
}

const DEFAULT_CHARSET = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const DEFAULT_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

type RGB = [number, number, number];

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const hash2 = (x: number, y: number) => {
  let n = (Math.imul(Math.floor(x * 127.1) | 0, 374761393) + Math.imul(Math.floor(y * 311.7) | 0, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
};
const hash1 = (n: number) => {
  let x = Math.floor(n * 12.9898) | 0;
  x = Math.imul(x ^ (x >>> 15), 2246822519);
  x = Math.imul(x ^ (x >>> 13), 3266489917);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};

function parseColor(input: string): RGB {
  const text = String(input ?? "").trim();
  const hex = /^#([0-9a-f]{3,8})$/i.exec(text);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.split("").map((c) => c + c).join("");
    if (h.length === 6 || h.length === 8) {
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (rgb) {
    const parts = rgb[1].split(/[,\s/]+/).filter(Boolean).map((p) => parseFloat(p));
    if (parts.length >= 3) return [clamp(parts[0], 0, 255), clamp(parts[1], 0, 255), clamp(parts[2], 0, 255)];
  }
  const named: Record<string, RGB> = {
    white: [255, 255, 255], black: [0, 0, 0], transparent: [0, 0, 0], red: [255, 0, 0],
    orange: [255, 165, 0], yellow: [255, 255, 0], green: [0, 128, 0], blue: [0, 0, 255],
  };
  return named[text.toLowerCase()] ?? [0, 0, 0];
}

const srgbToLin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
const linToSrgb = (v: number) => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.round(clamp(c, 0, 1) * 255);
};

function rgbToOklab(c: RGB): [number, number, number] {
  const r = srgbToLin(c[0]), g = srgbToLin(c[1]), b = srgbToLin(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgb(lab: [number, number, number]): RGB {
  const [L, a, b] = lab;
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [
    linToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** Blend two sRGB colours in OKLab. */
function mixOklab(a: RGB, b: RGB, t: number): RGB {
  const A = rgbToOklab(a);
  const B = rgbToOklab(b);
  return oklabToRgb([mix(A[0], B[0], t), mix(A[1], B[1], t), mix(A[2], B[2], t)]);
}

/** Build a 40-step heat palette: deep first colour at the tips → hot core → white-hot bed. */
function buildPalette(c0: RGB, c1: RGB, ink: boolean): RGB[] {
  const lab0 = rgbToOklab(c0);
  const deep = oklabToRgb([clamp(lab0[0] * 0.42, 0.02, 1), lab0[1] * 0.85, lab0[2] * 0.85]);
  const white: RGB = [255, 255, 255];
  const out: RGB[] = [];
  const steps = 40;
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    if (t < 0.28) out.push(mixOklab(deep, c0, t / 0.28));
    else if (t < 0.72) out.push(mixOklab(c0, c1, (t - 0.28) / 0.44));
    else if (ink) out.push(mixOklab(c1, c0, ((t - 0.72) / 0.28) * 0.35));
    else out.push(mixOklab(c1, white, (t - 0.72) / 0.28));
  }
  return out;
}

type Impulse = { x: number; start: number; power: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; seed: number };

function GlyphEmberInner(props: GlyphEmberProps, ref: ForwardedRef<GlyphEmberHandle>) {
  const {
    colors = ["#7B3DFF", "#FF7AD9"],
    backgroundColor = "#0A0A0A",
    mode = "auto",
    charset = DEFAULT_CHARSET,
    fontFamily = DEFAULT_FONT,
    glyphSize = 11,
    spacing = 1,
    height = 0.45,
    fuel = 1,
    turbulence = 0.6,
    wind = 0.15,
    flicker = 0.5,
    sparks = 0.5,
    smoke = 0.35,
    pulse = 0,
    speed = 1,
    glow = 0.35,
    intensity = 1,
    interactive = true,
    snuff = true,
    snuffRadius = 70,
    snuffStrength = 0.8,
    clickStoke = true,
    stokeStrength = 1,
    paused = false,
    quality = 1,
    children,
    className,
    style,
  } = props;

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const impulsesRef = useRef<Impulse[]>([]);
  const pointerRef = useRef({ x: 0, y: 0, active: false });

  useImperativeHandle(ref, () => ({
    stoke: (x: number) => {
      const now = performance.now() / 1000;
      impulsesRef.current.push({ x: clamp(x, 0, 1), start: now, power: clamp(stokeStrength, 0, 3) });
      if (impulsesRef.current.length > 8) impulsesRef.current.shift();
    },
  }), [stokeStrength]);

  const cfgRef = useRef({
    colors, backgroundColor, mode, charset, fontFamily, glyphSize, spacing, height, fuel, turbulence,
    wind, flicker, sparks, smoke, pulse, speed, glow, intensity, interactive, snuff, snuffRadius,
    snuffStrength, clickStoke, stokeStrength, paused, quality,
  });
  cfgRef.current = {
    colors, backgroundColor, mode, charset, fontFamily, glyphSize, spacing, height, fuel, turbulence,
    wind, flicker, sparks, smoke, pulse, speed, glow, intensity, interactive, snuff, snuffRadius,
    snuffStrength, clickStoke, stokeStrength, paused, quality,
  };

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cfg = () => cfgRef.current;

    const reducedMotion = typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = 0;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let visible = true;
    let lastFrame = 0;
    let startedAt = performance.now();
    let paletteKey = "";
    let palette: RGB[] = [];
    let paletteCss: string[][] = [];
    let whiteCss: string[] = [];
    let inkMode = true;
    let sparksList: Spark[] = [];

    const ramp = (): string[] => {
      const chars = Array.from(cfg().charset || DEFAULT_CHARSET);
      return chars.length ? chars : [" "];
    };

    const measure = (fontPx: number, family: string) => {
      ctx.font = `${fontPx}px ${family}`;
      const w = ctx.measureText("M").width;
      return Number.isFinite(w) && w > 0 ? w : fontPx * 0.6;
    };

    const rebuildSparks = () => {
      const want = Math.round(clamp(cfg().sparks, 0, 1) * 70);
      const next: Spark[] = [];
      for (let i = 0; i < want; i += 1) {
        const max = 1.6 + Math.random() * 2.6;
        next.push({
          x: Math.random() * W,
          y: H * (0.02 + Math.random() * 0.12),
          vx: (Math.random() - 0.5) * 14,
          vy: -(22 + Math.random() * 52),
          life: Math.random() * max,
          max,
          seed: Math.random() * 1000,
        });
      }
      sparksList = next;
    };

    const resize = () => {
      const rect = root.getBoundingClientRect();
      const q = clamp(cfg().quality, 0.25, 1);
      dpr = Math.min(window.devicePixelRatio || 1, 2) * q;
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      paletteKey = "";
      rebuildSparks();
    };

    const preparePalette = () => {
      const c = cfg();
      const key = `${c.colors[0]}|${c.colors[1]}|${c.mode}|${c.backgroundColor}`;
      if (key === paletteKey) return;
      paletteKey = key;
      const bg = parseColor(c.backgroundColor);
      const luma = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255;
      inkMode = c.mode === "ink" || (c.mode === "auto" && luma > 0.45);
      palette = buildPalette(parseColor(c.colors[0]), parseColor(c.colors[1]), inkMode);
      paletteCss = palette.map((rgb) => {
        const row: string[] = [];
        for (let a = 0; a <= 20; a += 1) row.push(`rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(a / 20).toFixed(2)})`);
        return row;
      });
      whiteCss = [];
      for (let a = 0; a <= 20; a += 1) whiteCss.push(`rgba(255,255,255,${(a / 20).toFixed(2)})`);
    };

    const gasShift = (yNorm: number, xNorm: number, phase: number, windV: number) =>
      (windV * (0.4 + yNorm) + 0.06 * Math.sin(phase * 0.4 + yNorm * 6)) * 0.18 + xNorm * 0.02;

    const fbm = (x: number, y: number) => {
      const x0 = Math.floor(x), y0 = Math.floor(y);
      const fx = x - x0, fy = y - y0;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const a = hash2(x0, y0), b = hash2(x0 + 1, y0), c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
      const lo = mix(mix(a, b, sx), mix(c, d, sx), sy);
      const x1 = x * 2.03 + 17.3, y1 = y * 2.01 + 9.1;
      const xb = Math.floor(x1), yb = Math.floor(y1);
      const gx = x1 - xb, gy = y1 - yb;
      const tx = gx * gx * (3 - 2 * gx), ty = gy * gy * (3 - 2 * gy);
      const e = hash2(xb, yb), f = hash2(xb + 1, yb), g = hash2(xb, yb + 1), h = hash2(xb + 1, yb + 1);
      const hi = mix(mix(e, f, tx), mix(g, h, tx), ty);
      return lo * 0.68 + hi * 0.32;
    };

    const draw = (nowMs: number) => {
      const c = cfg();
      preparePalette();
      const t = ((nowMs - startedAt) / 1000) * clamp(c.speed, 0, 8);
      const bg = parseColor(c.backgroundColor);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
      ctx.fillRect(0, 0, W, H);
      if (W < 2 || H < 2 || !palette.length) return;

      const chars = ramp();
      const n = chars.length;
      const fontPx = clamp(c.glyphSize, 5, 64);
      const family = c.fontFamily || DEFAULT_FONT;
      ctx.font = `${fontPx}px ${family}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const charW = measure(fontPx, family);
      const cellW = Math.max(2, charW * clamp(c.spacing, 0.6, 3));
      const cellH = Math.max(3, fontPx * 1.04);
      const cols = Math.max(1, Math.ceil(W / cellW));
      const rows = Math.max(1, Math.ceil(H / cellH));
      const heightFrac = clamp(c.height, 0.05, 1);
      const flameRows = Math.min(rows, Math.ceil((H * heightFrac) / cellH) + 2);
      const fuelVal = clamp(c.fuel, 0, 2);
      const turbulenceVal = clamp(c.turbulence, 0, 2);
      const flickerVal = clamp(c.flicker, 0, 1);
      const speedVal = clamp(c.speed, 0, 8);
      const pulseVal = clamp(c.pulse, 0, 1);
      const pulseMul = 1 + pulseVal * 0.26 * Math.sin(t * 1.7);
      const exposure = clamp(c.intensity, 0, 3) * pulseMul;
      const glowVal = clamp(c.glow, 0, 3);
      const smokeVal = clamp(c.smoke, 0, 1);
      const windVal = clamp(c.wind, -1, 1);
      const gustNow = windVal * (0.75 + 0.25 * Math.sin(t * 0.23) + 0.12 * Math.sin(t * 0.61 + 1.4));
      const phase = (nowMs / 1000) * speedVal;
      const windRow: number[] = [];
      for (let row = 0; row < rows; row += 1) {
        const yNorm = row / Math.max(1, rows - 1);
        windRow.push((gustNow * (0.35 + yNorm * 1.25) + 0.04 * Math.sin(t * 0.8 + yNorm * 5.5)) * 0.22);
      }
      const bedRows = Math.max(1, Math.round(rows * 0.07));
      const ptr = pointerRef.current;
      const snuffActive = c.interactive && c.snuff && ptr.active;
      const snuffR = Math.max(1, c.snuffRadius);
      const snuffPow = clamp(c.snuffStrength, 0, 1);
      const impulses = impulsesRef.current;
      if (impulses.length) {
        const nowS = nowMs / 1000;
        for (let i = impulses.length - 1; i >= 0; i -= 1) {
          if (nowS - impulses[i].start > 2.4) impulses.splice(i, 1);
        }
      }
      const nowS = nowMs / 1000;

      const bedHot = palette[palette.length - 1];
      const smokeRGB: RGB = inkMode ? [90, 90, 96] : [190, 190, 200];

      // Soft bloom at the bed: one cheap gradient band instead of a shadowBlur per glyph. On a
      // light background the white-hot glyphs are cut out of this tinted band; on dark ones the
      // band reads as the ember's glow.
      const bandH = Math.min(H, Math.max(H * 0.1, H * heightFrac * 0.62));
      const hotCol = palette[Math.min(palette.length - 1, 32)];
      const bandAlpha = clamp(0.36 * exposure * (0.35 + glowVal * 0.75) * (inkMode ? 1 : 0.85), 0, 0.72);
      if (bandAlpha > 0.01) {
        const grad = ctx.createLinearGradient(0, H, 0, H - bandH);
        grad.addColorStop(0, `rgba(${hotCol[0]},${hotCol[1]},${hotCol[2]},${bandAlpha})`);
        grad.addColorStop(0.55, `rgba(${hotCol[0]},${hotCol[1]},${hotCol[2]},${bandAlpha * 0.32})`);
        grad.addColorStop(1, `rgba(${hotCol[0]},${hotCol[1]},${hotCol[2]},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, H - bandH, W, bandH);
      }

      // 1) smoke + flames, bottom rows upward
      for (let row = 0; row < rows; row += 1) {
        const yPix = H - (row + 0.5) * cellH;
        const yNorm = row / Math.max(1, rows - 1);
        const inFlames = row < flameRows;
        const smokeZone = !inFlames && row < Math.min(rows - 1, flameRows + Math.ceil((H * 0.28) / cellH));
        if (!inFlames && (!smokeZone || smokeVal <= 0)) continue;
        for (let col = 0; col < cols; col += 1) {
          const xNorm = col / Math.max(1, cols - 1);
          const xPix = (col + 0.5) * cellW;
          if (inFlames) {
            const xs = xNorm + windRow[row];
            const env = Math.max(0, 1 - yNorm / heightFrac);
            if (env <= 0.001) continue;
            const n1 = fbm(xs * 3.4 + 10.3, yNorm * 5.2 - phase * 0.95 + 0.7);
            const n2 = fbm(xs * 7.6 - 4.1, yNorm * 10.5 - phase * 1.85 + 3.7);
            let heat = env * (0.56 + 0.86 * turbulenceVal * n1) + 0.3 * turbulenceVal * n2 * env;
            const bed = row <= bedRows
              ? 0.55 + 0.45 * hash1(col * 1.7 + row * 3.1)
              : Math.exp(-(row - bedRows) / 2.6) * 0.42;
            heat = heat * fuelVal + bed * (0.55 + 0.45 * fuelVal);
            if (row <= bedRows) heat = Math.max(heat, 0.94 + 0.24 * hash1(col * 0.9 + row * 2.3 + Math.floor(phase * 3)));
            // Stoke impulses (click / ref.stoke)
            for (let k = 0; k < impulses.length; k += 1) {
              const im = impulses[k];
              const age = nowS - im.start;
              const dx = (xNorm - im.x) / 0.2;
              heat += im.power * Math.exp(-age * 1.9) * Math.exp(-dx * dx) * 0.85 * (0.35 + env);
            }
            // Pointer snuff
            if (snuffActive) {
              const dxp = xPix - ptr.x, dyp = yPix - ptr.y;
              const d = Math.sqrt(dxp * dxp + dyp * dyp);
              if (d < snuffR) {
                const f = 1 - d / snuffR;
                heat *= 1 - snuffPow * f * f;
              }
            }
            heat *= exposure;
            // Flicker
            if (flickerVal > 0) {
              const fr = Math.floor(phase * 11 + hash1(col + row * 7.1) * 3);
              heat *= 1 + flickerVal * (hash2(col * 2.3 + fr, row * 1.9) - 0.5) * 0.55;
            }
            if (heat < 0.055) continue;
            const h = clamp(heat, 0, 1);
            const pIdx = Math.min(palette.length - 1, Math.floor(h * palette.length));
            const alpha = clamp(0.14 + h * 0.9, 0, 1);
            const aIdx = Math.max(0, Math.min(20, Math.round(alpha * 20)));
            const rnd = hash2(col * 3.7 + row * 5.1, Math.floor(phase * 9 + hash1(col + row) * 4));
            let gi = Math.floor(clamp(h + (flickerVal ? (rnd - 0.5) * 0.16 * flickerVal : 0), 0, 1) * (n - 1));
            gi = clamp(gi, 1, n - 1);
            const glyph = chars[gi];
            if (inkMode && heat > 0.88) {
              // White-hot bed glyphs inside the tinted glow band.
              ctx.fillStyle = whiteCss[aIdx];
            } else {
              ctx.fillStyle = paletteCss[pIdx][aIdx];
            }
            ctx.fillText(glyph, xPix, yPix);
          } else if (smokeZone && smokeVal > 0) {
            const rise = (row - flameRows) / Math.max(1, rows - flameRows);
            const n = fbm(xNorm * 3.2 + 5.2 + gasShift(yNorm, xNorm, phase, windVal), yNorm * 5.5 - phase * 0.75);
            if (n < 0.56) continue;
            const a = clamp((n - 0.56) * 2.6, 0, 1) * smokeVal * clamp(0.36 - rise * 0.28, 0.06, 0.4);
            if (a < 0.015) continue;
            const rnd = hash2(col * 2.1, row * 3.3 + Math.floor(phase * 2));
            const idx = clamp(Math.floor(rnd * (n - 1) * 0.55), 1, n - 1);
            ctx.fillStyle = `rgba(${smokeRGB[0]},${smokeRGB[1]},${smokeRGB[2]},${a})`;
            ctx.fillText(chars[idx], xPix, yPix);
          }
        }
      }

      // 2) sparks drifting up from the bed
      const sparkFrac = clamp(c.sparks, 0, 1);
      if (sparkFrac > 0 && sparksList.length) {
        if (!reducedMotion) {
          const dt = 0.033;
          for (const sp of sparksList) {
            sp.life += dt;
            sp.vy -= 8 * dt;
            sp.x += (sp.vx + gustNow * 26) * dt;
            sp.y += sp.vy * dt;
            sp.vx += Math.sin(phase * 2.2 + sp.seed) * 10 * dt;
            if (sp.life > sp.max || sp.y < -10) {
              sp.x = Math.random() * W;
              sp.y = H * (0.02 + Math.random() * 0.08);
              sp.vy = -(24 + Math.random() * 58);
              sp.vx = (Math.random() - 0.5) * 16;
              sp.life = 0;
              sp.max = 1.6 + Math.random() * 2.6;
              sp.seed = Math.random() * 1000;
            }
          }
        }
        for (const sp of sparksList) {
          const age = clamp(sp.life / sp.max, 0, 1);
          const alpha = (1 - age) * (1 - age) * clamp(exposure, 0, 1.4) * (0.4 + 0.6 * hash1(sp.seed));
          if (alpha < 0.03) continue;
          const idx = inkMode
            ? Math.floor(palette.length * 0.55 + hash1(sp.seed) * palette.length * 0.35)
            : Math.floor(palette.length * 0.7 + hash1(sp.seed) * palette.length * 0.3);
          const rgb = palette[Math.min(palette.length - 1, idx)];
          ctx.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(alpha, 0, 1)})`;
          const glyph = sparkFrac > 0.5 ? chars[Math.max(1, Math.min(n - 1, Math.floor(n * 0.65)))] : "*";
          ctx.fillText(glyph, sp.x, sp.y);
        }
      } else if (inkMode) {
        // Ensure the bed stays legible on a light background even with pale colours.
        ctx.fillStyle = `rgba(${bedHot[0]},${bedHot[1]},${bedHot[2]},${0.2 * exposure})`;
      }
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden || cfg().paused) return;
      // 30 fps cap keeps the background light next to the live list.
      if (now - lastFrame < 31) return;
      lastFrame = now;
      draw(now);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (cfg().paused || reducedMotion) {
        draw(reducedMotion ? startedAt : performance.now());
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    resize();
    start();

    const ro = new ResizeObserver(() => {
      resize();
      if (cfg().paused || reducedMotion) draw(performance.now());
    });
    ro.observe(root);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(root);
    const onVis = () => {
      if (!document.hidden && !cfg().paused && !reducedMotion) start();
    };
    document.addEventListener("visibilitychange", onVis);

    const onPointer = (e: PointerEvent) => {
      const c = cfg();
      if (!c.interactive) return;
      const r = root.getBoundingClientRect();
      pointerRef.current = { x: e.clientX - r.left, y: e.clientY - r.top, active: true };
      if (e.type === "pointerdown" && c.clickStoke) {
        const xn = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
        impulsesRef.current.push({ x: xn, start: performance.now() / 1000, power: clamp(c.stokeStrength, 0, 3) });
        if (impulsesRef.current.length > 8) impulsesRef.current.shift();
      }
    };
    const onLeave = () => { pointerRef.current.active = false; };
    root.addEventListener("pointermove", onPointer, { passive: true });
    root.addEventListener("pointerdown", onPointer, { passive: true });
    root.addEventListener("pointerleave", onLeave, { passive: true });
    root.addEventListener("pointercancel", onLeave, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      root.removeEventListener("pointermove", onPointer);
      root.removeEventListener("pointerdown", onPointer);
      root.removeEventListener("pointerleave", onLeave);
      root.removeEventListener("pointercancel", onLeave);
    };
  }, [
    colors, backgroundColor, mode, charset, fontFamily, glyphSize, spacing, height, fuel, turbulence,
    wind, flicker, sparks, smoke, pulse, speed, glow, intensity, interactive, snuff, snuffRadius,
    snuffStrength, clickStoke, stokeStrength, paused, quality,
  ]);

  return (
    <div ref={rootRef} className={cn("glyph-ember", className)} style={style} data-mode={mode}>
      <canvas ref={canvasRef} className="glyph-ember-canvas" aria-hidden="true" />
      {children != null ? <div className="glyph-ember-content">{children}</div> : null}
    </div>
  );
}

export const GlyphEmber = forwardRef<GlyphEmberHandle, GlyphEmberProps>(GlyphEmberInner);
GlyphEmber.displayName = "GlyphEmber";

export default GlyphEmber;
