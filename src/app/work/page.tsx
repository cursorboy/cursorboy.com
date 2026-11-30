import type { Metadata } from "next";
import Builder from "@/components/Builder";
import WorkList from "@/components/WorkList";
import { person } from "@/content/portfolio";

export const metadata: Metadata = { title: `Work · ${person.first} ${person.last}` };

export default function WorkPage() {
  return (
    <main id="main" className="page is-one">
      <Builder />
      <h1 className="srOnly">Work</h1>
      <WorkList />
    </main>
  );
}
