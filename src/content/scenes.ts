// One source of truth for the pages. Order = order on the landing page,
// in the header, and in each page's "next" link.

export type SceneId = "about" | "work" | "experience" | "contact";

export type Scene = {
  id: SceneId;
  label: string;
  line: string; // what you get there, in a few words
  href: string;
  hue: string; // what the flock wears there
};

export const SCENES: Scene[] = [
  { id: "about", label: "About", line: "who this is", href: "/about", hue: "#0a7a4b" },
  { id: "work", label: "Work", line: "things I built", href: "/work", hue: "#b01e2e" },
  { id: "experience", label: "Experience", line: "2017 to now", href: "/experience", hue: "#6a3fb0" },
  { id: "contact", label: "Let's talk", line: "say something", href: "/contact", hue: "#0b6b7d" },
];

export const HOME_HUE = "#2447d8";
export const hueFor = (path: string) => SCENES.find((s) => path.startsWith(s.href))?.hue ?? HOME_HUE;
