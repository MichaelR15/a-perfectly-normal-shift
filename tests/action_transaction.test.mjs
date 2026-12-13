import test from 'node:test';
import assert from 'node:assert/strict';
import { create,join,act,scenes } from '../src/engine.mjs';
import { createPatientState } from '../src/clinical.mjs';
import { runAtomicAction } from '../src/action_transaction.mjs';

function patientFixture() {
  const now=100000, s=create(7305,now,'pilot');join(s,s.invite,now);
  s.index=scenes.findIndex(scene=>scene.id==='08.03');s.conv=null;
  s.patient=createPatientState(7305,'evening','evening_a');
  s.inventory.bags.pax_circulation.location='patient_side';
  return {s,now};
}

test('Rejected preparation rolls back partial configuration and supplies while retaining elapsed time and diagnostics', () => {
  const {s,now}=patientFixture(),patient=s.patient;
  act(s,'michael',{type:'procedure',scene:'08.03',op:'start',procedureType:'med_preparation'},now);
  const inst=Object.values(s.procedures.active)[0],steps=inst.steps;
  const step=(action,payload,time=now)=>act(s,'michael',{type:'procedure',scene:'08.03',op:'step',instanceId:inst.instanceId,expectedRev:inst.rev,action,payload},time);
  step('select_agent',{agent:'support_a',amount:'A2',route:'Route X'});
  const before=structuredClone(inst.steps),inventory=structuredClone(s.inventory),rev=inst.rev,clock=s.clockSeconds;
  assert.throws(()=>step('draw_syringe',{amount:'A1',route:'unsupported'},now+1000),/route/);
  assert.equal(s.patient,patient,'Existing patient references remain valid');
  assert.equal(inst.steps,steps,'Existing procedure step references remain valid');
  assert.deepEqual(inst.steps,before);assert.deepEqual(s.inventory,inventory);assert.equal(inst.rev,rev);
  assert.equal(s.clockSeconds,clock+1);assert.equal(patient.age,1);
  assert.match(inst.errors.at(-1).detail,/route/);
  assert.match(s.rejectedActions.at(-1).detail,/route/);
});

test('Rollback preserves existing history and checkpoints without copying or retaining failed appended events', () => {
  const {s}=patientFixture(),line={seq:999,text:'retained'},journal={seq:999,text:'retained event'};
  s.transcript.push(line);s.journal.push(journal);
  const checkpoints=s.checkpoints,prior=checkpoints['08'],memory=s.convMemory,oldMemory=structuredClone(memory);
  assert.throws(()=>runAtomicAction(s,'michael',{type:'reply',scene:'08.03'},()=>{
    s.transcript.push({text:'must vanish'});s.journal.push({text:'must vanish'});
    s.checkpoints['09']={unexpected:true};s.convMemory.promises.push('must vanish');
    s.patient.stability=0;throw Error('injected late rejection');
  }),/late rejection/);
  assert.equal(s.transcript.at(-1),line);assert.equal(s.journal.at(-1),journal);
  assert.equal(s.checkpoints,checkpoints);assert.equal(s.checkpoints['08'],prior);assert.equal(s.checkpoints['09'],undefined);
  assert.equal(s.convMemory,memory);assert.deepEqual(memory,oldMemory);assert.equal(s.patient.stability,s.patient.initial);
});

test('Direct engine callers receive the same strict input-shape and quantity checks as HTTP callers', () => {
  const {s,now}=patientFixture();
  for(const input of [null,[],{type:'pause',value:'false'},{type:'inventory',op:'transfer_item',qty:-1},
    {type:'task',task:'history',stability:100},{type:'procedure',payload:{region:'constructor'}}]) assert.throws(()=>act(s,'michael',input,now));
  assert.equal(s.paused.michael,undefined);assert.equal({}.polluted,undefined);
});
