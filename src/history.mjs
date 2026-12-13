// A full shift owns its history. Compact views are windows, never retention limits.
export function migrateHistory(session) {
  if (session.historySchema === 1) return;
  session.historyLimitations = {
    ...(session.historyLimitations || {}),
    legacyRetentionLimitReached: Boolean(session.transcript?.length >= 700 || session.journal?.length >= 400 || session.transcript?.[0]?.seq > 1)
  };
  for (const key of ['transcript', 'journal']) {
    session[key] ??= [];
    let previous = 0;
    for (const entry of session[key]) {
      entry.seq = Number.isSafeInteger(entry.seq) && entry.seq > previous ? entry.seq : previous + 1;
      previous = entry.seq;
    }
    session[`${key}Seq`] = Math.max(previous, Number.isSafeInteger(session[`${key}Seq`]) ? session[`${key}Seq`] : 0);
  }
  session.historySchema = 1;
}

export function appendHistory(session, key, entry) {
  if (!['transcript', 'journal'].includes(key)) throw Error('Unknown history collection');
  migrateHistory(session);
  const seq = ++session[`${key}Seq`];
  session[key].push({ ...entry, seq });
  return seq;
}

export function historySince(session, transcriptAfter = 0, journalAfter = 0) {
  for (const cursor of [transcriptAfter, journalAfter]) {
    if (!Number.isSafeInteger(cursor) || cursor < 0) throw Error('Invalid history cursor');
  }
  return {
    transcript: session.transcript.filter(entry => entry.seq > transcriptAfter),
    journal: session.journal.filter(entry => entry.seq > journalAfter),
    cursor: { transcript: session.transcriptSeq || 0, journal: session.journalSeq || 0 },
    limitations: session.historyLimitations || {}
  };
}
