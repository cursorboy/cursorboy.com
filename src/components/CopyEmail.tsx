"use client";

import { useState } from "react";

export default function CopyEmail({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "yes" | "no">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setState("yes");
    } catch {
      setState("no");
    }
    window.setTimeout(() => setState("idle"), 2400);
  };
  return (
    <p className="mail">
      <a href={`mailto:${email}`} data-guide>
        {email}
      </a>
      <button type="button" onClick={copy} aria-live="polite">
        {state === "yes" ? "Copied" : state === "no" ? "Couldn't copy" : "Copy"}
      </button>
    </p>
  );
}
