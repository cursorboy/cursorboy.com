import WorkDeck from "@/components/WorkDeck";

/**
 * Work, "The Deck": one build per screen, scrolled through at natural 1:1
 * speed. Nothing snaps or hides, so the next project is always visible easing
 * in. Accent wash follows the active build; its live site loads in a frame.
 * Builds morph into their full case study at /work/[slug].
 */
export default function WorkPage() {
  return <WorkDeck />;
}
