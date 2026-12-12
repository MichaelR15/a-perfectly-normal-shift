export function captionDurationMs(line, showTranslation = true) {
  const words = text => text?.trim().split(/\s+/).filter(Boolean).length ?? 0;
  const primary = words(line?.text);
  const translation = showTranslation ? words(line?.translation) : 0;
  // Read one language, with a little time to locate the second caption.
  const reading = Math.max(primary, translation) * 250 + (translation ? 500 : 300);
  return Math.max(1400, reading, line?.delayMs ?? 0);
}
