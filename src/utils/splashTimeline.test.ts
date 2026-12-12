import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPixelRevealDelayMs,
  getRosterRevealDelayMs,
  SPLASH_DURATION_MS,
  SPLASH_STAGES,
} from './splashTimeline';

test('splash timeline spans exact 1500ms across 5 synchronized stages', () => {
  assert.equal(SPLASH_DURATION_MS, 1500);
  assert.equal(SPLASH_STAGES.ignitionStartMs, 0);
  assert.equal(SPLASH_STAGES.ignitionPeakMs, 250);
  assert.equal(SPLASH_STAGES.clipboardStartMs, 200);
  assert.equal(SPLASH_STAGES.clipboardSettleMs, 550);
  assert.equal(SPLASH_STAGES.rosterStartMs, 500);
  assert.equal(SPLASH_STAGES.rosterEndMs, 850);
  assert.equal(SPLASH_STAGES.pixelsStartMs, 800);
  assert.equal(SPLASH_STAGES.pixelsEndMs, 1150);
  assert.equal(SPLASH_STAGES.wordmarkStartMs, 1100);
  assert.equal(SPLASH_STAGES.exitFadeStartMs, 1350);
  assert.equal(SPLASH_STAGES.exitDoneMs, 1500);
});

test('roster reveal staggers sequentially by 40ms within 500ms-850ms window', () => {
  assert.equal(getRosterRevealDelayMs(0), 500);
  assert.equal(getRosterRevealDelayMs(1), 540);
  assert.equal(getRosterRevealDelayMs(2), 580);
  assert.ok(getRosterRevealDelayMs(2) + 220 <= SPLASH_STAGES.rosterEndMs);
});

test('5-pixel dissolution staggers sequentially by 35ms within 800ms-1150ms window', () => {
  assert.equal(getPixelRevealDelayMs(0), 800);
  assert.equal(getPixelRevealDelayMs(1), 835);
  assert.equal(getPixelRevealDelayMs(2), 870);
  assert.equal(getPixelRevealDelayMs(3), 905);
  assert.equal(getPixelRevealDelayMs(4), 940);
  assert.ok(getPixelRevealDelayMs(4) + 200 <= SPLASH_STAGES.pixelsEndMs);
});
