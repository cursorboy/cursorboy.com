"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { setFlock } from "@/lib/flock";
import { reelChapters } from "@/content/work";

const GROUPS = reelChapters.map((c) => ({ id: c.id, label: c.label, list: c.items.map((it) => it.project) }));
const LIST = GROUPS.flatMap((c) => c.list);

/** Every project on one screen. Point at one and the cursors become its symbol. */
export default function WorkList() {
  const spot = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const p = LIST[at];

  // passing over a name on the way to another shouldn't send anyone anywhere
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (spot.current) setFlock(spot.current, { kind: "emblem", slug: LIST[at].slug });
    }, 160);
    return () => clearTimeout(t);
  }, [at]);

  return (
    <div className="pick">
      <div className="pickList">
        {GROUPS.map((c) => (
          <section key={c.id} className="pickGroup" aria-labelledby={`g-${c.id}`}>
            <h2 id={`g-${c.id}`}>{c.label}</h2>
            <ul>
              {c.list.map((x) => {
                const i = LIST.indexOf(x);
                return (
                  <li key={x.slug}>
                    <Link
                      href={`/work/${x.slug}`}
                      data-at={at === i || undefined}
                      data-guide={at === i || undefined}
                      onPointerEnter={(e) => e.pointerType === "mouse" && setAt(i)}
                      onPointerDown={() => setAt(i)}
                      onFocus={() => setAt(i)}
                    >
                      {x.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <div className="pickSide">
        <div className="pickSpot" ref={spot} aria-hidden />
        <p className="pickLine" key={p.slug} data-still>
          {p.tagline}
        </p>
      </div>
    </div>
  );
}
