/** Drawing for the cursors with a part to play: the ones that throw paint, nap, or run off with things. */
export const ARROW = [[0, 0], [0, 17.4], [4.2, 13.5], [7.1, 20.2], [10.2, 18.8], [7.3, 12.3], [13.2, 12]];

export function actor(g: CanvasRenderingContext2D, x: number, y: number, hue: string, k = 1, a = 0, tag = "") {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(k, k);
  g.beginPath();
  ARROW.forEach(([p, q], i) => (i ? g.lineTo(p, q) : g.moveTo(p, q)));
  g.closePath();
  g.lineWidth = 2.6;
  g.lineJoin = "round";
  g.strokeStyle = "#fff";
  g.fillStyle = hue;
  g.stroke();
  g.fill();
  g.restore();
  if (tag) label(g, x + 13 * k, y + 19 * k, hue, tag);
}

let face = "";
export function label(g: CanvasRenderingContext2D, x: number, y: number, hue: string, text: string) {
  face ||= getComputedStyle(document.documentElement).getPropertyValue("--display") || "sans-serif";
  g.save();
  g.font = `700 14px ${face}`;
  const w = g.measureText(text).width + 14, vw = innerWidth;
  g.translate(Math.max(6, Math.min(vw - w - 6, x)), Math.max(6, Math.min(innerHeight - 28, y)));
  g.beginPath();
  g.roundRect(0, 0, w, 24, 4);
  g.fillStyle = hue;
  g.fill();
  g.fillStyle = "#fff";
  g.textBaseline = "middle";
  g.fillText(text, 7, 12.5);
  g.restore();
}

/** Somewhere along a list of [time, x, y]. Eased between each. */
export function along(keys: number[][], t: number) {
  if (t <= keys[0][0]) return { x: keys[0][1], y: keys[0][2] };
  for (let i = 1; i < keys.length; i++) {
    const p = keys[i - 1], q = keys[i];
    if (t > q[0]) continue;
    const u = (t - p[0]) / (q[0] - p[0] || 1), e = u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2;
    return { x: p[1] + (q[1] - p[1]) * e, y: p[2] + (q[2] - p[2]) * e };
  }
  const q = keys[keys.length - 1];
  return { x: q[1], y: q[2] };
}

/** A full-window 2D canvas, sized for the screen. */
export function sheet(c: HTMLCanvasElement, sharp = 2) {
  const d = Math.min(devicePixelRatio || 1, sharp);
  if (c.width !== Math.round(innerWidth * d) || c.height !== Math.round(innerHeight * d)) {
    c.width = Math.round(innerWidth * d);
    c.height = Math.round(innerHeight * d);
  }
  const g = c.getContext("2d")!;
  g.setTransform(d, 0, 0, d, 0, 0);
  return g;
}

/** Where the pink one is, and something for it to say. */
export const pink = { x: 0, y: 0, on: false };
export function say(text: string) {
  window.dispatchEvent(new CustomEvent("pink:say", { detail: text }));
}
