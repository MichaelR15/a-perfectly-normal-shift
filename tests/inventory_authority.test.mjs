import test from 'node:test';
import assert from 'node:assert/strict';
import { createInventoryState, transferBagItem, consumeSupplyIdempotent, moveEquipmentLocation, controlMedicalDevice, isLocationAccessible, findBagItem, performGranularCleanupStep, inventoryStockGaps } from '../src/inventory.mjs';
import { createMdtState, handleMdtRadioAction } from '../src/mdt.mjs';
import { create, join } from '../src/engine.mjs';
import { performFixtureAction } from './helpers.mjs';

const station = { atStation: true };
test('Inventory helpers reject inherited IDs and malformed quantities without changing stock',()=>{
  const inv=createInventoryState(),before=structuredClone(inv);
  for(const key of ['constructor','__proto__','prototype']) {
    assert.throws(()=>findBagItem(inv,key));
    assert.throws(()=>moveEquipmentLocation(inv,key,'carried','michael',station));
    assert.throws(()=>controlMedicalDevice(inv,{deviceId:key,control:'power',value:true,actor:'michael',envContext:station}));
    assert.throws(()=>transferBagItem(inv,{fromBag:'vehicle_locker',fromComp:'consumables',toBag:'pax_circulation',toComp:'diagnostics',item:key,envContext:station}));
  }
  for(const qty of [0,-1,NaN,Infinity,1.5,'2',1000]) {
    assert.throws(()=>consumeSupplyIdempotent(inv,{item:'ecg_electrodes',qty,envContext:station}));
    assert.throws(()=>transferBagItem(inv,{fromBag:'vehicle_locker',fromComp:'consumables',toBag:'pax_circulation',toComp:'diagnostics',item:'ecg_electrodes',qty,envContext:station}));
  }
  assert.deepEqual(inv,before);assert.equal({}.polluted,undefined);
});

test('Supply receipts cannot be reused for another item, amount or actor',()=>{
  const inv=createInventoryState(),input={item:'ecg_electrodes',qty:1,actor:'michael',refId:'once',envContext:station};
  consumeSupplyIdempotent(inv,input);const count=inv.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes;
  assert.equal(consumeSupplyIdempotent(inv,input).duplicate,true);
  for(const change of [{qty:2},{actor:'liv'},{item:'nitrile_gloves'},{refId:'__proto__'}]) assert.throws(()=>consumeSupplyIdempotent(inv,{...input,...change}));
  assert.equal(inv.bags.pax_circulation.compartments.diagnostics.items.ecg_electrodes,count);
});

test('Device and equipment access follows real context rather than null or truthy flags',()=>{
  const inv=createInventoryState();
  assert.equal(isLocationAccessible('ambulance_rack',null),false);
  assert.equal(isLocationAccessible('ambulance_rack',{atStation:'true'}),false);
  assert.throws(()=>moveEquipmentLocation(inv,'medumat','patient_side','michael'),/retrieve/);
  assert.throws(()=>controlMedicalDevice(inv,{deviceId:'medumat',control:'power',value:true,actor:'michael'}),/retrieve/);
  moveEquipmentLocation(inv,'medumat','carried','michael',station);
  controlMedicalDevice(inv,{deviceId:'medumat',control:'power',value:true,actor:'michael'});
  assert.throws(()=>moveEquipmentLocation(inv,'medumat','ambulance_dock','michael'),/Return/);
  assert.equal(inv.devices.medumat.power,true);
});

test('Device values are typed and bounded, and repeated deployment preserves partner confirmations',()=>{
  const inv=createInventoryState();
  for(const [control,value]of [['power','false'],['rate',NaN],['rate',0],['rate','12'],['volume',701]]) assert.throws(()=>controlMedicalDevice(inv,{deviceId:'medumat',control,value,actor:'michael',envContext:station}));
  const action=(control,actor='michael')=>controlMedicalDevice(inv,{deviceId:'stair_chair',control,value:true,actor});
  action('deploy');action('coordinate');action('deploy');assert.deepEqual(inv.devices.stair_chair.coordinatedBy,['michael']);
  action('coordinate','liv');action('deploy');assert.equal(inv.devices.stair_chair.state,'in_use');assert.deepEqual(inv.devices.stair_chair.coordinatedBy,['michael','liv']);
});

test('Cleaning uses real locker access and repeating a cleared surface consumes no second wipe',()=>{
  const inv=createInventoryState();inv.contamination.corpuls_c3=true;
  const run=envContext=>performGranularCleanupStep(inv,{stepId:'clean_equipment',role:'michael',envContext});
  const before=structuredClone(inv);assert.throws(()=>run({}),/ambulance|unavailable/i);assert.deepEqual(inv,before);
  run(station);const wipes=inv.bags.vehicle_locker.compartments.consumables.items.disinfectant_wipes,logs=inv.cleanupLog.length;
  assert.equal(run(station).duplicate,true);assert.equal(inv.bags.vehicle_locker.compartments.consumables.items.disinfectant_wipes,wipes);assert.equal(inv.cleanupLog.length,logs);
  inv.contamination.corpuls_c3=true;run(station);assert.equal(inv.bags.vehicle_locker.compartments.consumables.items.disinfectant_wipes,wipes-1);
});

test('Missing PPE and partial stock transfers remain incomplete and cannot confirm readiness',()=>{
  const inv=createInventoryState(),locker=inv.bags.vehicle_locker.compartments.consumables.items;
  inv.bags.pax_circulation.compartments.diagnostics.items.nitrile_gloves=10;locker.nitrile_gloves=0;
  const run=stepId=>performGranularCleanupStep(inv,{stepId,role:'michael',sceneId:'07.01',envContext:station});
  const ppe=run('replace_ppe');assert.equal(ppe.complete,false);assert.equal(ppe.shortages[0].missing,2);assert.equal(inv.cleanupLog.at(-1).complete,false);
  inv.bags.pax_circulation.compartments.haemorrhage.items.pressure_dressings=0;locker.pressure_dressings=2;
  const partial=run('restock_supplies');assert.equal(partial.complete,false);assert.equal(inv.bags.pax_circulation.compartments.haemorrhage.items.pressure_dressings,2);
  assert.throws(()=>run('confirm_readiness'),/stock remains incomplete/);assert.equal(inv.vehicleReadinessConfirmed,false);
  locker.pressure_dressings=2;locker.nitrile_gloves=2;
  assert.equal(run('restock_supplies').complete,true);assert.deepEqual(inventoryStockGaps(inv),[]);
  run('confirm_readiness');assert.equal(inv.vehicleReadinessConfirmed,true);
  const count=locker.pressure_dressings;run('restock_supplies');assert.equal(locker.pressure_dressings,count);
  assert.equal(inv.vehicleReadinessConfirmed,true,'An unchanged repeated stock check preserves readiness');
});

test('A genuinely new mask or catheter attachment consumes a new item even at the same canister level',()=>{
  const inv=createInventoryState();
  for(const [deviceId,control,field,item,comp]of [['oxygen_unit','attach_mask','maskAttached','oxygen_masks','oxygen_masks'],['accuvac','attach_catheter','catheterAttached','suction_catheters','suction_airway']]) {
    const call=()=>controlMedicalDevice(inv,{deviceId,control,value:true,actor:'michael',envContext:station});
    const stock=inv.bags.pax_airway.compartments[comp].items;
    call();const after=stock[item];call();assert.equal(stock[item],after);
    inv.devices[deviceId][field]=false;call();assert.equal(stock[item],after-1);assert.equal(inv.devices[deviceId].attachmentSeq,2);
  }
});

test('Driver radio responses reflect the actual supporting-resource state',()=>{
  for(const [status,driving,expected]of [['assigned',false,/en route/],['arrived',false,/with the crew/],['arrived',true,/currently driving/],['unavailable',false,/unavailable/],['hospital_only',false,/receiving hospital/]]) {
    const mdt=createMdtState();Object.assign(mdt.resources.jonas,{status,drivingActive:driving,etaSeconds:90});
    const result=handleMdtRadioAction(mdt,{op:'request_driver_jonas',actor:'Michael'});assert.match(result.text,expected);assert.equal(mdt.resources.jonas.status,status);
    if(status==='arrived'||status==='unavailable')assert.doesNotMatch(result.text,/en route/);
  }
});

test('Inspection reports actual battery, paper, stock and contamination without inventing seal or lead condition',()=>{
  const now=100000,s=create(7308,now,'practice_chapter',{chapter:'02'});join(s,s.invite,now);
  s.inventory.devices.corpuls_c3.batteryPct=17;s.inventory.devices.corpuls_c3.printerPaper=false;
  s.inventory.bags.pax_circulation.compartments.diagnostics.items.nitrile_gloves=7;s.inventory.contamination.liv_ppe=true;
  const input={type:'procedure',scene:'02.01'};
  performFixtureAction(s,'michael',{...input,op:'start',procedureType:'equipment_inspection'},now);
  const inst=Object.values(s.procedures.active)[0];
  for(const item of ['corpuls_battery','pax_seals','oxygen_pressure','ppe_stock']) performFixtureAction(s,'michael',{...input,op:'step',instanceId:inst.instanceId,expectedRev:inst.rev,action:'inspect_item',payload:{item}},now);
  assert.match(inst.steps.findings.corpuls_battery,/17%.*absent.*not recorded/);assert.doesNotMatch(inst.steps.findings.corpuls_battery,/94%|intact/);
  assert.match(inst.steps.findings.pax_seals,/Seal condition is unrecorded/);assert.match(inst.steps.findings.ppe_stock,/7 in circulation.*marked contamination/);
  performFixtureAction(s,'michael',{...input,op:'step',instanceId:inst.instanceId,expectedRev:inst.rev,action:'confirm_inspection'},now);
  assert.equal(s.shiftState.equipment.vehicleReady,false);
});
