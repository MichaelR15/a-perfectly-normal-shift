// V0.7 Persistent Equipment Inventory, Accessibility Rules, Interactive PAX Bags, Device Simulation & Granular Contamination
import { patientLocation } from './incident_routes.mjs';

function bindDevice(device, context) {
  device.attachmentPatientId = context?.patientInstanceId || null;
  device.patientLocation = context?.patientLocation || null;
  delete device.legacyAttachmentUnattributed;
}

function supportsPatient(device, patient) {
  return Boolean(patient && device.attachmentPatientId === patient.patientInstanceId &&
    device.patientLocation === patientLocation(patient) && patientLocation(patient) !== 'receiving_staff' &&
    isLocationAccessible(device.location, { inVehicle: patientLocation(patient) === 'in_ambulance' }));
}

export function releasePatientEquipment(inv, patient, force = false) {
  let changed = false;
  for (const id of ['corpuls_c3', 'oxygen_unit', 'medumat', 'accuvac']) {
    const device = inv.devices[id];
    if (!device || !force && device.attachmentPatientId !== patient?.patientInstanceId) continue;
    changed ||= Boolean(device.maskAttached || device.connected || device.active || device.attachmentPatientId);
    if (device.maskAttached || device.catheterAttached) inv.contamination.used_supplies = true;
    if (id === 'oxygen_unit') { device.maskAttached = false; device.flowLpm = 0; }
    if (id === 'medumat') { device.connected = false; device.mode = 'standby'; }
    if (id === 'accuvac') { device.active = false; device.catheterAttached = false; }
    device.attachmentPatientId = null;
    device.patientLocation = null;
  }
  if (patient?.equipment) {
    changed ||= Boolean(patient.equipment.ecgConnected || patient.equipment.spo2Connected || patient.equipment.nibpCuffApplied);
    patient.equipment.ecgConnected = false;
    patient.equipment.spo2Connected = false;
    patient.equipment.nibpCuffApplied = false;
    patient.equipment.nibpCycle = null;
  }
  if (changed) inv.vehicleReadinessConfirmed = false;
  return changed;
}

export function trackPatientEquipment(inv, patient) {
  const location = patientLocation(patient);
  if (location === 'receiving_staff') releasePatientEquipment(inv, patient);
  for (const item of [...Object.values(inv.devices), ...Object.values(inv.bags)]) {
    if (['patient_side', 'carried', 'receiving_bay', 'receiving_area'].includes(item.location)) {
      item.crewLocation = location === 'receiving_staff' ? 'receiving_area' : location;
      if (item.attachmentPatientId === patient.patientInstanceId) item.patientLocation = location;
    }
  }
}

export function returnCrewEquipmentToRig(inv) {
  for (const item of [...Object.values(inv.devices), ...Object.values(inv.bags)]) {
    if (['patient_side', 'carried', 'receiving_bay', 'receiving_area'].includes(item.location)) {
      item.location = Object.hasOwn(inv.devices, item.id) ? 'ambulance_dock' : 'ambulance_rack';
      item.crewLocation = 'station';
    }
  }
}

function identifier(value) {
  if (typeof value !== 'string' || !value || value.length > 200 || ['__proto__', 'prototype', 'constructor'].includes(value)) throw Error('Invalid inventory identifier');
  return value;
}
const own = (object, id) => Object.hasOwn(object || {}, identifier(id)) ? object[id] : undefined;
function quantity(value) {
  if (!Number.isInteger(value) || value < 1 || value > 999) throw Error('Inventory quantity must be a positive integer');
  return value;
}
function booleanControl(value) {
  if (typeof value !== 'boolean') throw Error('Device control requires a boolean value');
  return value;
}
function numericControl(value, low, high) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < low || value > high) throw Error('Device setting is outside its simulation range');
  return value;
}

export const CONTAMINATION_SURFACES = [
  'michael_ppe',
  'liv_ppe',
  'michael_uniform',
  'liv_uniform',
  'corpuls_c3',
  'kartsana_stretcher',
  'vehicle_surfaces',
  'used_supplies'
];

export const CLEANUP_PROCEDURES = {
  remove_ppe: { label: 'Remove contaminated PPE', clearsRole: true },
  dispose_supplies: { label: 'Dispose of used consumables', clears: ['used_supplies'] },
  clean_equipment: { label: 'Disinfect Corpuls C3 & medical equipment', clears: ['corpuls_c3'], consumes: { item: 'disinfectant_wipes', qty: 1 } },
  clean_stretcher: { label: 'Disinfect Kartsana stretcher surfaces', clears: ['kartsana_stretcher'], consumes: { item: 'disinfectant_wipes', qty: 1 } },
  clean_vehicle: { label: 'Disinfect rear vehicle surfaces', clears: ['vehicle_surfaces'], consumes: { item: 'disinfectant_wipes', qty: 1 } },
  change_clothing: { label: 'Change contaminated uniform top', clearsRole: true, consumes: { item: 'spare_uniforms', qty: 1 } },
  replace_ppe: { label: 'Replace fresh PPE from locker', restocksPpe: true },
  restock_supplies: { label: 'Restock PAX bags from vehicle locker', restocksBags: true },
  confirm_readiness: { label: 'Confirm vehicle & kit readiness', checksReadiness: true }
};

export function createInventoryState() {
  return {
    devices: {
      corpuls_c3: {
        id: 'corpuls_c3',
        label: 'Corpuls C3 Monitor (Schematic)',
        location: 'ambulance_dock', // 'ambulance_dock' | 'carried' | 'patient_side'
        checked: false,
        batteryPct: 94,
        printerPaper: true
      },
      medumat: {
        id: 'medumat',
        label: 'MEDUMAT Ventilator (Fictional Prototype)',
        location: 'ambulance_dock',
        power: false,
        connected: false,
        mode: 'standby', // 'standby' | 'assisted_sim' | 'controlled_sim'
        ratePerMin: 12,
        tidalVolumeMl: 480,
        fio2Pct: 60,
        alarm: null
      },
      accuvac: {
        id: 'accuvac',
        label: 'ACCUVAC Suction Unit (Fictional Prototype)',
        location: 'ambulance_dock',
        power: false,
        active: false,
        vacuumLevel: 'medium', // 'low' | 'medium' | 'high'
        canisterPct: 0,
        catheterAttached: false
      },
      oxygen_unit: {
        id: 'oxygen_unit',
        label: 'Oxygen Supply Cylinder (Fictional Prototype)',
        location: 'ambulance_dock',
        cylinderPct: 92,
        flowLpm: 0,
        maskAttached: false
      },
      kartsana_stretcher: {
        id: 'kartsana_stretcher',
        label: 'Kartsana Stretcher',
        location: 'ambulance_dock',
        state: 'stowed', // 'stowed' | 'deployed' | 'loaded' | 'secured' | 'docked'
        railsUp: false,
        beltsLatched: false,
        coordinatedBy: []
      },
      stair_chair: {
        id: 'stair_chair',
        label: 'Stair Carry Chair',
        location: 'ambulance_dock',
        state: 'stowed', // 'stowed' | 'deployed' | 'in_use' | 'stowed_clean'
        coordinatedBy: []
      }
    },

    bags: {
      pax_circulation: {
        id: 'pax_circulation',
        label: 'PAX Circulation Pack (Red)',
        location: 'ambulance_rack', // 'ambulance_rack' | 'carried' | 'patient_side'
        open: false,
        compartments: {
          haemorrhage: {
            label: 'Haemorrhage Control',
            items: { pressure_dressings: 4, chest_seals: 2, tourniquets: 2 }
          },
          diagnostics: {
            label: 'Monitoring & Diagnostics',
            items: { ecg_electrodes: 8, spo2_wraps: 2, nitrile_gloves: 12 }
          },
          treatment_fictional: {
            label: 'Fictional Protocol Kit (Unvalidated)',
            items: { sim_agent_a_vials: 2, sim_agent_b_vials: 2, syringes_fictional: 4, saline_bags: 2 }
          }
        }
      },
      pax_airway: {
        id: 'pax_airway',
        label: 'PAX Airway Pack (Blue)',
        location: 'ambulance_rack',
        open: false,
        compartments: {
          oxygen_masks: {
            label: 'Oxygen Delivery',
            items: { oxygen_masks: 3, nasal_cannulae: 2 }
          },
          suction_airway: {
            label: 'Suction & Airway Adjuncts',
            items: { suction_catheters: 3, airway_adjuncts: 2 }
          }
        }
      },
      vehicle_locker: {
        id: 'vehicle_locker',
        label: 'F-RK 9202 Wall Stock Locker',
        location: 'ambulance_rack',
        open: false,
        compartments: {
          consumables: {
            label: 'Spare Consumables & Decon',
            items: {
              pressure_dressings: 6,
              chest_seals: 2,
              ecg_electrodes: 12,
              nitrile_gloves: 40,
              saline_bags: 4,
              sim_agent_a_vials: 2,
              sim_agent_b_vials: 2,
              syringes_fictional: 6,
              oxygen_masks: 3,
              suction_catheters: 3,
              disinfectant_wipes: 12,
              spare_uniforms: 4
            }
          }
        }
      }
    },

    contamination: {
      michael_ppe: false,
      liv_ppe: false,
      michael_uniform: false,
      liv_uniform: false,
      corpuls_c3: false,
      kartsana_stretcher: false,
      vehicle_surfaces: false,
      used_supplies: false
    },

    cleanupLog: [],
    consumedLedger: {},
    vehicleReadinessConfirmed: false
  };
}

// Item 5: Authoritative equipment accessibility based on environment!
// When crew is away from the ambulance (residential flat / courtyard), items still on ambulance_rack/ambulance_dock are NOT accessible until retrieved!
export function isLocationAccessible(itemLocation, envContext = {}) {
  if (envContext?.inVehicle === true || envContext?.atStation === true || envContext?.allowAmbulanceAccess === true) {
    return true;
  }
  return itemLocation === 'carried' || itemLocation === 'patient_side';
}

export function getAccessibleBags(inv, envContext = {}) {
  return Object.values(inv.bags).filter(bag => isLocationAccessible(bag.location, envContext));
}

export function findBagItem(inv, itemKey, preferredBags = ['pax_circulation', 'pax_airway', 'vehicle_locker'], envContext = {}) {
  identifier(itemKey);
  if (!Array.isArray(preferredBags) || preferredBags.length > 8) throw Error('Invalid preferred equipment bags');
  let foundInaccessible = false;
  for (const bagId of preferredBags) {
    const bag = own(inv.bags, bagId);
    if (!bag) continue;
    const accessible = isLocationAccessible(bag.location, envContext);
    for (const [compId, comp] of Object.entries(bag.compartments)) {
      if ((own(comp.items, itemKey) ?? 0) > 0) {
        if (accessible) {
          return { bagId, compId, count: comp.items[itemKey], accessible: true };
        }
        foundInaccessible = true;
      }
    }
  }
  return foundInaccessible ? { accessible: false, inAmbulanceOnly: true } : null;
}

export function moveEquipmentLocation(inv, equipmentId, targetLocation, actor, envContext = {}) {
  const validLocs = ['ambulance_dock', 'ambulance_rack', 'carried', 'patient_side'];
  if (!validLocs.includes(targetLocation)) throw Error('Invalid equipment location');
  const equipment = own(inv.devices, equipmentId) || own(inv.bags, equipmentId);
  if (!equipment) throw Error(`Unknown equipment: ${equipmentId}`);
  if (!isLocationAccessible(equipment.location, envContext)) throw Error('Equipment is in the ambulance — retrieve it before moving it');
  if (['ambulance_dock', 'ambulance_rack'].includes(targetLocation) && !isLocationAccessible(targetLocation, envContext)) throw Error('Return to the ambulance before stowing equipment');
  if (own(inv.devices, equipmentId)) {
    inv.devices[equipmentId].location = targetLocation;
    return { id: equipmentId, location: targetLocation, actor };
  }
  if (own(inv.bags, equipmentId)) {
    if (equipmentId === 'vehicle_locker') throw Error('Wall stock locker is fixed to the ambulance');
    inv.bags[equipmentId].location = targetLocation;
    return { id: equipmentId, location: targetLocation, actor };
  }
  throw Error(`Unknown equipment: ${equipmentId}`);
}

export function transferBagItem(inv, { fromBag, fromComp, toBag, toComp, item, qty = 1, actor, envContext = {} }) {
  identifier(item);
  const amount = quantity(qty);
  if (!['michael', 'liv'].includes(actor)) throw Error('Unknown inventory actor');
  const srcBagObj = own(inv.bags, fromBag);
  const dstBagObj = own(inv.bags, toBag);
  if (!srcBagObj || !dstBagObj) throw Error('Invalid bag');
  if (!isLocationAccessible(srcBagObj.location, envContext) || !isLocationAccessible(dstBagObj.location, envContext)) {
    throw Error('Cannot transfer supplies from an inaccessible bag left in the ambulance — retrieve equipment first');
  }
  const src = own(srcBagObj.compartments, fromComp);
  const dst = own(dstBagObj.compartments, toComp);
  if (!src || !dst) throw Error('Invalid compartment');
  const avail = own(src.items, item) ?? 0;
  if (avail < amount) throw Error(`Insufficient ${item} in ${fromBag}`);
  src.items[item] = avail - amount;
  dst.items[item] = (dst.items[item] ?? 0) + amount;
  inv.vehicleReadinessConfirmed = false;
  return { fromBag, toBag, item, qty: amount, actor };
}

export function consumeSupplyIdempotent(inv, { item, qty = 1, actor, refId, preferredBags, envContext = {} }) {
  identifier(item);const amount = quantity(qty);
  if (!['michael', 'liv'].includes(actor)) throw Error('Unknown inventory actor');
  const previous = refId === undefined ? null : own(inv.consumedLedger, refId);
  if (previous) {
    if (previous.item !== item || previous.qty !== amount || previous.actor !== actor) throw Error('Supply receipt belongs to a different consumption');
    return { duplicate: true, ...previous };
  }
  const found = findBagItem(inv, item, preferredBags, envContext);
  if (found && found.inAmbulanceOnly) {
    throw Error(`${item.replaceAll('_', ' ')} is in the ambulance — retrieve the bag first`);
  }
  if (!found || found.count < amount) {
    throw Error(`Supply unavailable: ${item}`);
  }
  inv.bags[found.bagId].compartments[found.compId].items[item] -= amount;
  inv.vehicleReadinessConfirmed = false;
  const record = { item, qty: amount, bagId: found.bagId, compId: found.compId, actor };
  if (refId) inv.consumedLedger[refId] = record;
  return { duplicate: false, ...record };
}

export function controlMedicalDevice(inv, { deviceId, control, value, actor, envContext = {} }) {
  const dev = own(inv.devices, deviceId);
  if (!dev) throw Error(`Unknown device: ${deviceId}`);
  if (!['michael', 'liv'].includes(actor)) throw Error('Unknown device operator');
  identifier(control);
  const deploying = ['kartsana_stretcher', 'stair_chair'].includes(deviceId) && control === 'deploy';
  if (!deploying && !isLocationAccessible(dev.location, envContext)) throw Error('Device is in the ambulance — retrieve it before operating it');
  if (['power', 'connect', 'suction_active', 'attach_catheter', 'attach_mask', 'deploy', 'load', 'rails', 'belts', 'dock', 'coordinate', 'stow'].includes(control)) booleanControl(value);
  if (['attach_catheter', 'attach_mask', 'deploy', 'load', 'dock', 'coordinate', 'stow'].includes(control) && value !== true) throw Error('Confirm the selected device action');

  if (deviceId === 'accuvac') {
    if (control === 'power') {
      dev.power = value;
      if (!dev.power) dev.active = false;
    } else if (control === 'attach_catheter') {
      if (!dev.catheterAttached || (envContext.patientInstanceId || null) !== dev.attachmentPatientId) {
        const use = (dev.attachmentSeq || 0) + 1;
        consumeSupplyIdempotent(inv, { item: 'suction_catheters', qty: 1, actor, refId: `accuvac_cath_${use}`, envContext });
        dev.attachmentSeq = use;
        dev.catheterAttached = true;
        bindDevice(dev, envContext);
      }
    } else if (control === 'vacuum_level') {
      if (!['low', 'medium', 'high'].includes(value)) throw Error('Invalid vacuum level');
      dev.vacuumLevel = value;
    } else if (control === 'suction_active') {
      if (!dev.power || !dev.catheterAttached) throw Error('Power on ACCUVAC and attach suction catheter first');
      if (value && envContext.patientInstanceId && dev.attachmentPatientId !== envContext.patientInstanceId) throw Error('Connect the simulated catheter for this patient first');
      dev.active = value;
    } else {
      throw Error('Unknown ACCUVAC control');
    }
    return dev;
  }

  if (deviceId === 'medumat') {
    if (control === 'power') {
      dev.power = value;
      if (!dev.power) {
        dev.mode = 'standby';
        dev.connected = false;
      }
    } else if (control === 'mode') {
      if (!dev.power) throw Error('Power on MEDUMAT first');
      if (!['standby', 'assisted_sim', 'controlled_sim'].includes(value)) throw Error('Invalid MEDUMAT mode');
      dev.mode = value;
    } else if (control === 'rate') {
      dev.ratePerMin = numericControl(value, 8, 24);
    } else if (control === 'volume') {
      dev.tidalVolumeMl = numericControl(value, 300, 700);
    } else if (control === 'connect') {
      if (!dev.power) throw Error('Power on MEDUMAT before connecting');
      dev.connected = value;
      if (value) bindDevice(dev, envContext);
      else { dev.attachmentPatientId = null; dev.patientLocation = null; }
    } else {
      throw Error('Unknown MEDUMAT control');
    }
    return dev;
  }

  if (deviceId === 'oxygen_unit') {
    if (control === 'attach_mask') {
      if (!dev.maskAttached || (envContext.patientInstanceId || null) !== dev.attachmentPatientId) {
        const use = (dev.attachmentSeq || 0) + 1;
        consumeSupplyIdempotent(inv, { item: 'oxygen_masks', qty: 1, actor, refId: `o2_mask_${use}`, envContext });
        dev.attachmentSeq = use;
        dev.maskAttached = true;
        bindDevice(dev, envContext);
      }
    } else if (control === 'flow') {
      const lpm = numericControl(value, 0, 15);
      if (lpm > 0 && !dev.maskAttached) throw Error('Attach oxygen mask before opening flow');
      if (lpm > 0 && envContext.patientInstanceId && dev.attachmentPatientId !== envContext.patientInstanceId) throw Error('Fit the simulated mask for this patient before opening flow');
      if (lpm > 0 && dev.cylinderPct <= 0) throw Error('Oxygen cylinder depleted');
      dev.flowLpm = lpm;
    } else {
      throw Error('Unknown oxygen control');
    }
    return dev;
  }

  if (deviceId === 'kartsana_stretcher') {
    if (control === 'deploy') {
      if (dev.state === 'deployed') return dev;
      if (['loaded', 'secured', 'docked'].includes(dev.state)) throw Error('Finish the current stretcher transfer before redeploying');
      dev.state = 'deployed';
      dev.location = 'patient_side';
      dev.coordinatedBy = [];
    } else if (control === 'load') {
      if (dev.state !== 'deployed' && dev.state !== 'loaded') throw Error('Deploy stretcher before loading patient');
      dev.state = 'loaded';
      if (!dev.coordinatedBy.includes(actor)) dev.coordinatedBy.push(actor);
    } else if (control === 'rails') {
      dev.railsUp = value;
    } else if (control === 'belts') {
      dev.beltsLatched = value;
      if (dev.railsUp && dev.beltsLatched && dev.state === 'loaded') dev.state = 'secured';
    } else if (control === 'dock') {
      // Item 8: Direct stretcher control cannot bypass cooperative movement!
      if (dev.coordinatedBy.length < 2) {
        throw Error('Cooperative lift by both crew members required before docking stretcher');
      }
      if (!dev.railsUp || !dev.beltsLatched) throw Error('Raise side rails and latch belts before docking stretcher');
      dev.state = 'docked';
      dev.location = 'ambulance_dock';
    } else {
      throw Error('Unknown Kartsana stretcher control');
    }
    return dev;
  }

  if (deviceId === 'stair_chair') {
    if (control === 'deploy') {
      if (['deployed', 'in_use'].includes(dev.state)) return dev;
      dev.state = 'deployed';
      dev.location = 'patient_side';
      dev.coordinatedBy = [];
    } else if (control === 'coordinate') {
      if (!['deployed', 'in_use'].includes(dev.state)) throw Error('Deploy the chair before confirming the carry');
      if (!dev.coordinatedBy.includes(actor)) dev.coordinatedBy.push(actor);
      dev.state = dev.coordinatedBy.length === 2 ? 'in_use' : 'deployed';
    } else if (control === 'stow') {
      dev.state = 'stowed_clean';
      dev.location = 'ambulance_dock';
    } else {
      throw Error('Unknown stair chair control');
    }
    return dev;
  }

  throw Error(`Device ${deviceId} has no direct controls here`);
}

// Item 11: Ongoing time-based device supply consumption & bounded physiological support (no toggle-spam!)
export function stepDeviceSimulation(inv, patient, dt) {
  if (!inv?.devices || dt <= 0) return;
  const oxy = inv.devices.oxygen_unit;
  if (oxy && oxy.maskAttached && oxy.flowLpm > 0 && oxy.cylinderPct > 0) {
    const drain = (oxy.flowLpm / 15) * 0.28 * dt;
    oxy.cylinderPct = Math.max(0, Number((oxy.cylinderPct - drain).toFixed(2)));
    if (oxy.cylinderPct <= 0) {
      oxy.flowLpm = 0;
    } else if (supportsPatient(oxy, patient) && patient.physiology) {
      // Bounded gradual oxygenation support during active flow (prevents toggle-spam!)
      patient.physiology.oxygenation = Math.min(99, patient.physiology.oxygenation + 0.12 * dt);
    }
  }
  const med = inv.devices.medumat;
  if (med && med.power && med.connected && med.mode !== 'standby') {
    if (oxy && oxy.cylinderPct > 0) {
      oxy.cylinderPct = Math.max(0, Number((oxy.cylinderPct - 0.18 * dt).toFixed(2)));
    }
    if (oxy?.cylinderPct > 0 && supportsPatient(med, patient) && patient.physiology) {
      patient.physiology.oxygenation = Math.min(99, patient.physiology.oxygenation + 0.15 * dt);
    }
  }
  const acc = inv.devices.accuvac;
  if (acc && acc.power && acc.active) {
    acc.canisterPct = Math.min(100, Number((acc.canisterPct + 0.8 * dt).toFixed(1)));
    if (acc.canisterPct >= 100) acc.active = false;
  }
}

// Fictional initial kit targets, not real-world readiness requirements.
const STOCK_TARGETS = Object.entries(createInventoryState().bags).filter(([id]) => id !== 'vehicle_locker')
  .flatMap(([bagId, bag]) => Object.entries(bag.compartments).flatMap(([compId, comp]) =>
    Object.entries(comp.items).map(([item, target]) => ({bagId, compId, item, target}))));

export function inventoryStockGaps(inv) {
  return STOCK_TARGETS.flatMap(spec => {
    const count = inv.bags[spec.bagId]?.compartments[spec.compId]?.items[spec.item] ?? 0;
    return count < spec.target ? [{...spec, count, missing: spec.target - count}] : [];
  });
}

export function performGranularCleanupStep(inv, { stepId, role, clockSeconds = 0, sceneId = null, envContext = {} }) {
  const spec = own(CLEANUP_PROCEDURES, stepId);
  if (!spec) throw Error(`Unknown cleanup step: ${stepId}`);
  if (!['michael', 'liv'].includes(role)) throw Error('Unknown cleanup actor');
  const cleared = [], moved = [];
  const keys = stepId === 'remove_ppe' ? [role + '_ppe'] : stepId === 'change_clothing' ? [role + '_uniform'] : spec.clears || [];
  const dirty = keys.filter(key => inv.contamination[key]);
  if (keys.length && !dirty.length) return {stepId, role, cleared, duplicate:true, complete:true, shortages:[], remainingContamination:getContaminatedSurfaces(inv)};
  if (spec.consumes) {
    consumeSupplyIdempotent(inv, {item:spec.consumes.item, qty:spec.consumes.qty, actor:role,
      refId:`cleanup_${stepId}_${role}_${inv.cleanupLog.length}`, preferredBags:['vehicle_locker','pax_circulation'], envContext});
  }
  for (const key of dirty) { inv.contamination[key] = false; cleared.push(key); }
  let shortages = [];
  if (spec.restocksPpe || spec.restocksBags) {
    if (!isLocationAccessible(inv.bags.vehicle_locker.location, envContext)) throw Error('Return to the ambulance stock locker before restocking');
    const locker = inv.bags.vehicle_locker.compartments.consumables.items;
    const requested = inventoryStockGaps(inv).filter(gap => !spec.restocksPpe || gap.item === 'nitrile_gloves');
    for (const gap of requested) {
      const give = Math.min(gap.missing, own(locker, gap.item) ?? 0);
      if (give > 0) {
        locker[gap.item] -= give;
        inv.bags[gap.bagId].compartments[gap.compId].items[gap.item] += give;
        moved.push({item:gap.item, qty:give, toBag:gap.bagId});
      }
    }
    shortages = inventoryStockGaps(inv).filter(gap => !spec.restocksPpe || gap.item === 'nitrile_gloves');
    inv.stockIssues = inventoryStockGaps(inv);
    if (moved.length || shortages.length) inv.vehicleReadinessConfirmed = false;
  }
  if (spec.checksReadiness) {
    if (!isLocationAccessible(inv.bags.vehicle_locker.location, envContext)) throw Error('Return to the ambulance before confirming rig readiness');
    const stillDirty = getContaminatedSurfaces(inv);
    if (stillDirty.length) throw Error(`Cannot confirm readiness while contaminated: ${stillDirty.join(', ')}`);
    const gaps = inventoryStockGaps(inv);
    if (gaps.length) throw Error('Fictional kit stock remains incomplete: ' + gaps.map(gap => `${gap.item} short ${gap.missing}`).join(', '));
    inv.vehicleReadinessConfirmed = true;
    inv.stockIssues = [];
  }
  const complete = shortages.length === 0;
  const duplicate = !cleared.length && !moved.length && inv.cleanupLog.at(-1)?.stepId === stepId && inv.cleanupLog.at(-1)?.role === role && inv.cleanupLog.at(-1)?.sceneId === sceneId && inv.cleanupLog.at(-1)?.complete === complete;
  if (!duplicate) inv.cleanupLog.push({stepId, role, sceneId, cleared, moved, complete, shortages, at:Math.floor(clockSeconds)});
  return {stepId, role, cleared, moved, complete, shortages, duplicate, remainingContamination:getContaminatedSurfaces(inv)};
}

export function getContaminatedSurfaces(inv) {
  return Object.entries(inv.contamination || {})
    .filter(([, v]) => Boolean(v))
    .map(([k]) => k);
}

export function setTraumaContamination(inv) {
  for (const k of CONTAMINATION_SURFACES) {
    inv.contamination[k] = true;
  }
  inv.vehicleReadinessConfirmed = false;
}
