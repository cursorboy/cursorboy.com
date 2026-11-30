"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { SCENES } from "@/content/scenes";
import { hint } from "@/lib/flock";

export default function SiteChrome() {
  const pathname = usePathname();
  return (
    <header className="chrome">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Link href="/" className="mark">
        cursorboy
      </Link>
      <nav aria-label="Pages">
        <ul>
          {SCENES.map((s) => (
            <li key={s.id}>
              <Link
                href={s.href}
                aria-current={pathname.startsWith(s.href) ? "page" : undefined}
                onPointerEnter={(e) => e.pointerType === "mouse" && hint(s.id)}
                onPointerLeave={() => hint(null)}
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && hint(s.id)}
                onBlur={() => hint(null)}
              >
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
