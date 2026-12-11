// V0.7a Functional Interactive Medical Procedures, PAX Bags, Equipment, Granular Decon & MDT UI
// Separated from cinematic media; server-authoritative via /api/act. All clinical rules are FICTIONAL PROTOTYPE DATA.

let activePanel = null; // null | 'procedures' | 'bags' | 'equipment' | 'decon' | 'mdt' | 'a11y'
let lastSig = '';
let medDraft = { agent: 'agent_a', amount: 'A2', route: 'Route X' };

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
    p => p.owner !== s.role && p.status === 'in_progress' && ((p.type === 'med_preparation' && p.steps?.labelled && !p.steps?.verified) || (p.type === 'patient_movement' && p.steps?.deployed && !p.steps?.partnerLifted))
  );

  const sig = JSON.stringify([
    activePanel,
    s.scene.id,
    s.role,
    s.actionRev,
    contamCount,
    activeCount,
    partnerNeedsVerify,
    medDraft
  ]);
  if (sig === lastSig) return;
  lastSig = sig;

  const isDriver = s.scene.location?.driverRole === s.role;
  const panelHtml = activePanel ? renderPanelBody(activePanel, s, isDriver) : '';

  root.innerHTML = `
    <div class="v07a-dock" role="toolbar" aria-label="Clinical equipment controls">
      <button type="button" class="v07a-tab ${activePanel === 'procedures' ? 'on' : ''} ${partnerNeedsVerify ? 'alert' : ''}" data-v07-tab="procedures">
        Procedures${activeCount ? ` (${activeCount})` : ''}${partnerNeedsVerify ? ' · VERIFY' : ''}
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
      procedures: 'Interactive Procedures (Fictional Prototype)',
      bags: 'PAX Bags & Persistent Inventory',
      equipment: 'Medical Devices (MEDUMAT · ACCUVAC · O₂ · Stretcher)',
      decon: 'Independent Decontamination & Restock',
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

  if (tab === 'procedures') {
    const active = procs.active || [];
    const hasPatient = Boolean(s.patient);
    const startBtns = [
      { id: 'ecg_placement', label: '4-Lead ECG Placement', needPat: true },
      { id: 'spo2_nibp_setup', label: 'SpO₂ & NIBP Setup', needPat: true },
      { id: 'med_preparation', label: 'Fictional Med Prep & Verify', needPat: true },
      { id: 'bleeding_control', label: 'Haemorrhage Control', needPat: true },
      { id: 'oxygen_ventilator_setup', label: 'Oxygen Setup', needPat: false },
      { id: 'patient_movement', label: 'Kartsana Stretcher Move', needPat: false },
      { id: 'decon_cleanup', label: 'Granular Decon Session', needPat: false }
    ]
      .map(
        b =>
          `<button type="button" class="v07a-btn" data-proc-start="${b.id}" ${dis || (b.needPat && !hasPatient) ? 'disabled' : ''}>+ ${esc(b.label)}</button>`
      )
      .join('');

    const activeCards = active.map(inst => renderActiveProcedureCard(inst, s, isDriver)).join('');
    const histList = (procs.history || [])
      .slice(-5)
      .reverse()
      .map(h => `<li><strong>${esc(h.label)}</strong> · ${esc(h.status)} by ${esc(h.owner)}${h.verifiedBy ? ` (verified by ${esc(h.verifiedBy)})` : ''}</li>`)
      .join('');

    return `
      <div class="v07a-btn-row">${startBtns}</div>
      ${activeCards || '<p class="v07a-muted">No active interactive procedure. Start one above independently of conversation turn.</p>'}
      ${histList ? `<div class="v07a-sub"><h4>Authoritative Procedure Log</h4><ul class="v07a-list">${histList}</ul></div>` : ''}
    `;
  }

  if (tab === 'bags') {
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
        const comps = Object.entries(bag.compartments || {})
          .map(([cid, comp]) => {
            const items = Object.entries(comp.items || {})
              .map(([k, v]) => `<span class="v07a-chip">${esc(k.replaceAll('_', ' '))}: <b>${v}</b></span>`)
              .join('');
            return `<div class="v07a-comp"><div class="v07a-comp-title">${esc(comp.label)}</div><div class="v07a-chips">${items}</div></div>`;
          })
          .join('');
        return `<div class="v07a-card"><div class="v07a-row"><strong>${esc(bag.label)}</strong><small>${esc(bag.location)}</small></div>${comps}</div>`;
      })
      .join('');

    return `
      <div class="v07a-sub">
        <h4>Equipment Locations</h4>
        ${devices}
      </div>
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
        <strong>ACCUVAC Suction (Fictional)</strong> · Power: <b>${acc.power ? 'ON' : 'OFF'}</b> · Catheter: <b>${acc.catheterAttached ? 'YES' : 'NO'}</b> · Vacuum: <b>${esc(acc.vacuumLevel)}</b> · Active: <b>${acc.active ? 'RUNNING' : 'IDLE'}</b>
        <div class="v07a-btn-row">
          <button type="button" class="v07a-btn" data-dev="accuvac" data-ctrl="power" data-val="${!acc.power}" ${dis}>Power ${acc.power ? 'Off' : 'On'}</button>
          <button type="button" class="v07a-btn" data-dev="accuvac" data-ctrl="attach_catheter" data-val="true" ${dis || acc.catheterAttached ? 'disabled' : ''}>Attach Catheter</button>
          <button type="button" class="v07a-btn" data-dev="accuvac" data-ctrl="suction_active" data-val="${!acc.active}" ${dis}>${acc.active ? 'Stop' : 'Run'} Suction</button>
        </div>
      </div>
      <div class="v07a-card">
        <strong>MEDUMAT Ventilator (Fictional)</strong> · Power: <b>${med.power ? 'ON' : 'OFF'}</b> · Mode: <b>${esc(med.mode)}</b> · Rate: <b>${med.ratePerMin}/min</b> · Vol: <b>${med.tidalVolumeMl} mL</b>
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
          <button type="button" class="v07a-btn" data-dev="oxygen_unit" data-ctrl="flow" data-val="0" ${dis}>Flow Off</button>
        </div>
      </div>
      <div class="v07a-card">
        <strong>Kartsana Stretcher</strong> · State: <b>${esc(str.state)}</b> · Rails: <b>${str.railsUp ? 'UP' : 'DOWN'}</b> · Belts: <b>${str.beltsLatched ? 'LATCHED' : 'OPEN'}</b>
        <div class="v07a-btn-row">
          <button type="button" class="v07a-btn" data-dev="kartsana_stretcher" data-ctrl="deploy" data-val="true" ${dis}>Deploy</button>
          <button type="button" class="v07a-btn" data-dev="kartsana_stretcher" data-ctrl="load" data-val="true" ${dis}>Load</button>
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
          `<span class="v07a-chip ${dirty ? 'dirty' : 'clean'}">${esc(k.replaceAll('_', ' '))}: <b>${dirty ? 'CONTAMINATED' : 'CLEAN'}</b></span>`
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
      <div class="v07a-chips">${surfaces}</div>
      <div class="v07a-btn-row" style="margin-top:8px">${steps}</div>
      <div class="v07a-note">Vehicle Readiness Confirmed: <b>${inv.vehicleReadinessConfirmed ? 'YES' : 'NO'}</b></div>
    `;
  }

  if (tab === 'mdt') {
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
        <button type="button" class="v07a-btn" data-mdt-op="pre_alert_hospital" ${dis}>Radio: Pre-Alert Hospital</button>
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
          <li><b>Simulation Agent A:</b> Standard test protocol (A1/A2 · Route X/Y). Requires partner verification + Liv authorisation.</li>
          <li><b>Simulation Agent B:</b> Alternative test protocol (B1/B2 · Route X/Y). Check fictional flag before administration.</li>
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

  let body = '';
  if (inst.type === 'ecg_placement') {
    const p = inst.steps?.placed || {};
    body = `
      <div class="v07a-torso" role="group" aria-label="Schematic ECG placement regions">
        ${['ra', 'la', 'rl', 'll']
          .map(
            r =>
              `<button type="button" class="v07a-region ${p[r] ? 'done' : ''}" data-proc-step="${id}" data-action="place_region" data-region="${r}" ${dis || paused || !isOwner ? 'disabled' : ''}>${r.toUpperCase()} ${p[r] ? '✓' : ''}</button>`
          )
          .join('')}
      </div>
      <div class="v07a-row"><small>Signal: <b>${esc(inst.steps?.signalQuality)}</b></small>
        <button type="button" class="v07a-btn primary" data-proc-step="${id}" data-action="confirm_connection" ${dis || paused || !isOwner ? 'disabled' : ''}>Confirm ECG Connection</button>
      </div>
    `;
  } else if (inst.type === 'spo2_nibp_setup') {
    const p = inst.steps?.placed || {};
    body = `
      <div class="v07a-btn-row">
        ${[
          ['finger_sensor', 'SpO₂ Finger Clip'],
          ['upper_arm_cuff', 'NIBP Arm Cuff'],
          ['hose_lock', 'C3 Hose Lock']
        ]
          .map(
            ([r, lbl]) =>
              `<button type="button" class="v07a-region ${p[r] ? 'done' : ''}" data-proc-step="${id}" data-action="place_region" data-region="${r}" ${dis || paused || !isOwner ? 'disabled' : ''}>${esc(lbl)} ${p[r] ? '✓' : ''}</button>`
          )
          .join('')}
      </div>
      <button type="button" class="v07a-btn primary" data-proc-step="${id}" data-action="confirm_connection" ${dis || paused || !isOwner ? 'disabled' : ''}>Confirm SpO₂ & NIBP</button>
    `;
  } else if (inst.type === 'med_preparation') {
    const st = inst.steps || {};
    body = `
      <div class="v07a-note">Agent: <b>${esc(st.agent || 'none')}</b> · Amt: <b>${esc(st.amount || '—')}</b> · Route: <b>${esc(st.route || '—')}</b> · Drawn: <b>${st.drawn ? 'YES' : 'NO'}</b> · Labelled: <b>${st.labelled ? 'YES' : 'NO'}</b> · Verified: <b>${st.verified ? `YES (${esc(inst.verifiedBy)})` : 'PENDING'}</b></div>
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-proc-step="${id}" data-action="select_agent" data-agent="support_a" data-amount="A2" data-route="Route X" ${dis || paused || !isOwner ? 'disabled' : ''}>1. Select Simulation Agent A (A2 · Route X)</button>
        <button type="button" class="v07a-btn" data-proc-step="${id}" data-action="draw_syringe" ${dis || paused || !isOwner || !st.agent || st.drawn ? 'disabled' : ''}>2. Draw Fictional Syringe</button>
        <button type="button" class="v07a-btn" data-proc-step="${id}" data-action="label_item" ${dis || paused || !isOwner || !st.drawn || st.labelled ? 'disabled' : ''}>3. Confirm Label</button>
        ${!isOwner ? `<button type="button" class="v07a-btn primary" data-proc-verify="${id}" ${dis || paused || !st.labelled || st.verified ? 'disabled' : ''}>4. Verify Partner’s Prep</button>` : '<span class="v07a-chip">Waiting for partner verification</span>'}
        ${s.role === 'liv' ? `<button type="button" class="v07a-btn primary" data-proc-step="${id}" data-action="administer" ${dis || paused || !st.verified ? 'disabled' : ''}>5. Authorise & Administer (Liv)</button>` : ''}
      </div>
    `;
  } else if (inst.type === 'bleeding_control') {
    const p = inst.steps?.placed || {};
    body = `
      <div class="v07a-btn-row">
        ${[
          ['direct_pressure', '1. Direct Pressure'],
          ['dressing_pack', '2. Trauma Dressing'],
          ['pressure_wrap', '3. Secure Wrap']
        ]
          .map(
            ([r, lbl]) =>
              `<button type="button" class="v07a-region ${p[r] ? 'done' : ''}" data-proc-step="${id}" data-action="place_region" data-region="${r}" ${dis || paused || !isOwner ? 'disabled' : ''}>${esc(lbl)} ${p[r] ? '✓' : ''}</button>`
          )
          .join('')}
      </div>
    `;
  } else if (inst.type === 'patient_movement') {
    const st = inst.steps || {};
    body = `
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-proc-step="${id}" data-action="deploy" ${dis || paused || st.deployed ? 'disabled' : ''}>1. Deploy Stretcher ${st.deployed ? '✓' : ''}</button>
        ${!isOwner ? `<button type="button" class="v07a-btn primary" data-proc-verify="${id}" ${dis || paused || !st.deployed || st.partnerLifted ? 'disabled' : ''}>2. Partner Confirm Lift ${st.partnerLifted ? '✓' : ''}</button>` : `<span class="v07a-chip">Partner Lift: ${st.partnerLifted ? '✓' : 'Pending'}</span>`}
        <button type="button" class="v07a-btn" data-proc-step="${id}" data-action="rails_belts" ${dis || paused || !st.deployed || st.beltsLatched ? 'disabled' : ''}>3. Rails & Belts ${st.beltsLatched ? '✓' : ''}</button>
        <button type="button" class="v07a-btn primary" data-proc-step="${id}" data-action="dock" ${dis || paused || !st.partnerLifted || !st.beltsLatched ? 'disabled' : ''}>4. Dock in Rig</button>
      </div>
    `;
  } else if (inst.type === 'oxygen_ventilator_setup') {
    const st = inst.steps || {};
    body = `
      <div class="v07a-btn-row">
        <button type="button" class="v07a-btn" data-proc-step="${id}" data-action="attach_mask" ${dis || paused || !isOwner || st.maskAttached ? 'disabled' : ''}>1. Attach O₂ Mask ${st.maskAttached ? '✓' : ''}</button>
        <button type="button" class="v07a-btn primary" data-proc-step="${id}" data-action="set_flow" data-flow="6" ${dis || paused || !isOwner || !st.maskAttached ? 'disabled' : ''}>2. Open 6 L/min Flow</button>
      </div>
    `;
  }

  return `
    <div class="v07a-card active-proc" data-proc-id="${esc(id)}">
      <div class="v07a-row">
        <strong>${esc(inst.label)}</strong>
        <small>Owner: ${esc(inst.owner)} · ${esc(inst.status)}</small>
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
  root.querySelectorAll('[data-proc-start]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'procedure', scene, op: 'start', procedureType: btn.dataset.procStart });
  });
  root.querySelectorAll('[data-proc-step]').forEach(btn => {
    btn.onclick = () => {
      const payload = {};
      if (btn.dataset.region) payload.region = btn.dataset.region;
      if (btn.dataset.agent) payload.agent = btn.dataset.agent;
      if (btn.dataset.amount) payload.amount = btn.dataset.amount;
      if (btn.dataset.route) payload.route = btn.dataset.route;
      if (btn.dataset.flow) payload.flowLpm = Number(btn.dataset.flow);
      sendAct({ type: 'procedure', scene, op: 'step', instanceId: btn.dataset.procStep, action: btn.dataset.action, payload });
    };
  });
  root.querySelectorAll('[data-proc-verify]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'procedure', scene, op: 'verify', instanceId: btn.dataset.procVerify });
  });
  root.querySelectorAll('[data-proc-op]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'procedure', scene, op: btn.dataset.procOp, instanceId: btn.dataset.id });
  });
  root.querySelectorAll('[data-inv-move]').forEach(btn => {
    btn.onclick = () => sendAct({ type: 'inventory', scene, op: 'move_equipment', equipmentId: btn.dataset.invMove, targetLocation: btn.dataset.loc });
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
