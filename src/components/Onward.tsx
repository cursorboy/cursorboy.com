import Link from "next/link";

/** Where to go next: just the words. */
export default function Onward({ href, label }: { href: string; label: string }) {
  return (
    <p className="onward">
      <Link href={href}>
        {label}
        <svg viewBox="0 0 64 40" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 20h52M42 5l15 15-15 15" />
        </svg>
      </Link>
    </p>
  );
}
