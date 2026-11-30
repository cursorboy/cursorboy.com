"use client";

import { useEffect, useRef } from "react";
import { hueFor } from "@/content/scenes";
import { onFlock, pool, type FlockSpec } from "@/lib/flock";
import { EMBLEMS } from "@/lib/emblems";
import { INKS, newGame, type Game, type Input } from "@/lib/games";
import { moved, cutUrl, depthUrl, type Scene } from "@/lib/scene";
import { STRIDE, Surface } from "@/lib/surface";
import { loadPail, makeDye, nextDye, type Dye } from "@/lib/dyes";
import { pink, say, sheet } from "@/lib/stage";
import { blocks, strokes } from "@/lib/strokes";
import type { Act } from "@/lib/words";

/**
 * One flock of cursors, mounted once in the layout and never unmounted. It sits
 * behind the page, on a ground that ripples when you click it (surface.ts).
 *
 * Every cursor has a slot in the current shape and a spring. Changing pages just
 * changes the slots. There are always the same number of them: the ones a shape
 * doesn't need stand exactly on top of the ones it does, and peel off again when
 * they're wanted. Nobody is ever spawned.
 *
 * Pictures are solids, made of exactly the cursors that were spelling the word.
 * Pink touches the word; from there, like dye in water, they roll over one after
 * another and show their new colour, then lift off and become the thing. You can
 * turn it, get closer to it, and put your hand through it. Particle 0 is the pink one: it goes to [data-guide], and it
 * is the only one you can pick up.
 */
/** p: scene part. z and the two slopes: where it sits on the solid; back: round the far side */
type Slot = { x: number; y: number; s: number; a?: number; r?: number; g?: number; b?: number; p?: number; z?: number; gx?: number; gy?: number; back?: boolean };
const TAU = Math.PI * 2;
const BLUE = "#2447d8";
const hex = (c: string) => [1, 3, 5].map((j) => parseInt(c.slice(j, j + 2), 16) / 255);
/** Whatever the browser calls a colour, as sRGB 0..1. */
function parse(c: string): number[] {
  const n = (c.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
  if (c.startsWith("oklab")) {
    const [L, A, B] = n;
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  }
  return c.startsWith("color(") ? n.slice(0, 3) : n.slice(0, 3).map((v) => v / 255);
}

function family() {
  return getComputedStyle(document.documentElement).getPropertyValue("--font-display") || "sans-serif";
}
function scratch(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c.getContext("2d", { willReadFrequently: true })!;
}
/** Fill a mask with about `n` evenly spaced points. */
function fill(g: CanvasRenderingContext2D, n: number): { x: number; y: number; gap: number }[] {
  const { width: w, height: h } = g.canvas;
  const d = g.getImageData(0, 0, w, h).data;
  let area = 0;
  for (let i = 3; i < d.length; i += 16) if (d[i] > 128) area++;
  const gap = Math.max(4, Math.sqrt((area * 4) / Math.max(1, n)));
  const out = [];
  let odd = 0;
  for (let y = gap / 2; y < h; y += gap, odd ^= 1)
    for (let x = gap / 2 + (odd * gap) / 2; x < w; x += gap)
      if (d[((y | 0) * w + (x | 0)) * 4 + 3] > 128) out.push({ x, y, gap });
  return out;
}
function wrap(t: string, max: number) {
  const out = [""];
  for (const q of t.split(" ")) {
    if (out[out.length - 1] && (out[out.length - 1] + " " + q).length > max) out.push(q);
    else out[out.length - 1] = (out[out.length - 1] + " " + q).trim();
  }
  return out;
}
const pics = new Map<string, Promise<HTMLImageElement>>();
function picture(src: string) {
  let p = pics.get(src);
  if (!p) {
    p = (async () => {
      // a dropped connection shouldn't cost anyone their tiger
      for (let k = 0; ; k++) {
        try {
          const img = new Image();
          img.src = src;
          await img.decode();
          return img;
        } catch (e) {
          if (k === 2) throw e;
          await new Promise((r) => setTimeout(r, 500 * (k + 1)));
        }
      }
    })();
    if (pics.size > 60) pics.clear();
    pics.set(src, p);
    p.catch(() => pics.delete(src));
  }
  return p;
}

/** How far each bit of a picture stands off the page (0: front, 1: thickness). */
async function depth(src: string): Promise<((u: number, v: number, half: number) => number) | null> {
  try {
    const img = await picture(src), w = img.naturalWidth, h = img.naturalHeight >> 1;
    const g = scratch(w, h * 2);
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, w, h * 2).data;
    return (u, v, half) => {
      const x = Math.max(0, Math.min(w - 1.01, u * w - 0.5)), y = Math.max(0, Math.min(h - 1.01, v * h - 0.5)), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
      const at = (p: number, q: number) => d[((q + half * h) * w + p) * 4] / 255;
      return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
    };
  } catch {
    return null; // flat, then
  }
}

/** Draw each part for real, then read it back as strokes. */
async function sceneSlots(scene: Scene, w: number, h: number, n: number): Promise<Slot[]> {
  const bu = Math.min(w / 100, h / 60);
  const unique = [...new Set(scene.parts.map((p) => cutUrl(p)))];
  const imgs = new Map(await Promise.all(unique.map(async (u) => [u, await picture(u)] as const)));
  const deeps = new Map(await Promise.all([...new Set(scene.parts.map((p) => depthUrl(p)))].map(async (u) => [u, await depth(u)] as const)));
  const drawn = scene.parts.map((p) => {
    const img = imgs.get(cutUrl(p))!;
    const px = Math.max(24, (p.size / 100) * 60 * bu), iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
    // a long thing may be wider than its box is tall
    const k = Math.min(px / ih, (px * 1.5) / iw), W = Math.ceil(iw * k), H = Math.ceil(ih * k);
    const g = scratch(W, H);
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, W, H);
    const data = g.getImageData(0, 0, W, H);
    let area = 0;
    for (let i = 3; i < data.data.length; i += 16) if (data.data[i] > 110) area += 4;
    return { data, W, H, area, deep: deeps.get(depthUrl(p)) ?? null };
  });
  const total = drawn.reduce((t, q) => t + q.area, 0);
  if (!total) return [];
  return drawn.flatMap(({ data, W, H, area, deep }, p): Slot[] => {
    const N = Math.round((n * area) / total), behind = deep ? Math.round(N * 0.22) : 0, sides = deep ? Math.round(N * 0.13) : 0;
    const D = Math.min(W, H) * 0.62, step = 5;
    const front = (x: number, y: number) => (deep ? (deep(x / W, y / H, 0) - 0.42) * D : 0);
    const rear = (x: number, y: number) => (deep ? front(x, y) - deep(x / W, y / H, 1) * D * 0.6 : 0);
    const along = (t: number) => (Math.cos(t + 2.2) < 0 ? t + Math.PI : t); // all roughly the way a cursor points
    const lean = (v: number) => Math.max(-1.4, Math.min(1.4, v));
    const set = (q: ReturnType<typeof blocks>[number], back: boolean): Slot => {
      const f = back ? rear : front;
      const gx = lean((f(q.x + step, q.y) - f(q.x - step, q.y)) / (2 * step)), gy = lean((f(q.x, q.y + step) - f(q.x, q.y - step)) / (2 * step));
      return {
        ...q, x: q.x - W / 2, y: q.y - H / 2, p, back,
        z: f(q.x, q.y),
        gx, gy,
        // they point along the contours, so you can read the form
        a: Math.hypot(gx, gy) > 0.12 ? along(Math.atan2(gx, -gy)) : -2.2,
      };
    };
    const A = blocks(data, N - behind - sides).map((q) => set(q, false));
    const B = behind ? blocks(data, behind).map((q) => set({ ...q, r: q.r * 0.86, g: q.g * 0.86, b: q.b * 0.86 }, true)) : [];
    if (!A.length) return [];
    const size = A[0].s;
    // and the sides, or it would be hollow edge on
    const C2: Slot[] = [], px = data.data;
    for (let t = 0; C2.length < sides && t < sides * 60; t++) {
      const x = Math.random() * W, y = Math.random() * H, j = ((y | 0) * W + (x | 0)) * 4;
      if (px[j + 3] < 200) continue;
      const f = front(x, y), r = rear(x, y), e = 4;
      const ux = front(x + e, y) - rear(x + e, y) - (front(x - e, y) - rear(x - e, y)), uy = front(x, y + e) - rear(x, y + e) - (front(x, y - e) - rear(x, y - e));
      const steep = Math.hypot(ux, uy) / (2 * e);
      if (f - r < 10 || steep * 0.9 < Math.random()) continue;
      const u = Math.hypot(ux, uy), z0 = r + 5 + (f - r - 14) * Math.random();
      C2.push({ x: x - W / 2, y: y - H / 2, p, z: z0, s: size, a: -2.2 + Math.random(), gx: (ux / u) * 1.1, gy: (uy / u) * 1.1, r: (px[j] / 255) * 0.9, g: (px[j + 1] / 255) * 0.9, b: (px[j + 2] / 255) * 0.9 });
    }
    // the sides take their colour from whatever is nearest on the front
    for (const q of C2) {
      let best = A[0], e = 1e9;
      for (let t = 0; t < A.length; t += 3) { const v = (A[t].x - q.x) ** 2 + (A[t].y - q.y) ** 2; if (v < e) { e = v; best = A[t]; } }
      q.r = best.r! * 0.92; q.g = best.g! * 0.92; q.b = best.b! * 0.92;
    }
    return A.concat(B, C2);
  });
}

async function logoSlots(src: string, w: number, h: number, n: number): Promise<Slot[]> {
  const img = await picture(src);
  const iw = img.naturalWidth || 100, ih = img.naturalHeight || 100;
  const k = Math.min((w * 0.8) / iw, (h * 0.8) / ih), W = Math.round(iw * k), H = Math.round(ih * k);
  const g = scratch(W, H);
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, W, H);
  return strokes(g.getImageData(0, 0, W, H), n).map((q) => ({ ...q, x: q.x + (w - W) / 2, y: q.y + (h - H) / 2 }));
}

async function shape(spec: FlockSpec, w: number, h: number, n: number): Promise<Slot[]> {
  if (spec.kind === "text") {
    const g = scratch(w, h);
    const lines = w < 620 && spec.text === "piam parekh" ? ["piam", "parekh"] : wrap(spec.text, w < 620 ? 9 : 16);
    g.font = `800 100px ${family()}`;
    const widest = Math.max(...lines.map((l) => g.measureText(l).width), 1);
    const size = Math.min((w / widest) * 98, (h / lines.length) * 0.86, 340);
    g.font = `800 ${size}px ${family()}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 0.84 - size * 0.04));
    return fill(g, n - 1).map((p) => ({ x: p.x, y: p.y, s: Math.min(1.25, p.gap / 7.4) }));
  }
  if (spec.kind === "scene") return sceneSlots(spec.scene, w, h, n - 1);
  if (spec.kind === "logo") return logoSlots(spec.src, w, h, Math.min(n, 5200));

  if (spec.kind === "photo") {
    const img = new Image();
    img.src = spec.src;
    await img.decode();
    const gap = Math.sqrt((w * h) / (n * 1.25));
    const cols = Math.max(1, Math.floor(w / gap)), rows = Math.max(1, Math.floor(h / gap));
    const g = scratch(cols, rows);
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, cols, rows);
    const d = g.getImageData(0, 0, cols, rows).data;
    const lumAt = (c: number, r: number) => {
      const i = (Math.max(0, Math.min(rows - 1, r)) * cols + Math.max(0, Math.min(cols - 1, c))) * 4;
      return d[i + 3] < 110 ? -1 : (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
    };
    // a few thousand cursors can't hold a face on tone alone, so push the local
    // contrast: each cell is compared with its neighbourhood
    const local = (c: number, r: number) => {
      let sum = 0, k = 0;
      for (let y = -3; y <= 3; y++)
        for (let x = -3; x <= 3; x++) {
          const l = lumAt(c + x, r + y);
          if (l >= 0) { sum += l; k++; }
        }
      return k ? sum / k : 0;
    };
    const out: Slot[] = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) * 4;
        if (d[i + 3] < 110) continue;
        const l0 = lumAt(c, r);
        const lum = Math.max(0, Math.min(1, (l0 - 0.08) / 0.8 + (l0 - local(c, r)) * 0.85));
        // halftone: darker skin of the photo, bigger cursor
        const ink = Math.pow(1 - lum, 1.15);
        if (ink < 0.05) continue;
        out.push({ x: ((c + 0.5) / cols) * w, y: ((r + 0.5) / rows) * h, s: (0.18 + ink * 1.3) * (gap / 10.5) });
      }
    return out;
  }

  if (spec.kind === "emblem") {
    const e = EMBLEMS[spec.slug];
    if (!e) return [];
    const u = Math.min(w, h) / 108;
    const g = scratch(w, h);
    g.translate(w / 2 - 50 * u, h / 2 - 50 * u);
    g.scale(u, u);
    e.draw(g);
    return fill(g, Math.min(n, 3200)).map((p) => ({ x: (p.x - w / 2) / u + 50, y: (p.y - h / 2) / u + 50, s: Math.min(1.5, p.gap / 8) }));
  }
  if (spec.kind === "act" || spec.kind === "game") return Array.from({ length: n - 1 }, () => ({ x: 0, y: 0, s: 1 }));

  if (spec.kind === "climb") {
    const out: Slot[] = [], size = Math.min(w * 0.8, h * 2.6), x0 = (w - size) / 2, hh = Math.min(h * 0.8, size * 0.5), y0 = (h + hh) / 2, N = Math.min(n, 2300);
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const step = t * 5, k = Math.floor(step), f = step - k;
      const e = f * f * f * (f * (f * 6 - 15) + 10);
      out.push({ x: x0 + t * size, y: y0 - ((k + e) / 5) * hh + (((i * 0.618) % 1) - 0.5) * 34, s: 0.85 });
    }
    return out;
  }
  // arrow
  const g = scratch(w, h);
  const u = Math.min(w / 13.4, h / 20.4);
  g.scale(u, u);
  g.fill(new Path2D("M0 0v17.4l4.2-3.9 2.9 6.7 3.1-1.4-2.9-6.5 5.9-.3z"));
  return fill(g, Math.min(n, 2300)).map((p) => ({ x: p.x, y: p.y, s: Math.min(1.3, p.gap / 8.2) }));
}

type Spot = { x: number; y: number; s: number; a: number | undefined };
/** Pink, left to itself. `word`: needs a word to play on. */
const GAGS = {
  lap: { dur: 3800, word: false }, nap: { dur: 8200, word: false }, trampoline: { dur: 4300, word: true }, peek: { dur: 6400, word: false },
  boop: { dur: 3600, word: false }, moonwalk: { dur: 4200, word: false }, dive: { dur: 3900, word: true }, juggle: { dur: 4600, word: true },
  wave: { dur: 3400, word: true }, tornado: { dur: 4200, word: true }, tour: { dur: 5200, word: true },
};
type GagName = keyof typeof GAGS;

export default function Flock() {
  const ref = useRef<HTMLCanvasElement>(null);
  const hitRef = useRef<HTMLButtonElement>(null);
  const topRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLCanvasElement>(null);
  const gooRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const hit = hitRef.current;
    if (!canvas || !hit) return;
    let surf: Surface;
    try {
      surf = new Surface(canvas);
    } catch {
      document.documentElement.dataset.still = ""; // no WebGL: plain type stands in
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduce = mq.matches;

    let vw = 0, vh = 0, dpr = 1, raf = 0, last = 0, dead = false, job = 0;
    let n = 0, mainN = 0;
    let x = new Float32Array(0), y = x, vx = x, vy = x, s = x, a = x, k = x, ph = x;
    let hA = x, hB = x, hC = x; // three fixed dice per cursor
    // off the page; how the surface lies; how loose it is; where home was last frame
    let z = x, vz = x, gxA = x, gyA = x, wA = x, loose = x, hx = x, hy = x, hz = x;
    let att = new Uint8Array(0), stuck = new Uint8Array(0);
    let lead = 1, peel = false;
    let slots: Slot[] = [];
    let stop: { x: number; y: number } | null = null; // where the full stop goes
    let el: HTMLElement | null = null, spec: FlockSpec | null = null, goal: FlockSpec | null = null;
    let box = { left: 0, top: 0, width: 0, height: 0 };
    let built = { w: 0, h: 0 };
    let awake = 0;
    const m = { x: 0, y: 0, on: false, vx: 0, vy: 0, lx: 0, ly: 0 };
    // how the solid is held
    const cam = { yaw: 0, pitch: 0, vy: 0, vp: 0, zoom: 1, want: 1, fx: 0, fy: 0, gx: 0, gy: 0, at: -1e9, grab: false, far: 0, idle: 0, y: 0, p: 0 };
    const fingers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    let closeUp = false;
    // a well under your finger, and when it was last dropped
    const well = { on: false, t: 0, timer: 0 };
    let dropEnd = -1e9, tapAt = -1e9;
    // knocked flying: when the blast gets there, which way, and until when
    let bAt = x, bx0 = x, by0 = x, bz0 = x, gone = x;
    let struck = new Uint8Array(0);
    let dye: Dye | null = null, rung = true, staged = false;
    // colour: worn now, wanted, and when it may start to turn
    let col = x, want = x, turnAt = x;
    // gliding: where from, when, how long; and rolling over
    let sx0 = x, sy0 = y, sz0 = x, goAt = x, span = x, flipAt = x, roll = x;
    const dab = { x: 0, y: 0, at: 0, done: true };
    let first = true, shown = "", last2 = "", settle = 0, wildness = 1;
    let data = new Float32Array(0);
    let base = [0.8, 0.85, 0.96], baseUntil = 0;
    // pink
    let mode: "rest" | "held" | "flung" | "orbit" | "tour" = "rest";
    // what it gets up to when nobody is looking
    let gag: { name: GagName; at: number; dur: number; d: number; done: number } | null = null, gagAt = performance.now() + 13000, lastGag = "", poked = 0, gags: GagName[] = [];
    let modeAt = 0, spin = 0;
    const hold = { x: 0, y: 0, vx: 0, vy: 0, moved: 0, t: 0 };
    let drop: HTMLAnchorElement | null = null;
    const TRAIL = 260;
    const tX = new Float32Array(TRAIL), tY = new Float32Array(TRAIL);
    let tHead = 0;
    // games
    let game: Game | null = null, overAt = 0, hudAt = -1;
    const input: Input = { x: 0, y: 0, moved: false, down: false, tap: false, keys: new Set(), dir: "" };
    let swipe: { x: number; y: number } | null = null;
    let strip: CanvasRenderingContext2D | null = null;

    function seed() {
      vw = window.innerWidth;
      vh = window.innerHeight;
      const count = vw < 700 ? 3200 : 7000;
      dpr = Math.min(devicePixelRatio || 1, 2);
      canvas!.width = vw * dpr;
      canvas!.height = vh * dpr;
      const top = topRef.current!;
      top.width = vw * dpr;
      top.height = 72 * dpr;
      strip = top.getContext("2d");
      if (count === n) return;
      n = count;
      mainN = count > 4000 ? 2600 : 1400;
      const f = () => new Float32Array(n);
      x = f(); y = f(); vx = f(); vy = f(); s = f(); a = f(); k = f(); ph = f();
      hA = f(); hB = f(); hC = f(); turnAt = f(); goAt = f(); span = f(); flipAt = f(); sx0 = f(); sy0 = f(); sz0 = f();
      roll = f().fill(1);
      z = f(); vz = f(); gxA = f(); gyA = f(); wA = f(); loose = f(); hx = f(); hy = f(); hz = f();
      bAt = f(); bx0 = f(); by0 = f(); bz0 = f(); gone = f();
      struck = new Uint8Array(n);
      att = new Uint8Array(n);
      stuck = new Uint8Array(n);
      col = new Float32Array(n * 3);
      want = new Float32Array(n * 3);
      data = new Float32Array(n * STRIDE);
      first = true;
      for (let i = 0; i < n; i++) {
        const t = Math.random() * TAU, r = Math.hypot(vw, vh) * (0.55 + Math.random() * 0.25);
        x[i] = vw / 2 + Math.cos(t) * r;
        y[i] = vh / 2 + Math.sin(t) * r;
        k[i] = 0.016 + Math.random() * 0.02;
        ph[i] = Math.random() * TAU;
        hA[i] = Math.random();
        hB[i] = Math.random();
        hC[i] = Math.random();
      }
      m.x = vw / 2;
      m.y = vh * 0.35;
    }

    /** The page's accent. The cursors don't follow it; they need paint. */
    function accent(to: string) {
      document.documentElement.style.setProperty("--hue", to);
      baseUntil = performance.now() + 1400;
    }

    /** What colour everyone should end up, and how they get there. */
    function dress() {
      const now = performance.now();
      const plain = hex(spec?.kind === "act" ? (spec.hue ?? BLUE) : spec?.kind === "emblem" ? (EMBLEMS[spec.slug]?.color ?? BLUE) : location.pathname === "/" ? BLUE : hueFor(location.pathname));
      for (let i = 1; i < n; i++) {
        const q = slots[i - 1], j = i * 3;
        want[j] = q?.r ?? plain[0];
        want[j + 1] = q?.g ?? plain[1];
        want[j + 2] = q?.b ?? plain[2];
      }
      const glide = (spec?.kind === "scene" || spec?.kind === "text") && (last2 === "scene" || last2 === "text") && !first && !reduce;
      if (!glide) {
        for (let i = 1; i < n; i++) {
          turnAt[i] = now + hA[i] * 900; // they just turn, on the way
          flipAt[i] = goAt[i] = 0;
          roll[i] = 1;
        }
        dab.done = true;
        if (first || reduce) col.set(want);
        first = false;
        return;
      }
      // the same cursors, so a straight swap: whoever is furthest left here is
      // furthest left there, and the same top to bottom. Nobody crosses anybody.
      const N = n - 1, bands = Math.max(6, Math.round(Math.sqrt(N / 1.6))), per = Math.ceil(N / bands);
      const bu = Math.min(box.width / 100, box.height / 60), mid = box.left + box.width / 2, top = box.top + box.height / 2;
      const solid = spec!.kind === "scene" ? spec!.scene.parts : null;
      const px = slots.map((q) => (solid ? mid + (solid[q.p ?? 0].x - 50) * bu + q.x * (solid[q.p ?? 0].flip ? -1 : 1) : box.left + q.x));
      const py = slots.map((q) => (solid ? top + (solid[q.p ?? 0].y - 30) * bu + q.y : box.top + q.y));
      const sorted = (X: ArrayLike<number>, Y: ArrayLike<number>, from: number) => {
        const ids = Array.from({ length: N }, (_, i) => i + from).sort((p, q) => X[p] - X[q]);
        const out: number[] = [];
        for (let b = 0; b < N; b += per) out.push(...ids.slice(b, b + per).sort((p, q) => Y[p] - Y[q]));
        return out;
      };
      const here = sorted(x, y, 1), there = sorted(px, py, 0), mine: Slot[] = new Array(N);
      here.forEach((i, k) => (mine[i - 1] = slots[there[k]]));
      slots = mine;
      for (let i = 1; i < n; i++) {
        const q = slots[i - 1], j = i * 3;
        want[j] = q.r ?? plain[0]; want[j + 1] = q.g ?? plain[1]; want[j + 2] = q.b ?? plain[2];
      }
      const toScene = spec!.kind === "scene", back = last2 === "scene" && !toScene;
      let cx = 0, cy = 0, l = 1e9, t = 1e9, rr = -1e9, b = -1e9;
      for (let i = 1; i < n; i++) {
        cx += x[i]; cy += y[i];
        if (gone[i] > now) continue;
        l = Math.min(l, x[i]); rr = Math.max(rr, x[i]); t = Math.min(t, y[i]); b = Math.max(b, y[i]);
      }
      cx /= N; cy /= N;
      dye = toScene ? makeDye(nextDye(), { n, x, y, want, A: hA, B: hB, C: hC, l, t, r: rr, b, cx, cy, vw, vh }, now) : null;
      rung = !dye?.ring;
      struck.fill(0);
      dab.done = !dye?.touch;
      if (dye?.touch) { dab.x = dye.touch.x; dab.y = dye.touch.y; dab.at = dye.touch.at; }
      let end = now;
      for (let i = 1; i < n; i++) {
        const wave = dye ? dye.at(i) : now + (Math.hypot(x[i] - cx, y[i] - cy) / 900) * 1000 + hA[i] * 90;
        sx0[i] = x[i]; sy0[i] = y[i]; sz0[i] = z[i];
        flipAt[i] = dye || back ? wave : 0;
        if (!flipAt[i]) turnAt[i] = now + hA[i] * 400;
        // a beat to be seen in its new colour, then off
        goAt[i] = dye ? wave + 620 + hB[i] * 620 : back ? wave + 120 + hB[i] * 420 : now + hB[i] * 260 + ((x[i] - cx) / vw + 0.5) * 160;
        span[i] = dye ? 1500 + hC[i] * 1150 : back ? 1200 + hC[i] * 900 : 620 + hC[i] * 420;
        end = Math.max(end, goAt[i] + span[i]);
        att[i] = stuck[i] = 0;
        bAt[i] = gone[i] = 0;
        vx[i] *= 0.4; vy[i] *= 0.4;
      }
      wildness = dye || back ? 1 : 0.62;
      settle = dye ? end : now + 1500;
    }

    async function form(scatter = true) {
      const aim = goal;
      if (!el || !aim) return;
      const id = ++job;
      await document.fonts.ready;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      let next: Slot[];
      try {
        next = await shape(aim, r.width, r.height, n);
      } catch {
        return;
      }
      if (dead || id !== job || !next.length) return;
      spec = aim;
      dye = null;
      dropEnd = -1e9;
      if (gag) endGag();
      if (spec.kind !== "text" && spec.kind !== "game" && spec.kind !== "scene")
        for (let i = next.length - 1; i > 0; i--) {
          // never put together the same way twice
          const j = (Math.random() * (i + 1)) | 0;
          [next[i], next[j]] = [next[j], next[i]];
        }
      // a solid uses everyone: whoever is left over doubles up
      if (spec.kind === "scene" || spec.kind === "text") for (let i = 0, of = next.length; next.length < n - 1; i++) next.push(next[(i * 31) % of]);
      const before = (last2 = shown);
      shown = spec.kind === "scene" ? "scene" : spec.kind;
      slots = next;
      lead = Math.max(1, Math.min(n - 1, spec.kind === "act" ? mainN : spec.kind === "game" ? Math.min(n - 1, 2400) : next.length));
      if (scatter) {
        awake = performance.now();
        peel = before === "scene";
        // anyone out of sight comes out from behind someone who isn't
        const seen: number[] = [];
        for (let i = 1; i < n; i++) if (s[i] > 0.25) seen.push(i);
        for (let i = 1; i < n; i++) {
          att[i] = 0;
          if (spec.kind !== "scene") stuck[i] = 0;
          if (s[i] > 0.25 || !seen.length || first) continue;
          const d = seen[(Math.random() * seen.length) | 0];
          x[i] = x[d]; y[i] = y[d]; z[i] = z[d]; vx[i] = vx[d]; vy[i] = vy[d]; s[i] = s[d]; a[i] = a[d];
          col.copyWithin(i * 3, d * 3, d * 3 + 3);
        }
        if (spec.kind === "scene") { well.on = false; cam.want = 1; cam.fx = cam.fy = 0; cam.yaw -= Math.round(cam.yaw / TAU) * TAU; cam.at = -1e9; }
      } else {
        att.fill(0);
        if (spec.kind === "scene")
          for (let i = 1; i < n; i++) {
            // same picture, new size: they just change places
            const q = next[i - 1], j = i * 3;
            want[j] = q.r!; want[j + 1] = q.g!; want[j + 2] = q.b!;
          }
      }
      stop = null;
      if (spec.kind === "text") {
        const right = next.reduce((p, q) => Math.max(p, q.x), 0);
        const low = [...next].sort((p, q) => q.x - p.x).slice(0, 40).reduce((p, q) => Math.max(p, q.y), 0);
        stop = { x: right + 16, y: low - 3 };
      }
      built = { w: r.width, h: r.height };
      // a different size of board is a different game
      const reset = spec.kind === "game" && (scatter || !game || Math.abs(game.W - r.width) > 40 || Math.abs(game.H - r.height) > 60);
      if (spec.kind === "game" && reset) {
        game = newGame(spec.name, r.width, r.height, Math.min(n - 1, 2400));
        game.frame();
      }
      if (scatter) dress();
      if (spec.kind === "game") {
        if (reset) {
          overAt = performance.now();
          hudAt = -1;
          input.down = input.tap = input.moved = false;
          input.keys.clear();
          input.dir = "";
          play();
        }
      } else game = null;
      if (spec.kind === "act" && spec.name === "boom" && !reduce) return onBurst();
      if (reduce) {
        guideAt = -1e9;
        step(performance.now(), true);
        draw(performance.now());
      }
    }

    let guideEl: Element | null = null, guideAt = -1e9;
    function guide(now: number) {
      if (now - guideAt > 90) {
        guideEl = document.querySelector("[data-guide]");
        guideAt = now;
      }
      return guideEl?.getBoundingClientRect() ?? null;
    }

    // ── acting words out ───────────────────────────────────────────────────
    const o = { x: 0, y: 0, a: NaN, s: 1, k: 0.06, d: 0.78, s0: 0 };
    function act(name: Act, i: number, now: number) {
      const t = now / 1000, f = i / mainN, A = hA[i], B = hB[i], C = hC[i];
      const cx = box.left + box.width / 2, cy = box.top + box.height / 2, w = box.width, h = box.height;
      const R = Math.min(w, h) * 0.47, floor = box.top + h;
      o.a = NaN; o.s = 1; o.k = 0.05; o.d = 0.8;
      if (name === "rain" || name === "snow") {
        const rain = name === "rain";
        const sp = rain ? 0.65 + B * 0.5 : 0.07 + B * 0.07;
        o.y = ((C + t * sp) % 1) * (vh + 80) - 40;
        o.x = A * vw + (rain ? 0 : Math.sin(t * 0.8 + B * 9) * 34);
        // your pointer is the umbrella
        const dx = o.x - m.x;
        if (rain && m.on && Math.abs(dx) < 95 && o.y > m.y - Math.sqrt(9025 - dx * dx) * 0.55)
          o.x = m.x + (dx < 0 ? -1 : 1) * (95 + (o.y - m.y) * 0.03 + B * 8);
        o.s = rain ? 0.85 : 0.45 + B * 0.6;
        o.a = rain ? Math.PI / 2 : Math.PI / 2 + Math.sin(t + B * 9);
        o.k = 0.35; o.d = 0.6;
        if (Math.abs(y[i] - o.y) > vh * 0.6) { x[i] = o.x; y[i] = o.y; vx[i] = vy[i] = 0; }
      } else if (name === "fire") {
        const age = (A + t * (0.45 + B * 0.35)) % 1;
        // a bulb that pinches into three licking tongues
        const tongue = (i % 3) - 1, tall = tongue ? 0.68 : 1;
        const bulb = Math.sin(Math.min(1, age * 0.86 + 0.14) * Math.PI) ** 0.8 * (1 - age * 0.5);
        o.x = cx + (C - 0.5) * R * 1.25 * bulb + tongue * age * R * 0.42 + Math.sin(t * 3.2 + age * 6 + tongue * 2) * age * age * 48;
        o.y = floor - age * tall * h * 0.96;
        o.s = 1.7 * (1 - age); o.a = -Math.PI / 2 + Math.sin(t * 4 + B * 9) * 0.5;
        o.k = 0.2; o.d = 0.65;
        if (y[i] < o.y - h * 0.5) { x[i] = o.x; y[i] = o.y; vx[i] = vy[i] = 0; }
      } else if (name === "heart") {
        const q = A * TAU, r = Math.sqrt(B), beat = 1 + Math.max(0, Math.sin(t * 5.2)) ** 8 * 0.12 + Math.max(0, Math.sin(t * 5.2 - 1)) ** 8 * 0.07;
        const u = (R / 17) * r * beat;
        o.x = cx + 16 * Math.sin(q) ** 3 * u;
        o.y = cy - (13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) * u;
        o.k = 0.12; o.d = 0.7;
      } else if (name === "clock") {
        const now2 = new Date();
        const sec = now2.getSeconds(), min = now2.getMinutes() + sec / 60, hr = (now2.getHours() % 12) + min / 60;
        const hand = (turn: number, len: number, wide: number) => {
          const q = turn * TAU - Math.PI / 2, l = (A - 0.08) * len * R, p = (B - 0.5) * wide;
          o.x = cx + Math.cos(q) * l - Math.sin(q) * p;
          o.y = cy + Math.sin(q) * l + Math.cos(q) * p;
          o.a = q;
        };
        if (f < 0.42) { const q = A * TAU; o.x = cx + Math.cos(q) * (R - B * 12); o.y = cy + Math.sin(q) * (R - B * 12); o.a = q + Math.PI / 2; }
        else if (f < 0.6) { const q = ((i % 12) / 12) * TAU, l = R * (0.8 + B * 0.1); o.x = cx + Math.cos(q) * l - Math.sin(q) * (C - 0.5) * 9; o.y = cy + Math.sin(q) * l + Math.cos(q) * (C - 0.5) * 9; o.a = q; }
        else if (f < 0.78) hand(hr / 12, 0.52, 18);
        else if (f < 0.95) hand(min / 60, 0.76, 11);
        else hand(sec / 60, 0.82, 2);
        o.k = 0.14; o.d = 0.66;
      } else if (name === "eyes") {
        const side = i & 1 ? 1 : -1, ex = cx + side * R * 0.95;
        const lid = t % 4.2 < 0.18 ? 0.08 : 1;
        const q = A * TAU, look = Math.atan2(m.y - cy, m.x - ex), far = Math.min(1, Math.hypot(m.x - ex, m.y - cy) / (R * 0.9));
        if (f < 0.5) { const e = 1 - B * 0.11; o.x = ex + Math.cos(q) * R * 0.78 * e; o.y = cy + Math.sin(q) * R * 0.9 * lid * e; }
        else { const r = Math.sqrt(B) * R * 0.36; o.x = ex + Math.cos(look) * R * 0.34 * far + Math.cos(q) * r; o.y = cy + (Math.sin(look) * R * 0.42 * far + Math.sin(q) * r) * lid; }
        o.k = 0.16; o.d = 0.64;
      } else if (name === "galaxy") {
        const r = Math.sqrt(A), q = ((i % 3) / 3) * TAU + r * 4.2 + t * 0.4 * (1.4 - r) + (B - 0.5) * (0.35 + r * 0.5);
        o.x = cx + Math.cos(q) * r * Math.min(w * 0.46, R * 2.1);
        o.y = cy + Math.sin(q) * r * R * 0.95;
        o.s = 0.4 + C * 0.9; o.a = q + Math.PI / 2;
      } else if (name === "birds") {
        const l = t - A * 1.3;
        o.x = cx + Math.sin(l * 0.62) * w * 0.3 + (B - 0.5) * w * 0.3 * (0.6 + 0.4 * Math.sin(l * 1.1 + C * 5));
        o.y = cy + Math.sin(l * 1.05) * h * 0.22 + (C - 0.5) * h * 0.5 * (0.45 + 0.4 * Math.sin(l * 0.9 + B * 5));
        o.a = Math.atan2(Math.cos(l * 1.05) * 0.23 * h, Math.cos(l * 0.62) * 0.19 * w);
        o.s = 0.6 + B * 0.5; o.k = 0.03; o.d = 0.86;
      } else if (name === "tornado") {
        const r = (0.02 + A * A * 0.2) * w, q = B * TAU + t * (6.5 - A * 4);
        o.x = cx + Math.cos(q) * r + Math.sin(t * 1.3 + A * 3) * 46 * (1 - A * 0.5);
        o.y = floor - A * h * 0.97 + Math.sin(q) * r * 0.16;
        o.s = 0.65 + (Math.sin(q) + 1) * 0.35; o.a = q + Math.PI / 2; o.k = 0.22; o.d = 0.62;
      } else if (name === "wave") {
        o.x = A * vw;
        o.y = sea(o.x, t) + B * B * (h * 0.42);
        o.a = Math.atan2(sea(o.x + 8, t) - sea(o.x - 8, t), 16);
        o.s = 1.1 - B * 0.5; o.k = 0.14; o.d = 0.66;
      }
      return o;
    }
    function sea(px: number, t: number) {
      return box.top + box.height * 0.55 + Math.sin(px * 0.0075 + t * 1.5) * 46 + Math.sin(px * 0.016 - t * 1.1) * 15;
    }
    /** Where pink is supposed to be right now. */
    function pinkHome(now: number): Spot {
      return (gag && antic(now)) || spot(now);
    }
    function spot(now: number): Spot {
      const t = now / 1000;
      if (game) {
        const p = game.pink;
        return { x: box.left + (box.width - game.w) / 2 + p.x, y: box.top + (box.height - game.h) / 2 + p.y, s: p.s, a: p.a };
      }
      const name = spec?.kind === "act" ? spec.name : null;
      if (name === "wave") return { x: box.left + box.width * (0.5 + Math.sin(t * 0.5) * 0.36), y: sea(box.left + box.width * (0.5 + Math.sin(t * 0.5) * 0.36), t) - 13, s: 2.4, a: Math.cos(t * 0.5) > 0 ? -0.15 : Math.PI + 0.15 };
      if (name === "clock") {
        const q = (new Date().getSeconds() / 60) * TAU - Math.PI / 2, R = Math.min(box.width, box.height) * 0.47;
        return { x: box.left + box.width / 2 + Math.cos(q) * R * 0.86, y: box.top + box.height / 2 + Math.sin(q) * R * 0.86, s: 2.1, a: q };
      }
      if (name) return { x: m.x + 58, y: m.y + 46, s: 1.9, a: undefined };
      // off to touch the word
      if (!dab.done || now - dab.at < 420) return { x: dab.x, y: dab.y, s: now < dab.at ? 2.8 : 2.2, a: undefined };
      if (spec?.kind === "scene") return { x: box.left + box.width / 2 + Math.min(box.width, box.height * 1.67) * 0.46, y: box.top + box.height * 0.86, s: 1.75, a: undefined };
      const g = guide(now);
      if (g && g.bottom > 60 && g.top < vh && g.width) return { x: g.left - 20, y: g.top + g.height / 2, s: 1.75, a: 0 };
      if (stop) {
        return { x: box.left + stop.x * (box.width / (built.w || 1)), y: box.top + stop.y * (box.height / (built.h || 1)), s: 1.75, a: undefined };
      }
      return { x: box.left + box.width / 2, y: box.top + box.height / 2, s: 0, a: undefined };
    }
    /** The edges of whatever the flock is being. */
    function edges() {
      const fx = box.width / (built.w || 1), fy = box.height / (built.h || 1);
      if (spec?.kind !== "text" || !slots.length) return { l: box.left + box.width * 0.2, r: box.left + box.width * 0.8, t: box.top + box.height * 0.15, b: box.top + box.height * 0.85 };
      let l = 1e9, t = 1e9, rr = -1e9, b = -1e9;
      for (let i = 0; i < slots.length; i += 7) { const q = slots[i]; l = Math.min(l, q.x); rr = Math.max(rr, q.x); t = Math.min(t, q.y); b = Math.max(b, q.y); }
      return { l: box.left + l * fx, r: box.left + rr * fx, t: box.top + t * fy, b: box.top + b * fy };
    }
    /** A shove, right here. */
    function shove(px: number, py: number, R: number, ux: number, uy: number, out = 0) {
      for (let i = 1; i < n; i++) {
        const dx = x[i] - px, dy = y[i] - py, d = Math.hypot(dx, dy) || 1;
        if (d > R || stuck[i]) continue;
        const f = (1 - d / R) * (0.5 + hA[i]);
        vx[i] += (ux + (dx / d) * out) * f;
        vy[i] += (uy + (dy / d) * out) * f;
        loose[i] = Math.max(loose[i], Math.min(0.9, f));
      }
    }
    function endGag() {
      gag = null;
      gagAt = performance.now() + 9000 + Math.random() * 15000;
    }
    function startGag(now: number) {
      const word = spec?.kind === "text", loud = word && location.pathname === "/";
      // all of them, in some order, before any of them again
      const can = (q: GagName) => (loud || !GAGS[q].word) && (q !== "boop" || m.on);
      if (!gags.some(can)) gags = (Object.keys(GAGS) as GagName[]).filter((q) => q !== lastGag).sort(() => Math.random() - 0.5);
      const k = gags.findIndex(can);
      const name = gags.splice(Math.max(0, k), 1)[0];
      lastGag = name;
      if (name === "tour") {
        say("follow me");
        setMode("tour");
        return;
      }
      gag = { name, at: now, dur: GAGS[name].dur, d: Math.random() < 0.5 ? -1 : 1, done: 0 };
    }
    /** Where the gag has got to. */
    function antic(now: number): Spot | null {
      const q = gag!, u = (now - q.at) / q.dur, t = now - q.at;
      if (u >= 1) { endGag(); return null; }
      const e = edges(), w = e.r - e.l, h = e.b - e.t, rest = spot(now);
      const once = (k: number, f: () => void) => { if (q.done < k) { q.done = k; f(); } };
      if (q.name === "lap") {
        // a lap of honour
        const v = u * 2 * Math.PI * 2 + 0.4, hop = Math.abs(Math.sin(t * 0.016)) * 9;
        once(1, () => say("one lap"));
        if (u > 0.85) once(2, () => say("personal best"));
        return { x: (e.l + e.r) / 2 + Math.cos(v) * (w / 2 + 44), y: (e.t + e.b) / 2 + Math.sin(v) * (h / 2 + 46) - hop, s: 2, a: undefined };
      }
      if (q.name === "nap") {
        // curls up on top of a letter, and falls off
        const X = e.l + w * (q.d > 0 ? 0.28 : 0.72);
        if (u > 0.16) once(1, () => say("five minutes"));
        if (u > 0.42) once(2, () => say("zzz"));
        if (u > 0.6) once(3, () => say("zzzz"));
        if (u > 0.82) {
          once(4, () => say("awake, I'm awake"));
          const f = (u - 0.82) / 0.18;
          return { x: X + f * 60 * q.d, y: e.t - 12 + f * f * (h + 60), s: 1.9, a: f * 9 };
        }
        return { x: X, y: e.t - 10 + Math.sin(t * 0.002) * 2.5, s: 1.8 + Math.sin(t * 0.002) * 0.14, a: 0.12 };
      }
      if (q.name === "trampoline") {
        const hops = 7, k = u * hops, f = k % 1, i = Math.floor(k), X = e.l + w * (0.08 + (0.84 * (q.d > 0 ? k : hops - k)) / hops), up = Math.sin(f * Math.PI);
        if (i > q.done) { q.done = i; shove(X, e.t + 20, 95, 0, 13); if (i === 3) say("boing"); }
        return { x: X, y: e.t - 8 - up * Math.min(150, 40 + i * 24), s: 2.1, a: -Math.PI / 2 + (i > 2 ? f * TAU * q.d : 0) };
      }
      if (q.name === "peek") {
        // off the bottom, and up again somewhere else
        const k = Math.floor(u * 4), f = (u * 4) % 1, X = vw * [0.2, 0.7, 0.42, 0.85][(k + (q.d > 0 ? 0 : 2)) % 4];
        if (k === 3) once(1, () => say("boo"));
        if (k === 0 && f < 0.5) return { x: rest.x, y: rest.y + f * 2 * (vh - rest.y + 60), s: 1.9, a: Math.PI / 2 };
        return { x: X, y: vh + 40 - Math.sin(Math.max(0, (f - 0.15) / 0.85) * Math.PI) * 74, s: 2.6, a: -Math.PI / 2 };
      }
      if (q.name === "boop") {
        // creeps up on you
        const f = Math.min(1, u / 0.62), near2 = 70 * (1 - f) + 34, qx = m.x + (rest.x > m.x ? 1 : -1) * near2;
        if (u < 0.62) { const p = f < 1 ? Math.floor(f * 9) / 9 : 1; return { x: rest.x + (qx - rest.x) * p, y: rest.y + (m.y + 8 - rest.y) * p, s: 1.6, a: undefined }; }
        once(1, () => { say("boop"); window.dispatchEvent(new Event("ptr:boop")); });
        if (u < 0.72) return { x: m.x, y: m.y, s: 2.2, a: undefined };
        return { x: rest.x, y: rest.y, s: 1.8, a: undefined };
      }
      if (q.name === "moonwalk") {
        const step2 = Math.floor(u * 16) / 16 + Math.min(1, ((u * 16) % 1) * 1.6) / 16;
        if (u > 0.35) once(1, () => say("smooth"));
        return { x: e.r + 20 - (w + 40) * step2, y: e.t - 12 - Math.abs(Math.sin(u * 16 * Math.PI)) * 4, s: 2, a: u > 0.94 ? now * 0.03 : 0 };
      }
      if (q.name === "dive") {
        const X = (e.l + e.r) / 2 + q.d * w * 0.18;
        if (u < 0.55) { once(1, () => say("watch this")); return { x: X, y: Math.max(30, e.t - 190) + Math.sin(t * 0.02) * 5 * u, s: 2.2, a: Math.PI / 2 }; }
        if (u < 0.63) { const f = (u - 0.55) / 0.08; return { x: X, y: Math.max(30, e.t - 190) + (e.t + h * 0.55 - Math.max(30, e.t - 190)) * f * f, s: 2.2, a: Math.PI / 2 }; }
        once(2, () => { surf.poke(X, e.t + h / 2, 4, 900); shove(X, e.t + h * 0.6, 240, 0, -9, 13); });
        if (u > 0.8) once(3, () => say("stuck the landing"));
        return { x: X, y: e.t + h * 0.55, s: 2, a: u < 0.75 ? Math.PI / 2 : undefined };
      }
      if (q.name === "juggle") {
        const X = e.l + w * (q.d > 0 ? 0.3 : 0.68), k = Math.floor(u * 11);
        if (k > q.done && k > 1) { q.done = k; shove(X + (k % 2 ? 34 : -34), e.t + 24, 46, k % 2 ? -5 : 5, -25); if (k === 5) say("no hands"); if (k === 10) say("ta da"); }
        return { x: X + Math.sin(t * 0.009) * 30, y: e.t - 18 - Math.abs(Math.sin(t * 0.009)) * 14, s: 2.1, a: -Math.PI / 2 + Math.sin(t * 0.009) * 0.5 };
      }
      if (q.name === "wave") {
        // gets the whole row to do a wave
        const f = u < 0.5 ? u * 2 : 2 - u * 2, X = e.l - 30 + (w + 60) * f;
        once(1, () => say("everybody up"));
        shove(X, e.t + h * 0.4, Math.max(60, h * 0.5), 0, -2.6);
        return { x: X, y: e.t - 26, s: 2.1, a: u < 0.5 ? 0 : Math.PI };
      }
      if (q.name === "tornado") {
        const f = Math.sin(u * Math.PI), X = e.l + w * (0.15 + 0.7 * (q.d > 0 ? u : 1 - u)), Y = (e.t + e.b) / 2;
        once(1, () => say("wheee"));
        for (let i = 1; i < n; i++) {
          const dx = x[i] - X, dy = y[i] - Y, d = Math.hypot(dx, dy) || 1;
          if (d > 150) continue;
          const g2 = (1 - d / 150) * f;
          vx[i] += (-dy / d) * g2 * 3.2 - (dx / d) * g2 * 0.8; vy[i] += (dx / d) * g2 * 3.2 - (dy / d) * g2 * 0.8;
          loose[i] = Math.max(loose[i], g2 * 0.85);
        }
        return { x: X + Math.cos(t * 0.03) * 16, y: Y + Math.sin(t * 0.03) * 16, s: 2.3, a: t * 0.05 };
      }
      return null;
    }
    const near = () => m.on && Math.hypot(m.x - x[0], m.y - y[0]) < 60;
    function setMode(next: typeof mode) {
      mode = next;
      modeAt = performance.now();
      document.documentElement.dataset.pink = next;
      if (next !== "rest" && gag) endGag();
      if (next === "held" || next === "tour") for (let i = 0; i < TRAIL; i++) { tX[i] = x[0]; tY[i] = y[0]; }
    }
    const turnTo = (i: number, to: number, f: number) => {
      a[i] += Math.atan2(Math.sin(to - a[i]), Math.cos(to - a[i])) * f;
    };
    function pinkStep(now: number) {
      if (mode === "tour") {
        // everybody out: a lap of the window with the whole word behind
        const u = (now - modeAt) / 5200, v = u * TAU;
        vx[0] = (vx[0] + (vw / 2 + Math.sin(v) * vw * 0.4 - x[0]) * 0.03) * 0.8;
        vy[0] = (vy[0] + (vh * 0.48 + Math.sin(v * 2) * vh * 0.32 - y[0]) * 0.03) * 0.8;
        x[0] += vx[0];
        y[0] += vy[0];
        s[0] += (2.5 - s[0]) * 0.1;
        if (u > 1) { setMode("rest"); gagAt = now + 16000 + Math.random() * 12000; say("and we're back"); }
      } else if (mode === "held") {
        vx[0] = (hold.x - x[0]) * 0.45;
        vy[0] = (hold.y - y[0]) * 0.45;
        x[0] += vx[0];
        y[0] += vy[0];
        s[0] += (2.6 - s[0]) * 0.2;
      } else if (mode === "flung") {
        x[0] += vx[0];
        y[0] += vy[0];
        if (x[0] < 14 || x[0] > vw - 14) { vx[0] *= -0.86; x[0] = Math.max(14, Math.min(vw - 14, x[0])); }
        if (y[0] < 14 || y[0] > vh - 14) { vy[0] *= -0.86; y[0] = Math.max(14, Math.min(vh - 14, y[0])); }
        vx[0] *= 0.986;
        vy[0] *= 0.986;
        s[0] += (2.4 - s[0]) * 0.1;
        if (Math.hypot(vx[0], vy[0]) < 2.2 || now - modeAt > 4200) setMode("rest");
      } else {
        if (mode === "rest" && !gag && now > gagAt && s[0] > 0.5) {
          if (game || dye || !dab.done || spec?.kind === "act" || now < settle || document.querySelector("dialog[open]")) gagAt = now + 3000;
          else startGag(now);
          if (mode !== "rest") return;
        }
        const h = pinkHome(now);
        if (game) {
          const f = !game.over && overAt > 0 && now - overAt > 1150 ? 1 : 0.18;
          x[0] += (h.x - x[0]) * f;
          y[0] += (h.y - y[0]) * f;
          vx[0] = vy[0] = 0;
          a[0] = h.a ?? 0;
          s[0] += (h.s - s[0]) * 0.3;
          return;
        }
        const eager = gag ? 0.15 : dab.done ? 0.05 : 0.075, ease2 = gag ? 0.62 : 0.74;
        vx[0] = (vx[0] + (h.x - x[0]) * eager) * ease2;
        vy[0] = (vy[0] + (h.y - y[0]) * eager) * ease2;
        x[0] += vx[0];
        y[0] += vy[0];
        s[0] += (h.s * (near() ? 1.3 : 1) - s[0]) * 0.14;
        if (mode === "orbit" && now - modeAt > 1900) setMode("rest");
        const sp = Math.hypot(vx[0], vy[0]);
        turnTo(0, gag && h.a !== undefined ? h.a : sp > 2.5 ? Math.atan2(vy[0], vx[0]) : (h.a ?? Math.atan2(m.y - y[0], m.x - x[0])), 0.2);
        if (spin > 0.01) { a[0] += spin; spin *= 0.94; }
        return;
      }
      if (Math.hypot(vx[0], vy[0]) > 0.8) turnTo(0, Math.atan2(vy[0], vx[0]), 0.3);
    }

    /** Where a slot on the solid is, as you're holding it. */
    const H = { x: 0, y: 0, z: 0 };
    let cY = 1, sY = 0, cP = 1, sP = 0, midX = 0, midY = 0;
    function home(q: Slot, o2: ReturnType<typeof moved>, bu: number, fx: number) {
      const cs = Math.cos(o2.r) * o2.s, sn = Math.sin(o2.r) * o2.s, qx = q.x * o2.sx;
      const X = (o2.x - 50) * bu + (qx * cs - q.y * sn) * fx - cam.fx, Y = (o2.y - 30) * bu + (qx * sn + q.y * cs) * fx - cam.fy;
      const Z = ((q.z ?? 0) * o2.s + (q.p ?? 0) * 26) * fx;
      const X1 = X * cY + Z * sY, Z1 = Z * cY - X * sY;
      H.x = midX + X1 * cam.zoom;
      H.y = midY + (Y * cP - Z1 * sP) * cam.zoom;
      H.z = (Y * sP + Z1 * cP) * cam.zoom;
    }
    /**
     * On the way from where it was to H. Nobody goes straight: each swings out
     * round a couple of places of its own, darting and dawdling, and some loop.
     */
    function glideTo(i: number, now: number) {
      const u = goAt[i] ? (now - goAt[i]) / span[i] : 1;
      if (u >= 1) return;
      if (u <= 0) {
        // itching to go
        const w = Math.max(0, 1 - (goAt[i] - now) / 500) * 2.4;
        H.x = sx0[i] + Math.sin(now * 0.03 + ph[i]) * w;
        H.y = sy0[i] + Math.cos(now * 0.027 + ph[i] * 2) * w;
        H.z = sz0[i];
        return;
      }
      const A = hA[i], B = hB[i], C = hC[i], still2 = Math.sin(u * Math.PI);
      const dx = H.x - sx0[i], dy = H.y - sy0[i], d = Math.hypot(dx, dy);
      const v = Math.max(0, Math.min(1, u + Math.sin(u * TAU * (1 + ((A * 97) | 0) % 3) + ph[i]) * 0.07 * still2));
      const e = v * v * (3 - 2 * v), wild = wildness * Math.min(190, 50 + d * 0.34);
      const a1 = A * TAU * 3 + ph[i], a2 = B * TAU * 5 - ph[i], w1 = wild * (0.35 + C), w2 = wild * (0.3 + A);
      // a bezier round two places of its own
      const q = 1 - e, k0 = q * q * q, k1 = 3 * q * q * e, k2 = 3 * q * e * e, k3 = e * e * e;
      const p1x = sx0[i] + dx * 0.25 + Math.cos(a1) * w1, p1y = sy0[i] + dy * 0.25 + Math.sin(a1) * w1;
      const p2x = sx0[i] + dx * 0.75 + Math.cos(a2) * w2, p2y = sy0[i] + dy * 0.75 + Math.sin(a2) * w2;
      // and a nervous flutter on top; one in six turns a loop
      const loop = C > 0.84 ? Math.sin(u * Math.PI) * 26 * wildness : 0, lt = u * TAU * 1.5 + ph[i];
      const f = still2 * 9 * wildness;
      H.x = k0 * sx0[i] + k1 * p1x + k2 * p2x + k3 * H.x + Math.sin(now * 0.011 + ph[i] * 3) * f + Math.cos(lt) * loop;
      H.y = k0 * sy0[i] + k1 * p1y + k2 * p2y + k3 * H.y + Math.cos(now * 0.013 + ph[i] * 5) * f + Math.sin(lt) * loop;
      H.z = sz0[i] + (H.z - sz0[i]) * e + still2 * (40 + 130 * B) * wildness;
    }
    function handle(now: number) {
      const free = !cam.grab && now - cam.at > 4500;
      cam.idle += ((free && !reduce ? 1 : 0) - cam.idle) * 0.02;
      if (!cam.grab) {
        cam.yaw += cam.vy;
        cam.pitch += cam.vp;
        cam.vy *= 0.955;
        cam.vp *= 0.9;
        if (free) cam.yaw += (Math.round(cam.yaw / TAU) * TAU - cam.yaw) * 0.018;
        cam.pitch *= free ? 0.97 : 0.998;
      }
      cam.pitch = Math.max(-1.1, Math.min(1.1, cam.pitch));
      const t = now / 1000, over = m.on && cam.zoom < 1.3 ? cam.idle : 0;
      cam.y = cam.yaw + cam.idle * Math.sin(t * 0.6) * 0.3 + over * ((m.x - midX) / vw) * 0.3;
      cam.p = cam.pitch + cam.idle * Math.sin(t * 0.43) * 0.07 + over * ((midY - m.y) / vh) * 0.2;
      cam.zoom += (cam.want - cam.zoom) * 0.12;
      if (cam.want === 1) { cam.gx *= 0.9; cam.gy *= 0.9; }
      cam.fx += (cam.gx - cam.fx) * 0.12;
      cam.fy += (cam.gy - cam.fy) * 0.12;
      cY = Math.cos(cam.y); sY = Math.sin(cam.y); cP = Math.cos(cam.p); sP = Math.sin(cam.p);
    }

    function step(now: number, snap = false) {
      m.vx += (m.x - m.lx - m.vx) * 0.5;
      m.vy += (m.y - m.ly - m.vy) * 0.5;
      m.lx = m.x;
      m.ly = m.y;
      const brush = Math.min(40, Math.hypot(m.vx, m.vy));
      if (el?.isConnected) {
        const r = el.getBoundingClientRect();
        const sx = r.left - box.left, sy = r.top - box.top;
        // scrolling carries the flock; a new page does not
        if ((sx || sy) && Math.abs(sy) < 400 && Math.abs(sx) < 400 && box.width === r.width)
          for (let i = 0; i < n; i++) { x[i] += sx; y[i] += sy; hx[i] += sx; hy[i] += sy; sx0[i] += sx; sy0[i] += sy; }
        box = { left: r.left, top: r.top, width: r.width, height: r.height };
      }
      const len = slots.length;
      if (!len) return;
      const acting = spec?.kind === "act" ? spec.name : null;
      const em = spec?.kind === "emblem" ? EMBLEMS[spec.slug] : null;
      const eu = Math.min(box.width, box.height) / 108;
      const scene = spec?.kind === "scene" ? spec.scene : null;
      const bu = Math.min(box.width / 100, box.height / 60), bx = box.left + box.width / 2 - 50 * bu, by = box.top + box.height / 2 - 30 * bu;
      // it only starts to move once everyone is there
      const st = Math.max(0, now - Math.max(settle, awake + 900)) / 1000;
      if (!dab.done && now >= dab.at) {
        dab.done = true;
      }
      if (dye?.ring && !rung && now >= dye.ring.at) {
        rung = true;
        if (!snap && !reduce) surf.poke(dye.ring.x, dye.ring.y, dye.ring.a, dye.touch ? 620 : 900);
      }
      const dropping = now < dropEnd + 900;
      if (dropping) cam.at = now;
      const at = { x: (m.x - bx) / bu, y: (m.y - by) / bu };
      const ease = Math.min(1, st / 1.2);
      midX = box.left + box.width / 2;
      midY = box.top + box.height / 2;
      if (scene) handle(now);
      const near2 = !!scene && cam.zoom > 1.25;
      if (near2 !== closeUp) {
        closeUp = near2;
        document.documentElement.toggleAttribute("data-close", near2);
      }
      const poses = scene ? scene.parts.map((p, i) => moved(p, i, reduce ? 0 : st, at, ease)) : [];
      let gx = 0, gy = 0;
      const playing = !!game && !game.over && overAt > 0 && now - overAt > 1150;
      if (game) {
        gx = (box.width - game.w) / 2;
        gy = (box.height - game.h) / 2;
        input.x = m.x - box.left - gx;
        input.y = m.y - box.top - gy;
        const playing0 = !game.over && now - overAt > 1300;
        if (playing0 && !snap) game.step(input);
        input.tap = false;
        game.frame();
        if (game.over && overAt >= 0 && now - overAt > 600) {
          overAt = -now;
          onBurst();
        }
        const sig = game.over ? -2 : game.score;
        if (hudAt !== sig) {
          hudAt = sig;
          window.dispatchEvent(new CustomEvent("flock:game", { detail: { score: game.score, over: game.over, won: game.won } }));
        }
      }
      if (!snap && !reduce) pinkStep(now);
      else {
        const h = pinkHome(now);
        x[0] = h.x; y[0] = h.y; s[0] = h.s; a[0] = h.a ?? 0;
      }
      tHead = (tHead + 1) % TRAIL;
      tX[tHead] = x[0];
      tY[tHead] = y[0];
      const stream = mode === "held" || mode === "flung" || mode === "tour";
      const photo = spec?.kind === "photo";
      const R = photo ? Math.min(130, box.width * 0.28) : 64;
      const fx = box.width / (built.w || 1), fy = box.height / (built.h || 1);
      const slow = spec?.kind === "emblem" || spec?.kind === "logo";
      const reach = scene ? 78 : R;
      const soft = !acting && !game;
      const st0 = st === 0;
      const words = spec?.kind === "text";
      const since = now - awake;
      for (let i = 1; i < n; i++) {
        let tx: number, ty: number, ts: number, ta: number | undefined, dirX = 0, dirY = 0;
        let k1 = 0, d1 = 0;
        // standing on top of somebody, until needed
        if (i > lead && !stream && mode !== "orbit") {
          const l = 1 + ((i - 1) % lead);
          if (game && !stuck[i]) {
            // not needed on the board: out of the way
            s[i] *= 0.86; x[i] += vx[i] *= 0.9; y[i] += vy[i] *= 0.9;
            if (s[i] < 0.06) stuck[i] = 1;
            continue;
          }
          if (stuck[i] || snap) {
            x[i] = x[l]; y[i] = y[l]; z[i] = z[l]; s[i] = s[l]; a[i] = a[l]; vx[i] = vx[l]; vy[i] = vy[l]; wA[i] = wA[l];
            stuck[i] = 1;
            const j = i * 3, jl = l * 3;
            col[j] = col[jl]; col[j + 1] = col[jl + 1]; col[j + 2] = col[jl + 2];
            continue;
          }
        } else stuck[i] = 0;
        if (game) {
          tx = box.left + gx + game.x[i - 1]; ty = box.top + gy + game.y[i - 1]; ts = game.s[i - 1] ?? 0; ta = game.a[i - 1];
          if (ts) { const k3 = hex(INKS[game.ink[i - 1]]); want.set(k3, i * 3); }
          if (!ts) { tx = x[i]; ty = y[i]; }
          if (playing && i <= lead) {
            // exactly where the game says, so what you see is what you hit
            x[i] = tx; y[i] = ty; s[i] = ts; a[i] = ta; z[i] = vx[i] = vy[i] = vz[i] = loose[i] = 0;
            roll[i] = 1; wA[i] = 0;
            if (ts) { const j = i * 3; col[j] = want[j]; col[j + 1] = want[j + 1]; col[j + 2] = want[j + 2]; }
            continue;
          }
          k1 = game.over ? 0.06 : 0.16; d1 = game.over ? 0.84 : 0.62;
        } else if (stream && !reduce) {
          // a comet: each cursor rides where pink was a moment ago, in its own lane
          const back = (4 + hA[i] * (TRAIL - 14)) | 0;
          const j = (tHead - back + TRAIL) % TRAIL, j2 = (j - 4 + TRAIL) % TRAIL;
          const ex = tX[j2] - tX[j], ey = tY[j2] - tY[j], el2 = Math.hypot(ex, ey) || 1;
          const off = (hB[i] - 0.5) * (40 + hA[i] * 60);
          tx = tX[j] + (-ey / el2) * off;
          ty = tY[j] + (ex / el2) * off;
          ts = 0.95;
          ta = el2 > 1.5 ? Math.atan2(-ey, -ex) : undefined;
          k1 = 0.045 + k[i]; d1 = 0.76;
        } else if (mode === "orbit" && !reduce) {
          const q = hA[i] * TAU + (now - modeAt) * 0.004, r = 46 + hB[i] * 130;
          tx = x[0] + Math.cos(q) * r;
          ty = y[0] + Math.sin(q) * r;
          ts = 0.95; ta = q + Math.PI / 2; k1 = 0.07; d1 = 0.74;
        } else if (i > lead) {
          const l = 1 + ((i - 1) % lead), late = Math.min(1, since / 2600);
          tx = x[l]; ty = y[l]; ts = s[l]; ta = a[l];
          k1 = 0.02 + k[i] * 0.6 + late * late * 0.2; d1 = 0.8 - late * 0.16;
          const off = Math.abs(tx - x[i]) + Math.abs(ty - y[i]);
          if (off < 2.5 || (since > 2200 && off < 18) || since > 4200) stuck[i] = 1;
        } else if (acting === "fall") {
          const floor = Math.min(vh - 6, box.top + box.height) - (i % 16) * 5.2;
          const dx = x[i] - m.x, dy = y[i] - m.y, d = Math.hypot(dx, dy) || 1;
          if (m.on && d < 80) { vx[i] += (dx / d) * 2.4; vy[i] += (dy / d) * 3; }
          vy[i] += 0.42;
          if (reduce) { y[i] = floor; continue; }
          x[i] += vx[i];
          y[i] += vy[i];
          if (y[i] > floor) { y[i] = floor; vy[i] *= -0.36; vx[i] *= 0.7; }
          if (x[i] < 6 || x[i] > vw - 6) { vx[i] *= -0.6; x[i] = Math.max(6, Math.min(vw - 6, x[i])); }
          s[i] += (1 - s[i]) * 0.07;
          if (Math.abs(vy[i]) > 1.2) a[i] = Math.atan2(vy[i], vx[i]);
          continue;
        } else if (acting && acting !== "boom") {
          const q = act(acting, i, now);
          tx = q.x; ty = q.y; ts = q.s;
          ta = Number.isNaN(q.a) ? undefined : q.a;
          k1 = q.k; d1 = q.d;
        } else if (scene && i < len + 1) {
          const q = slots[i - 1], o2 = poses[q.p ?? 0];
          home(q, o2, bu, fx);
          tx = H.x; ty = H.y;
          // closer to, there's room to see them one by one
          ts = q.s * Math.min(1, o2.s + 0.1) * cam.zoom ** 0.74;
          ta = (o2.sx < 0 ? Math.PI - (q.a ?? -2.2) : (q.a ?? -2.2)) + o2.r;
          // the ones near your hand look up at it
          const lx = m.x - H.x, ly = m.y - H.y, ld = m.on && !cam.grab && !st0 ? Math.hypot(lx, ly) : 999;
          if (ld < 190) {
            const f = (1 - ld / 190) ** 1.4, to = Math.atan2(ly, lx);
            ta += Math.atan2(Math.sin(to - ta), Math.cos(to - ta)) * Math.min(1, f * 1.7);
            H.z += f * 22;
            ts *= 1 - f * 0.16;
          }
          glideTo(i, now);
          dirX = H.x - hx[i]; dirY = H.y - hy[i];
          // fixed to the solid: turning it takes them along, whatever else is going on
          if (att[i] && !dropping) { x[i] += H.x - hx[i]; y[i] += H.y - hy[i]; z[i] += H.z - hz[i]; }
          else att[i] = 1;
          hx[i] = H.x; hy[i] = H.y; hz[i] = H.z;
          tx = H.x; ty = H.y;
          k1 = 0.05 + k[i]; d1 = 0.78;
          const c2 = Math.cos(o2.r), s2 = Math.sin(o2.r), g1 = (q.gx ?? 0) * o2.sx, g2 = q.gy ?? 0;
          gxA[i] = g1 * c2 - g2 * s2; gyA[i] = g1 * s2 + g2 * c2;
          wA[i] += (now < goAt[i] + span[i] * 0.7 ? -wA[i] : (q.back ? -1 : 1) - wA[i]) * 0.1;
          s[i] += (ts - s[i]) * (st0 ? 0.04 : 0.2);
        } else if (em && i < len + 1) {
          const q = slots[i - 1];
          o.x = q.x; o.y = q.y; o.s = 1;
          if (!reduce && st > 0) {
            em.move?.(q.x, q.y, st, o);
            o.x = q.x + (o.x - q.x) * ease;
            o.y = q.y + (o.y - q.y) * ease;
            o.s = 1 + (o.s - 1) * ease;
          }
          tx = box.left + box.width / 2 + (o.x - 50) * eu;
          ty = box.top + box.height / 2 + (o.y - 50) * eu;
          ts = q.s * o.s;
          k1 = st > 0 ? 0.02 + ease * 0.05 : 0.007 + k[i] * 0.45; d1 = st > 0 ? 0.82 : 0.885;
        } else if (i < len + 1) {
          const q = slots[i - 1];
          ts = q.s;
          ta = q.a;
          tx = box.left + q.x * fx;
          ty = box.top + q.y * fy;
          if (words && goAt[i]) {
            H.x = tx; H.y = ty; H.z = 0;
            glideTo(i, now);
            dirX = H.x - hx[i]; dirY = H.y - hy[i];
            if (att[i]) { x[i] += H.x - hx[i]; y[i] += H.y - hy[i]; z[i] += H.z - hz[i]; }
            else att[i] = 1;
            tx = H.x; ty = H.y;
          }
          if (slow) { k1 = 0.008 + k[i] * 0.5; d1 = 0.88; }
        } else {
          // more cursors than slots: the spares double up and shrink away
          const q = slots[i % len];
          ts = 0;
          if (em || scene) {
            tx = box.left + box.width / 2 + (hA[i] - 0.5) * box.width * 0.3;
            ty = box.top + box.height / 2 + (hB[i] - 0.5) * box.height * 0.3;
          } else {
            tx = box.left + q.x * fx;
            ty = box.top + q.y * fy;
          }
        }

        const solid = scene && i < len + 1;
        if (!solid) { hx[i] = tx; hy[i] = ty; hz[i] = words && goAt[i] ? H.z : 0; wA[i] *= 0.9; }
        if (flipAt[i]) {
          // over it goes, and it's another colour underneath
          const u = (now - flipAt[i]) / 520, j = i * 3;
          if (u > 0) {
            if (!struck[i]) {
              struck[i] = 1;
              const h = dye?.hit?.(i);
              if (h) { vx[i] += h[0]; vy[i] += h[1]; vz[i] += h[2]; loose[i] = Math.max(loose[i], h[3]); }
            }
            if (u < 0.5) roll[i] = Math.cos(u * Math.PI);
            else {
              col[j] = want[j]; col[j + 1] = want[j + 1]; col[j + 2] = want[j + 2];
              roll[i] = Math.min(1, -Math.cos(u * Math.PI));
            }
            vz[i] += u < 0.4 ? 1.1 : 0;
            if (u >= 1) { roll[i] = 1; flipAt[i] = 0; turnAt[i] = 0; }
          }
        } else if (now > turnAt[i] || game) {
          const j = i * 3, f = game ? 0.3 : 0.06;
          col[j] += (want[j] - col[j]) * f;
          col[j + 1] += (want[j + 1] - col[j + 1]) * f;
          col[j + 2] += (want[j + 2] - col[j + 2]) * f;
        }
        if (snap || (reduce && !game)) {
          x[i] = tx; y[i] = ty; s[i] = ts; z[i] = hz[i];
          a[i] = ta ?? Math.atan2(m.y - ty, m.x - tx);
          continue;
        }
        if (solid && dropping && now < dropEnd + hB[i] * 800 && now > gone[i]) {
          // it was only ever stacked up: down it comes, all of it, and stays down a while
          if (now < goAt[i]) { vx[i] *= 0.9; vy[i] *= 0.9; x[i] += (Math.sin(now * 0.06 + ph[i])) * 0.5; continue; }
          vy[i] = Math.min(26, vy[i] + 0.72);
          vx[i] = (vx[i] + (sx0[i] - x[i]) * 0.012) * 0.93;
          x[i] += vx[i];
          y[i] += vy[i];
          if (y[i] >= sy0[i]) { y[i] = sy0[i]; vy[i] = vy[i] > 3 ? vy[i] * -0.3 : 0; vx[i] *= 0.7; a[i] += vx[i] * 0.02; }
          else a[i] += (hA[i] - 0.5) * 0.3;
          z[i] *= 0.92; vz[i] = 0; wA[i] *= 0.9; loose[i] = 0.93;
          continue;
        }
        // rubbing out goes right to left, behind pink; otherwise they peel off in order
        const late = game ? 0 : peel ? hB[i] * 900 : slow ? hB[i] * 700 : (i / n) * 260;
        const ready = game || (words && goAt[i]) || now - awake > late;
        // and they gather speed, rather than jump to it
        const going = game || solid || (words && goAt[i]) ? 1 : Math.min(1, Math.max(0, now - awake - late) / 700);
        if (bAt[i] && now >= bAt[i]) {
          // here it comes
          bAt[i] = 0;
          const v = Math.hypot(bx0[i], by0[i]);
          vx[i] += bx0[i]; vy[i] += by0[i]; vz[i] += bz0[i];
          loose[i] = Math.max(loose[i], Math.min(1, v / 7));
          gone[i] = now + Math.min(1, v / 14) * (420 + hB[i] * 1150);
        }
        const air = now < gone[i], free = loose[i];
        const pull = air ? 0 : (ready ? (k1 || k[i]) * (0.12 + 0.88 * going) : 0.0006) * (1 - free * 0.97);
        let drag = ready ? d1 || 0.86 : 0.8;
        drag += (0.955 - drag) * free;
        if (air) drag = 0.974;

        const dx = x[i] - m.x, dy = y[i] - m.y, d = Math.hypot(dx, dy) || 1;
        if (m.on && !stream && soft && d < reach && !cam.grab) {
          // a hand through them: they are dragged along, and take a while to come back
          const f = (1 - d / reach) ** (photo ? 1 : 2), push = photo ? 3.4 : scene ? 0.5 + Math.min(2.6, brush * 0.16) : 2.6;
          vx[i] += (dx / d) * f * push + m.vx * f * 0.16;
          vy[i] += (dy / d) * f * push + m.vy * f * 0.16;
          if (scene) vz[i] += f * brush * 0.3;
          loose[i] = Math.max(loose[i], Math.min(0.96, f * brush * 0.11));
        }
        // pink shoulders its way through, always
        if (!stream && !game && mode === "rest" && s[0] > 0.5) {
          const px = x[i] - x[0], py = y[i] - y[0], pd = Math.hypot(px, py) || 1;
          if (pd < 30) {
            vx[i] += (px / pd) * (1 - pd / 30) * 3.4;
            vy[i] += (py / pd) * (1 - pd / 30) * 3.4;
          }
        }
        if (solid && !st0) {
          if (well.on) {
            // round and round and in
            const wx = m.x - x[i], wy = m.y - y[i], wd = Math.hypot(wx, wy) || 1, pull2 = Math.min(1, (now - well.t) / 1400);
            const f = pull2 * Math.min(1.5, 260 / (wd + 60)), want2 = 18 + hA[i] * 46;
            if (hC[i] < pull2 * 1.1) {
              vx[i] += (wx / wd) * f * (wd > want2 ? 1.15 : -0.8) - (wy / wd) * f * 0.75;
              vy[i] += (wy / wd) * f * (wd > want2 ? 1.15 : -0.8) + (wx / wd) * f * 0.75;
              loose[i] = Math.max(loose[i], 0.97);
              if (wd < 150) { vx[i] *= 0.95; vy[i] *= 0.95; }
            }
          }
          if (Math.abs(cam.vy) > 0.085 && !cam.grab) {
            // spun too hard to hold on
            const ox = x[i] - midX, f = Math.min(1, (Math.abs(cam.vy) - 0.085) * 9) * Math.min(1, Math.abs(ox) / 160 + 0.15);
            if (hA[i] < f * 1.3) {
              vx[i] += Math.sign(ox) * f * (0.6 + hB[i] * 2); vy[i] += (hC[i] - 0.5) * f * 1.8; vz[i] += (hB[i] - 0.4) * f * 2;
              loose[i] = Math.max(loose[i], 0.9);
            }
          }
        }
        loose[i] *= air ? 1 : 0.985;
        // up in the air comes down again
        vz[i] = (vz[i] + (hz[i] - z[i]) * (free > 0.25 ? 0.004 : 0.06)) * (free > 0.25 ? 0.97 : 0.8);
        if (free > 0.25 && z[i] > hz[i]) vz[i] -= 0.45;
        z[i] += vz[i];
        if (free > 0.25 && z[i] < hz[i] && vz[i] < 0) { z[i] = hz[i]; vz[i] *= -0.25; }
        const wob = k1 ? 0 : 1.1;
        vx[i] = (vx[i] + (tx + Math.sin(now * 0.0013 + ph[i]) * wob - x[i]) * pull) * drag;
        vy[i] = (vy[i] + (ty + Math.cos(now * 0.0011 + ph[i]) * wob - y[i]) * pull) * drag;
        x[i] += vx[i];
        y[i] += vy[i];
        if (air) {
          // off the walls
          if (x[i] < 5 || x[i] > vw - 5) { vx[i] *= -0.66; x[i] = Math.max(5, Math.min(vw - 5, x[i])); }
          if (y[i] < 5 || y[i] > vh - 5) { vy[i] *= -0.66; y[i] = Math.max(5, Math.min(vh - 5, y[i])); }
        }
        if (dye?.tug && flipAt[i] && now < flipAt[i]) {
          const q = dye.tug(i, now);
          if (q) { vx[i] += q[0]; vy[i] += q[1]; }
        }
        if (!solid) s[i] += (ts - s[i]) * (game ? 0.3 : 0.07);

        // in flight they look where they're going; at rest, at you (or along the shape)
        const sp = Math.hypot(vx[i], vy[i]);
        const rest = ta ?? Math.atan2(m.y - y[i], m.x - x[i]);
        const ride = goAt[i] && now > goAt[i] && now < goAt[i] + span[i] * 0.8;
        turnTo(i, ride && dirX * dirX + dirY * dirY > 0.3 ? Math.atan2(dirY, dirX) : sp > 3.5 && !game && (!solid || free > 0.2) ? Math.atan2(vy[i], vx[i]) : rest, 0.2);
      }
    }

    function draw(now: number) {
      if (now < baseUntil || !baseUntil) {
        base = parse(getComputedStyle(document.documentElement).backgroundColor);
        baseUntil ||= 1;
      }
      let m2 = 0;
      const put = (i: number, r: number, g: number, b: number) => {
        const j = m2++ * STRIDE;
        data[j] = x[i]; data[j + 1] = y[i]; data[j + 2] = s[i]; data[j + 3] = a[i];
        data[j + 4] = r; data[j + 5] = g; data[j + 6] = b; data[j + 7] = z[i];
        data[j + 8] = gxA[i]; data[j + 9] = gyA[i]; data[j + 10] = wA[i]; data[j + 11] = roll[i];
      };
      for (let i = 1; i < n; i++) if (!stuck[i] && s[i] > 0.05 && x[i] > -20 && x[i] < vw + 20 && y[i] > -20 && y[i] < vh + 20) put(i, col[i * 3], col[i * 3 + 1], col[i * 3 + 2]);
      z[0] = 0;
      put(0, 0.847, 0.118, 0.357);
      const solid = spec?.kind === "scene";
      surf.draw(vw, vh, dpr, base, data, m2, now, { cx: solid ? midX : vw / 2, cy: solid ? midY : vh / 2, yaw: cam.y, pitch: cam.p });
      pink.x = x[0]; pink.y = y[0]; pink.on = s[0] > 0.6 && !game;
      if (dye?.draw && now < dye.until) {
        const g = sheet(stageRef.current!), goo = sheet(gooRef.current!, 1);
        g.clearRect(0, 0, vw, vh);
        goo.clearRect(0, 0, vw, vh);
        if (!staged) { staged = true; stageRef.current!.style.display = "block"; gooRef.current!.style.display = dye.goo ? "block" : "none"; }
        dye.draw(g, goo, now);
      } else if (staged) {
        staged = false;
        stageRef.current!.style.display = gooRef.current!.style.display = "none";
      }
      hit!.style.transform = `translate(${x[0] - 22}px, ${y[0] - 22}px)`;
      hit!.style.visibility = s[0] > 0.6 && !game ? "visible" : "hidden";
      if (strip) strip.drawImage(canvas!, 0, 0, vw * dpr, topRef.current!.height, 0, 0, vw * dpr, topRef.current!.height);
    }

    function tick(now: number) {
      if (reduce && !game) return;
      raf = requestAnimationFrame(tick);
      if (now - last < 12) return;
      // sixty steps a second, whatever the screen does
      const steps = Math.min(3, Math.max(1, Math.round((now - last) / 16.67)));
      last = Math.max(last + steps * 16.67, now - 34);
      for (let i = 0; i < steps; i++) step(now);
      draw(now);
    }
    function play() {
      cancelAnimationFrame(raf);
      if ((reduce && !game) || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
    function still() {
      if (!reduce) return;
      guideAt = -1e9;
      step(performance.now(), true);
      draw(performance.now());
    }

    // ── your hand ──────────────────────────────────────────────────────────
    /** Anything lying on the water bobs as the wave goes under it. */
    function bob(px: number, py: number) {
      document.querySelectorAll<HTMLElement>("main :is(h1, h2, h3, p, li, dt, dd, img, figcaption), .chrome li, .mark").forEach((q) => {
        if (q.querySelector("h1, h2, h3, p, li, dt, dd, img") || q.closest(".srOnly")) return;
        const r = q.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > vh) return;
        // nearest point, so a long line starts where the wave meets it
        const dx = Math.max(r.left, Math.min(px, r.right)) - px, dy = Math.max(r.top, Math.min(py, r.bottom)) - py, d = Math.hypot(dx, dy);
        if (q.hasAttribute("data-b")) return; // already in pieces
        const k = 64 / (1 + (d / 190) ** 1.5), cx = (r.left + r.right) / 2 - px, cy = (r.top + r.bottom) / 2 - py, c = Math.hypot(cx, cy) || 1;
        if (k < 0.8) return;
        const ux = (cx / c) * k, uy = (cy / c) * k, tip = (Math.random() - 0.5) * k * 0.5;
        const at = (f: number) => ({ translate: `${(ux * f).toFixed(1)}px ${(uy * f).toFixed(1)}px`, rotate: `${(tip * f).toFixed(1)}deg` });
        // knocked, held there a moment, and it swings home
        q.animate([{ ...at(0), easing: "cubic-bezier(0.1, 0.9, 0.3, 1)" }, { ...at(1), offset: 0.14, easing: "ease-in-out" }, { ...at(0.82), offset: 0.32, easing: "ease-in-out" }, { ...at(-0.16), offset: 0.62, easing: "ease-in-out" }, { ...at(0.06), offset: 0.8, easing: "ease-in-out" }, at(0)], { duration: 1500, delay: (d / 1500) * 1000 });
      });
    }
    const ours = (t: EventTarget | null) => spec?.kind === "scene" && t instanceof Element && !t.closest("a, button, input, textarea, dialog, label, [role=spinbutton]");
    const closer = (f: number, px: number, py: number) => {
      const next = Math.max(1, Math.min(3.6, cam.want * f));
      // whatever is under your finger stays there
      cam.gx += (px - midX) * (1 / cam.want - 1 / next);
      cam.gy += (py - midY) * (1 / cam.want - 1 / next);
      cam.want = next;
      cam.at = performance.now();
    };
    const onWheel = (e: WheelEvent) => {
      if (!ours(e.target) || reduce) return;
      e.preventDefault();
      closer(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      if (!m.on) { m.lx = e.clientX; m.ly = e.clientY; }
      const dx = e.clientX - m.x, dy = e.clientY - m.y;
      m.x = e.clientX;
      m.y = e.clientY;
      m.on = true;
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) {
        const [p, q] = [...fingers.values()], gap = Math.hypot(p.x - q.x, p.y - q.y);
        if (pinch) closer(gap / pinch, (p.x + q.x) / 2, (p.y + q.y) / 2);
        pinch = gap;
      } else if (cam.grab) {
        cam.far += Math.hypot(dx, dy);
        const k3 = 0.0075 / Math.sqrt(cam.zoom);
        cam.yaw += dx * k3;
        cam.pitch -= dy * k3;
        cam.vy = Math.max(-0.4, Math.min(0.4, cam.vy * 0.5 + dx * k3 * 0.5));
        cam.vp = cam.vp * 0.5 - dy * k3 * 0.5;
        cam.at = performance.now();
      }
      input.moved = true;
      if (game && swipe) {
        const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
        if (Math.hypot(dx, dy) > 24) {
          input.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
          swipe = { x: e.clientX, y: e.clientY };
        }
      }
    };
    const again = () => {
      if (!game?.over || overAt > 0 || performance.now() + overAt < 700) return false;
      form(true);
      return true;
    };
    const ARROWS: Record<string, string> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
    const onKey = (e: KeyboardEvent) => {
      if (spec?.kind === "scene" && e.type === "keydown" && e.key.startsWith("Arrow") && !(e.metaKey || e.ctrlKey || e.altKey)) {
        e.preventDefault();
        cam.vy += e.key === "ArrowLeft" ? -0.05 : e.key === "ArrowRight" ? 0.05 : 0;
        cam.vp += e.key === "ArrowUp" ? 0.04 : e.key === "ArrowDown" ? -0.04 : 0;
        cam.at = performance.now();
        return;
      }
      if (!game || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = { a: "ArrowLeft", d: "ArrowRight", w: "ArrowUp", s: "ArrowDown" }[e.key.toLowerCase()] ?? e.key;
      if (e.type === "keyup") {
        input.keys.delete(key);
        return;
      }
      if (game.over && !e.repeat && !/^(Escape|Backspace|Tab|Shift|CapsLock)$/.test(key) && again()) {
        e.preventDefault();
        return;
      }
      if (!key.startsWith("Arrow") && key !== " " && key !== "Enter") return;
      e.preventDefault();
      input.keys.add(key);
      if (key.startsWith("Arrow")) input.moved = false;
      if (key === " " && !e.repeat) input.tap = true;
      if (ARROWS[key]) input.dir = ARROWS[key];
    };
    const onDown = (e: PointerEvent) => {
      onMove(e);
      if (e.target instanceof Element && e.target.closest("a, button, input, textarea, dialog, label, [role=spinbutton]")) return;
      if (game) {
        if (again()) return;
        input.down = input.tap = true;
        swipe = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button) return;
      if (ours(e.target)) {
        // picking the solid up; if it turns out to be a tap, it's a splash
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        pinch = 0;
        cam.grab = true;
        clearTimeout(well.timer);
        well.timer = window.setTimeout(() => {
          // held still: everyone comes to your finger
          if (!cam.grab || cam.far > 8 || fingers.size > 1 || reduce) return;
          cam.grab = false;
          well.on = true;
          well.t = performance.now();
        }, 380);
        cam.far = cam.vy = cam.vp = 0;
        // carry on from how it looks now
        cam.yaw = cam.y;
        cam.pitch = cam.p;
        cam.idle = 0;
        cam.at = performance.now();
        return;
      }
      plunge(e.clientX, e.clientY);
    };
    /** A blast: everyone is blown away from it, off the walls, and finds their own way back. */
    function plunge(px: number, py: number, force = 1) {
      if (reduce) return;
      if (gag) endGag();
      surf.poke(px, py, 4.5, 1500);
      const now = performance.now();
      for (let i = 1; i < n; i++) {
        if (stuck[i]) continue;
        const dx = x[i] - px, dy = y[i] - py, d = Math.hypot(dx, dy) || 1;
        const f = force / (1 + (d / 250) ** 1.7), q = Math.atan2(dy, dx) + (hC[i] - 0.5) * 1.3, v = f * (7 + hA[i] * 40);
        bAt[i] = now + (d / 1500) * 1000;
        bx0[i] = Math.cos(q) * v; by0[i] = Math.sin(q) * v;
        bz0[i] = f * hB[i] * 14;
      }
      window.dispatchEvent(new CustomEvent("flock:blast", { detail: { x: px, y: py } }));
      bob(px, py);
    }
    /** Let go of the whole thing: it comes down from the bottom up, and heaps. */
    function letFall(now: number) {
      const floor = box.top + box.height - 4, bin = 9, tall = new Float32Array(Math.ceil(vw / bin) + 2);
      const order = Array.from({ length: n - 1 }, (_, i) => i + 1).sort((p, q) => y[q] - y[p]);
      let end = now;
      for (const i of order) {
        bAt[i] = gone[i] = 0;
        const X = Math.max(20, Math.min(vw - 20, x[i] + (hA[i] + hB[i] + hC[i] - 1.5) * 90));
        // it rolls down to wherever is lowest nearby
        let b = Math.round(X / bin);
        for (let k = 0; k < 14; k++) {
          const L = b > 1 ? tall[b - 1] : 1e9, R = b < tall.length - 2 ? tall[b + 1] : 1e9;
          if (L < tall[b] - 2 && L <= R) b--;
          else if (R < tall[b] - 2) b++;
          else break;
        }
        sx0[i] = b * bin + (hC[i] - 0.5) * bin;
        sy0[i] = floor - tall[b];
        tall[b] += 1.5 + hA[i] * 0.9;
        goAt[i] = now + Math.max(0, floor - y[i]) * 1.15 + hB[i] * 190;
        span[i] = 1;
        end = Math.max(end, goAt[i] + Math.sqrt((2 * Math.max(1, sy0[i] - y[i])) / 0.72) * 16.7 + 420);
        vx[i] *= 0.2; vy[i] *= 0.2;
      }
      // everyone is down; then a good long look at the heap
      dropEnd = end + 1700;
      say("timber");
    }
    const onUp = (e: PointerEvent) => {
      input.down = false;
      swipe = null;
      fingers.delete(e.pointerId);
      clearTimeout(well.timer);
      if (well.on) {
        well.on = false;
        cam.at = performance.now();
        // and let go
        surf.poke(m.x, m.y, 4.5, 1200);
        for (let i = 1; i < n; i++) {
          const dx = x[i] - m.x, dy = y[i] - m.y, d = Math.hypot(dx, dy) || 1;
          if (d > 260) continue;
          const f = 1 - d / 300, q = Math.atan2(dy, dx) + (hB[i] - 0.5) * 0.9, v = f * (9 + hA[i] * 22);
          vx[i] += Math.cos(q) * v; vy[i] += Math.sin(q) * v; vz[i] += f * hC[i] * 16;
          loose[i] = 0.95;
        }
      }
      if (cam.grab && !fingers.size) {
        cam.grab = false;
        if (cam.far < 7 && e.type === "pointerup") {
          cam.idle = 0;
          const t2 = performance.now();
          if (t2 - tapAt < 340 && !reduce && t2 > settle) letFall(t2);
          else plunge(e.clientX, e.clientY);
          tapAt = t2;
        }
      }
      if (e.pointerType !== "mouse") m.on = false;
    };
    function onBurst() {
      if (reduce) return;
      for (let i = 1; i < n; i++) {
        const t = Math.random() * TAU, p = 6 + Math.random() * 14;
        vx[i] += Math.cos(t) * p;
        vy[i] += Math.sin(t) * p;
      }
    }
    const onBlurWin = () => {
      well.on = false;
      input.keys.clear();
      input.down = false;
    };
    const onHue = (e: Event) => accent((e as CustomEvent<string>).detail);
    const onMq = () => {
      reduce = mq.matches;
      still();
      play();
    };

    // ── picking pink up ────────────────────────────────────────────────────
    const setDrop = (next: HTMLAnchorElement | null) => {
      if (next === drop) return;
      drop?.removeAttribute("data-drop");
      drop = next;
      drop?.setAttribute("data-drop", "");
    };
    const grab = (e: PointerEvent) => {
      e.preventDefault();
      hit.setPointerCapture(e.pointerId);
      hold.x = e.clientX;
      hold.y = e.clientY;
      hold.vx = hold.vy = hold.moved = 0;
      hold.t = e.timeStamp;
      if (!reduce) setMode("held");
    };
    const drag = (e: PointerEvent) => {
      if (mode !== "held") return;
      const dt = Math.max(1, e.timeStamp - hold.t), dx = e.clientX - hold.x, dy = e.clientY - hold.y;
      hold.vx = hold.vx * 0.6 + (dx / dt) * 16 * 0.4;
      hold.vy = hold.vy * 0.6 + (dy / dt) * 16 * 0.4;
      hold.x = e.clientX;
      hold.y = e.clientY;
      hold.t = e.timeStamp;
      hold.moved += Math.hypot(dx, dy);
      const over = document.elementsFromPoint(e.clientX, e.clientY).map((q) => q.closest<HTMLAnchorElement>("a[href]")).find(Boolean);
      setDrop(hold.moved > 12 && over && !over.classList.contains("skip") ? over : null);
    };
    const letGo = (e: PointerEvent) => {
      if (mode !== "held") return;
      const go = drop;
      setDrop(null);
      if (hold.moved < 8) return trick();
      if (go && e.type === "pointerup") {
        setMode("rest");
        go.click();
        return;
      }
      const v = e.timeStamp - hold.t > 90 ? 0 : Math.hypot(hold.vx, hold.vy), cap = v ? Math.min(1, 46 / v) : 0;
      vx[0] = hold.vx * cap;
      vy[0] = hold.vy * cap;
      setMode(v > 5 ? "flung" : "rest");
      if (v > 30) say("wheeee");
    };
    /** Just a click: it spins, and everyone comes round. */
    function trick() {
      if (reduce) return;
      spin = 0.9;
      say(["hi", "hi again", "you again", "that tickles", "okay", "stop it", "I'm telling", "fine, spin"][poked++ % 8]);
      setMode("orbit");
    }
    const onHitKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      trick();
    };

    let rt = 0;
    const onResize = () => {
      clearTimeout(rt);
      rt = window.setTimeout(() => {
        seed();
        form(false);
      }, 140);
    };
    // with motion off there is no loop, so follow the pink cursor's target by hand
    const mo = new MutationObserver(() => {
      guideAt = -1e9;
      still();
    });
    mo.observe(document.body, { subtree: true, childList: true, attributeFilter: ["data-guide"] });

    seed();
    const ro = new ResizeObserver(() => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (Math.abs(r.width - built.w) > 2 || Math.abs(r.height - built.h) > 2) form(false);
    });
    const off = onFlock((t) => {
      ro.disconnect();
      // in the same place, it stays what it is until the next thing is ready to be
      const stay = !!t && el === t.el && !!spec;
      el = t?.el ?? null;
      goal = t?.spec ?? null;
      if (!stay) spec = goal;
      if (el) {
        ro.observe(el);
        const r = el.getBoundingClientRect();
        box = { left: r.left, top: r.top, width: r.width, height: r.height };
        built = { w: r.width, h: r.height }; // or the observer re-forms it and cancels this one
      }
      if (goal) accent(goal.kind === "emblem" ? (EMBLEMS[goal.slug]?.color ?? BLUE) : (goal.hue ?? hueFor(location.pathname)));
      form(true);
    });
    play();
    pool.slope = (px, py, o2) => surf.waves.length > 0 && (surf.slope(px, py, performance.now(), o2), true);
    pool.poke = (px, py, a2) => !reduce && surf.poke(px, py, a2);
    loadPail();
    const on = <T extends EventTarget>(t: T, name: string, f: unknown, o?: AddEventListenerOptions) => {
      t.addEventListener(name, f as EventListener, o);
      offs.push(() => t.removeEventListener(name, f as EventListener, o));
    };
    const offs: (() => void)[] = [];
    on(hit, "pointerdown", grab);
    on(hit, "pointermove", drag);
    on(hit, "pointerup", letGo);
    on(hit, "pointercancel", letGo);
    on(hit, "keydown", onHitKey);
    on(window, "pointermove", onMove, { passive: true });
    on(window, "pointerdown", onDown, { passive: true });
    on(window, "wheel", onWheel, { passive: false });
    on(window, "pointerup", onUp);
    on(window, "pointercancel", onUp);
    on(window, "resize", onResize);
    on(window, "scroll", still, { passive: true });
    on(window, "kinetic:burst", onBurst);
    on(window, "flock:bang", (e: CustomEvent<{ x: number; y: number }>) => plunge(e.detail.x, e.detail.y, 1.4));
    on(window, "flock:hue", onHue);
    on(window, "blur", onBlurWin);
    on(window, "keydown", onKey);
    on(window, "keyup", onKey);
    on(document, "visibilitychange", play);
    on(mq, "change", onMq);
    return () => {
      dead = true;
      pool.slope = pool.poke = null;
      off();
      offs.forEach((f) => f());
      mo.disconnect();
      ro.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(rt);
      surf.free();
    };
  }, []);

  return (
    <>
      <canvas ref={ref} className="flock" aria-hidden />
      <div className="barBg" aria-hidden />
      <canvas ref={topRef} className="flockTop" aria-hidden />
      <svg width="0" height="0" aria-hidden style={{ position: "absolute" }}>
        {/* runs drops together, the way wet paint does */}
        <filter id="goo" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="5" />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
        </filter>
      </svg>
      <canvas ref={gooRef} className="stage goo" aria-hidden />
      <canvas ref={stageRef} className="stage" aria-hidden />
      <button ref={hitRef} type="button" className="pinkHit" aria-label="The pink cursor. Press it, drag it, throw it, or drop it on a link." />
    </>
  );
}
