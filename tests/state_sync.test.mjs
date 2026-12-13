import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptFullState, acceptTelemetry, telemetryContext } from '../public/state_sync.mjs';

const snapshot = (rev = 20, actionRev = 4) => ({
  id: 'session', role: 'michael', rev, actionRev, scene: { id: '08.03' },
  conv: { id: 'conversation', nodeRev: 2 },
  patient: { patientInstanceId: 'patient', hr: 80 }, pending: { task: 'measure' }
});
const telemetry = state => ({
  id: state.id, role: state.role, rev: state.rev + 1, actionRev: state.actionRev,
  context: telemetryContext(state), patient: { ...state.patient, hr: 82 },
  clockSeconds: 12, phaseDurations: {}, partnerOnline: true, paused: false,
  pending: { task: 'measure', remaining: 1 }, partnerPending: null
});

test('A busy action response cannot roll back newer SSE or telemetry', () => {
  const before = snapshot();
  const committed = { ...snapshot(23, 5), pending: undefined, lastAction: { seq: 2 } };
  const received = acceptFullState(before, committed, 'session');
  const live = acceptTelemetry(received, telemetry(received), 'session');
  assert.equal(acceptFullState(live, snapshot(22, 5), 'session'), live);
  assert.equal(acceptFullState(live, before, 'session'), live);
  assert.equal(live.lastAction.seq, 2);
  assert.equal(live.patient.hr, 82);
});

test('Telemetry waits for its scene, patient, conversation and discrete revision', () => {
  const state = snapshot();
  const original = structuredClone(state);
  const changes = [
    { actionRev: 5 }, { actionRev: 3 }, { rev: 19 }, { role: 'liv' },
    { id: 'other' }, { context: undefined },
    { context: { ...telemetryContext(state), sceneId: '08.04' } },
    { context: { ...telemetryContext(state), conversationId: 'new' } },
    { context: { ...telemetryContext(state), nodeRev: 3 } },
    { context: { ...telemetryContext(state), patientInstanceId: 'new' } },
    { patient: { patientInstanceId: 'other' } }, { rev: NaN }
  ];
  for (const change of changes) assert.equal(acceptTelemetry(state, { ...telemetry(state), ...change }, 'session'), state);
  assert.deepEqual(state, original);
  const next = acceptTelemetry(state, telemetry(state), 'session');
  assert.equal(next.patient.hr, 82);
  assert.equal(next.pending.remaining, 1);
  assert.equal(next.conv, state.conv);
});

test('Session switches, roles and malformed revisions cannot contaminate the active session', () => {
  const state = snapshot();
  for (const change of [{ role: 'liv' }, { rev: -1 }, { actionRev: 2.5 }, { rev: Infinity }]) {
    assert.equal(acceptFullState(state, { ...snapshot(30, 5), ...change }, 'session'), state);
  }
  assert.equal(acceptFullState(null, state, 'new-session'), null);
  assert.equal(acceptFullState(null, state, 'session'), state);
  assert.equal(acceptTelemetry(state, telemetry(state), 'new-session'), state);
  assert.equal(acceptFullState(state, { ...state, id: 'new-session' }, 'new-session').id, 'new-session');
  const finished = { ...state, finished: true };
  assert.equal(acceptTelemetry(finished, telemetry(finished), 'session'), finished);
});

test('A restarted server can restore a checkpoint without allowing delayed frames from its retired epoch',()=>{
  const old={...snapshot(200,30),serverEpoch:'old'};
  const restored=acceptFullState(old,{...snapshot(180,28),serverEpoch:'new'},'session');
  assert.equal(restored.serverEpoch,'new');assert.equal(restored.rev,180);
  assert.equal(acceptFullState(restored,{...snapshot(999,99),serverEpoch:'old'},'session'),restored);
  assert.equal(acceptTelemetry(restored,{...telemetry(restored),serverEpoch:'old'},'session'),restored);
  const live=acceptFullState(restored,{...snapshot(181,28),serverEpoch:'new'},'session');
  assert.deepEqual(live._retiredServerEpochs,['old']);
  assert.equal(acceptFullState(live,{...snapshot(1000,100),serverEpoch:'old'},'session'),live);
});

test('Equal-revision passive responses cannot regress newer presence observations',()=>{
  const current={...snapshot(),observedAt:1000,partnerOnline:false};
  assert.equal(acceptFullState(current,{...snapshot(),observedAt:999,partnerOnline:true},'session'),current);
  assert.equal(acceptTelemetry(current,{...telemetry(current),rev:current.rev,observedAt:999},'session'),current);
});
