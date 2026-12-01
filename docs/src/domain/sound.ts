/**
 * Sounds a visualization can trigger. Days only name them: the stage
 * synthesizes them (see `infrastructure/web-audio-sound.ts`), so there are no
 * audio files to ship.
 *
 * - `pop`: bubbly upward blip (something takes off).
 * - `tick`: slot reel click (something shuffles past).
 * - `coin`: two-note coin chime (something lands / scores). Pitch it up for streaks.
 * - `ding`: bright bell (something gets picked).
 * - `lock`: reverse swell sucked into a metallic snap (a selection locks in).
 *   The snap lands `duration` seconds after the cue.
 * - `whoosh`: swipe transition (camera moves, scene changes). Stretches with `duration`.
 * - `riser`: rising tension sweep (build-up before a reveal). Stretches with `duration`.
 * - `boom`: bass drop (the reveal).
 * - `jackpot`: arpeggio fanfare plus a shower of coins (the answer).
 *
 * Every tonal sound is tuned to F# major pentatonic (F# G# A# C# D#): with
 * `pitch: 0` it plays an F#, and any `pitch` from `scaleStep` stays in key, so
 * sounds that overlap never clash.
 */
export type SoundName = "pop" | "tick" | "coin" | "ding" | "lock" | "whoosh" | "riser" | "boom" | "jackpot";

/** F# major pentatonic, in semitones above F#. */
export const PENTATONIC = [0, 2, 4, 7, 9] as const;

/**
 * Semitones from F# to the `degree`-th note of F# major pentatonic: 0 is F#,
 * 1 G#, 2 A#, 3 C#, 4 D#, 5 the F# an octave up... negative degrees go down.
 */
export function scaleStep(degree: number): number {
  const octave = Math.floor(degree / PENTATONIC.length);
  return PENTATONIC[degree - octave * PENTATONIC.length]! + 12 * octave;
}

export interface SoundOptions {
  /** Semitones up (negative: down) from the sound's base note, an F#. Use `scaleStep` to stay in key. */
  pitch?: number;
  /** Loudness multiplier, 1 by default. */
  gain?: number;
  /** Stereo position, from -1 (left) to 1 (right). */
  pan?: number;
  /** Length in seconds of the sounds that stretch (`lock`, `whoosh`, `riser`). */
  duration?: number;
}

/** A sound placed on a timeline. */
export interface SoundCue extends SoundOptions {
  /** Timeline time (seconds at 1×) the sound starts at. */
  at: number;
  sound: SoundName;
  /** For `lock`, `whoosh` and `riser`: length in timeline seconds, so it follows the playback speed. */
  duration?: number;
}
