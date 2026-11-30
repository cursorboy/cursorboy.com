import type { Metadata } from "next";
import credits from "@/content/credits.json";
import { person } from "@/content/portfolio";

export const metadata: Metadata = { title: `Picture credits · ${person.first} ${person.last}` };

/** The photos the cursors paint from. CC BY asks for this; the rest just deserve it. */
export default function Credits() {
  return (
    <main id="main" className="page credits">
      <h1>Picture credits</h1>
      <p>The cursors paint from these photographs. Each had its background removed, was cropped, and sometimes turned to face the other way.</p>
      <ul>
        {credits.map((c) => (
          <li key={c.slug}>
            {c.slug.replace(/-/g, " ")}:{" "}
            <a href={c.page} rel="noopener noreferrer">
              {c.title || "photo"}
            </a>
            {c.by && ` by ${c.by}`},{" "}
            {c.licence === "CC BY 2.0" ? (
              <a href="https://creativecommons.org/licenses/by/2.0/" rel="license noopener noreferrer">
                CC BY 2.0
              </a>
            ) : (
              c.licence
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
