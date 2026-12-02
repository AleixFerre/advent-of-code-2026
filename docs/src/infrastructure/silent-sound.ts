import type { SoundPlayer } from "../application/ports";

/** `SoundPlayer` that plays nothing, for muted previews. */
export const silentSound: SoundPlayer = {
  play() {},
  silence() {},
  setVolume() {},
  setMuted() {},
  isUnlocked: () => false,
  onUnlock() {},
};
