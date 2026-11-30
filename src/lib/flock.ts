import { useEffect, type RefObject } from "react";
import type { Act } from "@/lib/words";
import type { GameName } from "@/lib/games";
import type { Scene } from "@/lib/scene";

/**
 * What the flock is being right now. A page hands over an element and a spec;
 * the flock flies to it and stays glued to it while the page scrolls.
 */
export type FlockSpec = { hue?: string } & (
  | { kind: "text"; text: string }
  | { kind: "photo"; src: string }
  | { kind: "logo"; src: string } // any picture, in its own colours
  | { kind: "scene"; scene: Scene } // anything: see scene.ts
  | { kind: "game"; name: GameName }
  | { kind: "act"; name: Act } // acts a word out, see words.ts
  | { kind: "emblem"; slug: string } // a project's emblem, see emblems.ts
  | { kind: "climb" } // a small rising path
  | { kind: "arrow" } // one giant cursor, tip at the element's top left
);

/** The water, for anything else that floats on it. */
export const pool: {
  slope: ((x: number, y: number, out: { x: number; y: number; px: number; py: number }) => boolean) | null;
  poke: ((x: number, y: number, a?: number) => void) | null;
} = { slope: null, poke: null };

type Target = { el: HTMLElement; spec: FlockSpec };
let current: Target | null = null;
const subs = new Set<(t: Target | null) => void>();

/** On the landing page, pointing at a page turns the flock into a hint of it. */
export function hint(id: string | null) {
  window.dispatchEvent(new CustomEvent("flock:hint", { detail: id }));
}
/** Change the page's accent without changing shape. */
export function setHue(hex: string) {
  window.dispatchEvent(new CustomEvent("flock:hue", { detail: hex }));
}
export function setFlock(el: HTMLElement, spec: FlockSpec) {
  current = { el, spec };
  subs.forEach((f) => f(current));
}
export function onFlock(f: (t: Target | null) => void) {
  subs.add(f);
  if (current) f(current);
  return () => {
    subs.delete(f);
  };
}
/** Form `spec` on `ref` whenever this mounts or the spec changes. */
export function useFlock(ref: RefObject<HTMLElement | null>, spec: FlockSpec, on = true) {
  const key = JSON.stringify(spec);
  useEffect(() => {
    if (on && ref.current) setFlock(ref.current, JSON.parse(key));
  }, [ref, key, on]);
}
