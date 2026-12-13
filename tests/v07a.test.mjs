import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join,  scenes } from '../src/engine.mjs';

function openPilotAt0803(seed = 7001) {
  let t = 100000;
  const s = create(seed, t, 'pilot');
  join(s, s.invite, t);
  // Advance 08.01 -> 08.02 -> 08.03 (apartment contact starts leads-off!)
  while (scenes[s.index].id !== '08.03') {
    const mv = advanceAndView(s, 'michael', t);
    if (!mv.turn || mv.conv?.quiet) {
      t += 1000;
      advanceAndView(s, 'michael', t);
      advanceAndView(s, 'liv', t);
      continue;
    }
    const av = advanceAndView(s, mv.turn, t);
    act(s, mv.turn, { type: 'reply', scene: av.scene.id, nodeId: av.conv.nodeId, nodeRev: av.conv.nodeRev, choice: av.scene.choices[0].id }, t);
    t += 200;
  }
  // Bring PAX circulation bag from ambulance to patient side in 08.03 residential flat (4.5s logistical retrieval)
  act(s, 'michael', { type: 'inventory', scene: '08.03', op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t);
  t += 5000;
  advanceAndView(s, 'michael', t);
  advanceAndView(s, 'liv', t);
  return { s, t };
}

function getRev(s, role, procId, t) {
  return advanceAndView(s, role, t).procedures.active.find(p => p.instanceId === procId)?.rev;
}

test('V0.7a-1. Interactive 4-lead ECG placement rejects incomplete/invalid regions, deducts electrodes idempotently, and connects ECG on completion', () => {
  const { s, t } = openPilotAt0803(7001);
  const beforeElec = s.inventory.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes;
  assert.equal(advanceAndView(s, 'michael', t).patient.equipment.ecgConnected, false);

  // Start ECG placement (works even if it is Liv's conversational turn!)
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'ecg_placement' }, t);
  const procId = advanceAndView(s, 'michael', t).procedures.active[0].instanceId;

  // Duplicate exclusive procedure start rejected
  assert.throws(() => act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'ecg_placement' }, t));

  // Invalid region rejected
  assert.throws(() => act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'place_region', payload: { region: 'nose' } }, t));

  // Place 2 leads, attempt premature confirm -> rejected with lead_off_artefact
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'place_region', payload: { region: 'ra' } }, t);
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'place_region', payload: { region: 'la' } }, t);
  assert.throws(() => act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'confirm_connection' }, t));

  // Re-clicking already placed lead RA does NOT double-consume electrode!
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'place_region', payload: { region: 'ra' } }, t);
  assert.equal(s.inventory.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes, beforeElec - 2);

  // Place remaining leads and confirm -> connects ECG!
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'place_region', payload: { region: 'rl' } }, t);
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'place_region', payload: { region: 'll' } }, t);
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'confirm_connection' }, t);

  const after = advanceAndView(s, 'michael', t);
  assert.equal(after.patient.equipment.ecgConnected, true);
  assert.equal(after.inventory.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes, beforeElec - 4);
  assert(after.procedures.history.some(h => h.instanceId === procId && h.status === 'completed'));
});

test('V0.7a-2. Interactive SpO2 & NIBP setup, procedure interrupt/resume, reconnect persistence, and cancellation', () => {
  const { s, t } = openPilotAt0803(7002);
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'spo2_nibp_setup' }, t);
  const procId = advanceAndView(s, 'liv', t).procedures.active[0].instanceId;

  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'liv', procId, t), action: 'place_region', payload: { region: 'finger_sensor' } }, t);

  // Interrupt preserves partial progress
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'interrupt', instanceId: procId, reason: 'patient_spoke' }, t);
  assert.throws(() => act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'liv', procId, t), action: 'place_region', payload: { region: 'upper_arm_cuff' } }, t));

  // Simulate reconnect (fresh view after elapsed time): interrupted partial progress is intact!
  const vRe = advanceAndView(s, 'liv', t + 2000);
  const instRe = vRe.procedures.active.find(p => p.instanceId === procId);
  assert.equal(instRe.status, 'interrupted');
  assert.equal(instRe.steps.placed.finger_sensor, true);

  // Resume and finish
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'resume', instanceId: procId }, t + 2000);
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'liv', procId, t + 2000), action: 'place_region', payload: { region: 'upper_arm_cuff' } }, t + 2000);
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'liv', procId, t + 2000), action: 'place_region', payload: { region: 'hose_lock' } }, t + 2000);
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'liv', procId, t + 2000), action: 'confirm_connection' }, t + 2000);

  const done = advanceAndView(s, 'liv', t + 2000);
  assert.equal(done.patient.equipment.spo2Connected, true);
  assert.equal(done.patient.equipment.nibpCuffApplied, true);

  // Test cancel / abandon records authoritative abandoned entry
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'oxygen_ventilator_setup' }, t + 2200);
  const oxyId = advanceAndView(s, 'michael', t + 2200).procedures.active[0].instanceId;
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'cancel', instanceId: oxyId }, t + 2200);
  assert(advanceAndView(s, 'michael', t + 2200).procedures.history.some(h => h.instanceId === oxyId && h.status === 'abandoned'));
});

test('V0.7a-3. Fictional medication preparation requires independent partner verification, prevents self-verify & duplicate consumption, and Liv authorises', () => {
  const { s, t } = openPilotAt0803(7003);
  const beforeVials = s.inventory.bags.pax_circulation.compartments.treatment_fictional.items.sim_agent_a_vials;
  const beforeSyr = s.inventory.bags.pax_circulation.compartments.treatment_fictional.items.syringes_fictional;

  // Michael starts prep, selects Agent A, draws syringe, labels it
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'start', procedureType: 'med_preparation' }, t);
  const procId = advanceAndView(s, 'michael', t).procedures.active[0].instanceId;

  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'select_agent', payload: { agent: 'support_a', amount: 'A2', route: 'Route X' } }, t);
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'draw_syringe' }, t);
  // Second draw_syringe click is idempotent — does NOT double-deduct vial or syringe!
  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'draw_syringe' }, t);
  assert.equal(s.inventory.bags.pax_circulation.compartments.treatment_fictional.items.sim_agent_a_vials, beforeVials - 1);
  assert.equal(s.inventory.bags.pax_circulation.compartments.treatment_fictional.items.syringes_fictional, beforeSyr - 1);

  act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'label_item' }, t);

  // Self-verification rejected!
  assert.throws(() => act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'verify', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t) }, t));
  // Premature administration before partner verification rejected!
  assert.throws(() => act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'liv', procId, t), action: 'administer' }, t));

  // Liv independently verifies, then authorises & administers!
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'verify', instanceId: procId, expectedRev: getRev(s, 'liv', procId, t) }, t);
  // Michael cannot administer (clinical lead only)
  assert.throws(() => act(s, 'michael', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'michael', procId, t), action: 'administer' }, t));
  act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: getRev(s, 'liv', procId, t), action: 'administer' }, t);

  // Double administration rejected!
  assert.throws(() => act(s, 'liv', { type: 'procedure', scene: '08.03', op: 'step', instanceId: procId, expectedRev: 99, action: 'administer' }, t));

  const done = advanceAndView(s, 'liv', t);
  assert.equal(done.patient.interventions.length, 1);
  assert.equal(done.patient.interventions[0].preparedBy, 'Michael');
  assert.equal(done.patient.interventions[0].contraVerifiedBy, 'Liv');
});

test('V0.7a-4. Persistent inventory, PAX bag transfers, device controls (ACCUVAC/MEDUMAT/O2/Stretcher), and MDT hospital_only vs unavailable_before_transport', () => {
  let t = 100000;
  const s = create(7004, t, 'full');
  join(s, s.invite, t);

  // Move PAX circulation bag & Corpuls C3 to patient_side (at station 01.01)
  act(s, 'michael', { type: 'inventory', scene: '01.01', op: 'move_equipment', equipmentId: 'pax_circulation', targetLocation: 'patient_side' }, t);
  assert.equal(advanceAndView(s, 'michael', t).inventory.bags.pax_circulation.location, 'patient_side');

  // Transfer 1 pressure dressing from wall stock locker to PAX circulation
  const beforePax = s.inventory.bags.pax_circulation.compartments.haemorrhage.items.pressure_dressings;
  const beforeLock = s.inventory.bags.vehicle_locker.compartments.consumables.items.pressure_dressings;
  act(s, 'liv', { type: 'inventory', scene: '01.01', op: 'transfer_item', fromBag: 'vehicle_locker', fromComp: 'consumables', toBag: 'pax_circulation', toComp: 'haemorrhage', item: 'pressure_dressings', qty: 1 }, t);
  assert.equal(s.inventory.bags.pax_circulation.compartments.haemorrhage.items.pressure_dressings, beforePax + 1);
  assert.equal(s.inventory.bags.vehicle_locker.compartments.consumables.items.pressure_dressings, beforeLock - 1);

  // Device controls: ACCUVAC, MEDUMAT, Oxygen, Kartsana Stretcher
  assert.throws(() => act(s, 'liv', { type: 'inventory', scene: '01.01', op: 'control_device', deviceId: 'accuvac', control: 'suction_active', value: true }, t));
  act(s, 'liv', { type: 'inventory', scene: '01.01', op: 'control_device', deviceId: 'accuvac', control: 'power', value: true }, t);
  act(s, 'liv', { type: 'inventory', scene: '01.01', op: 'control_device', deviceId: 'accuvac', control: 'attach_catheter', value: true }, t);
  act(s, 'liv', { type: 'inventory', scene: '01.01', op: 'control_device', deviceId: 'accuvac', control: 'suction_active', value: true }, t);
  assert.equal(advanceAndView(s, 'liv', t).inventory.devices.accuvac.active, true);

  act(s, 'michael', { type: 'inventory', scene: '01.01', op: 'control_device', deviceId: 'medumat', control: 'power', value: true }, t);
  act(s, 'michael', { type: 'inventory', scene: '01.01', op: 'control_device', deviceId: 'medumat', control: 'mode', value: 'assisted_sim' }, t);
  assert.equal(advanceAndView(s, 'michael', t).inventory.devices.medumat.mode, 'assisted_sim');

  // Stretcher cooperative movement procedure
  act(s, 'michael', { type: 'procedure', scene: '01.01', op: 'start', procedureType: 'patient_movement' }, t);
  const moveId = advanceAndView(s, 'michael', t).procedures.active[0].instanceId;
  act(s, 'michael', { type: 'procedure', scene: '01.01', op: 'step', instanceId: moveId, expectedRev: getRev(s, 'michael', moveId, t), action: 'deploy' }, t);
  act(s, 'liv', { type: 'procedure', scene: '01.01', op: 'verify', instanceId: moveId, expectedRev: getRev(s, 'liv', moveId, t) }, t);
  act(s, 'michael', { type: 'procedure', scene: '01.01', op: 'step', instanceId: moveId, expectedRev: getRev(s, 'michael', moveId, t), action: 'rails_belts' }, t);
  act(s, 'michael', { type: 'procedure', scene: '01.01', op: 'step', instanceId: moveId, expectedRev: getRev(s, 'michael', moveId, t), action: 'dock' }, t);
  assert.equal(advanceAndView(s, 'michael', t).inventory.devices.kartsana_stretcher.state, 'docked');

  // MDT radio actions work independently even when it is Michael's conversation turn!
  assert.equal(advanceAndView(s, 'liv', t).turn, 'michael');
  // V0.7b: Hospital pre-alert requires an active patient incident (rejected on station standby 01.01)
  assert.throws(() => act(s, 'liv', { type: 'mdt_radio', scene: '01.01', op: 'pre_alert_hospital', detail: 'Uniklinik Schockraum 1' }, t));
  act(s, 'liv', { type: 'mdt_radio', scene: '01.01', op: 'request_nef_eta' }, t);
  assert(advanceAndView(s, 'liv', t).mdt.radioLog.length >= 1);
});
