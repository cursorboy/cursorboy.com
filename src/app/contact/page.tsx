import type { Metadata } from "next";
import Builder from "@/components/Builder";
import Link from "next/link";
import CopyEmail from "@/components/CopyEmail";
import FlockFrame from "@/components/FlockFrame";
import { links, person } from "@/content/portfolio";

export const metadata: Metadata = { title: `Let's talk · ${person.first} ${person.last}` };

export default function ContactPage() {
  return (
    <main id="main" className="page talk">
      <Builder />
      <div className="talkText">
        <h1>Let&rsquo;s make something.</h1>
        <CopyEmail email={person.email} />
        <ul>
          {links
            .filter((l) => l.label !== "Email")
            .map((l) => (
              <li key={l.label}>
                <a href={l.href} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                  {l.label}
                </a>
              </li>
            ))}
        </ul>
        <p className="quiet talkCredits">
          <Link href="/credits">Picture credits</Link>
        </p>
      </div>
      <FlockFrame spec={{ kind: "arrow" }} className="talkArrow" />
    </main>
  );
}
