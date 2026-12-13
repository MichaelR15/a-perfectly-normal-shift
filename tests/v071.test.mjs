import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join,  scenes, RETIRED_PHYSICAL_TASKS } from '../src/engine.mjs';
import { completeMovementIfGated } from './helpers.mjs';

function tickMs(s, t, ms) {
  const next = t + ms;
  advanceAndView(s, 'michael', next);
  advanceAndView(s, 'liv', next);
  return next;
}

function advanceToScene(s, t, targetId) {
  let guard = 0;
  while (scenes[s.index]?.id !== targetId && !s.finished && guard < 1500) {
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
      t = tickMs(s, t, 1000);
      continue;
    }
    if (mv.scene.joint) {
      const lv = advanceAndView(s, 'liv', t);
      act(s, 'michael', { type: 'reply', scene: mv.scene.id, nodeId: mv.conv?.nodeId, nodeRev: mv.conv?.nodeRev, choice: mv.scene.choices[0].id }, t);
      act(s, 'liv', { type: 'reply', scene: lv.scene.id, nodeId: lv.conv?.nodeId, nodeRev: lv.conv?.nodeRev, choice: lv.scene.choices[0].id }, t);
    } else {
      const av = advanceAndView(s, mv.turn, t);
      act(s, mv.turn, { type: 'reply', scene: av.scene.id, nodeId: av.conv.nodeId, nodeRev: av.conv.nodeRev, choice: av.scene.choices[0].id }, t);
    }
    t += 200;
  }
  assert.equal(scenes[s.index]?.id, targetId, `Expected to reach ${targetId}`);
  return t;
}

function retrieveBagAndWait(s, t, role, sceneId, equipmentId) {
  act(s, role, { type: 'inventory', scene: sceneId, op: 'retrieve_bag', equipmentId }, t);
  if (s.pending[role]?.task === 'retrieve_bag') {
    t = tickMs(s, t, 5000);
  }
  return t;
}

function completeEcgAndSpo2(s, t, role, sceneId) {
  // Interactive 4-lead ECG
  act(s, role, { type: 'procedure', scene: sceneId, op: 'start', procedureType: 'ecg_placement' }, t);
  let p = advanceAndView(s, role, t).procedures.active.find(x => x.type === 'ecg_placement');
  for (const region of ['ra', 'la', 'rl', 'll']) {
    act(s, role, { type: 'procedure', scene: sceneId, op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'place_region', payload: { region } }, t);
    p = advanceAndView(s, role, t).procedures.active.find(x => x.type === 'ecg_placement');
  }
  act(s, role, { type: 'procedure', scene: sceneId, op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'confirm_connection' }, t);

  // Interactive SpO2 & NIBP
  act(s, role, { type: 'procedure', scene: sceneId, op: 'start', procedureType: 'spo2_nibp_setup' }, t);
  let sp = advanceAndView(s, role, t).procedures.active.find(x => x.type === 'spo2_nibp_setup');
  for (const region of ['finger_sensor', 'upper_arm_cuff', 'hose_lock']) {
    act(s, role, { type: 'procedure', scene: sceneId, op: 'step', instanceId: sp.instanceId, expectedRev: sp.rev, action: 'place_region', payload: { region } }, t);
    sp = advanceAndView(s, role, t).procedures.active.find(x => x.type === 'spo2_nibp_setup');
  }
  act(s, role, { type: 'procedure', scene: sceneId, op: 'step', instanceId: sp.instanceId, expectedRev: sp.rev, action: 'confirm_connection' }, t);
  return t;
}

test('V0.7.1-1. Retired physical tasks, legacy treatment endpoint, and active-drug treatment_stage are rejected server-side; conservative monitor_hold remains valid', () => {
  let t = 100000;
  const s = create(7201, t, 'pilot');
  join(s, s.invite, t);
  t = advanceToScene(s, t, '08.03');

  // Retired physical tasks hidden from scene.tasks and rejected server-side
  const mv = advanceAndView(s, 'michael', t);
  for (const retired of Object.keys(RETIRED_PHYSICAL_TASKS)) {
    assert(!mv.scene.tasks.some(tk => tk.id === retired), `Retired task ${retired} must not appear in advanceAndView().scene.tasks`);
  }
  assert.throws(() => act(s, 'michael', { type: 'task', scene: '08.03', task: 'attach_ecg' }, t), /retired/i);
  assert.throws(() => act(s, 'michael', { type: 'task', scene: '08.03', task: 'attach_spo2' }, t), /retired/i);

  // NIBP cannot be cycled before interactive cuff placement
  assert.throws(() => act(s, 'michael', { type: 'monitor_control', scene: '08.03', control: 'trigger_nibp' }, t), /cuff/i);
  assert.throws(() => act(s, 'michael', { type: 'task', scene: '08.03', task: 'nibp_measure' }, t), /cuff/i);

  // Advance to 08.04 (allowTreatment: true)
  t = advanceToScene(s, t, '08.04');
  // Legacy treatment endpoint retired
  assert.throws(() => act(s, 'liv', { type: 'treatment', scene: '08.04', agent: 'support_a', amount: 'A2', route: 'Route X' }, t), /retired/i);
  // Active drug via treatment_stage rejected (must use interactive med_preparation!)
  act(s, 'liv', { type: 'treatment_stage', scene: '08.04', stage: 'select', agent: 'support_a', amount: 'A2', route: 'Route X' }, t);
  assert.throws(() => act(s, 'michael', { type: 'treatment_stage', scene: '08.04', stage: 'prepare', agent: 'support_a' }, t), /med_preparation/i);
  assert.throws(() => act(s, 'liv', { type: 'treatment_stage', scene: '08.04', stage: 'administer', agent: 'support_a', amount: 'A2', route: 'Route X' }, t), /med_preparation/i);

  // Watchful monitoring (monitor_hold) works cleanly without preparing a syringe!
  act(s, 'liv', { type: 'treatment_stage', scene: '08.04', stage: 'select', agent: 'monitor_hold', amount: 'M0', route: 'Observation only' }, t);
  act(s, 'liv', { type: 'treatment_stage', scene: '08.04', stage: 'prepare', agent: 'monitor_hold' }, t);
  act(s, 'liv', { type: 'treatment_stage', scene: '08.04', stage: 'administer', agent: 'monitor_hold', amount: 'M0', route: 'Observation only' }, t);
  t = tickMs(s, t, 2000);
  assert.equal(s.patient.treatmentLog.length, 1);
  assert.equal(s.patient.treatmentLog[0].agent, 'monitor_hold');
});

test('V0.7.1-2. Entering transport (08.05) never auto-connects missing sensors; previously attached sensors remain connected', () => {
  // Run A: skip sensor attachment in 08.03 -> enter 08.05 -> sensors MUST stay disconnected!
  let t1 = 100000;
  const s1 = create(7202, t1, 'pilot');
  join(s1, s1.invite, t1);
  t1 = advanceToScene(s1, t1, '08.05');
  const eq1 = advanceAndView(s1, 'michael', t1).patient.equipment;
  assert.equal(eq1.ecgConnected, false);
  assert.equal(eq1.spo2Connected, false);
  assert.equal(eq1.nibpCuffApplied, false);

  // Run B: attach ECG & SpO2/NIBP interactively in 08.03 -> enter 08.05 -> sensors stay connected!
  let t2 = 100000;
  const s2 = create(7202, t2, 'pilot');
  join(s2, s2.invite, t2);
  t2 = advanceToScene(s2, t2, '08.03');
  t2 = retrieveBagAndWait(s2, t2, 'michael', '08.03', 'pax_circulation');
  t2 = completeEcgAndSpo2(s2, t2, 'michael', '08.03');
  t2 = advanceToScene(s2, t2, '08.05');
  const eq2 = advanceAndView(s2, 'michael', t2).patient.equipment;
  assert.equal(eq2.ecgConnected, true);
  assert.equal(eq2.spo2Connected, true);
  assert.equal(eq2.nibpCuffApplied, true);
});

test('V0.7.1-3. Mandatory expectedRev enforcement, transactional partial-shortage med prep, and discardedSupplies audit', () => {
  let t = 100000;
  const s = create(7203, t, 'pilot');
  join(s, s.invite, t);
  t = advanceToScene(s, t, '08.03');
  t = retrieveBagAndWait(s, t, 'michael', '08.03', 'pax_circulation');

  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'med_preparation' }, t);
  let p = advanceAndView(s, 'michael', t).procedures.active[0];

  // Omitted expectedRev REJECTED!
  assert.throws(
    () => act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: p.instanceId, action: 'select_agent', payload: { agent: 'support_a', amount: 'A2', route: 'Route X' } }, t),
    /revision/i
  );

  // Select agent with valid expectedRev
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'select_agent', payload: { agent: 'support_a', amount: 'A2', route: 'Route X' } }, t);
  p = advanceAndView(s, 'michael', t).procedures.active[0];

  // Transactional shortage test: vial available, syringes = 0 -> draw_syringe fails AND deducts ZERO vials!
  const vialsBefore = s.inventory.bags.pax_circulation.compartments.treatment_fictional.items.sim_agent_a_vials;
  s.inventory.bags.pax_circulation.compartments.treatment_fictional.items.syringes_fictional = 0;
  s.inventory.bags.vehicle_locker.compartments.consumables.items.syringes_fictional = 0;
  assert.throws(
    () => act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'draw_syringe' }, t),
    /unavailable/i
  );
  assert.equal(s.inventory.bags.pax_circulation.compartments.treatment_fictional.items.sim_agent_a_vials, vialsBefore, 'Transactional failure must not deduct vial');

  // Restore syringe, draw, then reconfigure -> logs discardedSupplies explicitly
  s.inventory.bags.pax_circulation.compartments.treatment_fictional.items.syringes_fictional = 4;
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'draw_syringe' }, t);
  p = advanceAndView(s, 'michael', t).procedures.active[0];
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'select_agent', payload: { agent: 'support_b', amount: 'B2', route: 'Route Y' } }, t);
  p = advanceAndView(s, 'michael', t).procedures.active[0];
  assert.equal(p.discardedSupplies.length, 1);
  assert.equal(p.discardedSupplies[0].agent, 'support_a');
});

test('V0.7.1-4. Anti-farming: repeating trauma bleeding_control on already-controlled sites yields zero additional drift reduction', () => {
  let t = 100000;
  const s = create(7204, t, 'practice_incident', { incident: 'trauma', caseVariants: { trauma: 'trauma_c', traumaBackupMode: 'unavailable_before_transport' } });
  join(s, s.invite, t);
  t = advanceToScene(s, t, '06.03');
  t = retrieveBagAndWait(s, t, 'michael', '06.03', 'pax_circulation');

  const driftInitial = s.patient.drift;
  // Pass 1: control all 3 trauma sites
  act(s, 'michael', { type: 'procedure', scene: '06.03', op: 'start', procedureType: 'bleeding_control' }, t);
  let b1 = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'bleeding_control');
  for (const siteId of Object.keys(b1.steps.sites)) {
    for (const stage of ['pressure', 'dress']) {
      act(s, 'michael', { type: 'procedure', scene: '06.03', op: 'step', instanceId: b1.instanceId, expectedRev: b1.rev, action: 'treat_site', payload: { siteId, stage } }, t);
      b1 = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'bleeding_control');
    }
  }
  const driftAfterPass1 = s.patient.drift;
  assert(driftAfterPass1 < driftInitial, 'First bleeding control pass should reduce drift');

  // Pass 2: repeat bleeding_control on the SAME patient -> re-dressing allowed, ZERO extra drift reduction!
  act(s, 'michael', { type: 'procedure', scene: '06.03', op: 'start', procedureType: 'bleeding_control' }, t);
  let b2 = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'bleeding_control');
  for (const siteId of Object.keys(b2.steps.sites)) {
    for (const stage of ['pressure', 'dress']) {
      act(s, 'michael', { type: 'procedure', scene: '06.03', op: 'step', instanceId: b2.instanceId, expectedRev: b2.rev, action: 'treat_site', payload: { siteId, stage } }, t);
      b2 = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'bleeding_control');
    }
  }
  assert.equal(s.patient.drift, driftAfterPass1, 'Repeated bleeding_control must NOT farm extra drift reduction');
});

test('V0.7.1-5. Logistical bag retrieval occupies retrieving player for 4.5s while partner stays active; move_equipment cannot teleport rig bags', () => {
  let t = 100000;
  const s = create(7205, t, 'pilot');
  join(s, s.invite, t);
  t = advanceToScene(s, t, '08.03');

  // Teleport via move_equipment rejected while away from rig
  assert.throws(
    () => act(s, 'michael', { type: 'inventory', scene: '08.03', op: 'move_equipment', equipmentId: 'pax_circulation', targetLocation: 'patient_side' }, t),
    /retrieve_bag/i
  );

  // Start logistical retrieval -> occupies Michael for 4.5s, bag still in ambulance until timer finishes!
  act(s, 'michael', { type: 'inventory', scene: '08.03', op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t);
  assert.equal(advanceAndView(s, 'michael', t).pending.task, 'retrieve_bag');
  assert.equal(s.inventory.bags.pax_circulation.location, 'ambulance_rack');

  // While Michael is at the ambulance, Liv can still perform independent physical assessment!
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'physical_assessment' }, t);
  const assess = advanceAndView(s, 'liv', t).procedures.active.find(x => x.type === 'physical_assessment');
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: assess.instanceId, expectedRev: assess.rev, action: 'inspect_region', payload: { region: 'head_neuro' } }, t);

  // After 5s elapsed, Michael returns with the PAX bag!
  t = tickMs(s, t, 5000);
  assert.equal(advanceAndView(s, 'michael', t).pending, undefined);
  assert.equal(s.inventory.bags.pax_circulation.location, 'patient_side');
});

test('V0.7.1-6. Full-shift 3-incident isolation & persistence: Herr Weber findings NEVER leak into Trauma or Herr Lindner; inventory & contamination persist across all 3 incidents', () => {
  let t = 100000;
  const s = create(7206, t, 'full', { caseVariants: { fall: 'fall_a', trauma: 'trauma_b', evening: 'evening_b', traumaBackupMode: 'unavailable_before_transport' } });
  join(s, s.invite, t);

  // Incident 1 (Herr Weber, 03.03): retrieve PAX bag, complete interactive ECG/SpO2 + physical exam + NIBP
  t = advanceToScene(s, t, '03.03');
  const weberId = s.patient.patientInstanceId;
  t = retrieveBagAndWait(s, t, 'michael', '03.03', 'pax_circulation');
  t = completeEcgAndSpo2(s, t, 'michael', '03.03');
  act(s, 'liv', { type: 'procedure', scene: '03.03', op: 'start', procedureType: 'physical_assessment' }, t);
  let pa1 = advanceAndView(s, 'liv', t).procedures.active.find(x => x.type === 'physical_assessment');
  act(s, 'liv', { type: 'procedure', scene: '03.03', op: 'step', instanceId: pa1.instanceId, expectedRev: pa1.rev, action: 'inspect_region', payload: { region: 'abdomen_pelvis' } }, t);
  pa1 = advanceAndView(s, 'liv', t).procedures.active.find(x => x.type === 'physical_assessment');
  act(s, 'liv', { type: 'procedure', scene: '03.03', op: 'step', instanceId: pa1.instanceId, expectedRev: pa1.rev, action: 'complete_assessment' }, t);
  act(s, 'michael', { type: 'monitor_control', scene: '03.03', control: 'trigger_nibp' }, t);
  t = tickMs(s, t, 6500);
  const elecAfterWeber = s.inventory.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes;

  // Finish Incident 1 -> advance to Incident 2 (06.03 Trauma) without doing ANY exam on trauma patient
  t = advanceToScene(s, t, '06.03');
  const traumaId = s.patient.patientInstanceId;
  assert.notEqual(traumaId, weberId);
  // Consumed electrodes from Incident 1 MUST remain consumed!
  assert.equal(s.inventory.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes, elecAfterWeber);
  // Finish Incident 2 -> verify Trauma outcome records hasExam === false (Herr Weber's exam did NOT leak!)
  t = advanceToScene(s, t, '07.01');
  const weberOut = s.outcomes.find(o => o.kind === 'fall');
  const traumaOut = s.outcomes.find(o => o.kind === 'trauma');
  assert.equal(weberOut.handoverDetail.hasExam, true);
  assert.equal(traumaOut.handoverDetail.hasExam, false, 'Herr Weber exam must NEVER satisfy trauma patient assessment!');
  assert.equal(s.shiftState.supportingResources.jonasDriving, true, 'Crew-only trauma route must set jonasDriving');
  // Contamination persists into 07.01 until cleaned
  assert(Object.values(s.inventory.contamination).some(Boolean), 'Trauma contamination must persist into 07.01');

  // Advance to Incident 3 (08.03 Evening) -> verify unique patientInstanceId & clean isolation
  t = advanceToScene(s, t, '08.03');
  assert.notEqual(s.patient.patientInstanceId, weberId);
  assert.notEqual(s.patient.patientInstanceId, traumaId);
});

test('V0.7.1-7. Complete ordinary-gameplay incident matrix: all 3 fall variants and all 4 trauma variants/backup routes finish with evidence-based handoverDetail', () => {
  // All 3 Herr Weber (fall) variants
  for (const variant of ['fall_a', 'fall_b', 'fall_c']) {
    let t = 100000;
    const s = create(7301, t, 'practice_incident', { incident: 'fall', caseVariants: { fall: variant } });
    join(s, s.invite, t);
    t = advanceToScene(s, t, '03.03');
    t = retrieveBagAndWait(s, t, 'michael', '03.03', 'pax_circulation');
    t = completeEcgAndSpo2(s, t, 'michael', '03.03');
    act(s, 'liv', { type: 'procedure', scene: '03.03', op: 'start', procedureType: 'physical_assessment' }, t);
    let pa = advanceAndView(s, 'liv', t).procedures.active.find(x => x.type === 'physical_assessment');
    act(s, 'liv', { type: 'procedure', scene: '03.03', op: 'step', instanceId: pa.instanceId, expectedRev: pa.rev, action: 'inspect_region', payload: { region: 'abdomen_pelvis' } }, t);
    pa = advanceAndView(s, 'liv', t).procedures.active.find(x => x.type === 'physical_assessment');
    act(s, 'liv', { type: 'procedure', scene: '03.03', op: 'step', instanceId: pa.instanceId, expectedRev: pa.rev, action: 'complete_assessment' }, t);
    act(s, 'michael', { type: 'monitor_control', scene: '03.03', control: 'trigger_nibp' }, t);
    t = tickMs(s, t, 6500);
    // Advance to finish practice incident
    let guard = 0;
    while (!s.finished && guard < 400) {
      guard++;
      const mv = advanceAndView(s, 'michael', t);
      if (!mv.turn || mv.conv?.quiet) {
        if (completeMovementIfGated(s, t)) { t += 200; continue; }
        t = tickMs(s, t, 1000);
        continue;
      }
      const av = advanceAndView(s, mv.turn, t);
      act(s, mv.turn, { type: 'reply', scene: av.scene.id, nodeId: av.conv.nodeId, nodeRev: av.conv.nodeRev, choice: av.scene.choices[0].id }, t);
      t += 200;
    }
    assert.equal(s.finished, true);
    assert.equal(s.outcomes[0].kind, 'fall');
    assert.equal(s.outcomes[0].handoverDetail.patientVariant, variant);
    assert.equal(s.outcomes[0].handoverDetail.hasExam, true);
  }

  // All 4 Trauma variants & all 4 backup routes
  const matrix = [
    ['trauma_a', 'arrives_before_transport'],
    ['trauma_b', 'arrives_late_on_scene'],
    ['trauma_c', 'unavailable_before_transport'],
    ['trauma_d', 'hospital_only']
  ];
  for (const [variant, backupMode] of matrix) {
    let t = 100000;
    const s = create(7302, t, 'practice_incident', { incident: 'trauma', caseVariants: { trauma: variant, traumaBackupMode: backupMode } });
    join(s, s.invite, t);
    t = advanceToScene(s, t, '06.03');
    t = retrieveBagAndWait(s, t, 'michael', '06.03', 'pax_circulation');
    act(s, 'michael', { type: 'procedure', scene: '06.03', op: 'start', procedureType: 'bleeding_control' }, t);
    let b = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'bleeding_control');
    for (const siteId of Object.keys(b.steps.sites)) {
      for (const stage of ['pressure', 'dress']) {
        act(s, 'michael', { type: 'procedure', scene: '06.03', op: 'step', instanceId: b.instanceId, expectedRev: b.rev, action: 'treat_site', payload: { siteId, stage } }, t);
        b = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'bleeding_control');
      }
    }
    let guard = 0;
    while (!s.finished && guard < 600) {
      guard++;
      const mv = advanceAndView(s, 'michael', t);
      if (!mv.turn || mv.conv?.quiet) {
        if (completeMovementIfGated(s, t)) { t += 200; continue; }
        t = tickMs(s, t, 1000);
        continue;
      }
      const av = advanceAndView(s, mv.turn, t);
      act(s, mv.turn, { type: 'reply', scene: av.scene.id, nodeId: av.conv.nodeId, nodeRev: av.conv.nodeRev, choice: av.scene.choices[0].id }, t);
      t += 200;
    }
    assert.equal(s.finished, true);
    assert.equal(s.outcomes[0].kind, 'trauma');
    if (s.outcomes[0].route?.startsWith('loss_')) {
      assert.equal(s.outcomes[0].handoverDetail, null, 'Incident closure has its own recorded route');
      assert.equal(s.shiftState.selectedVariants.trauma, variant);
    } else {
      assert.equal(s.outcomes[0].handoverDetail.patientVariant, variant);
      assert.equal(s.outcomes[0].handoverDetail.hasExam, true);
    }
    if (!s.outcomes[0].route?.startsWith('loss_') && (backupMode === 'unavailable_before_transport' || backupMode === 'hospital_only')) {
      assert.equal(s.shiftState.supportingResources.jonasDriving, true);
    }
  }
});
