// Small pure helpers that turn raw numbers into 0..1 (1 is best).

export const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** 1 at or below `good`, falling in a straight line to 0 at `bad` (good < bad). */
export function fallingScore(value, good, bad) {
  if (value <= good) return 1;
  if (value >= bad) return 0;
  return clamp01(1 - (value - good) / (bad - good));
}

export const round1 = (value) => Math.round(value * 10) / 10;
export const round3 = (value) => Math.round(value * 1000) / 1000;
