import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { validateRequest, validateAction } from '../src/request_validation.mjs';
import { parseRequestIdentity, applyOnce } from '../src/request_receipts.mjs';

test('Request validation rejects malformed bodies, physiological input, coercion and inherited keys', () => {
  for (const input of [null, [], 'action', 1]) assert.throws(()=>validateRequest('action', input), /object/);
  for (const input of [
    {type:'pause',value:'false'}, {type:'pause',value:0}, {type:'pause'},
    {type:'procedure',op:'start',interactive:'false'},
    {type:'inventory',op:'transfer_item',qty:0}, {type:'inventory',op:'transfer_item',qty:-1},
    {type:'inventory',op:'transfer_item',qty:1.5}, {type:'inventory',op:'transfer_item',qty:NaN},
    {type:'procedure',instanceId:'constructor'}, {type:'procedure',payload:{region:'__proto__'}},
    {type:'task',task:'history',stability:100}, {type:'procedure',expectedRev:'2'},
    {type:'monitor_control',intervalSeconds:'60'}, {type:'inventory',control:'power',value:'true'},
    {type:'accessibility',prefs:{uiScale:1}}, {type:'accessibility',prefs:{readingSpeed:'instant'}},
    {type:'procedure',payload:[]}, {type:'procedure',payload:{proof:{token:'t',values:['1']}}},
    {type:'procedure',payload:{proof:{token:'t',values:[NaN]}}},
    JSON.parse('{"type":"pause","value":false,"__proto__":{"polluted":true}}'),
    Object.assign(Object.create({inherited:true}),{type:'pause',value:false})
  ]) assert.throws(()=>validateAction(input));
  assert.equal({}.polluted, undefined);
});

test('Supported game controls, motor proof and six launch configurations pass strict validation', () => {
  for (const input of [ {mode:'full'}, {mode:'full',caseVariants:{fall:'fall_b',trauma:'trauma_d',evening:'evening_a',traumaBackupMode:'hospital_only'}},
    {mode:'opening'}, {mode:'pilot'}, {mode:'practice_chapter',chapter:'05'}, {mode:'practice_incident',incident:'trauma'} ]) {
    assert.equal(validateRequest('create',input),input);
  }
  for (const input of [{type:'pause',value:false},{type:'inventory',op:'control_device',deviceId:'oxygen_unit',control:'set_flow',value:6},
    {type:'procedure',op:'verify',instanceId:'proc_med_preparation_1',expectedRev:4,payload:{proof:{token:randomUUID(),layoutVersion:2,values:[.8],labelChecks:{agent:'support_a',amount:'A2',route:'Route X'}}}}]) {
    assert.equal(validateAction(input),input);
  }
  for (const input of [{mode:'sandbox'},{chapter:8},{caseVariants:{evening:'trauma_a'}},{caseVariants:[]},{caseVariants:{constructor:'evening_a'}}]) assert.throws(()=>validateRequest('create',input));
  assert.throws(()=>validateRequest('replay',{chapter:'08',newSeed:'false'}));
  assert.throws(()=>validateRequest('join',{invite:[]}));
});

test('A retried consequential action applies once, survives restart and detects changed input', () => {
  const client=randomUUID(), identity=parseRequestIdentity(`${client}:1`);
  let session={clockSeconds:10}, count=0;
  const input={type:'procedure',payload:{region:'ra'},op:'step'};
  const apply=()=>({recorded:++count});
  assert.equal(applyOnce(session,'michael','action',input,identity,apply).value.recorded,1);
  session=JSON.parse(JSON.stringify(session));
  const retry=applyOnce(session,'michael','action',{op:'step',payload:{region:'ra'},type:'procedure'},identity,apply);
  assert.equal(retry.replayed,true); assert.equal(retry.value.recorded,1); assert.equal(count,1);
  assert.throws(()=>applyOnce(session,'michael','action',{...input,payload:{region:'la'}},identity,apply),error=>error.status===409);
  assert.equal(count,1);
  assert.equal(applyOnce(session,'liv','action',input,identity,apply).value.recorded,2,'Independent authenticated actors retain independent requests');
});

test('Expired and rejected requests cannot later execute as new actions', () => {
  const client=randomUUID(), session={}, first=parseRequestIdentity(`${client}:1`);
  let count=0;
  assert.throws(()=>applyOnce(session,'michael','action',{type:'task',task:'measure'},first,()=>{count++;throw Error('Cuff not connected');}),/Cuff/);
  assert.throws(()=>applyOnce(session,'michael','action',{type:'task',task:'measure'},first,()=>{count++;}),/Cuff/);
  assert.equal(count,1);
  for(let seq=2;seq<=300;seq++) applyOnce(session,'michael','action',{type:'pause',value:true},parseRequestIdentity(`${client}:${seq}`),()=>{count++;});
  assert.equal(session.requestReceipts.length,256);
  assert.throws(()=>applyOnce(session,'michael','action',{type:'task',task:'measure'},first,()=>{count++;}),error=>error.status===409);
  assert.equal(count,300);
  for(const value of ['',[],`${client}:0`,`${client}:1.1`,'constructor:1',`${client}:9007199254740992`]) assert.throws(()=>parseRequestIdentity(value));
  assert.equal(parseRequestIdentity(undefined),null);
});
