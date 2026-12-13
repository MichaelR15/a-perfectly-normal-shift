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
