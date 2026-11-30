"use client";

import { useLayoutEffect, useRef } from "react";
import { actor } from "@/lib/stage";

/**
 * The cursors build the page, by hand. Put one inside a page's <main>. For each
 * block that scrolls into view: one of them rules the guide lines, then a crew
 * hauls the pieces in from every side (headings a letter at a time, text a few
 * words at a time, pictures as tiles, snapshots whole, four to a photo), swings
 * them over and sets them down. Some land crooked and get knocked straight. Then
 * everyone wanders off whichever way they feel like. They are not all good at it:
 * some drop things, some loop the loop, one or two have a nap on the job. Blast the
 * page (see Flock) and what comes off it is fetched and put back.
 *
 * The real text is in the DOM all along (readable, findable, clickable). A CSS
 * highlight keeps whatever hasn't been set down yet invisible.
 */
type Box = { x: number; y: number; w: number; h: number };
type Piece = {
  u: Unit;
  i: number; // its place in the unit
  range: Range | null; // words
  text: string;
  face: { font: string; color: string; spacing: string } | null;
  tile: { c: number; r: number; C: number; R: number } | null; // a bit of a picture
  state: 0 | 1 | 2 | 3 | 4; // waiting, carried, set down crooked, done, knocked or dropped
  off: Box; // where it goes, from the corner of its unit
  x: number; y: number; a: number; va: number; vx: number; vy: number; // while it's in the air
  from: number; // not before this
  called: boolean; // someone is on their way for it
  set: number;
};
type Unit = { el: HTMLElement; pieces: Piece[]; left: number; plan: number; r: DOMRect; lines: { x: number; y: number; w: number }[] };
type Hand = { x: number; y: number; vx: number; vy: number; a: number; p: Piece | null; wait: number; knock: number; home: boolean; bend: number; pace: number; out: number; tag: string; nap: number; seat: Piece | null; loop: boolean };
type Snap = { el: HTMLElement; x: number; y: number; vx: number; vy: number; a: number; va: number; at: number; set: number; hands: { x: number; y: number; a: number; vx: number; vy: number; free: number }[]; w: number; h: number };

const WORDS = "h1, h2, h3, p, li, dt, dd, figcaption";
const TAGS = ["first day", "intern", "on my break", "measure twice", "union rules", "who ordered this", "trust me", "left a bit", "heavy", "I do windows too", "boss", "lost", "volunteer", "overtime", "does this go here"];

export default function Builder() {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    const main = canvas?.closest("main");
    const root = document.documentElement;
    if (!canvas || !g || !main || !("highlights" in CSS) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      delete root.dataset.build;
      return;
    }
    const units = new Map<Element, Unit>();
    const ink = new Highlight();
    CSS.highlights.set("unbuilt", ink);

    /** Cut a block of text into things a cursor could carry. */
    const chop = (el: HTMLElement, big: boolean): { range: Range; text: string }[] => {
      const out: { range: Range; text: string }[] = [];
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const t = walk.currentNode as Text, s = t.data;
        const bits = big ? [...s.matchAll(/\S/g)] : [...s.matchAll(/\S+(?:\s+\S+){0,2}/g)];
        for (const m of bits) {
          // a long run is cut where the line breaks, so each piece is one straight thing
          const r = document.createRange();
          r.setStart(t, m.index);
          r.setEnd(t, m.index + m[0].length);
          out.push({ range: r, text: m[0] });
        }
      }
      return out;
    };
    main.querySelectorAll<HTMLElement>(WORDS).forEach((el) => {
      if (el.closest(".srOnly, [data-still]") || el.querySelector(WORDS) || !el.textContent?.trim()) return;
      const big = /^H[12]$/.test(el.tagName) || el.hasAttribute("data-letters");
      const u: Unit = { el, pieces: [], left: 0, plan: 0, r: el.getBoundingClientRect(), lines: [] };
      u.pieces = chop(el, big).map((q, i) => ({ u, i, ...q, face: null, tile: null, state: 0 as const, off: { x: 0, y: 0, w: 0, h: 0 }, x: 0, y: 0, a: 0, va: 0, vx: 0, vy: 0, from: 0, called: false, set: 0 }));
      u.left = u.pieces.length;
      u.pieces.forEach((p) => ink.add(p.range!));
      el.dataset.b = "";
      units.set(el, u);
    });
    main.querySelectorAll<HTMLImageElement>("img").forEach((el) => {
      if (el.closest(".portrait, [data-still], [data-whole]")) return;
      el.style.opacity = "0";
      units.set(el, { el, pieces: [], left: 0, plan: 0, r: el.getBoundingClientRect(), lines: [] });
    });
    const wholes = [...main.querySelectorAll<HTMLElement>("[data-whole]")];
    wholes.forEach((el) => (el.style.visibility = "hidden"));
    delete root.dataset.build;

    let vw = 0, vh = 0, dpr = 1, raf = 0, last = 0, MAX = 40;
    const size = () => {
      vw = innerWidth;
      vh = innerHeight;
      dpr = Math.min(devicePixelRatio || 1, 2);
      MAX = vw < 700 ? 34 : 84;
      canvas.width = vw * dpr;
      canvas.height = vh * dpr;
    };
    size();

    const site: Unit[] = []; // being worked on
    const jobs: Piece[] = []; // waiting to be fetched
    const loose: Piece[] = []; // in the air or crooked
    const crew: Hand[] = [];
    const snaps: Snap[] = [];
    let tags = 2 + Math.floor(Math.random() * 3), naps = Math.random() < 0.75 ? 1 : 0, slips = 3;
    const pile = [...TAGS].sort(() => Math.random() - 0.5);
    const mouse = { x: -999, y: -999 };
    const photos = new Map<HTMLImageElement, ImageBitmap | null>();

    const finish = (u: Unit) => {
      if (!units.delete(u.el)) return;
      io.unobserve(u.el);
      u.pieces.forEach((p) => {
        if (p.range) ink.delete(p.range);
        p.state = 3;
      });
      u.el.style.opacity = "";
      delete u.el.dataset.b;
      const i = site.indexOf(u);
      if (i >= 0) site.splice(i, 1);
    };
    const io = new IntersectionObserver(
      (list) => {
        const now = performance.now();
        const fresh = list.filter((e) => e.isIntersecting && units.has(e.target) && !site.includes(units.get(e.target)!)).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
        fresh.forEach((e, k) => {
          const u = units.get(e.target)!;
          start(u, now + k * 70);
        });
        for (const e of list) {
          const u = units.get(e.target);
          if (u && !e.isIntersecting && e.boundingClientRect.bottom < 0) finish(u); // gone past it
        }
        if (!raf && site.length) {
          last = now;
          raf = requestAnimationFrame(tick);
        }
      },
      { rootMargin: "0px 0px -5% 0px" },
    );

    /** Somewhere just out of sight, in any direction. */
    const edge = (x: number, y: number) => {
      const q = Math.random() * 6.283, c = Math.cos(q), d = Math.sin(q);
      const far = Math.min(c > 0 ? (vw + 60 - x) / c : c < 0 ? (-60 - x) / c : 1e9, d > 0 ? (vh + 60 - y) / d : d < 0 ? (-60 - y) / d : 1e9);
      return { x: x + c * far, y: y + d * far };
    };
    const snapIo = new IntersectionObserver((list) => {
      const now = performance.now();
      for (const e of list) {
        const el = e.target as HTMLElement;
        if (!e.isIntersecting) continue;
        snapIo.unobserve(el);
        const w = el.offsetWidth, h = el.offsetHeight, r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2, from = edge(cx, cy);
        const x = from.x + Math.sign(from.x - cx) * w * 0.7, y = from.y + Math.sign(from.y - cy) * h * 0.7;
        snaps.push({ el, w, h, x: x - cx, y: y - cy, vx: 0, vy: 0, a: (Math.random() - 0.5) * 0.7, va: 0, at: now + snaps.length * 450, set: 0, hands: [0, 1, 2, 3].map(() => ({ x: 0, y: 0, a: 0, vx: 0, vy: 0, free: 0 })) });
      }
      if (!raf && snaps.length) {
        last = now;
        raf = requestAnimationFrame(tick);
      }
    }, { rootMargin: "0px 0px -12% 0px" });
    function prep(u: Unit) {
      // a line can hold several faces (a name, then a date), so ask each piece
      const faces = new Map<Element, Piece["face"]>();
      for (const p of u.pieces) {
        const q = p.range?.startContainer.parentElement;
        if (!q) continue;
        if (!faces.has(q)) {
          const c = getComputedStyle(q);
          faces.set(q, { font: `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`, color: c.color, spacing: c.letterSpacing === "normal" ? "0px" : c.letterSpacing });
        }
        p.face = faces.get(q)!;
      }
      // nothing may straddle a line break: cut those into single words
      u.pieces = u.pieces.flatMap((p) => {
        const list = p.range ? [...p.range.getClientRects()] : [];
        if (list.length < 2 || list.every((q) => Math.abs(q.top - list[0].top) < 4)) return [p];
        const t = p.range!.startContainer as Text, at = p.range!.startOffset;
        ink.delete(p.range!);
        return [...p.text.matchAll(/\S+/g)].map((m) => {
          const range = document.createRange();
          range.setStart(t, at + m.index);
          range.setEnd(t, at + m.index + m[0].length);
          ink.add(range);
          return { ...p, off: { ...p.off }, range, text: m[0] };
        });
      });
    }
    function start(u: Unit, now: number) {
      if (u.el instanceof HTMLImageElement) {
        const img = u.el;
        // the picture itself, at its real size: an <img> with a srcset lies about that
        if (!photos.has(img)) {
          photos.set(img, null);
          img.decode().then(() => createImageBitmap(img)).then((b) => photos.set(img, b)).catch(() => finish(u));
        }
        const r = u.el.getBoundingClientRect();
        const C = Math.max(2, Math.min(7, Math.round(r.width / 150))), R = Math.max(2, Math.min(5, Math.round(r.height / 130)));
        for (let i = 0; i < C * R; i++) u.pieces.push({ u, i, range: null, text: "", face: null, tile: { c: i % C, r: Math.floor(i / C), C, R }, state: 0, off: { x: 0, y: 0, w: 0, h: 0 }, x: 0, y: 0, a: 0, va: 0, vx: 0, vy: 0, from: 0, called: false, set: 0 });
        u.left = u.pieces.length;
        // bottom row first, the way you'd lay bricks
        u.pieces.sort((a, b) => b.tile!.r - a.tile!.r || a.tile!.c - b.tile!.c);
      }
      prep(u);
      u.left = u.pieces.length;
      survey(u);
      u.plan = now;
      site.push(u);
      jobs.push(...u.pieces);
    }
    const place = (p: Piece): Box => ({ x: p.u.r.left + p.off.x, y: p.u.r.top + p.off.y, w: p.off.w, h: p.off.h });
    /** Where everything in a unit goes. Read once, not every frame. */
    function survey(u: Unit) {
      u.r = u.el.getBoundingClientRect();
      u.lines = [];
      for (const p of u.pieces) {
        if (p.tile) {
          const w = u.r.width / p.tile.C, h = u.r.height / p.tile.R;
          p.off = { x: p.tile.c * w, y: p.tile.r * h, w, h };
          continue;
        }
        const r = p.range!.getClientRects()[0];
        if (!r) continue;
        p.off = { x: r.left - u.r.left, y: r.top - u.r.top, w: r.width, h: r.height };
        const y = p.off.y + p.off.h * 0.84, l = u.lines.find((q) => Math.abs(q.y - y) < 5);
        if (l) l.w = Math.max(l.w, p.off.x + p.off.w - l.x);
        else u.lines.push({ x: p.off.x, y, w: p.off.w });
      }
    }
    const paint = (p: Piece, b: Box) => {
      g.save();
      g.translate(p.x + b.w / 2, p.y + b.h / 2);
      g.rotate(p.a);
      // set down with a bit of weight
      const since = p.state === 2 ? performance.now() - p.set : 0;
      const k = p.state === 1 ? 1.04 : 1 + Math.exp(-since / 70) * 0.06;
      g.scale(k, k);
      if (p.tile) {
        const img = p.u.el as HTMLImageElement, bm = photos.get(img);
        if (bm) {
          // the same crop object-fit: cover would make
          const r = p.u.r, cover = getComputedStyle(img).objectFit === "cover";
          const z = cover ? Math.max(r.width / bm.width, r.height / bm.height) : 0;
          const sw = z ? r.width / z : bm.width, sh = z ? r.height / z : bm.height;
          const ox = (bm.width - sw) / 2, oy = (bm.height - sh) / 2;
          if (p.state === 1) {
            g.shadowColor = "rgba(20, 35, 60, 0.28)";
            g.shadowBlur = 16 * dpr;
            g.shadowOffsetY = 8 * dpr;
          }
          g.drawImage(bm, ox + (p.tile.c / p.tile.C) * sw, oy + (p.tile.r / p.tile.R) * sh, sw / p.tile.C, sh / p.tile.R, -b.w / 2, -b.h / 2, b.w + 0.6, b.h + 0.6);
        }
      } else {
        const st = p.face!;
        g.font = st.font;
        g.fillStyle = st.color;
        if ("letterSpacing" in g) g.letterSpacing = st.spacing;
        g.textBaseline = "alphabetic";
        const m = g.measureText(p.text);
        const base = (b.h - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
        g.fillText(p.text, -b.w / 2, -b.h / 2 + base);
      }
      g.restore();
    };
    const give = (h: Hand, p: Piece) => {
      const b = place(p);
      // in from anywhere
      if (h.home) {
        const e = edge(b.x + b.w / 2, b.y + b.h / 2);
        h.x = e.x;
        h.y = e.y;
        h.vx = h.vy = 0;
      }
      h.bend = (Math.random() - 0.5) * 1.5;
      h.pace = 0.75 + Math.random() * 0.5;
      h.p = p;
      h.home = false;
      h.seat = null;
      h.nap = 0;
      h.loop = Math.random() < 0.14;
      h.tag = tags > 0 && Math.random() < 0.05 && tags-- ? pile.pop() ?? "" : "";
      if (p.state === 4) return; // it's lying about somewhere; go and get it
      p.state = 1;
      p.x = h.x - b.w / 2;
      p.y = h.y;
      p.a = (Math.random() - 0.5) * 0.5;
      loose.push(p);
    };

    const tick = (now: number) => {
      const dt = Math.min(2.4, (now - last) / 16.67);
      last = now;
      const hue = getComputedStyle(root).getPropertyValue("--hue");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, vw, vh);

      // ── the plan: guide lines, ruled before anything is carried ──
      for (let i = site.length - 1; i >= 0; i--) {
        const u = site[i], r = (u.r = u.el.getBoundingClientRect());
        if (!u.el.isConnected || r.bottom < -40) {
          finish(u);
          continue;
        }
        if (now < u.plan) continue;
        const p = Math.min(1, (now - u.plan) / 800), e = 1 - (1 - p) ** 3;
        g.strokeStyle = g.fillStyle = hue;
        if (u.el instanceof HTMLImageElement) {
          const done = 1 - u.left / Math.max(1, u.pieces.length);
          g.globalAlpha = 1 - done * 0.5;
          g.lineWidth = 1.5;
          g.setLineDash([5, 5]);
          g.strokeRect(r.left, r.top, r.width * e, r.height * e);
          const t = u.pieces[0]?.tile;
          if (t && p === 1 && done < 1) {
            g.globalAlpha = 0.28;
            g.beginPath();
            for (let c = 1; c < t.C; c++) { g.moveTo(r.left + (c / t.C) * r.width, r.top); g.lineTo(r.left + (c / t.C) * r.width, r.bottom); }
            for (let q = 1; q < t.R; q++) { g.moveTo(r.left, r.top + (q / t.R) * r.height); g.lineTo(r.right, r.top + (q / t.R) * r.height); }
            g.stroke();
          }
          g.setLineDash([]);
          g.globalAlpha = 1;
          if (p < 1) pointer(r.left + r.width * e, r.top + r.height * e, hue, 1.15);
        } else {
          g.globalAlpha = 0.32 * (u.left / Math.max(1, u.pieces.length));
          g.lineWidth = 1;
          g.beginPath();
          for (const l of u.lines) {
            g.moveTo(r.left + l.x, r.top + l.y);
            g.lineTo(r.left + l.x + l.w * e, r.top + l.y);
          }
          g.stroke();
          const l = u.lines[0], pen = l && { x: r.left + l.x + l.w * e, y: r.top + l.y };
          g.globalAlpha = 1;
          if (p < 1 && pen) pointer(pen.x, pen.y, hue, 1);
        }
      }

      // ── fetch ──
      for (let k = 0; k < jobs.length && crew.filter((h) => !h.home).length < MAX; ) {
        const p = jobs[k], b = place(p);
        if ((p.state !== 0 && p.state !== 4) || !units.has(p.u.el)) { jobs.splice(k, 1); continue; }
        if (b.y > vh + 40) { k++; continue; } // not in sight yet
        if (!p.state && now < p.u.plan + 480) { k++; continue; }
        if (p.tile && !photos.get(p.u.el as HTMLImageElement)) { k++; continue; }
        jobs.splice(k, 1);
        const free = crew.find((h) => h.home) ?? crew[crew.push({ x: 0, y: 0, vx: 0, vy: 0, a: 0, p: null, wait: 0, knock: 0, home: true, bend: 0, pace: 1, out: 0, tag: "", nap: 0, seat: null, loop: false }) - 1];
        give(free, p);
        if (crew.filter((h) => !h.home && now - h.wait < 30).length > 3) break;
      }

      // ── carry ──
      for (const h of crew) {
        if (h.home) continue;
        const p = h.p;
        if (p) {
          if (p.state === 4) {
            // over to where it landed
            const b = place(p), gx = p.x + Math.min(b.w * 0.5, 40), gy = p.y + b.h * 0.62, dx = gx - h.x, dy = gy - h.y, d = Math.hypot(dx, dy) || 1, top = Math.min(11, 2 + d * 0.05) * h.pace;
            h.vx += ((dx / d) * top - h.vx) * 0.12 * dt;
            h.vy += ((dy / d) * top - h.vy) * 0.12 * dt;
            h.x += h.vx * dt;
            h.y += h.vy * dt;
            if (d < 9) { p.state = 1; p.called = false; p.va = 0; h.tag = ""; }
            continue;
          }
          if (p.state !== 1) { h.p = null; continue; }
          const b = place(p);
          // held by its corner
          const gx = b.x + Math.min(b.w * 0.5, 40), gy = b.y + b.h * 0.62;
          const dx = gx - h.x, dy = gy - h.y, d = Math.hypot(dx, dy);
          const top = Math.min(9.5, 1.8 + d * 0.028) * h.pace;
          // round in a curve, and straighten up at the end
          const q = Math.atan2(dy, dx) + h.bend * Math.min(1, d / 420);
          h.vx += (Math.cos(q) * top - h.vx) * 0.07 * dt;
          h.vy += (Math.sin(q) * top - h.vy) * 0.07 * dt;
          h.x += h.vx * dt;
          h.y += h.vy * dt;
          // it swings behind the hand
          p.va += (-p.a * 0.05 - h.vx * 0.0014) * dt;
          p.va *= 0.9;
          p.a += p.va * dt;
          p.x = h.x - Math.min(b.w * 0.5, 40);
          p.y = h.y - b.h * 0.62;
          if (slips > 0 && !p.tile && d > 190 && Math.random() < 0.0012 * dt) {
            // butterfingers
            slips--;
            p.state = 4;
            p.vx = h.vx * 0.7;
            p.vy = -3;
            p.va = 0.12;
            p.from = now;
            p.called = true;
            h.tag = "oops";
            h.wait = now + 700;
            h.vx = h.vy = 0;
            h.knock = 0;
            jobs.unshift(p);
            h.p = null;
            h.out = Math.random() * 6.283;
            continue;
          }
          if (d < 5) {
            p.x = b.x;
            p.y = b.y;
            p.set = now;
            p.state = 2;
            // one in nine goes down crooked
            p.a = Math.random() < 0.11 ? (Math.random() < 0.5 ? -1 : 1) * (p.tile ? 0.07 : 0.16) : 0;
            h.p = null;
            h.knock = p.a ? 1 : 0;
            h.wait = now + (p.a ? 460 : 180);
            h.vx *= -0.15;
            h.vy = -1.2;
            h.out = Math.random() * 6.283;
            if (naps > 0 && !p.a && !p.tile && b.y > 120 && Math.random() < 0.06) {
              naps--;
              h.seat = p;
              h.nap = now + 6500;
              h.tag = "";
            }
          }
        } else if (h.seat) {
          // forty winks, until you come near
          const r = h.seat.u.el.getBoundingClientRect(), X = r.left + h.seat.off.x + h.seat.off.w / 2 - 4, Y = r.top + h.seat.off.y - 6;
          h.vx = (X - h.x) * 0.12;
          h.vy = (Y - h.y) * 0.12;
          h.x += h.vx * dt;
          h.y += h.vy * dt;
          const woke = Math.hypot(mouse.x - h.x, mouse.y - h.y) < 80;
          if (woke || now > h.nap) {
            h.tag = woke ? "I wasn't asleep" : "";
            h.seat = null;
            h.vy = woke ? -9 : -2;
            h.wait = now + 240;
            h.out = -Math.PI / 2 + (Math.random() - 0.5) * 2;
            if (woke) h.pace = 1.6;
          }
        } else if (now < h.wait) {
          h.x += h.vx * dt;
          h.y += h.vy * dt;
          h.vx *= 0.8;
          h.vy *= 0.8;
        } else {
          if (h.knock) {
            h.knock = 0;
            h.vx = 5;
            h.vy = 2;
            h.wait = now + 140;
            continue;
          }
          // off, whichever way it fancies, in no hurry
          const gone = now - h.wait;
          const turn = h.loop && gone > 260 && gone < 1300 ? h.out + ((gone - 260) / 1040) * 6.283 * 2 : h.out + Math.sin(now * 0.0016 + h.bend * 9) * 0.5;
          h.vx += (Math.cos(turn) * 6.2 * h.pace - h.vx) * 0.045 * dt;
          h.vy += (Math.sin(turn) * 6.2 * h.pace - h.vy) * 0.045 * dt;
          h.x += h.vx * dt;
          h.y += h.vy * dt;
          if (h.x < -40 || h.x > vw + 40 || h.y < -40 || h.y > vh + 40) h.home = true;
        }
      }

      // ── whole photos, four hands to each ──
      for (let i = snaps.length - 1; i >= 0; i--) {
        const q = snaps[i];
        if (!q.el.isConnected) { snaps.splice(i, 1); continue; }
        if (now < q.at || !(q.el.querySelector("img")?.complete ?? true)) continue;
        q.el.style.visibility = "";
        const d = Math.hypot(q.x, q.y);
        if (!q.set) {
          const top = Math.min(7.5, 0.7 + d * 0.022);
          q.vx += ((-q.x / (d || 1)) * top - q.vx) * 0.05 * dt;
          q.vy += ((-q.y / (d || 1)) * top + Math.sin(now * 0.004 + i) * 0.5 * Math.min(1, d / 200) - q.vy) * 0.05 * dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.va = (q.va + (-q.a * 0.02 + q.vx * 0.0004) * dt) * 0.95;
          q.a += q.va * dt;
          if (d < 1.6) q.set = now;
        } else {
          q.x *= 0.8;
          q.y *= 0.8;
          q.a *= 0.93;
        }
        const up = q.set ? Math.max(0, 1 - (now - q.set) / 500) : 1;
        q.el.style.transform = `translate(${q.x.toFixed(2)}px, ${q.y.toFixed(2)}px) rotate(${q.a.toFixed(4)}rad) scale(${(1 + up * 0.045).toFixed(4)})`;
        const r = q.el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const lie = q.a + (parseFloat(getComputedStyle(q.el).rotate) || 0) * 0.01745, c = Math.cos(lie), n2 = Math.sin(lie);
        q.hands.forEach((h, k) => {
          const sx = (k & 1 ? 1 : -1) * (q.w / 2 - 10), sy = (k & 2 ? 1 : -1) * (q.h / 2 - 12);
          if (!q.set || now - q.set < 260 + k * 160) {
            h.x = cx + sx * c - sy * n2;
            h.y = cy + sx * n2 + sy * c;
            h.free = Math.random() * 6.283;
          } else {
            h.vx += (Math.cos(h.free) * 6 - h.vx) * 0.04 * dt;
            h.vy += (Math.sin(h.free) * 6 - h.vy) * 0.04 * dt;
            h.x += h.vx * dt;
            h.y += h.vy * dt;
          }
          pointer(h.x, h.y, hue, 1.3, Math.max(-0.4, Math.min(0.4, (q.set ? h.vx : q.vx) * 0.02)));
        });
        if (q.set && now - q.set > 600) q.el.style.transform = "";
        if (q.set && q.hands.every((h) => h.x < -40 || h.x > vw + 40 || h.y < -40 || h.y > vh + 40)) snaps.splice(i, 1);
      }

      // ── what's down, and what's in the air ──
      for (let i = loose.length - 1; i >= 0; i--) {
        const p = loose[i];
        if (p.state === 4 && units.has(p.u.el)) {
          if (now < p.from) { const b = place(p); p.x = b.x; p.y = b.y; continue; }
          const floor = vh - 10 - p.off.h;
          p.vy += 0.5 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.a += p.va * dt;
          if (p.y > floor) { p.y = floor; p.vy *= -0.4; p.vx *= 0.7; p.va *= 0.6; }
          if (p.x < 4 || p.x > vw - 4 - p.off.w) { p.vx *= -0.7; p.x = Math.max(4, Math.min(vw - 4 - p.off.w, p.x)); }
          if (p.y < 4) { p.y = 4; p.vy = Math.abs(p.vy) * 0.5; }
          if (!p.called && now - p.from > 1000 && p.y > floor - 2 && Math.abs(p.vy) < 2.5) { p.called = true; jobs.push(p); }
          continue;
        }
        if (p.state === 3) { loose.splice(i, 1); continue; }
        const b = place(p);
        if (p.state === 2) {
          p.x = b.x;
          p.y = b.y;
          const since = now - p.set;
          if (p.a && since > 600) p.a *= 0.6 ** dt; // knocked straight
          if (since > (p.a ? 800 : 150) && Math.abs(p.a) < 0.004 && !p.tile) {
            p.state = 3;
            ink.delete(p.range!);
            loose.splice(i, 1);
            if (--p.u.left <= 0) finish(p.u);
            continue;
          }
          if (p.tile && p.a && Math.abs(p.a) < 0.004) p.a = 0;
        }
      }
      for (const u of [...site]) {
        // a picture becomes itself once every tile is down and straight
        if (!(u.el instanceof HTMLImageElement) || !u.pieces.length) continue;
        u.left = u.pieces.filter((p) => p.state !== 2).length;
        if (!u.left && u.pieces.every((p) => !p.a && now - p.set > 160)) finish(u);
      }
      for (const p of loose) if (p.state === 2 && units.has(p.u.el)) paint(p, place(p));
      for (const p of loose) if (p.state === 1 || p.state === 4) paint(p, place(p));
      for (const h of crew) {
        if (h.home) continue;
        actor(g, h.x, h.y, hue, h.p?.tile ? 1.25 : 1.05, h.seat ? 1.15 + Math.sin(now * 0.002) * 0.06 : Math.max(-0.5, Math.min(0.5, h.vx * 0.02)), h.tag);
        if (h.seat && now < h.nap - 400) {
          g.fillStyle = hue;
          for (let k = 0; k < 3; k++) {
            const f = (now * 0.0005 + k / 3) % 1;
            g.globalAlpha = Math.sin(f * Math.PI);
            g.font = `800 ${9 + f * 8}px ${getComputedStyle(root).getPropertyValue("--display")}`;
            g.fillText("z", h.x + 12 + f * 16, h.y - 4 - f * 30);
          }
          g.globalAlpha = 1;
        }
      }

      raf = site.length || snaps.length || crew.some((h) => !h.home) ? requestAnimationFrame(tick) : 0;
      if (!raf) g.clearRect(0, 0, vw, vh);
    };
    const pointer = (x: number, y: number, hue: string, k: number, a = 0) => actor(g, x, y, hue, k, a);

    units.forEach((u) => io.observe(u.el));
    wholes.forEach((el) => snapIo.observe(el));
    // blown off the page: it flies, it lands, and somebody has to put it back
    const onBlast = (e: Event) => {
      const { x, y } = (e as CustomEvent<{ x: number; y: number }>).detail, now = performance.now(), R = 290;
      let left = 150;
      for (const el of main.querySelectorAll<HTMLElement>(WORDS)) {
        if (units.has(el) || left <= 0 || el.closest(".srOnly, [data-still]") || el.querySelector(WORDS) || !el.textContent?.trim()) continue;
        const r = el.getBoundingClientRect(), far = Math.hypot(Math.max(r.left, Math.min(x, r.right)) - x, Math.max(r.top, Math.min(y, r.bottom)) - y);
        if (!r.width || far > R || r.bottom < 0 || r.top > vh || getComputedStyle(el).visibility === "hidden") continue;
        const big = /^H[12]$/.test(el.tagName) || el.hasAttribute("data-letters");
        const u: Unit = { el, pieces: [], left: 0, plan: now - 1e5, r, lines: [] };
        u.pieces = chop(el, big).map((q, i) => ({ u, i, ...q, face: null, tile: null, state: 4 as const, off: { x: 0, y: 0, w: 0, h: 0 }, x: 0, y: 0, a: 0, va: 0, vx: 0, vy: 0, from: 0, called: false, set: 0 }));
        prep(u);
        survey(u);
        u.pieces = u.pieces.filter((p) => {
          const b = place(p), dx = b.x + b.w / 2 - x, dy = b.y + b.h / 2 - y, d = Math.hypot(dx, dy) || 1;
          if (d > R || !b.w || left-- <= 0) { ink.delete(p.range!); return false; }
          const f = 1 - d / (R * 1.15), v = 4 + f * (7 + Math.random() * 15), q = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.8;
          p.x = b.x;
          p.y = b.y;
          p.vx = Math.cos(q) * v;
          p.vy = Math.sin(q) * v - 5;
          p.va = (Math.random() - 0.5) * 0.36;
          p.from = now + (d / 1500) * 1000;
          ink.add(p.range!);
          return true;
        });
        if (!u.pieces.length) continue;
        u.left = u.pieces.length;
        el.dataset.b = "";
        units.set(el, u);
        site.push(u);
        loose.push(...u.pieces);
      }
      if (!raf && site.length) {
        last = now;
        raf = requestAnimationFrame(tick);
      }
    };
    const onMouse = (e: PointerEvent) => { mouse.x = e.clientX; mouse.y = e.clientY; };
    addEventListener("flock:blast", onBlast);
    addEventListener("pointermove", onMouse, { passive: true });
    // keyboard users don't wait for the builders
    const onFocus = (e: FocusEvent) => {
      const el = e.target instanceof Element ? e.target.closest("[data-b]") : null;
      const u = el && units.get(el);
      if (u) finish(u);
    };
    const onResize = () => {
      size();
      site.forEach(survey);
    };
    addEventListener("resize", onResize);
    main.addEventListener("focusin", onFocus);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      snapIo.disconnect();
      wholes.forEach((el) => { el.style.visibility = el.style.transform = ""; });
      photos.forEach((b) => b?.close());
      removeEventListener("resize", onResize);
      removeEventListener("flock:blast", onBlast);
      removeEventListener("pointermove", onMouse);
      main.removeEventListener("focusin", onFocus);
      [...units.values()].forEach(finish);
      CSS.highlights.delete("unbuilt");
    };
  }, []);

  return (
    <>
      {/* here, not in globals.css: the build's CSS parser doesn't know it yet */}
      <style>{"@media screen { ::highlight(unbuilt) { color: transparent } }"}</style>
      <canvas ref={ref} className="builder" aria-hidden />
    </>
  );
}
