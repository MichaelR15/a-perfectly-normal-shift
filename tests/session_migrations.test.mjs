import test from 'node:test';
import assert from 'node:assert/strict';
import {create,join,migrateSavedSession,view,scenes} from '../src/engine.mjs';
import {createPatientState} from '../src/clinical.mjs';
import {decodeCheckpoint} from '../src/checkpoint_store.mjs';

function legacy(version) {
  const s=create(7306,100000,'pilot');join(s,s.invite,100000);
  s.index=scenes.findIndex(scene=>scene.id==='08.03');
  s.patient=createPatientState(7306,'evening','evening_b');
  s.patient.stability=51;s.patient.age=42;
  s.patient.measured={hr:88,bp:[108,72],spo2:97,rr:18};
  s.patient.completed=['history'];
  s.version=version;
  for(const key of ['inventory','procedures','mdt','shiftState','findingsLedger','accessibility','configuration'])delete s[key];
  delete s.patient.treatmentWorkflow;delete s.patient.patientInstanceId;delete s.patient.incidentId;
  if(version===3){
    for(const key of ['transcript','historySchema','transcriptSeq','journalSeq','convMemory','phaseDurations','actionRev'])delete s[key];
    s.conv=null;
    for(const key of ['physiology','equipment','activeEffects','adverseEvents','enquiriesAsked','patientDialogueLog','name','patientAge'])delete s.patient[key];
  }
  return s;
}

test('Version 3 checkpoints initialize absent systems without inventing asked history, sensors or completed checks', () => {
  const original=legacy(3),source=JSON.stringify({[original.id]:original});
  const {sessions}=decodeCheckpoint(source),s=sessions[original.id];
  const base=structuredClone(s.patient.base),measured=structuredClone(s.patient.measured);
  migrateSavedSession(s,100000);
  assert.equal(s.saveMigration.sourceVersion,3);
  assert.equal(s.patient.stability,51);assert.equal(s.patient.age,42);
  assert.deepEqual(s.patient.base,base);assert.deepEqual(s.patient.measured,measured);
  assert.deepEqual(s.patient.enquiriesAsked,[]);assert.equal(s.patient.equipment.ecgConnected,false);
  assert.equal(s.patient.equipment.nibpCuffApplied,false);assert.equal(s.patient.treatmentWorkflow.contraVerified,false);
  assert.equal(s.inventory.vehicleReadinessConfirmed,false);
  assert.equal(s.historyLimitations.legacyTranscriptUnavailable,true);
  assert.ok(s.journal.some(entry=>entry.text.includes('no restock or inspection credited')));
  assert.equal(s.saveMigration.conversationRestarted,true);
  assert.equal(view(s,'michael',100000).role,'michael');assert.equal(view(s,'liv',100000).role,'liv');
  assert.equal(JSON.parse(source)[original.id].patient.stability,51);
});

test('Version 4 missing timers migrate idempotently and preserve retained committed lines and manual checkpoints', () => {
  const original=legacy(4);
  original.conv={id:'retired-conversation',nodeId:'retired-node',quiet:false,nodeRev:2,history:[{speaker:'Liv',text:'Retained historical line.',time:12}]};
  const {sessions}=decodeCheckpoint(JSON.stringify({[original.id]:original})),s=sessions[original.id];
  const checkpoint=structuredClone(s.checkpoints);
  migrateSavedSession(s,100000);
  const first=JSON.stringify(s);
  migrateSavedSession(s,100000);
  assert.equal(JSON.stringify(s),first);
  assert.deepEqual(s.checkpoints,checkpoint);
  assert.equal(s.transcript.filter(line=>line.text==='Retained historical line.').length,1);
  assert.equal(s.saveMigration.previousConversation.history[0].text,'Retained historical line.');
});

test('Version 5 retained stock, progress and historical non-motor controls survive migration', () => {
  const original=create(7307,100000,'pilot');
  original.version=5;
  original.inventory.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes=2;
  original.procedures.active.old={instanceId:'old',type:'ecg_placement',owner:'michael',status:'in_progress',rev:2,steps:{placed:{ra:true}},errors:[]};
  const {sessions}=decodeCheckpoint(JSON.stringify({[original.id]:original})),s=sessions[original.id];
  migrateSavedSession(s,100000);
  assert.equal(s.inventory.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes,2);
  assert.equal(s.procedures.active.old.steps.placed.ra,true);
  assert.equal(s.procedures.active.old.legacyControls,true);assert.equal(s.procedures.active.old.inputSchema,1);
});

test('A completed legacy shift one past the last anchor remains readable; unknown active indices fail closed', () => {
  const s=create(7308,100000);s.finished=true;s.index=scenes.length;
  migrateSavedSession(s,100000);
  assert.equal(view(s,'michael',100000).finished,true);
  s.finished=false;
  assert.throws(()=>migrateSavedSession(s,100000),/checkpoint left untouched/);
});

test('Legacy scripted transport preserves its reached anchor but grants no receiving transfer or cooperative confirmation',()=>{
  const original=legacy(4);original.index=scenes.findIndex(scene=>scene.id==='08.10');
  delete original.patient.patientLocation;delete original.patient.physiology.patientLocation;
  const {sessions}=decodeCheckpoint(JSON.stringify({[original.id]:original})),s=sessions[original.id];
  migrateSavedSession(s,100000);
  const result=view(s,'michael',100000);
  assert.equal(result.scene.id,'08.10');assert.equal(result.scene.phase,'receiving_bay');
  assert.equal(result.patient.location,'in_ambulance');assert.equal(result.physicalGate.direction,'unload');
  assert.equal(s.saveMigration.legacyScriptedTransport,true);
  assert.equal(Object.keys(s.procedures.active).length,0);
  assert.equal(s.inventory.devices.kartsana_stretcher.railsUp,false);
  assert.equal(s.inventory.devices.kartsana_stretcher.beltsLatched,false);
});
