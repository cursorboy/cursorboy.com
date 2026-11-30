import { actor, along } from "@/lib/stage";

/**
 * How a word gets its colours. Never the same way twice in a row. Each one says
 * when every cursor rolls over, what it feels like when it does, and draws
 * whoever is responsible.
 */
export type Crowd = {
  n: number;
  x: Float32Array; y: Float32Array;
  want: Float32Array; // rgb, 0 to 1
  A: Float32Array; B: Float32Array; C: Float32Array; // three dice each
  l: number; t: number; r: number; b: number; cx: number; cy: number;
  vw: number; vh: number;
};
export type Dye = {
  name: string;
  /** when cursor i turns over */
  at: (i: number) => number;
  /** shoved, as it does: [vx, vy, up off the page, how loose] */
  hit?: (i: number) => [number, number, number, number];
  /** shoved all the time until it does */
  tug?: (i: number, now: number) => [number, number] | null;
  draw?: (g: CanvasRenderingContext2D, goo: CanvasRenderingContext2D, now: number) => void;
  goo?: boolean;
  /** pink goes and touches this spot */
  touch?: { x: number; y: number; at: number };
  ring?: { x: number; y: number; at: number; a: number };
  until: number;
};
export const DYES = ["tap", "bucket", "marquee", "scribble", "dominoes", "cannonball", "tag", "sneeze"] as const;
export type DyeName = (typeof DYES)[number];

let bag: DyeName[] = [], last: DyeName | "" = "";
export function nextDye(): DyeName {
  if (!bag.length) {
    bag = [...DYES].sort(() => Math.random() - 0.5);
    if (bag[0] === last) bag.push(bag.shift()!);
  }
  return (last = bag.shift()!);
}

const PURPLE = "#6a3fb0", TEAL = "#0b6b7d", GREEN = "#0a7a4b", RED = "#b01e2e", NAVY = "#1f2f6b", MAGENTA = "#a0148f";
let pail: HTMLImageElement | null = null;
export function loadPail() {
  if (pail) return;
  pail = new Image();
  pail.src = "/stage/pail.webp";
}
const rgb = (r: number, g: number, b: number) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;

export function makeDye(name: DyeName, c: Crowd, now: number): Dye {
  const { x, y, A, B, C } = c, w = Math.max(60, c.r - c.l), h = Math.max(40, c.b - c.t);

  if (name === "bucket") {
    // purple hauls in a bucket and lets the word have it
    const big = Math.max(120, Math.min(240, w * 0.34)), side = Math.random() < 0.5 ? -1 : 1;
    const px = side < 0 ? Math.max(big * 0.5 + 6, c.l - big * 0.25) : Math.min(c.vw - big * 0.5 - 6, c.r + big * 0.25);
    const py = Math.max(big * 0.5 + 70, c.t - big * 0.2);
    const off = side < 0 ? -big : c.vw + big;
    const arrive = now + 950, wind = arrive + 520, fling = wind + 210;
    const keys = [[now, off, py + 90], [arrive, px, py], [wind, px + side * big * 0.24, py + 16], [fling, px - side * big * 0.3, py - 22]];
    const tilt = (t: number) => {
      if (t < arrive) return Math.sin((t - now) * 0.011) * 0.13;
      if (t < wind) return side * 0.62 * ((t - arrive) / (wind - arrive)) ** 2;
      const u = Math.min(1, (t - wind) / (fling - wind));
      return side * 0.62 - side * 2.5 * u * u * (3 - 2 * u);
    };
    const mouthX = px - side * big * 0.55, mouthY = py - big * 0.2;
    // where each gob lands, and whose job it is to colour whom
    const M = Math.round(Math.max(40, Math.min(84, w / 11)));
    const gobs = Array.from({ length: M }, () => {
      const i = 1 + ((Math.random() * (c.n - 1)) | 0), d = Math.abs(x[i] - mouthX);
      return { x: x[i], y: y[i], d, r: 11 + Math.random() * 17, go: 0, fly: 0, arc: 60 + Math.random() * 130, sum: [0, 0, 0, 0], ink: "", drip: Math.random() < 0.3 ? 30 + Math.random() * 90 : 0, dice: Math.random() * 6.28 };
    });
    gobs.forEach((q) => {
      q.go = fling - 130 + Math.random() * 170 + q.d * 0.05;
      q.fly = 360 + q.d * 0.4 + Math.random() * 120;
    });
    const when = new Float32Array(c.n);
    for (let i = 1; i < c.n; i++) {
      let k = 0, best = 1e9;
      for (let j = 0; j < M; j++) {
        const d = (gobs[j].x - x[i]) ** 2 + (gobs[j].y - y[i]) ** 2;
        if (d < best) { best = d; k = j; }
      }
      const q = gobs[k];
      when[i] = q.go + q.fly + Math.sqrt(best) * 2.6 + A[i] * 40;
      q.sum[0] += c.want[i * 3]; q.sum[1] += c.want[i * 3 + 1]; q.sum[2] += c.want[i * 3 + 2]; q.sum[3]++;
    }
    gobs.forEach((q) => (q.ink = q.sum[3] ? rgb(q.sum[0] / q.sum[3], q.sum[1] / q.sum[3], q.sum[2] / q.sum[3]) : PURPLE));
    const end = Math.max(...gobs.map((q) => q.go + q.fly));
    return {
      name, goo: true, until: end + 2600,
      at: (i) => when[i],
      hit: (i) => [-side * (1 + B[i] * 5), 0.5 + C[i] * 3.5, 2, 0.5],
      draw: (g, goo, t) => {
        const ball = (X: number, Y: number, r: number) => {
          goo.beginPath();
          goo.arc(X, Y, Math.max(0, r), 0, 6.283);
          goo.fill();
        };
        for (const q of gobs) {
          if (!q.sum[3]) continue;
          goo.fillStyle = q.ink;
          const u = (t - q.go) / q.fly;
          if (u > 0 && u < 1)
            for (let k = 0; k < 7; k++) {
              const v = u - k * 0.032;
              if (v < 0) break;
              ball(mouthX + (q.x - mouthX) * v + Math.sin(v * 9 + q.dice) * 4, mouthY + (q.y - mouthY) * v - q.arc * 4 * v * (1 - v), q.r * (0.55 + 0.45 * v) * (1 - k * 0.12));
            }
          else if (u >= 1) {
            // smack, then it soaks in
            const s = t - q.go - q.fly, grow = Math.min(1, s / 90), dry = Math.max(0, 1 - Math.max(0, s - 120) / 520);
            if (dry > 0) {
              ball(q.x, q.y, q.r * (0.7 + grow * 0.45) * dry);
              // legs and spatter, all lengths
              for (let k = 0; k < 11; k++) {
                const a = q.dice + k * 0.571 + Math.sin(k * 7.3 + q.dice) * 0.3, far = 0.8 + ((k * 0.618 + q.dice) % 1) * 1.5, d = q.r * far * grow;
                ball(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d * 0.9, q.r * Math.max(0.14, 0.52 - far * 0.17) * dry);
                if (far > 1.5) ball(q.x + Math.cos(a) * d * 0.62, q.y + Math.sin(a) * d * 0.56, q.r * 0.2 * dry);
              }
            }
            if (q.drip) {
              const run = Math.min(1, s / 1300), len = q.drip * (1 - (1 - run) ** 2), thin = Math.max(0, 1 - Math.max(0, s - 1300) / 700);
              for (let k = 0; k <= 12; k++) ball(q.x, q.y + (len * k) / 12, (k === 12 ? 6.4 : 3.6 + (1 - k / 12) * 2) * thin);
            }
          }
        }
        // wet paint shines
        g.fillStyle = "rgb(255 255 255 / 0.55)";
        for (const q of gobs) {
          const u = (t - q.go) / q.fly;
          if (u <= 0.1 || u >= 1 || q.r < 23) continue;
          g.beginPath();
          g.ellipse(mouthX + (q.x - mouthX) * u - q.r * 0.3, mouthY + (q.y - mouthY) * u - q.arc * 4 * u * (1 - u) - q.r * 0.35, q.r * 0.2, q.r * 0.1, -0.6, 0, 6.283);
          g.fill();
        }
        // the bucket, then it's tossed
        const gone = Math.max(0, t - fling - 160) / 16.67;
        const p = along(keys, t), bx2 = p.x - side * gone * 2.2, by2 = p.y - gone * 5 + gone * gone * 0.32;
        if (pail?.complete && pail.naturalWidth && by2 < c.vh + big * 2) {
          const ph = (big * pail.naturalHeight) / pail.naturalWidth;
          g.save();
          g.translate(bx2, by2);
          g.rotate(tilt(t) - side * gone * 0.05);
          g.drawImage(pail, -big / 2, -ph / 2, big, ph);
          g.restore();
        }
        const wave = t > fling ? Math.min(1, (t - fling) / 700) : 0;
        const hx = p.x - side * big * 0.04 + side * wave * 40, hy = p.y - big * 0.42 - wave * 30;
        const leave = Math.max(0, t - fling - 1100);
        actor(g, hx + side * leave * leave * 0.0011, hy - leave * 0.1, PURPLE, 2.1, Math.sin(t * 0.012) * 0.12);
      },
    };
  }

  if (name === "marquee") {
    // teal selects everyone, the way you'd select icons, and fills them
    const x0 = c.l - 24, y0 = c.t - 18, x1 = c.r + 20, y1 = c.b + 18;
    const a0 = now + 520, a1 = a0 + 950, press = a1 + 260;
    const keys = [[now, c.vw + 60, y0 - 60], [a0, x0, y0], [a0 + 60, x0, y0], [a1, x1, y1], [press + 320, x1 + 4, y1 + 4], [press + 1500, c.vw + 90, y1 + 160]];
    return {
      name, until: press + 1900,
      at: (i) => press + ((c.b - y[i]) / h) * 260 + A[i] * 70,
      hit: (i) => [0, -5 - B[i] * 5, 4, 0.45],
      // those in the box stand to attention
      tug: (i, t) => {
        const p = along(keys, t);
        return t > a0 && x[i] < p.x && y[i] < p.y ? [Math.sin(t * 0.05 + i) * 0.22, Math.cos(t * 0.045 + i * 2) * 0.22] : null;
      },
      draw: (g, _goo, t) => {
        const p = along(keys, t);
        if (t > a0 && t < press + 140) {
          const X = Math.min(p.x, x1), Y = Math.min(p.y, y1);
          g.fillStyle = "rgb(11 107 125 / 0.12)";
          g.strokeStyle = TEAL;
          g.lineWidth = 1.5;
          g.setLineDash([6, 4]);
          g.lineDashOffset = -t * 0.03;
          g.fillRect(x0, y0, X - x0, Y - y0);
          g.strokeRect(x0, y0, X - x0, Y - y0);
          g.setLineDash([]);
          g.fillStyle = "#fff";
          for (const [u, v] of [[x0, y0], [X, y0], [x0, Y], [X, Y]]) {
            g.fillRect(u - 4, v - 4, 8, 8);
            g.strokeRect(u - 4, v - 4, 8, 8);
          }
        }
        const dip = t > press - 90 && t < press + 90 ? 0.82 : 1;
        actor(g, p.x, p.y, TEAL, 1.7 * dip, 0, t > a1 && t < press + 700 ? `${(c.n - 1).toLocaleString("en-US")} selected` : "");
      },
    };
  }

  if (name === "scribble") {
    // green colours them in, badly, going over the lines
    const go = now + 480, dur = 2100, turns = Math.max(9, Math.round(w / 62));
    const path = (u: number) => {
      const k = u * turns, f = k % 1, up = Math.floor(k) % 2 ? 1 - f : f;
      return { x: c.l - 16 + u * (w + 32) + Math.sin(k * 5) * 6, y: c.t - 22 + up * (h + 44) };
    };
    return {
      name, until: go + dur + 1400,
      at: (i) => {
        const u = (x[i] - c.l + 16) / (w + 32), k = Math.floor(u * turns), v = (y[i] - c.t + 22) / (h + 44);
        return go + ((k + (k % 2 ? 1 - v : v)) / turns) * dur + A[i] * 50;
      },
      hit: (i) => [(B[i] - 0.5) * 3, (Math.floor(((x[i] - c.l + 16) / (w + 32)) * turns) % 2 ? -1 : 1) * (4 + C[i] * 5), 2, 0.5],
      draw: (g, _goo, t) => {
        const u = Math.max(0, Math.min(1, (t - go) / dur));
        const p = t < go ? along([[now, -60, c.b + 120], [go, path(0).x, path(0).y]], t) : t < go + dur ? path(u) : along([[go + dur, path(1).x, path(1).y], [go + dur + 1100, c.vw + 80, c.t - 80]], t);
        actor(g, p.x, p.y, GREEN, 1.9, t > go && u < 1 ? Math.sin(t * 0.03) * 0.5 : 0, t > go + dur + 80 && t < go + dur + 800 ? "nailed it" : "");
      },
    };
  }

  if (name === "dominoes") {
    // one good shove
    const side = Math.random() < 0.5 ? 1 : -1, x0 = side > 0 ? c.l : c.r, run = now + 620, hitAt = run + 160;
    return {
      name, until: hitAt + w / 0.8 + 900,
      at: (i) => hitAt + Math.abs(x[i] - x0) / 0.78 + ((c.b - y[i]) / h) * 120,
      hit: (i) => [side * (5 + ((c.b - y[i]) / h) * 12), 2 + A[i] * 3, 2 + B[i] * 4, 0.72],
      draw: (g, _goo, t) => {
        const keys = [[now, x0 - side * 420, c.cy + 30], [run - 160, x0 - side * 170, c.cy], [run, x0 - side * 150, c.cy], [hitAt, x0 - side * 6, c.cy], [hitAt + 260, x0 - side * 46, c.cy + 6], [hitAt + 1000, x0 - side * 50, c.cy], [hitAt + 2100, x0 - side * (420 + c.l), c.cy + 80]];
        const p = along(keys, t);
        actor(g, p.x, p.y, RED, 2, t < hitAt ? -side * 0.2 : t < hitAt + 1000 ? Math.sin(t * 0.02) * 0.1 : 0, t > hitAt + 300 && t < hitAt + 1100 ? "oops" : "");
      },
    };
  }

  if (name === "cannonball") {
    const jump = now + 760, land = jump + 620, bx = c.cx + (Math.random() - 0.5) * w * 0.3;
    return {
      name, until: land + 2300,
      ring: { x: bx, y: c.cy, at: land, a: 5 },
      at: (i) => land + Math.hypot(x[i] - bx, y[i] - c.cy) / 1.7 + A[i] * 60,
      hit: (i) => {
        const dx = x[i] - bx, d = Math.hypot(dx, y[i] - c.cy) || 1, f = 1 / (1 + d / 330);
        return [(dx / d) * f * (5 + A[i] * 14), -f * (12 + B[i] * 22), f * 14, 0.96];
      },
      draw: (g, _goo, t) => {
        if (t < jump) {
          const p = along([[now, c.vw + 60, c.cy], [now + 420, bx + 40, 60], [jump, bx, 40]], t);
          actor(g, p.x, p.y, NAVY, 2.2, 0, t > now + 300 ? "cannonball" : "");
        } else if (t < land) {
          const u = (t - jump) / (land - jump);
          actor(g, bx, 40 - Math.sin(Math.min(1, u * 3) * Math.PI) * 26 + (c.cy - 40) * u ** 2.4, NAVY, 2.2, u * 13);
        } else if (t > land + 900) {
          const p = along([[land + 900, bx, c.b + 10], [land + 1300, bx + 20, c.b + 40], [land + 2200, -80, c.vh * 0.8]], t);
          actor(g, p.x, p.y, NAVY, 2, Math.sin(t * 0.05) * 0.18, t < land + 1700 ? "10/10" : "");
        }
      },
    };
  }

  if (name === "tag") {
    // five of them tear through it, and whoever they touch is it
    const go = now + 260, N = Math.round(1900 / 16), hues = [MAGENTA, GREEN, RED, TEAL, PURPLE];
    const when = new Float32Array(c.n).fill(1e9);
    const runs = hues.map((hue, k) => {
      const pts: number[][] = [];
      let X = k % 2 ? c.vw + 60 : -60, Y = c.t + (h * (k + 0.5)) / hues.length, q = k % 2 ? Math.PI : 0, gx = c.l + Math.random() * w, gy = c.t + Math.random() * h;
      for (let f = 0; f < N; f++) {
        if (Math.hypot(gx - X, gy - Y) < 60) { gx = c.l + Math.random() * w; gy = c.t + Math.random() * h; }
        const to = Math.atan2(gy - Y, gx - X);
        q += Math.max(-0.2, Math.min(0.2, Math.atan2(Math.sin(to - q), Math.cos(to - q))));
        const v = Math.max(9, w / 62);
        X += Math.cos(q) * v;
        Y += Math.sin(q) * v;
        pts.push([X, Y]);
      }
      return { hue, pts, out: q };
    });
    const R = Math.max(34, h * 0.17);
    for (const r of runs)
      r.pts.forEach(([X, Y], f) => {
        for (let i = 1; i < c.n; i++) {
          const d = Math.abs(x[i] - X) + Math.abs(y[i] - Y);
          if (d < R * 1.3) when[i] = Math.min(when[i], go + f * 16 + d * 1.5);
        }
      });
    const end = go + N * 16;
    // whoever they missed catches it off a neighbour
    for (let i = 1; i < c.n; i++) if (when[i] > 1e8) when[i] = end + A[i] * 500;
    return {
      name, until: end + 900,
      at: (i) => when[i],
      hit: (i) => [(A[i] - 0.5) * 14, (B[i] - 0.5) * 14, 2, 0.6],
      draw: (g, _goo, t) => {
        runs.forEach((r, k) => {
          const f = (t - go) / 16;
          if (f < 0) return;
          const j = Math.min(N - 1, f | 0), on = Math.max(0, f - N) * 14;
          actor(g, r.pts[j][0] + Math.cos(r.out) * on, r.pts[j][1] + Math.sin(r.out) * on, r.hue, 1.5, Math.sin(t * 0.04 + k) * 0.25, k === 1 && f < N * 0.4 ? "tag" : k === 3 && f > N * 0.4 && f < N ? "you're it" : "");
        });
      },
    };
  }

  if (name === "sneeze") {
    const sx = Math.max(40, c.l - 60), sy = c.cy, breath = now + 560, choo = breath + 1250;
    return {
      name, until: choo + 2000,
      at: (i) => choo + Math.abs(x[i] - sx) / 1.5 + A[i] * 70,
      hit: (i) => {
        const d = Math.abs(x[i] - sx), f = 1 / (1 + d / 900);
        return [f * (13 + A[i] * 24), (B[i] - 0.5) * 15 * f + (y[i] - sy) * 0.03, 6 * f, 0.94];
      },
      // in... in...
      tug: (i, t) => {
        if (t < breath) return null;
        const u = ((t - breath) / (choo - breath)) ** 1.5, dx = sx - x[i], dy = sy - y[i], d = Math.hypot(dx, dy) || 1, f = (u * 1.5) / (1 + d / 420);
        return [(dx / d) * f, (dy / d) * f];
      },
      draw: (g, _goo, t) => {
        const u = Math.max(0, Math.min(1, (t - breath) / (choo - breath))), p = along([[now, -60, sy + 120], [breath, sx, sy], [choo, sx - 12, sy], [choo + 60, sx + 22, sy + 8], [choo + 300, sx, sy], [choo + 900, sx, sy], [choo + 1900, -90, sy + 90]], t);
        const puff = t < choo ? 1.8 + u * 1.2 : 1.8;
        actor(g, p.x, p.y, MAGENTA, puff, t < choo ? -u * 0.55 : t < choo + 160 ? 0.6 : 0, t > breath && t < choo ? (u < 0.5 ? "ah" : "ahh") : t >= choo && t < choo + 800 ? "choo" : t >= choo + 800 && t < choo + 1400 ? "sorry" : "");
      },
    };
  }

  // pink touches it, and the colour runs out from there
  let near = 1, best = 1e9;
  for (let i = 1; i < c.n; i++) {
    const d = (x[i] - c.cx) ** 2 + (y[i] - c.cy) ** 2;
    if (d < best) { best = d; near = i; }
  }
  const X = x[near], Y = y[near], t0 = now + 680;
  return { name: "tap", at: (i) => t0 + (Math.hypot(x[i] - X, y[i] - Y) / 620) * 1000 + A[i] * 90, touch: { x: X, y: Y, at: t0 }, ring: { x: X, y: Y, at: t0, a: 4 }, until: t0 + 600 };
}
