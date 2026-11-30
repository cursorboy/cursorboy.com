/**
 * Small arcade games where every pixel is a cursor. A game owns a fixed set of
 * dots; the flock springs to wherever the dots are. Pink is always you (or the ball).
 */
export type GameName = "snake" | "paddles" | "bricks" | "swarm" | "rocks" | "hop";
export const GAMES: Record<GameName, { words: string[]; how: string }> = {
  snake: { words: ["snake"], how: "Arrow keys, WASD or swipe" },
  paddles: { words: ["paddles", "pong", "ping pong", "table tennis"], how: "Move up and down, first to five" },
  bricks: { words: ["bricks", "breakout", "brick breaker"], how: "Move left and right" },
  swarm: { words: ["swarm", "invaders", "space invaders", "shooter"], how: "Move, hold to shoot" },
  rocks: { words: ["rocks", "asteroids", "asteroid"], how: "Aim with your pointer, hold to thrust" },
  hop: { words: ["hop", "jump", "runner"], how: "Space, click or tap to jump" },
};

export const INKS = ["#2447d8", "#d81e5b", "#0a7a4b", "#6a3fb0", "#b01e2e", "#0b6b7d", "#a8740a"];

export type Input = { x: number; y: number; moved: boolean; down: boolean; tap: boolean; keys: Set<string>; dir: string };
const DIGITS = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];

export abstract class Game {
  x: Float32Array; y: Float32Array; s: Float32Array; a: Float32Array; ink: Uint8Array;
  pink = { x: 0, y: 0, a: 0, s: 2.4 };
  score = 0;
  over = false;
  won = false;
  private bits: { x: number; y: number; vx: number; vy: number; t: number; ink: number }[] = [];
  protected at = 0;
  readonly W: number; readonly H: number; // the room it was given
  constructor(public w: number, public h: number, public n: number) {
    this.W = w;
    this.H = h;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.s = new Float32Array(n);
    this.a = new Float32Array(n);
    this.ink = new Uint8Array(n);
  }
  abstract step(i: Input): void;
  abstract draw(): void;
  frame() {
    this.at = 0;
    this.s.fill(0);
    this.draw();
    for (const b of this.bits) {
      b.x += b.vx; b.y += b.vy; b.vx *= 0.95; b.vy = b.vy * 0.95 + 0.12; b.t -= 0.026;
      this.dot(b.x, b.y, b.t * 1.1, b.ink, Math.atan2(b.vy, b.vx));
    }
    this.bits = this.bits.filter((b) => b.t > 0.06);
  }
  /** Something went to pieces. */
  protected pop(x: number, y: number, ink: number, n = 12, v = 3.4) {
    for (let k = 0; k < n && this.bits.length < 220; k++) {
      const q = (k / n) * 6.283 + Math.random() * 0.5, p = v * (0.4 + Math.random() * 0.8);
      this.bits.push({ x, y, vx: Math.cos(q) * p, vy: Math.sin(q) * p, t: 0.7 + Math.random() * 0.4, ink });
    }
  }
  protected dot(x: number, y: number, s = 0.8, ink = 0, a = -Math.PI / 2) {
    const i = this.at++;
    if (i >= this.n) return;
    this.x[i] = x; this.y[i] = y; this.s[i] = s; this.ink[i] = ink; this.a[i] = a;
  }
  protected block(x: number, y: number, w: number, h: number, cols: number, rows: number, ink = 0, s = 0.9, a = -Math.PI / 2) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) this.dot(x + ((c + 0.5) / cols - 0.5) * w, y + ((r + 0.5) / rows - 0.5) * h, s, ink, a);
  }
  protected number(v: number, x: number, y: number, px = 7, ink = 0) {
    const t = String(v);
    [...t].forEach((ch, k) => {
      const d = DIGITS[+ch];
      for (let i = 0; i < 15; i++) if (d[i] === "1") this.dot(x + (k * 4 + (i % 3) - (t.length * 4 - 1) / 2) * px, y + Math.floor(i / 3) * px, px / 11, ink);
    });
  }
  protected wall(n: number) {
    const per = 2 * (this.w + this.h);
    for (let i = 0; i < n; i++) {
      let d = (i / n) * per;
      if (d < this.w) this.dot(d, 0, 0.6, 0, 0);
      else if ((d -= this.w) < this.h) this.dot(this.w, d, 0.6, 0, Math.PI / 2);
      else if ((d -= this.h) < this.w) this.dot(this.w - d, this.h, 0.6, 0, Math.PI);
      else this.dot(0, this.h - (d - this.w), 0.6, 0, -Math.PI / 2);
    }
  }
}

class Snake extends Game {
  c = Math.max(17, Math.min(30, this.w / 17));
  cols = Math.floor(this.w / this.c);
  rows = Math.floor(this.h / this.c);
  body: number[][] = [];
  was: number[][] = [];
  every = 10;
  dir = [1, 0];
  queue: number[][] = [];
  food = [0, 0];
  t = 0;
  off = false; // waits for you
  constructor(w: number, h: number, n: number) {
    super(w, h, n);
    this.w = this.cols * this.c;
    this.h = this.rows * this.c;
    const y = this.rows >> 1;
    for (let i = 0; i < 4; i++) this.body.push([5 - i, y]);
    this.place();
  }
  place() {
    do this.food = [Math.floor(Math.random() * this.cols), Math.floor(Math.random() * this.rows)];
    while (this.body.some((b) => b[0] === this.food[0] && b[1] === this.food[1]));
  }
  step(i: Input) {
    const D: Record<string, number[]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    const d = D[i.dir];
    if (d) {
      this.off = true;
      const l = this.queue[this.queue.length - 1] ?? this.dir;
      if (d[0] !== -l[0] || d[1] !== -l[1]) if (this.queue.length < 2 && (d[0] !== l[0] || d[1] !== l[1])) this.queue.push(d);
      i.dir = "";
    }
    if (!this.off) return;
    this.every = Math.max(5, (this.cols < 22 ? 10 : 9) - Math.floor(this.score / 7));
    if (++this.t < this.every) return;
    this.t = 0;
    this.was = this.body.map((b) => [...b]);
    this.dir = this.queue.shift() ?? this.dir;
    const [hx, hy] = [this.body[0][0] + this.dir[0], this.body[0][1] + this.dir[1]];
    const eat = hx === this.food[0] && hy === this.food[1];
    const tail = eat ? this.body : this.body.slice(0, -1);
    if (hx < 0 || hy < 0 || hx >= this.cols || hy >= this.rows || tail.some((b) => b[0] === hx && b[1] === hy)) {
      this.over = true;
      return;
    }
    this.body.unshift([hx, hy]);
    if (eat) {
      this.score++;
      this.pop((hx + 0.5) * this.c, (hy + 0.5) * this.c, 4, 10);
      this.place();
    } else this.body.pop();
  }
  draw() {
    const c = this.c;
    this.wall(160);
    for (let k = 0; k < 9; k++) this.dot((this.food[0] + 0.5) * c + Math.cos(k * 0.785) * (k ? c * 0.3 : 0), (this.food[1] + 0.5) * c + Math.sin(k * 0.785) * (k ? c * 0.3 : 0), 0.85, 4);
    const f = this.over ? 1 : Math.min(1, (this.t + 1) / this.every);
    const at = (j: number) => {
      const b = this.body[j], p = this.was[j] ?? this.was[j - 1] ?? b;
      return [b[0] * f + p[0] * (1 - f), b[1] * f + p[1] * (1 - f)];
    };
    for (let j = 1; j < this.body.length; j++) {
      const [x, y] = at(j), p = at(j - 1);
      this.block((x + 0.5) * c, (y + 0.5) * c, c * 0.92, c * 0.92, 3, 3, 2, 0.95, Math.atan2(p[1] - y, p[0] - x));
    }
    const [x0, y0] = at(0);
    this.pink = { x: (x0 + 0.5) * c, y: (y0 + 0.5) * c, a: Math.atan2(this.dir[1], this.dir[0]), s: c / 10 };
    this.number(this.score, this.w / 2, 12);
  }
}

class Paddles extends Game {
  you = this.h / 2; them = this.h / 2; mine = 0; theirs = 0;
  pace = Math.max(4.4, Math.min(8, this.w / 160)); // how fast a serve is here
  b = { x: this.w / 2, y: this.h / 2, vx: -this.pace, vy: this.pace * 0.3 };
  wait = 40;
  slip = 0; // how badly they misjudge this one
  L = Math.min(120, this.h * 0.26);
  step(i: Input) {
    if (i.keys.has("ArrowUp")) this.you -= 8;
    else if (i.keys.has("ArrowDown")) this.you += 8;
    else if (i.moved) this.you += (i.y - this.you) * 0.35;
    this.you = Math.max(this.L / 2, Math.min(this.h - this.L / 2, this.you));
    // they only watch once it is coming, and they're a touch slow; sharper if you're ahead
    const want = this.b.vx > 0 && this.b.x > this.w * 0.42 ? this.b.y + this.slip : this.h / 2;
    const legs = Math.max(this.h * 0.0054, this.pace * (this.w < 700 ? 0.95 : 0.4)) * (1 + Math.max(-0.3, Math.min(0.3, (this.mine - this.theirs) * 0.08)));
    this.them += Math.max(-legs, Math.min(legs, want - this.them));
    if (this.wait-- > 0) return;
    const b = this.b, from = b.x;
    b.x += b.vx;
    b.y += b.vy;
    if (b.y < 8 || b.y > this.h - 8) { b.vy *= -1; b.y = Math.max(8, Math.min(this.h - 8, b.y)); }
    const hit = (px: number, py: number, d: number) => {
      // did it cross the face of the bat this step?
      const face = px + d * 12;
      if (Math.sign(b.vx) === d || (from - face) * d < 0 || (b.x - face) * d > 0 || Math.abs(b.y - py) > this.L / 2 + 10) return;
      b.x = face;
      this.pop(b.x, b.y, d > 0 ? 1 : 0, 5, 2);
      const sp = Math.min(this.pace * 2, Math.hypot(b.vx, b.vy) * 1.05), q = ((b.y - py) / (this.L / 2)) * 0.9;
      b.vx = Math.cos(q) * sp * d;
      b.vy = Math.sin(q) * sp;
      this.slip = (Math.random() - 0.5) * this.L * 1.05;
    };
    hit(24, this.you, 1);
    hit(this.w - 24, this.them, -1);
    if (b.x < -20 || b.x > this.w + 20) {
      this.pop(b.x < 0 ? 4 : this.w - 4, b.y, b.x < 0 ? 0 : 1, 22, 5);
      if (b.x < 0) this.theirs++;
      else this.mine++;
      this.score = this.mine;
      if (this.theirs >= 5 || this.mine >= 5) {
        this.over = true;
        this.won = this.mine > this.theirs;
      }
      this.b = { x: this.w / 2, y: this.h / 2, vx: b.x < 0 ? this.pace : -this.pace, vy: (Math.random() - 0.5) * this.pace };
      this.wait = 50;
    }
  }
  draw() {
    this.block(24, this.you, 16, this.L, 2, 14, 1, 1);
    this.block(this.w - 24, this.them, 16, this.L, 2, 14, 0, 1);
    for (let k = 0; k < 34; k++) this.dot(this.w / 2, ((k + 0.5) / 34) * this.h, 0.5, 0, Math.PI / 2);
    for (let k = 0; k < 60; k++) { this.dot(((k + 0.5) / 60) * this.w, 0, 0.5, 0, 0); this.dot(((k + 0.5) / 60) * this.w, this.h, 0.5, 0, 0); }
    this.pink = { x: this.b.x, y: this.b.y, a: Math.atan2(this.b.vy, this.b.vx), s: 2.4 };
    this.number(this.mine, this.w * 0.4, 18, 9, 1);
    this.number(this.theirs, this.w * 0.6, 18, 9);
  }
}

class Bricks extends Game {
  cols = this.w < 600 ? 7 : 12; rows = 5;
  alive = new Uint8Array(60).fill(1);
  px = this.w / 2; lives = 3; wait = 50;
  k = Math.max(0.85, Math.min(this.h / 400, this.w / 480)); // a bigger board wants a quicker ball
  b = { x: this.w / 2, y: this.h - 60, vx: 2.4 * this.k, vy: -5 * this.k };
  step(i: Input) {
    const L = Math.min(130, this.w * 0.24);
    if (i.keys.has("ArrowLeft")) this.px -= 10;
    else if (i.keys.has("ArrowRight")) this.px += 10;
    else if (i.moved) this.px += (i.x - this.px) * 0.4;
    this.px = Math.max(L / 2, Math.min(this.w - L / 2, this.px));
    const b = this.b;
    if (this.wait-- > 0) { b.x = this.px; b.y = this.h - 44; return; }
    const N = Math.max(2, Math.ceil(Math.hypot(b.vx, b.vy) / 4)), bw = this.w / this.cols, bh = 30;
    const brick = (x: number, y: number) => {
      const c = Math.floor(x / bw), r = Math.floor((y - 46) / bh);
      // the gaps between them are real
      if (r < 0 || r >= this.rows || c < 0 || c >= this.cols || !this.alive[r * this.cols + c]) return -1;
      return Math.abs(x - (c + 0.5) * bw) < bw / 2 - 1 && Math.abs(y - 46 - (r + 0.5) * bh) < 15 ? r * this.cols + c : -1;
    };
    for (let s = 0; s < N && !this.over; s++) {
      const R = 7;
      b.x += b.vx / N;
      let k = brick(b.x + Math.sign(b.vx) * R, b.y);
      if (k >= 0) { b.x -= b.vx / N; b.vx *= -1; this.smash(k); }
      b.y += b.vy / N;
      k = brick(b.x, b.y + Math.sign(b.vy) * R);
      if (k >= 0) { b.y -= b.vy / N; b.vy *= -1; this.smash(k); }
      if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); }
      if (b.x > this.w - R) { b.x = this.w - R; b.vx = -Math.abs(b.vx); }
      if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy); }
      if (b.vy > 0 && b.y > this.h - 38 && b.y < this.h - 18 && Math.abs(b.x - this.px) < L / 2 + 8) {
        const q = Math.max(-1, Math.min(1, (b.x - this.px) / (L / 2))) * 1.05, sp = Math.hypot(b.vx, b.vy);
        b.y = this.h - 38;
        b.vx = Math.sin(q) * sp;
        b.vy = -Math.max(2.4, Math.cos(q) * sp);
      }
      // never caught going side to side
      if (Math.abs(b.vy) < 1.2) b.vy = b.vy < 0 ? -1.2 : 1.2;
    }
    if (b.y > this.h + 20) {
      if (--this.lives <= 0) this.over = true;
      this.wait = 50;
      this.b = { x: this.px, y: this.h - 44, vx: 2.4 * this.k * (Math.random() < 0.5 ? -1 : 1), vy: -5 * this.k };
    }
  }
  private smash(k: number) {
    const b = this.b, bw = this.w / this.cols, r = Math.floor(k / this.cols);
    this.alive[k] = 0;
    this.score++;
    this.pop(((k % this.cols) + 0.5) * bw, 46 + (r + 0.5) * 30, [4, 6, 2, 5, 3][r], 12);
    const v = Math.hypot(b.vx, b.vy), f = Math.min(8.5 * this.k, v * 1.01) / v;
    b.vx *= f;
    b.vy *= f;
    if (this.score >= this.cols * this.rows) this.over = this.won = true;
  }
  draw() {
    const bw = this.w / this.cols, L = Math.min(130, this.w * 0.24);
    for (let k = 0; k < this.cols * this.rows; k++) {
      const r = Math.floor(k / this.cols);
      if (this.alive[k]) this.block(((k % this.cols) + 0.5) * bw, 46 + (r + 0.5) * 30, bw - 8, 18, 7, 2, [4, 6, 2, 5, 3][r], 0.95, 0);
    }
    this.block(this.px, this.h - 24, L, 14, 14, 2, 0, 1, 0);
    for (let k = 0; k < this.lives; k++) this.dot(14 + k * 20, 16, 1.4, 1);
    this.pink = { x: this.b.x, y: this.b.y, a: Math.atan2(this.b.vy, this.b.vx), s: 2.2 };
    this.number(this.score, this.w / 2, 4, 6);
  }
}

class Swarm extends Game {
  cols = this.w < 600 ? 5 : 9; rows = 3;
  alive = new Uint8Array(30).fill(1);
  px = this.w / 2; ox = 0; oy = 0; dir = 1; cool = 0; wave = 1; lives = 3; safe = 0;
  shots: number[][] = []; bombs: number[][] = [];
  step(i: Input) {
    if (i.keys.has("ArrowLeft")) this.px -= 8;
    else if (i.keys.has("ArrowRight")) this.px += 8;
    else if (i.moved) this.px += (i.x - this.px) * 0.3;
    this.px = Math.max(16, Math.min(this.w - 16, this.px));
    if (this.safe > 0) this.safe--;
    if (--this.cool <= 0 && (i.down || i.tap || i.keys.has(" "))) { this.shots.push([this.px, this.h - 44]); this.cool = 15; }
    const gx = (this.w * 0.72) / this.cols, left = this.alive.slice(0, this.cols * this.rows).reduce((p, q) => p + q, 0);
    this.ox += this.dir * Math.min(1, this.w / 800) * (0.6 + this.wave * 0.2 + (1 - left / (this.cols * this.rows)) * 2);
    const edge = this.w * 0.12;
    if (Math.abs(this.ox) >= edge) { this.dir = -Math.sign(this.ox); this.ox = -this.dir * (edge - 0.5); this.oy += Math.min(9, this.w * 0.012); }
    const pos = (k: number) => [this.w / 2 + this.ox + ((k % this.cols) - (this.cols - 1) / 2) * gx, 60 + this.oy + Math.floor(k / this.cols) * 48];
    for (const s of this.shots) s[1] -= 11;
    for (const s of this.bombs) s[1] += (3.4 + this.wave * 0.35) * Math.min(1, this.h / 480);
    for (let k = 0; k < this.cols * this.rows; k++) {
      if (!this.alive[k]) continue;
      const [x, y] = pos(k);
      if (y > this.h - 60) this.over = true;
      for (const s of this.shots) if (Math.abs(s[0] - x) < 20 && Math.abs(s[1] - y) < 18) { this.alive[k] = 0; s[1] = -99; this.score++; this.pop(x, y, [3, 5, 4][Math.floor(k / this.cols)], 14); break; }
      if (this.bombs.length < 2 + this.wave && Math.random() < (0.016 + this.wave * 0.006) / Math.max(4, left)) this.bombs.push([x, y]);
    }
    for (const s of this.bombs) if (!this.safe && Math.abs(s[0] - this.px) < 16 && Math.abs(s[1] - (this.h - 24)) < 16) { s[1] = 9999; this.safe = 80; this.pop(this.px, this.h - 24, 1, 20, 5); if (--this.lives <= 0) this.over = true; }
    this.shots = this.shots.filter((s) => s[1] > -20).slice(-8);
    this.bombs = this.bombs.filter((s) => s[1] < this.h + 20);
    if (!left) { this.bombs = []; this.alive.fill(1); this.oy = 0; this.ox = 0; this.wave++; }
  }
  draw() {
    const gx = (this.w * 0.72) / this.cols;
    for (let k = 0; k < this.cols * this.rows; k++) {
      if (!this.alive[k]) continue;
      const x = this.w / 2 + this.ox + ((k % this.cols) - (this.cols - 1) / 2) * gx, r = Math.floor(k / this.cols), y = 60 + this.oy + r * 48;
      // a little cursor, made of cursors, pointing down at you
      for (let j = 0; j < 16; j++) { const row = j < 1 ? 0 : j < 4 ? 1 : j < 9 ? 2 : 3, n = [1, 3, 5, 7][row], c = j - [0, 1, 4, 9][row]; this.dot(x + (c - (n - 1) / 2) * 6.4, y + 14 - row * 8, 0.8, [3, 5, 4][r], Math.PI / 2); }
    }
    for (const s of this.shots) for (let j = 0; j < 3; j++) this.dot(s[0], s[1] + j * 7, 1, 1);
    for (const s of this.bombs) for (let j = 0; j < 3; j++) this.dot(s[0], s[1] - j * 6, 0.9, 4, Math.PI / 2);
    for (let k = 0; k < this.lives; k++) this.dot(14 + k * 20, 16, 1.4, 1);
    this.number(this.score, this.w / 2, 4, 6);
    this.pink = { x: this.px, y: this.h - 24, a: -Math.PI / 2, s: this.safe && this.safe % 16 < 8 ? 1 : 3.2 };
  }
}

class Rocks extends Game {
  p = { x: this.w / 2, y: this.h / 2, vx: 0, vy: 0, a: 0 };
  rocks: { x: number; y: number; vx: number; vy: number; r: number; q: number }[] = [];
  shots: number[][] = [];
  cool = 0; wave = 2; lives = 3; safe = 90; thrust = false;
  constructor(w: number, h: number, n: number) { super(w, h, n); this.spawn(); }
  spawn() {
    for (let k = 0; k < Math.min(8, this.wave + Math.round(this.w / 420)); k++) {
      // from the edge furthest from you
      const side = Math.random() < 0.5, sp = (0.9 + this.wave * 0.22) * (this.w > 700 ? 1.5 : 1), q = Math.random() * 6.283;
      this.rocks.push({ x: side ? (this.p.x < this.w / 2 ? this.w : 0) : Math.random() * this.w, y: side ? Math.random() * this.h : this.p.y < this.h / 2 ? this.h : 0, vx: Math.cos(q) * sp, vy: Math.sin(q) * sp, r: Math.min(44, this.w * 0.07), q });
    }
  }
  step(i: Input) {
    const p = this.p, W = this.w, H = this.h;
    if (i.keys.has("ArrowLeft")) p.a -= 0.085;
    else if (i.keys.has("ArrowRight")) p.a += 0.085;
    else if (i.moved) p.a = Math.atan2(i.y - p.y, i.x - p.x);
    this.thrust = i.down || i.keys.has("ArrowUp");
    if (this.thrust) { p.vx += Math.cos(p.a) * 0.22; p.vy += Math.sin(p.a) * 0.22; }
    p.vx *= 0.985; p.vy *= 0.985;
    p.x = (p.x + p.vx + W) % W; p.y = (p.y + p.vy + H) % H;
    if (this.safe > 0) this.safe--;
    if (--this.cool <= 0) { this.shots.push([p.x, p.y, Math.cos(p.a) * 10, Math.sin(p.a) * 10, 55]); this.cool = 18; }
    for (const s of this.shots) { s[0] = (s[0] + s[2] + W) % W; s[1] = (s[1] + s[3] + H) % H; s[4]--; }
    for (const r of [...this.rocks]) {
      r.x = (r.x + r.vx + W) % W; r.y = (r.y + r.vy + H) % H; r.q += 0.01;
      for (const s of this.shots) if (s[4] > 0 && Math.hypot(s[0] - r.x, s[1] - r.y) < r.r) {
        s[4] = 0; this.score++;
        this.pop(r.x, r.y, 0, 12);
        this.rocks.splice(this.rocks.indexOf(r), 1);
        if (r.r > 20) for (let k = 0; k < 2; k++) this.rocks.push({ x: r.x, y: r.y, vx: r.vx + (Math.random() - 0.5) * 2.2, vy: r.vy + (Math.random() - 0.5) * 2.2, r: r.r * 0.6, q: 0 });
        break;
      }
      if (!this.over && !this.safe && Math.hypot(p.x - r.x, p.y - r.y) < r.r + 7) { this.pop(p.x, p.y, 1, 26, 5); this.safe = 120; p.x = W / 2; p.y = H / 2; p.vx = p.vy = 0; if (--this.lives <= 0) this.over = true; }
    }
    this.shots = this.shots.filter((s) => s[4] > 0);
    if (!this.rocks.length) { this.wave++; this.spawn(); }
  }
  draw() {
    this.rocks.forEach((r) => {
      const n = Math.max(9, Math.min(34, Math.round(r.r * 0.78)));
      for (let j = 0; j < n; j++) { const q = (j / n) * 6.283 + r.q, R = r.r * (0.88 + 0.14 * Math.sin(j * 2.4)); this.dot(r.x + Math.cos(q) * R, r.y + Math.sin(q) * R, 0.95, 0, q + 1.57); }
    });
    for (const s of this.shots) this.dot(s[0], s[1], 1.1, 1, Math.atan2(s[3], s[2]));
    if (this.thrust) for (let k = 0; k < 10; k++) this.dot(this.p.x - Math.cos(this.p.a) * (18 + k * 4) + (Math.random() - 0.5) * 8, this.p.y - Math.sin(this.p.a) * (18 + k * 4) + (Math.random() - 0.5) * 8, 0.8, 6, this.p.a + Math.PI);
    for (let k = 0; k < this.lives; k++) this.dot(14 + k * 20, 16, 1.4, 1);
    this.number(this.score, this.w / 2, 8, 6);
    this.pink = { x: this.p.x, y: this.p.y, a: this.p.a, s: this.safe && this.safe % 16 < 8 ? 1 : 2.7 };
  }
}

class Hop extends Game {
  y0 = this.h * 0.8; py = 0; vy = 0; t = 0; gap = 60;
  things: { x: number; w: number; h: number; ink: number }[] = [];
  off = false; // waits for you
  asked = 0;
  made = 0;
  step(i: Input) {
    const press = i.tap || i.keys.has(" ") || i.keys.has("ArrowUp");
    if (!this.off && !press) return;
    this.off = true;
    // pressing a moment early still counts
    if (i.tap) this.asked = 9;
    else if (this.asked) this.asked--;
    const top = Math.min(11, 4.2 + this.w / 130), sp = Math.min(top, top * 0.55 + this.t / 700) + this.t / 1300; // no faster than you can see coming
    this.t++;
    this.score = Math.floor(this.t / 10);
    if ((this.asked || i.keys.has("ArrowUp")) && this.py === 0) { this.vy = 14.5; this.asked = 0; }
    const hold = i.down || i.keys.has(" ") || i.keys.has("ArrowUp");
    this.vy -= hold && this.vy > 0 ? 0.56 : 0.95;
    this.py = Math.max(0, this.py + this.vy);
    if (!this.py) this.vy = 0;
    if (--this.gap <= 0) {
      this.things.push({ x: this.w + 30, w: 14 + Math.random() * sp * 3.4, h: 24 + Math.random() * Math.min(44, 14 + this.t / 40), ink: [2, 4, 3][this.made++ % 3] });
      this.gap = Math.max(50, 78 - this.t / 80) + Math.random() * 55;
    }
    for (const q of this.things) {
      q.x -= sp;
      if (Math.abs(q.x - this.w * 0.18) < q.w / 2 + 7 && this.py < q.h - 8) { this.over = true; this.pop(this.w * 0.18, this.y0 - this.py, 1, 22, 5); }
    }
    this.things = this.things.filter((q) => q.x > -50);
  }
  draw() {
    const sp = this.t * 6;
    for (let k = 0; k < 240; k++) this.dot((((k * 53.7 - sp) % this.w) + this.w) % this.w, this.y0 + 16 + ((k * 7.3) % 46), 0.7, 0, Math.PI);
    this.things.forEach((q) => {
      this.block(q.x, this.y0 + 10 - q.h / 2, q.w, q.h, 5, 8, q.ink, 1);
    });
    for (let k = 0; k < 60; k++) this.dot((((k * 131.3 - sp * 0.25) % this.w) + this.w) % this.w, this.h * 0.12 + ((k * 37.7) % (this.h * 0.35)), 0.35, 0, Math.PI);
    this.number(this.score, this.w / 2, 8, 7);
    this.pink = { x: this.w * 0.18, y: this.y0 - this.py - 4, a: this.py ? -Math.atan2(this.vy, 9) : 0, s: 3.4 };
  }
}

export function newGame(name: GameName, w: number, h: number, n: number): Game {
  const G = { snake: Snake, paddles: Paddles, bricks: Bricks, swarm: Swarm, rocks: Rocks, hop: Hop }[name];
  return new G(w, h, n);
}
