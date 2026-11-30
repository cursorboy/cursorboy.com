"use client";

import { useEffect, useRef, useState } from "react";
import { useFlock } from "@/lib/flock";

/**
 * Me, in cursors. They part around your pointer, and through the gap you see
 * the real photo. Tap (or press the button) to see all of it.
 */
export default function Portrait() {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useFlock(ref, { kind: "photo", src: "/me/portrait.png" });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--px", `${e.clientX - r.left}px`);
      el.style.setProperty("--py", `${e.clientY - r.top}px`);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <button
      type="button"
      ref={ref}
      className="portrait"
      aria-pressed={open}
      aria-label="Show the real photo of Piam"
      onClick={() => setOpen((o) => !o)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/me/portrait.png" alt="" draggable={false} />
    </button>
  );
}
