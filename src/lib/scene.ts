/** A little scene the flock can paint: cutouts on a 100 x 60 board, each with a move. */
export const MOVES = ["still", "bob", "spin", "fly", "hop", "dance", "fall", "rise", "run", "pulse", "shake", "orbit", "swim", "follow", "lunge", "shrink"] as const;
export type Move = (typeof MOVES)[number];
export type Part = {
  cut: string; // a picture in /public/cut
  x: number;
  y: number;
  size: number; // % of the board's height
  move: Move;
  flip?: boolean;
};
export type Scene = { parts: Part[] };

/** Its relief, and under that its thickness. */
export const depthUrl = (p: Part) => `/cut/d/${p.cut}.webp`;
export const cutUrl = (p: Part) => `/cut/${p.cut}.webp`;

// ── the grammar: modifier words x 1,700 drawings ─────────────────────────────
const VERBS: Record<string, Move> = {};
const say = (m: Move, words: string) => words.split(" ").forEach((w) => (VERBS[w] = m));
say("fly", "flying fly flies soaring zooming gliding");
say("spin", "spinning spin spins twirling rolling turning rotating");
say("hop", "jumping jump jumps hopping hop bouncing bounce bouncy");
say("dance", "dancing dance dances partying grooving vibing happy excited");
say("fall", "falling fall falls raining dropping");
say("rise", "floating float floats rising ascending lifting");
say("run", "running run runs walking walk racing driving drive riding speeding fast");
say("pulse", "growing beating breathing glowing pulsing");
say("shake", "shaking scared nervous angry mad cold shivering crying vibrating");
say("orbit", "orbiting circling");
say("swim", "swimming swim swims surfing sailing drifting");
say("follow", "following chasing-me hungry");
say("lunge", "fighting attacking boxing");
say("bob", "sleeping sleepy lazy tired chill chilling sitting standing");

const COUNT: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, couple: 2, few: 3, many: 9, lots: 9, army: 12, herd: 9, flock: 9, bunch: 6, pack: 6, swarm: 12, raining: 14, storm: 14, shower: 14, infinite: 14, hundred: 14, million: 14, thousand: 14 };
const SIZE: Record<string, number> = { tiny: 22, small: 34, little: 34, mini: 24, big: 92, huge: 98, giant: 98, massive: 98, large: 92, enormous: 98 };
const JOIN: Record<string, string> = { on: "on", riding: "on", atop: "on", over: "on", above: "on", chasing: "chase", chases: "chase", following: "chase", eating: "eat", eats: "eat", drinking: "eat", vs: "vs", versus: "vs", fighting: "vs", fights: "vs", against: "vs", loves: "love", love: "love", kissing: "love", hugging: "love", heart: "love", and: "and", with: "and", in: "on", at: "and", holding: "and", playing: "and", under: "under", below: "under" };
const FILLER = new Set("a an the of some my your his her their is are am was be being to really very so super cute cool nice please draw make build show me i want see it its that this".split(" "));

type Thing = { e: string; n: number; size: number; move: Move | null };

function lookup(words: Record<string, string>, w: string): string | undefined {
  return words[w] ?? (w.endsWith("ies") ? words[w.slice(0, -3) + "y"] : undefined) ?? (w.endsWith("es") ? words[w.slice(0, -2)] : undefined) ?? (w.endsWith("s") ? words[w.slice(0, -1)] : undefined);
}

/** Null when there is a word in it we can't place. */
export function compose(text: string, words: Record<string, string>): Scene | null {
  const t = text.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").replace(/['’]/g, "").replace(/-/g, " ").split(/\s+/).filter(Boolean);
  if (!t.length || t.length > 12) return null;
  const things: Thing[] = [];
  const joins: string[] = [];
  let mod: { n: number; size: number; move: Move | null } = { n: 1, size: 0, move: null };
  let pending = "";
  for (let i = 0; i < t.length; ) {
    let hit: string | undefined, took = 0;
    for (let L = Math.min(4, t.length - i); L > 0; L--) {
      hit = lookup(words, t.slice(i, i + L).join(" "));
      // "flying" the modifier beats "flying" the tag, unless it is the whole phrase
      if (hit && L === 1 && t.length > 1 && (t[i] in VERBS || t[i] in COUNT || t[i] in SIZE || t[i] in JOIN || FILLER.has(t[i]))) hit = undefined;
      if (hit) {
        took = L;
        break;
      }
    }
    if (hit) {
      const plural = t[i + took - 1].endsWith("s") && !(t.slice(i, i + took).join(" ") in words);
      if (things.length) joins.push(pending || "and");
      things.push({ e: hit, n: Math.max(mod.n, plural && mod.n === 1 ? 3 : 1), size: mod.size, move: mod.move });
      mod = { n: 1, size: 0, move: null };
      pending = "";
      i += took;
      continue;
    }
    const w = t[i++];
    const last = things[things.length - 1];
    if (w in COUNT || /^\d{1,2}$/.test(w)) mod.n = Math.min(14, COUNT[w] ?? Math.max(1, +w));
    if (w in SIZE) mod.size = SIZE[w];
    else if (w in VERBS && !(w in JOIN && last && i < t.length)) {
      // "dog running" as well as "running dog"
      if (last && i >= t.length) last.move = VERBS[w];
      else mod.move = VERBS[w];
    } else if (w in JOIN) pending = JOIN[w] === "and" ? pending || "and" : JOIN[w];
    else if (!(w in COUNT) && !/^\d{1,2}$/.test(w) && !FILLER.has(w)) return null;
  }
  if (!things.length || things.length > 5) return null;
  if (mod.move && things.length) things[things.length - 1].move ??= mod.move;
  return { parts: layout(things, joins) };
}

function layout(things: Thing[], joins: string[]): Part[] {
  const out: Part[] = [];
  const put = (e: string, x: number, y: number, size: number, move: Move, flip = false) => out.push({ cut: e, x, y, size, move, flip });
  if (things.length === 2 && joins[0] && joins[0] !== "and" && things.every((q) => q.n <= 3)) {
    const [a, b] = things;
    const kind = joins[0];
    if (kind === "on") { put(a.e, 50, 19, 44, a.move ?? "bob"); put(b.e, 50, 43, 54, a.move ?? "bob"); }
    if (kind === "under") { put(b.e, 50, 18, 50, b.move ?? "bob"); put(a.e, 50, 44, 46, a.move ?? "bob"); }
    if (kind === "chase") { put(b.e, 64, 34, 44, "run"); put(a.e, 30, 32, 54, "run"); }
    if (kind === "eat") { put(a.e, 36, 30, 70, "lunge"); put(b.e, 71, 36, 34, "shrink"); }
    if (kind === "vs") { put(a.e, 23, 32, 56, "lunge"); put(b.e, 78, 32, 56, "lunge", true); }
    if (kind === "love") { put(a.e, 24, 34, 54, "bob"); put("heart", 50, 24, 30, "pulse"); put(b.e, 76, 34, 54, "bob", true); }
    return out;
  }
  const list = things.flatMap((q) => Array.from({ length: q.n }, () => q));
  if (things.length === 1 && list.length > 5) {
    // a crowd
    const q = things[0], cols = Math.ceil(Math.sqrt(list.length * 2.1));
    list.forEach((_, i) => {
      const r = Math.floor(i / cols), rows = Math.ceil(list.length / cols);
      put(q.e, ((i % cols) + 0.5 + (r % 2) * 0.3) * (100 / (cols + 0.3)), ((r + 0.5) * 60) / rows, 66 / rows, q.move ?? "hop");
    });
    return out;
  }
  const each = Math.min(88, 150 / list.length);
  list.forEach((q, i) => put(q.e, list.length === 1 ? 50 : 14 + (72 * i) / (list.length - 1), 30, q.size || (list.length === 1 && q.move && /fly|run|hop|swim|orbit|follow|rise/.test(q.move) ? 52 : each), q.move ?? (list.length > 1 ? "bob" : "still")));
  return out;
}

/** Where a part is at time t: offset in board units, turn, scale. */
export function moved(p: Part, i: number, t: number, m: { x: number; y: number }, ease = 1) {
  const o = { x: p.x, y: p.y, r: 0, s: 1, sx: p.flip ? -1 : 1 };
  const q = i * 1.7;
  switch (p.move) {
    case "bob": o.y += Math.sin(t * 2 + q) * 1.5; break;
    case "spin": o.r = t * 1.6 + q; break;
    case "fly": o.x = ((p.x + t * 13 + 20) % 140) - 20; o.y += Math.sin(t * 2.6 + q) * 4; o.r = Math.sin(t * 2.6 + q) * 0.12; break;
    case "hop": o.y -= Math.abs(Math.sin(t * 3.4 + q)) * 9; o.r = Math.sin(t * 3.4 + q) * 0.08; break;
    case "dance": o.r = Math.sin(t * 5 + q) * 0.26; o.x += Math.sin(t * 2.5 + q) * 3; o.y -= Math.abs(Math.sin(t * 5 + q)) * 3; break;
    case "fall": o.y = ((p.y + t * 17 + i * 5 + 15) % 90) - 15; o.r = Math.sin(t + q) * 0.3; break;
    case "rise": o.y = 75 - ((75 - p.y + t * 9 + i * 4) % 90); o.x += Math.sin(t * 1.3 + q) * 3; break;
    case "run": o.x += Math.sin(t * 0.9) * 16; o.y -= Math.abs(Math.sin(t * 7 + q)) * 3; o.sx *= Math.cos(t * 0.9) > 0 ? 1 : -1; break;
    case "pulse": o.s = 1 + Math.max(0, Math.sin(t * 4 + q)) ** 4 * 0.22; break;
    case "shake": o.x += Math.sin(t * 31 + q) * 0.9; o.r = Math.sin(t * 27 + q) * 0.05; break;
    case "orbit": o.x = 50 + Math.cos(t * 1.2 + q) * 30; o.y = 30 + Math.sin(t * 1.2 + q) * 18; break;
    case "swim": o.x += Math.sin(t * 0.7 + q) * 14; o.y += Math.sin(t * 1.7 + q) * 3.5; o.r = Math.sin(t * 1.7 + q) * 0.16; o.sx *= Math.cos(t * 0.7 + q) > 0 ? 1 : -1; break;
    case "follow": o.x += (m.x - p.x) * 0.8; o.y += (m.y - p.y) * 0.8; break;
    case "lunge": { const k = Math.max(0, Math.sin(t * 2.8 + (p.x > 50 ? Math.PI : 0))) ** 4; o.x += (p.x > 50 ? -1 : 1) * k * 11; o.r = (p.x > 50 ? -1 : 1) * k * 0.14; break; }
    case "shrink": o.s = 1 - 0.8 * ((t * 0.28) % 1); break;
  }
  // from a standstill into the move
  if (ease < 1) {
    o.x = p.x + (o.x - p.x) * ease;
    o.y = p.y + (o.y - p.y) * ease;
    o.r *= ease;
  }
  return o;
}
