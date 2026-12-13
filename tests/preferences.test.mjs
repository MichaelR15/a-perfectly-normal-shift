import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePrefs } from '../public/preferences.mjs';

test('Corrupt stored preferences cannot disable translations or introduce invalid gain and pacing values', () => {
  const prefs = sanitizePrefs({ masterVolume: NaN, ambientVolume: 'loud', cueVolume: Infinity,
    subtitles: 'false', reducedMotion: null, audioEnabled: 1, readingSpeed: 'instant', extra: 'discard' }, true);
  assert.deepEqual(prefs, sanitizePrefs(null, true));
  assert.equal(sanitizePrefs([]).subtitles, true);
  assert.equal(sanitizePrefs({ masterVolume: -1, ambientVolume: 2 }).masterVolume, 0);
  assert.equal(sanitizePrefs({ masterVolume: -1, ambientVolume: 2 }).ambientVolume, 1);
  for (const readingSpeed of ['normal', 'relaxed', 'fast', 'manual']) {
    const chosen = sanitizePrefs({ readingSpeed, subtitles: false, reducedMotion: false }, true);
    assert.equal(chosen.readingSpeed, readingSpeed);
    assert.equal(chosen.subtitles, false);
    assert.equal(chosen.reducedMotion, false);
  }
});
