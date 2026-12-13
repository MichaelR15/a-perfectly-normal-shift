import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join,  scenes } from '../src/engine.mjs';
import { evaluateHandoverSummary } from '../src/conversation.mjs';

function openScene(mode, targetSceneId, seed = 7101, opts = {}) {
  let t = 100000;
  const s = create(seed, t, mode, opts);
  join(s, s.invite, t);
  let guard = 0;
  while (scenes[s.index]?.id !== targetSceneId && !s.finished && guard < 1200) {
    guard++;
    const mv = advanceAndView(s, 'michael', t);
    if (!mv.turn || mv.conv?.quiet) {
      t += 1000;
      advanceAndView(s, 'michael', t);
      advanceAndView(s, 'liv', t);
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
  assert.equal(scenes[s.index]?.id, targetSceneId, `Expected to reach scene ${targetSceneId}`);
  return { s, t };
}

test('V0.7b-1. Equipment accessibility blocks ambulance-rack supplies in residential flat until bag is retrieved', () => {
  const { s, t } = openScene('pilot', '08.03', 7101);
  assert.equal(advanceAndView(s, 'michael', t).envContext.inVehicle, false);
  assert.equal(s.inventory.bags.pax_circulation.location, 'ambulance_rack');

  // Start ECG placement, try placing RA while PAX bag is still in ambulance -> REJECTED!
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'ecg_placement' }, t);
  const proc = advanceAndView(s, 'michael', t).procedures.active[0];
  assert.throws(
    () => act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'place_region', payload: { region: 'ra' } }, t),
    /ambulance/i
  );

  // Retrieve PAX circulation bag to patient_side (4.5s logistical retrieval) -> now succeeds!
  act(s, 'michael', { type: 'inventory', scene: '08.03', op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t);
  const t2 = t + 5000;
  advanceAndView(s, 'michael', t2);
  advanceAndView(s, 'liv', t2);
  assert.equal(s.inventory.bags.pax_circulation.location, 'patient_side');
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'place_region', payload: { region: 'ra' } }, t2);
  const afterPlace = advanceAndView(s, 'michael', t2).procedures.active[0];
  assert.equal(afterPlace.steps.placed.ra, true);

  // Remove/reposition lead works and advances rev
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: afterPlace.rev, action: 'remove_region', payload: { region: 'ra' } }, t2);
  assert.equal(advanceAndView(s, 'michael', t2).procedures.active[0].steps.placed.ra, false);
});

test('V0.7b-2. Medication verification snapshot invalidates automatically if agent/amount/route changes post-verification, blocking stale administration', () => {
  let { s, t } = openScene('pilot', '08.03', 7102);
  act(s, 'michael', { type: 'inventory', scene: '08.03', op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t);
  t += 5000; advanceAndView(s, 'michael', t); advanceAndView(s, 'liv', t);

  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'med_preparation' }, t);
  let proc = advanceAndView(s, 'michael', t).procedures.active[0];

  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'select_agent', payload: { agent: 'support_a', amount: 'A2', route: 'Route X' } }, t);
  proc = advanceAndView(s, 'michael', t).procedures.active[0];
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'draw_syringe' }, t);
  proc = advanceAndView(s, 'michael', t).procedures.active[0];
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'label_item' }, t);
  proc = advanceAndView(s, 'michael', t).procedures.active[0];
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'verify', instanceId: proc.instanceId, expectedRev: proc.rev }, t);
  proc = advanceAndView(s, 'michael', t).procedures.active[0];
  assert.equal(proc.steps.verified, true);
  assert.equal(proc.verifiedSnapshot.agent, 'support_a');
  assert.equal(proc.verifiedSnapshot.verifiedBy, 'liv');

  // Modify agent AFTER verification -> invalidates verification & label!
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'select_agent', payload: { agent: 'support_b', amount: 'B2', route: 'Route Y' } }, t);
  proc = advanceAndView(s, 'michael', t).procedures.active[0];
  assert.equal(proc.steps.verified, false);
  assert.equal(proc.verifiedSnapshot, null);
  assert.equal(proc.steps.labelled, false);
  assert.match(proc.steps.invalidatedReason, /re-verify required/i);

  // Stale administration attempt by Liv is REJECTED!
  assert.throws(
    () => act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'administer' }, t),
    /verification/i
  );

  // Re-draw, re-label, re-verify, administer succeeds cleanly
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'draw_syringe' }, t);
  proc = advanceAndView(s, 'michael', t).procedures.active[0];
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'label_item' }, t);
  proc = advanceAndView(s, 'michael', t).procedures.active[0];
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'verify', instanceId: proc.instanceId, expectedRev: proc.rev }, t);
  proc = advanceAndView(s, 'michael', t).procedures.active[0];
  assert.equal(proc.verifiedSnapshot.agent, 'support_b');
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev, action: 'administer' }, t);
  assert.equal(advanceAndView(s, 'liv', t).patient.interventions.length, 1);
  assert.equal(s.patient.treatmentLog[0].agent, 'support_b');
});

test('V0.7b-3. Stale expectedRev, non-owner ordinary interrupt, stretcher dock bypass, and insufficient supplies are rejected server-side', () => {
  let { s, t } = openScene('pilot', '08.03', 7103);
  act(s, 'michael', { type: 'inventory', scene: '08.03', op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t);
  t += 5000; advanceAndView(s, 'michael', t); advanceAndView(s, 'liv', t);

  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'ecg_placement' }, t);
  const proc = advanceAndView(s, 'michael', t).procedures.active[0];

  // Stale expectedRev rejected
  assert.throws(
    () => act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: proc.instanceId, expectedRev: proc.rev + 99, action: 'place_region', payload: { region: 'ra' } }, t),
    /revision/i
  );

  // A client emergency flag alone cannot authorize a non-owner interruption.
  assert.throws(
    () => act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'interrupt', instanceId: proc.instanceId, reason: 'casual' }, t),
    /pause|emergency/i
  );
  assert.throws(() => act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'interrupt', instanceId: proc.instanceId, emergency: true }, t), /pause|emergency/i);
  s.patient.stability = 31; // Explicit fictional critical-state fixture.
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'interrupt', instanceId: proc.instanceId, reason: 'critical_deterioration', emergency: true }, t);
  assert.equal(advanceAndView(s, 'liv', t).procedures.active[0].status, 'interrupted');

  // Direct stretcher dock bypass without 2-person coordinated lift rejected!
  assert.throws(
    () => act(s, 'michael', { type: 'inventory', scene: '08.03', op: 'control_device', deviceId: 'kartsana_stretcher', control: 'dock', value: true }, t),
    /cooperative/i
  );

  // Insufficient supplies rejected cleanly without silent creation
  s.inventory.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes = 0;
  s.inventory.bags.vehicle_locker.compartments.consumables.items.ecg_electrodes = 0;
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'resume', instanceId: proc.instanceId }, t);
  const resumed = advanceAndView(s, 'michael', t).procedures.active[0];
  assert.throws(
    () => act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: resumed.instanceId, expectedRev: resumed.rev, action: 'place_region', payload: { region: 'ra' } }, t),
    /unavailable|insufficient/i
  );
});

test('V0.7b-4. Physical assessment populates findingsLedger; multi-site trauma bleeding control is trauma-only and reduces drift; dynamic ETA & O2 cylinder consumption step over time', () => {
  // Trauma incident with trauma_c (3 bleed sites including chest_wall_seal)
  let { s, t } = openScene('practice_incident', '06.03', 7104, { incident: 'trauma', caseVariants: { trauma: 'trauma_c', traumaBackupMode: 'arrives_before_transport' } });
  act(s, 'michael', { type: 'inventory', scene: '06.03', op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t);
  act(s, 'liv', { type: 'inventory', scene: '06.03', op: 'retrieve_bag', equipmentId: 'pax_airway' }, t);
  t += 5000; advanceAndView(s, 'michael', t); advanceAndView(s, 'liv', t);

  // Physical assessment records all 4 zones into findingsLedger
  act(s, 'liv', { type: 'procedure', scene: '06.03', op: 'start', procedureType: 'physical_assessment' }, t);
  let assess = advanceAndView(s, 'liv', t).procedures.active.find(p => p.type === 'physical_assessment');
  for (const region of ['head_neuro', 'chest_resp', 'abdomen_pelvis', 'extremities_perfusion']) {
    act(s, 'liv', { type: 'procedure', scene: '06.03', op: 'step', instanceId: assess.instanceId, expectedRev: assess.rev, action: 'inspect_region', payload: { region } }, t);
    assess = advanceAndView(s, 'liv', t).procedures.active.find(p => p.type === 'physical_assessment');
  }
  act(s, 'liv', { type: 'procedure', scene: '06.03', op: 'step', instanceId: assess.instanceId, expectedRev: assess.rev, action: 'complete_assessment' }, t);
  assert.equal(advanceAndView(s, 'liv', t).findingsLedger.observed.filter(f => f.id?.startsWith('exam_')).length, 4);

  // Multi-site trauma bleeding control (3 sites on trauma_c)
  const driftBefore = s.patient.drift;
  act(s, 'michael', { type: 'procedure', scene: '06.03', op: 'start', procedureType: 'bleeding_control' }, t);
  let bleed = advanceAndView(s, 'michael', t).procedures.active.find(p => p.type === 'bleeding_control');
  assert.deepEqual(Object.keys(bleed.steps.sites).sort(), ['chest_wall_seal', 'flank_bleed', 'forearm_bleed']);
  for (const siteId of Object.keys(bleed.steps.sites)) {
    for (const stage of ['pressure', 'dress']) {
      act(s, 'michael', { type: 'procedure', scene: '06.03', op: 'step', instanceId: bleed.instanceId, expectedRev: bleed.rev, action: 'treat_site', payload: { siteId, stage } }, t);
      bleed = advanceAndView(s, 'michael', t).procedures.active.find(p => p.type === 'bleeding_control');
    }
  }
  assert(s.patient.drift < driftBefore, 'Controlled multi-site bleeding should reduce physiological drift');

  // Dynamic ETA arrival & ongoing O2 cylinder consumption
  s.mdt.resources.nef.status = 'assigned';
  s.mdt.resources.nef.etaSeconds = 5;
  const oxyBefore = s.inventory.devices.oxygen_unit.cylinderPct;
  assert.throws(() => act(s, 'liv', { type: 'inventory', scene: '06.03', op: 'control_device', deviceId: 'oxygen_unit', control: 'attach_mask', value: true }, t), /retrieve/);
  act(s, 'liv', { type: 'inventory', scene: '06.03', op: 'retrieve_bag', equipmentId: 'oxygen_unit' }, t);
  t += 5000; advanceAndView(s, 'michael', t); advanceAndView(s, 'liv', t);
  act(s, 'liv', { type: 'inventory', scene: '06.03', op: 'control_device', deviceId: 'oxygen_unit', control: 'attach_mask', value: true }, t);
  act(s, 'liv', { type: 'inventory', scene: '06.03', op: 'control_device', deviceId: 'oxygen_unit', control: 'flow', value: 12 }, t);
  advanceAndView(s, 'michael', t + 6000);
  advanceAndView(s, 'liv', t + 6000);
  assert.equal(s.mdt.resources.nef.status, 'arrived');
  assert.equal(s.shiftState.supportingResources.physicianArrived, true);
  assert(s.inventory.devices.oxygen_unit.cylinderPct < oxyBefore, 'Running O2 flow must gradually deplete cylinderPct over simulated time');
});

test('V0.7b-5. Unified evidence-based handover strictly separates patient severity from handover quality (critically unstable patient can earn excellent_detailed)', () => {
  const { s, t } = openScene('practice_incident', '06.03', 7105, { incident: 'trauma', caseVariants: { trauma: 'trauma_c' } });
  const p = s.patient;
  // Critically unstable patient (< 36), BUT crew escalated, had zero delays/adverse events, recorded 2 obs, history, meds, exam, and accurate detailed handover claims!
  p.stability = 26;
  p.delay = false;
  p.escalated = true;
  p.adverseEvents = [];
  p.observationLog = [
    { at: 10, hr: 128, bp: [84, 52], spo2: 91, rr: 26 },
    { at: 40, hr: 124, bp: [86, 54], spo2: 92, rr: 24 }
  ];
  p.enquiriesAsked = ['onset', 'meds_allergies', 'perfusion'];
  s.convMemory.handoverClaims = [
    { quality: 'accurate_detailed', claim: 'reported exact trend' },
    { quality: 'accurate_detailed', claim: 'reported active interventions' }
  ];

  const evalClean = evaluateHandoverSummary(s);
  assert.equal(evalClean.patientSeverity, 'critical');
  assert.equal(evalClean.classification, 'excellent_detailed', 'Critically unstable patient with complete accurate care must NOT be penalized as professional_concern');

  // Now add avoidable delay -> professional_concern
  p.delay = true;
  const evalConcern = evaluateHandoverSummary(s);
  assert.equal(evalConcern.classification, 'professional_concern');
});

test('V0.7b-6. All 6 replay/practice modes initialize cleanly and practice modes isolate from full-shift progress', () => {
  const t = 100000;
  const m1 = create(7111, t, 'full');
  const m2 = create(7112, t, 'full', { caseVariants: { fall: 'fall_b', trauma: 'trauma_d', evening: 'evening_c' } });
  const m3 = create(7113, t, 'practice_chapter', { chapter: '05' });
  const m4 = create(7114, t, 'practice_incident', { incident: 'fall', caseVariants: { fall: 'fall_a' } });
  const m5 = create(7115, t, 'opening');
  const m6 = create(7116, t, 'pilot');

  assert.equal(scenes[m1.index].id, '01.01');
  assert.equal(m1.isPractice, false);
  assert.equal(m2.caseOverride.trauma, 'trauma_d');
  assert.equal(scenes[m3.index].id, '05.01');
  assert.equal(m3.isPractice, true);
  assert.equal(scenes[m4.index].id, '03.01');
  assert.equal(m4.isPractice, true);
  assert.equal(scenes[m5.index].id, '01.01');
  assert.equal(scenes[m6.index].id, '08.01');
});
