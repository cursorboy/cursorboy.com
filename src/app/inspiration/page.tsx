import type { Metadata } from "next";
import Builder from "@/components/Builder";
import { inspirations } from "@/content/portfolio";

export const metadata: Metadata = { title: "The wall I steal from" };

/** Off the nav for now, but the page still answers. */
export default function InspirationPage() {
  return (
    <main id="main" className="page">
      <Builder />
      <section className="inspo">
        <h1>The wall I steal from</h1>
        <ul>
          {inspirations.map((it) => (
            <li key={it.title}>
              <div>
                <h2>
                  {it.href ? (
                    <a href={it.href} target="_blank" rel="noreferrer">
                      {it.title}
                    </a>
                  ) : (
                    it.title
                  )}
                </h2>
                {it.by && <span className="quiet">{it.by}</span>}
              </div>
              {it.note && <p>{it.note}</p>}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
