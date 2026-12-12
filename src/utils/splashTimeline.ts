export const SPLASH_DURATION_MS = 1500;

export const SPLASH_STAGES = {
  /** Stage 1 (0–250ms): Soft radial halo + rounded-square #EA580C card scale (0.78 -> 1.0) */
  ignitionStartMs: 0,
  ignitionPeakMs: 250,
  /** Stage 2 (200–550ms): 45° clipboard & 3-point crown glide diagonally (-10px, 10px) -> (0, 0) */
  clipboardStartMs: 200,
  clipboardSettleMs: 550,
  /** Stage 3 (500–850ms): 3 checkmarks + parallel roster lines fade/scale in (40ms stagger) */
  rosterStartMs: 500,
  rosterStaggerMs: 40,
  rosterEndMs: 850,
  /** Stage 4 (800–1150ms): 5 bottom-left pixels pop outward (35ms stagger, scale 0.4 -> 1.0) */
  pixelsStartMs: 800,
  pixelStaggerMs: 35,
  pixelsEndMs: 1150,
  /** Stage 5 (1100–1500ms): Wordmark slide-up + 1350–1500ms cross-fade exit */
  wordmarkStartMs: 1100,
  exitFadeStartMs: 1350,
  exitDoneMs: 1500,
} as const;

export function getRosterRevealDelayMs(stepIndex: number): number {
  return SPLASH_STAGES.rosterStartMs + Math.max(0, stepIndex) * SPLASH_STAGES.rosterStaggerMs;
}

export function getPixelRevealDelayMs(pixelIndex: number): number {
  return SPLASH_STAGES.pixelsStartMs + Math.max(0, pixelIndex) * SPLASH_STAGES.pixelStaggerMs;
}
