export function sanitizePrefs(raw, systemReducedMotion = false) {
  const result = {
    audioEnabled: false, muted: false, masterVolume: 0.65,
    ambientVolume: 0.55, cueVolume: 0.7, subtitles: true,
    reducedMotion: Boolean(systemReducedMotion), readingSpeed: 'normal'
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const key of ['audioEnabled', 'muted', 'subtitles', 'reducedMotion']) {
    if (typeof raw[key] === 'boolean') result[key] = raw[key];
  }
  for (const key of ['masterVolume', 'ambientVolume', 'cueVolume']) {
    if (typeof raw[key] === 'number' && Number.isFinite(raw[key])) result[key] = Math.max(0, Math.min(1, raw[key]));
  }
  if (['normal', 'relaxed', 'fast', 'manual'].includes(raw.readingSpeed)) result.readingSpeed = raw.readingSpeed;
  return result;
}
