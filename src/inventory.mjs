// V0.7a Persistent Equipment Inventory, Interactive PAX Bags, Device Controls & Granular Contamination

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

    // Authoritative granular contamination map (each surface is independent!)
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
    consumedLedger: {}, // refId -> { item, qty, actor, at } for strict idempotency
    vehicleReadinessConfirmed: false
  };
}

export function getTotalBagItemCount(inv, itemKey) {
  let total = 0;
  for (const bag of Object.values(inv.bags)) {
    for (const comp of Object.values(bag.compartments)) {
      if (typeof comp.items[itemKey] === 'number') total += comp.items[itemKey];
    }
  }
  return total;
}

export function findBagItem(inv, itemKey, preferredBags = ['pax_circulation', 'pax_airway', 'vehicle_locker']) {
  for (const bagId of preferredBags) {
    const bag = inv.bags[bagId];
    if (!bag) continue;
    for (const [compId, comp] of Object.entries(bag.compartments)) {
      if ((comp.items[itemKey] ?? 0) > 0) {
        return { bagId, compId, count: comp.items[itemKey] };
      }
    }
  }
  return null;
}

export function moveEquipmentLocation(inv, equipmentId, targetLocation, actor) {
  const validLocs = ['ambulance_dock', 'ambulance_rack', 'carried', 'patient_side'];
  if (!validLocs.includes(targetLocation)) throw Error('Invalid equipment location');
  if (inv.devices[equipmentId]) {
    inv.devices[equipmentId].location = targetLocation;
    return { id: equipmentId, location: targetLocation, actor };
  }
  if (inv.bags[equipmentId]) {
    if (equipmentId === 'vehicle_locker') throw Error('Wall stock locker is fixed to the ambulance');
    inv.bags[equipmentId].location = targetLocation;
    return { id: equipmentId, location: targetLocation, actor };
  }
  throw Error(`Unknown equipment: ${equipmentId}`);
}

export function transferBagItem(inv, { fromBag, fromComp, toBag, toComp, item, qty = 1, actor }) {
  const src = inv.bags[fromBag]?.compartments?.[fromComp];
  const dst = inv.bags[toBag]?.compartments?.[toComp];
  if (!src || !dst) throw Error('Invalid bag or compartment');
  const amount = Math.max(1, Math.floor(Number(qty) || 1));
  const avail = src.items[item] ?? 0;
  if (avail < amount) throw Error(`Insufficient ${item} in ${fromBag}`);
  src.items[item] = avail - amount;
  dst.items[item] = (dst.items[item] ?? 0) + amount;
  return { fromBag, toBag, item, qty: amount, actor };
}

export function consumeSupplyIdempotent(inv, { item, qty = 1, actor, refId, preferredBags }) {
  if (refId && inv.consumedLedger[refId]) {
    return { duplicate: true, ...inv.consumedLedger[refId] };
  }
  const amount = Math.max(1, Math.floor(Number(qty) || 1));
  const found = findBagItem(inv, item, preferredBags);
  if (!found || found.count < amount) {
    throw Error(`Supply unavailable: ${item}`);
  }
  inv.bags[found.bagId].compartments[found.compId].items[item] -= amount;
  const record = { item, qty: amount, bagId: found.bagId, compId: found.compId, actor };
  if (refId) inv.consumedLedger[refId] = record;
  return { duplicate: false, ...record };
}

export function controlMedicalDevice(inv, { deviceId, control, value, actor }) {
  const dev = inv.devices[deviceId];
  if (!dev) throw Error(`Unknown device: ${deviceId}`);

  if (deviceId === 'accuvac') {
    if (control === 'power') {
      dev.power = Boolean(value);
      if (!dev.power) dev.active = false;
    } else if (control === 'attach_catheter') {
      if (!dev.catheterAttached) {
        consumeSupplyIdempotent(inv, { item: 'suction_catheters', qty: 1, actor, refId: `accuvac_cath_${Date.now()}` });
        dev.catheterAttached = true;
      }
    } else if (control === 'vacuum_level') {
      if (!['low', 'medium', 'high'].includes(value)) throw Error('Invalid vacuum level');
      dev.vacuumLevel = value;
    } else if (control === 'suction_active') {
      if (!dev.power || !dev.catheterAttached) throw Error('Power on ACCUVAC and attach suction catheter first');
      dev.active = Boolean(value);
      if (dev.active) dev.canisterPct = Math.min(100, dev.canisterPct + 12);
    } else {
      throw Error('Unknown ACCUVAC control');
    }
    return dev;
  }

  if (deviceId === 'medumat') {
    if (control === 'power') {
      dev.power = Boolean(value);
      if (!dev.power) {
        dev.mode = 'standby';
        dev.connected = false;
      }
    } else if (control === 'mode') {
      if (!dev.power) throw Error('Power on MEDUMAT first');
      if (!['standby', 'assisted_sim', 'controlled_sim'].includes(value)) throw Error('Invalid MEDUMAT mode');
      dev.mode = value;
    } else if (control === 'rate') {
      const r = Math.max(8, Math.min(24, Number(value) || 12));
      dev.ratePerMin = r;
    } else if (control === 'volume') {
      const v = Math.max(300, Math.min(700, Number(value) || 480));
      dev.tidalVolumeMl = v;
    } else if (control === 'connect') {
      if (!dev.power) throw Error('Power on MEDUMAT before connecting');
      dev.connected = Boolean(value);
    } else {
      throw Error('Unknown MEDUMAT control');
    }
    return dev;
  }

  if (deviceId === 'oxygen_unit') {
    if (control === 'attach_mask') {
      if (!dev.maskAttached) {
        consumeSupplyIdempotent(inv, { item: 'oxygen_masks', qty: 1, actor, refId: `o2_mask_${Date.now()}` });
        dev.maskAttached = true;
      }
    } else if (control === 'flow') {
      const lpm = Math.max(0, Math.min(15, Number(value) || 0));
      if (lpm > 0 && !dev.maskAttached) throw Error('Attach oxygen mask before opening flow');
      dev.flowLpm = lpm;
      if (lpm > 0) dev.cylinderPct = Math.max(0, Number((dev.cylinderPct - 1.5).toFixed(1)));
    } else {
      throw Error('Unknown oxygen control');
    }
    return dev;
  }

  if (deviceId === 'kartsana_stretcher') {
    if (control === 'deploy') {
      dev.state = 'deployed';
      dev.location = 'patient_side';
    } else if (control === 'load') {
      if (dev.state !== 'deployed' && dev.state !== 'loaded') throw Error('Deploy stretcher before loading patient');
      dev.state = 'loaded';
      if (!dev.coordinatedBy.includes(actor)) dev.coordinatedBy.push(actor);
    } else if (control === 'rails') {
      dev.railsUp = Boolean(value);
    } else if (control === 'belts') {
      dev.beltsLatched = Boolean(value);
      if (dev.railsUp && dev.beltsLatched && dev.state === 'loaded') dev.state = 'secured';
    } else if (control === 'dock') {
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
      dev.state = 'deployed';
      dev.location = 'patient_side';
    } else if (control === 'coordinate') {
      if (!dev.coordinatedBy.includes(actor)) dev.coordinatedBy.push(actor);
      dev.state = 'in_use';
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

export function performGranularCleanupStep(inv, { stepId, role, clockSeconds = 0 }) {
  const spec = CLEANUP_PROCEDURES[stepId];
  if (!spec) throw Error(`Unknown cleanup step: ${stepId}`);

  if (spec.consumes) {
    consumeSupplyIdempotent(inv, {
      item: spec.consumes.item,
      qty: spec.consumes.qty,
      actor: role,
      refId: `cleanup_${stepId}_${role}_${Math.floor(clockSeconds)}`,
      preferredBags: ['vehicle_locker', 'pax_circulation']
    });
  }

  const cleared = [];
  if (stepId === 'remove_ppe') {
    const key = role === 'liv' ? 'liv_ppe' : 'michael_ppe';
    inv.contamination[key] = false;
    cleared.push(key);
  } else if (stepId === 'change_clothing') {
    const key = role === 'liv' ? 'liv_uniform' : 'michael_uniform';
    inv.contamination[key] = false;
    cleared.push(key);
  } else if (spec.clears) {
    for (const k of spec.clears) {
      inv.contamination[k] = false;
      cleared.push(k);
    }
  } else if (spec.restocksPpe) {
    // Replaces personal PPE from locker without clearing surface contamination!
    const locker = inv.bags.vehicle_locker.compartments.consumables.items;
    if ((locker.nitrile_gloves ?? 0) >= 2) {
      locker.nitrile_gloves -= 2;
      inv.bags.pax_circulation.compartments.diagnostics.items.nitrile_gloves += 2;
    }
  } else if (spec.restocksBags) {
    // Restocks consumables ONLY — NEVER clears surface contamination!
    const locker = inv.bags.vehicle_locker.compartments.consumables.items;
    const circH = inv.bags.pax_circulation.compartments.haemorrhage.items;
    const circT = inv.bags.pax_circulation.compartments.treatment_fictional.items;
    const take = (key, dst, target) => {
      const need = Math.max(0, target - (dst[key] ?? 0));
      const give = Math.min(need, locker[key] ?? 0);
      if (give > 0) {
        locker[key] -= give;
        dst[key] = (dst[key] ?? 0) + give;
      }
    };
    take('pressure_dressings', circH, 4);
    take('chest_seals', circH, 2);
    take('saline_bags', circT, 2);
    take('sim_agent_a_vials', circT, 2);
    take('sim_agent_b_vials', circT, 2);
    take('syringes_fictional', circT, 4);
  } else if (spec.checksReadiness) {
    const stillDirty = Object.entries(inv.contamination).filter(([, v]) => v).map(([k]) => k);
    if (stillDirty.length > 0) {
      throw Error(`Cannot confirm readiness while contaminated: ${stillDirty.join(', ')}`);
    }
    inv.vehicleReadinessConfirmed = true;
  }

  inv.cleanupLog.push({ stepId, role, cleared, at: Math.floor(clockSeconds) });
  return { stepId, role, cleared, remainingContamination: getContaminatedSurfaces(inv) };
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
