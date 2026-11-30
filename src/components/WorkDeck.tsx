"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ViewTransition } from "@/lib/viewTransition";
import { SCENES } from "@/content/scenes";
import { reelChapters, reelItems, type ReelItem } from "@/content/work";

/**
 * THE WORK, one build per screen, scrolled through at 1:1.
 *
 * No snap, no hiding: the page scrolls naturally, so you can always see the
 * next project easing in and the last one easing out. Each build gets a big
 * readable title, one sentence, and its live site in a frame. The accent
 * colour of whichever build is nearest the centre washes the whole page.
 */

// The main builds each get a full screen; hackathon + design work live on
// the shelf at the bottom.
const builds = reelItems.filter((it) => it.isBuild);
const shelf = reelChapters.filter((c) => c.id !== "main" && c.items.length > 0);

export default function WorkDeck() {
  const mainRef = useRef<HTMLElement | null>(null);
  const pageEls = useRef<Map<string, HTMLElement>>(new Map());

  const [activeSlug, setActiveSlug] = useState<string>(
    builds[0]?.project.slug ?? "",
  );

  const i = SCENES.findIndex((s) => s.id === "work");
  const prev = SCENES[(i - 1 + SCENES.length) % SCENES.length];
  const next = SCENES[(i + 1) % SCENES.length];

  // paint the page with the active project's accent
  const applyWash = useCallback((accent: string | null) => {
    const m = mainRef.current;
    if (m) {
      if (accent) m.style.setProperty("--wash", accent);
      m.dataset.washing = accent ? "on" : "off";
    }
  }, []);

  // active = the build whose centre is nearest the viewport centre. Drives the
  // wash, the dots rail, and which live demo is mounted.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      const mid = window.innerHeight / 2;
      let best: ReelItem | null = null;
      let bestD = Infinity;
      for (const item of builds) {
        const el = pageEls.current.get(item.project.slug);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - mid);
        if (d < bestD) {
          bestD = d;
          best = item;
        }
      }
      if (best) {
        const slug = best.project.slug;
        setActiveSlug((p) => (p === slug ? p : slug));
        applyWash(best.accent);
      }
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [applyWash]);

  const scrollTo = useCallback((slug: string) => {
    pageEls.current
      .get(slug)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <ViewTransition
      enter={{
        "nav-forward": "nav-forward",
        "nav-back": "nav-back",
        default: "scene-in",
      }}
      exit={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
      default="none"
    >
      <main className="deckMain scene-work" data-washing="off" ref={mainRef}>
        <div className="deckWash" aria-hidden />

        <h1 className="srOnly">Work</h1>

        {builds.map((item, idx) => (
          <DeckPage
            key={item.project.slug}
            item={item}
            n={idx + 1}
            active={activeSlug === item.project.slug}
            setEl={(el) => {
              if (el) pageEls.current.set(item.project.slug, el);
              else pageEls.current.delete(item.project.slug);
            }}
          />
        ))}

        {/* the shelf — hackathon one-offs and design work, quicker hits */}
        <section className="deckShelf" aria-label="Hackathon and design work">
          <h2 className="deckShelfTitle">Off the shelf</h2>
          <p className="deckShelfLine">
            Hackathon one-offs and design work. Smaller, faster, still live.
          </p>

          {shelf.map((ch) => (
            <div
              className="deckShelfGroup"
              key={ch.id}
              style={{ ["--accent" as string]: ch.color }}
            >
              <h3 className="deckShelfLabel">
                <span className="deckShelfDot" aria-hidden />
                {ch.label}
                <span className="deckShelfBlurb">{ch.blurb}</span>
              </h3>
              <div className="deckShelfGrid">
                {ch.items.map(({ project: p, shots }) => {
                  const inner = (
                    <>
                      <span className="deckCardShot">
                        {shots[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={shots[0]} alt="" loading="lazy" draggable={false} />
                        ) : (
                          <span className="deckCardEmpty">{p.title}</span>
                        )}
                      </span>
                      <span className="deckCardBody">
                        <span className="deckCardTitle">
                          {p.title}
                          {p.href && <span aria-hidden> ↗</span>}
                        </span>
                        <span className="deckCardLine">{p.tagline}</span>
                        <span className="deckCardYear">{p.year}</span>
                      </span>
                    </>
                  );
                  return p.href ? (
                    <a
                      key={p.slug}
                      className="deckCard"
                      href={p.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {inner}
                    </a>
                  ) : (
                    <div key={p.slug} className="deckCard">
                      {inner}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        {/* progress rail, one node per project, current is lit */}
        <aside className="deckDots" data-ui aria-label="Jump to a project">
          {builds.map((item) => (
            <button
              key={item.project.slug}
              className={`deckDot${activeSlug === item.project.slug ? " is-on" : ""}`}
              style={{ ["--accent" as string]: item.accent }}
              aria-label={item.project.title}
              aria-current={activeSlug === item.project.slug ? "true" : undefined}
              onClick={() => scrollTo(item.project.slug)}
            >
              <span className="deckDotLabel">{item.project.title}</span>
            </button>
          ))}
        </aside>

        <nav className="sceneRail deckRail" data-ui>
          <Link href={prev.href} className="railLink" transitionTypes={["nav-back"]}>
            <span className="railArrow" aria-hidden>←</span>
            <span className="railLabel">{prev.label}</span>
          </Link>
          <span className="railPos">
            {String(i + 1).padStart(2, "0")}
            <span className="railSlash"> / </span>
            {String(SCENES.length).padStart(2, "0")}
          </span>
          <Link href={next.href} className="railLink railNext" transitionTypes={["nav-forward"]}>
            <span className="railLabel">{next.label}</span>
            <span className="railArrow" aria-hidden>→</span>
          </Link>
        </nav>
      </main>
    </ViewTransition>
  );
}

/* ── one project = one screen ─────────────────────────────────────────────── */
function DeckPage({
  item,
  n,
  active,
  setEl,
}: {
  item: ReelItem;
  n: number;
  active: boolean;
  setEl: (el: HTMLElement | null) => void;
}) {
  const { project: p, accent, shots } = item;
  const [idx, setIdx] = useState(0);
  const [demoLoaded, setDemoLoaded] = useState(false);
  const stats = p.metrics?.slice(0, 3) ?? [];

  // the live demo mounts only while this page is active; when active flips,
  // reset the loaded flag during render (no effect needed) so scrolling back
  // re-shows the poster until the fresh iframe paints.
  const [prevActive, setPrevActive] = useState(active);
  if (prevActive !== active) {
    setPrevActive(active);
    setDemoLoaded(false);
  }

  // cycle the poster screenshots while active (until the live demo takes over)
  useEffect(() => {
    if (!active || demoLoaded || shots.length < 2) return;
    const id = window.setInterval(
      () => setIdx((f) => (f + 1) % shots.length),
      1500,
    );
    return () => {
      window.clearInterval(id);
      setIdx(0);
    };
  }, [active, demoLoaded, shots.length]);

  const href = `/work/${p.slug}`;
  const morph = () => {
    const t = document.getElementById(`deck-title-${p.slug}`);
    if (t) t.style.viewTransitionName = "project-hero";
  };

  return (
    <section
      ref={setEl}
      className={`deckPage${active ? " is-active" : ""}`}
      data-slug={p.slug}
      style={{ ["--accent" as string]: accent }}
      aria-label={p.title}
    >
      <div className="deckHead">
        <p className="deckMeta">
          <span>{p.year}</span>
          {p.role && (
            <>
              <span className="deckMetaSep" aria-hidden>·</span>
              <span>{p.role}</span>
            </>
          )}
        </p>

        <h2 className="deckTitle" id={`deck-title-${p.slug}`}>
          <Link href={href} transitionTypes={["nav-forward"]} onClick={morph}>
            {p.title}
          </Link>
        </h2>

        <p className="deckTagline">{p.tagline}</p>
      </div>

      {/* the live, interactive demo (poster screenshots underneath). Projects
          with no site and no shots show their highlights instead of a frame. */}
      {shots.length > 0 || p.href ? (
        <div className="deckScreen">
          {shots.map((src, si) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt=""
              loading={n <= 2 ? "eager" : "lazy"}
              className={`deckScreenImg${si === idx ? " is-on" : ""}`}
              draggable={false}
            />
          ))}

          {/* live site, loads only for the active project, one at a time */}
          {p.href && active && (
            <iframe
              className="deckDemo"
              src={p.href}
              title={`${p.title}, live demo`}
              loading="lazy"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              data-loaded={demoLoaded ? "" : undefined}
              onLoad={() => setDemoLoaded(true)}
            />
          )}
          {p.href && (
            <span
              className="deckDemoTag"
              data-live={active && demoLoaded ? "" : undefined}
              aria-hidden
            >
              {active && demoLoaded ? "● live" : "loading…"}
            </span>
          )}
          {p.href && (
            <a
              className="deckDemoOpen"
              href={p.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${p.title} live in a new tab`}
            >
              <span>Open live ↗</span>
            </a>
          )}
        </div>
      ) : (
        (p.highlights?.length ?? 0) > 0 && (
          <ul className="deckPoints">
            {p.highlights!.slice(0, 3).map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        )
      )}

      <div className="deckFoot">
        {stats.length > 0 && (
          <ul className="deckStats">
            {stats.map((m) => (
              <li className="deckStat" key={m.label}>
                <span className="deckStatVal">{m.value}</span>
                <span className="deckStatLbl">{m.label.toLowerCase()}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="deckActions">
          <Link
            href={href}
            className="deckOpen"
            transitionTypes={["nav-forward"]}
            onClick={morph}
          >
            Read the story <span aria-hidden>→</span>
          </Link>
          {p.href && (
            <a
              className="deckLink"
              href={p.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              Visit {p.cta ?? "site"} <span aria-hidden>↗</span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
