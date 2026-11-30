"use client";

import { useRef } from "react";
import { useFlock, type FlockSpec } from "@/lib/flock";

export default function FlockFrame({
  children,
  className,
  spec,
}: {
  children?: React.ReactNode;
  className?: string;
  spec: FlockSpec;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFlock(ref, spec);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
