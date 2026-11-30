import type { FlockSpec } from "@/lib/flock";
import { GAMES, type GameName } from "@/lib/games";

/** Words the flock knows how to act out. First spelling is the one we suggest. */
export type Act =
  | "rain" | "snow" | "fire" | "heart" | "clock" | "eyes" | "galaxy"
  | "birds" | "tornado" | "fall" | "wave" | "boom";

const ACTS: Record<Act, string[]> = {
  rain: ["rain", "storm", "umbrella"],
  clock: ["clock", "time", "late"],
  eyes: ["eyes", "look", "see", "watch"],
  wave: ["wave", "surf", "ocean", "sea", "beach"],
  heart: ["heart", "love", "ily"],
  fall: ["gravity", "fall", "drop"],
  galaxy: ["galaxy", "space", "stars", "night"],
  fire: ["fire", "hot", "burn", "lit"],
  birds: ["birds", "fly", "flock"],
  tornado: ["tornado", "spin", "wind"],
  snow: ["snow", "cold", "winter"],
  boom: ["boom", "explode", "bang"],
};
/** What floats past on the home page: a picture, or a game. */
export const PICKS: { say: string; cut?: string; game?: GameName }[] = [
  { say: "tiger", cut: "tiger" },
  { say: "play snake", game: "snake" },
  { say: "flying pig", cut: "pig" },
  { say: "parrot", cut: "parrot" },
  { say: "play paddles", game: "paddles" },
  { say: "astronaut on a horse", cut: "astronaut" },
  { say: "hamburger", cut: "hamburger" },
  { say: "cats vs dogs", cut: "cat" },
  { say: "play bricks", game: "bricks" },
  { say: "teddy bear", cut: "teddy-bear" },
  { say: "army of penguins", cut: "penguin" },
  { say: "play swarm", game: "swarm" },
  { say: "elephant on a bicycle", cut: "elephant" },
  { say: "pineapple", cut: "pineapple" },
  { say: "play rocks", game: "rocks" },
  { say: "owl", cut: "owl" },
  { say: "shark chasing fish", cut: "clownfish" },
  { say: "play hop", game: "hop" },
];

const HUE: Partial<Record<Act, string>> = {
  fire: "#c01a2b", heart: "#d81e5b", wave: "#0b6b7d", galaxy: "#6a3fb0", snow: "#3f7fb5", tornado: "#4d5c75", rain: "#2a6fb0", birds: "#1f2f4d",
};

const SAY: Record<string, FlockSpec> = {
  hi: { kind: "text", text: "hey you" },
  hello: { kind: "text", text: "hey you" },
  hey: { kind: "text", text: "hey you" },
  sleep: { kind: "text", text: "zzz" },
  piam: { kind: "photo", src: "/me/portrait.png" },
  me: { kind: "photo", src: "/me/portrait.png" },
  cursor: { kind: "arrow" },
  // found you
  "hello world": { kind: "text", text: "hi world" },
  "knock knock": { kind: "text", text: "who's there" },
  marco: { kind: "text", text: "polo" },
  thanks: { kind: "text", text: "any time" },
  "thank you": { kind: "text", text: "any time" },
  lol: { kind: "text", text: "haha" },
  haha: { kind: "text", text: "lol" },
  sudo: { kind: "text", text: "nice try" },
  undo: { kind: "text", text: "no" },
  "ctrl z": { kind: "text", text: "no" },
  "404": { kind: "text", text: "found it" },
  "42": { kind: "text", text: "the answer" },
  help: { kind: "text", text: "type a thing" },
  bye: { kind: "text", text: "wait" },
  boo: { kind: "text", text: "aaah" },
  bored: { kind: "game", name: "rocks" },
  "barrel roll": { kind: "text", text: "wheeee" },
  "do a barrel roll": { kind: "text", text: "wheeee" },
  "upside down": { kind: "text", text: "whoa" },
  "are you ai": { kind: "text", text: "just cursors" },
  party: { kind: "text", text: "party" },
};

export function answer(typed: string): FlockSpec | null {
  const w = typed.trim().toLowerCase().replace(/[!?.]+$/, "");
  if (SAY[w]) return SAY[w];
  const g = w.replace(/^(play|game of|start) /, "").replace(/ game$/, "");
  if (w === "snake") return null; // the animal, unless you ask to play it
  for (const [name, q] of Object.entries(GAMES)) if (q.words.includes(g)) return { kind: "game", name: name as GameName };
  if (w === "game" || w === "games" || w === "play" || w === "arcade") return { kind: "game", name: "snake" };
  for (const [name, list] of Object.entries(ACTS)) if (list.includes(w)) return { kind: "act", name: name as Act, hue: HUE[name as Act] };
  return null;
}
