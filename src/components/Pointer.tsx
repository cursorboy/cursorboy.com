"use client";

import { useEffect, useRef } from "react";

/**
 * Your own cursor, given a face. The tip is exactly where the real one would be
 * (no lag, so it is still a tool). Only the body swings, squashes and looks around.
 * Mouse only, and only when motion is welcome; everyone else keeps their own.
 */
export default function Pointer() {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = ref.current;
    const mq = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)");
    if (!el) return;
    const root = document.documentElement;
    const body = el.querySelector<SVGGElement>("[data-body]")!;
    const pupils = el.querySelector<SVGGElement>("[data-pupils]")!;
    let raf = 0, idle = 0;
    let x = 0, y = 0, px = 0, py = 0, turn = 0, vt = 0, sq = 1, vs = 0, lx = 0, ly = 0, press = false;
    let mood = "";
    const set = (m: string) => {
      if (m !== mood) el.dataset.mood = mood = m;
    };

    const frame = () => {
      const dx = x - px, dy = y - py, sp = Math.hypot(dx, dy);
      px = x;
      py = y;
      // the body trails the tip like something hung from it
      vt = (vt + (Math.max(-38, Math.min(38, dx * 1.5 - dy * 0.5)) - turn) * 0.16) * 0.8;
      turn += vt;
      const to = press ? 0.94 : 1 + Math.min(0.16, sp * 0.004);
      vs = (vs + (to - sq) * 0.28) * 0.68;
      sq += vs;
      lx += ((sp > 1 ? dx / sp : 0) * 1.5 - lx) * 0.15;
      ly += ((sp > 1 ? dy / sp : 0) * 1.5 - ly) * 0.15;
      body.setAttribute("transform", `rotate(${turn.toFixed(2)}) scale(${(2 - sq).toFixed(3)} ${sq.toFixed(3)})`);
      pupils.setAttribute("transform", `translate(${lx.toFixed(2)} ${ly.toFixed(2)})`);
      const still = sp < 0.1 && Math.abs(turn) < 0.1 && Math.abs(vt) < 0.1 && Math.abs(sq - to) < 0.004 && Math.abs(lx) + Math.abs(ly) < 0.05;
      raf = still ? 0 : requestAnimationFrame(frame);
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
      clearTimeout(idle);
      idle = window.setTimeout(() => set("asleep"), 7000);
    };
    const feel = (t: EventTarget | null) => {
      if (root.dataset.pink === "held") return set("hold");
      const q = t instanceof Element ? t : null;
      set(q?.closest("dialog") ? "away" : q?.closest("a, button:not(:disabled), label, [role=button]") ? "keen" : "");
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (!root.dataset.ptr) {
        root.dataset.ptr = "on";
        px = e.clientX;
        py = e.clientY;
      }
      x = e.clientX;
      y = e.clientY;
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.visibility = "visible";
      feel(e.target);
      wake();
    };
    const downUp = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      press = e.type === "pointerdown";
      feel(e.target);
      wake();
    };
    const boop = () => {
      vt += 26;
      vs -= 0.5;
      wake();
    };
    window.addEventListener("ptr:boop", boop);
    const gone = () => (el.style.visibility = "hidden");

    let on = false;
    const start = () => {
      if (mq.matches === on) return;
      on = mq.matches;
      const f = on ? "addEventListener" : "removeEventListener";
      window[f]("pointermove", move as EventListener, { passive: true });
      window[f]("pointerdown", downUp as EventListener);
      window[f]("pointerup", downUp as EventListener);
      window[f]("pointercancel", downUp as EventListener);
      root[f]("pointerleave", gone);
      if (!on) {
        delete root.dataset.ptr;
        gone();
      }
    };
    start();
    mq.addEventListener("change", start);
    return () => {
      mq.removeEventListener("change", start);
      window.removeEventListener("ptr:boop", boop);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", downUp);
      window.removeEventListener("pointerup", downUp);
      window.removeEventListener("pointercancel", downUp);
      root.removeEventListener("pointerleave", gone);
      cancelAnimationFrame(raf);
      clearTimeout(idle);
      delete root.dataset.ptr;
    };
  }, []);

  return (
    <svg ref={ref} className="pointer" viewBox="-4 -4 44 52" width="44" height="52" aria-hidden>
      <g data-body="">
        <path className="ptrSkin" d="M0 0 2.2 32.4 9.6 25.6 15.4 38.2 22 35.2 16.2 22.8 26.4 21.2Z" />
        <g className="ptrEyes">
          <circle cx="6.8" cy="14.6" r="3.7" />
          <circle cx="14.4" cy="17.8" r="3.7" />
          <g className="ptrPupils" data-pupils="">
            <circle cx="6.8" cy="14.6" r="1.9" />
            <circle cx="14.4" cy="17.8" r="1.9" />
          </g>
        </g>
        <path className="ptrShut" d="M3.8 14.2q3 2.6 6 0M11.4 17.6q3 2.6 6 0" />
        <path className="ptrGlad" d="M3.8 15.6q3-3.6 6 0M11.4 19q3-3.6 6 0" />
      </g>
      <text className="ptrZ" x="26" y="12">z</text>
    </svg>
  );
}
