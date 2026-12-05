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
│  ├─ input.ts                   # random input, defineGenerator
│  ├─ link-preview.ts            # size of the link preview image and its capture
│  ├─ random.ts                  # seeded Rng (mulberry32), seeds
│  ├─ rubric.ts                  # how solutions are scored: what counts, what doesn't, performance steps
│  ├─ sound.ts                   # sound names, options and timeline cues
│  └─ visualization.ts           # contract: defineVisualization / VizContext
├─ application/                  # use cases + the ports they need
│  ├─ ports.ts                   # DayRepository, DrawingSurface, SoundPlayer, ...
│  ├─ catalog.ts                 # list days, build the calendar
│  ├─ inputs.ts                  # a day's random input generator
│  ├─ stars.ts                   # stars a day has earned (one per solution file)
│  ├─ playback.ts                # player for timelines: play/pause, seek, speed, auto speed, sound cues
│  └─ visualization-runner.ts    # run/abort/cleanup lifecycle of a visualization
├─ infrastructure/               # adapters implementing the ports
│  ├─ vite-day-repository.ts     # import.meta.glob discovery of days
│  ├─ canvas-surface.ts          # DPR-scaled canvas, requestAnimationFrame
│  ├─ link-preview.ts            # renders a day's link preview PNG (satori + resvg, build time)
│  └─ web-audio-sound.ts         # sounds synthesized with Web Audio (no audio files)
├─ container.ts                  # composition root
├─ ui/                           # presentation
│  ├─ components/                # DaySelector, Stage, ThemeSwitch
│  ├─ layouts/                   # Layout
│  ├─ stage-controller.ts        # DOM wiring of the stage (no business rules)
│  ├─ theme.ts                   # light / dark / system choice, saved and applied to <html>
│  └─ routes.ts                  # base-aware URLs
├─ pages/                        # Astro routes: index + /ranking/ + /rubric/ + /day/[day]/[...view]/ (part, author, code|review) + /og/day/[day].png
└─ days/
   └─ day-XX/
      ├─ meta.ts                 # required: registers the day in the selector
      ├─ visualization.ts        # optional: canvas code (lazy-loaded, own chunk)
      ├─ generator.ts            # optional: random inputs shaped like the real one
      ├─ sample.txt              # optional: example input, imported by visualization.ts
      └─ og-capture.png          # generated: raw capture of the visualization, framed into its link preview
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

The site has a light and a dark theme (the System / Dark / Light switch in the header, `ui/theme.ts`). Take colours from the canvas's CSS variables (`getComputedStyle(canvas).getPropertyValue("--accent")`, `--surface`, `--text`, `--ink-soft`...) rather than hardcoding them, and read them again in `onThemeChange(() => …)`: the timeline is then redrawn at its current time in the new colours. Visualizations that register no handler are re-run when the theme changes.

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

The only way to pick an input is a day's own option select (for day 1, **Input**: *Sample* or *Random input*). There is no textarea and nothing is remembered in `localStorage`.

**No spoilers:** the site never reads the real inputs (`../day-N/input.txt`), not even in `astro dev`. They are personal (Advent of Code asks not to publish them) and their answers are spoilers. Instead it plays **random inputs shaped like the real one**, whose answers spoil nothing.

- The sample is whatever the visualization imports (e.g. `import sample from "./sample.txt?raw"`).
- *Random input* comes from the day's `generator.ts`, built from a seed in the browser, and reaches the run as `ctx.input` (`""` when the day has no generator).

Mark choices that run on it with `needsInput: true`; they're only offered when the day has a generator. A `label` can be a function of the input (and the part shown), to name and describe it. When the parts have samples of their own, give the label once per part:

```ts
choices: [
  { value: "small", label: `Sample · ${countLabel(sample)}` },
  { value: "full", label: (input) => `${input.name} · ${parseNumbers(input.text).length} numbers`, needsInput: true },
],
// Day 4: each part has its own sample.
{ value: "small", label: { 1: `Sample · ${inputLabel(sample1, 1)}`, 2: `Sample · ${inputLabel(sample2, 2)}` } },
```

### Random inputs

`src/days/day-XX/generator.ts` (optional, lazy-loaded) returns a random input as text. Take all randomness from `rng`, so the same seed always gives the same input:

```ts
import { defineGenerator } from "../../domain/input";

export default defineGenerator((rng) => {
  // rng.next() in [0, 1), rng.int(min, max) inclusive, rng.shuffle(array) in place
  return Array.from({ length: 2001 }, () => rng.int(101, 996)).join("\n");
});
```

Copy the real input's **shape**, not just its size: value ranges, how many distinct values, and any structure the puzzle relies on (day 1's real input has deliberate ties at the top and bottom of the ranking, which the generator rebuilds). Look at the real input's statistics, never its answer, and pin that shape down in a `generator.test.ts` next to it (`bun run test`); see `src/days/day-01/`.

While the random input is chosen, a dice button next to the select shows its seed and rolls a new one, and the URL carries `?seed=…`: a link with a seed opens straight on that same input.

Each select keeps the width of its widest choice, so switching never shifts the layout.

## Link previews

Each day page has its own Open Graph image, `/og/day/N.png` (1200×630): a frame styled like the site, with the day number, its stars and a **capture of the day's visualization** in a card. The home page uses `public/og-image.png`, made by a script and committed; render it again after changing the site's title or year:

```sh
bun run og:home
```

The capture is `src/days/day-XX/og-capture.png` (just the canvas; the number and frame are added at build time), committed, so builds (and CI) need no browser. Take it again whenever a visualization changes:

```sh
bun run og:capture
```

It builds the site, opens every day that has a visualization in the installed Chrome or Edge, jumps to a frame and saves the canvas. The frame is the last one unless the day's `meta.ts` picks another, as a share of the seek bar:

```ts
export default defineDay({ previewFrame: 0.6 });
```

Days without a capture still get an image, with the day name in the card.

## Deploying

The site is live at **https://projects.aleixferre.com/advent-of-code-2026/**. `.github/workflows/deploy-docs.yml` builds it and publishes it on GitHub Pages on every push to `main` that touches `docs/` or a `day-*/` folder (or by hand from the Actions tab). The domain is the custom domain of the account's user site (the `AleixFerre.github.io` repo), which every project with Pages inherits; the workflow reads it and the sub-path from `actions/configure-pages`.

To build for a sub-path yourself, set `ASTRO_SITE` and `ASTRO_BASE`:

```bash
ASTRO_SITE=https://projects.aleixferre.com ASTRO_BASE=/advent-of-code-2026 bun run build
```

(In Git Bash on Windows, prefix it with `MSYS_NO_PATHCONV=1`, or `/advent-of-code-2026` gets rewritten as a Windows path.)
