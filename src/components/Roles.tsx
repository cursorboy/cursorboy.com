"use client";

import { useEffect, useRef, useState } from "react";
import { setFlock } from "@/lib/flock";
import { experience, type Role } from "@/content/portfolio";

// research is a job too
const NAMES = { job: "Jobs", club: "Clubs and organizations", contest: "Competitions" } as const;
const MINE = { job: "#2447d8", club: "#0a7a4b", contest: "#a0148f" } as const;
const newest = [...experience].reverse();
const GROUPS = (Object.keys(NAMES) as (keyof typeof NAMES)[]).map((k) => ({ k, label: NAMES[k], list: newest.filter((r) => r.kind === k) }));
const ROLES = GROUPS.flatMap((g) => g.list);
// the years it ran, as a column: "Jun 2024 – Sep 2024" is just 2024
const when = (span: string) => {
  const y = [...new Set(span.match(/\d{4}/g) ?? [])];
  return y.length ? y.join(" to ") + (/now/i.test(span) ? " to now" : "") : "";
};

/**
 * All of it on one screen, in three kinds, newest first in each. Point at one and
 * the cursors become its mark.
 */
export default function Roles() {
  const spot = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const r = ROLES[at];

  useEffect(() => {
    const t = window.setTimeout(() => {
      const q = ROLES[at];
      if (spot.current) setFlock(spot.current, q.logo ? { kind: "logo", src: q.logo, hue: q.hue } : { kind: "emblem", slug: q.mark ?? "role-flag", hue: q.hue });
    }, 160);
    return () => clearTimeout(t);
  }, [at]);

  return (
    <div className="roles">
      <div className="rolesList">
        {GROUPS.map((g) => (
          <section key={g.k} className="rolesGroup" style={{ ["--mine" as string]: MINE[g.k] }} aria-labelledby={`r-${g.k}`}>
            <h2 id={`r-${g.k}`}>{g.label}</h2>
            <ol>
              {g.list.map((x) => {
                const i = ROLES.indexOf(x);
                return (
                  <li key={x.org + x.title}>
                    <button
                      type="button"
                      aria-pressed={at === i}
                      data-at={at === i || undefined}
                      data-guide={at === i || undefined}
                      onPointerEnter={(e) => e.pointerType === "mouse" && setAt(i)}
                      onFocus={() => setAt(i)}
                      onClick={() => setAt(i)}
                    >
                      <span className="rolesOrg">{x.org}</span>
                      <span className="rolesTitle">{x.title}</span>
                      <span className="rolesWhen">{when(x.span)}</span>
                    </button>
                    {at === i && (
                      <div className="rolesText rolesIn" data-still>
                        <Detail r={x} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
      <section className="rolesSide" aria-live="polite">
        <div className="rolesSpot" ref={spot} aria-hidden />
        <div className="rolesText" key={at} data-still>
          <Detail r={r} />
        </div>
      </section>
    </div>
  );
}

function Detail({ r }: { r: Role }) {
  return (
    <>
      <h2 className="rolesName">{r.title}</h2>
      <p className="quiet">{r.span === "Scouting" ? "" : r.span.replace(" – ", " to ").replace("to Now", "to now")}</p>
      {r.bullets?.length ? (
        <ul>
          {r.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      ) : (
        r.note && <p>{r.note}</p>
      )}
    </>
  );
}
