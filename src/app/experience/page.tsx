import type { Metadata } from "next";
import Builder from "@/components/Builder";
import Roles from "@/components/Roles";
import { person } from "@/content/portfolio";

export const metadata: Metadata = { title: `Experience · ${person.first} ${person.last}` };

export default function ExperiencePage() {
  return (
    <main id="main" className="page is-one">
      <Builder />
      <h1 className="srOnly">Experience</h1>
      <Roles />
    </main>
  );
}
