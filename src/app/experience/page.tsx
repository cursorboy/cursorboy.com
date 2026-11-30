"use client";

import { useState } from "react";
import Scene from "@/components/Scene";
import { experience } from "@/content/portfolio";

/**
 * Experience — one tree. A single spine runs down the center of the page and
 * every role branches off it as you scroll: professional work to the left,
 * campus & beyond to the right, oldest at the top, now at the bottom. The
 * spine starts at a real acorn and ends at a real White Oak branch (both
 * plates from The North American Sylva, 1810s, public domain; see
 * /public/exp/SOURCES.md), so the page literally grows from seed to oak.
 */

const HUES = {
  pro: { tk: "#41639f", deep: "#2f4a7c" },
  campus: { tk: "#4f8a7b", deep: "#3a685c" },
} as const;

// merge both tracks into one chronology: oldest first, now last
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function startKey(span: string): number {
  const y = span.match(/\d{4}/);
  if (!y) return -1; // "Scouting" opens the story
  const m = span.match(/^([A-Z][a-z]{2}) /);
  const month = m ? MONTHS.indexOf(m[1]) : 5; // bare years land mid-year
  return Number(y[0]) * 12 + month;
}
const roles = [...experience].sort((a, b) => startKey(a.span) - startKey(b.span));

function duration(span: string): string | null {
  const m = span.match(/^([A-Z][a-z]{2}) (\d{4}) – (?:([A-Z][a-z]{2}) (\d{4})|Now)$/);
  if (!m) return null;
  const start = Number(m[2]) * 12 + MONTHS.indexOf(m[1]);
  const now = new Date();
  const end = m[3]
    ? Number(m[4]) * 12 + MONTHS.indexOf(m[3])
    : now.getFullYear() * 12 + now.getMonth();
  const n = end - start + 1; // inclusive, the way LinkedIn counts
  if (n < 1) return null;
  const yrs = Math.floor(n / 12);
  const mos = n % 12;
  return [
    yrs > 0 && `${yrs} yr${yrs > 1 ? "s" : ""}`,
    mos > 0 && `${mos} mo${mos > 1 ? "s" : ""}`,
  ]
    .filter(Boolean)
    .join(" ");
}

// Drawn marks for roles without a logo, one consistent 1.5px stroke.
const MARKS: Record<string, React.ReactNode> = {
  "⚑": (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M6 21V4" />
      <path d="M6 4h11l-2.5 3.5L17 11H6" />
    </svg>
  ),
  "⚜": (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M12 3l7 2.6v5.2c0 4.4-2.9 7.4-7 9.2-4.1-1.8-7-4.8-7-9.2V5.6L12 3z" />
      <path d="M9.4 11.6l2.6-2.6 2.6 2.6-2.6 2.6-2.6-2.6z" />
    </svg>
  ),
  "🏆": (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M8 4h8v6a4 4 0 0 1-8 0V4z" />
      <path d="M8 6H5v1.5A3.5 3.5 0 0 0 8.5 11" />
      <path d="M16 6h3v1.5A3.5 3.5 0 0 1 15.5 11" />
      <path d="M12 14v3M9 20h6M10.5 17h3" />
    </svg>
  ),
};

export default function ExperiencePage() {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <Scene id="experience">
      <section className="oakScene">
        <header className="oakHead">
          <h1 className="oakHeading">
            Where I&rsquo;ve <em>been</em>
          </h1>
          <p className="oakLead">
            One line, oldest at the top. Work branches left, everything else
            branches right. Tap a branch for the details.
          </p>
          <p className="oakLegend" aria-hidden>
            <span className="oakLegendPro">professional</span>
            <span className="oakLegendSep">·</span>
            <span className="oakLegendCampus">campus &amp; beyond</span>
          </p>
        </header>

        <div className="oakTree">
          <figure className="oakSeed" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/exp/acorn.png" alt="" />
            <figcaption>the start</figcaption>
          </figure>

          <ol className="oakList">
            {roles.map((role, i) => {
              const key = role.org + role.title;
              const side = (role.track ?? "pro") === "pro" ? "pro" : "campus";
              const hues = HUES[side];
              const y = role.span.match(/\d{4}/)?.[0] ?? null;
              const prevY =
                i > 0 ? roles[i - 1].span.match(/\d{4}/)?.[0] ?? null : null;
              const marker = y && y !== prevY ? y : null;
              const dur = duration(role.span);
              const about = role.bullets?.join(" ") ?? role.note;
              const hasDetail =
                Boolean(about) || (role.tags?.length ?? 0) > 0;
              const isOpen = open === key;
              return (
                <li
                  key={key}
                  className={`oakRow is-${side}${role.current ? " is-now" : ""}${isOpen ? " is-open" : ""}`}
                  style={{
                    ["--tk" as string]: hues.tk,
                    ["--tk-deep" as string]: hues.deep,
                  }}
                >
                  {marker && (
                    <span className="oakYear" aria-hidden>
                      {marker}
                    </span>
                  )}

                  <div className="oakSlot">
                    <button
                      type="button"
                      className="oakCard"
                      aria-expanded={hasDetail ? isOpen : undefined}
                      disabled={!hasDetail}
                      onClick={() => hasDetail && setOpen(isOpen ? null : key)}
                    >
                      <span className="oakLogo" aria-hidden>
                        {role.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={role.logo} alt="" loading="lazy" />
                        ) : (
                          <span className="oakMono">
                            {(role.mono && MARKS[role.mono]) ?? role.org[0]}
                          </span>
                        )}
                      </span>
                      <span className="oakMain">
                        <span className="oakRole">{role.title}</span>
                        <span className="oakOrg">{role.org}</span>
                        <span className="oakWhen">
                          {role.span}
                          {dur && <span> · {dur}</span>}
                          {role.current && (
                            <span className="oakNowPill">now</span>
                          )}
                        </span>
                      </span>
                      {hasDetail && (
                        <span className="oakMore" aria-hidden>
                          +
                        </span>
                      )}
                    </button>

                    <div className="oakDetail">
                      <div className="oakDetailInner">
                        {about && <p className="oakAbout">{about}</p>}
                        {role.tags && role.tags.length > 0 && (
                          <p className="oakSkills">
                            <strong>Skills:</strong> {role.tags.join(" · ")}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          <figure className="oakCrown">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/exp/oak.png" alt="White Oak plate from The North American Sylva, 1810s" />
            <figcaption className="oakNowCap">Now. Still going.</figcaption>
          </figure>
        </div>
      </section>
    </Scene>
  );
}
