import type { GameName } from "@/lib/games";

/** Each game's icon is the game: the same cursors, caught mid-play. */
type Dot = [number, number, number, number, string]; // x, y, size, angle, colour, on a 100 box
const G = "#0a7a4b", B = "#2447d8", R = "#b01e2e", T = "#0b6b7d", V = "#6a3fb0", Y = "#a8740a", P = "#d81e5b", UP = -Math.PI / 2;
const fan = (x: number, y: number, c: string): Dot[] => [1, 2, 3, 4].flatMap((k, row) => Array.from({ length: k * 2 - 1 }, (_, i): Dot => [x + (i - k + 1) * 6.6, y + 12 - row * 8, 0.85, -UP, c]));
const ring = (x: number, y: number, r: number, k: number, c: string): Dot[] => Array.from({ length: k }, (_, i): Dot => { const q = (i / k) * 6.283; const R2 = r * (0.9 + 0.13 * Math.sin(i * 2.4)); return [x + Math.cos(q) * R2, y + Math.sin(q) * R2, 1.05, q + 1.57, c]; });
const ICON: Record<GameName, Dot[]> = {
  snake: [
    ...Array.from({ length: 30 }, (_, i): Dot => { const t = i / 29, x = 10 + t * 68; return [x, 54 + Math.sin(t * 8.6) * 25, 1.5 - (1 - t) * 0.55, Math.atan2(Math.cos(t * 8.6) * 25 * 8.6, 68), G]; }),
    ...Array.from({ length: 30 }, (_, i): Dot => { const t = i / 29, x = 10 + t * 68; return [x + 1, 60 + Math.sin(t * 8.6) * 25, 1.3 - (1 - t) * 0.5, Math.atan2(Math.cos(t * 8.6) * 25 * 8.6, 68), "#0d9159"]; }),
    [84, 69, 3, 0.35, P], ...ring(86, 24, 6, 7, R), [86, 24, 1, UP, R],
  ],
  paddles: [
    ...Array.from({ length: 14 }, (_, i): Dot => [10 + (i % 2) * 8, 34 + Math.floor(i / 2) * 8, 1.3, UP, P]),
    ...Array.from({ length: 14 }, (_, i): Dot => [84 + (i % 2) * 8, 12 + Math.floor(i / 2) * 8, 1.3, UP, B]),
    ...Array.from({ length: 8 }, (_, i): Dot => [50, 8 + i * 12, 0.6, -UP, B]),
    [38, 58, 1, 2.5, "#e88aab"], [30, 64, 0.7, 2.5, "#f0b3c8"], [50, 49, 3.1, -0.64, P],
  ],
  bricks: [
    ...[R, Y, G].flatMap((c, r) => [0, 1, 2].flatMap((k) => (r === 2 && k === 1 ? [] : Array.from({ length: 8 }, (_, i): Dot => [8 + k * 32 + (i % 4) * 7, 12 + r * 18 + Math.floor(i / 4) * 7, 1.1, 0, c])))),
    ...Array.from({ length: 12 }, (_, i): Dot => [28 + (i % 6) * 8, 86 + Math.floor(i / 6) * 7, 1.2, 0, B]),
    [54, 64, 2.6, -1.9, P],
  ],
  swarm: [...fan(20, 14, V), ...fan(50, 14, T), ...fan(80, 14, R), ...fan(35, 42, T), [66, 52, 1.2, UP, P], [66, 60, 1, UP, P], [66, 84, 4, UP, P]],
  rocks: [...ring(30, 32, 24, 18, B), ...ring(80, 20, 12, 11, T), ...ring(80, 74, 10, 9, B), [34, 82, 3.6, -0.62, P], [53, 68, 1.2, -0.62, P], [64, 60, 1.1, -0.62, P], [24, 90, 1, 2.5, Y], [18, 95, 0.8, 2.5, Y]],
  hop: [
    ...Array.from({ length: 22 }, (_, i): Dot => [4 + (i % 11) * 9.2 + (i > 10 ? 4 : 0), 84 + Math.floor(i / 11) * 8, 1, Math.PI, B]),
    ...Array.from({ length: 15 }, (_, i): Dot => [50 + (i % 3) * 8, 46 + Math.floor(i / 3) * 7.6, 1.2, UP, G]),
    ...Array.from({ length: 9 }, (_, i): Dot => [84 + (i % 2) * 8, 62 + Math.floor(i / 2) * 8, 1.1, UP, R]).slice(0, 6),
    [22, 52, 0.8, -0.7, "#f0b3c8"], [32, 34, 1, -0.6, "#e88aab"], [56, 22, 3.4, -0.1, P],
  ],
};

export function GameIcon({ name }: { name: GameName }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      {ICON[name].map(([x, y, s, a, c], i) => (
        <path key={i} d="M6 0-4.6 4.2-1.7 0-4.6-4.2Z" fill={c} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((a * 180) / Math.PI).toFixed(0)}) scale(${s.toFixed(2)})`} />
      ))}
    </svg>
  );
}

/** A little controller: this one you can play. */
export function Pad() {
  return (
    <svg className="pad" viewBox="0 0 34 24" aria-hidden>
      <path fill="currentColor" fillRule="evenodd" d="M10 3.2c1.3 0 2 .9 3.2.9h7.6c1.2 0 1.9-.9 3.2-.9 4.2 0 6.4 2.9 7.4 7.2l1.3 5.8c.6 2.9-.8 5-3 5.2-1.9.2-3.2-.9-4.5-2.7l-1.5-2.1H10.300l-1.500 2.100c-1.300 1.800-2.600 2.900-4.500 2.700-2.200-.2-3.600-2.300-3-5.200l1.300-5.800C3.600 6.100 5.800 3.200 10 3.200zM9 7.400v2.100H6.900v2.400H9V14h2.400v-2.100h2.100V9.500h-2.100V7.400zM25.700 7a1.600 1.600 0 1 0 0 3.200 1.600 1.600 0 0 0 0-3.200zM22.400 10.400a1.600 1.600 0 1 0 0 3.200 1.600 1.600 0 0 0 0-3.200z" />
    </svg>
  );
}
