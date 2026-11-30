"use client";

import { useEffect, useState } from "react";

/**
 * A cutout of Piam who peeks (just his face) from the corner of the home page.
 * Click him and his name is up for grabs: sweep your cursor through the
 * letters and the arrows stick to it, streaming behind you in a ribbon while
 * the name erodes, and Piam gets progressively less okay with it. Click him
 * again (or hit Escape) and everything you took streams back into place.
 */

function reaction(count: number, total: number): string {
  if (count === 0) return "go on, swipe through my name";
  const f = count / Math.max(1, total);
  if (f < 0.05) return "hey. those are mine";
  if (f < 0.2) return "ok that's getting greedy";
  if (f < 0.45) return "you're stealing my whole name";
  if (f < 0.8) return "PUT. THEM. BACK.";
  return "…fine. keep it, cursorboy";
}

export default function PiamPeek() {
  const [stealing, setStealing] = useState(false);
  const [stolen, setStolen] = useState({ count: 0, total: 1 });

  useEffect(() => {
    function onStolen(e: Event) {
      const d = (e as CustomEvent<{ count: number; total: number }>).detail;
      if (d) setStolen(d);
    }
    window.addEventListener("piam:stolen", onStolen);
    return () => window.removeEventListener("piam:stolen", onStolen);
  }, []);

  function stop() {
    window.dispatchEvent(new Event("piam:hush"));
    setStealing(false);
    setStolen({ count: 0, total: 1 });
  }

  function toggle() {
    if (stealing) {
      stop();
    } else {
      window.dispatchEvent(new Event("piam:steal"));
      setStealing(true);
    }
  }

  useEffect(() => {
    if (!stealing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") stop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stealing]);

  const hint = stealing ? reaction(stolen.count, stolen.total) : null;

  return (
    <div className={`piamPeek${stealing ? " is-live" : ""}`} data-ui>
      {hint && (
        // keyed by text so each new reaction pops in fresh
        <span className="piamHint" key={hint} aria-hidden>
          {hint}
        </span>
      )}
      <button
        type="button"
        className="piamPeekBtn"
        onClick={toggle}
        aria-pressed={stealing}
        aria-label={
          stealing
            ? "Give the cursors back"
            : "It's me, Piam. Click, then steal my name with your cursor."
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/me/cutout.png"
          alt=""
          className="piamPeekImg"
          draggable={false}
        />
        <span className="piamShadow" aria-hidden />
      </button>
    </div>
  );
}
