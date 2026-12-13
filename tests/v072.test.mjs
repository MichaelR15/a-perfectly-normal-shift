import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join, tick, scenes, RETIRED_PHYSICAL_TASKS } from '../src/engine.mjs';
import { checkCondition } from '../src/conversation.mjs';
import { completeMovementIfGated } from './helpers.mjs';

function waitSec(s, t, seconds) {
  for (let i = 0; i < seconds; i++) {
    t += 1000;
    advanceAndView(s, 'michael', t);
    advanceAndView(s, 'liv', t);
  }
  return t;
}

function advanceToScene(s, t, targetId) {
  let guard = 0;
  while (scenes[s.index]?.id !== targetId && !s.finished && guard < 1800) {
    guard++;
    const mv = advanceAndView(s, 'michael', t);
    if (!mv.scene.multiNode) {
      const lv = advanceAndView(s, 'liv', t);
      act(s, 'michael', { type: 'choose', scene: mv.scene.id, choice: mv.scene.choices[0].id }, t);
      act(s, 'michael', { type: 'ready', scene: mv.scene.id }, t);
      act(s, 'liv', { type: 'choose', scene: lv.scene.id, choice: lv.scene.choices[0].id }, t);
      act(s, 'liv', { type: 'ready', scene: lv.scene.id }, t);
      t += 200;
      continue;
    }
    if (!mv.turn || mv.conv?.quiet) {
      if (completeMovementIfGated(s, t)) {
        t += 200;
        continue;
      }
      t = waitSec(s, t, 1);
      continue;
    }
    const av = advanceAndView(s, mv.turn, t);
    act(s, mv.turn, { type: 'reply', scene: av.scene.id, nodeId: av.conv.nodeId, nodeRev: av.conv.nodeRev, choice: av.scene.choices[0].id }, t);
    t += 200;
  }
  assert.equal(scenes[s.index]?.id, targetId, `Expected to reach ${targetId}`);
  return t;
}

function finishDialogueOnly(s, t, sceneId) {
  let guard = 80;
  while (scenes[s.index]?.id === sceneId && guard-- > 0) {
    const mv = advanceAndView(s, 'michael', t);
    if (mv.scene.id !== sceneId || !mv.turn || mv.conv?.quiet) break;
    const av = advanceAndView(s, mv.turn, t);
    act(s, mv.turn, { type: 'reply', scene: sceneId, nodeId: av.conv.nodeId, nodeRev: av.conv.nodeRev, choice: av.scene.choices[0].id }, t);
    t += 200;
  }
  return t;
}

test('V0.7.2-1. Physical loading gate holds 08.04 -> 08.05 until cooperative patient_movement docks; critical loss (stability <= 0) does not dead-end', () => {
  let t = 100000;
  const s = create(7201, t, 'pilot');
  join(s, s.invite, t);
  t = advanceToScene(s, t, '08.04');
  t = finishDialogueOnly(s, t, '08.04');

  // Even after waiting 15 seconds, physicalGate holds 08.04 -> 08.05
  t = waitSec(s, t, 15);
  assert.equal(scenes[s.index].id, '08.04', '08.04 must hold while living patient is not loaded');
  const mvHeld = advanceAndView(s, 'michael', t);
  assert.equal(mvHeld.physicalGate?.required, 'patient_movement');
  assert.equal(mvHeld.physicalGate?.targetScene, '08.05');

  // Complete cooperative patient_movement -> gate clears -> advances to 08.05
  assert.equal(completeMovementIfGated(s, t), true);
  t = waitSec(s, t, 2);
  assert.equal(scenes[s.index].id, '08.05', '08.04 must advance to 08.05 after cooperative patient_movement');

  // Non-transport critical loss (stability <= 0) must NOT dead-end at 08.04
  let t2 = 100000;
  const s2 = create(7202, t2, 'pilot');
  join(s2, s2.invite, t2);
  t2 = advanceToScene(s2, t2, '08.04');
  s2.patient.stability = 0;
  s2.patient.physiology.preload = 0;
  s2.patient.physiology.tone = 0;
  s2.patient.physiology.oxygenation = 0;
  t2 = waitSec(s2, t2, 1);
  const closure = advanceAndView(s2, 'liv', t2);
  assert.equal(closure.scene.id, '08.10');
  assert.equal(closure.scene.phase, 'loss_on_scene');
  assert.equal(closure.scene.location.id, 'lindner_flat_prep');
  assert.equal(closure.patient.location, 'apartment_chair');
  assert.equal(closure.physicalGate, null);
  t2 = finishDialogueOnly(s2, t2, '08.10');
  waitSec(s2, t2, Math.ceil(s2.conv.advanceHoldSeconds) + 1);
  assert.equal(s2.outcomes[0]?.route, 'loss_on_scene');
  assert.equal(s2.outcomes[0]?.handoverDetail, null);
});

test('V0.7.2-2. Unfinished interactive procedure holds scene transition until completed/paused/cancelled, and finishCase immediately archives unfinished procedures', () => {
  let t = 100000;
  const s = create(7203, t, 'pilot');
  join(s, s.invite, t);
  t = advanceToScene(s, t, '08.03');

  // Start an interactive physical_assessment and leave it unfinished (in_progress)
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'physical_assessment' }, t);
  const activeProc = advanceAndView(s, 'michael', t).procedures.active.find(p => p.type === 'physical_assessment');
  assert(activeProc && activeProc.status === 'in_progress');

  // Finish 08.03 dialogue; scene must hold while procedure is actively in_progress
  t = finishDialogueOnly(s, t, '08.03');
  t = waitSec(s, t, 15);
  assert.equal(scenes[s.index].id, '08.03', 'Active unfinished procedure must hold scene transition');

  // Pausing (interrupt) releases the hold cleanly
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'interrupt', instanceId: activeProc.instanceId }, t);
  t = waitSec(s, t, 2);
  assert.equal(scenes[s.index].id, '08.04', 'Interrupting/pausing procedure releases scene hold');

  // Complete shift handover (08.10 ends pilot and calls finishCase) -> immediately archives unfinished patient procedures
  t = advanceToScene(s, t, '08.10');
  assert(completeMovementIfGated(s, t));
  let guard = 60;
  while (!s.finished && guard-- > 0) {
    const mv = advanceAndView(s, 'michael', t);
    if (!mv.turn || mv.conv?.quiet) {
      t = waitSec(s, t, 1);
      continue;
    }
    const av = advanceAndView(s, mv.turn, t);
    act(s, mv.turn, { type: 'reply', scene: av.scene.id, nodeId: av.conv.nodeId, nodeRev: av.conv.nodeRev, choice: av.scene.choices[0].id }, t);
    t += 200;
  }
  assert.equal(s.finished, true, 'Pilot should finish after 08.10');
  assert.equal(Object.keys(s.procedures.active).length, 0, 'finishCase must archive all active patient procedures immediately');
  const archived = s.procedures.history.find(p => p.instanceId === activeProc.instanceId);
  assert(archived && archived.status === 'abandoned' && archived.interruptedReason === 'receiving_transfer');
});

test('V0.7.2-3. review_mdt_notes uses dynamic incident-specific MDT data in Incident 1 (Herr Weber) and Incident 2 (Trauma), never hard-coded Markus Lindner', () => {
  let t = 100000;
  const s = create(7204, t, 'full');
  join(s, s.invite, t);

  // Incident 1 (03.01): passenger operates MDT
  t = advanceToScene(s, t, '03.01');
  const driver1 = advanceAndView(s, 'michael', t).scene.location?.driverRole;
  const passenger1 = driver1 === 'liv' ? 'michael' : 'liv';
  act(s, passenger1, { type: 'task', scene: '03.01', task: 'review_mdt_notes' }, t);
  t = waitSec(s, t, 4);
  const inc1Feedback = s.lastAction?.text || '';
  assert(!/Markus Lindner/i.test(inc1Feedback), `Incident 1 MDT feedback must not mention Markus Lindner: ${inc1Feedback}`);
  assert(/reviewed MDT:/i.test(inc1Feedback), `Expected Incident 1 MDT feedback: ${inc1Feedback}`);

  // Incident 2 (06.01): passenger operates MDT
  t = advanceToScene(s, t, '06.01');
  const driver2 = advanceAndView(s, 'michael', t).scene.location?.driverRole;
  const passenger2 = driver2 === 'liv' ? 'michael' : 'liv';
  act(s, passenger2, { type: 'task', scene: '06.01', task: 'review_mdt_notes' }, t);
  t = waitSec(s, t, 4);
  const inc2Feedback = s.lastAction?.text || '';
  assert(!/Markus Lindner/i.test(inc2Feedback), `Incident 2 MDT feedback must not mention Markus Lindner: ${inc2Feedback}`);
  assert(/reviewed MDT:/i.test(inc2Feedback), `Expected Incident 2 MDT feedback: ${inc2Feedback}`);
});

test('V0.7.2-4. checkCondition enforces strict patientInstanceId isolation for hasProcedureCompleted and structured hasDocumentedFinding', () => {
  const mockState = {
    patient: { patientInstanceId: 'patient_inc3' },
    procedures: {
      history: [
        { type: 'ecg_placement', status: 'completed', patientInstanceId: 'patient_inc1' },
        { type: 'spo2_nibp_setup', status: 'completed' } // unidentified legacy record
      ]
    },
    findingsLedger: {
      documented: [
        { id: 'obs_bp', key: 'obs_bp', patientInstanceId: 'patient_inc1' },
        { id: 'legacy_obs', key: 'legacy_obs' } // missing patientInstanceId
      ]
    }
  };
  const ctx = { memory: {}, patient: mockState.patient, conv: {}, state: mockState };

  assert.equal(checkCondition({ hasProcedureCompleted: 'ecg_placement' }, ctx), false, 'Earlier incident procedure must not satisfy current patient');
  assert.equal(checkCondition({ hasProcedureCompleted: 'spo2_nibp_setup' }, ctx), false, 'Unidentified procedure record must be quarantined');
  assert.equal(checkCondition({ hasDocumentedFinding: 'obs_bp' }, ctx), false, 'Earlier incident finding must not satisfy current patient');
  assert.equal(checkCondition({ hasDocumentedFinding: 'legacy_obs' }, ctx), false, 'Unidentified finding must be quarantined');

  // Matching current patientInstanceId succeeds
  mockState.procedures.history.push({ type: 'ecg_placement', status: 'completed', patientInstanceId: 'patient_inc3' });
  mockState.findingsLedger.documented.push({ id: 'obs_bp', key: 'obs_bp', patientInstanceId: 'patient_inc3' });
  assert.equal(checkCondition({ hasProcedureCompleted: 'ecg_placement' }, ctx), true);
  assert.equal(checkCondition({ hasDocumentedFinding: 'obs_bp' }, ctx), true);
});

test('V0.7.2-5. equipment_inspection records readiness; patient_positioning replaces retired position_supine; hands-on procedures blocked during retrieve_bag', () => {
  let t = 100000;
  const s = create(7205, t, 'full');
  join(s, s.invite, t);

  // Station equipment_inspection in 02.01
  t = advanceToScene(s, t, '02.01');
  act(s, 'michael', { type: 'procedure', scene: '02.01', op: 'start', procedureType: 'equipment_inspection' }, t);
  let insp = advanceAndView(s, 'michael', t).procedures.active.find(p => p.type === 'equipment_inspection');
  assert(insp, 'equipment_inspection should start at station');
  for (const item of ['corpuls_battery', 'pax_seals', 'oxygen_pressure', 'ppe_stock']) {
    act(s, 'michael', { type: 'procedure', scene: '02.01', op: 'step', instanceId: insp.instanceId, expectedRev: insp.rev, action: 'inspect_item', payload: { item } }, t);
    insp = advanceAndView(s, 'michael', t).procedures.active.find(p => p.instanceId === insp.instanceId);
  }
  act(s, 'michael', { type: 'procedure', scene: '02.01', op: 'step', instanceId: insp.instanceId, expectedRev: insp.rev, action: 'confirm_inspection' }, t);
  assert.equal(s.shiftState.equipment.vehicleReady, true);

  // Retired position_supine is rejected in 08.03, replaced by interactive patient_positioning
  let t2 = 100000;
  const s2 = create(7206, t2, 'pilot');
  join(s2, s2.invite, t2);
  t2 = advanceToScene(s2, t2, '08.03');
  assert.equal(RETIRED_PHYSICAL_TASKS.position_supine, 'patient_positioning');
  assert.throws(
    () => act(s2, 'michael', { type: 'task', scene: '08.03', task: 'position_supine' }, t2),
    /retired/i
  );

  // While michael is away executing retrieve_bag, hands-on patient procedures are blocked for michael
  s2.inventory.bags.pax_circulation.location = 'ambulance';
  act(s2, 'michael', { type: 'inventory', scene: '08.03', op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t2);
  assert.equal(s2.pending.michael?.task, 'retrieve_bag');
  assert.throws(
    () => act(s2, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'patient_positioning' }, t2),
    /retrieving|away/i
  );

  // After returning with bag, patient_positioning succeeds with anti-farming idempotency
  t2 = waitSec(s2, t2, 6);
  act(s2, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'patient_positioning' }, t2);
  const posProc = advanceAndView(s2, 'michael', t2).procedures.active.find(p => p.type === 'patient_positioning');
  const driftBefore = s2.patient.physiology.preloadDrift;
  act(s2, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: posProc.instanceId, expectedRev: posProc.rev, action: 'set_position', payload: { position: 'leg_elevation' } }, t2);
  assert(s2.patient.appliedInterventions.includes('position_preload_support'), 'First positioning records its one-time support effect');
  assert.equal(s2.patient.physiology.preloadDrift, Number((driftBefore * .85).toFixed(4)), 'Support changes the fictional drift once, while elapsed task time still counts');
  // Second positioning must not repeatedly farm stability
  act(s2, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'patient_positioning' }, t2);
  const posProc2 = advanceAndView(s2, 'michael', t2).procedures.active.find(p => p.type === 'patient_positioning');
  const repeatControl = structuredClone(s2);
  act(s2, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: posProc2.instanceId, expectedRev: posProc2.rev, action: 'set_position', payload: { position: 'supine' } }, t2);
  repeatControl.presence = { michael: s2.lastTick, liv: s2.lastTick };
  tick(repeatControl, s2.lastTick);
  assert.equal(s2.patient.stability, repeatControl.patient.stability, 'Repeated positioning has the same result as equal elapsed time without another support effect');
  assert.equal(s2.patient.physiology.preloadDrift, Number((driftBefore * .85).toFixed(4)), 'Repeated positioning cannot multiply the support effect');
});

test('V0.7.2-6. Generic goodbyes in 03.10 and 06.16 do not inflate accurate_detailed handover claims', () => {
  let t = 100000;
  const s = create(7207, t, 'practice_incident', { incident: 'fall' });
  join(s, s.invite, t);
  t = advanceToScene(s, t, '03.10');
  assert(completeMovementIfGated(s, t));
  // Mark obs + history present so p310_01_l_open unlocks l310_evidence_complete -> p310_02_m_add_clean
  s.patient.completed.push('obs', 'history');
  s.patient.observationLog.push({ at: 10, hr: 82, bp: [132, 80], spo2: 97 });

  let pickedBye = false;
  let guard = 30;
  while (scenes[s.index]?.id === '03.10' && guard-- > 0) {
    const mv = advanceAndView(s, 'michael', t);
    if (!mv.turn || mv.conv?.quiet) {
      t = waitSec(s, t, 1);
      continue;
    }
    const av = advanceAndView(s, mv.turn, t);
    const pick =
      av.scene.choices.find(c => c.id === 'l310_evidence_complete') ||
      av.scene.choices.find(c => c.id === 'm310_say_bye_weber') ||
      av.scene.choices[0];
    const isBye = pick.id === 'm310_say_bye_weber';
    if (isBye) pickedBye = true;
    const beforeCount = (s.convMemory.handoverClaims || []).filter(c => c.quality === 'accurate_detailed').length;
    act(s, mv.turn, { type: 'reply', scene: '03.10', nodeId: av.conv.nodeId, nodeRev: av.conv.nodeRev, choice: pick.id }, t);
    if (isBye) {
      const afterCount = (s.convMemory.handoverClaims || []).filter(c => c.quality === 'accurate_detailed').length;
      assert.equal(afterCount, beforeCount, 'Generic goodbye must not add an accurate_detailed handover claim');
    }
    t += 200;
  }
  assert(pickedBye, 'Expected to encounter m310_say_bye_weber in 03.10');
});
