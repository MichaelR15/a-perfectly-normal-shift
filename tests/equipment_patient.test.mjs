import test from 'node:test';
import assert from 'node:assert/strict';
import {createInventoryState,controlMedicalDevice,stepDeviceSimulation,trackPatientEquipment,releasePatientEquipment,returnCrewEquipmentToRig} from '../src/inventory.mjs';
import {createPatientState} from '../src/clinical.mjs';
import {setPatientLocation,patientLocation} from '../src/incident_routes.mjs';
import {create,join,migrateSavedSession,scenes} from '../src/engine.mjs';

function fixture(){
  const inv=createInventoryState(),patient=createPatientState(7309,'evening','evening_b');
  inv.devices.oxygen_unit.location='patient_side';inv.bags.pax_airway.location='patient_side';
  const context=()=>({patientInstanceId:patient.patientInstanceId,patientLocation:patientLocation(patient)});
  const control=(deviceId,control,value)=>controlMedicalDevice(inv,{deviceId,control,value,actor:'liv',envContext:context()});
  return {inv,patient,context,control};
}

test('Oxygen and ventilator support require the actual patient, equipment location and recorded connection',()=>{
  const {inv,patient,control}=fixture();
  control('oxygen_unit','attach_mask',true);control('oxygen_unit','flow',6);
  const before=patient.physiology.oxygenation;stepDeviceSimulation(inv,patient,1);assert(patient.physiology.oxygenation>before);
  const next=createPatientState(7309,'evening','evening_b'),nextBefore=next.physiology.oxygenation;
  stepDeviceSimulation(inv,next,1);assert.equal(next.physiology.oxygenation,nextBefore,'An earlier patient’s mask gives this patient no support');
  inv.devices.oxygen_unit.location='ambulance_dock';const leftBehind=patient.physiology.oxygenation;
  stepDeviceSimulation(inv,patient,1);assert.equal(patient.physiology.oxygenation,leftBehind,'A unit left in the rig gives no remote support');
  inv.devices.oxygen_unit.flowLpm=0;inv.devices.medumat.location='patient_side';
  control('medumat','power',true);control('medumat','mode','assisted_sim');control('medumat','connect',true);
  stepDeviceSimulation(inv,next,1);assert.equal(next.physiology.oxygenation,nextBefore);
  const ownBefore=patient.physiology.oxygenation;stepDeviceSimulation(inv,patient,1);assert(patient.physiology.oxygenation>ownBefore);
  inv.devices.oxygen_unit.cylinderPct=0;const emptyBefore=patient.physiology.oxygenation;
  stepDeviceSimulation(inv,patient,1);assert.equal(patient.physiology.oxygenation,emptyBefore,'An empty modeled gas source gives no simulated ventilator support');
});

test('Unattributed saved device flags cannot affect a new patient; explicit reconnection consumes a new mask',()=>{
  const {inv,patient,control,context}=fixture(),old='earlier-case';
  Object.assign(inv.devices.oxygen_unit,{maskAttached:true,flowLpm:6,attachmentPatientId:old,patientLocation:patientLocation(patient)});
  const stock=inv.bags.pax_airway.compartments.oxygen_masks.items,baseline=stock.oxygen_masks,before=patient.physiology.oxygenation;
  stepDeviceSimulation(inv,patient,1);assert.equal(patient.physiology.oxygenation,before);
  assert.throws(()=>control('oxygen_unit','flow',12),/this patient/);
  control('oxygen_unit','attach_mask',true);assert.equal(stock.oxygen_masks,baseline-1);assert.equal(inv.devices.oxygen_unit.attachmentPatientId,context().patientInstanceId);
  stepDeviceSimulation(inv,patient,1);assert(patient.physiology.oxygenation>before);
});

test('Connected equipment follows every reached movement location and releases at staff transfer without erasing records',()=>{
  const {inv,patient,control}=fixture();control('oxygen_unit','attach_mask',true);control('oxygen_unit','flow',6);
  patient.equipment.ecgConnected=true;patient.equipment.spo2Connected=true;patient.equipment.nibpCuffApplied=true;
  patient.observationLog=[{at:15,bp:[108,72],actor:'Liv'}];const records=structuredClone(patient.observationLog);
  inv.devices.corpuls_c3.location='patient_side';inv.devices.corpuls_c3.attachmentPatientId=patient.patientInstanceId;
  for(const location of ['scene_stretcher','landing','stairs','ambulance_rear','in_ambulance','receiving_bay_stretcher','receiving_area']){
    setPatientLocation(patient,location);trackPatientEquipment(inv,patient);
    assert.equal(inv.devices.oxygen_unit.patientLocation,location);assert.equal(inv.devices.corpuls_c3.crewLocation,location);
  }
  setPatientLocation(patient,'receiving_staff');trackPatientEquipment(inv,patient);
  assert.equal(inv.devices.corpuls_c3.crewLocation,'receiving_area');assert.equal(inv.devices.oxygen_unit.flowLpm,0);assert.equal(inv.devices.oxygen_unit.maskAttached,false);
  assert.equal(patient.equipment.ecgConnected,false);assert.equal(patient.equipment.spo2Connected,false);assert.equal(patient.equipment.nibpCuffApplied,false);assert.deepEqual(patient.observationLog,records);
  returnCrewEquipmentToRig(inv);assert.equal(inv.devices.oxygen_unit.location,'ambulance_dock');assert.equal(inv.bags.pax_airway.location,'ambulance_rack');
});

test('Closing a case preserves hardware levels and disposable sequence while stopping old active connections',()=>{
  const {inv,patient,control}=fixture();control('oxygen_unit','attach_mask',true);control('oxygen_unit','flow',6);
  const cylinder=inv.devices.oxygen_unit.cylinderPct,sequence=inv.devices.oxygen_unit.attachmentSeq;
  inv.vehicleReadinessConfirmed=true;
  assert.equal(releasePatientEquipment(inv,patient,true),true);
  assert.equal(inv.devices.oxygen_unit.cylinderPct,cylinder);assert.equal(inv.devices.oxygen_unit.attachmentSeq,sequence);assert.equal(inv.devices.oxygen_unit.attachmentPatientId,null);
  assert.equal(inv.contamination.used_supplies,true);assert.equal(releasePatientEquipment(inv,patient,true),false);
  assert.equal(inv.vehicleReadinessConfirmed,false);
});

test('Legacy migration preserves attributable setup and flags unsupported setup for reconnection without inventing evidence',()=>{
  for(const recorded of [true,false]) {
    const s=create(7309,100000,'pilot');join(s,s.invite,100000);s.index=scenes.findIndex(scene=>scene.id==='08.03');s.conv=null;s.version=5;
    s.patient=createPatientState(7309,'evening','evening_a');
    Object.assign(s.inventory.devices.oxygen_unit,{location:'patient_side',maskAttached:true,flowLpm:6});
    if(recorded)s.patient.findings.push({key:'oxygen_delivery',detail:'Retained fictional oxygen setup',at:20});
    const observations=structuredClone(s.patient.observationLog),findings=structuredClone(s.patient.findings);
    migrateSavedSession(s,100000);
    if(recorded)assert.equal(s.inventory.devices.oxygen_unit.attachmentPatientId,s.patient.patientInstanceId);
    else {assert.equal(s.inventory.devices.oxygen_unit.legacyAttachmentUnattributed,true);assert.equal(s.saveMigration.deviceSetupNeedsReconnect,true);assert.equal(s.inventory.devices.oxygen_unit.attachmentPatientId,undefined);}
    assert.deepEqual(s.patient.observationLog,observations);assert.deepEqual(s.patient.findings,findings);
  }
});
