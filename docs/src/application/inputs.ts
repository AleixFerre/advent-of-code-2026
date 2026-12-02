import type { InputGenerator } from "../domain/input";
import type { DayRepository } from "./ports";

export interface InputService {
  /** The day's random input generator, when it has one. */
  generator(day: number): Promise<InputGenerator | undefined>;
}

export function createInputService(repository: DayRepository): InputService {
  return {
    generator: (day) => repository.loadGenerator(day),
  };
}
