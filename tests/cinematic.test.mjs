import { advanceAndView, performFixtureAction } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join, act, tick, scenes, conversationRegistry } from '../src/engine.mjs';
import { startSceneConversation, enterConversationNode } from '../src/conversation.mjs';
import { createPatientState } from '../src/clinical.mjs';
import { controlMedicalDevice, createInventoryState } from '../src/inventory.mjs';
import { captionDurationMs } from '../public/dialogue_timing.mjs';
import { procedureInteraction, validateInteraction } from '../public/interaction_rules.mjs';
import { usesSceneStaging } from '../public/scene_media.mjs';

function atPatient() {
  const now = 100000;
  const s = create(1225, now, 'practice_incident', { incident: 'evening', caseVariants: { evening: 'evening_a' } });
  join(s, s.invite, now);
  // Isolate the rule under test using the same checkpoint state as normal patient contact.
  s.index = scenes.findIndex(scene => scene.id === '08.03');
  s.patient = createPatientState(1225, 'evening', 'evening_a');
  s.conv = null;
  s.incidentStage = null;
  s.pending = {};
  s.inventory.devices.corpuls_c3.location = 'patient_side';
  return { s, now, scene: '08.03' };
}

test('Cinematic care shares the protocol ceiling across treatment entry points', () => {
  const { s, now, scene } = atPatient();
  s.patient.treatmentLog = Array.from({ length: 3 }, () => ({ agent: 'monitor_hold' }));
  performFixtureAction(s, 'michael', { type: 'procedure', scene, op: 'start', procedureType: 'med_preparation' }, now);
  const instance = () => advanceAndView(s, 'michael', now).procedures.active.find(p => p.type === 'med_preparation');
  const step = (action, payload = {}, role = 'michael') => performFixtureAction(s, role, {
    type: 'procedure', scene, op: 'step', instanceId: instance().instanceId, expectedRev: instance().rev, action, payload
  }, now);
  step('select_agent', { agent: 'monitor_hold', amount: 'M0', route: 'Observation only' });
  step('draw_syringe');
  step('label_item');
  performFixtureAction(s, 'liv', { type: 'procedure', scene, op: 'verify', instanceId: instance().instanceId, expectedRev: instance().rev }, now);
  assert.throws(() => step('administer', {}, 'liv'), /ceiling/);
  assert.equal(s.patient.treatmentLog.length, 3);
  assert.equal(instance().steps.administered, false);
});

test('The stair chair waits for two distinct crew confirmations', () => {
  const inv = createInventoryState();
  const control = (control, actor) => controlMedicalDevice(inv, { deviceId: 'stair_chair', control, actor, value: true });
  control('deploy', 'michael');
  control('coordinate', 'michael');
  control('coordinate', 'michael');
  assert.equal(inv.devices.stair_chair.state, 'deployed');
  control('coordinate', 'liv');
  assert.equal(inv.devices.stair_chair.state, 'in_use');
});

test('Reading preferences can change while paused without changing patient state', () => {
  const { s, now, scene } = atPatient();
  performFixtureAction(s, 'michael', { type: 'pause', value: true }, now);
  const before = structuredClone(s.patient);
  assert.throws(() => performFixtureAction(s, 'michael', { type: 'accessibility', scene, prefs: { readingSpeed: 'manual', reducedMotion: true, stability: 999 } }, now), /Unsupported request field/);
  assert.deepEqual(s.patient, before);
  performFixtureAction(s, 'michael', { type: 'accessibility', scene, prefs: { readingSpeed: 'manual', reducedMotion: true } }, now);
  assert.equal(s.accessibility.michael.readingSpeed, 'manual');
  assert.equal(s.accessibility.michael.reducedMotion, true);
  assert.equal(s.accessibility.michael.stability, undefined);
  assert.deepEqual(s.patient, before);
});

test('All automatic reading speeds retain a minimum dwell and slow mode lasts longer', () => {
  const line = { text: 'A long translated radio transmission needs time for the player to read and understand it.', translation: 'The English caption contains the same operational information.' };
  assert(captionDurationMs(line, true, 'relaxed') > captionDurationMs(line, true, 'normal'));
  assert(captionDurationMs(line, true, 'normal') > captionDurationMs(line, true, 'fast'));
  assert.equal(captionDurationMs({ text: 'Yes.' }, false, 'fast'), 1400);
});

test('Caption acknowledgement rejects a future position or a different conversation', () => {
  const now = 100000;
  const s = create(1226, now, 'pilot');
  join(s, s.invite, now);
  assert.throws(() => performFixtureAction(s, 'liv', { type: 'caption_ack', conversation: 'wrong', seq: 1 }, now), /changed/);
  assert.throws(() => performFixtureAction(s, 'liv', { type: 'caption_ack', conversation: s.conv.id, seq: 900 }, now), /position/);
  performFixtureAction(s, 'liv', { type: 'caption_ack', conversation: s.conv.id, seq: s.conv.history.length }, now);
  assert.equal(s.captionAcks.liv.seq, s.conv.history.length);
});

test('Manual reading holds an ordinary scene cut until the reader acknowledges the final beat', () => {
  let now = 100000;
  const s = create(1227, now, 'full');
  join(s, s.invite, now);
  performFixtureAction(s, 'liv', { type: 'accessibility', prefs: { readingSpeed: 'manual' } }, now);
  const initialScene = advanceAndView(s, 'michael', now).scene.id;
  for (let guard = 0; guard < 40 && s.conv.advanceHoldSeconds === null; guard++) {
    const current = advanceAndView(s, 'michael', now);
    const active = advanceAndView(s, current.turn, now);
    performFixtureAction(s, current.turn, { type: 'reply', scene: initialScene, nodeId: active.conv.nodeId,
      nodeRev: active.conv.nodeRev, choice: active.scene.choices[0].id }, now);
  }
  assert(s.conv.advanceHoldSeconds > 0);
  const wait = seconds => {
    for (let step = 0; step < seconds * 2; step++) {
      now += 500;
      advanceAndView(s, 'michael', now);
      advanceAndView(s, 'liv', now);
    }
  };
  wait(60);
  assert.equal(advanceAndView(s, 'michael', now).scene.id, initialScene);
  performFixtureAction(s, 'liv', { type: 'caption_ack', conversation: s.conv.id, seq: s.conv.history.length }, now);
  wait(1);
  assert.notEqual(advanceAndView(s, 'michael', now).scene.id, initialScene);
});

test('Loading records intermediate locations and rejects premature docking', () => {
  const { s, now, scene } = atPatient();
  performFixtureAction(s, 'michael', { type: 'procedure', scene, op: 'start', procedureType: 'patient_movement' }, now);
  const instance = () => advanceAndView(s, 'michael', now).procedures.active.find(p => p.type === 'patient_movement');
  const step = (action, payload = {}) => performFixtureAction(s, 'michael', {
    type: 'procedure', scene, op: 'step', instanceId: instance().instanceId, expectedRev: instance().rev, action, payload
  }, now);
  step('deploy');
  performFixtureAction(s, 'liv', { type: 'procedure', scene, op: 'verify', instanceId: instance().instanceId, expectedRev: instance().rev }, now);
  step('rails_belts');
  assert.throws(() => step('dock'), /route/);
  for (const stage of ['landing', 'stairs', 'ambulance_rear']) {
    step('move_route', { stage });
    assert.equal(s.patient.patientLocation, stage);
  }
  step('dock');
  assert.equal(s.patient.patientLocation, 'in_ambulance');
});

test('Physical task proofs reject missing, rushed, wrong-target and wrong-order attempts', () => {
  const samples = [
    ['ecg_placement', 'place_region', { region: 'ra' }, [0.43, 0.32], [0, 0]],
    ['spo2_nibp_setup', 'place_region', { region: 'finger_sensor' }, [1], [0.2]],
    ['spo2_nibp_setup', 'place_region', { region: 'upper_arm_cuff' }, [1, 2, 3, 4], [4, 3, 2, 1]],
    ['med_preparation', 'draw_syringe', {}, [0.8], [0.1]],
    ['equipment_inspection', 'inspect_item', { item: 'corpuls_power' }, [1, 2, 3, 4], [1, 3]],
    ['equipment_inspection', 'inspect_item', { item: 'pax_seals' }, [1,2,3,4,5,6,7,8], [1,1,1,1,1,1,1,1]]
  ];
  const modes = new Set();
  for (const [type, action, payload, good, bad] of samples) {
    const challenge = { ...procedureInteraction(type, action, payload), token: 'attempt' };
    modes.add(challenge.mode);
    assert.throws(() => validateInteraction(challenge, null, 10));
    assert.throws(() => validateInteraction(challenge, { token: 'old', values: good }, 10));
    assert.throws(() => validateInteraction(challenge, { token: 'attempt', values: good }, 0));
    assert.throws(() => validateInteraction(challenge, { token: 'attempt', values: bad }, 10));
    validateInteraction(challenge, { token: 'attempt', values: good }, 10);
  }
  assert.equal(modes.size, 6);
});

test('Interactive sensor setup commits only after the matching timed interaction', () => {
  const { s, now, scene } = atPatient();
  act(s, 'michael', { type: 'procedure', scene, op: 'start', procedureType: 'spo2_nibp_setup', interactive: true }, now);
  const instance = () => Object.values(s.procedures.active)[0];
  const send = (op, payload = {}, time = now) => act(s, 'michael', {
    type: 'procedure', scene, op, action: 'place_region', instanceId: instance().instanceId,
    expectedRev: instance().rev, payload
  }, time);
  assert.throws(() => send('step', { region: 'finger_sensor' }), /Begin/);
  send('engage', { region: 'finger_sensor' });
  const token = instance().engagements.michael.token;
  assert.throws(() => send('step', { region: 'finger_sensor', proof: { token, values: [1] } }), /Finish/);
  const time = now + 2500;
  advanceAndView(s, 'liv', time);
  send('step', { region: 'finger_sensor', proof: { token, values: [1] } }, time);
  assert.equal(instance().steps.placed.finger_sensor, true);
  assert.equal(instance().engagements.michael, undefined);
  assert.throws(() => send('step', { region: 'finger_sensor', proof: { token, values: [1] } }, time), /Begin/);
});

test('Independent cleanup interaction attempts do not overwrite each other', () => {
  const { s, now, scene } = atPatient();
  s.inventory.contamination.michael_ppe = true;
  s.inventory.contamination.liv_ppe = true;
  act(s, 'michael', { type: 'procedure', scene, op: 'start', procedureType: 'decon_cleanup' }, now);
  const inst = Object.values(s.procedures.active)[0];
  const engage = role => act(s, role, { type: 'procedure', scene, op: 'engage', instanceId: inst.instanceId, expectedRev: inst.rev, action: 'cleanup_step', payload: { stepId: 'remove_ppe' } }, now);
  engage('michael');
  const first = inst.engagements.michael.token, rev = inst.rev;
  engage('liv');
  assert.equal(inst.engagements.michael.token, first);
  assert.notEqual(inst.engagements.liv.token, first);
  assert.equal(inst.rev, rev, 'An independent attempt does not change the shared step revision');
});

test('Object-based partner verification checks the actual prepared label before recording it',()=>{
  const {s,now,scene}=atPatient();
  act(s,'michael',{type:'procedure',scene,op:'start',procedureType:'med_preparation'},now);
  const inst=Object.values(s.procedures.active)[0];
  const step=(action,payload)=>performFixtureAction(s,'michael',{type:'procedure',scene,op:'step',instanceId:inst.instanceId,expectedRev:inst.rev,action,payload},now);
  step('select_agent',{agent:'monitor_hold',amount:'M0',route:'Observation only'});step('draw_syringe',{});step('label_item',{});inst.interactive=true;
  act(s,'liv',{type:'procedure',scene,op:'engage',instanceId:inst.instanceId,expectedRev:inst.rev,action:'verify'},s.lastTick);
  const token=inst.engagements.liv.token,time=s.lastTick+2500;s.presence.michael=time;s.presence.liv=time;tick(s,time);
  const verify=labelChecks=>act(s,'liv',{type:'procedure',scene,op:'verify',instanceId:inst.instanceId,expectedRev:inst.rev,payload:{proof:{token,layoutVersion:2,values:[.8],labelChecks}}},time);
  assert.throws(()=>verify({agent:'support_a',amount:'M0',route:'Observation only'}),/three fields/);
  assert.equal(inst.steps.verified,false);
  verify({agent:'monitor_hold',amount:'M0',route:'Observation only'});
  assert.equal(inst.verifiedSnapshot.agent,'monitor_hold');assert.equal(inst.verifiedBy,'liv');
});

test('The patient chart retains earlier measurements after more than ten readings', () => {
  const { s, now } = atPatient();
  s.patient.observationLog = Array.from({ length: 12 }, (_, index) => ({ at: index * 60, actor: 'Michael', hr: 70 + index, bp: [120, 80], map: 93 }));
  const chart = advanceAndView(s, 'liv', now).patient.observations;
  assert.equal(chart.length, 12);
  assert.equal(chart[0].at, 0);
  assert.equal(chart.at(-1).at, 660);
});

test('Severe outcomes select quiet reflection staging before the end-of-shift review', () => {
  const base = { scene: { id: '09.02', asset: 'E01' }, shiftState: { patientOutcomes: { trauma: 'loss', evening: 'stabilised' } } };
  assert.equal(usesSceneStaging(base), true);
  base.shiftState.patientOutcomes.trauma = 'stabilised';
  assert.equal(usesSceneStaging(base), false);
});

test('Private reply options retain the delivery direction needed to choose the intended action', () => {
  const { s, now } = atPatient();
  const spec = conversationRegistry['08.03'];
  const nodeId = Object.entries(spec.nodes).find(([, node]) => node.choices?.some(choice => choice.id === 'm_notice_stairs_aside'))[0];
  startSceneConversation(s, spec, now);
  enterConversationNode(s, spec, nodeId, now);
  const own = advanceAndView(s, 'michael', now).scene.choices.find(choice => choice.id === 'm_notice_stairs_aside');
  assert.equal(own.direction, 'Quietly to Liv');
  assert.equal(advanceAndView(s, 'liv', now).scene.choices.length, 0);
});
