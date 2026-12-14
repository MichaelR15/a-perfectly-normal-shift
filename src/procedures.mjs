// V0.7 Reusable Server-Authoritative Interactive Medical Procedure Engine
// Enforces immutable med verification snapshots, equipment accessibility, revision/patient isolation,
// multi-site trauma wounds, schematic physical assessment, and authoritative findingsLedger provenance.
// All clinical rules, regions, and agents remain FICTIONAL PROTOTYPE DATA pending qualified review.

import {
  findBagItem,
  consumeSupplyIdempotent,
  controlMedicalDevice,
  performGranularCleanupStep,
  inventoryStockGaps,
  isLocationAccessible,
  trackPatientEquipment
} from './inventory.mjs';
import { formulary, recordFinding, evaluateAndApplyTreatment, canAdministerMoreTreatments } from './clinical.mjs';
import { patientLocation, setPatientLocation } from './incident_routes.mjs';
import { randomUUID } from 'node:crypto';
import { procedureInteraction, validateInteraction } from '../public/interaction_rules.mjs';

export const PROCEDURE_CATALOG = {
  ecg_placement: {
    id: 'ecg_placement',
    label: '4-Lead ECG Placement (Schematic)',
    category: 'monitoring',
    exclusive: true,
    requiresPatient: true,
    requiredRegions: ['ra', 'la', 'rl', 'll'],
    regionLabels: {
      ra: 'Right Upper Chest (RA · Red)',
      la: 'Left Upper Chest (LA · Yellow)',
      rl: 'Right Lower Rib (RL · Black)',
      ll: 'Left Lower Rib (LL · Green)'
    },
    description: 'Select each schematic ECG electrode and place it on its game-defined torso region, then confirm connection.'
  },
  spo2_nibp_setup: {
    id: 'spo2_nibp_setup',
    label: 'SpO₂ Sensor & NIBP Cuff Setup (Schematic)',
    category: 'monitoring',
    exclusive: true,
    requiresPatient: true,
    requiredRegions: ['finger_sensor', 'upper_arm_cuff', 'hose_lock'],
    regionLabels: {
      finger_sensor: 'SpO₂ Finger Sensor Clip',
      upper_arm_cuff: 'Upper Arm NIBP Cuff',
      hose_lock: 'Corpuls C3 Hose Click-Lock'
    },
    description: 'Attach the SpO₂ clip, wrap the NIBP cuff, and lock the pressure hose into the Corpuls C3.'
  },
  physical_assessment: {
    id: 'physical_assessment',
    label: 'Focused Physical Assessment (Schematic)',
    category: 'assessment',
    exclusive: true,
    requiresPatient: true,
    requiredRegions: ['head_neuro', 'chest_resp', 'abdomen_pelvis', 'extremities_perfusion'],
    regionLabels: {
      head_neuro: 'Head & Responsiveness',
      chest_resp: 'Chest & Breathing Effort',
      abdomen_pelvis: 'Abdomen, Pelvis & Hip',
      extremities_perfusion: 'Radial Pulse, Skin & Extremities'
    },
    description: 'Inspect individual schematic body regions to discover case-specific findings.'
  },
  med_preparation: {
    id: 'med_preparation',
    label: 'Fictional Medication Prep & Cooperative Verification',
    category: 'treatment',
    exclusive: true,
    requiresPatient: true,
    requiresCooperativeVerify: true,
    description: 'Prepare a fictional test item or observation plan, label it, obtain independent partner verification, and authorise the recorded protocol.'
  },
  bleeding_control: {
    id: 'bleeding_control',
    label: 'Multi-Site Trauma Haemorrhage Control (Schematic)',
    category: 'trauma',
    exclusive: true,
    requiresPatient: true,
    requiresKind: 'trauma',
    description: 'Inspect each wound site independently, apply direct pressure / chest seal, and secure trauma dressings.'
  },
  oxygen_ventilator_setup: {
    id: 'oxygen_ventilator_setup',
    label: 'Oxygen / MEDUMAT / ACCUVAC Setup (Fictional)',
    category: 'airway',
    exclusive: true,
    requiresPatient: false,
    description: 'Connect fictional oxygen mask and open flow, or configure MEDUMAT / ACCUVAC controls.'
  },
  patient_movement: {
    id: 'patient_movement',
    label: 'Kartsana Stretcher / Stair Chair Transfer & Securement',
    category: 'movement',
    exclusive: true,
    requiresPatient: false,
    requiresCooperativeVerify: true,
    description: 'Cooperatively load and dock the stretcher or unload and transfer at the receiving bay.'
  },
  decon_cleanup: {
    id: 'decon_cleanup',
    label: 'Granular Decontamination & Restock',
    category: 'cleanup',
    exclusive: false,
    requiresPatient: false,
    description: 'Independently clear contaminated PPE, uniforms, equipment, stretcher, and vehicle surfaces; restock PAX bags separately.'
  },
  equipment_inspection: {
    id: 'equipment_inspection',
    label: 'Station Equipment & Rig Readiness Inspection',
    category: 'readiness',
    exclusive: true,
    requiresPatient: false,
    requiredChecks: ['corpuls_battery', 'pax_seals', 'oxygen_pressure', 'ppe_stock'],
    description: 'Inspect Corpuls C3 power/leads, PAX bag seals, O₂ cylinder gauge, and PPE stock; records actual readiness condition.'
  },
  patient_positioning: {
    id: 'patient_positioning',
    label: 'Interactive Patient Positioning (Fictional)',
    category: 'care',
    exclusive: true,
    requiresPatient: true,
    positions: ['supine', 'leg_elevation', 'semi_recumbent'],
    description: 'Position patient supine, elevate legs for preload support, or adjust semi-recumbent posture.'
  }
};

export function createProcedureState() {
  return {
    seq: 0,
    active: {},
    history: []
  };
}

function movePatient(state, location) {
  setPatientLocation(state.patient, location);
  trackPatientEquipment(state.inventory, state.patient);
}

function roleLabel(r) {
  return r === 'liv' ? 'Liv' : 'Michael';
}

export function getPatientIdentity(patient) {
  return patient ? patient.patientInstanceId || `${patient.kind}:${patient.variant}:${patient.name}` : null;
}

export function getAvailableProcedures(state, role, envContext = {}) {
  if (state.incidentStage?.outcome.startsWith('loss_') || patientLocation(state.patient) === 'receiving_staff') return [];
  const hasPatient = Boolean(state.patient);
  const kind = state.patient?.kind || null;
  const atStation = Boolean(envContext?.atStation);
  const inVehicle = Boolean(envContext?.inVehicle);
  const location = patientLocation(state.patient);
  const awayRetrieving = state.pending?.[role]?.task === 'retrieve_bag';
  const contamCount = Object.values(state.inventory?.contamination || {}).filter(Boolean).length;
  const list = [];
  for (const spec of Object.values(PROCEDURE_CATALOG)) {
    if (spec.requiresPatient && (!hasPatient || awayRetrieving)) continue;
    if (spec.requiresKind && kind !== spec.requiresKind) continue;
    if (spec.id === 'equipment_inspection' && !atStation) continue;
    if (spec.id === 'decon_cleanup' && !atStation && contamCount === 0) continue;
    if (spec.id === 'patient_movement' && !envContext.receivingBay && ((inVehicle || location === 'in_ambulance') || (!hasPatient && !atStation))) continue;
    if (spec.id === 'oxygen_ventilator_setup' && (!hasPatient || awayRetrieving) && !atStation) continue;
    list.push(spec.id);
  }
  return list;
}

export function recordLedger(state, bucket, entry) {
  if (!state.findingsLedger) state.findingsLedger = { observed: [], documented: [], communicated: [] };
  const list = state.findingsLedger[bucket];
  if (!list) return;
  const patientInstanceId = state.patient?.patientInstanceId || null;
  const incidentId = state.patient?.incidentId || state.mdt?.incidentId || null;
  if (!list.some(e => e.id === entry.id && e.scene === entry.scene && e.patientInstanceId === patientInstanceId)) {
    list.push({ ...entry, patientInstanceId, incidentId, at: Math.floor(state.clockSeconds) });
  }
}

export function archiveObsoleteProcedures(state, reason = 'incident_changed', forceAllPatientProcs = false) {
  if (!state.procedures?.active) return;
  const curPatId = getPatientIdentity(state.patient);
  for (const [id, inst] of Object.entries(state.procedures.active)) {
    if (inst.patientId && (forceAllPatientProcs || inst.patientId !== curPatId)) {
      inst.status = 'abandoned';
      inst.interruptedReason = reason;
      inst.completedAt = Math.floor(state.clockSeconds);
      inst.rev++;
      delete state.procedures.active[id];
      state.procedures.history.push(inst);
    }
  }
}

export function startProcedure(state, { type, role, sceneId, envContext = {} }) {
  const spec = Object.hasOwn(PROCEDURE_CATALOG, type) && PROCEDURE_CATALOG[type];
  if (!spec) throw Error(`Unknown procedure type: ${type}`);
  if (spec.requiresPatient && state.pending?.[role]?.task === 'retrieve_bag') {
    throw Error('Cannot start a hands-on patient procedure while away retrieving equipment from the ambulance');
  }
  const allowed = getAvailableProcedures(state, role, envContext);
  if (!allowed.includes(type)) {
    if (spec.requiresPatient && !state.patient) throw Error('No active patient for this procedure');
    if (spec.requiresKind && state.patient?.kind !== spec.requiresKind) {
      throw Error(`${spec.label} is only valid for ${spec.requiresKind} incidents`);
    }
    throw Error(`${spec.label} is not available in this context`);
  }

  const ps = state.procedures;
  if (spec.exclusive) {
    const existing = Object.values(ps.active).find(
      p => p.type === type && (p.status === 'in_progress' || p.status === 'interrupted')
    );
    if (existing) {
      throw Error(`${spec.label} is already active (${existing.owner}); resume or complete it first`);
    }
  }

  ps.seq++;
  const instanceId = `proc_${type}_${ps.seq}`;
  const inst = {
    instanceId,
    type,
    label: type === 'patient_movement' && envContext.receivingBay ? 'Receiving Bay Stretcher Transfer' : spec.label,
    sceneId,
    incidentId: state.patient?.incidentId || state.mdt?.incidentId || null,
    patientId: getPatientIdentity(state.patient),
    patientInstanceId: state.patient?.patientInstanceId || null,
    practiceMode: Boolean(!state.patient && envContext.atStation),
    owner: role,
    status: 'in_progress',
    startedAt: Math.floor(state.clockSeconds),
    completedAt: null,
    rev: 1,
    interactive: true,
    inputSchema: 2,
    engagement: null,
    steps: initStepsForType(type, state.patient),
    verifiedBy: null,
    verifiedAt: null,
    verifiedSnapshot: null,
    equipmentUsed: [],
    consumablesUsed: [],
    discardedSupplies: [],
    clinicalEffects: [],
    errors: []
  };
  if (type === 'patient_movement' && envContext.receivingBay) {
    const location = patientLocation(state.patient);
    const moved = location === 'receiving_area';
    const unloaded = moved || location === 'receiving_bay_stretcher';
    inst.steps = { direction: 'unload', prepared: unloaded, partnerLifted: unloaded, unloaded, moved };
    inst.equipmentUsed.push('kartsana_stretcher');
  } else if (type === 'patient_movement' && ['scene_stretcher', 'landing', 'stairs', 'courtyard_exit', 'ambulance_rear'].includes(patientLocation(state.patient))) {
    const stretcher = state.inventory.devices.kartsana_stretcher;
    inst.steps = { deployed: true, partnerLifted: true, railsUp: stretcher.railsUp, beltsLatched: stretcher.beltsLatched, docked: false };
  }
  if (type === 'patient_movement' && state.patient && !envContext.receivingBay) {
    inst.steps.routeRequired = state.patient.kind === 'trauma' ? ['courtyard_exit', 'ambulance_rear'] : ['landing', 'stairs', 'ambulance_rear'];
    const reached = inst.steps.routeRequired.indexOf(patientLocation(state.patient));
    inst.steps.routeCompleted = inst.steps.routeRequired.slice(0, reached + 1);
  }

  ps.active[instanceId] = inst;
  return inst;
}

function initStepsForType(type, patient) {
  if (type === 'ecg_placement') {
    return { placed: { ra: false, la: false, rl: false, ll: false }, signalQuality: 'disconnected', cableConnected: false };
  }
  if (type === 'spo2_nibp_setup') {
    return { placed: { finger_sensor: false, upper_arm_cuff: false, hose_lock: false }, confirmed: false };
  }
  if (type === 'physical_assessment') {
    return { inspected: { head_neuro: false, chest_resp: false, abdomen_pelvis: false, extremities_perfusion: false }, findings: {} };
  }
  if (type === 'med_preparation') {
    return {
      agent: null,
      amount: null,
      route: null,
      prepRev: 0,
      labelRev: 0,
      drawn: false,
      labelled: false,
      verified: false,
      administered: false,
      invalidatedReason: null
    };
  }
  if (type === 'bleeding_control') {
    const sites = {
      forearm_bleed: { label: 'Left Forearm Wound', status: 'uninspected' },
      flank_bleed: { label: 'Left Flank Wound', status: 'uninspected' }
    };
    if (patient?.variant === 'trauma_c' || patient?.variant === 'trauma_d') {
      sites.chest_wall_seal = { label: 'Lateral Chest Wall (Seal Required)', status: 'uninspected' };
    }
    return { sites };
  }
  if (type === 'oxygen_ventilator_setup') {
    return { maskAttached: false, flowLpm: 0, confirmed: false };
  }
  if (type === 'patient_movement') {
    return { deployed: false, partnerLifted: false, railsUp: false, beltsLatched: false, docked: false };
  }
  if (type === 'decon_cleanup') {
    return { stepsDone: [] };
  }
  if (type === 'equipment_inspection') {
    return { checked: { corpuls_battery: false, pax_seals: false, oxygen_pressure: false, ppe_stock: false }, findings: {} };
  }
  if (type === 'patient_positioning') {
    return { position: null, applied: false };
  }
  return {};
}

function getRegionFindingForPatient(patient, region) {
  const k = patient?.kind;
  const v = patient?.variant;
  if (region === 'head_neuro') {
    if (k === 'fall') return 'Alert and oriented, no scalp haematoma or focal neuro deficit observed.';
    if (k === 'trauma') return v === 'trauma_d' ? 'Responds slowly to voice, pale conjunctivae, high anxiety.' : 'Alert to voice, diaphoretic, anxious.';
    return 'Alert, oriented, mild positional lightheadedness on eye tracking.';
  }
  if (region === 'chest_resp') {
    if (k === 'trauma' && (v === 'trauma_c' || v === 'trauma_d')) return 'Lateral chest wall wound with asymmetric rise — chest seal priority.';
    if (k === 'trauma') return 'Tachypnoeic breathing effort, clear bilateral entry.';
    return 'Unlaboured respiratory effort, no chest wall tenderness.';
  }
  if (region === 'abdomen_pelvis') {
    if (v === 'fall_c') return 'Localised right hip tenderness on gentle palpation — avoid weight-bearing.';
    if (v === 'trauma_b' || v === 'trauma_c' || v === 'trauma_d') return 'Abdominal guarding noted — suspect internal injury concern.';
    return 'Soft, non-tender abdomen and stable pelvis.';
  }
  if (region === 'extremities_perfusion') {
    if (v === 'fall_b') return 'Dry mucous membranes, cool hands, sluggish skin turgor consistent with low fluid intake.';
    if (k === 'trauma') return 'Cool, clammy extremities; weak rapid radial pulse.';
    return 'Radial pulse palpable; peripheral warmth and capillary refill assessed.';
  }
  return 'Region inspected.';
}

function stageIdentity(state, inst, role, action, payload, envContext) {
  const steps = inst.type === 'decon_cleanup'
    ? inst.steps.stepsDone.filter(step => step.role === role && step.stepId === payload.stepId)
    : inst.steps;
  return JSON.stringify([getPatientIdentity(state.patient), patientLocation(state.patient),
    envContext.sceneId, Boolean(envContext.receivingBay), Boolean(envContext.atStation), steps]);
}

function preflightProcedure(state, request) {
  // Exercise the same authoritative stage, resource and eligibility checks on a
  // bounded domain copy. No inventory, patient or evidence changes escape it.
  const copy = {};
  for (const key of ['patient', 'inventory', 'shiftState', 'equipment', 'findingsLedger', 'mdt', 'pending', 'incidentStage', 'paused']) {
    copy[key] = structuredClone(state[key]);
  }
  copy.procedures = { seq: state.procedures.seq, active: structuredClone(state.procedures.active), history: [] };
  copy.clockSeconds = state.clockSeconds;
  applyProcedureStep(copy, request, false);
}

export function engageProcedure(state, { instanceId, role, action, payload = {}, expectedRev, envContext = {} }) {
  if (!Object.hasOwn(state.procedures.active, instanceId)) throw Error('Procedure instance not found');
  const inst = state.procedures.active[instanceId];
  if (!inst || inst.status !== 'in_progress') throw Error('Resume the active procedure first');
  if (inst.rev !== expectedRev) throw Error('Procedure revision changed. Open the current step again.');
  if (action === 'verify' && role === inst.owner) throw Error('Your partner supplies independent confirmation');
  if (action === 'administer' && role !== 'liv') throw Error('Liv authorises the verified preparation');
  if (!['patient_movement', 'decon_cleanup'].includes(inst.type) && !['verify', 'administer'].includes(action) && inst.owner !== role) throw Error('Your partner owns this task');
  const challenge = procedureInteraction(inst.type, action, payload);
  if (!challenge || !inst.interactive) throw Error('This step uses its normal control');
  preflightProcedure(state, { instanceId, role, action, payload, expectedRev, envContext });
  inst.engagements ??= {};
  inst.engagements[role] = { ...challenge, actor: role, action, payload: structuredClone(payload),
    token: randomUUID(), startedAt: state.clockSeconds,
    stageIdentity: stageIdentity(state, inst, role, action, payload, envContext) };
  // Attempt changes are signalled by the session action revision. They do not
  // invalidate another actor's unchanged clinical stage.
  return inst;
}

export function stepProcedure(state, request) {
  preflightProcedure(state, request);
  const result = applyProcedureStep(state, request, true);
  const inst = result.inst;
  inst.engagement = null;
  if (inst.engagements) {
    delete inst.engagements[request.role];
    for (const [role, attempt] of Object.entries(inst.engagements)) {
      if (attempt.stageIdentity && attempt.stageIdentity !== stageIdentity(state, inst, role, attempt.action, attempt.payload, request.envContext || {})) {
        delete inst.engagements[role];
      }
    }
  }
  return result;
}

function applyProcedureStep(state, { instanceId, role, action, payload = {}, expectedRev = undefined, envContext = {} }, checkInteraction) {
  if (!Object.hasOwn(state.procedures.active, instanceId)) throw Error('Procedure instance not found');
  const inst = state.procedures.active[instanceId];
  if (!inst) throw Error('Procedure instance not found');
  if (!Number.isInteger(expectedRev)) {
    throw Error(`Procedure revision (expectedRev) is required for ${action}`);
  }
  if (expectedRev !== inst.rev) {
    throw Error(`Stale procedure revision rejected (expected ${expectedRev}, current ${inst.rev})`);
  }
  if (inst.patientId && inst.patientId !== getPatientIdentity(state.patient)) {
    throw Error('Procedure belongs to a different patient and cannot be applied here');
  }
  if (inst.practiceMode && state.patient) throw Error('This practice procedure belongs to the earlier station context');
  if (inst.status === 'interrupted') throw Error('Procedure is interrupted; resume it first');
  if (inst.status !== 'in_progress') throw Error(`Procedure is already ${inst.status}`);
  if (!['michael', 'liv'].includes(role)) throw Error('Unknown procedure actor');
  if (Object.values(state.paused || {}).some(Boolean)) throw Error('Resume the shift before continuing');
  if (state.pending?.[role]) throw Error('Finish current action before continuing this procedure');
  if (inst.type === 'patient_movement' && Object.values(state.pending || {}).some(Boolean)) throw Error('Both crew members must finish their current actions before moving the patient');
  if (envContext.driverRole === role) throw Error('Driver must keep hands and eyes on the road');
  if (!getAvailableProcedures(state, role, envContext).includes(inst.type)) throw Error('Procedure is not available in the current context');
  if (action === 'verify' && !['med_preparation', 'patient_movement'].includes(inst.type)) throw Error('This procedure has no cooperative verification step');
  if (inst.type === 'patient_movement' && action !== 'verify' && role !== inst.owner) throw Error('The transfer lead must perform this action');
  if (!inst.interactive && !(inst.legacyControls === true && inst.inputSchema === 1)) throw Error('This procedure requires the current interaction controls');

  const spec = PROCEDURE_CATALOG[inst.type];
  if (spec?.requiresPatient && state.pending?.[role]?.task === 'retrieve_bag') {
    throw Error('Cannot perform hands-on patient procedure while away retrieving equipment from the ambulance');
  }
  const inv = state.inventory;
  const p = state.patient;
  const who = roleLabel(role);
  if (['ecg_placement', 'spo2_nibp_setup'].includes(inst.type) && !isLocationAccessible(inv.devices.corpuls_c3.location, envContext)) throw Error('Bring the Corpuls C3 from the ambulance before fitting its sensors');
  if (checkInteraction && inst.interactive && procedureInteraction(inst.type, action, payload)) {
    const challenge = inst.engagements?.[role] ?? inst.engagement;
    if (!challenge || challenge.actor !== role || challenge.action !== action) throw Error('Begin the current interaction first');
    for (const [key, value] of Object.entries(challenge.payload)) {
      if (JSON.stringify(value) !== JSON.stringify(payload[key])) throw Error('The task selection changed. Begin the interaction again.');
    }
    if (challenge.stageIdentity && challenge.stageIdentity !== stageIdentity(state, inst, role, action, payload, envContext)) throw Error('The task context changed. Begin the current interaction again.');
    validateInteraction({ ...challenge, procedureType: inst.type }, payload.proof, state.clockSeconds - challenge.startedAt);
  }

  // Cooperative verification (must be the OTHER player!)
  if (action === 'verify') {
    if (role === inst.owner) {
      inst.errors.push({ at: Math.floor(state.clockSeconds), detail: 'Independent verification must be performed by your partner' });
      throw Error('Independent cooperative verification must be performed by your partner');
    }
    if (inst.type === 'med_preparation') {
      if (!inst.steps.agent || !inst.steps.drawn || !inst.steps.labelled) {
        throw Error('Prepare and label the selected item or plan before partner verification');
      }
      if(checkInteraction && inst.interactive && (inst.engagements?.[role]??inst.engagement)?.layoutVersion===2){
        const checks=payload.proof?.labelChecks;
        if(!checks||['agent','amount','route'].some(key=>checks[key]!==inst.steps[key]))throw Error('Compare all three fields on the current prepared label before verifying');
      }
      inst.steps.verified = true;
      inst.steps.invalidatedReason = null;
      inst.verifiedBy = role;
      inst.verifiedAt = Math.floor(state.clockSeconds);
      inst.verifiedSnapshot = {
        instanceId: inst.instanceId,
        agent: inst.steps.agent,
        amount: inst.steps.amount,
        route: inst.steps.route,
        prepRev: inst.steps.prepRev,
        labelRev: inst.steps.labelRev,
        preparedBy: inst.owner,
        verifiedBy: role,
        verifiedAt: inst.verifiedAt
      };
      inst.rev++;
      return { inst, completed: false, feedback: `${who} independently verified ${inst.steps.agent} (${inst.steps.amount} · ${inst.steps.route}, rev ${inst.steps.prepRev}).` };
    }
    if (inst.type === 'patient_movement') {
      if (inst.steps.direction === 'unload') {
        if (!envContext.receivingBay || !inst.steps.prepared || inst.steps.unloaded) throw Error('Prepare the docked stretcher before confirming the unload');
        inst.steps.partnerLifted = true;
        inst.verifiedBy = role;
        inst.verifiedAt = Math.floor(state.clockSeconds);
        inst.rev++;
        return { inst, completed: false, feedback: `${who} confirmed their side of the cooperative unload.` };
      }
      if (!inst.steps.deployed) throw Error('Deploy stretcher before coordinated lift');
      inst.steps.partnerLifted = true;
      inst.verifiedBy = role;
      inst.verifiedAt = Math.floor(state.clockSeconds);
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'load', value: true, actor: inst.owner, envContext });
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'load', value: true, actor: role, envContext });
      if (p) movePatient(state, 'scene_stretcher');
      inst.rev++;
      return { inst, completed: false, feedback: `${who} confirmed cooperative stretcher transfer.` };
    }
    throw Error('This procedure has no cooperative verification step');
  }

  if (inst.type !== 'decon_cleanup' && inst.type !== 'patient_movement' && action !== 'administer' && role !== inst.owner) {
    throw Error(`Procedure owned by ${roleLabel(inst.owner)}`);
  }

  // --- 1. Interactive 4-Lead ECG Placement ---
  if (inst.type === 'ecg_placement') {
    if (action === 'place_region') {
      const region = payload.region;
      if (!spec.requiredRegions.includes(region)) {
        inst.errors.push({ at: Math.floor(state.clockSeconds), detail: `Invalid schematic electrode region: ${region}` });
        throw Error(`Invalid schematic ECG region: ${region}`);
      }
      if (!inst.steps.placed[region]) {
        const c = consumeSupplyIdempotent(inv, {
          item: 'ecg_electrodes',
          qty: 1,
          actor: role,
          refId: `${instanceId}_elec_${region}`,
          envContext
        });
        if (!c.duplicate) inst.consumablesUsed.push({ item: 'ecg_electrodes', qty: 1, region });
        inst.steps.placed[region] = true;
      }
      const placedCount = Object.values(inst.steps.placed).filter(Boolean).length;
      inst.steps.signalQuality = placedCount === 4 ? 'ready_to_connect' : 'partial_artefact';
      inst.rev++;
      return { inst, completed: false, feedback: `${who} placed schematic ECG lead ${region.toUpperCase()} (${placedCount}/4).` };
    }
    if (action === 'remove_region') {
      const region = payload.region;
      if (!spec.requiredRegions.includes(region)) throw Error('Invalid ECG region');
      inst.steps.placed[region] = false;
      inst.steps.signalQuality = 'partial_artefact';
      inst.rev++;
      return { inst, completed: false, feedback: `${who} repositioned ECG lead ${region.toUpperCase()}.` };
    }
    if (action === 'confirm_connection') {
      const missing = spec.requiredRegions.filter(r => !inst.steps.placed[r]);
      if (missing.length > 0) {
        inst.steps.signalQuality = 'lead_off_artefact';
        inst.errors.push({ at: Math.floor(state.clockSeconds), detail: `Incomplete lead placement: missing ${missing.join(', ')}` });
        throw Error(`Incomplete ECG placement — place remaining leads first (${missing.map(m => m.toUpperCase()).join(', ')})`);
      }
      inst.steps.cableConnected = true;
      inst.steps.signalQuality = 'clean_lead_ii';
      inst.equipmentUsed.push('corpuls_c3');
      if (p) {
        p.equipment.ecgConnected = true;
        inv.devices.corpuls_c3.attachmentPatientId = p.patientInstanceId;
        inv.devices.corpuls_c3.patientLocation = patientLocation(p);
        if (!p.completed.includes('attach_ecg')) p.completed.push('attach_ecg');
        recordFinding(p, 'ecg_leads', '4-Lead ECG (Interactive)', 'All 4 schematic leads placed & Lead II trace live', who);
        recordLedger(state, 'observed', { id: 'ecg_leads', source: 'ecg_placement', detail: '4-lead ECG Lead II connected', actor: who, scene: inst.sceneId });
        recordLedger(state, 'documented', { id: 'ecg_leads', source: 'ecg_placement', detail: '4-lead ECG Lead II connected', actor: who, scene: inst.sceneId });
      }
      inst.clinicalEffects.push('ecg_connected');
      return finalizeProcedure(state, inst, `${who} completed interactive 4-lead ECG placement — Lead II live.`);
    }
    throw Error(`Unknown ecg_placement action: ${action}`);
  }

  // --- 2. Interactive SpO2 & NIBP Setup ---
  if (inst.type === 'spo2_nibp_setup') {
    if (action === 'place_region') {
      const region = payload.region;
      if (!spec.requiredRegions.includes(region)) throw Error(`Invalid sensor region: ${region}`);
      inst.steps.placed[region] = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} attached ${spec.regionLabels[region]}.` };
    }
    if (action === 'confirm_connection') {
      const missing = spec.requiredRegions.filter(r => !inst.steps.placed[r]);
      if (missing.length > 0) {
        inst.errors.push({ at: Math.floor(state.clockSeconds), detail: `Missing: ${missing.join(', ')}` });
        throw Error(`Complete all sensor steps first (${missing.join(', ')})`);
      }
      inst.steps.confirmed = true;
      inst.equipmentUsed.push('corpuls_c3');
      if (p) {
        p.equipment.spo2Connected = true;
        inv.devices.corpuls_c3.attachmentPatientId = p.patientInstanceId;
        inv.devices.corpuls_c3.patientLocation = patientLocation(p);
        p.equipment.nibpCuffApplied = true;
        if (!p.completed.includes('attach_spo2')) p.completed.push('attach_spo2');
        recordFinding(p, 'spo2_nibp', 'SpO₂ & NIBP Setup (Interactive)', 'Finger plethysmograph live & NIBP cuff locked to C3', who);
        recordLedger(state, 'observed', { id: 'spo2_nibp', source: 'spo2_nibp_setup', detail: 'SpO2 & NIBP sensors connected', actor: who, scene: inst.sceneId });
        recordLedger(state, 'documented', { id: 'spo2_nibp', source: 'spo2_nibp_setup', detail: 'SpO2 & NIBP sensors connected', actor: who, scene: inst.sceneId });
      }
      inst.clinicalEffects.push('spo2_connected', 'nibp_cuff_applied');
      return finalizeProcedure(state, inst, `${who} completed SpO₂ & NIBP sensor setup.`);
    }
    throw Error(`Unknown spo2_nibp_setup action: ${action}`);
  }

  // --- 3. Interactive Focused Physical Assessment (Item 12) ---
  if (inst.type === 'physical_assessment') {
    if (action === 'inspect_region') {
      const region = payload.region;
      if (!spec.requiredRegions.includes(region)) throw Error(`Invalid assessment region: ${region}`);
      const findingText = getRegionFindingForPatient(p, region);
      inst.steps.inspected[region] = true;
      inst.steps.findings[region] = findingText;
      if (p) {
        recordFinding(p, `exam_${region}`, spec.regionLabels[region], findingText, who);
        recordLedger(state, 'observed', { id: `exam_${region}`, source: 'physical_assessment', detail: findingText, actor: who, scene: inst.sceneId });
      }
      inst.rev++;
      return { inst, completed: false, feedback: `${who} examined ${spec.regionLabels[region]}: ${findingText}` };
    }
    if (action === 'complete_assessment') {
      const inspectedKeys = Object.entries(inst.steps.inspected).filter(([, v]) => v).map(([k]) => k);
      if (inspectedKeys.length === 0) throw Error('Inspect at least one schematic body region before recording assessment');
      if (p && !p.completed.includes('assessment')) p.completed.push('assessment');
      for (const rk of inspectedKeys) {
        recordLedger(state, 'documented', { id: `exam_${rk}`, source: 'physical_assessment', detail: inst.steps.findings[rk], actor: who, scene: inst.sceneId });
      }
      inst.clinicalEffects.push(`assessed:${inspectedKeys.join(',')}`);
      return finalizeProcedure(state, inst, `${who} documented focused assessment (${inspectedKeys.length}/4 regions).`);
    }
    throw Error(`Unknown physical_assessment action: ${action}`);
  }

  // --- 4. Interactive Fictional Medication Prep & Immutable Verification (Items 3 & 4) ---
  if (inst.type === 'med_preparation') {
    if (action === 'select_agent') {
      const f = formulary.find(a => a.id === payload.agent);
      if (!f) throw Error('Unknown fictional protocol agent');
      if (payload.amount !== undefined && !f.amounts.includes(payload.amount)) throw Error('Invalid fictional amount');
      if (payload.route !== undefined && !f.routeOptions.includes(payload.route)) throw Error('Invalid fictional route');
      const nextAmount = payload.amount && f.amounts.includes(payload.amount) ? payload.amount : f.amount;
      const nextRoute = payload.route && f.routeOptions.includes(payload.route) ? payload.route : f.route;
      const changed = inst.steps.agent !== f.id || inst.steps.amount !== nextAmount || inst.steps.route !== nextRoute;

      const prevAgent = inst.steps.agent;
      inst.steps.agent = f.id;
      inst.steps.amount = nextAmount;
      inst.steps.route = nextRoute;

      if (changed && (inst.steps.verified || inst.steps.labelled || inst.steps.drawn)) {
        if (inst.steps.drawn && prevAgent && prevAgent !== 'monitor_hold') {
          inst.discardedSupplies.push({
            prepRev: inst.steps.prepRev,
            agent: prevAgent,
            reason: 'reconfigured_after_draw',
            at: Math.floor(state.clockSeconds)
          });
        }
        inst.steps.prepRev++;
        inst.steps.drawn = false;
        inst.steps.labelled = false;
        inst.steps.verified = false;
        inst.verifiedBy = null;
        inst.verifiedAt = null;
        inst.verifiedSnapshot = null;
        inst.steps.invalidatedReason = 'Configuration changed after preparation/verification — re-draw, re-label & re-verify required';
      } else if (inst.steps.prepRev === 0) {
        inst.steps.prepRev = 1;
      }
      inst.rev++;
      return {
        inst,
        completed: false,
        feedback: inst.steps.invalidatedReason
          ? `${who} changed configuration to ${f.label} (${nextAmount} · ${nextRoute}) — previous verification INVALIDATED.`
          : `${who} selected ${f.label} (${nextAmount} · ${nextRoute}).`
      };
    }
    if (action === 'draw_syringe') {
      if (!inst.steps.agent) throw Error('Select fictional agent first');
      const f = formulary.find(a => a.id === inst.steps.agent);
      let modified = false;
      if (payload.amount && payload.amount !== inst.steps.amount) {
        if (!f.amounts.includes(payload.amount)) throw Error('Invalid fictional amount');
        inst.steps.amount = payload.amount;
        modified = true;
      }
      if (payload.route && payload.route !== inst.steps.route) {
        if (!f.routeOptions.includes(payload.route)) throw Error('Invalid fictional route');
        inst.steps.route = payload.route;
        modified = true;
      }
      if (modified && (inst.steps.verified || inst.steps.labelled)) {
        inst.steps.prepRev++;
        inst.steps.labelled = false;
        inst.steps.verified = false;
        inst.verifiedBy = null;
        inst.verifiedSnapshot = null;
        inst.steps.invalidatedReason = 'Amount/route modified — previous verification invalidated';
      }
      if (inst.steps.agent !== 'monitor_hold') {
        const vialKey = inst.steps.agent === 'support_b' ? 'sim_agent_b_vials' : 'sim_agent_a_vials';
        const vialRef = `${instanceId}_vial_r${inst.steps.prepRev}`;
        const syrRef = `${instanceId}_syr_r${inst.steps.prepRev}`;
        // Transactional pre-flight check: verify BOTH vial AND syringe are available & accessible before deducting either!
        if (!inv.consumedLedger[vialRef]) {
          const vCheck = findBagItem(inv, vialKey, undefined, envContext);
          if (!vCheck?.accessible) {
            throw Error(vCheck?.inAmbulanceOnly ? `${vialKey.replaceAll('_', ' ')} is in the ambulance — retrieve the bag first` : `Supply unavailable: ${vialKey}`);
          }
        }
        if (!inv.consumedLedger[syrRef]) {
          const sCheck = findBagItem(inv, 'syringes_fictional', undefined, envContext);
          if (!sCheck?.accessible) {
            throw Error(sCheck?.inAmbulanceOnly ? `syringes fictional is in the ambulance — retrieve the bag first` : `Supply unavailable: syringes_fictional`);
          }
        }
        const c1 = consumeSupplyIdempotent(inv, { item: vialKey, qty: 1, actor: role, refId: vialRef, envContext });
        const c2 = consumeSupplyIdempotent(inv, { item: 'syringes_fictional', qty: 1, actor: role, refId: syrRef, envContext });
        if (!c1.duplicate) inst.consumablesUsed.push({ item: vialKey, qty: 1, prepRev: inst.steps.prepRev });
        if (!c2.duplicate) inst.consumablesUsed.push({ item: 'syringes_fictional', qty: 1, prepRev: inst.steps.prepRev });
      }
      inst.steps.drawn = true;
      inst.rev++;
      return { inst, completed: false, feedback: inst.steps.agent==='monitor_hold'
        ? `${who} prepared the observation plan (${inst.steps.amount} · ${inst.steps.route}).`
        : `${who} drew ${inst.steps.amount} of ${f.label} into fictional syringe (rev ${inst.steps.prepRev}).` };
    }
    if (action === 'label_item') {
      if (!inst.steps.drawn) throw Error('Prepare the selected item or plan before labelling');
      inst.steps.labelRev++;
      inst.steps.labelled = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} labelled ${inst.steps.agent==='monitor_hold'?'the observation plan':'the prepared item'} (${inst.steps.agent} · ${inst.steps.amount} · ${inst.steps.route}). Ready for partner verification.` };
    }
    if (action === 'administer') {
      if (role !== 'liv') throw Error('Clinical lead (Liv) authorisation required to administer');
      const eligibility = canAdministerMoreTreatments(p);
      if (!eligibility.allowed) throw Error(eligibility.reason);
      if (!inst.steps.verified || !inst.verifiedSnapshot) {
        throw Error('Independent partner verification required before administration');
      }
      // Strict immutable snapshot check (Item 4)
      const snap = inst.verifiedSnapshot;
      if (
        snap.agent !== inst.steps.agent ||
        snap.amount !== inst.steps.amount ||
        snap.route !== inst.steps.route ||
        snap.prepRev !== inst.steps.prepRev ||
        snap.labelRev !== inst.steps.labelRev
      ) {
        throw Error('Stale verification snapshot — preparation changed since partner verification');
      }
      if (inst.steps.administered) throw Error('Medication already administered for this preparation');
      const cfg = { id: snap.agent, amount: snap.amount, route: snap.route };
      const { f, entry } = evaluateAndApplyTreatment(p, cfg, role, state.shiftState?.incidentPhase || inst.sceneId, {
        preparedBy: roleLabel(snap.preparedBy),
        contraVerified: true,
        contraVerifiedBy: roleLabel(snap.verifiedBy)
      });
      inst.steps.administered = true;
      inst.clinicalEffects.push(`administered:${f.id}:${entry.appropriate ? 'appropriate' : 'adverse'}`);
      recordLedger(state, 'documented', {
        id: `tx_${inst.instanceId}`,
        source: 'med_preparation',
        detail: `${f.label} (${cfg.amount} · ${cfg.route}, prepped by ${roleLabel(snap.preparedBy)}, verified by ${roleLabel(snap.verifiedBy)})`,
        actor: who,
        scene: inst.sceneId
      });
      return finalizeProcedure(state, inst, `Liv ${cfg.id==='monitor_hold'?'authorised and recorded':'administered'} ${f.label} (${cfg.amount} · ${cfg.route}, prepped by ${roleLabel(snap.preparedBy)}, verified by ${roleLabel(snap.verifiedBy)}).`);
    }
    throw Error(`Unknown med_preparation action: ${action}`);
  }

  // --- 5. Multi-Site Trauma Haemorrhage Control (Item 13) ---
  if (inst.type === 'bleeding_control') {
    if (action === 'treat_site') {
      const siteId = payload.siteId;
      const site = inst.steps.sites?.[siteId];
      if (!site) throw Error(`Unknown trauma site: ${siteId}`);
      const stage = payload.stage; // 'pressure' | 'dress'
      if (stage === 'pressure') {
        site.status = 'pressure';
      } else if (stage === 'dress') {
        if (site.status !== 'pressure') throw Error('Apply direct pressure or initial seal before dressing');
        const item = siteId === 'chest_wall_seal' ? 'chest_seals' : 'pressure_dressings';
        const c = consumeSupplyIdempotent(inv, { item, qty: 1, actor: role, refId: `${instanceId}_${siteId}_${item}`, envContext });
        if (!c.duplicate) inst.consumablesUsed.push({ item, qty: 1, siteId });
        site.status = 'dressed';
        if (p) {
          if (!Array.isArray(p.appliedInterventions)) p.appliedInterventions = [];
          const effectKey = `bleed_site:${siteId}`;
          const firstControl = !p.appliedInterventions.includes(effectKey);
          if (firstControl) {
            p.appliedInterventions.push(effectKey);
            p.drift = Math.max(0.02, Number((p.drift * 0.78).toFixed(3)));
            if (p.physiology && typeof p.physiology.bloodLossLoad === 'number') {
              p.physiology.bloodLossLoad = Math.max(0, Number((p.physiology.bloodLossLoad - 8).toFixed(1)));
            }
          }
          recordFinding(p, `trauma_${siteId}`, site.label, `${item.replaceAll('_', ' ')} ${firstControl ? 'secured' : 're-dressed (already controlled)'}`, who);
          recordLedger(state, 'documented', { id: `trauma_${siteId}`, source: 'bleeding_control', detail: `${site.label} secured (${item})`, actor: who, scene: inst.sceneId });
        }
      } else {
        throw Error('Invalid site stage');
      }
      inv.contamination[role === 'liv' ? 'liv_ppe' : 'michael_ppe'] = true;
      if (stage === 'dress') inv.contamination.used_supplies = true;
      inv.vehicleReadinessConfirmed = false;
      inst.rev++;
      const allDressed = Object.values(inst.steps.sites).every(s => s.status === 'dressed');
      if (allDressed) {
        inst.clinicalEffects.push('all_trauma_sites_secured');
        return finalizeProcedure(state, inst, `${who} secured all trauma wound sites.`);
      }
      return { inst, completed: false, feedback: `${who} updated ${site.label} → ${site.status}.` };
    }
    throw Error(`Unknown bleeding_control action: ${action}`);
  }

  // --- 6. Oxygen / Ventilator Setup ---
  if (inst.type === 'oxygen_ventilator_setup') {
    if (action === 'attach_mask') {
      controlMedicalDevice(inv, { deviceId: 'oxygen_unit', control: 'attach_mask', value: true, actor: role, envContext });
      inst.steps.maskAttached = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} attached fictional oxygen mask.` };
    }
    if (action === 'set_flow') {
      const lpm = Number(payload.flowLpm || 6);
      controlMedicalDevice(inv, { deviceId: 'oxygen_unit', control: 'flow', value: lpm, actor: role, envContext });
      inst.steps.flowLpm = lpm;
      inst.steps.confirmed = lpm > 0;
      inst.equipmentUsed.push('oxygen_unit');
      if (p) {
        recordFinding(p, 'oxygen_delivery', 'Oxygen Delivery (Fictional)', `Oxygen mask set to ${lpm} L/min`, who);
        recordLedger(state, 'documented', { id: 'oxygen_delivery', source: 'oxygen_ventilator_setup', detail: `Oxygen flow ${lpm} L/min`, actor: who, scene: inst.sceneId });
      }
      inst.clinicalEffects.push(`oxygen_flow_${lpm}`);
      return finalizeProcedure(state, inst, `${who} started fictional oxygen flow (${lpm} L/min).`);
    }
    throw Error(`Unknown oxygen_ventilator_setup action: ${action}`);
  }

  // --- 7. Interactive Kartsana Stretcher Movement ---
  if (inst.type === 'patient_movement') {
    if (inst.steps.direction === 'unload') {
      if (!envContext.receivingBay || role !== inst.owner) throw Error('The transfer lead must perform this action in the receiving bay');
      const st = inst.steps;
      const stretcher = inv.devices.kartsana_stretcher;
      let feedback;
      if (action === 'prepare_unload' && !st.prepared && patientLocation(p) === 'in_ambulance' && stretcher.state === 'docked') {
        st.prepared = true;
        feedback = 'Receiving path checked and stretcher prepared for a coordinated unload.';
      } else if (action === 'unload' && st.partnerLifted && !st.unloaded) {
        st.unloaded = true;
        stretcher.state = 'unloaded';
        stretcher.location = 'receiving_bay';
        movePatient(state, 'receiving_bay_stretcher');
        feedback = 'Both crew members moved the stretcher onto the receiving bay floor.';
      } else if (action === 'move_to_receiving' && st.unloaded && !st.moved) {
        st.moved = true;
        stretcher.location = 'receiving_area';
        movePatient(state, 'receiving_area');
        feedback = 'Stretcher and patient reached the receiving area.';
      } else if (action === 'transfer_to_staff' && st.moved && patientLocation(p) === 'receiving_area') {
        if (Object.values(state.pending).some(Boolean)) throw Error('Finish pending crew actions before transfer');
        movePatient(state, 'receiving_staff');
        stretcher.state = 'empty_after_transfer';
        stretcher.railsUp = false;
        stretcher.beltsLatched = false;
        stretcher.coordinatedBy = [];
        recordLedger(state, 'documented', { id: 'receiving_transfer', source: 'patient_movement', detail: 'Patient physically transferred to receiving staff', actor: who, scene: inst.sceneId });
        return finalizeProcedure(state, inst, 'Receiving staff accepted the patient. Clinical handover can begin.');
      } else {
        throw Error('Complete the preceding receiving transfer step first');
      }
      inst.rev++;
      return { inst, completed: false, feedback };
    }
    if (action === 'deploy') {
      if (inst.steps.deployed) throw Error('Stretcher is already deployed. Continue the current transfer.');
      if (p && patientLocation(p) === 'scene_stretcher') throw Error('Patient is already on the stretcher. Resume securement and docking.');
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'deploy', value: true, actor: role, envContext });
      inst.steps.deployed = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} deployed Kartsana stretcher.` };
    }
    if (action === 'rails_belts') {
      if (!inst.steps.deployed) throw Error('Deploy stretcher first');
      if (!inst.steps.partnerLifted) throw Error('Coordinate lift with partner before securement');
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'rails', value: true, actor: role, envContext });
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'belts', value: true, actor: role, envContext });
      inst.steps.railsUp = true;
      inst.steps.beltsLatched = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} raised side rails and latched securement belts.` };
    }
    if (action === 'move_route') {
      if (!inst.steps.partnerLifted || !inst.steps.railsUp || !inst.steps.beltsLatched) throw Error('Complete the cooperative lift and securement first');
      const stage = inst.steps.routeRequired?.[inst.steps.routeCompleted.length];
      if (!stage || payload.stage !== stage) throw Error('Follow the current movement route');
      inst.steps.routeCompleted.push(stage);
      movePatient(state, stage);
      inst.rev++;
      return { inst, completed: false, feedback: `${who} and their partner moved the patient to ${stage.replaceAll('_', ' ')}.` };
    }
    if (action === 'dock') {
      if (!inst.steps.partnerLifted) throw Error('Coordinate lift with partner before docking');
      if (!inst.steps.railsUp || !inst.steps.beltsLatched) throw Error('Raise rails and latch belts before docking');
      if (inst.steps.routeRequired?.some(stage => !inst.steps.routeCompleted.includes(stage))) throw Error('Complete the route to the ambulance before docking');
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'dock', value: true, actor: role, envContext });
      inst.steps.docked = true;
      inst.equipmentUsed.push('kartsana_stretcher');
      if (p) {
        movePatient(state, 'in_ambulance');
        if (!p.completed.includes('movement_plan')) p.completed.push('movement_plan');
        recordLedger(state, 'documented', { id: 'patient_movement', source: 'patient_movement', detail: 'Cooperative stretcher transfer, securement & ambulance docking complete', actor: who, scene: inst.sceneId });
      }
      inst.clinicalEffects.push('stretcher_docked');
      return finalizeProcedure(state, inst, `${who} docked and secured Kartsana stretcher in F-RK 9202.`);
    }
    throw Error(`Unknown patient_movement action: ${action}`);
  }

  // --- 8. Granular Decontamination & Cleanup ---
  if (inst.type === 'decon_cleanup') {
    if (action === 'cleanup_step') {
      const res = performGranularCleanupStep(inv, { stepId: payload.stepId, role, sceneId: envContext.sceneId, clockSeconds: state.clockSeconds, envContext });
      if (res.complete && !inst.steps.stepsDone.some(step => step.stepId === payload.stepId && step.role === role)) inst.steps.stepsDone.push({ stepId: payload.stepId, role });
      inst.rev++;
      if (payload.stepId === 'confirm_readiness') {
        return finalizeProcedure(state, inst, `${who} confirmed vehicle decontamination & readiness.`);
      }
      return {
        inst,
        completed: false,
        feedback: res.complete ? `${who} completed ${payload.stepId} (remaining contaminated: ${res.remainingContamination.length}).`
          : `${who} restored available stock. Still short: ${res.shortages.map(gap => `${gap.item.replaceAll('_', ' ')} ×${gap.missing}`).join(', ')}. Shortages recorded; restock remains incomplete.`
      };
    }
    throw Error(`Unknown decon_cleanup action: ${action}`);
  }

  // --- 9. Station Equipment & Rig Readiness Inspection ---
  if (inst.type === 'equipment_inspection') {
    if (action === 'inspect_item') {
      const item = payload.item;
      if (!spec.requiredChecks.includes(item)) throw Error(`Invalid inspection item: ${item}`);
      const oxyPct = inv?.devices?.oxygen_unit?.cylinderPct;
      const monitor = inv.devices.corpuls_c3;
      const gaps = inventoryStockGaps(inv);
      const reportMap = {
        corpuls_battery: `Corpuls C3 battery ${Number.isFinite(monitor.batteryPct) ? monitor.batteryPct + '%' : 'unrecorded'}; printer paper ${monitor.printerPaper === true ? 'present' : monitor.printerPaper === false ? 'absent' : 'unrecorded'}. Lead condition is not recorded by this check.`,
        pax_seals: `${['pax_circulation', 'pax_airway'].map(id => `${inv.bags[id].label}: ${inv.bags[id].open ? 'open' : 'closed'}`).join('; ')}. Seal condition is unrecorded. ${gaps.length ? gaps.map(gap => `${gap.item.replaceAll('_', ' ')} ${gap.count}/${gap.target}`).join('; ') : 'All fictional initial stock targets present.'}`,
        oxygen_pressure: `Portable O₂ cylinder: ${Number.isFinite(oxyPct) ? oxyPct + '% capacity' : 'capacity unrecorded'}.`,
        ppe_stock: `Nitrile gloves: ${inv.bags.pax_circulation.compartments.diagnostics.items.nitrile_gloves} in circulation pack, ${inv.bags.vehicle_locker.compartments.consumables.items.nitrile_gloves} in locker. Crew PPE ${inv.contamination.michael_ppe || inv.contamination.liv_ppe ? 'has marked contamination' : 'has no marked contamination'}. Other PPE quantities are unrecorded.`
      };
      inst.steps.checked[item] = true;
      inst.steps.findings[item] = reportMap[item];
      inst.rev++;
      return { inst, completed: false, feedback: `${who} inspected ${item.replaceAll('_', ' ')}: ${reportMap[item]}` };
    }
    if (action === 'confirm_inspection') {
      const doneKeys = Object.entries(inst.steps.checked).filter(([, v]) => v).map(([k]) => k);
      if (doneKeys.length === 0) throw Error('Inspect at least one station readiness item before signing off');
      if (state.shiftState?.equipment) {
        for (const k of doneKeys) {
          if (!state.shiftState.equipment.checked.includes(k)) state.shiftState.equipment.checked.push(k);
        }
        if (doneKeys.length === spec.requiredChecks.length) {
          state.shiftState.equipment.vehicleReady = inventoryStockGaps(inv).length === 0 && !Object.values(inv.contamination).some(Boolean) && inv.devices.oxygen_unit.cylinderPct > 0;
        }
      }
      if (state.equipment?.checked) {
        for (const k of doneKeys) {
          if (!state.equipment.checked.includes(k)) state.equipment.checked.push(k);
        }
      }
      inst.clinicalEffects.push(`inspected:${doneKeys.join(',')}`);
      return finalizeProcedure(state, inst, `${who} signed off station equipment inspection (${doneKeys.length}/${spec.requiredChecks.length} checks).`);
    }
    throw Error(`Unknown equipment_inspection action: ${action}`);
  }

  // --- 10. Interactive Patient Positioning (Fictional) ---
  if (inst.type === 'patient_positioning') {
    if (action === 'set_position') {
      const pos = payload.position;
      if (!spec.positions.includes(pos)) throw Error(`Invalid patient position: ${pos}`);
      inst.steps.position = pos;
      inst.steps.applied = true;
      if (p) {
        p.equipment.supinePositioned = pos === 'supine' || pos === 'leg_elevation';
        if (!Array.isArray(p.appliedInterventions)) p.appliedInterventions = [];
        const effectKey = 'position_preload_support';
        const firstApply = !p.appliedInterventions.includes(effectKey);
        if (pos === 'supine' || pos === 'leg_elevation') {
          p.equipment.supinePositioned = true;
          if (firstApply && p.physiology) {
            p.appliedInterventions.push(effectKey);
            p.physiology.preload = Math.min(100, p.physiology.preload + 6);
            p.physiology.preloadDrift = Number((p.physiology.preloadDrift * 0.85).toFixed(4));
          }
        }
        recordFinding(p, 'patient_position', 'Patient Positioning', `Positioned ${pos.replaceAll('_', ' ')}`, who);
        recordLedger(state, 'documented', { id: 'patient_positioning', source: 'patient_positioning', detail: `Patient positioned ${pos.replaceAll('_', ' ')}`, actor: who, scene: inst.sceneId });
      }
      inst.clinicalEffects.push(`position:${pos}`);
      return finalizeProcedure(state, inst, `${who} positioned patient (${pos.replaceAll('_', ' ')}).`);
    }
    throw Error(`Unknown patient_positioning action: ${action}`);
  }

  throw Error(`Unhandled procedure type: ${inst.type}`);
}

function finalizeProcedure(state, inst, feedback) {
  inst.status = 'completed';
  inst.completedAt = Math.floor(state.clockSeconds);
  inst.rev++;
  delete state.procedures.active[inst.instanceId];
  state.procedures.history.push(inst);
  if (state.shiftState) {
    const tag = `${inst.sceneId || ''}:${inst.type}`;
    if (!state.shiftState.completedProcedures.includes(tag)) {
      state.shiftState.completedProcedures.push(tag);
    }
  }
  return { inst, completed: true, feedback };
}

export function interruptProcedure(state, { instanceId, role, emergency = false, reason = 'interrupted' }) {
  const inst = state.procedures.active[instanceId];
  if (!inst || inst.status !== 'in_progress') throw Error('No in-progress procedure to interrupt');
  const sharedEmergency = emergency && state.patient && state.patient.stability < 32;
  if (!sharedEmergency && role && inst.owner !== role && inst.type !== 'decon_cleanup') {
    throw Error(`Only ${roleLabel(inst.owner)} can pause this procedure (or use emergency interrupt)`);
  }
  inst.status = 'interrupted';
  inst.interruptedReason = reason;
  inst.rev++;
  return inst;
}

export function resumeProcedure(state, { instanceId, role }) {
  const inst = state.procedures.active[instanceId];
  if (!inst || inst.status !== 'interrupted') throw Error('No interrupted procedure to resume');
  if (inst.owner !== role && inst.type !== 'decon_cleanup') {
    throw Error(`Only ${roleLabel(inst.owner)} can resume this procedure`);
  }
  inst.status = 'in_progress';
  inst.rev++;
  return inst;
}

export function cancelProcedure(state, { instanceId, role }) {
  const inst = state.procedures.active[instanceId];
  if (!inst) throw Error('Procedure not found');
  if (inst.owner !== role && inst.type !== 'decon_cleanup') {
    throw Error(`Only ${roleLabel(inst.owner)} can cancel this procedure`);
  }
  inst.status = 'abandoned';
  inst.completedAt = Math.floor(state.clockSeconds);
  inst.rev++;
  delete state.procedures.active[instanceId];
  state.procedures.history.push(inst);
  return inst;
}
