import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {  create, join, cases, EXPLICIT_MUTUAL_SCENES, TRAUMA_BACKUP_MODES } from '../src/engine.mjs';
import { INCIDENT_ROUTES, patientLocation } from '../src/incident_routes.mjs';
import { completeMovementIfGated } from './helpers.mjs';

const roles = ['michael', 'liv'];

function fixture(mode, opts) {
  const initial = 100000;
  const s = create(72020, initial, mode, opts);
  join(s, s.invite, initial);
  return { s, now: initial, visited: new Set() };
}

function advance(run, acceptEpilogue = false) {
  const { s, now, visited } = run;
  const views = roles.map(role => advanceAndView(s, role, now));
  const host = views[0];
  if (host.finished) return;
  visited.add(host.scene.id);
  if (host.physicalGate && !host.turn) {
    completeMovementIfGated(s, now);
  } else if (host.turn) {
    const active = views.find(player => player.role === host.turn);
    const waiting = views.find(player => player.role !== host.turn);
    assert.deepEqual(waiting.scene.choices, []);
    const choice = active.scene.choices[0];
    assert(choice, `Missing choice in ${active.scene.id} at ${active.conv.nodeId}`);
    act(s, active.role, { type: 'reply', scene: active.scene.id, nodeId: active.conv.nodeId, nodeRev: active.conv.nodeRev, choice: choice.id }, now);
  } else if (!host.scene.multiNode) {
    assert(EXPLICIT_MUTUAL_SCENES.has(host.scene.id));
    const choice = host.scene.id === '09.04' && acceptEpilogue ? 'c1' : 'c2';
    for (const role of roles) {
      act(s, role, { type: 'choose', scene: host.scene.id, choice }, now);
      act(s, role, { type: 'ready', scene: host.scene.id }, now);
    }
  }
  run.now += 1000;
}

function reach(run, anchor, condition = () => true) {
  for (let count = 0; count < 900; count++) {
    const snapshot = advanceAndView(run.s, 'michael', run.now);
    if (snapshot.scene.id === anchor && condition(snapshot)) return snapshot;
    if (snapshot.finished) break;
    advance(run);
  }
  assert.fail(`Did not reach ${anchor}`);
}

function finish(run, acceptEpilogue = false) {
  for (let count = 0; !run.s.finished && count < 1200; count++) advance(run, acceptEpilogue);
  assert(run.s.finished);
}

// All runs use ordinary action dispatch and independently authorised player views.
test('A closed fictional loss in transit releases crew kit so later incidents can still load normally',()=>{
  const run=fixture('full',{caseVariants:{fall:'fall_a',trauma:'trauma_a',evening:'evening_a'}});
  reach(run,'03.09');
  run.s.patient.stability=0;run.now+=250;
  const loss=advanceAndView(run.s,'michael',run.now);
  assert.match(loss.scene.phase,/loss/);
  finish(run);
  assert.equal(run.s.outcomes[0].route,'loss_in_transit');
  assert.equal(run.s.outcomes[0].finalLocation,'in_ambulance');
  assert.deepEqual(run.s.outcomes[0].physicalClosure,{fictional:true,recordedLocation:'in_ambulance',custody:'incident_support_team',crewEquipmentReleased:true});
  assert.equal(run.s.outcomes[1].finalLocation,'receiving_staff');
  assert.equal(run.s.outcomes[2].finalLocation,'receiving_staff');
});

for (let i = 0; i < 20; i++) {
  const caseVariants = {
    fall: cases.fall[i % cases.fall.length].id,
    trauma: cases.trauma[i % cases.trauma.length].id,
    evening: cases.evening[(i + Math.floor(i / 4)) % cases.evening.length].id,
    traumaBackupMode: TRAUMA_BACKUP_MODES[(i + Math.floor(i / 4)) % TRAUMA_BACKUP_MODES.length]
  };
  const acceptEpilogue = Boolean(i % 2);
  test(`Production full shift ${i + 1}: ${Object.values(caseVariants).join(', ')} · ${acceptEpilogue ? 'credits' : 'main ending'}`, () => {
    const run = fixture('full', { caseVariants });
    finish(run, acceptEpilogue);
    assert.deepEqual(run.s.shiftState.selectedVariants, {
      fall: caseVariants.fall, trauma: caseVariants.trauma, evening: caseVariants.evening
    });
    assert.equal(run.s.shiftState.supportingResources.traumaBackupMode, caseVariants.traumaBackupMode);
    assert.equal(run.s.outcomes.length, 3);
    assert.equal(run.visited.has('10.03'), acceptEpilogue);
    for (const outcome of run.s.outcomes) {
      const route = INCIDENT_ROUTES[outcome.kind];
      assert(run.visited.has(route.loading) || outcome.route === 'loss_on_scene');
      if (outcome.route.startsWith('loss_')) {
        assert.equal(outcome.handoverDetail, null);
      } else {
        assert.equal(outcome.finalLocation, 'receiving_staff');
        assert(outcome.handoverDetail);
        assert(run.s.procedures.history.some(record =>
          record.sceneId === route.handover && record.type === 'patient_movement' &&
          record.status === 'completed' && record.steps.direction === 'unload' && record.verifiedBy !== record.owner));
      }
    }
  });
}

test('Receiving gate enforces staff transfer order, partner verification, serialised reconnect and accurate location', () => {
  const run = fixture('pilot', { caseVariants: { evening: 'evening_a' } });
  const { s } = run;
  const scene = '08.10';
  const arrival = reach(run, scene, v => v.physicalGate?.direction === 'unload');
  const send = (role, input) => act(run.s, role, { type: 'procedure', scene, ...input }, run.now);
  const snapshot = () => advanceAndView(run.s, 'michael', run.now);
  const active = () => snapshot().procedures.active.find(p => p.type === 'patient_movement');
  const step = (action, role = 'michael') => {
    const { instanceId, rev } = active();
    return send(role, { op: action === 'verify' ? 'verify' : 'step', instanceId, expectedRev: rev, action });
  };
  assert.equal(arrival.patient.location, 'in_ambulance');
  assert.equal(arrival.turn, null);
  send('michael', { op: 'start', procedureType: 'patient_movement' });
  assert.throws(() => step('transfer_to_staff'), /preceding/);
  assert.throws(() => step('verify', 'liv'), /prepare/i);
  step('prepare_unload');
  assert.throws(() => step('verify'), /partner/i);
  assert.throws(() => step('unload'), /preceding/);
  step('verify', 'liv');
  step('unload');
  assert.equal(snapshot().patient.location, 'receiving_bay_stretcher');
  run.s = JSON.parse(JSON.stringify(s));
  assert.equal(active().verifiedBy, 'liv');
  step('move_to_receiving');
  assert.equal(snapshot().patient.location, 'receiving_area');
  assert.match(snapshot().scene.location.name, /Receiving area/);
  step('transfer_to_staff');
  assert.equal(snapshot().patient.location, 'receiving_staff');
  assert.equal(snapshot().physicalGate, null);
  assert(snapshot().turn);
  assert(run.s.findingsLedger.documented.some(record => record.id === 'receiving_transfer' && record.patientInstanceId === run.s.patient.patientInstanceId));
  assert.throws(() => act(run.s, 'michael', { type: 'reply', scene, nodeRev: arrival.conv.nodeRev, choice: 'invalid' }, run.now), /stale/i);
});

test('Fictional critical instability retains transport, then critical loss in transit closes at the actual stopped location', () => {
  const run = fixture('pilot', { caseVariants: { evening: 'evening_c' } });
  reach(run, '08.05');
  const { s } = run;
  assert.equal(patientLocation(s.patient), 'in_ambulance');
  s.patient.stability = 31;
  run.now+=250;
  const urgent = advanceAndView(s, 'michael', run.now);
  assert.equal(urgent.scene.phase, 'critical_transport');
  assert.equal(urgent.patient.location, 'in_ambulance');
  s.patient.stability = 0;
  run.now+=250;
  const closed = advanceAndView(s, 'michael', run.now);
  assert.equal(closed.scene.phase, 'loss_in_transit');
  assert.equal(closed.scene.title, 'Incident closure');
  assert.equal(closed.scene.location.moving, false);
  assert.equal(closed.patient.location, 'in_ambulance');
  assert.deepEqual(closed.procedures.available, []);
  finish(run);
  assert.equal(s.outcomes[0].finalLocation, 'in_ambulance');
  assert.equal(s.outcomes[0].handoverStyle, 'incident_closure');
});

test('Loss during hospital unloading retains the reached location and never opens the ordinary handover', () => {
  const run = fixture('practice_incident', { incident: 'trauma', caseVariants: { trauma: 'trauma_a' } });
  reach(run, '06.16', v => v.physicalGate?.direction === 'unload');
  const { s, now } = run;
  const scene = '06.16';
  act(s, 'michael', { type: 'procedure', scene, op: 'start', procedureType: 'patient_movement' }, now);
  for (const action of ['prepare_unload', 'verify', 'unload']) {
    const instance = advanceAndView(s, 'michael', now).procedures.active[0];
    const verify = action === 'verify';
    act(s, verify ? 'liv' : 'michael', { type: 'procedure', scene, op: verify ? 'verify' : 'step', action, instanceId: instance.instanceId, expectedRev: instance.rev }, now);
  }
  s.patient.stability = 0;
  run.now=now+250;
  const closed = advanceAndView(s, 'michael', run.now);
  assert.equal(closed.scene.phase, 'loss_at_bay');
  assert.equal(closed.patient.location, 'receiving_bay_stretcher');
  assert.equal(closed.physicalGate, null);
  assert.equal(closed.procedures.active.length, 0);
  assert(s.procedures.history.some(record => record.interruptedReason === 'incident_route_closed'));
  finish(run);
  assert.equal(s.outcomes[0].handoverDetail, null);
});
