import type { DayRepository } from "./ports";

export interface InputService {
  /** The day's full puzzle input, or undefined when this build doesn't have it. */
  load(day: number): Promise<string | undefined>;
}

export function createInputService(repository: DayRepository): InputService {
  return {
    load: (day) => repository.loadInput(day),
  };
}
