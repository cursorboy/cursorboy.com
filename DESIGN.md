# Design

**One flock.** 7,000 cursors (3,200 on phones) live behind the whole site and never unmount (`Flock.tsx`), drawn on the GPU with the ground they stand on (`lib/surface.ts`).

**Nobody is spawned.** There are always the same number of cursors. Those a shape doesn't need stand exactly on top of those it does, and peel off when they're wanted.

**Clicking is a blast.** One fast ring, and everyone near it is thrown across the window, off the walls, and finds their own way home. On a page, words near it come off, fall to the floor, and the crew fetches them back (`Builder.tsx`).

**They build the page.** `Builder.tsx`: one cursor rules guide lines, then a crew carries the pieces in from every side, slowly, and wanders off in any direction. Headings by the letter, text a few words at a time, screenshots as tiles, snapshots whole with a hand on each corner. Off with reduced motion, without JS, and in browsers without highlights.

**Pictures are solids.** Public-domain and CC photos, cut out (`public/cut`, sources in `content/credits.json`), with a depth map each (`public/cut/d`: relief above, thickness below; made once with Depth Anything V2, Apache 2.0). Every cursor has a place on the front, back or sides and lies along the surface. Drag turns it, scroll or pinch goes closer until you can see them one by one, arrows turn it too. They look up at your hand and part for it.

**Word to model.** What you type is always spelled first, by exactly the cursors that will become the model: nobody is added. One of eight things colours it, all eight before any repeats (`lib/dyes.ts`): pink taps it, purple throws a bucket of paint, a marquee selects it, someone scribbles it in, dominoes, a cannonball, tag, a sneeze. Each cursor rolls over to its new colour; then they lift off and make their own wandering way to their place. No palette. Models are even-sized cursors in about eleven flat colours, not photographs. Drag spins one (hard enough and it sheds cursors), holding gathers it to the finger, a click scatters it, a double-click drops it: all of it comes down, heaps, and lies there before it gets up. It stays until it is deleted.

**It must be what was typed.** A picture stands only for its own word and plain synonyms. If we don't have the thing, the word stays spelled. Never a stand-in.

**Presets** (`Drift.tsx`) stay under the water until a model has loaded, then come up and float past. They go under again when you press anywhere else. A game's icon is the game, in cursors, with a controller beside it.

**Rules**
- Navigation is plain type in the header. Buttons are never made of cursors.
- Home: one quiet line in the bottom left corner that types its own suggestions.
- Work and experience each fit on one screen (desktop). Work is in sections, products far bigger than the rest. Experience is three clearly separate kinds (jobs including research, clubs and organizations, competitions), newest first, all entries one size.
- Moves between projects are slow and heavy, and never assemble the same way twice.
- One hue at a time (`--hue`); the ground is a 15% wash of it. Never cream.
- Pink is one cursor. It points at what matters and can be dragged, thrown, or dropped on a link. In games it is you, or the ball.
- No emoji, ever. No clip art.

**Typing** 1. acts and games (`words.ts`) 2. the grammar (`scene.ts`) over `content/things.json` 3. `/api/build`, Claude Haiku 5.5, places the exact things named, or nothing; cached, rate limited 4. spell it.
**Games** `games.ts`. Our own versions, plain names, difficulty scaled to the board.

**Tokens** ink #14233c, secondary #44526a, home blue #2447d8, pink #d81e5b.
**Type** National Park (display), Hedvig Letters Sans (prose).
**Never** Em dashes in copy, small labels above headings, live iframes, scroll hijacking, dates more precise than the record.

**Play.** Pink has eleven idle gags (`GAGS` in `Flock.tsx`) and talks (`say`). The crew drop things, loop, nap (come near) and wear name tags. Strays cross the page now and then (`Strays.tsx`); most can be poked. Hidden: knock the wordmark four times, copy text, right-click, resize, leave the tab, the Konami code, and words in `words.ts`. All of it is off under reduced motion.
