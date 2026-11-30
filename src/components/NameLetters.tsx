"use client";

import { useEffect, useRef } from "react";
import { sampleLines, type Pt } from "@/lib/textPoints";

/**
 * The name as one cohesive field of tiny cursor-arrows. Every arrow points at
 * the mouse. On load each arrow flies in from off-SCREEN (its own direction).
 * Drawn on a full-viewport canvas so the fly-in spans the whole page; an
 * in-flow placeholder reserves the name's layout box. Canvas-only.
 */
export default function NameLetters() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // first home visit of the session → fly in. Back-nav → appear in place.
    const entrance =
      !reduce && document.documentElement.classList.contains("intro-first");
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let pts: Pt[] = [];
    let ox = new Float32Array(0);
    let oy = new Float32Array(0);
    let flyX = new Float32Array(0); // start offset from target (viewport space)
    let flyY = new Float32Array(0);
    let delay = new Float32Array(0);
    let phase = new Float32Array(0);
    let bx = new Float32Array(0); // rave blast offset (springs back)
    let by = new Float32Array(0);
    let bvx = new Float32Array(0);
    let bvy = new Float32Array(0);
    let scx = new Float32Array(0); // ripple disturbance offset (springs home)
    let scy = new Float32Array(0);
    let scvx = new Float32Array(0); // its velocity → arrows visibly travel + wander
    let scvy = new Float32Array(0);
    let shapeX = new Float32Array(0); // idle shape-shift target (name-local)
    let shapeY = new Float32Array(0);
    let fromX = new Float32Array(0); // say-morph: where each cursor starts from
    let fromY = new Float32Array(0);
    let sayMp = new Float32Array(0); // say-morph progress per cursor (0→1)
    let curve = new Float32Array(0); // per-cursor arc magnitude for curved paths
    let curve2 = new Float32Array(0); // second arc axis → looping, non-linear
    let mp = new Float32Array(0); // per-cursor morph progress (independent)
    let speedMul = new Float32Array(0); // per-cursor travel speed (varied)
    let swX = new Float32Array(0); // steal mode: captured cursor position (viewport)
    let swY = new Float32Array(0);
    let swVX = new Float32Array(0);
    let swVY = new Float32Array(0);
    let swK = new Float32Array(0); // spring stiffness → leaders + stragglers
    let captured = new Uint8Array(0); // 1 = this cursor is riding your tail
    let tailBehind = new Float32Array(0); // how many frames back it trails
    let tailOff = new Float32Array(0); // sideways lane → a ribbon, not a line
    let nameW = 0;
    let nameH = 0;
    let rgb = "22,19,15";
    let start = 0;
    let raf = 0;
    let raveT = 0; // ms remaining of rave glow
    // pond ripples: expanding rings that kick each cursor as the front reaches it
    const ripples: {
      x: number;
      y: number;
      start: number;
      strength: number;
      hit: Uint8Array;
    }[] = [];
    let morph = 0; // 0 = name, 1 = idle shape
    let morphTarget = 0;
    let idleState: "name" | "toShape" | "hold" | "toName" = "name";
    let holdStart = 0;
    let lastMove = 0;
    let saying = false; // cutout is speaking → cursors hold the spoken text
    let chatFast = false; // speech is a live chat reply → cursors form it faster
    // steal mode: sweep the pointer through the name and cursors stick to it,
    // trailing behind in a ribbon. The name erodes as you take more.
    let stealing = false;
    let tailCount = 0;
    let lastSentCount = -1;
    let lastEvtAt = 0;
    // pointer trail history, captured cursors ride positions from N frames ago
    const HIST = 300;
    const histX = new Float32Array(HIST);
    const histY = new Float32Array(HIST);
    let histHead = 0;
    let histLen = 0;
    let melting = false; // animating the spoken text back to the name
    let hushAt = 0;
    let shapeIdx = -1;
    const SHAPES = [
      "builder",
      "chess player",
      "math guy",
      "engineer",
      "eagle scout",
    ];
    const mouse = { x: 0, y: 0 };

    const glyph = document.createElement("canvas");
    const GS = 14;
    function makeGlyph() {
      glyph.width = GS * dpr;
      glyph.height = GS * dpr;
      const gg = glyph.getContext("2d");
      if (!gg) return;
      gg.setTransform(dpr, 0, 0, dpr, 0, 0);
      gg.clearRect(0, 0, GS, GS);
      gg.fillStyle = `rgb(${rgb})`;
      gg.translate(GS / 2, GS / 2);
      gg.beginPath();
      gg.moveTo(5.6, 0);
      gg.lineTo(-4.3, -3.9);
      gg.lineTo(-1.6, 0);
      gg.lineTo(-4.3, 3.9);
      gg.closePath();
      gg.fill();
    }
    function readColor() {
      const v = getComputedStyle(document.documentElement)
        .getPropertyValue("--particle")
        .trim();
      if (v) rgb = v;
      makeGlyph();
    }

    function build() {
      if (!wrap || !canvas) return;
      const boxW = wrap.clientWidth;
      const lines = boxW < 820 ? ["piam", "parekh"] : ["piam parekh"];
      const res = sampleLines(lines, boxW, {
        weight: 800,
        step: boxW < 820 ? 6 : 8,
        maxFont: 260,
        maxPoints: boxW < 820 ? 4000 : 6500,
      });
      pts = res.points.sort((a, b) => a.x - b.x);
      const n = pts.length;
      ox = new Float32Array(n);
      oy = new Float32Array(n);
      flyX = new Float32Array(n);
      flyY = new Float32Array(n);
      delay = new Float32Array(n);
      phase = new Float32Array(n);
      bx = new Float32Array(n);
      by = new Float32Array(n);
      bvx = new Float32Array(n);
      bvy = new Float32Array(n);
      shapeX = new Float32Array(n);
      shapeY = new Float32Array(n);
      curve = new Float32Array(n);
      curve2 = new Float32Array(n);
      mp = new Float32Array(n);
      speedMul = new Float32Array(n);
      fromX = new Float32Array(n);
      fromY = new Float32Array(n);
      sayMp = new Float32Array(n);
      swX = new Float32Array(n);
      swY = new Float32Array(n);
      swVX = new Float32Array(n);
      swVY = new Float32Array(n);
      swK = new Float32Array(n);
      captured = new Uint8Array(n);
      tailBehind = new Float32Array(n);
      tailOff = new Float32Array(n);
      tailCount = 0; // a rebuild (resize) hands everything back to the name
      histLen = 0;
      scx = new Float32Array(n);
      scy = new Float32Array(n);
      scvx = new Float32Array(n);
      scvy = new Float32Array(n);
      nameW = res.w;
      nameH = res.h;

      // reserve the name's layout box
      wrap.style.height = `${res.h}px`;

      // full-viewport canvas so off-screen fly-in is visible the whole way
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = vw * dpr;
      canvas.height = vh * dpr;
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeGlyph();

      // each arrow starts beyond the viewport edges, its own direction
      const wb = wrap.getBoundingClientRect();
      const diag = Math.hypot(vw, vh);
      for (let i = 0; i < n; i++) {
        const targetX = wb.left + pts[i].x;
        const targetY = wb.top + pts[i].y;
        const a = Math.random() * Math.PI * 2;
        const r = diag * 0.6 + Math.random() * diag * 0.5;
        const sx = vw / 2 + Math.cos(a) * r;
        const sy = vh / 2 + Math.sin(a) * r;
        flyX[i] = sx - targetX;
        flyY[i] = sy - targetY;
        delay[i] = Math.random() * 750;
        phase[i] = (pts[i].x + pts[i].y) * 0.02 + Math.random() * 6.28;
      }
      start = performance.now();
    }

    // sample an idle word into shapeX/shapeY, placed at a random spot anywhere
    // on the page (the cursors travel there to spell it)
    function loadShape(idx: number) {
      if (!wrap) return;
      const ch = SHAPES[((idx % SHAPES.length) + SHAPES.length) % SHAPES.length];
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const res = sampleLines([ch], Math.min(vw * 0.62, 820), {
        weight: 800,
        step: 6,
        maxFont: 320,
        maxPoints: pts.length,
      });
      if (!res.points.length) return;
      // pick a viewport anchor for the word's top-left, keeping it on screen
      const m = Math.min(vw, vh) * 0.07;
      const vx = m + Math.random() * Math.max(1, vw - res.w - m * 2);
      const vy = m + Math.random() * Math.max(1, vh - res.h - m * 2);
      const wb = wrap.getBoundingClientRect();
      const offX = vx - wb.left; // name-local → lands at the viewport anchor
      const offY = vy - wb.top;
      for (let i = 0; i < pts.length; i++) {
        const sp = res.points[i % res.points.length];
        shapeX[i] = sp.x + offX;
        shapeY[i] = sp.y + offY;
        // each cursor arcs by its own amount/side on two axes → loopy paths
        curve[i] = (Math.random() * 2 - 1) * (110 + Math.random() * 240);
        curve2[i] = (Math.random() * 2 - 1) * (55 + Math.random() * 130);
        // and travels at its own pace → arrive scattered, but close enough that
        // the word still forms and gets to sit
        speedMul[i] = 0.75 + Math.random() * 0.55;
      }
    }

    // morph the cursors into an arbitrary line, centered on the name's own box
    // so it reads "in place". Snappier than the idle drift. Reports the target
    // box so the speech bubble can wrap around the cursors.
    function loadText(text: string, withBubble = true) {
      if (!wrap) return;
      const boxW = wrap.clientWidth;
      const res = sampleLines([text], Math.min(boxW, 900), {
        weight: 800,
        step: boxW < 820 ? 6 : 8,
        maxFont: 190,
        maxPoints: pts.length,
      });
      if (!res.points.length) return;
      const offX = (nameW - res.w) / 2;
      const offY = (nameH - res.h) / 2;
      for (let i = 0; i < pts.length; i++) {
        const sp = res.points[i % res.points.length];
        shapeX[i] = sp.x + offX;
        shapeY[i] = sp.y + offY;
        curve[i] = (Math.random() * 2 - 1) * (28 + Math.random() * 60);
        curve2[i] = (Math.random() * 2 - 1) * (14 + Math.random() * 36);
        speedMul[i] = 2.2 + Math.random() * 1.6; // gentle travel
      }
      if (!withBubble) return;
      const wb = wrap.getBoundingClientRect();
      window.dispatchEvent(
        new CustomEvent("piam:bubble", {
          detail: {
            left: wb.left + offX,
            top: wb.top + offY,
            width: res.w,
            height: res.h,
          },
        })
      );
    }

    function frame(now: number) {
      if (!wrap || !canvas) return;
      const wb = wrap.getBoundingClientRect();
      const mx = mouse.x;
      const my = mouse.y;
      ctx!.clearRect(0, 0, canvas.width, canvas.height);

      const t = now - start;
      const ENTER = 2300; // slower pull-in
      const R = 64; // repel radius (tight)
      const PUSH = 38;

      // the cutout drives the morph now. once the melt-back finishes, hand the
      // cursors back to the resting name path.
      if (saying && melting && now - hushAt > 2600) {
        saying = false;
        melting = false;
      }
      // steal mode: keep a ring buffer of where the pointer has been, the
      // tail rides it, each captured cursor a few frames further back
      if (stealing) {
        histHead = (histHead + 1) % HIST;
        histX[histHead] = mx;
        histY[histHead] = my;
        if (histLen < HIST) histLen++;
      }

      const settled = !entrance || t > ENTER + 800;
      if (!reduce && settled && !saying && !stealing) {
        if (idleState === "name" && now - lastMove > 4500) {
          shapeIdx += 1;
          loadShape(shapeIdx);
          morphTarget = 1;
          idleState = "toShape";
        } else if (idleState === "toShape" && morph >= 1) {
          holdStart = now;
          idleState = "hold";
        } else if (idleState === "hold" && now - holdStart > 3500) {
          morphTarget = 0;
          idleState = "toName";
        } else if (idleState === "toName" && morph <= 0) {
          idleState = "name";
          lastMove = now; // wait a full idle window before the next shape
        }
      }
      // global morph drives the state machine, CONSTANT speed (no ease)
      const MSTEP = 0.0024; // slower

      const md = morphTarget - morph;
      morph = Math.abs(md) <= MSTEP ? morphTarget : morph + Math.sign(md) * MSTEP;
      if (raveT > 0) raveT -= 16;

      // keep each ripple alive until its slow front has rolled off the screen
      for (let k = ripples.length - 1; k >= 0; k--) {
        if (now - ripples[k].start > 13000) ripples.splice(k, 1);
      }

      for (let i = 0; i < pts.length; i++) {
        // each cursor advances at its own CONSTANT slow pace (no ease, no
        // explode) → uniform speed the whole way, arriving scattered in time
        const md2 = morphTarget - mp[i];
        const st = MSTEP * (speedMul[i] || 1);
        mp[i] = Math.abs(md2) <= st ? morphTarget : mp[i] + Math.sign(md2) * st;
        const m = mp[i];

        // a captured cursor chases its own slot on the pointer's trail, a
        // few frames back, shifted sideways into its lane → a streaming ribbon
        if (stealing && captured[i]) {
          const back = Math.min(tailBehind[i], histLen - 1) | 0;
          const hi = (histHead - back + HIST * 4) % HIST;
          const hi2 = (histHead - Math.min(back + 4, histLen - 1) + HIST * 4) % HIST;
          let txv = histX[hi];
          let tyv = histY[hi];
          const dxp = histX[hi2] - txv;
          const dyp = histY[hi2] - tyv;
          const dl = Math.hypot(dxp, dyp);
          if (dl > 0.5) {
            txv += (-dyp / dl) * tailOff[i];
            tyv += (dxp / dl) * tailOff[i];
          }
          swVX[i] += (txv - swX[i]) * swK[i];
          swVY[i] += (tyv - swY[i]) * swK[i];
          swVX[i] *= 0.78;
          swVY[i] *= 0.78;
          swX[i] += swVX[i];
          swY[i] += swVY[i];
        }

        let baseX: number;
        let baseY: number;
        if (saying) {
          // say-morph: each cursor travels from where it currently is (fromX/Y)
          // to its slot in the spoken text along one arc → it "moves" to the
          // next thing instead of snapping.
          sayMp[i] = Math.min(
            1,
            sayMp[i] + MSTEP * (speedMul[i] || 1) * (chatFast ? 2.7 : 1.05),
          );
          const sm = sayMp[i];
          const fx = fromX[i];
          const fy = fromY[i];
          const sxv = shapeX[i] - fx;
          const syv = shapeY[i] - fy;
          const bow = Math.sin(sm * Math.PI);
          const len = Math.hypot(sxv, syv) || 1;
          const off = curve[i] * bow;
          baseX = fx + sxv * sm + (-syv / len) * off;
          baseY = fy + syv * sm + (sxv / len) * off;
        } else {
          const p = pts[i];
          // travel from the name to the idle word along a looping path
          baseX = p.x;
          baseY = p.y;
          if (m > 0.001) {
            const sxv = shapeX[i] - p.x;
            const syv = shapeY[i] - p.y;
            const lx = p.x + sxv * m;
            const ly = p.y + syv * m;
            const bow = Math.sin(m * Math.PI);
            const bow2 = Math.sin(m * Math.PI * 2);
            const len = Math.hypot(sxv, syv) || 1;
            const perpX = -syv / len;
            const perpY = sxv / len;
            const off = curve[i] * bow + curve2[i] * bow2;
            const wobX =
              (Math.sin(now * 0.0016 + phase[i] * 2.1) +
                0.7 * Math.sin(now * 0.0037 + phase[i] * 5.3) +
                0.45 * Math.sin(now * 0.0071 + phase[i] * 9.1)) *
              34 *
              bow;
            const wobY =
              (Math.cos(now * 0.0014 + phase[i] * 1.7) +
                0.7 * Math.sin(now * 0.0031 + phase[i] * 3.9) +
                0.45 * Math.cos(now * 0.0066 + phase[i] * 7.7)) *
              34 *
              bow;
            baseX = lx + perpX * off + wobX;
            baseY = ly + perpY * off + wobY;
          }
        }
        const taken = stealing && captured[i] === 1;
        const targetX = taken ? swX[i] : wb.left + baseX; // viewport space
        const targetY = taken ? swY[i] : wb.top + baseY;

        // pond ripple: when its wavefront reaches this cursor it gets SHOVED, a
        // velocity kick in a randomised outward direction, like items on a rug
        // when a wave rolls under it. The soft spring below then lets each arrow
        // travel out, jostle around, and wander slowly back into formation.
        for (let k = 0; k < ripples.length; k++) {
          const rp = ripples[k];
          if (rp.hit[i]) continue;
          const rdx = targetX - rp.x;
          const rdy = targetY - rp.y;
          const rd = Math.hypot(rdx, rdy) || 1;
          const front = ((now - rp.start) / 1000) * 150; // px/s, matches the bg
          if (rd > front) continue; // the wave hasn't reached this cursor yet
          rp.hit[i] = 1;
          // the shove weakens with radius, the same way the visible wave does —
          // so a far-edge arrow gets the same gentle nudge the faint wave carries
          const fall = Math.max(0.12, Math.exp(-rd * 0.0011));
          const a2 = Math.atan2(rdy, rdx) + (Math.random() - 0.5) * 1.7;
          const kick = rp.strength * (3 + Math.random() * 4) * fall;
          scvx[i] += Math.cos(a2) * kick;
          scvy[i] += Math.sin(a2) * kick;
        }
        // gentle shove, very weak spring + friction → soft nudge, slow drift home
        scvx[i] += -scx[i] * 0.006;
        scvy[i] += -scy[i] * 0.006;
        scvx[i] *= 0.91;
        scvy[i] *= 0.91;
        scx[i] += scvx[i];
        scy[i] += scvy[i];

        // rave blast: spring the scatter offset back to zero
        bvx[i] += -bx[i] * 0.022;
        bvy[i] += -by[i] * 0.022;
        bvx[i] *= 0.9;
        bvy[i] *= 0.9;
        bx[i] += bvx[i];
        by[i] += bvy[i];

        let eased = 1;
        let alpha = 1;
        if (entrance) {
          const ep = Math.max(0, Math.min(1, (t - delay[i]) / ENTER));
          eased = 1 - Math.pow(1 - ep, 3);
          alpha = Math.min(1, ep * 1.5);
        }
        if (alpha <= 0) continue;
        const flo = 1 - eased;

        const ambX = reduce ? 0 : Math.sin(now * 0.0013 + phase[i]) * 1.8;
        const ambY = reduce ? 0 : Math.cos(now * 0.0011 + phase[i] * 1.3) * 1.8;
        const sway = reduce ? 0 : Math.sin(now * 0.0016 + phase[i]) * 0.1;

        const axv = targetX - mx;
        const ayv = targetY - my;
        const dist = Math.hypot(axv, ayv) || 1;
        let tox = 0;
        let toy = 0;
        // free cursors still dodge the pointer a little, makes the catch a
        // catch; the ones already on your tail don't
        if (!taken && dist < R) {
          const f = 1 - dist / R;
          const push = f * f * PUSH;
          tox = (axv / dist) * push;
          toy = (ayv / dist) * push;
        }
        // slow, unsuspicious drift toward the parted position (and back)
        ox[i] += (tox - ox[i]) * 0.06;
        oy[i] += (toy - oy[i]) * 0.06;

        // the steal: brush close enough and this cursor leaves the name for
        // your tail, it gets a lane, a distance behind you, and a little
        // kick toward the pointer so the grab reads as a snap
        if (stealing && !taken && !saying && dist < 34) {
          captured[i] = 1;
          const slot = tailCount++;
          const lane = slot % 130;
          const layer = (slot / 130) | 0;
          tailBehind[i] = 5 + lane * 2;
          tailOff[i] =
            (layer & 1 ? -1 : 1) * (4 + layer * 5) + (Math.random() - 0.5) * 6;
          swK[i] = 0.09 + Math.random() * 0.09;
          swX[i] = targetX + ox[i];
          swY[i] = targetY + oy[i];
          swVX[i] = (mx - targetX) * 0.1;
          swVY[i] = (my - targetY) * 0.1;
        }

        const drawX = targetX + flyX[i] * flo + ox[i] + ambX + bx[i] + scx[i];
        const drawY = targetY + flyY[i] * flo + oy[i] + ambY + by[i] + scy[i];
        const ang = Math.atan2(my - drawY, mx - drawX) + sway;
        const rave = raveT > 0 ? raveT / 900 : 0; // brief pop during the rave
        const s = (0.4 + eased * 0.6) * (1 + rave * 0.7);
        ctx!.globalAlpha = alpha;
        ctx!.save();
        ctx!.translate(drawX, drawY);
        ctx!.rotate(ang);
        ctx!.drawImage(glyph, (-GS / 2) * s, (-GS / 2) * s, GS * s, GS * s);
        ctx!.restore();
      }
      ctx!.globalAlpha = 1;

      // tell the cutout how much of the name has been taken (throttled)
      if (stealing && tailCount !== lastSentCount && now - lastEvtAt > 120) {
        lastSentCount = tailCount;
        lastEvtAt = now;
        window.dispatchEvent(
          new CustomEvent("piam:stolen", {
            detail: { count: tailCount, total: pts.length },
          }),
        );
      }

      raf = requestAnimationFrame(frame);
    }

    function onMove(e: PointerEvent) {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      lastMove = e.timeStamp || performance.now();
      if (idleState !== "name" && !saying) {
        morphTarget = 0; // any movement melts the shape back to the name
        idleState = "toName";
      }
    }
    function onRave() {
      raveT = 900;
      for (let i = 0; i < pts.length; i++) {
        const a = Math.random() * Math.PI * 2;
        const power = 9 + Math.random() * 16;
        bvx[i] += Math.cos(a) * power;
        bvy[i] += Math.sin(a) * power;
      }
    }
    // capture each cursor's current on-screen base position as the new "from"
    function captureFrom() {
      for (let i = 0; i < pts.length; i++) {
        if (saying) {
          // reconstruct each cursor's ACTUAL on-screen base position, including
          // the perpendicular arc (bow) it's currently riding, so a re-target
          // mid-flight continues from exactly where the cursor is, instead of
          // snapping to the straight-line point along the old path.
          const sm = sayMp[i];
          const fx = fromX[i];
          const fy = fromY[i];
          const sxv = shapeX[i] - fx;
          const syv = shapeY[i] - fy;
          const len = Math.hypot(sxv, syv) || 1;
          const off = curve[i] * Math.sin(sm * Math.PI);
          fromX[i] = fx + sxv * sm + (-syv / len) * off;
          fromY[i] = fy + syv * sm + (sxv / len) * off;
        } else {
          fromX[i] = pts[i].x;
          fromY[i] = pts[i].y;
        }
        sayMp[i] = 0;
      }
    }
    function addRipple(x: number, y: number, strength = 1) {
      ripples.push({
        x,
        y,
        start: performance.now(),
        strength,
        hit: new Uint8Array(pts.length),
      });
      if (ripples.length > 10) ripples.shift();
    }
    function onRipple(e: Event) {
      const d = (e as CustomEvent<{ x: number; y: number; strength?: number }>)
        .detail;
      if (d) addRipple(d.x, d.y, d.strength ?? 1);
    }
    function onSay(e: Event) {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text;
      if (!text) return;
      captureFrom(); // start from wherever the cursors are right now
      loadText(text); // sets shapeX/shapeY/curve/speedMul + reports the box
      saying = true;
      chatFast = true; // a chat reply, snap the cursors into it quicker
      melting = false;
    }
    // steal mode opens: the name is up for grabs
    function onSteal() {
      if (stealing) return;
      captured.fill(0);
      tailCount = 0;
      lastSentCount = -1;
      histLen = 0;
      stealing = true;
      saying = false;
      melting = false;
      morph = 0;
      morphTarget = 0;
      idleState = "name";
      for (let i = 0; i < mp.length; i++) mp[i] = 0;
      lastMove = performance.now();
    }
    function onHush() {
      // hand the stolen cursors back → they arc home via the say-morph path
      if (stealing) {
        if (!wrap) return;
        const wb = wrap.getBoundingClientRect();
        for (let i = 0; i < pts.length; i++) {
          if (captured[i]) {
            fromX[i] = swX[i] - wb.left;
            fromY[i] = swY[i] - wb.top;
          } else {
            fromX[i] = pts[i].x; // never taken → stays put through the melt
            fromY[i] = pts[i].y;
          }
          sayMp[i] = 0;
          shapeX[i] = pts[i].x;
          shapeY[i] = pts[i].y;
          curve[i] = (Math.random() * 2 - 1) * (60 + Math.random() * 120);
          speedMul[i] = 1.6 + Math.random() * 1.4;
        }
        captured.fill(0);
        tailCount = 0;
        stealing = false;
        saying = true;
        chatFast = true;
        melting = true;
        hushAt = performance.now();
        return;
      }
      if (!saying) return;
      captureFrom();
      for (let i = 0; i < pts.length; i++) {
        shapeX[i] = pts[i].x; // melt back to the name
        shapeY[i] = pts[i].y;
        curve[i] = (Math.random() * 2 - 1) * 44;
      }
      melting = true;
      hushAt = performance.now();
    }
    // hovering a nav button spells that section, same morph, no speech bubble
    function onSpell(e: Event) {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text;
      if (!text) return;
      captureFrom();
      loadText(text, false);
      saying = true;
      chatFast = false; // nav-hover spelling keeps the gentle pace
      melting = false;
    }
    let rt = 0;
    function onResize() {
      window.clearTimeout(rt);
      rt = window.setTimeout(build, 180);
    }

    let cancelled = false;
    (document.fonts?.ready ?? Promise.resolve()).then(() => {
      if (cancelled) return;
      readColor();
      mouse.x = window.innerWidth * 0.5;
      mouse.y = window.innerHeight * 0.42;
      lastMove = performance.now();
      build();
      raf = requestAnimationFrame(frame);
    });
    window.addEventListener("pointermove", onMove);
    window.addEventListener("resize", onResize);
    window.addEventListener("theme:change", readColor);
    window.addEventListener("kinetic:burst", onRave);
    window.addEventListener("kinetic:ripple", onRipple);
    window.addEventListener("kinetic:spell", onSpell);
    window.addEventListener("kinetic:unspell", onHush);
    window.addEventListener("piam:say", onSay);
    window.addEventListener("piam:steal", onSteal);
    window.addEventListener("piam:hush", onHush);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(rt);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("theme:change", readColor);
      window.removeEventListener("kinetic:burst", onRave);
      window.removeEventListener("kinetic:ripple", onRipple);
      window.removeEventListener("kinetic:spell", onSpell);
      window.removeEventListener("kinetic:unspell", onHush);
      window.removeEventListener("piam:say", onSay);
      window.removeEventListener("piam:steal", onSteal);
      window.removeEventListener("piam:hush", onHush);
    };
  }, []);

  return (
    <div ref={wrapRef} className="nameLetters">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 2,
        }}
      />
    </div>
  );
}
