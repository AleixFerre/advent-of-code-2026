/**
 * Composition root: the only module that knows which adapters implement the
 * application's ports. Pages and client scripts get their services from here.
 */
import { createCatalog } from "./application/catalog";
import { createInputService } from "./application/inputs";
import { createPlayback, type Playback } from "./application/playback";
import type { StatusReporter } from "./application/ports";
import {
  createVisualizationRunner,
  type VisualizationRunner,
} from "./application/visualization-runner";
import { animationFrames, createCanvasSurface } from "./infrastructure/canvas-surface";
import { viteDayRepository } from "./infrastructure/vite-day-repository";
import { viteSolutionRepository } from "./infrastructure/vite-solution-repository";

export const catalog = createCatalog(viteDayRepository);

export const solutions = viteSolutionRepository;

export const inputs = createInputService(viteDayRepository);

export interface StageServices {
  runner: VisualizationRunner;
  playback: Playback;
}

export async function createStageServices(
  day: number,
  canvas: HTMLCanvasElement,
  status: StatusReporter,
): Promise<StageServices> {
  const playback = createPlayback(animationFrames);
  const runner = createVisualizationRunner({
    day,
    visualization: await viteDayRepository.loadVisualization(day),
    surface: createCanvasSurface(canvas),
    frames: animationFrames,
    status,
    playback,
  });
  return { runner, playback };
}
