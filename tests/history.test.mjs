import test from 'node:test';
import assert from 'node:assert/strict';
import { appendHistory, historySince, migrateHistory } from '../src/history.mjs';

test('Full-shift transcript and journal retain unique sequence numbers beyond old limits and restart', () => {
  let session = { transcript: [], journal: [] };
  for (let i = 0; i < 1600; i++) {
    appendHistory(session, 'transcript', { text: `line ${i}`, direction: 'Quietly', delayMs: 500 });
    appendHistory(session, 'journal', { text: `event ${i}` });
    if (i === 800) session = JSON.parse(JSON.stringify(session));
  }
  const all = historySince(session);
  assert.equal(all.transcript.length, 1600);
  assert.equal(all.journal.length, 1600);
  assert.equal(new Set(all.transcript.map(e => e.seq)).size, 1600);
  assert.equal(all.transcript.at(-1).seq, 1600);
  assert.equal(all.transcript[0].direction, 'Quietly');
  assert.equal(all.transcript[0].delayMs, 500);
  const next = historySince(session, 1598, 1599);
  assert.deepEqual(next.transcript.map(e => e.seq), [1599, 1600]);
  assert.deepEqual(next.journal.map(e => e.seq), [1600]);
  assert.deepEqual(next.cursor, { transcript: 1600, journal: 1600 });
  assert.equal(next.limitations.legacyRetentionLimitReached, false);
});

test('Legacy duplicate sequences migrate without dropping text or claiming to recover lost entries', () => {
  const session = { transcript: [
    { seq: 699, text: 'retained 1' }, { seq: 700, text: 'retained 2' },
    { seq: 701, text: 'retained 3' }, { seq: 701, text: 'retained 4' }
  ], journal: [{ text: 'retained event' }] };
  migrateHistory(session);
  assert.deepEqual(session.transcript.map(e => e.seq), [699, 700, 701, 702]);
  assert.deepEqual(session.transcript.map(e => e.text), ['retained 1', 'retained 2', 'retained 3', 'retained 4']);
  assert.equal(session.historyLimitations.legacyRetentionLimitReached, true);
  const migrated = JSON.stringify(session);
  migrateHistory(session);
  assert.equal(JSON.stringify(session), migrated);
  assert.equal(appendHistory(session, 'transcript', { text: 'new' }), 703);
  assert.equal(appendHistory(session, 'journal', { text: 'new event' }), 2);
  for (const cursor of [-1, NaN, 1.5, Infinity]) assert.throws(() => historySince(session, cursor), /cursor/);
  assert.throws(() => appendHistory(session, '__proto__', {}), /collection/);
});
