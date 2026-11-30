/**
 * Turns a picture into brush strokes. Cells split where the picture is busy and
 * stay big where it is calm; each is laid along the grain of what it paints.
 */
export type Stroke = { x: number; y: number; s: number; a: number; r: number; g: number; b: number };

export function strokes(img: ImageData, n: number, min = 2.4): Stroke[] {
  const { width: W, height: H, data: d } = img;
  const w1 = W + 1, size = w1 * (H + 1);
  const A = new Float64Array(size), R = new Float64Array(size), G = new Float64Array(size), B = new Float64Array(size), L2 = new Float64Array(size), L1 = new Float64Array(size);
  const lum = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    let a = 0, r = 0, g = 0, b = 0, l = 0, l2 = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, al = d[i + 3] / 255, v = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      lum[y * W + x] = v * al + (1 - al) * 0.8;
      a += al; r += d[i] * al; g += d[i + 1] * al; b += d[i + 2] * al; l += v * al; l2 += v * v * al;
      const j = (y + 1) * w1 + x + 1, up = j - w1;
      A[j] = A[up] + a; R[j] = R[up] + r; G[j] = G[up] + g; B[j] = B[up] + b; L1[j] = L1[up] + l; L2[j] = L2[up] + l2;
    }
  }
  // the grain: a structure tensor, summed so any window is cheap
  const XX = new Float64Array(size), YY = new Float64Array(size), XY = new Float64Array(size);
  for (let y = 0; y < H; y++) {
    let xx = 0, yy = 0, xy = 0;
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - 1), x2 = Math.min(W - 1, x + 1), y0 = Math.max(0, y - 1), y2 = Math.min(H - 1, y + 1);
      const gx = lum[y * W + x2] - lum[y * W + x0], gy = lum[y2 * W + x] - lum[y0 * W + x];
      xx += gx * gx; yy += gy * gy; xy += gx * gy;
      const j = (y + 1) * w1 + x + 1, up = j - w1;
      XX[j] = XX[up] + xx; YY[j] = YY[up] + yy; XY[j] = XY[up] + xy;
    }
  }
  const sum = (T: Float64Array, x0: number, y0: number, x1: number, y1: number) => T[y1 * w1 + x1] - T[y0 * w1 + x1] - T[y1 * w1 + x0] + T[y0 * w1 + x0];
  const grain = (x: number, y: number, k: number) => {
    const x0 = Math.max(0, (x - k) | 0), y0 = Math.max(0, (y - k) | 0), x1 = Math.min(W, (x + k + 1) | 0), y1 = Math.min(H, (y + k + 1) | 0);
    const xx = sum(XX, x0, y0, x1, y1), yy = sum(YY, x0, y0, x1, y1), xy = sum(XY, x0, y0, x1, y1);
    const t = 0.5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2;
    const c = Math.hypot(xx - yy, 2 * xy) / (xx + yy + 1e-6);
    return c > 0.12 ? t : -2.2 + Math.sin(x * 0.02 + y * 0.03) * 0.3;
  };
  type Cell = { x: number; y: number; w: number; h: number; e: number };
  const make = (x: number, y: number, w: number, h: number): Cell | null => {
    const al = sum(A, x, y, x + w, y + h);
    if (al < 0.5) return null;
    const l = sum(L1, x, y, x + w, y + h) / al, v = Math.max(0, sum(L2, x, y, x + w, y + h) / al - l * l);
    const rim = al < w * h * 0.97 ? 0.03 : 0; // keep the outline crisp
    return { x, y, w, h, e: Math.min(w, h) < min * 2 ? 0 : (Math.sqrt(v) + rim + 0.012) * Math.pow(w * h, 0.75) };
  };
  // a heap, worst cell on top
  const heap: Cell[] = [], done: Cell[] = [];
  const push = (c: Cell) => {
    let i = heap.push(c) - 1;
    while (i && heap[(i - 1) >> 1].e < heap[i].e) {
      const p = (i - 1) >> 1;
      [heap[i], heap[p]] = [heap[p], heap[i]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0], end = heap.pop()!;
    if (heap.length) {
      heap[0] = end;
      for (let i = 0; ; ) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].e > heap[m].e) m = l;
        if (r < heap.length && heap[r].e > heap[m].e) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };
  const C = 24;
  for (let y = 0; y < H; y += C) for (let x = 0; x < W; x += C) {
    const c = make(x, y, Math.min(C, W - x), Math.min(C, H - y));
    if (c) push(c);
  }
  // some go down first, big, so nothing shows through
  const under = Math.round(n * 0.14);
  while (heap.length && heap.length + done.length < n - under) {
    const c = pop();
    if (c.e <= 0) {
      done.push(c);
      if (done.length > n) break;
      continue;
    }
    const hw = c.w >> 1, hh = c.h >> 1;
    for (const q of [make(c.x, c.y, hw, hh), make(c.x + hw, c.y, c.w - hw, hh), make(c.x, c.y + hh, hw, c.h - hh), make(c.x + hw, c.y + hh, c.w - hw, c.h - hh)]) if (q) push(q);
  }
  const out: Stroke[] = [];
  const lay = (x: number, y: number, w: number, h: number, k: number, wob: number) => {
    const al = sum(A, x, y, x + w, y + h), part = al / (w * h);
    if (part < 0.3) return;
    const z = Math.sqrt(w * h), cx = x + w / 2, cy = y + h / 2;
    let a = grain(cx, cy, Math.max(3, z * 0.9));
    if (Math.cos(a + 2.2) < 0) a += Math.PI; // all roughly up and to the left, like a cursor
    out.push({ x: cx + (Math.random() - 0.5) * z * wob, y: cy + (Math.random() - 0.5) * z * wob, s: (z / 6.6) * k * Math.min(1, part + 0.05), a: a + (Math.random() - 0.5) * 0.25, r: sum(R, x, y, x + w, y + h) / al / 255, g: sum(G, x, y, x + w, y + h) / al / 255, b: sum(B, x, y, x + w, y + h) / al / 255 });
  };
  const area = sum(A, 0, 0, W, H), gap = Math.max(4, Math.round(Math.sqrt(area / Math.max(1, under))));
  for (let y = 0, row = 0; y + gap <= H; y += gap, row++) for (let x = row & 1 ? gap >> 1 : 0; x + gap <= W; x += gap) if (sum(A, x, y, x + gap, y + gap) > gap * gap * 0.9) lay(x, y, gap, gap, 1.5, 0.15);
  const cut = out.length;
  for (const c of [...done, ...heap]) lay(c.x, c.y, c.w, c.h, 1.34, 0.3);
  const top = out.splice(cut).sort((p, q) => q.s - p.s);
  return out.concat(top).slice(0, n);
}

/**
 * A picture as a model of itself: cursors all one size, evenly laid, in a handful
 * of flat colours. Enough to know it by; nowhere near a photograph.
 */
export function blocks(img: ImageData, n: number, inks = 11): Stroke[] {
  const { width: W, height: H, data: d } = img;
  let area = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 110) area++;
  if (!area) return [];
  const gap = Math.max(3, Math.sqrt(area / Math.max(1, n)) * 1.075), out: Stroke[] = [];
  for (let y = gap / 2, row = 0; y < H; y += gap * 0.866, row ^= 1)
    for (let x = gap / 2 + (row * gap) / 2; x < W; x += gap) {
      let r = 0, g = 0, b = 0, k = 0, all = 0;
      const q = gap * 0.36, st = Math.max(1, gap / 4);
      for (let v = y - q; v <= y + q; v += st)
        for (let u = x - q; u <= x + q; u += st) {
          all++;
          const ux = u | 0, vy = v | 0;
          if (ux < 0 || vy < 0 || ux >= W || vy >= H) continue;
          const j = (vy * W + ux) * 4;
          if (d[j + 3] < 110) continue;
          r += d[j]; g += d[j + 1]; b += d[j + 2]; k++;
        }
      if (k < all * 0.42) continue;
      out.push({ x, y, s: (gap / 7.6) * 1.06, a: -2.2, r: r / k / 255, g: g / k / 255, b: b / k / 255 });
    }
  if (out.length < 12) return out.slice(0, n);
  // boil the colours down
  const of = out.length, far = (c: number[], q: Stroke) => (c[0] - q.r) ** 2 + (c[1] - q.g) ** 2 + (c[2] - q.b) ** 2;
  const C: number[][] = [];
  for (let k = 0; k < inks; k++) {
    let best = out[0], top = -1;
    for (let t = 0; t < 400; t++) {
      const q = out[(t * 7919) % of], e = Math.min(9, ...C.map((c) => far(c, q)));
      if (e > top) { top = e; best = q; }
    }
    C.push([best.r, best.g, best.b]);
  }
  const own = new Uint8Array(of);
  for (let round = 0; round < 7; round++) {
    const sum = C.map(() => [0, 0, 0, 0]);
    out.forEach((q, i) => {
      let b = 0, e = 9;
      C.forEach((c, k) => { const v = far(c, q); if (v < e) { e = v; b = k; } });
      own[i] = b;
      sum[b][0] += q.r; sum[b][1] += q.g; sum[b][2] += q.b; sum[b][3]++;
    });
    sum.forEach((v, k) => { if (v[3]) C[k] = [v[0] / v[3], v[1] / v[3], v[2] / v[3]]; });
  }
  // cleaner and lighter than life
  const ink = C.map((c) => {
    const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, up = 0.04 + Math.max(0, l + (l - 0.45) * 0.16) * 0.95;
    return c.map((v) => Math.max(0, Math.min(1, up + (v - l) * 1.5)));
  });
  out.forEach((q, i) => ([q.r, q.g, q.b] = ink[own[i]]));
  while (out.length > n) out.splice((Math.random() * out.length) | 0, 1);
  return out;
}
