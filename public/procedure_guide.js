export const procedureNames = {
  equipment_inspection: 'Check the ambulance kit',
  ecg_placement: 'Fit ECG leads',
  spo2_nibp_setup: 'Fit finger sensor and cuff',
  physical_assessment: 'Examine the patient',
  patient_positioning: 'Help the patient change position',
  med_preparation: 'Prepare a simulated treatment',
  bleeding_control: 'Control bleeding',
  oxygen_ventilator_setup: 'Set up the simulated oxygen mask',
  patient_movement: 'Move the stretcher together',
  decon_cleanup: 'Clean and restock the rig'
};

const crewName = role => role === 'liv' ? 'Liv' : 'Michael';
const otherRole = role => role === 'liv' ? 'michael' : 'liv';
const step = (label, action, fields = {}) => ({ label, action, fields });
const next = (title, detail, actions = [], extra = {}) => ({ title, detail, actions, ...extra });
const wait = (role, activity) => next(`Waiting for ${crewName(role)}`, activity);
const progress = (map, labels) => Object.keys(map).map(key => `${labels[key] ?? key} · ${map[key] ? 'Done' : 'To do'}`);

function setup(inst, labels, doneLabel, detail) {
  const remaining = Object.keys(labels).filter(key => !inst.steps.placed[key]);
  const upcoming = remaining[0];
  return next(upcoming ? labels[upcoming] : doneLabel, detail,
    [upcoming ? step(labels[upcoming], 'place_region', { region: upcoming }) : step(doneLabel, 'confirm_connection')],
    {
      records: progress(inst.steps.placed, labels),
      extras: inst.type === 'ecg_placement' ? Object.keys(labels).filter(key => inst.steps.placed[key])
        .map(key => step(`Reset ${key.toUpperCase()} lead`, 'remove_region', { region: key })) : []
    });
}

export const cleanupSteps = [
  ['remove_ppe', 'Remove my used PPE', role => `${role}_ppe`],
  ['change_clothing', 'Change my uniform', role => `${role}_uniform`],
  ['dispose_supplies', 'Dispose of used supplies', () => 'used_supplies'],
  ['clean_equipment', 'Clean the monitor', () => 'corpuls_c3'],
  ['clean_stretcher', 'Clean the stretcher', () => 'kartsana_stretcher'],
  ['clean_vehicle', 'Clean ambulance surfaces', () => 'vehicle_surfaces'],
  ['replace_ppe', 'Replace PPE'],
  ['restock_supplies', 'Restock equipment bags'],
  ['confirm_readiness', 'Confirm the rig is ready']
];

export function cleanupGuide(s, done = []) {
  const surfaces = s.inventory?.contamination ?? {};
  const dirty = cleanupSteps.filter(([, , key]) => key && surfaces[key(s.role)]);
  const partner = cleanupSteps.slice(0, 2).filter(([, , key]) => surfaces[key(otherRole(s.role))]);
  const supplies = cleanupSteps.slice(6, 8).filter(([id]) => !done.some(entry => entry.stepId === id && entry.complete !== false));
  const controls = dirty.length ? dirty : supplies.length ? supplies : !partner.length ? cleanupSteps.slice(-1) : [];
  return { controls, dirty, partner };
}

export function guideProcedure(inst, s) {
  const st = inst.steps;
  const owner = inst.owner === s.role;
  const role = crewName(inst.owner);
  const partner = otherRole(inst.owner);
  if (inst.status === 'interrupted') return next('Task paused', owner ? 'Resume when you are ready.' : `${role} can resume this task.`);
  if (inst.type === 'patient_movement') {
    const receiving = st.direction === 'unload';
    if (!(receiving ? st.prepared : st.deployed)) {
      return owner ? next(receiving ? 'Prepare to unload' : 'Deploy the stretcher',
        receiving ? 'Check that the route out of the ambulance is clear.' : 'Set up the stretcher before asking your partner to help.',
        [receiving ? step('Prepare to unload', 'prepare_unload') : step('Deploy stretcher', 'deploy')])
        : wait(inst.owner, receiving ? 'Your partner is preparing the stretcher for unloading.' : 'Your partner is setting up the stretcher.');
    }
    if (!st.partnerLifted) {
      return owner ? wait(partner, 'Your partner needs to confirm they are ready to help.')
        : next('Help your partner', 'Confirm your side before the stretcher moves.', [{ label: receiving ? 'Confirm unload' : 'Confirm lift', verify: true }]);
    }
    if (!owner) return wait(inst.owner, receiving ? 'Your partner is leading the move into receiving.' : 'Your partner is securing the stretcher.');
    if (receiving) {
      if (!st.unloaded) return next('Unload into the bay', 'Both crew members have confirmed.', [step('Unload to bay', 'unload')]);
      if (!st.moved) return next('Move into receiving', 'Take the stretcher from the bay to the receiving area.', [step('Move into receiving', 'move_to_receiving')]);
      return next('Transfer to receiving staff', 'Clinical handover opens after the transfer.', [step('Transfer to staff', 'transfer_to_staff')]);
    }
    if (!st.railsUp || !st.beltsLatched) return next('Secure the stretcher', 'The cooperative lift is complete.', [step('Secure rails and belts', 'rails_belts')]);
    const route = st.routeRequired?.find(stage => !st.routeCompleted.includes(stage));
    if (route) {
      const labels = { landing: 'Move to the landing', stairs: 'Descend the stairs together', courtyard_exit: 'Move out of the courtyard', ambulance_rear: 'Move to the ambulance' };
      return next(labels[route], 'Both crew members remain with the secured patient.', [step(labels[route], 'move_route', { step: route })]);
    }
    return next('Dock the stretcher', 'The stretcher is secured. Complete docking before departure.', [step('Dock in ambulance', 'dock')]);
  }
  if (inst.type === 'med_preparation') {
    const record = st.agent ? `Simulation ${st.agent === 'monitor_hold' ? 'hold' : st.agent === 'support_a' ? 'agent A' : 'agent B'} · ${st.amount} · ${st.route}` : '';
    if (!st.agent) return owner ? next('Choose the simulation protocol', 'Select the test agent, amount code and route from the fictional protocol reference.',
      [step('Confirm selection', 'select_agent', { 'use-draft': 1 })], { configure: true }) : wait(inst.owner, 'Your partner is choosing a simulation protocol.');
    const options = owner ? [step('Apply changes', 'select_agent', { 'use-draft': 1 })] : [];
    let guide;
    if (!st.drawn) guide = owner ? next('Prepare the selected item', record, [step('Prepare item', 'draw_syringe')]) : wait(inst.owner, record);
    else if (!st.labelled) guide = owner ? next('Confirm the label', record, [step('Label prepared item', 'label_item')]) : wait(inst.owner, 'Your partner is labelling the prepared item.');
    else if (!st.verified) guide = owner ? wait(partner, 'Your partner needs to independently confirm the label.') :
      next('Check your partner’s label', record, [{ label: 'Verify label', verify: true }]);
    else guide = s.role === 'liv' ? next('Authorise the verified protocol', record, [step('Authorise and record', 'administer')]) :
      wait('liv', 'Liv authorises this step.');
    return { ...guide, records: [record, st.invalidatedReason, inst.verifiedBy && `Verified by ${crewName(inst.verifiedBy)}`].filter(Boolean), extras: options, configureDetails: owner };
  }
  if (inst.type === 'decon_cleanup') {
    const { controls, dirty, partner } = cleanupGuide(s, st.stepsDone);
    return next(dirty.length ? 'Clean the marked equipment' : partner.length ? 'Your partner has cleanup left' : 'Prepare the rig for the next call',
      partner.length ? 'Each crew member clears their own kit.' : 'Confirm readiness once the crew and equipment are clean.',
      controls.slice(0, 1).map(([id, label]) => step(label, 'cleanup_step', { 'cleanup-id': id })), {
        records: st.stepsDone.map(done => cleanupSteps.find(([id]) => id === done.stepId)?.[1]).filter(Boolean),
        extras: controls.slice(1).map(([id, label]) => step(label, 'cleanup_step', { 'cleanup-id': id }))
      });
  }
  if (!owner) return wait(inst.owner, 'Your partner is completing this task.');
  if (inst.type === 'ecg_placement') return setup(inst, { ra: 'Place RA lead', la: 'Place LA lead', rl: 'Place RL lead', ll: 'Place LL lead' },
    'Confirm ECG connection', 'Place the four labelled leads in the simulated setup.');
  if (inst.type === 'spo2_nibp_setup') return setup(inst, { finger_sensor: 'Fit finger sensor', upper_arm_cuff: 'Fit pressure cuff', hose_lock: 'Connect cuff hose' },
    'Confirm sensors', 'Connect the two sensors and confirm the setup. You can then measure blood pressure.');
  if (inst.type === 'physical_assessment') {
    const labels = { head_neuro: 'Head and responsiveness', chest_resp: 'Chest and breathing', abdomen_pelvis: 'Abdomen and pelvis', extremities_perfusion: 'Limbs and circulation' };
    const actions = Object.entries(labels).filter(([key]) => !st.inspected[key]).map(([region, label]) => step(label, 'inspect_region', { region }));
    const findings = Object.values(st.findings);
    if (findings.length) actions.unshift(step('Record this assessment', 'complete_assessment'));
    return next(findings.length ? 'Record your findings or continue the exam' : 'Choose an area to examine',
      findings.at(-1) ?? 'Select a body area to see the patient’s response.', actions, { records: findings });
  }
  if (inst.type === 'bleeding_control') {
    const site = Object.entries(st.sites).find(([, found]) => found.status !== 'dressed');
    if (!site) return next('Sites secured', 'Review the recorded results.');
    const [id, wound] = site;
    const pressure = wound.status === 'pressure';
    return next(wound.label, 'Complete the highlighted step in this simulated procedure.',
      [step(pressure ? 'Secure dressing' : 'Begin control', 'treat_site', { site: id, step: pressure ? 'dress' : 'pressure' })],
      { records: Object.values(st.sites).map(item => `${item.label} · ${item.status === 'dressed' ? 'Secured' : item.status === 'pressure' ? 'In progress' : 'To do'}`) });
  }
  if (inst.type === 'oxygen_ventilator_setup') return st.maskAttached
    ? next('Activate simulated oxygen', 'The game has recorded the mask connection.', [step('Activate preset', 'set_flow')])
    : next('Connect the mask', 'Set up the simulated oxygen device.', [step('Attach mask', 'attach_mask')]);
  if (inst.type === 'equipment_inspection') {
    const label = { corpuls_battery: 'Check monitor power', pax_seals: 'Check bag seals', oxygen_pressure: 'Check cylinder gauge', ppe_stock: 'Check PPE stock' };
    const item = Object.keys(label).find(key => !st.checked[key]);
    return next(item ? label[item] : 'Record the rig check', 'Review the ambulance kit one item at a time.',
      [item ? step(label[item], 'inspect_item', { item }) : step('Confirm rig check', 'confirm_inspection')],
      { records: [...progress(st.checked, label), ...Object.values(st.findings)] });
  }
  if (inst.type === 'patient_positioning') return next('Choose an assisted position', 'Select the position for this fictional scenario.', [
    step('Lie flat', 'set_position', { position: 'supine' }),
    step('Lie flat with legs supported', 'set_position', { position: 'leg_elevation' }),
    step('Sit partly upright', 'set_position', { position: 'semi_recumbent' })
  ]);
  return next('Review task', 'Open the recorded task details.');
}
