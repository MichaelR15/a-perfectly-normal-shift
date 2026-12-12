export function captionDurationMs(line, showTranslation = true, speed = 'normal') {
  const words = text => text?.trim().split(/\s+/).filter(Boolean).length ?? 0;
  const primary = words(line?.text);
  const translation = showTranslation ? words(line?.translation) : 0;
  // Read one language, with a little time to locate the second caption.
  const reading = Math.max(primary, translation) * 250 + (translation ? 500 : 300);
  const factor = { relaxed: 1.5, normal: 1, fast: 0.8, manual: 1.5 }[speed] ?? 1;
  return Math.max(1400, reading * factor, line?.delayMs ?? 0);
}
