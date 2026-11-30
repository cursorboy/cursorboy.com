"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Drift from "@/components/Drift";
import { hueFor, type SceneId } from "@/content/scenes";
import { person } from "@/content/portfolio";
import { setFlock, type FlockSpec } from "@/lib/flock";
import { GAMES } from "@/lib/games";
import { Pad } from "@/lib/icons";
import { compose, cutUrl, depthUrl, type Scene } from "@/lib/scene";
import { PICKS, answer } from "@/lib/words";

const FlagGame = dynamic(() => import("@/components/FlagGame"), { ssr: false });

// Hover a page and the flock becomes a hint of it.
const HINT: Record<SceneId, FlockSpec> = {
  about: { kind: "photo", src: "/me/portrait.png", hue: hueFor("/about") },
  work: { kind: "text", text: "i made this", hue: hueFor("/work") },
  experience: { kind: "climb", hue: hueFor("/experience") },
  contact: { kind: "text", text: "hi!", hue: hueFor("/contact") },
};
const NAME: FlockSpec = { kind: "text", text: `${person.first} ${person.last}`.toLowerCase() };
const MAX = 44;

let things: Promise<Record<string, string>> | null = null;
const vocabulary = () => (things ??= import("@/content/things.json").then((m) => m.default as Record<string, string>));
const asked = new Map<string, Scene | null>();
async function ask(q: string, signal: AbortSignal): Promise<Scene | null> {
  if (asked.has(q)) return asked.get(q)!;
  try {
    const r = await fetch(`/api/build?q=${encodeURIComponent(q)}`, { signal });
    const s = r.status === 200 ? ((await r.json()) as Scene) : null;
    if (s || r.headers.get("x-why") === "empty") asked.set(q, s);
    return s;
  } catch {
    return null;
  }
}

export default function Landing() {
  const nameRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastKey = useRef(0);
  const now = useRef(false); // picked, not typed
  const [hot, setHot] = useState<SceneId | null>(null);
  const [typed, setTyped] = useState("");
  const [made, setMade] = useState<{ q: string; scene: Scene } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [flag, setFlag] = useState(false);
  const [typing, setTyping] = useState(false); // the toys are only out while you are
  const [over, setOver] = useState<number | null>(null); // on the shelf
  const [idle, setIdle] = useState(0); // which one the line is suggesting
  const [chars, setChars] = useState(0);
  const [hud, setHud] = useState<{ score: number; over: boolean }>({ score: 0, over: false });

  // nobody moves until you've stopped for breath: no chasing half a word
  const q = typed.trim().toLowerCase();
  const [said, setSaid] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setSaid(typed), typed && said !== typed && !now.current ? 480 : 0);
    now.current = false;
    return () => clearTimeout(t);
  }, [typed, said]);
  const [spell, setSpell] = useState("");
  const act = answer(said);
  const game = act?.kind === "game" ? act.name : null;
  const scene = made && made.q === q ? made.scene : null;
  const spec: FlockSpec = game && act ? act : hot ? HINT[hot] : (act ?? (scene ? { kind: "scene", scene } : q && spell ? { kind: "text", text: spell } : NAME));
  const key = JSON.stringify(spec);
  // still working it out: stay as we are
  const hold = !!q && !act && !scene && !hot && spell !== typed.trim();

  useEffect(() => {
    if (hold) return;
    const s = JSON.parse(key) as FlockSpec;
    const el = s.kind === "photo" ? faceRef.current : nameRef.current;
    if (el) setFlock(el, s);
  }, [key, hold]);

  const reset = useCallback(() => {
    setTyped("");
    setTyping(false);
    setSpell("");
    setMade(null);
    setHot(null);
    if (inputRef.current) {
      inputRef.current.value = "";
      inputRef.current.blur();
    }
  }, []);

  // work out how to build it: what we know, then the model, then just spell it
  useEffect(() => {
    const say = said.trim();
    if (!q || say.toLowerCase() !== q || answer(q)) return;
    const stop = new AbortController();
    const timers: number[] = [];
    // spell it first; what it becomes, it becomes from the word
    const began = performance.now();
    const become = async (scene: Scene) => {
      // its pictures come down while the word is being spelled; if one won't, keep
      // asking, and stay a word until it does
      const get = (src: string) => {
        const i = new Image();
        i.src = src;
        return i.decode();
      };
      scene.parts.forEach((p) => get(depthUrl(p)).catch(() => {}));
      for (let wait = 700; ; wait = Math.min(8000, wait * 1.7)) {
        try {
          await Promise.all(scene.parts.map((p) => get(cutUrl(p))));
          break;
        } catch {
          await new Promise((r) => timers.push(window.setTimeout(r, wait)));
          if (stop.signal.aborted) return;
        }
      }
      if (stop.signal.aborted) return;
      const left = 1500 - (performance.now() - began);
      timers.push(window.setTimeout(() => setMade({ q, scene }), Math.max(0, left)));
    };
    timers.push(
      window.setTimeout(async () => {
        setSpell(say);
        if (q === "ctf") return;
        const s = compose(q, await vocabulary());
        if (stop.signal.aborted) return;
        if (s) return become(s);
        if (q.length < 3) return;
        timers.push(
          window.setTimeout(async () => {
            setThinking(true);
            const m = await ask(q, stop.signal);
            if (stop.signal.aborted) return;
            setThinking(false);
            if (m) become(m);
          }, 500),
        );
      }, 0),
    );
    return () => {
      stop.abort();
      setThinking(false);
      timers.forEach(clearTimeout);
    };
  }, [q, said]);

  // the empty line types its own suggestions, so it is plain what it's for
  const ghost = PICKS[over ?? idle].say;
  useEffect(() => {
    if (q || over !== null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // types it, leaves it a while, rubs it out, thinks, goes on
    let n = 0, wait = 8, back = false;
    const t = window.setInterval(() => {
      if (document.hidden || wait-- > 0) return;
      if (!back) {
        setChars(++n);
        wait = ghost[n - 1] === " " ? 3 : 1 + ((n * 7) % 3 === 0 ? 1 : 0);
        if (n >= ghost.length) {
          back = true;
          wait = 70;
        }
      } else if (n > 0) setChars(--n);
      else {
        back = false;
        setIdle((i) => (i + 1) % PICKS.length);
      }
    }, 34);
    return () => clearInterval(t);
  }, [q, over, ghost]);

  // no box to find: just type, anywhere on the page
  useEffect(() => {
    if (flag) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || (game && e.key === "Backspace")) return reset();
      if (game || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
      const free = !(e.target instanceof Element && e.target.closest("a, button, [role=spinbutton]"));
      if (e.key === "Enter" && free && !typed) return setTyped(PICKS[idle].say);
      if (e.key === "Backspace") setTyped((t) => t.slice(0, -1));
      else if (e.key.length === 1 && (e.key !== " " || typed)) {
        if (e.key === " ") e.preventDefault();
        if (!free) (document.activeElement as HTMLElement | null)?.blur(); // you're typing now
        // a pause means a new thought
        const fresh = e.key !== " " && e.timeStamp - lastKey.current > 6000;
        lastKey.current = e.timeStamp;
        setTyping(true);
        setTyped((t) => ((fresh ? "" : t) + e.key.toLowerCase()).slice(0, MAX).trimStart());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flag, game, typed, idle, reset]);

  // press anywhere else and you're done typing
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest(".homeAsk, .drift"))) setTyping(false);
    };
    window.addEventListener("pointerdown", on);
    return () => window.removeEventListener("pointerdown", on);
  }, []);

  // some words do something to the whole page
  useEffect(() => {
    const el = document.querySelector("main");
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (/barrel roll$/.test(q)) document.documentElement.animate({ rotate: ["0deg", "360deg"] }, { duration: 1500, delay: 900, easing: "ease-in-out" });
    if (q === "upside down") document.documentElement.animate([{ rotate: "0deg" }, { rotate: "180deg", offset: 0.2 }, { rotate: "180deg", offset: 0.8 }, { rotate: "360deg" }], { duration: 5000, delay: 900, easing: "ease-in-out" });
    if (q === "party") window.dispatchEvent(new Event("stray:parade"));
  }, [q]);

  // it stays until you rub it out; only the hidden game moves things along
  useEffect(() => {
    if (q !== "ctf") return;
    const t = window.setTimeout(() => {
      setFlag(true);
      reset();
    }, 1600);
    return () => window.clearTimeout(t);
  }, [q, reset]);

  useEffect(() => {
    const on = (e: Event) => setHot((e as CustomEvent<SceneId | null>).detail);
    window.addEventListener("flock:hint", on);
    return () => window.removeEventListener("flock:hint", on);
  }, []);
  useEffect(() => {
    const on = (e: Event) => setHud((e as CustomEvent<{ score: number; over: boolean }>).detail);
    window.addEventListener("flock:game", on);
    return () => window.removeEventListener("flock:game", on);
  }, []);

  const pick = useCallback((w: string) => {
    setMade(null);
    setHot(null);
    setSpell("");
    now.current = true;
    lastKey.current = 0;
    setTyping(true);
    setTyped(w);
  }, []);

  return (
    <main id="main" className="home" data-game={game || undefined} data-solid={(scene && !hot) || undefined}>
      <h1 className="srOnly">
        {person.first} {person.last}, {person.role}
      </h1>
      <div className="homeField" ref={nameRef} aria-hidden>
        <div className="homeFace" ref={faceRef} />
      </div>

      <div className="homeLine">
        {!game && <Drift up={!!scene && !hot && typing} onHover={setOver} onPick={pick} />}
        <div className="homeFoot">
          <div className="homeAsk" data-keys={(!q && chars > 0 && chars < ghost.length) || undefined} data-busy={thinking || undefined}>
            {game ? (
              <span className="homeHow">{hud.over ? "Press any key or click to play again" : GAMES[game].how}</span>
            ) : (
              <label>
                <span aria-hidden>
                  {q ? (
                    <b>{typed}</b>
                  ) : (
                    <>
                      Type <i>{over !== null ? ghost : ghost.slice(0, chars)}</i>
                    {PICKS[over ?? idle].game && (over !== null || chars >= ghost.length) && <Pad />}
                    </>
                  )}
                  <s className="homeCaret" />
                </span>
                <input
                  ref={inputRef}
                  className="srOnly"
                  maxLength={MAX}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-label="Type anything and the cursors will build it"
                  onKeyDown={(e) => e.key === "Enter" && !typed && setTyped(PICKS[idle].say)}
                  onFocus={() => setTyping(true)}
                onChange={(e) => setTyped(e.target.value.toLowerCase().replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ""))}
                />
              </label>
            )}
            <button type="button" className="reset" onClick={reset} hidden={!typed}>
              Reset <kbd>esc</kbd>
            </button>
          </div>
          <p className="homeTip">
            {scene && !hot ? (
              <>
                <span className="byMouse">Drag to spin it, hold to pull it in, click to scatter it, double-click to drop it.</span>
                <span className="byTouch">Drag, hold, tap, double-tap, pinch.</span>
              </>
            ) : (
              "\u00a0"
            )}
          </p>
        </div>
        <span className="srOnly" role="status">
          {game ? (hud.over ? `Game over. Score ${hud.score}.` : "") : thinking ? "Working out how to build that" : scene || act ? `Built ${typed}` : ""}
        </span>
      </div>

      {flag && <FlagGame onClose={() => setFlag(false)} />}
    </main>
  );
}
