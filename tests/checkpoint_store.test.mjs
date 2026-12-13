import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { CheckpointStore, decodeCheckpoint, encodeCheckpoint, UnsupportedCheckpointError } from '../src/checkpoint_store.mjs';
import { create, replay } from '../src/engine.mjs';

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(tmpdir(), 'shift-v073-store-'));
  assert.equal(path.dirname(dir), path.resolve(tmpdir()));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return { dir, file: path.join(dir, 'sessions.json') };
}
const savedSession = () => create(7301, 100000, 'full');

test('Legacy migration preserves the original and stores practice in a separate durable namespace', async t => {
  const { file } = await fixture(t);
  const full = savedSession(); full.version = 5;
  const practice = create(7302, 100000, 'practice_incident', { incident: 'trauma' });
  const original = JSON.stringify({ [full.id]: full, [practice.id]: practice });
  await fs.writeFile(file, original);
  const store = new CheckpointStore(file);
  const loaded = await store.load();
  assert.equal(await fs.readFile(file, 'utf8'), original, 'Loading alone never rewrites source');
  assert.equal(await fs.readFile(file + '.legacy-original', 'utf8'), original);
  assert.equal(loaded.sessions[full.id].version, 6);
  await store.flush(() => loaded.sessions);
  const envelope = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.equal(envelope.schemaVersion, 1);
  assert.deepEqual(Object.keys(envelope.sessions), [full.id]);
  assert.deepEqual(Object.keys(envelope.practiceSessions), [practice.id]);
  const restarted = await new CheckpointStore(file).load();
  assert.equal(restarted.sessions[practice.id].practiceChapter, '06');
  assert.equal(restarted.sessions[full.id].tokens.michael, full.tokens.michael);
  assert.equal(await fs.readFile(file + '.bak', 'utf8'), original);
});

test('Corrupt primary recovers the previous valid backup and retains damaged bytes for recovery', async t => {
  const { dir, file } = await fixture(t);
  const store = new CheckpointStore(file);
  await store.load();
  const session = savedSession(), sessions = { [session.id]: session };
  store.markDirty(); await store.flush(() => sessions);
  session.clockSeconds = 42;
  store.markDirty(); await store.flush(() => sessions);
  await fs.writeFile(file, '{truncated');
  const warnings = [], recovered = new CheckpointStore(file, { report: message => warnings.push(message) });
  const loaded = await recovered.load();
  assert.equal(loaded.recoveredFromBackup, true);
  assert.equal(loaded.sessions[session.id].clockSeconds, 0);
  const damaged = (await fs.readdir(dir)).find(name => name.includes('.corrupt-'));
  assert.equal(await fs.readFile(path.join(dir, damaged), 'utf8'), '{truncated');
  assert.equal(warnings.length, 1);
  await recovered.flush(() => loaded.sessions);
  assert.equal((await new CheckpointStore(file).load()).sessions[session.id].id, session.id);
});

test('Invalid primary and backup fail explicitly without replacing either source', async t => {
  const { file } = await fixture(t);
  await fs.writeFile(file, '{bad'); await fs.writeFile(file + '.bak', '[]');
  await assert.rejects(new CheckpointStore(file).load(), /left untouched/);
  assert.equal(await fs.readFile(file, 'utf8'), '{bad');
  assert.equal(await fs.readFile(file + '.bak', 'utf8'), '[]');
});

test('A future schema never silently falls back and overwrites newer progress', async t => {
  const { file } = await fixture(t);
  const future = JSON.stringify({ schemaVersion: 999, sessions: {} });
  await fs.writeFile(file, future); await fs.writeFile(file + '.bak', encodeCheckpoint({}));
  await assert.rejects(new CheckpointStore(file).load(), UnsupportedCheckpointError);
  assert.equal(await fs.readFile(file, 'utf8'), future);
  assert.throws(() => decodeCheckpoint('{"__proto__":{"id":"__proto__"}}'), /session ID/);
});

test('Writes serialize mutations arriving during an in-flight save and concurrent final flush', async t => {
  const { file } = await fixture(t);
  let signalStarted, release;
  const started = new Promise(resolve => { signalStarted = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  let primaryWrites = 0;
  const io = { ...fs, rename: async (from, to) => {
    if (to === file && ++primaryWrites === 1) { signalStarted(); await gate; }
    return fs.rename(from, to);
  } };
  const store = new CheckpointStore(file, { io }); await store.load();
  const session = savedSession(), sessions = { [session.id]: session };
  store.markDirty(); const first = store.flush(() => sessions);
  await started;
  session.clockSeconds = 77; store.markDirty();
  const final = store.flush(() => sessions);
  release(); await Promise.all([first, final]);
  assert.equal(primaryWrites, 2);
  assert.equal(decodeCheckpoint(await fs.readFile(file, 'utf8')).sessions[session.id].clockSeconds, 77);
  assert.equal(decodeCheckpoint(await fs.readFile(file + '.bak', 'utf8')).sessions[session.id].clockSeconds, 0);
  assert.equal(store.savedRevision, store.revision);
});

test('Failed atomic rename retains a valid primary, removes temporary files and permits retry', async t => {
  const { dir, file } = await fixture(t);
  const session = savedSession(), sessions = { [session.id]: session };
  let fail = false;
  const io = { ...fs, rename: async (from, to) => {
    if (to === file && fail) throw Object.assign(Error('injected disk failure'), { code: 'EIO' });
    return fs.rename(from, to);
  } };
  const store = new CheckpointStore(file, { io }); await store.load();
  store.markDirty(); await store.flush(() => sessions);
  const previous = await fs.readFile(file, 'utf8');
  session.clockSeconds = 123; store.markDirty(); fail = true;
  await assert.rejects(store.flush(() => sessions), /disk failure/);
  assert.equal(await fs.readFile(file, 'utf8'), previous);
  assert.equal((await fs.readdir(dir)).filter(name => name.endsWith('.tmp')).length, 0);
  fail = false; await store.flush(() => sessions);
  assert.equal(decodeCheckpoint(await fs.readFile(file, 'utf8')).sessions[session.id].clockSeconds, 123);
});

test('Every launch mode survives persistence; practice replay retains scope and support configuration', async t => {
  const { file } = await fixture(t);
  const configs = [ ['full', {}], ['full', { caseVariants: { evening: 'evening_b' } }], ['pilot', {}], ['opening', {}],
    ['practice_chapter', { chapter: '05' }], ['practice_incident', { incident: 'trauma', caseVariants: { trauma: 'trauma_b', traumaBackupMode: 'hospital_only' } }] ];
  const sessions = Object.fromEntries(configs.map(([mode, opts], i) => { const s = create(7300 + i, 100000, mode, opts); return [s.id, s]; }));
  const store = new CheckpointStore(file); await store.load(); store.markDirty(); await store.flush(() => sessions);
  const restored = (await new CheckpointStore(file).load()).sessions;
  for (const [id, original] of Object.entries(sessions)) {
    assert.equal(restored[id].mode, original.mode);
    assert.equal(restored[id].practiceChapter, original.practiceChapter);
    assert.deepEqual(restored[id].caseOverride, original.caseOverride);
  }
  const practice = Object.values(restored).find(s => s.mode === 'practice_incident');
  practice.finished = true;
  const before = practice.actionRev;
  const same = replay(practice, '06', false, 100000);
  assert.equal(same.practiceChapter, '06'); assert.equal(same.configuration.incident, 'trauma');
  assert.equal(same.caseOverride.trauma, 'trauma_b'); assert.equal(same.caseOverride.traumaBackupMode, 'hospital_only');
  const fresh = replay(practice, '06', true, 100000);
  assert.equal(fresh.caseOverride.trauma, undefined); assert.equal(fresh.caseOverride.traumaBackupMode, 'hospital_only');
  assert.equal(practice.actionRev, before + 2);
});
