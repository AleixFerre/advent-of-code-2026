# Visualizations

Astro site that draws each day's solution on a canvas. Days are discovered from the filesystem, so adding one never touches shared code.

```bash
cd docs
bun install
bun run dev      # http://localhost:4321
bun run build    # static site in docs/dist
```

## Architecture

The site follows clean architecture: each layer only imports from the layers inside it.

```
pages / ui  ──►  application  ──►  domain
infrastructure ──► application (implements its ports)
container.ts wires infrastructure into application (composition root)
```

```
src/
├─ domain/                       # pure rules, no framework / DOM / storage
│  ├─ day.ts                     # Day entity, defineDay, Part
│  ├─ calendar.ts                # YEAR, TOTAL_DAYS, calendar slots
│  ├─ sound.ts                   # sound names, options and timeline cues
│  └─ visualization.ts           # contract: defineVisualization / VizContext
├─ application/                  # use cases + the ports they need
│  ├─ ports.ts                   # DayRepository, DrawingSurface, SoundPlayer, ...
│  ├─ catalog.ts                 # list days, build the calendar
│  ├─ inputs.ts                  # load a day's full input
│  ├─ playback.ts                # player for timelines: play/pause, seek, speed, auto speed, sound cues
│  └─ visualization-runner.ts    # run/abort/cleanup lifecycle of a visualization
├─ infrastructure/               # adapters implementing the ports
│  ├─ vite-day-repository.ts     # import.meta.glob discovery of days
│  ├─ canvas-surface.ts          # DPR-scaled canvas, requestAnimationFrame
│  └─ web-audio-sound.ts         # sounds synthesized with Web Audio (no audio files)
├─ container.ts                  # composition root
├─ ui/                           # presentation
│  ├─ components/                # DaySelector, Stage
│  ├─ layouts/                   # Layout
│  ├─ stage-controller.ts        # DOM wiring of the stage (no business rules)
│  └─ routes.ts                  # base-aware URLs
├─ pages/                        # Astro routes: index + /day/[day]/
└─ days/
   └─ day-XX/
      ├─ meta.ts                 # required: registers the day in the selector
      ├─ visualization.ts        # optional: canvas code (lazy-loaded, own chunk)
      └─ sample.txt              # optional: example input, imported by visualization.ts
```

Pages and Astro components get services from `container.ts`; the controllers in `ui/` receive them as arguments. To swap where days or inputs come from, write a new adapter for the port and change only `container.ts`.

The selector always shows `TOTAL_DAYS` (see `src/domain/calendar.ts`): days without a folder are locked, days with a folder but no `visualization.ts` open a page with a placeholder canvas.

## Adding a day

1. Create `src/days/day-02/meta.ts`:

   ```ts
   import { defineDay } from "../../domain/day";

   export default defineDay({ title: "Puzzle title", description: "What the canvas shows" });
   ```

2. (Optional) Create `src/days/day-02/visualization.ts`:

   ```ts
   import { defineVisualization } from "../../domain/visualization";

   export default defineVisualization({
     parts: [1, 2], // optional, defaults to both
     run({ ctx, width, height, input, part, loop, status, signal }) {
       // Draw with ctx (already scaled to devicePixelRatio, use CSS pixels).
       // `loop(frame)` runs a requestAnimationFrame loop that stops on its own
       // when the run is replaced; return false from `frame` to stop earlier.
       // `status(text)` writes under the canvas.
       // Optionally return a cleanup function.
     },
   });
   ```

A run is replaced (its `signal` aborted and its cleanup called) when the part or an option changes, or when **Restart** is pressed.

Resizing the canvas doesn't restart the run. The canvas is refitted immediately (so it never looks stretched) and every handler registered with `onResize(({ width, height }) => …)` gets the new size; recompute the layout there. A timeline is then redrawn at its current time. Visualizations that register no handler are simply re-run on resize.

### Options

`options` adds selects to the toolbar; the chosen values reach the run as `ctx.options[id]` (the first choice is the default):

```ts
options: [{ id: "version", label: "Animate", choices: [{ value: "small", label: "Small" }, { value: "full", label: "Full" }] }],
```

### Timelines (play / pause / seek / speed)

Instead of driving its own `loop`, a visualization can hand a timeline to the player with `ctx.play(timeline)`. The stage then shows play/pause, a draggable seek bar and a speed slider (0.25×–256×):

```ts
play({
  duration: 60,                 // seconds at 1×
  draw(t) { /* draw the state at time t; must depend only on t */ },
  autoSpeed(t) { return 1 + t; }, // optional: speed the slider follows while "auto" is on
});
```

With `autoSpeed`, the seek bar measures playback time at auto speed, so stretches that play fast take little room on it. Moving the speed slider by hand turns auto off; ticking **auto** turns it back on. <kbd>Space</kbd> toggles play/pause.

### Sound

A timeline can list `cues`: sounds that fire once each when playback crosses their time. Seeking and scrubbing are silent, pausing fades out whatever is ringing, and a cue's `duration` is in timeline seconds, so it follows the speed:

```ts
play({
  duration: 60,
  draw(t) { /* ... */ },
  cues: [
    { at: 1.2, sound: "coin", pitch: 4, pan: -0.5 }, // pitch in semitones, pan -1..1
    { at: 10, sound: "riser", duration: 3 },
    { at: 13, sound: "boom" },
    { at: 13, sound: "jackpot" },
  ],
});
```

Sounds (`src/domain/sound.ts`): `pop`, `tick`, `coin`, `ding`, `lock`, `whoosh`, `riser`, `boom`, `jackpot`. They are synthesized on the fly, so there are no assets to add. Every tonal sound is tuned to **F# major pentatonic** (F# G# A# C# D#): `pitch: 0` is an F#, and `scaleStep(degree)` gives the pitch of any note of the scale (0 F#, 1 G#, 2 A#, 3 C#, 4 D#, 5 F# an octave up, negatives go down), so sounds that overlap never clash. Visualizations that drive their own `loop` can call `ctx.sound(name, options)` to play one right away.

The stage has a mute button (<kbd>M</kbd>) and a volume slider, both remembered. Browsers only allow audio after a user gesture. Arriving from a link on the site carries the click over, so sound starts with the animation; on a direct load or reload it starts with the first click or key press, and until then the speaker shows a pulsing dot (pressing it then turns sound on, it doesn't mute); very fast playback is thinned out so it never turns into noise.

See `src/days/day-01/` for a full example (`model.ts` solves step by step, `visualization.ts` draws from `t`).

## Inputs

The only way to pick an input is a day's own option select (for day 1, **Input**: *Sample* or *Full input*). There is no textarea and nothing is remembered in `localStorage`.

- The sample is whatever the visualization imports (e.g. `import sample from "./sample.txt?raw"`).
- The full input reaches the run as `ctx.input`. It is the repo's `../day-N/input.txt`, **only in `astro dev`**: inputs are git-ignored and never bundled into the build.
- A run starts even when there is no full input (`ctx.input` is then `""`), so the deployed site plays the sample. A visualization that only works on the full input should say so with `status(...)`.

Mark choices that need the full input with `needsInput: true`; the stage hides them when there is none (always, in production builds):

```ts
choices: [{ value: "small", label: "Sample" }, { value: "full", label: "Full input", needsInput: true }],
```

A `label` can also be a function of the full input, to describe it (only called when the choice is offered):

```ts
{ value: "full", label: (input) => `Full input · ${parseNumbers(input).length} numbers`, needsInput: true }
```

Each select keeps the width of its widest choice, so switching never shifts the layout.

## Deploying

The site is live at **https://projects.aleixferre.com/advent-of-code-2026/**. `.github/workflows/deploy-docs.yml` builds it and publishes it on GitHub Pages on every push to `main` that touches `docs/` or a `day-*/` folder (or by hand from the Actions tab). The domain is the custom domain of the account's user site (the `AleixFerre.github.io` repo), which every project with Pages inherits; the workflow reads it and the sub-path from `actions/configure-pages`.

To build for a sub-path yourself, set `ASTRO_SITE` and `ASTRO_BASE`:

```bash
ASTRO_SITE=https://projects.aleixferre.com ASTRO_BASE=/advent-of-code-2026 bun run build
```

(In Git Bash on Windows, prefix it with `MSYS_NO_PATHCONV=1`, or `/advent-of-code-2026` gets rewritten as a Windows path.)
