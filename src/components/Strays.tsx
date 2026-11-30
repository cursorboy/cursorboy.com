"use client";

import { useEffect, useRef } from "react";
import { actor, label, pink, sheet } from "@/lib/stage";

/**
 * The ones who aren't working. Now and then one of them crosses the page on its
 * own business; most of them mind being poked. Also what pink says, and a few
 * things that only happen if you do something odd.
 */
type Stray = { draw: (g: CanvasRenderingContext2D, t: number) => boolean; poke?: (x: number, y: number, t: number) => void };
const HUES = ["#6a3fb0", "#0a7a4b", "#b01e2e", "#0b6b7d", "#a0148f", "#1f2f6b"];
const any = <T,>(l: T[]) => l[(Math.random() * l.length) | 0];
const pics = new Map<string, HTMLImageElement>();
const pic = (n: string) => {
  if (!pics.has(n)) {
    const i = new Image();
    i.src = `/cut/${n}.webp`;
    pics.set(n, i);
  }
  return pics.get(n)!;
};

export default function Strays() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let list: Stray[] = [], raf = 0, timer = 0, speech = { text: "", until: 0 };
    const m = { x: -999, y: -999, at: 0 };
    const busy = () => document.hidden || calm.matches || !!document.querySelector("dialog[open], .home[data-game]");

    const frame = (t: number) => {
      const g = sheet(canvas);
      g.clearRect(0, 0, innerWidth, innerHeight);
      list = list.filter((q) => q.draw(g, t));
      if (t < speech.until && pink.on) label(g, pink.x + 16, pink.y - 34, "#d81e5b", speech.text);
      raf = list.length || t < speech.until ? requestAnimationFrame(frame) : 0;
      canvas.style.display = raf ? "block" : "none";
    };
    const go = (q?: Stray) => {
      if (q) list.push(q);
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const img = (g: CanvasRenderingContext2D, n: string, x: number, y: number, w: number, a = 0, flip = false) => {
      const i = pic(n);
      if (!i.complete || !i.naturalWidth) return 0;
      const h = (w * i.naturalHeight) / i.naturalWidth;
      g.save();
      g.translate(x, y);
      g.rotate(a);
      if (flip) g.scale(-1, 1);
      g.drawImage(i, -w / 2, -h, w, h); // stands on y
      g.restore();
      return h;
    };
    /** Knocked off: up, over, and out of the bottom. */
    const tumble = (x: number, y: number, hue: string, tag: string): Stray => {
      const t0 = performance.now(), vx = (Math.random() - 0.5) * 7;
      return {
        draw: (g, t) => {
          const f = (t - t0) / 16.67, Y = y - 10 * f + 0.28 * f * f;
          actor(g, x + vx * f, Y, hue, 1.7, f * 0.16, tag);
          return Y < innerHeight + 60;
        },
      };
    };
    const bits = (x: number, y: number, hue: string): Stray => {
      const t0 = performance.now(), l = Array.from({ length: 16 }, () => ({ a: Math.random() * 6.28, v: 2 + Math.random() * 6 }));
      return {
        draw: (g, t) => {
          const f = (t - t0) / 16.67;
          l.forEach((q) => actor(g, x + Math.cos(q.a) * q.v * f, y + Math.sin(q.a) * q.v * f + 0.1 * f * f, hue, Math.max(0, 0.7 - f * 0.018), q.a + f * 0.2));
          return f < 38;
        },
      };
    };

    const acts: (() => Stray)[] = [
      // skateboard, with one kickflip
      () => {
        const t0 = performance.now(), hue = any(HUES), d = Math.random() < 0.5 ? 1 : -1, jump = 0.35 + Math.random() * 0.3;
        let off = false;
        const at = (t: number) => {
          const u = (t - t0) / 5200, W = innerWidth + 260, j = (u - jump) / 0.13, up = j > 0 && j < 1 ? Math.sin(j * Math.PI) : 0;
          return { u, x: (d > 0 ? -130 : innerWidth + 130) + d * W * u, y: innerHeight - 14, up, j };
        };
        return {
          draw: (g, t) => {
            const q = at(t);
            g.save();
            g.translate(q.x, q.y - q.up * 70 - 18);
            if (q.up) g.rotate(q.j * 6.283 * d);
            img(g, "skateboard", 0, 18, 118, 0, d < 0);
            g.restore();
            if (!off) actor(g, q.x - 8, q.y - 74 - q.up * 96, hue, 1.9, d * 0.14 - q.up * 0.4 * d, q.j > 1.1 && q.j < 4 ? "stuck it" : "");
            return q.u < 1;
          },
          poke: (x, y, t) => {
            const q = at(t);
            if (off || Math.hypot(x - q.x, y - (q.y - 50)) > 70) return;
            off = true;
            go(tumble(q.x, q.y - 74, hue, "hey"));
          },
        };
      },
      // the slowest ride there is
      () => {
        const t0 = performance.now(), hue = any(HUES);
        let off = false;
        const at = (t: number) => ({ u: (t - t0) / 24000, x: -70 + (innerWidth + 140) * ((t - t0) / 24000) });
        return {
          draw: (g, t) => {
            const q = at(t), squash = Math.sin(t * 0.006);
            const h = img(g, "snail", q.x, innerHeight - 4, 92 + squash * 5);
            const say2 = q.u > 0.3 && q.u < 0.36 ? "faster" : q.u > 0.5 && q.u < 0.57 ? "are we there yet" : q.u > 0.8 && q.u < 0.86 ? "I could walk" : "";
            if (!off) actor(g, q.x - 18, innerHeight - h - 16, hue, 1.4, Math.sin(t * 0.004) * 0.1, say2);
            return q.u < 1;
          },
          poke: (x, y, t) => {
            const q = at(t);
            if (off || Math.abs(x - q.x) > 60 || y < innerHeight - 110) return;
            off = true;
            go(tumble(q.x, innerHeight - 70, hue, "whoa"));
          },
        };
      },
      // up, up, and (if you like) down
      () => {
        const t0 = performance.now(), hue = any(HUES), x0 = innerWidth * (0.12 + Math.random() * 0.76);
        let popped = false;
        const at = (t: number) => { const s = t - t0; return { x: x0 + Math.sin(s * 0.0011) * 46, y: innerHeight + 190 - s * 0.075, a: Math.sin(s * 0.0011 + 1) * 0.12 }; };
        return {
          draw: (g, t) => {
            const q = at(t);
            if (popped) return false;
            const h = img(g, "balloon", q.x, q.y, 92, q.a);
            actor(g, q.x - 6, q.y - 6, hue, 1.5, Math.sin(t * 0.005) * 0.35, q.y < innerHeight * 0.45 && q.y > innerHeight * 0.36 ? "nice view" : "");
            return q.y - h > -160 || q.y > -40;
          },
          poke: (x, y, t) => {
            const q = at(t);
            if (popped || Math.abs(x - q.x) > 60 || y > q.y + 40 || y < q.y - 190) return;
            popped = true;
            go(bits(q.x, q.y - 110, any(HUES)));
            go(tumble(q.x, q.y, hue, "aaaaa"));
          },
        };
      },
      // single file
      () => {
        const t0 = performance.now(), hue = any(HUES), d = Math.random() < 0.5 ? 1 : -1;
        const hop = Array(7).fill(0) as number[];
        const at = (t: number, k: number) => { const s = t - t0 - k * 620; return { x: (d > 0 ? -60 : innerWidth + 60) + d * s * 0.11, y: innerHeight - 8 - Math.abs(Math.sin(s * 0.007)) * 9 - Math.max(0, Math.sin(Math.min(1, Math.max(0, (t - hop[k]) / 600)) * Math.PI)) * 90 * (hop[k] ? 1 : 0) }; };
        return {
          draw: (g, t) => {
            const a = at(t, 0);
            actor(g, a.x + d * 70, a.y - 40, hue, 1.7, d * 0.12, t - t0 > 2600 && t - t0 < 4600 ? "single file" : "");
            for (let k = 0; k < 5; k++) { const q = at(t, k); img(g, "rubber-duck", q.x, q.y, k ? 34 : 62, Math.sin(t * 0.007 + k) * 0.1, d < 0); }
            const z = at(t, 5);
            return d > 0 ? z.x < innerWidth + 60 : z.x > -60;
          },
          poke: (x, y, t) => { for (let k = 0; k < 5; k++) { const q = at(t, k); if (Math.hypot(x - q.x, y - q.y + 18) < 40) hop[k] = t; } },
        };
      },
      // the couch
      () => {
        const t0 = performance.now(), h1 = any(HUES), h2 = any(HUES.filter((q) => q !== h1));
        return {
          draw: (g, t) => {
            const u = (t - t0) / 13000, stop = u > 0.42 && u < 0.66, p = u < 0.42 ? u : u < 0.66 ? 0.42 : u - 0.24;
            const x = -170 + (innerWidth + 340) * (p / 0.76), k = (u - 0.42) / 0.24, turn = stop ? Math.sin(k * 14) * 0.42 * Math.sin(k * Math.PI) : 0, y = innerHeight - 26 - Math.abs(Math.sin(t * 0.008)) * (stop ? 2 : 6);
            g.save();
            g.translate(x, y - 30);
            g.rotate(turn);
            img(g, "studio-couch", 0, 34, 190);
            g.restore();
            const c = Math.cos(turn) * 96, s2 = Math.sin(turn) * 96;
            actor(g, x - c - 10, y - 36 - s2, h1, 1.6, 0.2, stop && k < 0.75 && Math.floor(k * 8) % 2 === 0 ? "turn" : "");
            actor(g, x + c - 4, y - 36 + s2, h2, 1.6, -0.2, stop && k < 0.75 && Math.floor(k * 8) % 2 === 1 ? "which way" : stop && k > 0.8 ? "forget it" : "");
            return p < 0.76;
          },
        };
      },
      // the banana
      () => {
        const t0 = performance.now(), hue = any(HUES), bx = innerWidth * (0.35 + Math.random() * 0.35), run = (bx + 80) / 0.42;
        return {
          draw: (g, t) => {
            const s = t - t0, f = Math.max(0, s - run) / 16.67;
            const slid = f ? Math.min(1, f / 40) : 0;
            img(g, "banana", bx + slid * 240, innerHeight - 4 - Math.sin(slid * Math.PI) * 60, 74, slid * 7);
            if (!f) actor(g, -80 + s * 0.42, innerHeight - 52 - Math.abs(Math.sin(s * 0.016)) * 10, hue, 1.8, 0.2, s < 900 ? "late late late" : "");
            else {
              const Y = Math.min(innerHeight - 30, innerHeight - 52 - 9 * f + 0.3 * f * f), down = f > 34;
              const away = Math.max(0, f - 130);
              actor(g, bx + Math.min(34, f) * 1.6 + away * 5, Y, hue, 1.8, away ? 0.2 : down ? 1.7 : f * 0.4, down && f < 125 ? (f < 78 ? "ow" : "who left that there") : "");
            }
            return f < 130 + innerWidth / 5;
          },
        };
      },
      // only moves when you don't
      () => {
        const hue = any(HUES), d = Math.random() < 0.5 ? 1 : -1;
        let x = d > 0 ? -50 : innerWidth + 50, caught = 0, t1 = performance.now(), peek = 0;
        return {
          draw: (g, t) => {
            const dt = Math.min(3, (t - t1) / 16.67);
            t1 = t;
            const still = t - m.at > 420;
            if (still) x += d * 1.5 * dt;
            else if (Math.abs(m.x - x) < 320) caught = t;
            peek += ((still ? 1 : 0) - peek) * 0.12;
            actor(g, x - 6 + d * peek * 24, innerHeight - 66, hue, 1.6, d * peek * 0.25);
            img(g, "houseplant", x, innerHeight - 2 - (still ? Math.abs(Math.sin(t * 0.012)) * 7 : 0), 74, still ? Math.sin(t * 0.012) * 0.07 : 0);
            if (t - caught < 1100) label(g, x + 34, innerHeight - 108, hue, "just a plant");
            return x > -70 && x < innerWidth + 70;
          },
        };
      },
    ];
    let bag: number[] = [];
    // no rhythm to it: mostly a fair wait, now and then a long quiet spell, now and then two on each other's heels
    const gap = () => (Math.random() < 0.05 ? 6000 + Math.random() * 9000 : Math.min(420000, 70000 - Math.log(1 - Math.random()) * 90000));
    const next = (wait: number) => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!busy() && !list.length) {
          if (!bag.length) bag = acts.map((_, i) => i).sort(() => Math.random() - 0.5);
          go(acts[bag.pop()!]());
        }
        next(gap());
      }, wait);
    };
    next(40000 + Math.random() * 80000);

    // ── odd things you might do ──
    const onSay = (e: Event) => {
      if (calm.matches) return;
      speech = { text: (e as CustomEvent<string>).detail, until: performance.now() + 1500 };
      go();
    };
    // copy something and someone carries the copy off
    const onCopy = () => {
      const text = (getSelection()?.toString() ?? "").replace(/\s+/g, " ").trim();
      if (!text || busy()) return;
      const t0 = performance.now(), hue = any(HUES), x = m.x > 0 ? m.x : innerWidth / 2, y = m.y > 0 ? m.y : innerHeight / 2, short = text.length > 22 ? `${text.slice(0, 20)}...` : text;
      go({
        draw: (g, t) => {
          const s = t - t0, u = Math.min(1, s / 520), out = Math.max(0, s - 800);
          const X = innerWidth + 40 + (x - innerWidth - 40) * u + out * out * 0.0011, Y = y + 60 * (1 - u) + Math.sin(s * 0.02) * 5 - out * 0.03;
          if (u === 1) label(g, X - 10, Y + 26, hue, short);
          actor(g, X, Y, hue, 1.6, out ? 0.2 : 0);
          return X < innerWidth + 200 || s < 900;
        },
      });
    };
    // knock the sign off and someone has to put it back
    let knocks = 0, knockAt = 0, hung = true;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element).closest<HTMLElement>(".mark");
      if (!el || calm.matches || !hung) return;
      knocks = e.timeStamp - knockAt < 700 ? knocks + 1 : 1;
      knockAt = e.timeStamp;
      if (knocks < 4) { el.animate({ rotate: ["0deg", `${knocks * 4}deg`, `${-knocks * 2}deg`, "0deg"] }, 420); return; }
      knocks = 0;
      hung = false;
      el.style.transformOrigin = "0 50%";
      const fall = el.animate([{ rotate: "0deg", translate: "0 0" }, { rotate: "84deg", translate: "0 0", offset: 0.16, easing: "ease-out" }, { rotate: "58deg", translate: "0 0", offset: 0.28 }, { rotate: "76deg", translate: "0 0", offset: 0.4 }, { rotate: "72deg", translate: "0 0", offset: 0.62, easing: "ease-in" }, { rotate: "110deg", translate: `0 ${innerHeight}px` }], { duration: 1900, fill: "forwards" });
      fall.finished.then(() => {
        const back = el.animate([{ rotate: "-14deg", translate: "-240px -70px" }, { rotate: "6deg", translate: "10px 6px", offset: 0.75 }, { rotate: "0deg", translate: "0 0" }], { duration: 2300, easing: "ease-in-out", delay: 900, fill: "backwards" });
        fall.cancel();
        const t0 = performance.now();
        back.finished.then(() => { hung = true; }, () => { hung = true; });
        go({
          draw: (g, t) => {
            const s = t - t0, r = el.getBoundingClientRect(), off = Math.max(0, s - 3900);
            if (s > 900) {
              const bang = s > 3200 && s < 3900 ? Math.abs(Math.sin(s * 0.024)) * 8 : 0;
              actor(g, r.left + 8 - off * 0.2, r.bottom - 10 + bang + off * off * 0.0004, "#b01e2e", 1.5, 0, s > 3300 && s < 4600 ? "who did this" : "");
              actor(g, r.right - 16 + off * 0.24, r.bottom - 10 + off * off * 0.0004, "#0a7a4b", 1.5);
            }
            return s < 6000;
          },
        });
      });
    };
    // up up down down left right left right b a
    const parade = () => {
      const t0 = performance.now();
      go({
        draw: (g, t) => {
          const s = t - t0;
          for (let k = 0; k < 26; k++) {
            const q = s - k * 130, X = -60 + q * 0.3, Y = innerHeight * 0.5 + Math.sin(q * 0.004) * innerHeight * 0.22 - Math.abs(Math.sin(q * 0.013)) * 22;
            if (q > 0) actor(g, X, Y, HUES[k % HUES.length], k ? 1.7 : 2.6, Math.sin(q * 0.013) * 0.5, k === 0 ? "everybody" : "");
          }
          return s < 3400 + innerWidth / 0.3 + 400;
        },
      });
    };
    const title = { was: "" };
    const onHide = () => {
      if (document.hidden) {
        title.was = document.title;
        document.title = "they're on break";
      } else if (title.was) document.title = title.was;
    };
    let sized = 0;
    const onSize = () => {
      const t = performance.now();
      if (t - sized > 6000 && sized) onSay(new CustomEvent("pink:say", { detail: "careful" }));
      sized = t;
    };
    const onMenu = () => onSay(new CustomEvent("pink:say", { detail: "nothing to see under here" }));
    const onMove = (e: PointerEvent) => { m.x = e.clientX; m.y = e.clientY; m.at = performance.now(); };
    const onDown = (e: PointerEvent) => list.forEach((q) => q.poke?.(e.clientX, e.clientY, performance.now()));
    const hour = new Date().getHours();
    const late = hour < 5 ? window.setTimeout(() => onSay(new CustomEvent("pink:say", { detail: "shouldn't you be asleep" })), 24000) : 0;
    const offs: (() => void)[] = [];
    const on = (o: EventTarget, n: string, f: unknown, opt?: AddEventListenerOptions) => {
      o.addEventListener(n, f as EventListener, opt);
      offs.push(() => o.removeEventListener(n, f as EventListener));
    };
    on(window, "pink:say", onSay);
    on(window, "stray:parade", parade);
    on(document, "copy", onCopy);
    on(document, "click", onClick);
    on(document, "visibilitychange", onHide);
    on(window, "resize", onSize);
    on(window, "contextmenu", onMenu);
    on(window, "pointermove", onMove, { passive: true });
    on(window, "pointerdown", onDown, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearTimeout(late);
      offs.forEach((f) => f());
    };
  }, []);

  return <canvas ref={ref} className="stage" aria-hidden />;
}
