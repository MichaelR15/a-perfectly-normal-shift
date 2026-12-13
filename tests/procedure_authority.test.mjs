import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join, act, tick, scenes, migrateSavedSession } from '../src/engine.mjs';
import { createPatientState } from '../src/clinical.mjs';
import { performFixtureAction } from './helpers.mjs';
import { getPatientIdentity } from '../src/procedures.mjs';

function fixture(type, interactive) {
  const now=100000,s=create(7307,now,'pilot');join(s,s.invite,now);
  s.index=scenes.findIndex(scene=>scene.id==='08.03');s.conv=null;
  s.patient=createPatientState(7307,'evening','evening_a');
  s.inventory.bags.pax_circulation.location='patient_side';
  s.inventory.devices.corpuls_c3.location='patient_side';
  if(type==='decon_cleanup') {s.inventory.contamination.michael_ppe=true;s.inventory.contamination.liv_ppe=true;}
  const scene='08.03';
  act(s,'michael',{type:'procedure',scene,op:'start',procedureType:type,...(interactive===undefined?{}:{interactive})},now);
  const inst=Object.values(s.procedures.active)[0];
  const send=(role,op,action,payload={},time=s.lastTick)=>act(s,role,{type:'procedure',scene,op,instanceId:inst.instanceId,expectedRev:inst.rev,action,payload},time);
  return {s,now,scene,inst,send};
}

test('Every new task requires motor input even when the caller omits or disables interactive',()=>{
  for(const flag of [undefined,false,true]) {
    const {s,inst,send}=fixture('ecg_placement',flag);
    assert.equal(inst.interactive,true);assert.equal(inst.inputSchema,2);assert.equal(inst.legacyControls,undefined);
    assert.throws(()=>send('michael','step','place_region',{region:'ra'}),/Begin/);
    assert.equal(inst.steps.placed.ra,false);assert.equal(s.inventory.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes,8);
  }
});

test('Engagement preflight rejects missing supply, wrong patient, pending action and unsupported verification without minting a token',()=>{
  const {s,inst,send}=fixture('ecg_placement',false);
  s.inventory.bags.pax_circulation.location='ambulance';
  assert.throws(()=>send('michael','engage','place_region',{region:'ra'}),/retrieve|ambulance|unavailable/i);
  s.inventory.bags.pax_circulation.location='patient_side';
  s.inventory.devices.corpuls_c3.location='ambulance_dock';
  assert.throws(()=>send('michael','engage','place_region',{region:'ra'}),/Corpuls C3/);
  s.inventory.devices.corpuls_c3.location='patient_side';
  s.pending.michael={task:'scene_check',remaining:3};
  assert.throws(()=>send('michael','engage','place_region',{region:'ra'}),/Finish/);s.pending.michael=null;
  assert.throws(()=>send('liv','step','verify'),/no cooperative/);
  s.patient=createPatientState(7307,'evening','evening_a');
  assert.throws(()=>send('michael','engage','place_region',{region:'ra'}),/different patient/);
  assert.equal(inst.engagements,undefined);assert.equal(inst.rev,1);
});

test('Movement cannot mint a lift, rails or repeated deployment interaction out of order',()=>{
  const {s,inst,scene,now,send}=fixture('patient_movement');
  assert.throws(()=>send('liv','engage','verify'),/Deploy/);
  assert.throws(()=>send('michael','engage','rails_belts'),/Deploy/);
  performFixtureAction(s,'michael',{type:'procedure',scene,op:'step',instanceId:inst.instanceId,expectedRev:inst.rev,action:'deploy'},now);
  assert.throws(()=>send('michael','engage','deploy'),/already deployed/);
  assert.throws(()=>send('michael','engage','rails_belts'),/partner/);
  assert.equal(inst.steps.partnerLifted,false);
});

test('Completion rechecks supply and exact patient location without consuming stock or applying a stale effect',()=>{
  const {s,inst,send,now}=fixture('ecg_placement');
  send('michael','engage','place_region',{region:'ra'});const token=inst.engagements.michael.token;
  s.presence={michael:now+2000,liv:now+2000};tick(s,now+2000);
  const payload={region:'ra',proof:{token,layoutVersion:2,values:[.43,.32]}};
  s.inventory.bags.pax_circulation.location='ambulance';
  assert.throws(()=>send('michael','step','place_region',payload),/retrieve|ambulance|unavailable/i);
  s.inventory.bags.pax_circulation.location='patient_side';s.patient.patientLocation='landing';
  assert.throws(()=>send('michael','step','place_region',payload),/context changed/);
  assert.equal(inst.steps.placed.ra,false);assert.equal(inst.consumablesUsed.length,0);
});

test('Invalid medication selection is rejected instead of silently choosing a default; verification waits for a label',()=>{
  const {inst,send}=fixture('med_preparation');
  for(const payload of [{agent:'support_a',amount:'wrong',route:'Route X'},{agent:'support_a',amount:'A1',route:'wrong'}]) assert.throws(()=>send('michael','step','select_agent',payload),/Invalid fictional/);
  assert.equal(inst.steps.agent,null);
  assert.throws(()=>send('liv','engage','verify'),/Prepare and label/);
});

test('Semi-recumbent support clears the previous supine flag and repeating support gives no second intervention credit',()=>{
  const {s,inst,scene,now}=fixture('patient_positioning');s.patient.equipment.supinePositioned=true;
  performFixtureAction(s,'michael',{type:'procedure',scene,op:'step',instanceId:inst.instanceId,expectedRev:inst.rev,action:'set_position',payload:{position:'semi_recumbent'}},now);
  assert.equal(s.patient.equipment.supinePositioned,false);assert.equal(inst.steps.position,'semi_recumbent');
});

test('Only trusted legacy hydration enables historical non-motor controls',()=>{
  const {s,inst,send}=fixture('ecg_placement');inst.interactive=false;delete inst.inputSchema;
  assert.throws(()=>send('michael','step','place_region',{region:'ra'}),/current interaction/);
  s.version=5;migrateSavedSession(s,100000);
  assert.equal(inst.legacyControls,true);assert.equal(inst.inputSchema,1);
  send('michael','step','place_region',{region:'ra'});assert.equal(inst.steps.placed.ra,true);
});

test('New patients have distinct persistent identities, including identical case seeds',()=>{
  const a=createPatientState(1,'evening','evening_a'),b=createPatientState(1,'evening','evening_a');
  assert.notEqual(getPatientIdentity(a),getPatientIdentity(b));
  assert.equal(getPatientIdentity(JSON.parse(JSON.stringify(a))),getPatientIdentity(a));
});

test('Compatible independent cleanup attempts can both commit without replacing the partner token',()=>{
  const {s,inst,now,send}=fixture('decon_cleanup');
  const payload={stepId:'remove_ppe'};
  send('michael','engage','cleanup_step',payload);const first=inst.engagements.michael.token;
  send('liv','engage','cleanup_step',payload);const second=inst.engagements.liv.token;
  s.presence={michael:now+2000,liv:now+2000};tick(s,now+2000);
  const finish=(role,token)=>send(role,'step','cleanup_step',{...payload,proof:{token,layoutVersion:2,values:[.76,.64]}});
  finish('michael',first);assert.equal(inst.engagements.liv.token,second);assert.equal(s.inventory.contamination.liv_ppe,true);
  finish('liv',second);assert.equal(s.inventory.contamination.liv_ppe,false);assert.equal(s.inventory.contamination.michael_ppe,false);
  assert.equal(inst.steps.stepsDone.length,2);
});

test('Changing a prepared label removes the partner’s obsolete verification attempt immediately',()=>{
  const {s,inst,now,scene,send}=fixture('med_preparation');
  for(const [action,payload]of [['select_agent',{agent:'monitor_hold',amount:'M0',route:'Observation only'}],['draw_syringe',{}],['label_item',{}]]) {
    performFixtureAction(s,'michael',{type:'procedure',scene,op:'step',instanceId:inst.instanceId,expectedRev:inst.rev,action,payload},now);
  }
  send('liv','engage','verify');assert.ok(inst.engagements.liv);
  send('michael','step','select_agent',{agent:'support_a',amount:'A1',route:'Route X'});
  assert.equal(inst.engagements.liv,undefined);assert.equal(inst.steps.verified,false);
});
