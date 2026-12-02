/**
 * Composition root: the only module that knows which adapters implement the
 * application's ports. Pages and client scripts get their services from here.
 */
import { createCatalog } from "./application/catalog";
import { createInputService } from "./application/inputs";
import { createPlayback, type Playback } from "./application/playback";
import type { SoundPlayer, StatusReporter } from "./application/ports";
import {
  createVisualizationRunner,
  type VisualizationRunner,
} from "./application/visualization-runner";
import { animationFrames, createCanvasSurface } from "./infrastructure/canvas-surface";
import { viteDayRepository } from "./infrastructure/vite-day-repository";
import { silentSound } from "./infrastructure/silent-sound";
import { createWebAudioSound } from "./infrastructure/web-audio-sound";
import { viteSolutionRepository } from "./infrastructure/vite-solution-repository";

export const catalog = createCatalog(viteDayRepository);

export const solutions = viteSolutionRepository;

export const inputs = createInputService(viteDayRepository);

export interface StageServices {
  runner: VisualizationRunner;
  playback: Playback;
  sound: SoundPlayer;
}

let sound: SoundPlayer | undefined;

/** One audio engine per page, created on first use (in the browser: it touches `window`). */
function soundPlayer(): SoundPlayer {
  return (sound ??= createWebAudioSound());
}

export async function createStageServices(
  day: number,
  canvas: HTMLCanvasElement,
  status: StatusReporter,
): Promise<StageServices> {
  const sound = soundPlayer();
  const playback = createPlayback(animationFrames, sound);
  const runner = createVisualizationRunner({
    day,
    visualization: await viteDayRepository.loadVisualization(day),
    surface: createCanvasSurface(canvas),
    frames: animationFrames,
    status,
    playback,
    sound,
  });
  return { runner, playback, sound };
}

export interface PreviewServices {
  runner: VisualizationRunner;
  playback: Playback;
}

/** Services for a muted, controls-free preview of a day (the home page). */
export async function createPreviewServices(
  day: number,
  canvas: HTMLCanvasElement,
  status: StatusReporter,
): Promise<PreviewServices> {
  const playback = createPlayback(animationFrames);
  const runner = createVisualizationRunner({
    day,
    visualization: await viteDayRepository.loadVisualization(day),
    surface: createCanvasSurface(canvas),
    frames: animationFrames,
    status,
    playback,
    sound: silentSound,
  });
  return { runner, playback };
}
