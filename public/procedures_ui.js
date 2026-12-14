import { cleanupGuide, cleanupSteps, guideProcedure, procedureNames } from './procedure_guide.js';
import { procedureInteraction } from './interaction_rules.mjs';
import { mountInteraction, disposeInteraction } from './task_interaction.js';
import { taskPresentation, mountTaskPreview, mountDevicePreview } from './task_visuals.js';
import { reconcileWorkspace } from './workspace_dom.mjs';

let activePanel = null;
let lastSig = '';
let viewedProcedure = null;
let contentKey = '';
let interactionToken = null;
const previewDisposers = new WeakMap();
function disposeWorkNode(node) {
  if (node.nodeType !== 1) return;
  for (const child of [node, ...node.querySelectorAll('[data-interaction-instance], canvas')]) {
    disposeInteraction(child);
    previewDisposers.get(child)?.();
    previewDisposers.delete(child);
  }
}
let medDraft = { agent: 'support_a', amount: 'A2', route: 'Route X' };
const agentAmounts = { support_a: ['A1', 'A2', 'A3'], support_b: ['B1', 'B2', 'B3'], monitor_hold: ['M0'] };

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function ensureRoot() {
  let root = document.getElementById('v07a-workspace');
  if (!root) {
    root = document.createElement('section');
    root.id = 'v07a-workspace';
    root.className = 'v07a-workspace';
    root.setAttribute('aria-label', 'Interactive Medical Equipment & Procedures');
    document.getElementById('app').appendChild(root);
  }
  return root;
}

export function clearV07aWorkspace() {
  const root = document.getElementById('v07a-workspace');
  if (root) { disposeWorkNode(root); root.replaceChildren(); }
  activePanel = null;
  lastSig = '';
  viewedProcedure = null;
  contentKey = '';
  interactionToken = null;
}

const workspacePanels = new Set(['work', 'procedures', 'care', 'bags', 'equipment', 'decon', 'mdt', 'a11y']);

export function renderV07aWorkspace(s, sendAct, ui) {
  if (!s?.scene || s.finished) {
    clearV07aWorkspace();
    return;
  }
  const root = ensureRoot();
  activePanel = workspacePanels.has(ui.surface) ? ui.surface : null;
  if (activePanel !== 'procedures' || viewedProcedure?.selection !== ui.procedureId) viewedProcedure = null;
  const active = s.procedures?.active ?? [];
  const partnerTask = active.find(p => p.owner !== s.role && p.status === 'in_progress' &&
    ((p.type === 'med_preparation' && p.steps.labelled && !p.steps.verified) ||
      (p.type === 'patient_movement' && (p.steps.deployed || p.steps.prepared) && !p.steps.partnerLifted)));
  const needsPartner = Boolean(partnerTask);
  const gate = s.physicalGate?.direction;
  const prompt = needsPartner ? 'Help your partner' : gate === 'unload' ? 'Unload and transfer' :
    gate ? 'Load the stretcher' : active.length ? 'Current task' :
      s.patient ? (s.patient.careStatus === 'crew' ? 'Patient care' : s.patient.careStatus === 'incident_closure' ? 'Incident records' : 'Handover & records') :
      s.shiftState?.uniform?.contaminated ? 'Clean the rig' : s.scene.tasks.length || s.procedures?.available?.length ? 'Crew tasks' : null;
  const sig = JSON.stringify([s.id, ui.surface, ui.procedureId, s.scene.id, s.scene.phase, s.role, s.actionRev, s.joined, s.paused, s.partnerOnline, gate, prompt, medDraft, ui.busy, ui.actionError]);
  if (sig === lastSig) return;
  lastSig = sig;
  const id = s.scene.id;
  const isDriver = s.scene.location?.driverRole === s.role;
  const hadFocus = root.contains(document.activeElement);
  const interactionFocused = hadFocus && document.activeElement.tagName === 'CANVAS';
  const wasOpen = Boolean(root.querySelector('.v07a-drawer'));
  const nextContentKey = [s.id, s.scene.id, activePanel, ui.procedureId].join('|');
  const sameContent = contentKey === nextContentKey;
  contentKey = nextContentKey;
  const expanded = sameContent ? [...root.querySelectorAll('details[open]')].map(node => node.dataset.section).filter(Boolean) : [];
  const focusSelector = root.contains(document.activeElement) ? focusKey(document.activeElement) : null;
  const scroll = sameContent ? root.querySelector('.v07a-drawer-body')?.scrollTop ?? 0 : 0;

  const direct = s.shiftState?.uniform?.contaminated && !s.patient ? 'decon' : gate || active.length ? 'procedures' : 'work';
  const launch = s.joined && !ui.surface && prompt
    ? `<button type="button" class="work-launch ${gate || needsPartner ? 'work-required' : ''}" data-v07-tab="${direct}" data-procedure-id="${esc(partnerTask?.instanceId ?? (gate ? 'patient_movement' : ''))}">${esc(prompt === 'Patient care' ? `Attend to ${s.patient.name === 'Patient' ? 'the patient' : s.patient.name}` : prompt)}</button>`
    : '';
  const body = activePanel === 'work' ? renderWork(s, isDriver) : activePanel ? renderPanelBody(activePanel, s, isDriver, ui) : '';
  const activeTask = active.find(inst => inst.instanceId === viewedProcedure?.id) || active.find(inst => inst.instanceId === ui.procedureId || inst.type === ui.procedureId) || (!ui.procedureId && (active.find(inst => inst.owner === s.role) || active[0]));
  const taskTitles = { ecg_placement:'ECG setup',spo2_nibp_setup:'Sensor setup',physical_assessment:'Examination',med_preparation:'Treatment prep',bleeding_control:'Bleeding control',oxygen_ventilator_setup:'Oxygen setup',patient_movement:'Stretcher move',decon_cleanup:'Clean and restock',equipment_inspection:'Rig check',patient_positioning:'Patient support' };
  const deviceTitles={accuvac:'Suction',medumat:'Ventilator',oxygen_unit:'Oxygen',stair_chair:'Stair chair',kartsana_stretcher:'Stretcher'};
  const heading = activePanel === 'work' && s.patient ? s.patient.name : activePanel === 'equipment' && deviceTitles[ui.procedureId] ? deviceTitles[ui.procedureId] : activePanel === 'procedures' ? taskTitles[activeTask?.type ?? ui.procedureId] || panelTitle(activePanel) : panelTitle(activePanel);
  const template = document.createElement('template');
  template.innerHTML = launch + (activePanel ? `<section class="v07a-drawer" role="dialog" aria-label="${esc(heading)}">
      <header class="v07a-drawer-head">
        <div>${activePanel !== 'work' ? '<button type="button" class="work-back" data-v07-tab="work" aria-label="Back to tasks">‹</button>' : ''}
          <h2>${esc(heading)}</h2></div>
        <button type="button" class="v07a-close" data-v07-close aria-label="Close work panel">×</button>
      </header>
      ${isDriver && activePanel !== 'a11y' ? '<p class="work-hint">You are driving. Your partner can operate the equipment.</p>' : ''}
      <div class="v07a-drawer-body">${ui.actionError ? `<p class="action-error" role="alert">${esc(ui.actionError)}</p>` : ''}${body}</div>
    </section>` : '');
  const nextDrawer = template.content.querySelector('.v07a-drawer');
  if (nextDrawer) {
    const context = nextDrawer.querySelector('.task-context');
    if (context) nextDrawer.querySelector('.v07a-drawer-head').after(context);
    for (const selector of ['.task-primary-actions', '.task-recovery']) {
      const footer = nextDrawer.querySelector(selector);
      if (footer) nextDrawer.append(footer);
    }
  }
  reconcileWorkspace(root, template.content, disposeWorkNode);
  bindEvents(root, s, sendAct, ui);
  const drawer = root.querySelector('.v07a-drawer');
  if (drawer) {
    for (const details of drawer.querySelectorAll('.v07a-drawer-body > details, .v07a-drawer-body > article > details')) details.name = 'work-details';
    for (const details of drawer.querySelectorAll('details[data-section]')) details.open = expanded.includes(details.dataset.section);
    drawer.querySelector('.v07a-drawer-body').scrollTop = sameContent && wasOpen ? scroll : 0;
    const interaction = drawer.querySelector('.task-interaction');
    const interactionInstance = active.find(inst => inst.instanceId === interaction?.dataset.interactionInstance);
    const currentToken = (interactionInstance?.engagements?.[s.role] ?? interactionInstance?.engagement)?.token;
    if (interaction && (currentToken !== interactionToken || !sameContent || !wasOpen)) {
      const body = drawer.querySelector('.v07a-drawer-body');
      const canvas = interaction.querySelector('canvas');
      const target = interaction;
      body.scrollTop += target.getBoundingClientRect().top - body.getBoundingClientRect().top;
    }
    interactionToken = currentToken ?? null;
    if (!wasOpen || hadFocus && !root.contains(document.activeElement)) {
      const target = interaction?.querySelector('canvas') || (interactionFocused ? null : focusSelector && [...drawer.querySelectorAll('button, select')].find(el => !el.disabled && focusKey(el) === focusSelector));
      (target || drawer.querySelector('button:not(:disabled)[data-primary]') || drawer.querySelector('[data-v07-close]'))?.focus({ preventScroll: true });
    }
  } else if (hadFocus && !ui.surface) {
    (root.querySelector('.work-launch') || document.querySelector('[data-focus="menu"]'))?.focus({ preventScroll: true });
  }
}

function focusKey(control) {
  return [control.dataset.action, control.dataset.region, control.dataset.site, control.dataset.step, control.dataset.item,
    control.dataset.position, control.dataset.medField, control.dataset.procStart, control.dataset.procVerify, control.dataset.procOp,
    control.dataset.v07Tab, control.dataset.cleanupStep, control.dataset.ctrl].filter(Boolean).join(':') || null;
}

function panelTitle(key) {
  return ({
    work: 'Crew tasks', procedures: 'Patient care', care: 'Patient care', bags: 'Kit and supplies', equipment: 'Equipment',
    decon: 'Clean and restock', mdt: 'Dispatch and radio', a11y: 'Accessibility'
  })[key];
}

function actionCard(key, title, description, procedureId = '') {
  return `<button type="button" class="work-card" data-v07-tab="${key}" data-procedure-id="${esc(procedureId)}"><strong>${title}</strong><span>${description}</span></button>`;
}

function renderWork(s, isDriver) {
  const procedures = s.procedures?.available ?? [];
  const active = (s.procedures?.active?.length ?? 0) > 0;
  const patient = s.patient;
  const station = s.envContext?.atStation;
  const tasks = s.scene.tasks;
  const direct = (type, description) => `<button type="button" class="work-card" data-proc-start="${type}"><strong>${procedureNames[type]}</strong><span>${description}</span></button>`;
  if (patient?.careStatus === 'crew' && !isDriver && !active && !s.physicalGate) {
    const setup = !patient.equipment?.nibpCuffApplied;
    return `<p class="work-hint">${setup ? 'Speak to the patient and connect the monitor to start a recorded assessment.' : 'Review the patient’s answers and readings, then decide the next step together.'}</p>
      <div class="work-list">${actionCard('actions', `Speak to ${patient.name}`, 'Ask a focused question or check how they feel.')}
        ${setup ? direct('spo2_nibp_setup', 'Connect the sensors and take a pressure reading.') : actionCard('monitor', 'Inspect the monitor', 'See the current readings and when they were recorded.')}
        ${direct('physical_assessment', 'Choose an area to examine and record what you find.')}</div>
      <details class="work-details" data-section="other"><summary>Equipment, records and other care</summary>
        <div class="work-list">${actionCard('record', 'Patient chart', 'Read the recorded history and care.')}${actionCard('care', 'Other care', 'Positioning, treatment preparation and movement.')}${actionCard('equipment', 'Equipment', 'Operate a specific device.')}${actionCard('bags', 'Supplies', 'Find or bring kit.')}${actionCard('mdt', 'Radio', 'Contact dispatch or receiving.')}</div></details>`;
  }
  const major = [s.physicalGate || active || procedures.length
    ? actionCard('procedures', s.physicalGate?.direction === 'unload' ? 'Unload and transfer' : s.physicalGate ? 'Load the stretcher' : active ? 'Continue a procedure' : station && !patient ? 'Check or prepare the rig' : 'Start a procedure',
      'See the current step and who can do it.', s.physicalGate ? 'patient_movement' : '') : '',
    !isDriver && tasks.length ? actionCard('actions', patient?.careStatus === 'receiving_staff' ? 'Complete handover' : patient ? 'Talk and assess' : 'Crew actions', 'Open the actions available in this scene.') : '',
    patient?.careStatus === 'crew' && !isDriver ? actionCard('monitor', 'Monitor', 'Check readings, sensors and trends.') :
      patient ? actionCard('record', 'Patient chart', 'Review recorded readings and findings.') : ''
  ].join('');
  const extras = [
    patient?.careStatus === 'crew' && !isDriver ? actionCard('care', 'More patient care', 'Examination, positioning and treatment preparation.') : '',
    patient?.careStatus === 'crew' ? actionCard('record', 'Patient chart', 'Review readings, findings and recorded care.') : '',
    !isDriver && (patient?.careStatus === 'crew' || station || s.mdt?.incidentId) ? actionCard('bags', 'Kit and supplies', 'Find or collect equipment and check stock.') : '',
    !isDriver && (patient?.careStatus === 'crew' || station) ? actionCard('equipment', 'Equipment', 'Open one device at a time.') : '',
    !isDriver && (station || s.shiftState?.uniform?.contaminated) && patient?.careStatus !== 'crew' ? actionCard('decon', 'Clean and restock', 'Clear marked equipment and confirm readiness.') : '',
    !isDriver && s.mdt?.incidentId ? actionCard('mdt', 'Dispatch and radio', 'Read the call or contact dispatch.') : ''
  ].join('');
  return `<div class="work-list">${major || '<p>No hands-on actions are available here.</p>'}</div>${extras ?
    `<details class="work-details" data-section="other"><summary>Other tools</summary><div class="work-list">${extras}</div></details>` : ''}`;
}

function renderPanelBody(tab, s, isDriver, ui) {
  const dis = isDriver ? 'disabled' : '';
  const inv = s.inventory || {};
  const procs = s.procedures || { active: [], history: [] };
  const mdt = s.mdt || {};
  const env = s.envContext || { inVehicle: false, atStation: false };
  const accessibleBags = (s.accessibleBags || []).map(b => (typeof b === 'string' ? b : b.id));
  const hasPatient = Boolean(s.patient);

  if (tab === 'procedures' || tab === 'care') {
    const active = procs.active ?? [];
    const allowed = procs.available ?? [];
    const gate = tab === 'care' ? null : s.physicalGate;
    const current = tab === 'care' ? null : active.find(p => p.instanceId === ui.procedureId || p.type === ui.procedureId)
      ?? (!ui.procedureId && (active.find(p => gate && p.type === 'patient_movement') ??
        active.find(p => p.owner !== s.role && (p.type === 'patient_movement' || p.type === 'med_preparation')) ??
        active.find(p => p.owner === s.role) ?? active[0]));
    const patientId = s.patient?.patientInstanceId;
    const history = (procs.history ?? []).filter(p => patientId && p.patientInstanceId === patientId).slice(-5);
    if (current) viewedProcedure = { id: current.instanceId, type: current.type, scene: s.scene.id, selection: ui.procedureId };
    const completed = !current && viewedProcedure?.scene === s.scene.id && viewedProcedure.selection === ui.procedureId &&
      (procs.history ?? []).find(p => p.instanceId === viewedProcedure.id && p.status === 'completed');
    const selection = allowed.filter(id => !active.some(inst => inst.type === id));
    const movementLabel = gate?.direction === 'unload' ? 'Prepare to unload' : 'Load the stretcher';
    const start = id => `<button type="button" class="work-card" data-proc-start="${id}" ${dis || s.pending ? 'disabled' : ''}>${esc(id === 'patient_movement' && gate ? movementLabel : procedureNames[id])}</button>`;
    const requested = !current && selection.includes(ui.procedureId) ? ui.procedureId : null;
    const recommended = tab === 'care' ? ['physical_assessment', 'patient_positioning', 'med_preparation'] : s.envContext?.atStation && !s.patient ? ['equipment_inspection', 'decon_cleanup'] :
      selection.includes('bleeding_control') ? ['bleeding_control', 'physical_assessment', 'spo2_nibp_setup'] :
        ['physical_assessment', 'spo2_nibp_setup', 'ecg_placement'];
    const direct = !current && !gate && !requested ? recommended.filter(id => selection.includes(id)) : [];
    const other = active.filter(p => p !== current).map(p =>
      `<button type="button" class="work-card" data-current-procedure="${esc(p.instanceId)}">${esc(procedureNames[p.type])} · ${p.owner === 'liv' ? 'Liv' : 'Michael'}</button>`).join('') +
      selection.filter(id => id !== requested && !direct.includes(id) && (!gate || id !== 'patient_movement')).map(start).join('');
    const supplyStep = current && (current.type === 'ecg_placement' && Object.values(current.steps.placed).some(placed => !placed) ||
      current.type === 'med_preparation' && current.steps.agent && current.steps.agent !== 'monitor_hold' && !current.steps.drawn ||
      current.type === 'bleeding_control' && Object.values(current.steps.sites).find(site => site.status !== 'dressed')?.status === 'pressure');
    const needsBag = supplyStep && current.owner === s.role && current.status === 'in_progress' && !accessibleBags.includes('pax_circulation');
    const needsMonitor = current && ['ecg_placement', 'spo2_nibp_setup'].includes(current.type) && !s.envContext.atStation && !s.envContext.inVehicle && !['carried','patient_side'].includes(s.inventory.devices.corpuls_c3.location);
    const bag = needsMonitor ? `<p class="work-hint">Bring the Corpuls C3 to the patient before fitting its sensors. Your completed checks stay recorded.</p>
      <button type="button" class="v07a-btn" data-inv-retrieve="corpuls_c3" ${dis || s.pending ? 'disabled' : ''}>Bring the monitor</button>` : needsBag ? `<p class="work-hint">Bring the circulation bag from the ambulance to continue. Your partner stays with the patient.</p>
      <button type="button" class="v07a-btn" data-inv-retrieve="pax_circulation" ${dis || s.pending || s.partnerPending?.task === 'retrieve_bag' ? 'disabled' : ''}>Bring the circulation bag</button>` : '';
    return `${current ? renderActiveProcedureCard(current, s, isDriver, bag, ui) : completed ?
      `<article class="work-step"><h3>Task complete</h3><p>${esc(procedureNames[completed.type])}</p>
        ${completed.type === 'spo2_nibp_setup' ? '<button class="v07a-btn primary" data-v07-tab="monitor">Open monitor</button>' :
          '<button class="v07a-btn primary" data-v07-close>Return to scene</button>'}</article>` : requested ? start(requested) : gate && selection.includes('patient_movement')
      ? `<p class="work-hint">${esc(gate.message)}</p>${start('patient_movement')}`
      : selection.length ? '<p class="work-hint">Choose what you want to do.</p>' : '<p class="work-hint">No procedures are available here.</p>'}
      ${direct.length && !completed ? `<div class="work-list">${direct.map(start).join('')}</div>` : ''}
      ${other ? current || completed || gate || requested || direct.length
        ? `<details class="work-details" data-section="procedures"><summary>Other procedures</summary><div class="work-list">${other}</div></details>`
        : `<div class="work-list">${other}</div>` : ''}
      ${history.length ? `<details class="work-details" data-section="history"><summary>Completed for this patient</summary>
        <ul>${history.map(p => `<li>${esc(procedureNames[p.type])} · ${esc(p.status)}</li>`).join('')}</ul></details>` : ''}`;
  }

  if (tab === 'bags') {
    const selected = ui.procedureId;
    const bag = inv.bags?.[selected];
    const device = inv.devices?.[selected];
    const locations = { ambulance_dock: 'Ambulance', ambulance_rack: 'Ambulance rack', carried: 'Carried by crew', patient_side: 'With the patient', receiving_area: 'Receiving area', receiving_bay: 'Receiving bay' };
    if (bag) {
      const accessible = accessibleBags.includes(bag.id);
      const compartments = Object.values(bag.compartments ?? {}).map(comp =>
        `<h3>${esc(comp.label)}</h3><ul>${Object.entries(comp.items).map(([key, count]) =>
          `<li>${esc(key.replaceAll('_', ' '))}: <strong>${count}</strong></li>`).join('')}</ul>`).join('');
      return `<button class="work-back" data-v07-tab="bags">‹ Kit and supplies</button>
        <h3>${esc(bag.label)}</h3><p>${accessible ? 'Available here' : 'In the ambulance'}</p>
        ${!accessible && bag.id !== 'vehicle_locker' ? `<button type="button" class="v07a-btn primary" data-inv-retrieve="${esc(bag.id)}" ${dis || s.pending ? 'disabled' : ''}>Bring this bag</button>` : ''}
        <details class="work-details" data-section="contents"><summary>Inventory by compartment</summary>${compartments}</details>`;
    }
    if (device) {
      const offRig = !env.inVehicle && !env.atStation;
      const needsRetrieval = offRig && device.location.startsWith('ambulance');
      return `<button class="work-back" data-v07-tab="bags">‹ Kit and supplies</button>
        <h3>${esc(device.label)}</h3><p>${esc(locations[device.location] ?? 'In use')}</p><div class="work-step-buttons">${needsRetrieval ? `<button class="v07a-btn primary" data-inv-retrieve="${esc(device.id)}" ${dis || s.pending ? 'disabled' : ''}>Bring this equipment</button>` : [
          ['ambulance_dock', 'Return to the ambulance'], ['carried', 'Carry with the crew'], ['patient_side', 'Place with the patient']
        ].filter(([loc]) => loc !== device.location && !(offRig && device.location.startsWith('ambulance') && loc === 'carried')).map(([loc, label]) =>
          `<button class="v07a-btn" data-inv-move="${esc(device.id)}" data-loc="${loc}" ${dis}>${label}</button>`).join('')}</div>`;
    }
    const show = (item, detail) => `<button class="work-card" data-kit-page="${esc(item.id)}"><strong>${esc(item.label)}</strong><span>${esc(detail)}</span></button>`;
    return `<div class="work-list">${Object.values(inv.bags ?? {}).map(b => show(b, accessibleBags.includes(b.id) ? 'Available here' : 'In the ambulance')).join('')}</div>
      <details class="work-details" data-section="locations"><summary>Equipment locations</summary><div class="work-list">${Object.values(inv.devices ?? {})
        .filter(d => !(hasPatient && d.id === 'kartsana_stretcher')).map(d => show(d, locations[d.location] ?? 'In use')).join('')}</div></details>
      ${accessibleBags.includes('vehicle_locker') && accessibleBags.includes('pax_circulation') ? `<details class="work-details" data-section="supplies"><summary>Move supplies to the circulation bag</summary>
        <div class="work-step-buttons">
          <button class="v07a-btn" data-inv-transfer="pressure_dressings" data-to-comp="haemorrhage" ${dis}>Move one dressing</button>
          <button class="v07a-btn" data-inv-transfer="ecg_electrodes" data-to-comp="diagnostics" ${dis}>Move two electrodes</button>
          <button class="v07a-btn" data-inv-transfer="saline_bags" data-to-comp="treatment_fictional" ${dis}>Move one test bag</button>
        </div></details>` : ''}`;
  }
  if (tab === 'equipment') {
    const selected = ui.procedureId;
    const names = { accuvac: 'Suction', medumat: 'Ventilator', oxygen_unit: 'Oxygen', stair_chair: 'Stair chair', kartsana_stretcher: 'Stretcher' };
    if (!names[selected]) return `<p class="work-hint">Choose the equipment you want to use.</p>
      <div class="work-list">${Object.entries(names).filter(([id]) => !(hasPatient && id === 'kartsana_stretcher')).map(([id, name]) =>
        `<button class="work-card" data-device-page="${id}">${name}</button>`).join('')}
      ${hasPatient && procs.available?.includes('patient_movement') ? '<button class="work-card" data-v07-tab="procedures" data-procedure-id="patient_movement">Cooperative stretcher move</button>' : ''}</div>`;
    const dev = inv.devices[selected];
    if (!env.atStation && !env.inVehicle && !['carried', 'patient_side'].includes(dev.location)) {
      return `<p class="work-hint">${esc(names[selected])} is still in the ambulance. Bring it to the patient before using its controls.</p>
        <button type="button" class="v07a-btn primary" data-inv-retrieve="${selected}" ${dis || s.pending ? 'disabled' : ''}>Bring ${esc(names[selected].toLowerCase())}</button>`;
    }
    const control = (key, value, label) => `<button type="button" class="v07a-btn primary" data-dev="${selected}" data-ctrl="${key}" data-val="${esc(value)}" ${dis}>${label}</button>`;
    const details = (text, buttons = '') => `<details class="work-details" data-section="device-details"><summary>Device details</summary><p>${text}</p><div class="work-step-buttons">${buttons}</div></details>`;
    const setting=(key,label,values,current)=>`<label class="device-setting">${label}<select data-dev="${selected}" data-ctrl="${key}" ${dis}>${values.map(([value,title])=>`<option value="${value}" ${String(current)===String(value)?'selected':''}>${title}</option>`).join('')}</select></label>`;
    let next = '';
    let further = '';
    const forPatient = !s.patient || dev.attachmentPatientId === s.patient.patientInstanceId;
    if (selected === 'accuvac') {
      next = !dev.power ? control('power', true, 'Turn on suction') : !dev.catheterAttached || !forPatient
        ? control('attach_catheter', true, 'Connect simulated catheter')
        : control('suction_active', !dev.active, dev.active ? 'Stop suction' : 'Start simulated suction');
      further = details(`Container: ${dev.canisterPct}%. ${dev.active ? 'Running.' : 'Idle.'}`, setting('vacuum_level','Simulation suction level',[['low','Low'],['medium','Medium'],['high','High']],dev.vacuumLevel)+(dev.power ? control('power', false, 'Turn off suction') : ''));
    } else if (selected === 'medumat') {
      next = !dev.power ? control('power', true, 'Turn on ventilator') : dev.mode === 'standby'
        ? control('mode', 'assisted_sim', 'Select simulation mode')
        : control('connect', !dev.connected || !forPatient, dev.connected && forPatient ? 'Disconnect' : 'Connect simulator for this patient');
      further = details(`Fictional device configuration · ${dev.connected ? 'Connected' : 'Disconnected'}`, (dev.power?setting('mode','Simulation mode',[['standby','Standby'],['assisted_sim','Assisted simulation'],['controlled_sim','Controlled simulation']],dev.mode):'')+setting('rate','Simulation rate code',[[8,'8'],[12,'12'],[16,'16'],[20,'20'],[24,'24']],dev.ratePerMin)+setting('volume','Simulation volume code',[[300,'300'],[400,'400'],[480,'480'],[600,'600'],[700,'700']],dev.tidalVolumeMl)+(dev.power ? control('power', false, 'Turn off ventilator') : ''));
    } else if (selected === 'oxygen_unit') {
      next = !dev.maskAttached || !forPatient ? control('attach_mask', true, 'Fit mask for this patient') : dev.flowLpm > 0 ? control('flow', 0, 'Stop simulated flow') : control('flow', 6, 'Activate simulated flow');
      further = details(`Cylinder level: ${dev.cylinderPct}%`, dev.maskAttached && forPatient ? control('flow', 12, 'Use alternate simulation preset') : '');
    } else if (selected === 'stair_chair') {
      next = ['stowed', 'stowed_clean'].includes(dev.state) ? control('deploy', true, 'Deploy chair') :
        dev.coordinatedBy?.includes(s.role) && dev.state !== 'in_use' ? '<p>Waiting for your partner to confirm the carry.</p>' :
          dev.state === 'in_use' ? control('stow', true, 'Stow chair') : control('coordinate', true, 'Confirm your side of the carry');
      further = details('Use both crew members for the simulated carry.', dev.state === 'deployed' ? control('stow', true, 'Stow without carrying') : '');
    } else if (hasPatient) {
      next = '<button class="work-card" data-v07-tab="procedures" data-procedure-id="patient_movement">Open the cooperative procedure</button>';
    } else {
      next = !['deployed', 'loaded', 'secured'].includes(dev.state) ? control('deploy', true, 'Deploy stretcher') :
        !dev.coordinatedBy?.includes(s.role) ? control('load', true, 'Confirm your side') :
          dev.coordinatedBy.length < 2 ? '<p>Waiting for your partner to confirm the lift.</p>' :
            !dev.railsUp ? control('rails', true, 'Secure the rails') : !dev.beltsLatched ? control('belts', true, 'Secure the belts') :
              control('dock', true, 'Dock in ambulance');
    }
    const readings=selected==='medumat'?[['Power',dev.power?'On':'Off'],['Connection',dev.connected?'Connected':'Disconnected'],['Rate code',dev.ratePerMin],['Volume code',dev.tidalVolumeMl]]:selected==='accuvac'?[['Power',dev.power?'On':'Off'],['Suction level',dev.vacuumLevel],['Canister',`${dev.canisterPct}%`],['Status',dev.active?'Running':'Idle']]:selected==='oxygen_unit'?[['Cylinder',`${Math.round(dev.cylinderPct)}%`],['Mask',dev.maskAttached?'Connected':'Disconnected'],['Simulation preset',dev.flowLpm>0?'Active':'Off']]:[['Equipment state',String(dev.state||'Ready').replaceAll('_',' ')],['Crew confirmations',`${dev.coordinatedBy?.length||0} / 2`]];
    const hotspot=next.includes('data-dev=')?next.replace('class="v07a-btn primary"','class="device-hotspot"'):'';
    return `<button class="work-back" data-v07-tab="equipment">‹ Equipment</button><div class="device-presentation"><canvas data-device-preview="${selected}" role="img" aria-label="${names[selected]} — current illustrated device state"></canvas>${hotspot}</div>
      <div class="device-readouts">${readings.map(([label,value])=>`<span>${label}<strong>${esc(value)}</strong></span>`).join('')}</div>${further}<div class="task-primary-actions">${next}</div>`;
  }

  if (tab === 'decon') {
    const completed = (inv.cleanupLog ?? []).filter(entry => entry.sceneId === s.scene.id);
    const { controls, partner } = cleanupGuide(s, completed);
    const action = ([id, label]) => `<button class="v07a-btn primary" data-cleanup-step="${id}" ${dis}> ${label}</button>`;
    const done = inv.vehicleReadinessConfirmed && completed.some(entry => entry.stepId === 'confirm_readiness');
    const shortages = inv.stockIssues?.length ? `<p class="work-hint" role="status">Stock still needed: ${inv.stockIssues.map(gap => `${esc(gap.item.replaceAll('_', ' '))} ×${gap.missing}`).join(', ')}. Available stock has been moved; readiness remains unconfirmed.</p>` : '';
    return `<p class="work-hint">${done ? 'The rig is ready.' : controls[0] ? 'Complete the next cleanup step.' : 'Your partner still has kit to clean.'}</p>${shortages}
      <div class="work-step-buttons">${!done && controls[0] ? action(controls[0]) : ''}</div>
      <details class="work-details" data-section="cleanup"><summary>Cleanup checklist</summary><ul>${cleanupSteps.map(([id, label, key]) =>
        `<li>${label} · ${key ? (inv.contamination?.[key(s.role)] ? 'To do' : 'Clear') : completed.some(entry => entry.stepId === id && entry.complete !== false) ? 'Done' : 'To do'}</li>`).join('')}</ul>
        ${partner.length ? '<p>Your partner has personal kit to clear.</p>' : ''}
        <div class="work-step-buttons">${done ? '' : controls.slice(1).map(action).join('')}</div></details>`;
  }

  if (tab === 'mdt') {
    const canPreAlert = Boolean(s.patient || mdt.incidentId);
    const resHtml = Object.values(mdt.resources || {}).filter(resource => resource.status !== 'unrequested')
      .map(
        r =>
          `<li><strong>${esc(r.label)}</strong>: <b>${esc(r.status)}</b>${typeof r.etaSeconds === 'number' && r.etaSeconds > 0 ? ` (ETA ~${Math.ceil(r.etaSeconds / 60)} min)` : ''}</li>`
      )
      .join('');
    const radioHtml = (mdt.radioLog || [])
      .slice(-5)
      .reverse()
      .map(m => `<li>[${m.at}s] ${esc(m.text)}</li>`)
      .join('');

    return `
      <div class="v07a-card">
        <div><strong>Incident:</strong> ${esc(mdt.incidentId || 'Standby')} · <b>${esc(mdt.category)}</b></div>
        <div><strong>Location:</strong> ${esc(mdt.location)}</div>
        <div><strong>Reported:</strong> ${esc(mdt.reportedPatient)}</div>
        <div><strong>Hazards:</strong> ${esc(mdt.hazards)} · <strong>Access:</strong> ${esc(mdt.accessInfo)}</div>
        <div><strong>Destination:</strong> ${esc(mdt.destination || '—')}</div>
      </div>
      ${resHtml ? `<details class="work-details" data-section="resources"><summary>Supporting crew</summary><ul class="v07a-list">${resHtml}</ul></details>` : ''}
      <details class="work-details" data-section="radio"><summary>Radio actions</summary>
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-mdt-op="request_nef_eta" ${dis}>Radio: Request NEF ETA</button>
        <button type="button" class="v07a-btn" data-mdt-op="pre_alert_hospital" ${dis || !canPreAlert ? 'disabled' : ''}>Radio: Pre-Alert Hospital</button>
        <button type="button" class="v07a-btn" data-mdt-op="request_driver_jonas" ${dis}>Radio: Confirm Jonas</button>
      </div></details>
      ${radioHtml ? `<div class="v07a-sub"><h4>Radio Log</h4><ul class="v07a-list">${radioHtml}</ul></div>` : ''}
    `;
  }

  if (tab === 'a11y') {
    const a = s.accessibility || {};
    return `
      <p class="v07a-muted">Accessibility settings never reduce clinical assessment or unlock different personal content.</p>
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-a11y="hintsEnabled" data-val="${!a.hintsEnabled}">Procedure Hints: ${a.hintsEnabled ? 'ON' : 'OFF'}</button>
        <button type="button" class="v07a-btn" data-a11y="reducedMotion" data-val="${!a.reducedMotion}">Reduced Motion: ${a.reducedMotion ? 'ON' : 'OFF'}</button>
      </div>
      <div class="v07a-card" style="margin-top:8px">
        <strong>Fictional Protocol Reference (Unvalidated Game Data)</strong>
        <ul class="v07a-list">
          <li><b>Simulation Agent A (support_a):</b> Standard test protocol (A1/A2/A3 · Route X/Y). Requires partner verification + Liv authorisation.</li>
          <li><b>Simulation Agent B (support_b):</b> Alternative test protocol (B1/B2/B3 · Route X/Y). Check fictional flag before administration.</li>
          <li><b>Hold & Monitor (monitor_hold):</b> Non-pharmacological observation plan (M0).</li>
        </ul>
      </div>
    `;
  }

  return '';
}

function renderTaskVisual(inst, s, guide, assets) {
  const labels = { finger_sensor:'Finger clip',upper_arm_cuff:'Cuff',hose_lock:'Hose',head_neuro:'Responsiveness',chest_resp:'Breathing',abdomen_pelvis:'Abdomen / pelvis',extremities_perfusion:'Circulation',corpuls_battery:'Monitor power',pax_seals:'Bag seals',oxygen_pressure:'Cylinder',ppe_stock:'PPE' };
  const placed = Object.entries(inst.steps.placed ?? inst.steps.inspected ?? inst.steps.checked ?? {}).map(([key, done]) =>
    `<span class="task-mark ${done ? 'done' : ''}">${esc(labels[key] || key.toUpperCase())} ${done ? '✓' : '○'}</span>`).join('');
  const sites = Object.values(inst.steps.sites ?? {}).map(site => `<span class="task-mark ${site.status === 'dressed' ? 'done' : ''}">${esc(site.label)} · ${site.status === 'dressed' ? 'Secured' : site.status === 'pressure' ? 'In progress' : 'To do'}</span>`).join('');
  const cleanNames={michael_ppe:'Michael’s PPE',liv_ppe:'Liv’s PPE',michael_uniform:'Michael’s uniform',liv_uniform:'Liv’s uniform',corpuls_c3:'Monitor',kartsana_stretcher:'Stretcher',vehicle_surfaces:'Vehicle surfaces',used_supplies:'Used supplies'};
  const cleaned = inst.type === 'decon_cleanup' ? Object.entries(s.inventory.contamination ?? {}).filter(([,dirty])=>dirty).map(([key]) => `<span class="task-mark">${esc(cleanNames[key]||'Equipment')} · Needs cleaning</span>`).join('') : '';
  const routeLabels = { scene_stretcher: 'On the secured stretcher', landing: 'At the landing', stairs: 'On the stairs', courtyard_exit: 'Leaving the courtyard', ambulance_rear: 'At the ambulance rear', in_ambulance: 'Docked in the ambulance', receiving_bay_stretcher: 'In the receiving bay', receiving_area: 'In the receiving area' };
  const route = inst.type === 'patient_movement' ? `<p class="task-location">${esc(routeLabels[s.patient?.location] || 'With the patient')}</p>` : '';
  const preparation = inst.type === 'med_preparation' ? `<div class="task-marks">${[['drawn', 'Prepared'], ['labelled', 'Labelled'], ['verified', 'Partner verified']].map(([key, label]) => `<span class="task-mark ${inst.steps[key] ? 'done' : ''}">${label} ${inst.steps[key] ? '✓' : '○'}</span>`).join('')}</div>` : '';
  return `<figure class="task-visual" data-task="${inst.type}">
    <canvas class="medical-preview" data-task-preview="${esc(inst.instanceId)}" role="img" aria-label="${esc(guide.title)} — illustrated procedure view"></canvas>${route}
    <div class="task-marks">${placed}${sites}${cleaned}</div>${preparation}
  </figure>`;
}

function artPayload(item={}) {
  const f=item.fields||{},payload={};
  for(const key of ['region','position','item','agent','amount','route'])if(f[key]!==undefined)payload[key]=f[key];
  if(f.site)payload.siteId=f.site;if(f.step)payload.stage=f.step;if(f['cleanup-id'])payload.stepId=f['cleanup-id'];return payload;
}
function artContext(inst,s) {return {steps:inst.steps,patient:s.patient,inventory:s.inventory,role:s.role,verifiedBy:inst.verifiedBy};}

function renderTreatmentDraft(s) {
  const protocol = s.patient?.treatmentWorkflow?.options?.find(option => option.id === medDraft.agent);
  const field = (label, key, values) => `<label>${label}<select class="v07a-select" data-med-field="${key}">
    ${values.map(([id, title]) => `<option value="${esc(id)}" ${medDraft[key] === id ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select></label>`;
  return `<div class="v07a-med-grid">${field('Protocol', 'agent', [['support_a', 'Simulation agent A'], ['support_b', 'Simulation agent B'], ['monitor_hold', 'Hold and monitor']])}
    ${field('Amount code', 'amount', agentAmounts[medDraft.agent].map(id => [id, id]))}
    ${field('Route', 'route', (medDraft.agent === 'monitor_hold' ? ['Observation only'] : ['Route X', 'Route Y']).map(id => [id, id]))}</div>
    <details class="work-details" data-section="protocol-reference"><summary>Simulation protocol reference</summary>
      <p>${esc(protocol?.reference || 'Agent A uses codes A1–A3. Agent B uses B1–B3. Hold and monitor uses M0 and observation only.')}</p>
      <p>${s.patient?.treatmentWorkflow?.knownFlag ? `Recorded game flag · ${esc(s.patient.treatmentWorkflow.knownFlag)}` : 'Protocol flag is unverified. Ask about medications and allergies to record the patient’s answer.'}</p>
      <p>${s.patient?.measurementAge === null ? 'Blood pressure has not been recorded.' : `Latest recorded pressure is ${s.patient?.measurementAge ?? 'unknown'} seconds old.`}</p>
      <p>These codes belong to the fictional game model.</p></details>`;
}

function renderActiveProcedureCard(inst, s, isDriver, bag, ui) {
  const guide = guideProcedure(inst, s);
  const owner = inst.owner === s.role;
  const eligibility = inst.type === 'med_preparation' && inst.steps.verified && !s.patient?.treatmentWorkflow?.canAdminister
    ? s.patient?.treatmentWorkflow?.eligibilityNote : '';
  const locked = isDriver || Boolean(s.pending) || Boolean(bag) || ui.busy || Boolean(eligibility);
  const engaged = (inst.engagements?.[s.role] ?? inst.engagement)?.actor === s.role && inst.status === 'in_progress';
  const challenge=inst.engagements?.[s.role]??inst.engagement;
  const presentation=engaged?taskPresentation(inst.type,challenge.action,challenge.payload,artContext(inst,s)):null;
  const prepared=inst.type==='med_preparation'&&inst.steps.agent?`${inst.steps.agent==='monitor_hold'?'Observation plan':inst.steps.agent==='support_b'?'Simulation agent B':'Simulation agent A'} · ${inst.steps.amount} · ${inst.steps.route}`:'';
  const button = (item, primary = false) => `<button type="button" class="v07a-btn ${primary ? 'primary' : ''}" ${primary ? 'data-primary' : ''} data-rev="${inst.rev}"
    ${item.verify ? `data-proc-verify="${esc(inst.instanceId)}"` : `data-proc-step="${esc(inst.instanceId)}" data-action="${item.action}"`}
    ${Object.entries(item.fields ?? {}).map(([key, value]) => `data-${key}="${esc(value)}"`).join(' ')} ${locked ? 'disabled' : ''}>${esc(item.label)}</button>`;
  const control = (op, label, primary = false) => `<button type="button" class="v07a-btn" ${primary ? 'data-primary' : ''}
    data-proc-op="${op}" data-id="${esc(inst.instanceId)}" ${isDriver ? 'disabled' : ''}>${label}</button>`;
  return `<article class="work-step ${engaged ? 'interacting' : ''}">
    <div class="task-context"><span>${s.role==='liv'?'Liv':'Michael'} · ${esc(s.patient?.name||'Crew and equipment')}${inst.type==='med_preparation'?' · Fictional protocol':''}</span><strong>${esc(presentation?.title||guide.title)}</strong>${prepared?`<p class="prepared-label">${esc(prepared)}</p>`:''}</div>
    ${!engaged&&inst.type==='physical_assessment'&&Object.keys(inst.steps.findings||{}).length?`<p class="recorded-finding">${esc(guide.detail)}</p>`:''}
    ${!engaged&&!(inst.type==='physical_assessment'&&Object.keys(inst.steps.findings||{}).length)?`<p class="task-ready-instruction">${esc(guide.detail)}</p>`:''}
    ${eligibility ? `<p class="work-hint" role="status">${esc(eligibility)}</p>` : ''}
    ${renderTaskVisual(inst, s, guide, ui.assets)}
    ${guide.configure ? renderTreatmentDraft(s) : ''}
    ${engaged ? `<div class="task-interaction" data-interaction-instance="${esc(inst.instanceId)}" data-interaction-token="${esc(challenge.token)}"></div>` : ''}
    <div class="${bag||!engaged&&guide.actions.length===1?'task-primary-actions':'work-step-buttons'}">${bag || (engaged ? '' : guide.actions.map((item, i) => button(item, i === 0)).join(''))}
      ${owner && inst.status === 'interrupted' ? control('resume', 'Resume task', true) : ''}</div>
    ${owner && inst.status !== 'interrupted' ? `<div class="task-recovery">${control('interrupt', 'Pause task')}${control('cancel', 'Cancel task')}</div>` : ''}
    ${s.accessibility?.hintsEnabled ? `<aside class="work-hint">${esc(s.procedures.catalog[inst.type]?.description)} Your completed steps stay recorded when you pause.</aside>` : ''}
    ${guide.records?.length || guide.extras?.length || owner ? `<details class="work-details" data-section="step-details"><summary>Task details</summary>
      ${engaged ? `<h3>${esc(guide.title)}</h3><p>${esc(guide.detail)}</p>` : ''}
      <p>${esc(s.procedures.catalog[inst.type]?.description)}</p>
      ${guide.records?.length ? `<ul>${guide.records.map(row => '<li>' + esc(row) + '</li>').join('')}</ul>` : ''}
      ${guide.configureDetails ? '<p>Changing the selection clears the previous preparation and verification.</p>' + renderTreatmentDraft(s) : ''}
      <div class="work-step-buttons">${(guide.extras || []).map(item => button(item)).join('')}
      </div>
    </details>` : ''}
  </article>`;
}

function bindEvents(root, s, sendAct, ui) {
  const scene = s.scene.id;
  if (s.paused || !s.partnerOnline || !s.joined) {
    for (const control of root.querySelectorAll('[data-proc-start], [data-proc-step], [data-proc-verify], [data-proc-op], [data-inv-move], [data-inv-retrieve], [data-inv-transfer], [data-dev], [data-cleanup-step], [data-mdt-op]')) control.disabled = true;
  }
  if (s.pending) {
    for (const control of root.querySelectorAll('[data-proc-start], [data-proc-step], [data-proc-verify], [data-proc-op], [data-inv-move], [data-inv-retrieve], [data-inv-transfer], [data-dev], [data-cleanup-step]')) control.disabled = true;
  }
  if (s.partnerPending?.task === 'retrieve_bag') {
    for (const control of root.querySelectorAll('[data-inv-retrieve]')) control.disabled = true;
  }
  root.querySelectorAll('[data-v07-tab]').forEach(btn => {
    btn.onclick = () => ui.navigate(btn.dataset.v07Tab, btn.dataset.procedureId || null);
  });
  root.querySelectorAll('[data-v07-close]').forEach(btn => { btn.onclick = () => ui.navigate(null); });
  root.querySelectorAll('[data-kit-page], [data-device-page]').forEach(btn => {
    btn.onclick = () => ui.navigate(btn.dataset.kitPage ? 'bags' : 'equipment', btn.dataset.kitPage ?? btn.dataset.devicePage);
  });
  root.querySelectorAll('[data-current-procedure]').forEach(btn => {
    btn.onclick = () => ui.navigate('procedures', btn.dataset.currentProcedure);
  });
  root.querySelectorAll('[data-med-field]').forEach(sel => {
    sel.onchange = () => {
      medDraft = { ...medDraft, [sel.dataset.medField]: sel.value };
      if (sel.dataset.medField === 'agent') {
        medDraft.amount = agentAmounts[sel.value][0];
        medDraft.route = sel.value === 'monitor_hold' ? 'Observation only' : 'Route X';
      }
      lastSig = '';
      renderV07aWorkspace(s, sendAct, ui);
    };
  });
  root.querySelectorAll('[data-proc-start]').forEach(btn => {
    btn.onclick = () => {
      const procedureType = btn.dataset.procStart;
      ui.navigate('procedures', procedureType);
      return sendAct({ type: 'procedure', scene, op: 'start', procedureType, interactive: true });
    };
  });
  const triggerStep = el => {
    const payload = {};
    if (el.dataset.cleanupId) payload.stepId = el.dataset.cleanupId;
    if (el.dataset.region) payload.region = el.dataset.region;
    if (el.dataset.site) payload.siteId = el.dataset.site;
    if (el.dataset.step) payload.stage = el.dataset.step;
    if (el.dataset.item) payload.item = el.dataset.item;
    if (el.dataset.position) payload.position = el.dataset.position;
    if (el.dataset.useDraft) {
      payload.agent = medDraft.agent;
      payload.amount = medDraft.amount;
      payload.route = medDraft.route;
    } else {
      if (el.dataset.agent) payload.agent = el.dataset.agent;
      if (el.dataset.amount) payload.amount = el.dataset.amount;
      if (el.dataset.route) payload.route = el.dataset.route;
    }
    if (el.dataset.flow) payload.flowLpm = Number(el.dataset.flow);
    const expectedRev = el.dataset.rev ? Number(el.dataset.rev) : undefined;
    const inst = s.procedures.active.find(inst => inst.instanceId === el.dataset.procStep);
    const op = inst.interactive && procedureInteraction(inst.type, el.dataset.action, payload) ? 'engage' : 'step';
    sendAct({ type: 'procedure', scene, op, instanceId: el.dataset.procStep, action: el.dataset.action, payload, expectedRev });
  };
  root.querySelectorAll('[data-proc-step]').forEach(el => {
    el.onclick = () => triggerStep(el);

  });
  root.querySelectorAll('[data-proc-verify]').forEach(btn => {
    btn.onclick = () =>
      sendAct({
        type: 'procedure',
        scene,
        op: s.procedures.active.find(inst => inst.instanceId === btn.dataset.procVerify)?.interactive ? 'engage' : 'verify',
        action: 'verify',
        instanceId: btn.dataset.procVerify,
        expectedRev: btn.dataset.rev ? Number(btn.dataset.rev) : undefined
      });
  });
  root.querySelectorAll('[data-proc-op]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'procedure', scene, op: btn.dataset.procOp, instanceId: btn.dataset.id });
  });
  root.querySelectorAll('[data-interaction-instance]').forEach(node => {
    const inst = s.procedures.active.find(inst => inst.instanceId === node.dataset.interactionInstance);
    const challenge = inst.engagements?.[s.role] ?? inst.engagement;
    const base = { type: 'procedure', scene, instanceId: inst.instanceId, expectedRev: inst.rev };
    const needsCirculation=inst.type==='ecg_placement'&&challenge.action==='place_region'||inst.type==='med_preparation'&&challenge.action==='draw_syringe'&&inst.steps.agent!=='monitor_hold'||inst.type==='bleeding_control'&&challenge.payload.stage==='dress';
    const hasCirculation=(s.accessibleBags||[]).some(b=>(typeof b==='string'?b:b.id)==='pax_circulation');
    const eligibility = inst.type==='med_preparation'&&challenge.action==='administer'&&!s.patient?.treatmentWorkflow?.canAdminister
      ? s.patient?.treatmentWorkflow?.eligibilityNote||'Complete the required recorded checks before authorisation.' : '';
    const monitorAway = ['ecg_placement','spo2_nibp_setup'].includes(inst.type) && !s.envContext.atStation && !s.envContext.inVehicle && !['carried','patient_side'].includes(s.inventory.devices.corpuls_c3.location);
    const blockedReason = ui.busy ? 'Saving action…'
      : s.paused ? 'Paused with the shift.'
      : !s.partnerOnline ? 'Waiting for your partner to reconnect.'
      : eligibility ? eligibility
      : monitorAway ? 'Bring the Corpuls C3 to the patient to continue.'
      : needsCirculation&&!hasCirculation ? 'Bring the circulation bag to the patient to continue.'
      : s.pending ? 'Finish your current action before continuing this step.'
      : inst.type === 'patient_movement' && s.partnerPending ? 'Wait for your partner to finish their current action before moving together.'
      : s.scene.location?.driverRole === s.role ? 'You are driving. Your partner can handle this task.' : '';
    mountInteraction(node, {
      challenge, procedureType: inst.type, context: artContext(inst,s), reducedMotion: s.accessibility?.reducedMotion,
      paused: Boolean(blockedReason), blockedReason, error: ui.actionError,
      onComplete: proof => sendAct({ ...base, op: challenge.action === 'verify' ? 'verify' : 'step', action: challenge.action, payload: { ...challenge.payload, proof } }),
      onRestart: () => sendAct({ ...base, op: 'engage', action: challenge.action, payload: challenge.payload })
    });
  });
  root.querySelectorAll('[data-task-preview]').forEach(canvas=>{
    const inst=s.procedures.active.find(p=>p.instanceId===canvas.dataset.taskPreview);
    if(!inst)return;const guide=guideProcedure(inst,s),item=guide.actions[0]||{};
    previewDisposers.get(canvas)?.();
    previewDisposers.set(canvas,mountTaskPreview(canvas,{type:inst.type,action:item.verify?'verify':item.action,payload:artPayload(item),context:artContext(inst,s)}));
  });
  root.querySelectorAll('[data-device-preview]').forEach(canvas=>{
    previewDisposers.get(canvas)?.();
    previewDisposers.set(canvas,mountDevicePreview(canvas,canvas.dataset.devicePreview,s.inventory.devices[canvas.dataset.devicePreview],{patient:s.patient,role:s.role}));
  });
  root.querySelectorAll('[data-inv-move]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'inventory', scene, op: 'move_equipment', equipmentId: btn.dataset.invMove, targetLocation: btn.dataset.loc });
  });
  root.querySelectorAll('[data-inv-retrieve]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'inventory', scene, op: 'retrieve_bag', equipmentId: btn.dataset.invRetrieve });
  });
  root.querySelectorAll('[data-inv-transfer]').forEach(btn => {
    btn.onclick = () =>
      sendAct({
        type: 'inventory',
        scene,
        op: 'transfer_item',
        fromBag: 'vehicle_locker',
        fromComp: 'consumables',
        toBag: 'pax_circulation',
        toComp: btn.dataset.toComp,
        item: btn.dataset.invTransfer,
        qty: btn.dataset.invTransfer === 'ecg_electrodes' ? 2 : 1
      });
  });
  root.querySelectorAll('[data-dev]').forEach(btn => {
    if(btn.classList.contains('device-hotspot')){btn.setAttribute('aria-label',btn.textContent);btn.title=btn.textContent;btn.textContent=btn.dataset.ctrl==='power'?'⏻':'↗';}
    const operate = () => {
      let val = btn.tagName==='SELECT'?btn.value:btn.dataset.val;
      if (val === 'true') val = true;
      else if (val === 'false') val = false;
      else if (!Number.isNaN(Number(val)) && val !== '') val = Number(val);
      sendAct({ type: 'inventory', scene, op: 'control_device', deviceId: btn.dataset.dev, control: btn.dataset.ctrl, value: val });
    };
    if(btn.tagName==='SELECT')btn.onchange=operate;else btn.onclick=operate;
  });
  root.querySelectorAll('[data-cleanup-step]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'inventory', scene, op: 'cleanup_step', stepId: btn.dataset.cleanupStep });
  });
  root.querySelectorAll('[data-mdt-op]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'mdt_radio', scene, op: btn.dataset.mdtOp });
  });
  root.querySelectorAll('[data-a11y]').forEach(btn => {
    btn.onclick = () => {
      let val = btn.dataset.val;
      if (val === 'true') val = true;
      else if (val === 'false') val = false;
      sendAct({ type: 'accessibility', scene, prefs: { [btn.dataset.a11y]: val } });
    };
  });
}
