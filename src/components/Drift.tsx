"use client";

import { useEffect, useRef } from "react";
import { pool } from "@/lib/flock";
import { PICKS } from "@/lib/words";
import { GameIcon, Pad } from "@/lib/icons";

type Toy = { el: HTMLButtonElement; w: number; home: number; y: number; ox: number; oy: number; vx: number; vy: number; turn: number; vt: number; sink: number; seed: number };
const PACE = 0.32; // px a frame

/**
 * Things to build. Once there is something to look at they come up out of the
 * water and float past. They bob, they ride the ripples,
 * and they get out of the way of your hand. Press one, or carry it up into the
 * middle, and the cursors make it.
 */
export default function Drift({ up, onHover, onPick }: { up: boolean; onHover: (i: number | null) => void; onPick: (say: string) => void }) {
  const ref = useRef<HTMLUListElement>(null);
  const cb = useRef({ up, onHover, onPick });
  useEffect(() => {
    cb.current = { up, onHover, onPick };
  });

  useEffect(() => {
    const ul = ref.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const els = [...ul.querySelectorAll("button")];
    let toys: Toy[] = [], span = 0, raf = 0, t = 0, box = ul.getBoundingClientRect(), flow = 1, shift = 0, upFor = 0;
    let held: { toy: Toy; i: number; id: number; x: number; y: number; far: number } | null = null;
    let over = -1;
    const m = { x: -999, y: -999, vx: 0, vy: 0 };
    const lean = { x: 0, y: 0, px: 0, py: 0 };

    const lay = () => {
      box = ul.getBoundingClientRect();
      const small = innerWidth < 700;
      let x = 0;
      toys = els.map((el, i) => {
        const img = el.querySelector("img");
        const r = img ? (img.naturalWidth || 1) / (img.naturalHeight || 1) : 1;
        // all about as big as each other to look at, not all as tall
        const area = (small ? 2900 : 4700) * (PICKS[i].game ? 1.55 : 1), w = Math.min(small ? 84 : 116, Math.sqrt(area * r)), h = w / r;
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        const seed = (i * 2.399) % 6.283;
        x += w / 2;
        const was = toys[i];
        const q: Toy = { el, w, home: x, y: box.height * (0.5 + Math.sin(seed * 3) * 0.24), ox: was?.ox ?? 0, oy: was?.oy ?? 0, vx: 0, vy: 0, turn: was?.turn ?? 0, vt: 0, sink: was?.sink ?? 1, seed };
        x += w / 2 + (small ? 34 : 78);
        return q;
      });
      span = Math.max(x, box.width + 260);
    };
    const at = (q: Toy) => ((((q.home + shift) % span) + span) % span) - (span - box.width) / 2;

    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      t++;
      if (!cb.current.up) upFor = 0;
      // it all slows to a stop under your hand
      flow += ((over >= 0 || held || ul.contains(document.activeElement) ? 0 : 1) - flow) * 0.06;
      shift -= PACE * flow;
      m.vx *= 0.8;
      m.vy *= 0.8;
      toys.forEach((q, i) => {
        const bx = at(q), sx = box.left + bx + q.ox, sy = box.top + q.y + q.oy;
        if (held?.toy === q) {
          q.vx += (held.x - sx) * 0.2;
          q.vy += (held.y - sy) * 0.2;
          q.vx *= 0.62;
          q.vy *= 0.62;
          q.vt += (q.vx * 0.006 - q.turn) * 0.1;
        } else {
          const dx = sx - m.x, dy = sy - m.y, d = Math.hypot(dx, dy) || 1;
          if (d < 110 && over !== i) {
            const f = (1 - d / 110) ** 2;
            q.vx += m.vx * f * 0.06;
            q.vy += m.vy * f * 0.06;
          }
          if (pool.slope?.(sx, sy, lean)) {
            q.vx += lean.px * 0.2 - lean.x * 3;
            q.vy += lean.py * 0.2 - lean.y * 3;
            q.vt += (lean.x - lean.y) * 0.05;
          }
          q.vx = (q.vx - q.ox * 0.006) * 0.94;
          q.vy = (q.vy - q.oy * 0.008) * 0.94;
        }
        q.ox += q.vx;
        q.oy += q.vy;
        q.vt = (q.vt + (Math.sin(t * 0.013 + q.seed) * 0.09 - q.turn) * 0.012) * 0.93;
        q.turn += q.vt;
        // up out of the water one after another, and under again when they're done
        const due = cb.current.up && (upFor += 0.0006) > i * 0.02 ? 0 : 1;
        q.sink += (due - q.sink) * (due ? 0.09 : 0.06);
        const up = over === i || held?.toy === q ? 1.14 : 1;
        const k = up * (1 - Math.min(1, q.sink)) * (1 + Math.sin(q.sink * 3.1) * 0.12);
        const away = q.sink > 0.97 || bx < -140 || bx > box.width + 140;
        q.el.style.visibility = away && held?.toy !== q ? "hidden" : "visible";
        q.el.style.transform = `translate(${(bx + q.ox - q.w / 2).toFixed(1)}px, ${(q.y + q.oy + Math.sin(t * 0.03 + q.seed) * 3.5).toFixed(1)}px) translateY(-50%) rotate(${q.turn.toFixed(3)}rad) scale(${k.toFixed(3)})`;
      });
    };
    const start = () => {
      cancelAnimationFrame(raf);
      ul.toggleAttribute("data-moored", still.matches);
      lay();
      if (still.matches) toys.forEach((q) => { q.el.style.transform = ""; q.el.style.visibility = ""; });
      else frame();
    };
    const take = (i: number) => {
      const q = toys[i];
      if (q && !still.matches) {
        const r = q.el.getBoundingClientRect();
        pool.poke?.(r.left + r.width / 2, r.top + r.height / 2, 5);
        q.sink = 1; // under it goes
        q.ox = q.oy = q.vx = q.vy = 0;
      }
      over = -1;
      cb.current.onHover(null);
      cb.current.onPick(PICKS[i].say);
    };
    const idx = (e: Event) => els.indexOf((e.target as Element).closest("button") as HTMLButtonElement);
    const enter = (e: PointerEvent) => {
      const i = idx(e);
      if (e.pointerType !== "mouse" || i === over || held) return;
      over = i;
      cb.current.onHover(i < 0 ? null : i);
    };
    const leave = () => {
      if (held) return;
      over = -1;
      cb.current.onHover(null);
    };
    const down = (e: PointerEvent) => {
      const i = idx(e);
      if (i < 0 || still.matches || e.button) return;
      e.preventDefault();
      held = { toy: toys[i], i, id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 };
      els[i].setPointerCapture(e.pointerId);
      cb.current.onHover(i);
    };
    const move = (e: PointerEvent) => {
      m.vx += e.clientX - m.x;
      m.vy += e.clientY - m.y;
      if (Math.hypot(m.vx, m.vy) > 90) m.vx = m.vy = 0;
      m.x = e.clientX;
      m.y = e.clientY;
      if (held?.id === e.pointerId) {
        held.far += Math.hypot(e.clientX - held.x, e.clientY - held.y);
        held.x = e.clientX;
        held.y = e.clientY;
      }
    };
    const up = (e: PointerEvent) => {
      if (held?.id !== e.pointerId) return;
      const { i, far, y } = held;
      held = null;
      if (e.type === "pointerup" && (far < 8 || y < box.top - 60)) return take(i);
      leave();
    };
    // keys and screen readers; a pointer has been dealt with already
    const click = (e: MouseEvent) => {
      const i = idx(e);
      if (i >= 0 && (!e.detail || still.matches)) take(i);
    };
    const focus = (e: FocusEvent) => {
      const i = idx(e);
      if (i < 0) return;
      const q = toys[i], bx = at(q);
      if (bx < 80 || bx > box.width - 80) shift += box.width / 2 - bx; // bring it round
      cb.current.onHover(i);
    };
    const blur = () => cb.current.onHover(null);

    const imgs = [...ul.querySelectorAll("img")];
    Promise.allSettled(imgs.map((q) => q.decode())).then(() => ul.isConnected && start());
    const ro = new ResizeObserver(() => (still.matches ? 0 : lay()));
    ro.observe(ul);
    const offs: (() => void)[] = [];
    const on = (o: EventTarget, n: string, f: unknown, opt?: AddEventListenerOptions) => {
      o.addEventListener(n, f as EventListener, opt);
      offs.push(() => o.removeEventListener(n, f as EventListener));
    };
    on(ul, "pointerover", enter);
    on(ul, "pointerleave", leave);
    on(ul, "pointerdown", down);
    on(ul, "click", click);
    on(ul, "focusin", focus);
    on(ul, "focusout", blur);
    on(window, "pointermove", move, { passive: true });
    on(window, "pointerup", up);
    on(window, "pointercancel", up);
    on(still, "change", start);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      offs.forEach((f) => f());
    };
  }, []);

  return (
    <ul className="drift" ref={ref} inert={!up} data-up={up || undefined}>
      {PICKS.map((p) => (
        <li key={p.say}>
          <button type="button" aria-label={p.say}>
            {p.game ? (
              <>
                <GameIcon name={p.game} />
                <Pad />
              </>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                onError={(e) => {
                  // not there yet: out of sight, and ask again
                  const el = e.currentTarget, src = el.src;
                  el.style.visibility = "hidden";
                  setTimeout(() => (el.src = src), 4000);
                }}
                onLoad={(e) => (e.currentTarget.style.visibility = "")}
                ref={(el) => {
                  // it may have failed before anyone was listening
                  if (el?.complete && !el.naturalWidth) el.dispatchEvent(new Event("error"));
                }} src={`/cut/${p.cut}.webp`} alt="" draggable={false} />
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
