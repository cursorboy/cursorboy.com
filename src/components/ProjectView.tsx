import Image from "next/image";
import Builder from "@/components/Builder";
import Onward from "@/components/Onward";
import FlockFrame from "@/components/FlockFrame";
import { projects, projectBySlug } from "@/content/portfolio";

/** What it is, beside its symbol. Then each step beside the screen that shows it. */
export default function ProjectView({ slug }: { slug: string }) {
  const p = projectBySlug(slug);
  if (!p) return null;

  const next = projects[(projects.findIndex((x) => x.slug === slug) + 1) % projects.length];
  const shots = (p.images?.length ? p.images : p.image ? [p.image] : []).map((s) =>
    typeof s === "string" ? { src: s, caption: undefined } : s,
  );
  const [hero, ...rest] = shots;
  const steps = (p.breakdown ?? []).map((b) => ({ ...b, shot: rest.find((s) => s.src === b.image) }));
  const loose = rest.filter((s) => !steps.some((b) => b.shot === s));

  return (
    <main id="main" className="page case">
      <Builder />
      <header className="caseHead">
        <div>
          <h1>
            <span data-guide>{p.title}</span>
          </h1>
          <p className="lead">{p.tagline}</p>
          {p.overview && <p>{p.overview}</p>}
          <p className="quiet">{[p.role ?? p.event, p.year].filter(Boolean).join(", ")}</p>
          {(p.href || p.links) && (
            <p className="caseLinks">
              {p.href && (
                <a href={p.href} target="_blank" rel="noopener noreferrer">
                  {p.cta ?? "Open it"}
                </a>
              )}
              {p.links?.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">
                  {l.label}
                </a>
              ))}
            </p>
          )}
        </div>
        <FlockFrame spec={{ kind: "emblem", slug: p.slug }} className="caseMark" />
      </header>

      {hero && <Shot {...hero} title={p.title} first />}

      {p.metrics && (
        <dl className="caseNums">
          {p.metrics.map((m) => (
            <div key={m.label}>
              <dt>{m.label}</dt>
              <dd>{m.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {p.highlights && (
        <section className="caseBlock">
          <h2>What&rsquo;s in it</h2>
          <ul>
            {p.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </section>
      )}

      {steps.length > 0 && (
        <section className="caseBlock">
          <h2>How it works</h2>
          <ol>
            {steps.map((b) => (
              <li key={b.step}>
                <h3>{b.step}</h3>
                <p>{b.detail}</p>
                {b.shot && <Shot {...b.shot} title={p.title} />}
              </li>
            ))}
          </ol>
        </section>
      )}

      {loose.length > 0 && (
        <section className="caseLoose" aria-label="More screens">
          {loose.map((s) => (
            <Shot key={s.src} {...s} title={p.title} />
          ))}
        </section>
      )}

      {p.stack && <p className="quiet caseStack">Made with {p.stack.join(", ")}.</p>}
      <Onward href={`/work/${next.slug}`} label={next.title} />
    </main>
  );
}

function Shot({ src, caption, title, first }: { src: string; caption?: string; title: string; first?: boolean }) {
  return (
    <figure className={first ? "caseHero" : undefined}>
      <Image src={src} alt={caption ?? `${title} screenshot`} width={1440} height={900} sizes="(max-width: 820px) 88vw, 80vw" loading={first ? "eager" : "lazy"} />
      {caption && <figcaption className="quiet">{caption}</figcaption>}
    </figure>
  );
}
