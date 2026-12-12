// V0.7b Functional Interactive Medical Procedures (SVG Schematics), PAX Bags, Equipment, Granular Decon & MDT UI
// Server-authoritative via /api/action with expectedRev validation. All clinical rules are FICTIONAL PROTOTYPE DATA.

let activePanel = null; // null | 'procedures' | 'bags' | 'equipment' | 'decon' | 'mdt' | 'a11y'
let lastSig = '';
let selectedLead = 'ra';
let medDraft = { agent: 'support_a', amount: 'A2', route: 'Route X' };

const AGENT_AMOUNTS = {
  support_a: ['A1', 'A2', 'A3'],
  support_b: ['B1', 'B2', 'B3'],
  monitor_hold: ['M0']
};

const ECG_LEADS = [
  { id: 'ra', label: 'RA', color: '#f8fafc', text: '#0f172a', cx: 68, cy: 62, hint: 'Upper Right Chest (RA)' },
  { id: 'la', label: 'LA', color: '#334155', text: '#f8fafc', cx: 172, cy: 62, hint: 'Upper Left Chest (LA)' },
  { id: 'rl', label: 'RL', color: '#22c55e', text: '#052e16', cx: 76, cy: 146, hint: 'Lower Right Flank (RL)' },
  { id: 'll', label: 'LL', color: '#ef4444', text: '#fff1f2', cx: 164, cy: 146, hint: 'Lower Left Flank (LL)' }
];

const ASSESS_ZONES = [
  { id: 'head_neuro', label: 'Head / Neuro', cx: 120, cy: 30, r: 18 },
  { id: 'chest_resp', label: 'Chest / Resp', cx: 120, cy: 78, r: 22 },
  { id: 'abdomen_pelvis', label: 'Abdomen / Pelvis', cx: 120, cy: 124, r: 21 },
  { id: 'extremities_perfusion', label: 'Extremities / Perfusion', cx: 174, cy: 112, r: 18 }
];

const TRAUMA_SITES = {
  forearm_bleed: { label: 'Forearm Bleed', cx: 180, cy: 106 },
  flank_bleed: { label: 'Flank Bleed', cx: 82, cy: 132 },
  chest_wall_seal: { label: 'Chest Wall Seal', cx: 136, cy: 76 }
};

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
    document.body.appendChild(root);
  }
  return root;
}

export function clearV07aWorkspace() {
  const root = document.getElementById('v07a-workspace');
  if (root) root.innerHTML = '';
  activePanel = null;
  lastSig = '';
}

export function renderV07aWorkspace(s, sendAct) {
  if (!s || s.finished || !s.scene) {
    clearV07aWorkspace();
    return;
  }

  const root = ensureRoot();
  const inv = s.inventory || {};
  const procs = s.procedures || { active: [], history: [] };
  const mdt = s.mdt || {};
  const contamCount = Object.values(inv.contamination || {}).filter(Boolean).length;
  const activeCount = (procs.active || []).length;
  const partnerNeedsVerify = (procs.active || []).some(
    p =>
      p.owner !== s.role &&
      p.status === 'in_progress' &&
      ((p.type === 'med_preparation' && p.steps?.labelled && !p.steps?.verified) ||
        (p.type === 'patient_movement' && (p.steps?.deployed || p.steps?.prepared) && !p.steps?.partnerLifted))
  );

  const hasGate = Boolean(s.physicalGate);
  const sig = JSON.stringify([
    activePanel,
    s.scene.id,
    s.role,
    s.actionRev,
    contamCount,
    activeCount,
    partnerNeedsVerify,
    hasGate,
    selectedLead,
    medDraft
  ]);
  if (sig === lastSig) return;
  lastSig = sig;

  const isDriver = s.scene.location?.driverRole === s.role;
  const panelHtml = activePanel ? renderPanelBody(activePanel, s, isDriver) : '';

  root.innerHTML = `
    <div class="v07a-dock" role="toolbar" aria-label="Clinical equipment controls">
      <button type="button" class="v07a-tab ${activePanel === 'procedures' ? 'on' : ''} ${partnerNeedsVerify || hasGate ? 'alert' : ''}" data-v07-tab="procedures">
        Procedures${activeCount ? ` (${activeCount})` : ''}${partnerNeedsVerify ? ' · VERIFY' : s.physicalGate?.direction === 'unload' ? ' · TRANSFER' : hasGate ? ' · LOAD' : ''}
      </button>
      <button type="button" class="v07a-tab ${activePanel === 'bags' ? 'on' : ''}" data-v07-tab="bags">PAX Bags</button>
      <button type="button" class="v07a-tab ${activePanel === 'equipment' ? 'on' : ''}" data-v07-tab="equipment">Devices</button>
      <button type="button" class="v07a-tab ${activePanel === 'decon' ? 'on' : ''} ${contamCount ? 'warn' : ''}" data-v07-tab="decon">
        Decon${contamCount ? ` (${contamCount})` : ''}
      </button>
      <button type="button" class="v07a-tab ${activePanel === 'mdt' ? 'on' : ''}" data-v07-tab="mdt">
        MDT · S${mdt.vehicleStatus ?? 2}
      </button>
      <button type="button" class="v07a-tab ${activePanel === 'a11y' ? 'on' : ''}" data-v07-tab="a11y">Hints/A11y</button>
    </div>
    ${
      activePanel
        ? `<div class="v07a-drawer" role="dialog" aria-label="${esc(activePanel)} workspace">
            <div class="v07a-drawer-head">
              <strong>${esc(panelTitle(activePanel))}</strong>
              <button type="button" class="v07a-close" data-v07-close="1" aria-label="Close panel">✕</button>
            </div>
            ${isDriver ? '<div class="v07a-note warn">Driver safety active: hands and eyes on the road while moving. Passenger operates equipment & MDT.</div>' : ''}
            <div class="v07a-drawer-body">${panelHtml}</div>
          </div>`
        : ''
    }
  `;

  bindEvents(root, s, sendAct);
}

function panelTitle(key) {
  return (
    {
      procedures: 'Interactive Clinical Workspaces (Fictional Prototype)',
      bags: 'PAX Bags & Equipment Accessibility',
      equipment: 'Medical Devices (MEDUMAT · ACCUVAC · O₂ · Stretcher)',
      decon: 'Independent 8-Surface Decontamination & Restock',
      mdt: 'MDT & Leitstelle Radio (F-RK 9202)',
      a11y: 'Accessibility & Interface Guidance'
    }[key] || 'Workspace'
  );
}

function renderPanelBody(tab, s, isDriver) {
  const dis = isDriver ? 'disabled' : '';
  const inv = s.inventory || {};
  const procs = s.procedures || { active: [], history: [] };
  const mdt = s.mdt || {};
  const env = s.envContext || { inVehicle: false, atStation: false };
  const accessibleBags = (s.accessibleBags || []).map(b => (typeof b === 'string' ? b : b.id));
  const hasPatient = Boolean(s.patient);
  const isTrauma = s.patient?.kind === 'trauma';

  if (tab === 'procedures') {
    const active = procs.active || [];
    const avail = Array.isArray(procs.available) ? procs.available : null;
    const startBtns = [
      { id: 'equipment_inspection', label: 'Station Rig Inspection' },
      { id: 'ecg_placement', label: '4-Lead ECG (SVG)' },
      { id: 'spo2_nibp_setup', label: 'SpO₂ & NIBP (SVG)' },
      { id: 'physical_assessment', label: 'Physical Exam (SVG)' },
      { id: 'patient_positioning', label: 'Patient Positioning' },
      { id: 'med_preparation', label: 'Fictional Med Prep' },
      { id: 'bleeding_control', label: 'Multi-Site Trauma Control' },
      { id: 'oxygen_ventilator_setup', label: 'Oxygen Setup' },
      { id: 'patient_movement', label: env.receivingBay ? 'Receiving Bay Stretcher Transfer' : 'Kartsana Stretcher Move' },
      { id: 'decon_cleanup', label: 'Granular Decon' }
    ]
      .filter(b => (!avail ? true : avail.includes(b.id)))
      .map(
        b =>
          `<button type="button" class="v07a-btn" data-proc-start="${b.id}" ${dis ? 'disabled' : ''}>+ ${esc(b.label)}</button>`
      )
      .join('');

    const gateBanner = s.physicalGate
      ? `<div class="v07a-note warn"><strong>PHYSICAL TRANSITION REQUIRED:</strong> ${esc(s.physicalGate.message)}</div>`
      : '';

    const ownRetrieving = s.pending?.task === 'retrieve_bag';
    const partnerRetrieving = s.partnerPending?.task === 'retrieve_bag';
    const paxInRig = !env.inVehicle && !env.atStation && !accessibleBags.includes('pax_circulation');
    const bagBanner = ownRetrieving
      ? `<div class="v07a-note warn"><strong>LOGISTICAL RETRIEVAL IN PROGRESS:</strong> ${esc(s.pending.label)} (${s.pending.remaining}s remaining)...</div>`
      : partnerRetrieving
        ? `<div class="v07a-note"><strong>PARTNER AT AMBULANCE:</strong> ${esc(s.partnerPending.label)} (${s.partnerPending.remaining}s remaining)...</div>`
        : paxInRig
          ? `<div class="v07a-note warn">
               <span>PAX Circulation bag is still in the ambulance. Send a crew member to retrieve it (4.5s) before consuming electrodes or vials.</span>
               <button type="button" class="v07a-mini" data-inv-retrieve="pax_circulation" ${dis}>Retrieve PAX Bag (4.5s)</button>
             </div>`
          : '';

    const activeCards = active.map(inst => renderActiveProcedureCard(inst, s, isDriver)).join('');
    const histList = (procs.history || [])
      .slice(-5)
      .reverse()
      .map(
        h =>
          `<li><strong>${esc(h.label)}</strong> · ${esc(h.status)} by ${esc(h.owner)}${h.verifiedBy ? ` (verified by ${esc(h.verifiedBy)})` : ''}</li>`
      )
      .join('');

    return `
      ${gateBanner}
      ${bagBanner}
      <div class="v07a-btn-row">${startBtns || '<span class="v07a-muted">No clinical procedures available in this environment.</span>'}</div>
      ${activeCards || '<p class="v07a-muted">No active interactive procedure. Start one above independently of conversation turn.</p>'}
      ${histList ? `<div class="v07a-sub"><h4>Authoritative Procedure Log</h4><ul class="v07a-list">${histList}</ul></div>` : ''}
    `;
  }

  if (tab === 'bags') {
    const envLabel = env.inVehicle ? 'Inside Ambulance (All Rig Stock Accessible)' : env.atStation ? 'At Station Bay (All Rig Stock Accessible)' : 'On Scene — Away from Ambulance (Only Carried / Patient-Side Bags Accessible)';
    const devices = Object.values(inv.devices || {})
      .map(
        d => `
        <div class="v07a-row">
          <span><strong>${esc(d.label)}</strong> <small>(${esc(d.location)})</small></span>
          <span class="v07a-mini-btns">
            <button type="button" class="v07a-mini" data-inv-move="${d.id}" data-loc="ambulance_dock" ${dis}>Rig</button>
            <button type="button" class="v07a-mini" data-inv-move="${d.id}" data-loc="carried" ${dis}>Carry</button>
            <button type="button" class="v07a-mini" data-inv-move="${d.id}" data-loc="patient_side" ${dis}>Patient</button>
          </span>
        </div>`
      )
      .join('');

    const bags = Object.values(inv.bags || {})
      .map(bag => {
        const isAcc = accessibleBags.includes(bag.id);
        const comps = Object.entries(bag.compartments || {})
          .map(([cid, comp]) => {
            const items = Object.entries(comp.items || {})
              .map(([k, v]) => `<span class="v07a-chip">${esc(k.replaceAll('_', ' '))}: <b>${v}</b></span>`)
              .join('');
            return `<div class="v07a-comp"><div class="v07a-comp-title">${esc(comp.label)}</div><div class="v07a-chips">${items}</div></div>`;
          })
          .join('');
        return `
          <div class="v07a-card">
            <div class="v07a-row">
              <strong>${esc(bag.label)}</strong>
              <span>
                <span class="v07a-chip ${isAcc ? 'clean' : 'dirty'}">${isAcc ? 'ACCESSIBLE' : 'IN AMBULANCE'}</span>
                ${!isAcc && bag.id !== 'vehicle_locker' ? `<button type="button" class="v07a-mini" data-inv-retrieve="${bag.id}" ${dis}>Retrieve → Patient</button>` : ''}
              </span>
            </div>
            ${comps}
          </div>`;
      })
      .join('');

    return `
      <div class="v07a-note">${esc(envLabel)}</div>
      <div class="v07a-sub"><h4>Equipment Locations</h4>${devices}</div>
      <div class="v07a-sub">
        <h4>Quick Supply Transfer (Wall Locker → PAX Circulation)</h4>
        <div class="v07a-btn-row">
          <button type="button" class="v07a-btn" data-inv-transfer="pressure_dressings" data-to-comp="haemorrhage" ${dis}>Move 1x Pressure Dressing → PAX</button>
          <button type="button" class="v07a-btn" data-inv-transfer="ecg_electrodes" data-to-comp="diagnostics" ${dis}>Move 2x ECG Electrodes → PAX</button>
          <button type="button" class="v07a-btn" data-inv-transfer="saline_bags" data-to-comp="treatment_fictional" ${dis}>Move 1x Saline Bag → PAX</button>
        </div>
      </div>
      <div class="v07a-sub"><h4>Interactive Compartments</h4>${bags}</div>
    `;
  }

  if (tab === 'equipment') {
    const acc = inv.devices?.accuvac || {};
    const med = inv.devices?.medumat || {};
    const oxy = inv.devices?.oxygen_unit || {};
    const str = inv.devices?.kartsana_stretcher || {};
    const chr = inv.devices?.stair_chair || {};

    return `
      <div class="v07a-card">
        <strong>ACCUVAC Suction (Fictional)</strong> · Power: <b>${acc.power ? 'ON' : 'OFF'}</b> · Catheter: <b>${acc.catheterAttached ? 'YES' : 'NO'}</b> · Canister: <b>${acc.canisterPct ?? 0}%</b> · Active: <b>${acc.active ? 'RUNNING' : 'IDLE'}</b>
        <div class="v07a-btn-row">
          <button type="button" class="v07a-btn" data-dev="accuvac" data-ctrl="power" data-val="${!acc.power}" ${dis}>Power ${acc.power ? 'Off' : 'On'}</button>
          <button type="button" class="v07a-btn" data-dev="accuvac" data-ctrl="attach_catheter" data-val="true" ${dis || acc.catheterAttached ? 'disabled' : ''}>Attach Catheter</button>
          <button type="button" class="v07a-btn" data-dev="accuvac" data-ctrl="suction_active" data-val="${!acc.active}" ${dis}>${acc.active ? 'Stop' : 'Run'} Suction</button>
        </div>
      </div>
      <div class="v07a-card">
        <strong>MEDUMAT Ventilator (Fictional)</strong> · Power: <b>${med.power ? 'ON' : 'OFF'}</b> · Mode: <b>${esc(med.mode)}</b> · Rate: <b>${med.ratePerMin}/min</b> · Vol: <b>${med.tidalVolumeMl} mL</b> · Connected: <b>${med.connected ? 'YES' : 'NO'}</b>
        <div class="v07a-btn-row">
          <button type="button" class="v07a-btn" data-dev="medumat" data-ctrl="power" data-val="${!med.power}" ${dis}>Power ${med.power ? 'Off' : 'On'}</button>
          <button type="button" class="v07a-btn" data-dev="medumat" data-ctrl="mode" data-val="assisted_sim" ${dis}>Assisted Sim</button>
          <button type="button" class="v07a-btn" data-dev="medumat" data-ctrl="connect" data-val="${!med.connected}" ${dis}>${med.connected ? 'Disconnect' : 'Connect'}</button>
        </div>
      </div>
      <div class="v07a-card">
        <strong>Oxygen Cylinder (Fictional)</strong> · Level: <b>${oxy.cylinderPct}%</b> · Mask: <b>${oxy.maskAttached ? 'YES' : 'NO'}</b> · Flow: <b>${oxy.flowLpm} L/min</b>
        <div class="v07a-btn-row">
          <button type="button" class="v07a-btn" data-dev="oxygen_unit" data-ctrl="attach_mask" data-val="true" ${dis || oxy.maskAttached ? 'disabled' : ''}>Attach Mask</button>
          <button type="button" class="v07a-btn" data-dev="oxygen_unit" data-ctrl="flow" data-val="6" ${dis}>Set 6 L/min</button>
          <button type="button" class="v07a-btn" data-dev="oxygen_unit" data-ctrl="flow" data-val="12" ${dis}>Set 12 L/min</button>
          <button type="button" class="v07a-btn" data-dev="oxygen_unit" data-ctrl="flow" data-val="0" ${dis}>Flow Off</button>
        </div>
      </div>
      <div class="v07a-card">
        <strong>Kartsana Stretcher</strong> · State: <b>${esc(str.state)}</b> · Rails: <b>${str.railsUp ? 'UP' : 'DOWN'}</b> · Belts: <b>${str.beltsLatched ? 'LATCHED' : 'OPEN'}</b> · Crew Lift: <b>${(str.coordinatedBy || []).length}/2</b>
        <div class="v07a-btn-row">
          <button type="button" class="v07a-btn" data-dev="kartsana_stretcher" data-ctrl="deploy" data-val="true" ${dis}>Deploy</button>
          <button type="button" class="v07a-btn" data-dev="kartsana_stretcher" data-ctrl="load" data-val="true" ${dis}>Coordinate Lift</button>
          <button type="button" class="v07a-btn" data-dev="kartsana_stretcher" data-ctrl="rails" data-val="true" ${dis}>Rails Up</button>
          <button type="button" class="v07a-btn" data-dev="kartsana_stretcher" data-ctrl="belts" data-val="true" ${dis}>Latch Belts</button>
          <button type="button" class="v07a-btn" data-dev="kartsana_stretcher" data-ctrl="dock" data-val="true" ${dis}>Dock in Rig</button>
        </div>
      </div>
      <div class="v07a-card">
        <strong>Stair Chair</strong> · State: <b>${esc(chr.state)}</b>
        <div class="v07a-btn-row">
          <button type="button" class="v07a-btn" data-dev="stair_chair" data-ctrl="deploy" data-val="true" ${dis}>Deploy</button>
          <button type="button" class="v07a-btn" data-dev="stair_chair" data-ctrl="coordinate" data-val="true" ${dis}>Coordinate Carry</button>
          <button type="button" class="v07a-btn" data-dev="stair_chair" data-ctrl="stow" data-val="true" ${dis}>Stow</button>
        </div>
      </div>
    `;
  }

  if (tab === 'decon') {
    const surfaces = Object.entries(inv.contamination || {})
      .map(
        ([k, dirty]) =>
          `<div class="v07a-decon-tile ${dirty ? 'dirty' : 'clean'}"><span>${esc(k.replaceAll('_', ' '))}</span><b>${dirty ? 'CONTAMINATED' : 'CLEAN'}</b></div>`
      )
      .join('');

    const steps = [
      ['remove_ppe', 'Remove My PPE'],
      ['change_clothing', 'Change My Uniform'],
      ['dispose_supplies', 'Dispose Used Supplies'],
      ['clean_equipment', 'Clean Corpuls C3'],
      ['clean_stretcher', 'Clean Stretcher'],
      ['clean_vehicle', 'Clean Vehicle'],
      ['replace_ppe', 'Replace Fresh PPE'],
      ['restock_supplies', 'Restock PAX Bags (Supplies Only)'],
      ['confirm_readiness', 'Confirm Vehicle Readiness']
    ]
      .map(([id, label]) => `<button type="button" class="v07a-btn" data-cleanup-step="${id}" ${dis}>${esc(label)}</button>`)
      .join('');

    return `
      <p class="v07a-muted">Each contamination surface clears independently. Restocking supplies does NOT clean contaminated surfaces.</p>
      <div class="v07a-decon-grid">${surfaces}</div>
      <div class="v07a-btn-row" style="margin-top:8px">${steps}</div>
      <div class="v07a-note">Vehicle Readiness Confirmed: <b>${inv.vehicleReadinessConfirmed ? 'YES' : 'NO'}</b></div>
    `;
  }

  if (tab === 'mdt') {
    const canPreAlert = Boolean(s.patient || mdt.incidentId);
    const resHtml = Object.values(mdt.resources || {})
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
      <div class="v07a-sub"><h4>Supporting Resources</h4><ul class="v07a-list">${resHtml}</ul></div>
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-mdt-op="request_nef_eta" ${dis}>Radio: Request NEF ETA</button>
        <button type="button" class="v07a-btn" data-mdt-op="pre_alert_hospital" ${dis || !canPreAlert ? 'disabled' : ''}>Radio: Pre-Alert Hospital</button>
        <button type="button" class="v07a-btn" data-mdt-op="request_driver_jonas" ${dis}>Radio: Confirm Jonas</button>
      </div>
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
        <button type="button" class="v07a-btn" data-a11y="injuryIntensity" data-val="${a.injuryIntensity === 'low' ? 'standard' : 'low'}">Injury Visual Intensity: ${esc(a.injuryIntensity || 'standard')}</button>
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

function renderActiveProcedureCard(inst, s, isDriver) {
  const dis = isDriver ? 'disabled' : '';
  const isOwner = inst.owner === s.role;
  const paused = inst.status === 'interrupted';
  const id = inst.instanceId;
  const rev = inst.rev ?? 1;
  const hintsOn = Boolean(s.accessibility?.hintsEnabled);
  const canAct = !isDriver && !paused && isOwner;

  let body = '';
  if (inst.type === 'ecg_placement') {
    const p = inst.steps?.placed || {};
    const trayHtml = ECG_LEADS.map(
      l => `
        <button type="button" class="v07a-lead-chip ${selectedLead === l.id ? 'sel' : ''} ${p[l.id] ? 'placed' : ''}"
          draggable="true" data-lead-select="${l.id}" data-proc-id="${esc(id)}" ${!canAct ? 'disabled' : ''}>
          <span class="v07a-dot" style="background:${l.color};border:1px solid #475569"></span>
          ${l.label}${p[l.id] ? ' ✓' : ''}
        </button>`
    ).join('');

    const targetsSvg = ECG_LEADS.map(l => {
      const placed = Boolean(p[l.id]);
      const fill = placed ? l.color : 'rgba(148,163,184,0.18)';
      const stroke = placed ? '#38bdf8' : hintsOn ? '#fbbf24' : '#64748b';
      const txt = placed ? l.label : hintsOn ? l.label : '•';
      return `
        <g class="v07a-svg-zone ${placed ? 'placed' : ''}" data-svg-drop="ecg" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="${placed ? 'remove_region' : 'place_region'}" data-region="${l.id}" tabindex="0" role="button" aria-label="${esc(placed ? `Remove ${l.label}` : `Place lead at ${l.hint}`)}">
          <circle cx="${l.cx}" cy="${l.cy}" r="16" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-dasharray="${placed ? '0' : '4 2'}" />
          <text x="${l.cx}" y="${l.cy + 4}" text-anchor="middle" font-size="10" font-weight="700" fill="${placed ? l.text : '#e2e8f0'}">${txt}</text>
        </g>`;
    }).join('');

    body = `
      <div class="v07a-schematic-wrap">
        <div class="v07a-sensor-tray" aria-label="ECG Electrode Tray">
          <small>1. Pick or drag electrode:</small>
          <div class="v07a-btn-row">${trayHtml}</div>
          ${hintsOn ? '<small class="v07a-hint">Hint: RA upper-right, LA upper-left, RL lower-right, LL lower-left. Click placed pad to remove.</small>' : '<small class="v07a-muted">Drag an electrode onto the schematic torso or click a target zone (click placed pad to remove).</small>'}
        </div>
        <svg class="v07a-svg" viewBox="0 0 240 190" role="img" aria-label="Schematic patient torso for 4-lead ECG placement">
          <rect x="6" y="6" width="228" height="178" rx="12" fill="#0b1322" stroke="#243248" />
          <circle cx="120" cy="24" r="14" fill="#1e293b" stroke="#475569" stroke-width="1.5" />
          <path d="M58 46 Q120 38 182 46 L192 122 L176 124 L172 174 L68 174 L64 124 L48 122 Z" fill="#152033" stroke="#475569" stroke-width="1.5" />
          ${targetsSvg}
        </svg>
      </div>
      <div class="v07a-row" style="margin-top:6px">
        <small>Signal: <b class="${inst.steps?.signalQuality === 'clean' ? 'ok' : ''}">${esc(inst.steps?.signalQuality)}</b> · Rev ${rev}</small>
        <button type="button" class="v07a-btn primary" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="confirm_connection" ${!canAct ? 'disabled' : ''}>Confirm ECG Connection</button>
      </div>
    `;
  } else if (inst.type === 'spo2_nibp_setup') {
    const p = inst.steps?.placed || {};
    const zones = [
      { id: 'upper_arm_cuff', label: 'NIBP Arm Cuff', x: 34, y: 52, w: 72, h: 42 },
      { id: 'finger_sensor', label: 'SpO₂ Finger Clip', x: 34, y: 112, w: 72, h: 36 },
      { id: 'hose_lock', label: 'C3 Hose Lock', x: 140, y: 74, w: 76, h: 48 }
    ];
    body = `
      <svg class="v07a-svg" viewBox="0 0 240 165" role="img" aria-label="Schematic SpO2 and NIBP sensor setup">
        <rect x="6" y="6" width="228" height="153" rx="12" fill="#0b1322" stroke="#243248" />
        <line x1="106" y1="73" x2="140" y2="96" stroke="${p.hose_lock ? '#38bdf8' : '#475569'}" stroke-width="3" stroke-dasharray="${p.hose_lock ? '0' : '5 3'}" />
        ${zones
          .map(
            z => `
            <g class="v07a-svg-zone ${p[z.id] ? 'placed' : ''}" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="place_region" data-region="${z.id}" tabindex="0" role="button" aria-label="${esc(z.label)}">
              <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="8" fill="${p[z.id] ? '#14532d' : '#1e293b'}" stroke="${p[z.id] ? '#22c55e' : '#64748b'}" stroke-width="1.8" />
              <text x="${z.x + z.w / 2}" y="${z.y + z.h / 2 + 4}" text-anchor="middle" font-size="9" fill="#f8fafc">${esc(z.label)} ${p[z.id] ? '✓' : ''}</text>
            </g>`
          )
          .join('')}
      </svg>
      <div class="v07a-row" style="margin-top:6px">
        <small>Connections: ${Object.values(p).filter(Boolean).length}/3 · Rev ${rev}</small>
        <button type="button" class="v07a-btn primary" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="confirm_connection" ${!canAct ? 'disabled' : ''}>Confirm SpO₂ & NIBP</button>
      </div>
    `;
  } else if (inst.type === 'physical_assessment') {
    const ex = inst.steps?.inspected || {};
    const f = inst.steps?.findings || {};
    const findingsHtml = Object.entries(f)
      .map(([k, v]) => `<li><b>${esc(k.replaceAll('_', ' '))}:</b> ${esc(v)}</li>`)
      .join('');
    const inspectedCount = Object.values(ex).filter(Boolean).length;
    body = `
      <svg class="v07a-svg" viewBox="0 0 240 175" role="img" aria-label="Schematic body map for physical assessment">
        <rect x="6" y="6" width="228" height="163" rx="12" fill="#0b1322" stroke="#243248" />
        <path d="M96 52 L144 52 L152 146 L88 146 Z" fill="#152033" stroke="#475569" stroke-width="1.5" />
        ${ASSESS_ZONES.map(
          z => `
          <g class="v07a-svg-zone ${ex[z.id] ? 'placed' : ''}" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="inspect_region" data-region="${z.id}" tabindex="0" role="button" aria-label="Examine ${esc(z.label)}">
            <circle cx="${z.cx}" cy="${z.cy}" r="${z.r}" fill="${ex[z.id] ? '#0c4a6e' : '#1e293b'}" stroke="${ex[z.id] ? '#38bdf8' : '#64748b'}" stroke-width="1.8" />
            <text x="${z.cx}" y="${z.cy + 3}" text-anchor="middle" font-size="7.5" fill="#f8fafc">${esc(z.label.split(' ')[0])}${ex[z.id] ? ' ✓' : ''}</text>
          </g>`
        ).join('')}
      </svg>
      ${findingsHtml ? `<ul class="v07a-list" style="margin-top:6px">${findingsHtml}</ul>` : '<p class="v07a-muted">Click schematic body zones to examine and record authoritative findings.</p>'}
      <div class="v07a-row" style="margin-top:6px">
        <small>Inspected: ${inspectedCount}/4 · Rev ${rev}</small>
        <button type="button" class="v07a-btn primary" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="complete_assessment" ${!canAct || inspectedCount === 0 ? 'disabled' : ''}>Record Assessment</button>
      </div>
    `;
  } else if (inst.type === 'med_preparation') {
    const st = inst.steps || {};
    const snap = inst.verifiedSnapshot;
    const amounts = AGENT_AMOUNTS[medDraft.agent] || ['A1', 'A2', 'A3'];
    if (!amounts.includes(medDraft.amount)) medDraft.amount = amounts[0];
    const fillPct = st.drawn ? 100 : st.agent ? 35 : 0;

    body = `
      ${st.invalidatedReason ? `<div class="v07a-note warn"><strong>VERIFICATION INVALIDATED:</strong> ${esc(st.invalidatedReason)}</div>` : ''}
      <div class="v07a-med-grid">
        <label>Fictional Agent:
          <select class="v07a-select" data-med-field="agent" ${!canAct ? 'disabled' : ''}>
            <option value="support_a" ${medDraft.agent === 'support_a' ? 'selected' : ''}>Simulation Agent A (support_a)</option>
            <option value="support_b" ${medDraft.agent === 'support_b' ? 'selected' : ''}>Simulation Agent B (support_b)</option>
            <option value="monitor_hold" ${medDraft.agent === 'monitor_hold' ? 'selected' : ''}>Hold & Monitor (monitor_hold)</option>
          </select>
        </label>
        <label>Quantity:
          <select class="v07a-select" data-med-field="amount" ${!canAct ? 'disabled' : ''}>
            ${amounts.map(a => `<option value="${a}" ${medDraft.amount === a ? 'selected' : ''}>${a}</option>`).join('')}
          </select>
        </label>
        <label>Route:
          <select class="v07a-select" data-med-field="route" ${!canAct ? 'disabled' : ''}>
            <option value="Route X" ${medDraft.route === 'Route X' ? 'selected' : ''}>Route X</option>
            <option value="Route Y" ${medDraft.route === 'Route Y' ? 'selected' : ''}>Route Y</option>
          </select>
        </label>
      </div>
      <div class="v07a-syringe-bar" aria-label="Schematic preparation fill">
        <div class="v07a-syringe-fill" style="width:${fillPct}%"></div>
        <span>${st.agent ? `${esc(st.agent)} · ${esc(st.amount)} · ${esc(st.route)}` : 'Unconfigured'} · PrepRev ${st.prepRev ?? 0}</span>
      </div>
      <div class="v07a-note">
        Drawn: <b>${st.drawn ? 'YES' : 'NO'}</b> · Labelled: <b>${st.labelled ? `YES (L${st.labelRev})` : 'NO'}</b> ·
        Verified: <b>${st.verified && snap ? `YES by ${esc(snap.verifiedBy)} (${esc(snap.agent)} ${esc(snap.amount)} ${esc(snap.route)})` : 'PENDING'}</b>
      </div>
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="select_agent" data-use-draft="1" ${!canAct ? 'disabled' : ''}>1. Apply Config</button>
        <button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="draw_syringe" ${!canAct || !st.agent || st.drawn ? 'disabled' : ''}>2. Draw Fictional Syringe</button>
        <button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="label_item" ${!canAct || !st.drawn || st.labelled ? 'disabled' : ''}>3. Confirm Label</button>
        ${!isOwner ? `<button type="button" class="v07a-btn primary" data-proc-verify="${esc(id)}" data-rev="${rev}" ${dis || paused || !st.labelled || st.verified ? 'disabled' : ''}>4. Verify Partner’s Prep</button>` : '<span class="v07a-chip">Partner verifies immutable snapshot</span>'}
        ${s.role === 'liv' ? `<button type="button" class="v07a-btn primary" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="administer" ${dis || paused || !st.verified ? 'disabled' : ''}>5. Authorise & Administer (Liv)</button>` : ''}
      </div>
    `;
  } else if (inst.type === 'bleeding_control') {
    const sites = inst.steps?.sites || {};
    const siteRows = Object.entries(sites)
      .map(
        ([siteKey, st]) => `
        <div class="v07a-comp">
          <div class="v07a-row">
            <strong>${esc(st.label || TRAUMA_SITES[siteKey]?.label || siteKey)}</strong>
            <span class="v07a-chip ${st.status === 'dressed' ? 'clean' : 'dirty'}">${esc(st.status === 'dressed' ? 'SECURED' : st.status === 'pressure' ? 'PRESSURE HELD' : 'ACTIVE BLEED')}</span>
          </div>
          <div class="v07a-btn-row">
            <button type="button" class="v07a-mini" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="treat_site" data-site="${siteKey}" data-step="pressure" ${!canAct || (st.status !== 'uninspected' && st.status !== 'active') ? 'disabled' : ''}>1. Direct Pressure ${(st.status === 'pressure' || st.status === 'dressed') ? '✓' : ''}</button>
            <button type="button" class="v07a-mini" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="treat_site" data-site="${siteKey}" data-step="dress" ${!canAct || st.status !== 'pressure' ? 'disabled' : ''}>2. Dress & Secure ${st.status === 'dressed' ? '✓' : ''}</button>
          </div>
        </div>`
      )
      .join('');
    body = `<div>${siteRows}</div>`;
  } else if (inst.type === 'patient_movement') {
    const st = inst.steps || {};
    body = st.direction === 'unload' ? `
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="prepare_unload" ${!canAct || st.prepared ? 'disabled' : ''}>1. Prepare to Unload ${st.prepared ? '✓' : ''}</button>
        ${!isOwner ? `<button type="button" class="v07a-btn primary" data-proc-verify="${esc(id)}" data-rev="${rev}" ${dis || paused || !st.prepared || st.partnerLifted ? 'disabled' : ''}>2. Partner Confirm Unload ${st.partnerLifted ? '✓' : ''}</button>` : `<span class="v07a-chip">Partner: ${st.partnerLifted ? '✓' : 'Pending'}</span>`}
        <button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="unload" ${!canAct || !st.partnerLifted || st.unloaded ? 'disabled' : ''}>3. Unload to Bay ${st.unloaded ? '✓' : ''}</button>
        <button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="move_to_receiving" ${!canAct || !st.unloaded || st.moved ? 'disabled' : ''}>4. Move Into Receiving ${st.moved ? '✓' : ''}</button>
        <button type="button" class="v07a-btn primary" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="transfer_to_staff" ${!canAct || !st.moved ? 'disabled' : ''}>5. Transfer to Receiving Staff</button>
      </div>
    ` : `
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="deploy" ${dis || paused || st.deployed ? 'disabled' : ''}>1. Deploy Stretcher ${st.deployed ? '✓' : ''}</button>
        ${!isOwner ? `<button type="button" class="v07a-btn primary" data-proc-verify="${esc(id)}" data-rev="${rev}" ${dis || paused || !st.deployed || st.partnerLifted ? 'disabled' : ''}>2. Partner Confirm Lift ${st.partnerLifted ? '✓' : ''}</button>` : `<span class="v07a-chip">Partner Lift: ${st.partnerLifted ? '✓' : 'Pending'}</span>`}
        <button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="rails_belts" ${dis || paused || !st.deployed || st.beltsLatched ? 'disabled' : ''}>3. Rails & Belts ${st.beltsLatched ? '✓' : ''}</button>
        <button type="button" class="v07a-btn primary" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="dock" ${dis || paused || !st.partnerLifted || !st.beltsLatched ? 'disabled' : ''}>4. Dock in Rig</button>
      </div>
    `;
  } else if (inst.type === 'oxygen_ventilator_setup') {
    const st = inst.steps || {};
    body = `
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="attach_mask" ${!canAct || st.maskAttached ? 'disabled' : ''}>1. Attach O₂ Mask ${st.maskAttached ? '✓' : ''}</button>
        <button type="button" class="v07a-btn primary" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="set_flow" data-flow="6" ${!canAct || !st.maskAttached ? 'disabled' : ''}>2. Open 6 L/min Flow</button>
      </div>
    `;
  } else if (inst.type === 'equipment_inspection') {
    const chk = inst.steps?.checked || {};
    const items = [
      { id: 'corpuls_battery', label: 'Corpuls C3 Battery & Self-Test' },
      { id: 'pax_seals', label: 'PAX Bag Seals & Supplies' },
      { id: 'oxygen_pressure', label: 'O₂ Cylinder Pressure' },
      { id: 'ppe_stock', label: 'PPE & Gloves Stock' }
    ];
    const doneCount = items.filter(i => chk[i.id]).length;
    body = `
      <div class="v07a-btn-row">
        ${items
          .map(
            it =>
              `<button type="button" class="v07a-btn" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="inspect_item" data-item="${it.id}" ${!canAct || chk[it.id] ? 'disabled' : ''}>${esc(it.label)} ${chk[it.id] ? '✓' : ''}</button>`
          )
          .join('')}
      </div>
      <div class="v07a-row" style="margin-top:6px">
        <small>Checked: ${doneCount}/${items.length} · Rev ${rev}</small>
        <button type="button" class="v07a-btn primary" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="confirm_inspection" ${!canAct || doneCount < items.length ? 'disabled' : ''}>Confirm Vehicle Readiness</button>
      </div>
    `;
  } else if (inst.type === 'patient_positioning') {
    const curPos = inst.steps?.position || 'baseline';
    const positions = [
      { id: 'supine', label: 'Supine (Flat)' },
      { id: 'leg_elevation', label: 'Supine + Leg Elevation' },
      { id: 'semi_recumbent', label: 'Semi-Recumbent (30°)' }
    ];
    body = `
      <div class="v07a-note">Current position: <b>${esc(curPos)}</b></div>
      <div class="v07a-btn-row">
        ${positions
          .map(
            pos =>
              `<button type="button" class="v07a-btn primary" data-proc-step="${esc(id)}" data-rev="${rev}" data-action="set_position" data-position="${pos.id}" ${!canAct ? 'disabled' : ''}>${esc(pos.label)}</button>`
          )
          .join('')}
      </div>
    `;
  }

  return `
    <div class="v07a-card active-proc" data-proc-id="${esc(id)}">
      <div class="v07a-row">
        <strong>${esc(inst.label)}</strong>
        <small>Owner: ${esc(inst.owner)} · ${esc(inst.status)} · r${rev}</small>
      </div>
      ${body}
      <div class="v07a-mini-btns" style="margin-top:6px">
        ${paused ? `<button type="button" class="v07a-mini" data-proc-op="resume" data-id="${esc(id)}">Resume</button>` : `<button type="button" class="v07a-mini" data-proc-op="interrupt" data-id="${esc(id)}">Pause / Interrupt</button>`}
        <button type="button" class="v07a-mini" data-proc-op="cancel" data-id="${esc(id)}">Cancel</button>
      </div>
    </div>
  `;
}

function bindEvents(root, s, sendAct) {
  const scene = s.scene.id;
  root.querySelectorAll('[data-v07-tab]').forEach(btn => {
    btn.onclick = () => {
      const k = btn.dataset.v07Tab;
      activePanel = activePanel === k ? null : k;
      lastSig = '';
      renderV07aWorkspace(s, sendAct);
    };
  });
  const closeBtn = root.querySelector('[data-v07-close]');
  if (closeBtn) {
    closeBtn.onclick = () => {
      activePanel = null;
      lastSig = '';
      renderV07aWorkspace(s, sendAct);
    };
  }
  root.querySelectorAll('[data-lead-select]').forEach(btn => {
    btn.onclick = () => {
      selectedLead = btn.dataset.leadSelect;
      lastSig = '';
      renderV07aWorkspace(s, sendAct);
    };
    btn.ondragstart = ev => {
      selectedLead = btn.dataset.leadSelect;
      ev.dataTransfer?.setData('text/plain', selectedLead);
    };
  });
  root.querySelectorAll('[data-med-field]').forEach(sel => {
    sel.onchange = () => {
      medDraft = { ...medDraft, [sel.dataset.medField]: sel.value };
      lastSig = '';
      renderV07aWorkspace(s, sendAct);
    };
  });
  root.querySelectorAll('[data-proc-start]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'procedure', scene, op: 'start', procedureType: btn.dataset.procStart });
  });
  const triggerStep = el => {
    const payload = {};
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
    sendAct({ type: 'procedure', scene, op: 'step', instanceId: el.dataset.procStep, action: el.dataset.action, payload, expectedRev });
  };
  root.querySelectorAll('[data-proc-step]').forEach(el => {
    el.onclick = () => triggerStep(el);
    el.onkeydown = ev => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        triggerStep(el);
      }
    };
    if (el.dataset.svgDrop === 'ecg') {
      el.ondragover = ev => ev.preventDefault();
      el.ondrop = ev => {
        ev.preventDefault();
        triggerStep(el);
      };
    }
  });
  root.querySelectorAll('[data-proc-verify]').forEach(btn => {
    btn.onclick = () =>
      sendAct({
        type: 'procedure',
        scene,
        op: 'verify',
        instanceId: btn.dataset.procVerify,
        expectedRev: btn.dataset.rev ? Number(btn.dataset.rev) : undefined
      });
  });
  root.querySelectorAll('[data-proc-op]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'procedure', scene, op: btn.dataset.procOp, instanceId: btn.dataset.id });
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
    btn.onclick = () => {
      let val = btn.dataset.val;
      if (val === 'true') val = true;
      else if (val === 'false') val = false;
      else if (!Number.isNaN(Number(val)) && val !== '') val = Number(val);
      sendAct({ type: 'inventory', scene, op: 'control_device', deviceId: btn.dataset.dev, control: btn.dataset.ctrl, value: val });
    };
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
