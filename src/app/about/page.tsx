import type { Metadata } from "next";
import Image from "next/image";
import Builder from "@/components/Builder";
import Onward from "@/components/Onward";
import Portrait from "@/components/Portrait";
import { about, person, photos, skills } from "@/content/portfolio";

export const metadata: Metadata = { title: `About · ${person.first} ${person.last}` };

const ALT = ["On a rocky beach in a wetsuit, holding a surfboard", "At a market, wearing a fur hat", "Watching the sun set over the water"];

export default function AboutPage() {
  const [lead, ...rest] = about;
  return (
    <main id="main" className="page about">
      <Builder />
      <section className="aboutTop">
        <div className="aboutText">
          <h1>
            <span data-guide>I&rsquo;m {person.first}.</span>
          </h1>
          <p className="lead">{lead}</p>
          {rest.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p className="quiet">
            {person.location}. {person.role}.
          </p>
        </div>
        <Portrait />
      </section>

      <section className="aboutPhotos" aria-label="Photos">
        {photos.map((src, i) => (
          <div key={src} className="snap" data-whole>
            <Image src={src} alt={ALT[i] ?? ""} width={1400} height={1866} sizes="(max-width: 700px) 36vw, 26vw" />
          </div>
        ))}
      </section>

      <section className="aboutKit" aria-labelledby="kit">
        <h2 id="kit">What I work with</h2>
        <dl>
          {skills.map((g) => (
            <div key={g.label}>
              <dt>{g.label}</dt>
              <dd>{g.items.join(", ")}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Onward href="/work" label="My work" />
    </main>
  );
}
