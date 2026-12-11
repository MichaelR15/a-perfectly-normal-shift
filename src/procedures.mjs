// V0.7a Reusable Server-Authoritative Interactive Medical Procedure Engine
// All clinical rules, regions, and agents remain FICTIONAL PROTOTYPE DATA pending qualified German/Frankfurt review.

import {
  consumeSupplyIdempotent,
  controlMedicalDevice,
  performGranularCleanupStep
} from './inventory.mjs';
import { formulary, recordFinding, evaluateAndApplyTreatment } from './clinical.mjs';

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
  med_preparation: {
    id: 'med_preparation',
    label: 'Fictional Medication Prep & Cooperative Verification',
    category: 'treatment',
    exclusive: true,
    requiresPatient: true,
    requiresCooperativeVerify: true,
    description: 'Select fictional protocol agent from PAX bag, draw game-defined amount, label syringe, obtain partner verification, and authorise.'
  },
  bleeding_control: {
    id: 'bleeding_control',
    label: 'Haemorrhage Control & Pressure Dressing (Schematic)',
    category: 'trauma',
    exclusive: true,
    requiresPatient: true,
    requiredRegions: ['direct_pressure', 'dressing_pack', 'pressure_wrap'],
    regionLabels: {
      direct_pressure: 'Apply Direct Pressure',
      dressing_pack: 'Place Trauma Dressing',
      pressure_wrap: 'Secure Pressure Wrap'
    },
    description: 'Maintain direct pressure, select a trauma dressing from PAX Circulation, and secure the pressure wrap.'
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
    label: 'Kartsana Stretcher Transfer & Securement',
    category: 'movement',
    exclusive: true,
    requiresPatient: false,
    requiresCooperativeVerify: true,
    description: 'Deploy stretcher, coordinate lift with partner, raise side rails, latch belts, and dock in ambulance.'
  },
  decon_cleanup: {
    id: 'decon_cleanup',
    label: 'Granular Decontamination & Restock',
    category: 'cleanup',
    exclusive: false,
    requiresPatient: false,
    description: 'Independently clear contaminated PPE, uniforms, equipment, stretcher, and vehicle surfaces; restock PAX bags separately.'
  }
};

export function createProcedureState() {
  return {
    seq: 0,
    active: {}, // instanceId -> ProcedureInstance
    history: [] // completed / abandoned / failed authoritative records
  };
}

function roleLabel(r) {
  return r === 'liv' ? 'Liv' : 'Michael';
}

export function startProcedure(state, { type, role, sceneId }) {
  const spec = PROCEDURE_CATALOG[type];
  if (!spec) throw Error(`Unknown procedure type: ${type}`);
  if (spec.requiresPatient && !state.patient) throw Error('No active patient for this procedure');

  const ps = state.procedures;
  // Prevent simultaneous incompatible/duplicate exclusive procedures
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
    label: spec.label,
    sceneId,
    owner: role,
    status: 'in_progress', // 'in_progress' | 'interrupted' | 'completed' | 'abandoned' | 'failed'
    startedAt: Math.floor(state.clockSeconds),
    completedAt: null,
    rev: 1,
    steps: initStepsForType(type),
    verifiedBy: null,
    verifiedAt: null,
    equipmentUsed: [],
    consumablesUsed: [],
    clinicalEffects: [],
    errors: []
  };

  ps.active[instanceId] = inst;
  return inst;
}

function initStepsForType(type) {
  if (type === 'ecg_placement') {
    return { placed: { ra: false, la: false, rl: false, ll: false }, signalQuality: 'disconnected', cableConnected: false };
  }
  if (type === 'spo2_nibp_setup') {
    return { placed: { finger_sensor: false, upper_arm_cuff: false, hose_lock: false }, confirmed: false };
  }
  if (type === 'med_preparation') {
    return { agent: null, amount: null, route: null, drawn: false, labelled: false, verified: false, administered: false };
  }
  if (type === 'bleeding_control') {
    return { placed: { direct_pressure: false, dressing_pack: false, pressure_wrap: false } };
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
  return {};
}

export function stepProcedure(state, { instanceId, role, action, payload = {} }) {
  const inst = state.procedures.active[instanceId];
  if (!inst) throw Error('Procedure instance not found');
  if (inst.status === 'interrupted') throw Error('Procedure is interrupted; resume it first');
  if (inst.status !== 'in_progress') throw Error(`Procedure is already ${inst.status}`);

  const spec = PROCEDURE_CATALOG[inst.type];
  const inv = state.inventory;
  const p = state.patient;
  const who = roleLabel(role);

  // Cooperative verify can be done by the OTHER player; ordinary steps by owner (or either player for decon/movement)
  if (action === 'verify') {
    if (role === inst.owner) {
      inst.errors.push({ at: Math.floor(state.clockSeconds), detail: 'Independent verification must be performed by your partner' });
      throw Error('Independent cooperative verification must be performed by your partner');
    }
    if (inst.type === 'med_preparation') {
      if (!inst.steps.agent || !inst.steps.drawn || !inst.steps.labelled) {
        throw Error('Prepare and label the fictional syringe before partner verification');
      }
      inst.steps.verified = true;
      inst.verifiedBy = role;
      inst.verifiedAt = Math.floor(state.clockSeconds);
      inst.rev++;
      return { inst, completed: false, feedback: `${who} independently verified ${inst.steps.agent} (${inst.steps.amount} · ${inst.steps.route}).` };
    }
    if (inst.type === 'patient_movement') {
      if (!inst.steps.deployed) throw Error('Deploy stretcher before coordinated lift');
      inst.steps.partnerLifted = true;
      inst.verifiedBy = role;
      inst.verifiedAt = Math.floor(state.clockSeconds);
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'load', value: true, actor: role });
      inst.rev++;
      return { inst, completed: false, feedback: `${who} confirmed cooperative stretcher transfer.` };
    }
    inst.verifiedBy = role;
    inst.verifiedAt = Math.floor(state.clockSeconds);
    inst.rev++;
    return { inst, completed: false, feedback: `${who} verified ${inst.label}.` };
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
          refId: `${instanceId}_elec_${region}`
        });
        if (!c.duplicate) inst.consumablesUsed.push({ item: 'ecg_electrodes', qty: 1, region });
        inst.steps.placed[region] = true;
      }
      const placedCount = Object.values(inst.steps.placed).filter(Boolean).length;
      inst.steps.signalQuality = placedCount === 4 ? 'ready_to_connect' : 'partial_artefact';
      inst.rev++;
      return { inst, completed: false, feedback: `${who} placed schematic ECG lead ${region.toUpperCase()} (${placedCount}/4).` };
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
        if (!p.completed.includes('attach_ecg')) p.completed.push('attach_ecg');
        recordFinding(p, 'ecg_leads', '4-Lead ECG (Interactive)', 'All 4 schematic leads placed & Lead II trace live', who);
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
        p.equipment.nibpCuffApplied = true;
        if (!p.completed.includes('attach_spo2')) p.completed.push('attach_spo2');
        recordFinding(p, 'spo2_nibp', 'SpO₂ & NIBP Setup (Interactive)', 'Finger plethysmograph live & NIBP cuff locked to C3', who);
      }
      inst.clinicalEffects.push('spo2_connected', 'nibp_cuff_applied');
      return finalizeProcedure(state, inst, `${who} completed SpO₂ & NIBP sensor setup.`);
    }
    throw Error(`Unknown spo2_nibp_setup action: ${action}`);
  }

  // --- 3. Interactive Fictional Medication Preparation & Cooperative Verification ---
  if (inst.type === 'med_preparation') {
    if (action === 'select_agent') {
      const f = formulary.find(a => a.id === payload.agent);
      if (!f) throw Error('Unknown fictional protocol agent');
      inst.steps.agent = f.id;
      inst.steps.amount = payload.amount && f.amounts.includes(payload.amount) ? payload.amount : f.amount;
      inst.steps.route = payload.route && f.routeOptions.includes(payload.route) ? payload.route : f.route;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} selected ${f.label} (${inst.steps.amount} · ${inst.steps.route}).` };
    }
    if (action === 'draw_syringe') {
      if (!inst.steps.agent) throw Error('Select fictional agent first');
      const f = formulary.find(a => a.id === inst.steps.agent);
      if (payload.amount) {
        if (!f.amounts.includes(payload.amount)) throw Error('Invalid fictional amount');
        inst.steps.amount = payload.amount;
      }
      if (payload.route) {
        if (!f.routeOptions.includes(payload.route)) throw Error('Invalid fictional route');
        inst.steps.route = payload.route;
      }
      const vialKey = inst.steps.agent === 'support_b' ? 'sim_agent_b_vials' : 'sim_agent_a_vials';
      const c1 = consumeSupplyIdempotent(inv, { item: vialKey, qty: 1, actor: role, refId: `${instanceId}_vial` });
      const c2 = consumeSupplyIdempotent(inv, { item: 'syringes_fictional', qty: 1, actor: role, refId: `${instanceId}_syringe` });
      if (!c1.duplicate) inst.consumablesUsed.push({ item: vialKey, qty: 1 });
      if (!c2.duplicate) inst.consumablesUsed.push({ item: 'syringes_fictional', qty: 1 });
      inst.steps.drawn = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} drew ${inst.steps.amount} of ${f.label} into fictional syringe.` };
    }
    if (action === 'label_item') {
      if (!inst.steps.drawn) throw Error('Draw syringe before labelling');
      inst.steps.labelled = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} labelled syringe (${inst.steps.agent} · ${inst.steps.amount}). Ready for partner verification.` };
    }
    if (action === 'administer') {
      if (role !== 'liv') throw Error('Clinical lead (Liv) authorisation required to administer');
      if (!inst.steps.verified) throw Error('Independent partner verification required before administration');
      if (inst.steps.administered) throw Error('Medication already administered for this preparation');
      const cfg = { id: inst.steps.agent, amount: inst.steps.amount, route: inst.steps.route };
      const { f, entry } = evaluateAndApplyTreatment(p, cfg, role, inst.sceneId, {
        preparedBy: roleLabel(inst.owner),
        contraVerified: true,
        contraVerifiedBy: roleLabel(inst.verifiedBy)
      });
      inst.steps.administered = true;
      inst.clinicalEffects.push(`administered:${f.id}:${entry.appropriate ? 'appropriate' : 'adverse'}`);
      return finalizeProcedure(state, inst, `Liv administered ${f.label} (${cfg.amount} · ${cfg.route}, prepped by ${roleLabel(inst.owner)}, verified by ${roleLabel(inst.verifiedBy)}).`);
    }
    throw Error(`Unknown med_preparation action: ${action}`);
  }

  // --- 4. Interactive Haemorrhage Control ---
  if (inst.type === 'bleeding_control') {
    if (action === 'place_region') {
      const region = payload.region;
      if (!spec.requiredRegions.includes(region)) throw Error(`Invalid haemorrhage step: ${region}`);
      if (region === 'dressing_pack' && !inst.steps.placed.dressing_pack) {
        const c = consumeSupplyIdempotent(inv, { item: 'pressure_dressings', qty: 1, actor: role, refId: `${instanceId}_dressing` });
        if (!c.duplicate) inst.consumablesUsed.push({ item: 'pressure_dressings', qty: 1 });
      }
      inst.steps.placed[region] = true;
      inst.rev++;
      if (spec.requiredRegions.every(r => inst.steps.placed[r])) {
        if (p) {
          p.drift = Math.max(0.02, Number((p.drift * 0.65).toFixed(3)));
          recordFinding(p, 'haemorrhage_control', 'Haemorrhage Control (Interactive)', 'Direct pressure & trauma pressure dressing secured', who);
        }
        inst.clinicalEffects.push('bleeding_controlled');
        return finalizeProcedure(state, inst, `${who} secured trauma pressure dressing.`);
      }
      return { inst, completed: false, feedback: `${who} completed ${spec.regionLabels[region]}.` };
    }
    throw Error(`Unknown bleeding_control action: ${action}`);
  }

  // --- 5. Oxygen / Ventilator Setup ---
  if (inst.type === 'oxygen_ventilator_setup') {
    if (action === 'attach_mask') {
      controlMedicalDevice(inv, { deviceId: 'oxygen_unit', control: 'attach_mask', value: true, actor: role });
      inst.steps.maskAttached = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} attached fictional oxygen mask.` };
    }
    if (action === 'set_flow') {
      const lpm = Number(payload.flowLpm || 6);
      controlMedicalDevice(inv, { deviceId: 'oxygen_unit', control: 'flow', value: lpm, actor: role });
      inst.steps.flowLpm = lpm;
      inst.steps.confirmed = lpm > 0;
      inst.equipmentUsed.push('oxygen_unit');
      if (p) {
        p.physiology.oxygenation = Math.min(99, p.physiology.oxygenation + 2);
        recordFinding(p, 'oxygen_delivery', 'Oxygen Delivery (Fictional)', `Oxygen mask running at ${lpm} L/min`, who);
      }
      inst.clinicalEffects.push(`oxygen_flow_${lpm}`);
      return finalizeProcedure(state, inst, `${who} started fictional oxygen flow (${lpm} L/min).`);
    }
    throw Error(`Unknown oxygen_ventilator_setup action: ${action}`);
  }

  // --- 6. Interactive Kartsana Stretcher Movement ---
  if (inst.type === 'patient_movement') {
    if (action === 'deploy') {
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'deploy', value: true, actor: role });
      inst.steps.deployed = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} deployed Kartsana stretcher.` };
    }
    if (action === 'rails_belts') {
      if (!inst.steps.deployed) throw Error('Deploy stretcher first');
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'rails', value: true, actor: role });
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'belts', value: true, actor: role });
      inst.steps.railsUp = true;
      inst.steps.beltsLatched = true;
      inst.rev++;
      return { inst, completed: false, feedback: `${who} raised side rails and latched securement belts.` };
    }
    if (action === 'dock') {
      if (!inst.steps.partnerLifted) throw Error('Coordinate lift with partner before docking');
      if (!inst.steps.railsUp || !inst.steps.beltsLatched) throw Error('Raise rails and latch belts before docking');
      controlMedicalDevice(inv, { deviceId: 'kartsana_stretcher', control: 'dock', value: true, actor: role });
      inst.steps.docked = true;
      inst.equipmentUsed.push('kartsana_stretcher');
      if (p && !p.completed.includes('movement_plan')) p.completed.push('movement_plan');
      inst.clinicalEffects.push('stretcher_docked');
      return finalizeProcedure(state, inst, `${who} docked and secured Kartsana stretcher in F-RK 9202.`);
    }
    throw Error(`Unknown patient_movement action: ${action}`);
  }

  // --- 7. Granular Decontamination & Cleanup ---
  if (inst.type === 'decon_cleanup') {
    if (action === 'cleanup_step') {
      const res = performGranularCleanupStep(inv, { stepId: payload.stepId, role, clockSeconds: state.clockSeconds });
      inst.steps.stepsDone.push({ stepId: payload.stepId, role });
      inst.rev++;
      if (payload.stepId === 'confirm_readiness') {
        return finalizeProcedure(state, inst, `${who} confirmed vehicle decontamination & readiness.`);
      }
      return {
        inst,
        completed: false,
        feedback: `${who} completed ${payload.stepId} (remaining contaminated: ${res.remainingContamination.length}).`
      };
    }
    throw Error(`Unknown decon_cleanup action: ${action}`);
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

export function interruptProcedure(state, { instanceId, reason = 'interrupted' }) {
  const inst = state.procedures.active[instanceId];
  if (!inst || inst.status !== 'in_progress') throw Error('No in-progress procedure to interrupt');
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
