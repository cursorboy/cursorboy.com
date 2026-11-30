/**
 * One living emblem per project, drawn on a 100 x 100 board. `draw` is filled
 * with cursors; `move` nudges each one every frame (t in seconds).
 */
type G = CanvasRenderingContext2D;
export type Emblem = {
  color: string;
  draw: (g: G) => void;
  move?: (x: number, y: number, t: number, o: { x: number; y: number; s: number }) => void;
};
const poly = (g: G, pts: number[][]) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
};
const cut = (g: G, f: () => void) => {
  g.globalCompositeOperation = "destination-out";
  f();
  g.globalCompositeOperation = "source-over";
};
const disc = (g: G, x: number, y: number, r: number) => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};
const line = (g: G, pts: number[][], w: number) => {
  g.lineWidth = w;
  g.lineJoin = g.lineCap = "round";
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
const pointer = (g: G, x: number, y: number, k: number) =>
  poly(g, [[0, 0], [0, 17.4], [4.2, 13.5], [7.1, 20.2], [10.2, 18.8], [7.3, 12.3], [13.2, 12]].map(([a, b]) => [x + a * k, y + b * k]));

export const EMBLEMS: Record<string, Emblem> = {
  // a text with a video in it, breathing
  yanto: {
    color: "#1f5b63",
    draw: (g) => {
      g.beginPath();
      g.roundRect(6, 12, 88, 62, 22);
      g.fill();
      poly(g, [[20, 66], [14, 94], [44, 72]]);
      cut(g, () => poly(g, [[40, 27], [40, 59], [67, 43]]));
    },
    move: (x, y, t, o) => {
      o.y += Math.sin(t * 2) * 1.6;
    },
  },
  // two bots, going at it
  "ai-vs-ai": {
    color: "#a0148f",
    draw: (g) => {
      for (const x of [0, 56]) {
        g.fillRect(x + 4, 30, 36, 32);
        g.fillRect(x + 19, 16, 6, 14);
        disc(g, x + 22, 15, 6);
        g.fillRect(x + 10, 68, 24, 26);
      }
      g.fillRect(34, 74, 11, 9);
      g.fillRect(55, 74, 11, 9);
      cut(g, () => {
        for (const x of [20, 33, 61, 74]) g.fillRect(x - 2, 40, 7, 9);
      });
    },
    move: (x, y, t, o) => {
      const l = x < 50, hit = Math.max(0, Math.sin(t * 2.6 + (l ? 0 : Math.PI))) ** 5;
      const arm = y > 72 && y < 85 && x > 33 && x < 67;
      o.x += (l ? 1 : -1) * hit * (arm ? 15 : 6);
      const hurt = Math.max(0, Math.sin(t * 2.6 + (l ? Math.PI : 0))) ** 12;
      o.x -= (l ? 1 : -1) * hurt * 5;
      if (y < 63) o.y += Math.sin(t * 5 + (l ? 0 : 2)) * 1.2;
    },
  },
  // the map: a request pulsing down the graph
  "program-design": {
    color: "#0b6b7d",
    draw: (g) => {
      line(g, [[50, 16], [50, 34], [20, 34], [20, 52]], 4);
      line(g, [[50, 34], [80, 34], [80, 52]], 4);
      line(g, [[20, 56], [20, 84]], 4);
      line(g, [[80, 56], [80, 84], [50, 84]], 4);
      g.fillRect(34, 2, 32, 18);
      g.fillRect(4, 44, 32, 18);
      g.fillRect(64, 44, 32, 18);
      g.fillRect(4, 78, 32, 18);
      g.fillRect(40, 78, 32, 18);
    },
    move: (x, y, t, o) => {
      const d = Math.abs(((t * 42) % 130) - 12 - y);
      o.s *= 0.75 + Math.max(0, 1 - d / 13) * 0.85;
    },
  },
  // outlets on a left to right spectrum, swaying
  "bias-graph": {
    color: "#b01e2e",
    draw: (g) => {
      [22, 44, 66, 84, 58, 36, 62, 90, 70, 46, 26].forEach((h, i) => g.fillRect(2 + i * 8.9, 96 - h, 6.2, h));
    },
    move: (x, y, t, o) => {
      o.x += ((96 - y) / 96) * Math.sin(t * 1.1) * 13;
    },
  },
  // asleep
  "sleep-vision": {
    color: "#3c3fae",
    draw: (g) => {
      disc(g, 48, 50, 44);
      cut(g, () => disc(g, 68, 38, 38));
    },
    move: (x, y, t, o) => {
      const b = 1 + Math.sin(t * 1.2) * 0.055;
      o.x = 48 + (o.x - 48) * b;
      o.y = 50 + (o.y - 50) * b;
    },
  },
  // the lock keeps getting picked
  "cyber-sim-lab": {
    color: "#1f2f4d",
    draw: (g) => {
      g.lineWidth = 11;
      g.beginPath();
      g.moveTo(28, 46);
      g.lineTo(28, 28);
      g.arc(50, 28, 22, Math.PI, 0);
      g.lineTo(72, 46);
      g.stroke();
      g.fillRect(12, 48, 76, 48);
      cut(g, () => {
        disc(g, 50, 67, 7);
        g.fillRect(47, 70, 6, 14);
      });
    },
    move: (x, y, t, o) => {
      if (y < 47) o.y -= Math.max(0, Math.sin(t * 1.5)) ** 3 * 13;
    },
  },
  // someone talking
  "hold-that-thought": {
    color: "#0569a0",
    draw: (g) => {
      for (let i = 0; i < 9; i++) g.fillRect(5 + i * 10.4, 16, 6.5, 68);
    },
    move: (x, y, t, o) => {
      const i = Math.round((x - 8) / 10.4);
      const v = 0.18 + 0.82 * Math.abs(Math.sin(t * 2.4 + i * 1.3) * Math.sin(t * 1.1 + i * 0.7));
      o.y = 50 + (y - 50) * v;
    },
  },
  // a fastener, turning
  paragon: {
    color: "#3d6b2e",
    draw: (g) => {
      poly(g, Array.from({ length: 6 }, (_, i) => [50 + Math.cos((i * Math.PI) / 3) * 47, 50 + Math.sin((i * Math.PI) / 3) * 47]));
      cut(g, () => disc(g, 50, 50, 19));
    },
    move: (x, y, t, o) => {
      const a = Math.floor(t / 1.6) * (Math.PI / 3) + Math.min(1, (t % 1.6) * 1.5) ** 3 * (Math.PI / 3);
      const c = Math.cos(a), s = Math.sin(a), dx = x - 50, dy = y - 50;
      o.x = 50 + dx * c - dy * s;
      o.y = 50 + dx * s + dy * c;
    },
  },
  // weighing it
  legaleval: {
    color: "#44546a",
    draw: (g) => {
      g.fillRect(47, 12, 6, 78);
      g.fillRect(28, 88, 44, 8);
      line(g, [[8, 20], [92, 20]], 6);
      line(g, [[18, 20], [6, 56]], 2.5);
      line(g, [[18, 20], [30, 56]], 2.5);
      line(g, [[82, 20], [70, 56]], 2.5);
      line(g, [[82, 20], [94, 56]], 2.5);
      g.beginPath();
      g.arc(18, 56, 15, 0, Math.PI);
      g.arc(82, 56, 15, 0, Math.PI);
      g.fill();
    },
    move: (x, y, t, o) => {
      if (y > 72 || (x > 46 && x < 54 && y > 24)) return;
      o.y += Math.sin(t * 1.4) * ((x - 50) / 42) * 8;
    },
  },
  // the letters
  "ucsb-sep": {
    color: "#7c1d3f",
    draw: (g) => {
      line(g, [[28, 26], [6, 26], [18, 50], [6, 74], [28, 74]], 8);
      line(g, [[39, 26], [39, 74]], 8);
      line(g, [[61, 26], [61, 74]], 8);
      line(g, [[39, 50], [61, 50]], 8);
      line(g, [[73, 74], [73, 26], [95, 26], [95, 74]], 8);
    },
    move: (x, y, t, o) => {
      const i = x < 33 ? 0 : x < 67 ? 1 : 2;
      o.y -= Math.max(0, Math.sin(t * 2.2 - i * 0.7)) ** 4 * 11;
    },
  },
  // the corner shop
  "consult-your-community": {
    color: "#21479a",
    draw: (g) => {
      g.fillRect(12, 40, 76, 56);
      poly(g, [[14, 8], [86, 8], [98, 36], [2, 36]]);
      for (let i = 0; i < 6; i++) disc(g, 10 + i * 16, 36, 8);
      cut(g, () => {
        g.fillRect(22, 58, 24, 22);
        g.fillRect(58, 58, 20, 38);
      });
    },
    move: (x, y, t, o) => {
      if (y < 46) o.y += Math.sin(t * 2.4 + x * 0.11) * 2.2;
    },
  },
  // three people on one board
  collabboard: {
    color: "#00705f",
    draw: (g) => {
      pointer(g, 4, 6, 2.1);
      pointer(g, 60, 2, 2.1);
      pointer(g, 36, 54, 2.1);
    },
    move: (x, y, t, o) => {
      const i = y > 51 ? 2 : x > 50 ? 1 : 0;
      o.x += Math.sin(t * 1.1 + i * 2.1) * 7;
      o.y += Math.cos(t * 1.4 + i * 1.7) * 6;
    },
  },
  // the three roles without a logo
  "role-cup": {
    color: "#a0148f",
    draw: (g) => {
      poly(g, [[26, 8], [74, 8], [70, 44], [58, 58], [54, 60], [54, 76], [70, 80], [74, 94], [26, 94], [30, 80], [46, 76], [46, 60], [42, 58], [30, 44]]);
      line(g, [[26, 16], [10, 16], [12, 36], [31, 46]], 6);
      line(g, [[74, 16], [90, 16], [88, 36], [69, 46]], 6);
    },
    move: (x, y, t, o) => {
      o.y -= Math.max(0, Math.sin(t * 2)) ** 4 * 4;
    },
  },
  "role-flag": {
    color: "#1f2f4d",
    draw: (g) => {
      g.fillRect(16, 4, 7, 92);
      poly(g, [[25, 8], [90, 14], [74, 32], [90, 52], [25, 54]]);
    },
    move: (x, y, t, o) => {
      if (x > 24) o.y += Math.sin(t * 3.4 - x * 0.09) * ((x - 24) / 66) * 6;
    },
  },
  "role-tent": {
    color: "#2e6b3a",
    draw: (g) => {
      poly(g, [[50, 12], [98, 90], [2, 90]]);
      cut(g, () => poly(g, [[50, 46], [68, 90], [32, 90]]));
      line(g, [[50, 14], [44, 4]], 4);
      line(g, [[50, 14], [56, 4]], 4);
    },
    move: (x, y, t, o) => {
      o.x += ((90 - y) / 90) * Math.sin(t * 1.3) * 2;
    },
  },
};
