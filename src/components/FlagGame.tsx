"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Capture the flag, with cursors. Grab the flag on the right, bring it home to
 * the left, get past the firewalls and the guards. Each capture adds a guard
 * and speeds the walls up. One touch and the round is over.
 * Pointer, finger, or arrow keys / WASD. Esc leaves.
 */
type Phase = "ready" | "play" | "over";
const BEST = "cursorboy:ctf-best";
const COLORS = ["#f5bdd0", "#b7e0b0", "#f8d94e", "#bfdff4"];
const readBest = () => {
  try { return Number(localStorage.getItem(BEST)) || 0; } catch { return 0; }
};

function arrow(c: CanvasRenderingContext2D, x: number, y: number, a: number, s: number, fill: string) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(s, s);
  c.beginPath();
  c.moveTo(11, 0);
  c.lineTo(-8, -7.5);
  c.lineTo(-3, 0);
  c.lineTo(-8, 7.5);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.restore();
}

export default function FlagGame({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startRef = useRef<() => void>(() => {});
  const [phase, setPhase] = useState<Phase>("ready");
  const [caps, setCaps] = useState(0);
  const [best, setBest] = useState(readBest);

  useEffect(() => {
    const dialog = dialogRef.current;
    const canvas = canvasRef.current;
    const c = canvas?.getContext("2d");
    if (!dialog || !canvas || !c) return;
    if (!dialog.open) dialog.showModal();
    // showModal focuses the first focusable thing, which is the canvas
    dialog.querySelector<HTMLElement>(".flagCard .btn")?.focus();

    let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now();
    let state: Phase = "ready";
    let score = 0, carrying = false, flash = 0;
    const me = { x: 0, y: 0, a: 0 };
    const aim = { x: 0, y: 0 };
    const keys = new Set<string>();
    let guards: { x: number; y: number; a: number; hx: number; hy: number; t: number; color: string }[] = [];
    let walls: { x: number; gap: number; dir: number }[] = [];
    let flag = { x: 0, y: 0 };
    const r = () => Math.min(1, W / 900);

    function size() {
      W = canvas!.clientWidth;
      H = canvas!.clientHeight;
      dpr = Math.min(devicePixelRatio || 1, 2);
      canvas!.width = W * dpr;
      canvas!.height = H * dpr;
    }
    const baseR = () => 46 + 24 * r();
    function addGuard() {
      const i = guards.length;
      // alternate between the two lanes, never on top of a firewall gap
      const hx = W * (i % 2 ? 0.8 + 0.06 * Math.sin(i) : 0.5 + 0.03 * Math.sin(i));
      const hy = H * (0.16 + 0.68 * ((i * 0.618) % 1));
      guards.push({ x: hx, y: hy, a: 0, hx, hy, t: i * 2.1, color: COLORS[i % COLORS.length] });
    }
    function reset() {
      size();
      score = 0;
      carrying = false;
      me.x = aim.x = 40 + baseR() * 0.4;
      me.y = aim.y = H / 2;
      flag = { x: W - 40 - 30 * r(), y: H / 2 };
      guards = [];
      addGuard(); // one to start; every capture adds another
      walls = [
        { x: W * 0.36, gap: H * 0.3, dir: 1 },
        { x: W * 0.64, gap: H * 0.65, dir: -1 },
      ];
    }
    function start() {
      reset();
      state = "play";
      setCaps(0);
      setPhase("play");
      canvas!.focus();
      last = performance.now();
      if (!raf) raf = requestAnimationFrame(frame);
    }
    startRef.current = start;
    function over() {
      state = "over";
      flash = 1;
      setPhase("over");
    }
    function bank() {
      const b = Math.max(score, readBest());
      try { localStorage.setItem(BEST, String(b)); } catch {}
      setBest(b);
      setCaps(score);
    }

    function update(dt: number) {
      const speed = (460 + 160 * r()) * dt;
      let kx = 0, ky = 0;
      if (keys.has("arrowleft") || keys.has("a")) kx--;
      if (keys.has("arrowright") || keys.has("d")) kx++;
      if (keys.has("arrowup") || keys.has("w")) ky--;
      if (keys.has("arrowdown") || keys.has("s")) ky++;
      if (kx || ky) {
        const l = Math.hypot(kx, ky);
        aim.x = me.x + (kx / l) * 60;
        aim.y = me.y + (ky / l) * 60;
      }
      const dx = aim.x - me.x, dy = aim.y - me.y, d = Math.hypot(dx, dy);
      if (d > 2) {
        const m = Math.min(speed, d * Math.min(1, dt * 16));
        me.x += (dx / d) * m;
        me.y += (dy / d) * m;
        me.a = Math.atan2(dy, dx);
      }
      me.x = Math.max(10, Math.min(W - 10, me.x));
      me.y = Math.max(10, Math.min(H - 10, me.y));

      const gapH = Math.max(H * 0.2, 150 - score * 4);
      for (const w of walls) {
        w.gap += w.dir * (46 + score * 12) * dt;
        if (w.gap < gapH * 0.7) w.dir = 1;
        if (w.gap > H - gapH * 0.7) w.dir = -1;
        if (Math.abs(me.x - w.x) < 12 && Math.abs(me.y - w.gap) > gapH / 2 - 4) return over();
      }
      for (const g of guards) {
        g.t += dt;
        const gd = Math.hypot(me.x - g.x, me.y - g.y);
        const chase = gd < (carrying ? 260 : 180) * (0.6 + 0.4 * r()) && me.x > baseR() + 60;
        const tx = chase ? me.x : g.hx + Math.sin(g.t * 1.1) * W * 0.05;
        const ty = chase ? me.y : g.hy + Math.cos(g.t * 0.9) * H * 0.13;
        const a = Math.atan2(ty - g.y, tx - g.x);
        const s = (chase ? 165 + score * 9 : 105) * (0.55 + 0.45 * r()) * dt;
        if (Math.hypot(tx - g.x, ty - g.y) > s) {
          g.x += Math.cos(a) * s;
          g.y += Math.sin(a) * s;
        }
        g.a = a;
        if (gd < 19) return over();
      }
      if (!carrying && Math.hypot(me.x - flag.x, me.y - flag.y) < 34) carrying = true;
      if (carrying && me.x < 40 + baseR() && Math.abs(me.y - H / 2) < baseR() + 20) {
        carrying = false;
        score++;
        flash = 0.6;
        flag.y = H * (0.2 + Math.random() * 0.6);
        if (guards.length < 9) addGuard();
        bank();
      }
    }

    function render() {
      c!.setTransform(dpr, 0, 0, dpr, 0, 0);
      c!.fillStyle = "#10263a";
      c!.fillRect(0, 0, W, H);
      // home
      c!.beginPath();
      c!.moveTo(0, H / 2 - baseR() - 20);
      c!.lineTo(40 + baseR(), H / 2);
      c!.lineTo(0, H / 2 + baseR() + 20);
      c!.closePath();
      c!.fillStyle = carrying ? "#f8d94e" : "#1b3fb0";
      c!.fill();
      const gapH = Math.max(H * 0.2, 150 - score * 4);
      c!.fillStyle = "#e4567c";
      for (const w of walls) {
        c!.fillRect(w.x - 4, 0, 8, w.gap - gapH / 2);
        c!.fillRect(w.x - 4, w.gap + gapH / 2, 8, H);
      }
      const fx = carrying ? me.x + 4 : flag.x, fy = carrying ? me.y - 12 : flag.y;
      c!.fillStyle = "#fff";
      c!.fillRect(fx - 1.5, fy - 26, 3, 42);
      c!.beginPath();
      c!.moveTo(fx + 1, fy - 26);
      c!.lineTo(fx + 27, fy - 17);
      c!.lineTo(fx + 1, fy - 8);
      c!.closePath();
      c!.fillStyle = "#f8d94e";
      c!.fill();
      for (const g of guards) arrow(c!, g.x, g.y, g.a, 1.15, g.color);
      arrow(c!, me.x, me.y, me.a, 1.5, "#fff");
      if (flash > 0) {
        c!.globalAlpha = flash * 0.4;
        c!.fillStyle = state === "over" ? "#e4567c" : "#f8d94e";
        c!.fillRect(0, 0, W, H);
        c!.globalAlpha = 1;
      }
    }
    function frame(now: number) {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      if (state === "play" && !document.hidden) update(dt);
      flash = Math.max(0, flash - dt * 1.6);
      render();
      // nothing moves on the cards, so stop once the flash has faded
      raf = state === "play" || flash > 0 ? requestAnimationFrame(frame) : 0;
    }

    const point = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      aim.x = e.clientX - b.left;
      aim.y = e.clientY - b.top;
    };
    const MOVE = ["arrowleft", "arrowright", "arrowup", "arrowdown", "w", "a", "s", "d"];
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      e.stopPropagation();
      if (state === "play" && MOVE.includes(key)) {
        e.preventDefault();
        keys.add(key);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
    };
    const onResize = () => {
      const ow = W || 1, oh = H || 1;
      size();
      const fx = W / ow, fy = H / oh;
      for (const o of [me, aim, flag, ...guards]) {
        o.x *= fx;
        o.y *= fy;
      }
      for (const g of guards) {
        g.hx *= fx;
        g.hy *= fy;
      }
      for (const w of walls) {
        w.x *= fx;
        w.gap *= fy;
      }
      render();
    };
    reset();
    raf = requestAnimationFrame(frame);
    canvas.addEventListener("pointermove", point);
    canvas.addEventListener("pointerdown", point);
    dialog.addEventListener("keydown", onKey);
    dialog.addEventListener("keyup", onKeyUp);
    window.addEventListener("resize", onResize);
    window.dispatchEvent(new CustomEvent("field:pause", { detail: { paused: true } }));
    return () => {
      cancelAnimationFrame(raf);
      window.dispatchEvent(new CustomEvent("field:pause", { detail: { paused: false } }));
      canvas.removeEventListener("pointermove", point);
      canvas.removeEventListener("pointerdown", point);
      dialog.removeEventListener("keydown", onKey);
      dialog.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="flagGame" aria-label="Capture the flag" onClose={onClose}>
      <canvas ref={canvasRef} className="flagCanvas" tabIndex={-1} aria-label="Game field" />
      <p className="flagScore" aria-live="polite">
        <strong>{caps}</strong> captured <span>best {best}</span>
      </p>
      <button type="button" className="flagQuit" onClick={() => dialogRef.current?.close()}>
        Leave
      </button>
      {phase !== "play" && (
        <div className="flagCard">
          <h2>{phase === "ready" ? "Capture the flag" : caps > 0 ? `Caught. ${caps} captured.` : "Caught."}</h2>
          <p>
            {phase === "ready"
              ? "Grab the flag, bring it back to the blue corner, and don't touch a guard or a firewall. Move with your pointer, your finger, or the arrow keys."
              : "Each flag you bring home adds another guard and speeds up the walls."}
          </p>
          <button type="button" className="btn" onClick={() => startRef.current()}>
            {phase === "ready" ? "Start" : "Go again"}
          </button>
        </div>
      )}
    </dialog>
  );
}
