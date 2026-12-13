import fs from 'node:fs';
import { randomUUID } from 'node:crypto';

const readJson = rel => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));

export const cases = readJson('../content/clinical_cases.json');
export const formularySpec = readJson('../content/pilot_treatments.json');
export const formulary = formularySpec.options;
export const freshWindow = formularySpec.freshObservationWindowSeconds ?? 55;

export const taskSpecs = {
  // Legacy & general shift tasks
  monitor_check: { label: 'Identify ECG monitor', duration: 2.5 },
  connection_check: { label: 'Check connection status', duration: 2.5 },
  supply_check: { label: 'Inspect supplies', duration: 3.0 },
  restock: { label: 'Restore supplies', duration: 4.0 },
  ppe_check: { label: 'Check PPE', duration: 2.5 },
  scene_check: { label: 'Confirm scene safety', duration: 2.5 },
  equipment_ready: { label: 'Prepare monitoring & response kit', duration: 3.0 },
  history: { label: 'Take focused symptom history', duration: 3.5 },
  assessment: { label: 'Perform physical assessment', duration: 4.0 },
  measure: { label: 'Run NIBP blood pressure cycle', duration: 2.5 },
  reassess: { label: 'Run repeat NIBP & observation check', duration: 2.5 },
  share_findings: { label: 'Cross-check findings & trend with partner', duration: 2.2 },
  lead_review: { label: 'Clinical lead plan review', duration: 2.8, leadOnly: true },
  movement_plan: { label: 'Coordinate movement', duration: 3.5 },
  handover: { label: 'Compile & sign receiving protocol', duration: 2.5 },
  urgent_support: { label: 'Pre-alert Notaufnahme / urgent escalation', duration: 3.0 },

  // V0.4 Phase A — Dispatch & Response Journey (driver safety enforced)
  review_mdt_notes: { label: 'Read MDT dispatch details & previous call notes', duration: 2.5, passengerOnly: true },
  prep_gloves_radio: { label: 'Check portable radio channel & nitrile gloves', duration: 2.0, passengerOnly: true },

  // V0.5 Phase B — Arrival & Approach
  check_access_route: { label: 'Inspect street curb clearance & Altbau stairwell', duration: 2.3 },
  grab_corpuls: { label: 'Unlatch portable Corpuls C3 monitor', duration: 2.8 },
  grab_pax_bags: { label: 'Shoulder PAX circulation & airway packs', duration: 3.2 },
  ring_buzzer_enter: { label: 'Check street entrance & buzz 2. OG', duration: 2.4 },

  // V0.5 Phase C — Granular Interactive Patient Assessment & Corpuls Hookup
  ask_onset: { label: 'Ask how and when symptoms started', duration: 3.0 },
  ask_symptoms: { label: 'Ask about chest pain, breathing, nausea or vision', duration: 3.4 },
  ask_meds_allergies: { label: 'Ask medications, allergies & today’s fluid intake', duration: 3.8 },
  ask_prior_episodes: { label: 'Ask about prior episodes & baseline health', duration: 3.3 },
  check_environment: { label: 'Inspect room & bedside clues', duration: 2.6 },
  attach_spo2: { label: 'Attach SpO₂ finger sensor', duration: 3.2 },
  attach_ecg: { label: 'Attach 4-lead ECG electrodes', duration: 4.8 },
  nibp_measure: { label: 'Cycle NIBP blood pressure cuff', duration: 6.0, repeatable: true },
  exam_perfusion: { label: 'Check radial pulse quality, skin warmth & colour', duration: 3.6, repeatable: true },
  exam_orthostatic: { label: 'Focused neuro & positional tolerance check', duration: 4.2 },

  // V0.5 Phase D & E — On-Scene & Transport Care
  position_supine: { label: 'Position flat / elevate legs for preload', duration: 2.8 },
  verify_contraindications: { label: 'Cross-check protocol flag & NIBP currency', duration: 2.2, repeatable: true },
  prep_access_kit: { label: 'Prepare treatment kit & line (fictional)', duration: 4.0 },
  prep_carry_transfer: { label: 'Prepare transfer & coordinate with driver Jonas', duration: 4.0 },
  check_patient_verbal: { label: 'Ask Herr Lindner how he feels right now', duration: 2.8, repeatable: true },
  pre_alert_hospital: { label: 'Radio pre-alert to receiving Notaufnahme', duration: 3.5 }
};

export const taskNames = Object.fromEntries(
  Object.entries(taskSpecs).map(([k, v]) => [k, v.label])
);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const roleLabel = r => (r === 'liv' ? 'Liv' : 'Michael');

function pick(seed, key, n) {
  let h = seed >>> 0;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % n;
}


export function createPatientState(seed, kind, overrideId = null, startSensorsConnected = false) {
  const list = cases[kind];
  const v =
    list.find(item => item.id === overrideId) ??
    list[pick(seed, kind, list.length)];
  const flag = v.treatmentFlag ?? (v.id.endsWith('b') ? 'F1' : v.id.endsWith('c') ? 'F2' : 'none');
  const phys = v.physiology || {
    preload: v.stability,
    tone: v.stability,
    oxygenation: v.spo2 ?? 97,
    preloadDrift: -(v.drift || 0) * 0.8,
    toneDrift: -(v.drift || 0) * 0.4,
    oxygenDrift: 0,
    variability: 1.5
  };
  const identity = randomUUID();
  const patientInstanceId = `pat_${kind}_${v.id}_${identity}`;
  const incidentId = `inc_${kind}_${identity}`;

  return {
    patientInstanceId,
    incidentId,
    kind,
    variant: v.id,
    name: v.patientName || (kind === 'fall' ? 'Herr Weber' : 'Patient'),
    patientAge: v.patientAge || null,
    initial: v.stability,
    stability: v.stability,
    drift: v.drift,
    base: v,
    age: 0,
    lastCheck: 0,
    measured: null,
    appliedInterventions: [],

    // Multi-variable coupled physiological state
    physiology: {
      preload: phys.preload,
      initialPreload: phys.preload,
      tone: phys.tone,
      initialTone: phys.tone,
      oxygenation: phys.oxygenation ?? (v.spo2 || 97),
      preloadDrift: phys.preloadDrift ?? 0,
      toneDrift: phys.toneDrift ?? 0,
      oxygenDrift: phys.oxygenDrift ?? 0,
      sympathetic: clamp(100 - (phys.preload + phys.tone) / 2, 8, 85),
      symptomLoad: v.course === 'stable' ? 12 : v.course === 'recurring' ? 28 : 34,
      variability: phys.variability ?? 1.6,
      motionArtefact: 0,
      adverseHrOffset: 0,
      // V0.7b case-specific interacting fictional variables
      responsiveness: kind === 'trauma' ? (v.stability < 45 ? 'voice' : 'alert') : 'alert',
      painLevel: kind === 'trauma' ? 78 : kind === 'fall' ? 54 : 18,
      anxietyLevel: kind === 'trauma' ? 72 : kind === 'fall' ? 48 : 34,
      cooperation: kind === 'trauma' ? 68 : 84,
      bloodLossLoad: kind === 'trauma' ? (v.id === 'trauma_a' ? 28 : 44) : 0,
      orthostaticSensitivity: kind === 'evening' ? (v.course === 'stable' ? 18 : 58) : kind === 'fall' ? 32 : 12,
      patientLocation: kind === 'trauma' ? 'courtyard_ground' : kind === 'fall' ? 'hallway_floor' : 'apartment_chair'
    },

    // Corpuls-inspired equipment & sensor state
    equipment: {
      ecgConnected: startSensorsConnected,
      spo2Connected: startSensorsConnected,
      nibpCuffApplied: startSensorsConnected,
      autoNibpSeconds: 0, // 0 = manual, 60, 120
      nextAutoNibpAt: null,
      nibpCycle: null, // { actor, elapsed, duration, cuffPressure }
      alarmPausedUntil: 0,
      kitPrepared: false,
      kitPreparedBy: null,
      supinePositioned: false
    },

    // V0.5 Multi-stage cooperative treatment workflow state
    treatmentWorkflow: {
      selectedAgent: null,
      selectedAmount: null,
      selectedRoute: null,
      contraVerified: false,
      contraVerifiedBy: null,
      contraVerifiedAt: null,
      preparedAgent: null,
      preparedBy: null,
      preparedAt: null,
      lastAdminAt: null,
      reassessedAfterAdmin: false,
      adverseRecognised: false
    },

    activeEffects: [], // gradual treatment ramps
    adverseEvents: [],
    enquiriesAsked: [], // ['onset', 'symptoms', 'meds_allergies', 'prior_episodes', 'environment', 'perfusion', 'orthostatic']
    actorStats: { michael: 0, liv: 0 },
    patientDialogueLog: [],
    observationLog: [],
    findings: [],
    communications: [],
    completed: [],
    delay: false,
    complaint: false,
    noticed: false,
    missedCue: false,
    lastCueAt: null,
    escalated: false,
    interrupted: false,
    onSceneTreated: false,
    personality: ['quiet', 'cheerful', 'anxious'][pick(seed, kind + 'personality', 3)],
    treatmentFlag: flag,
    treatmentLog: [],
    clinicalEvents: [],
    attention: 0
  };
}

// Compute live physiological values from coupled state + natural respiratory/vasomotor variation
export function computeLivePhysiology(p) {
  const ph = p.physiology;
  const t = p.age;

  // Gentle natural respiratory sinus variation (never causes net drift!)
  const respWave = Math.sin(t * 1.45) * (ph.variability || 1.5);
  const slowWave = Math.cos(t * 0.37) * ((ph.variability || 1.5) * 0.65);

  const preloadLoss = Math.max(0, ph.initialPreload - ph.preload);
  const toneLoss = Math.max(0, ph.initialTone - ph.tone);
  const combinedStress = preloadLoss * 0.62 + toneLoss * 0.52;

  const hrRaw =
    p.base.hr +
    preloadLoss * 0.68 +
    toneLoss * 0.42 +
    ph.adverseHrOffset +
    respWave +
    (ph.motionArtefact > 0.2 ? 3 : 0);

  const sysRaw =
    p.base.bp[0] -
    preloadLoss * 0.72 -
    toneLoss * 0.68 +
    slowWave * 1.1;

  const diaRaw =
    p.base.bp[1] -
    preloadLoss * 0.32 -
    toneLoss * 0.52 +
    slowWave * 0.7;

  const sys = Math.round(clamp(sysRaw, 42, 195));
  const dia = Math.round(clamp(Math.min(sys - 12, diaRaw), 24, 118));
  const map = Math.round(dia + (sys - dia) / 3);
  const pulsePressure = Math.max(10, sys - dia);

  // Perfusion index (0.15 .. 1.0) drives SpO2 plethysmogram amplitude
  const perfusionIndex = Number(
    clamp(
      (pulsePressure / 46) * (ph.tone / 85) * (p.base.course === 'deteriorating' ? 0.82 : 1.0),
      0.16,
      1.0
    ).toFixed(2)
  );

  const spo2Raw =
    ph.oxygenation -
    Math.max(0, combinedStress - 14) * 0.14 +
    Math.sin(t * 0.29) * 0.35;

  const rrRaw =
    p.base.rr +
    combinedStress * 0.21 +
    (ph.symptomLoad > 55 ? 2.2 : 0) +
    Math.sin(t * 0.41) * 0.55;

  const hr = Math.round(clamp(hrRaw, 38, 178));
  const spo2 = Math.round(clamp(spo2Raw, 65, 100));
  const rr = Math.round(clamp(rrRaw, 7, 42));

  const ectopyRate =
    p.stability < 42 || ph.adverseHrOffset > 8
      ? 0.18
      : p.base.course === 'deteriorating' && p.stability < 64
        ? 0.08
        : 0;

  const rhythm =
    ectopyRate > 0.12
      ? 'sinus_ectopy'
      : hr > 104
        ? 'sinus_tachy'
        : 'sinus_regular';

  return {
    hr,
    bp: [sys, dia],
    map,
    spo2,
    rr,
    pulsePressure,
    perfusionIndex,
    rhythm,
    ectopyRate,
    artefact: Number(clamp(ph.motionArtefact, 0, 1).toFixed(2))
  };
}

export function computeAlarms(p, live) {
  const alarms = [];
  const eq = p.equipment;
  if (eq.ecgConnected) {
    if (live.hr >= 124 || live.hr <= 45) {
      alarms.push({ level: 'critical', code: 'HR_CRIT', text: `HR ${live.hr} bpm` });
    } else if (live.hr >= 105) {
      alarms.push({ level: 'advisory', code: 'HR_HIGH', text: `Tachycardia (${live.hr} bpm)` });
    }
    if (live.rr >= 26) {
      alarms.push({ level: 'advisory', code: 'RR_HIGH', text: `RR ${live.rr}/min` });
    }
  }
  if (eq.spo2Connected) {
    if (live.spo2 <= 90) {
      alarms.push({ level: 'critical', code: 'SPO2_CRIT', text: `SpO₂ ${live.spo2}%` });
    } else if (live.spo2 <= 94) {
      alarms.push({ level: 'advisory', code: 'SPO2_LOW', text: `SpO₂ ${live.spo2}%` });
    }
    if (live.perfusionIndex <= 0.34) {
      alarms.push({ level: 'advisory', code: 'LOW_PERF', text: 'Low peripheral perfusion' });
    }
  }
  if (p.measured?.bp) {
    const [sBp] = p.measured.bp;
    if (sBp < 88) {
      alarms.push({ level: 'critical', code: 'NIBP_CRIT', text: `Hypotension ${p.measured.bp.join('/')}` });
    } else if (sBp < 100) {
      alarms.push({ level: 'advisory', code: 'NIBP_LOW', text: `Low NIBP ${p.measured.bp.join('/')}` });
    }
  }
  return alarms;
}

export function canAdministerMoreTreatments(p) {
  if (!p) return { allowed: false, reason: 'No active patient' };
  if (p.activeEffects.length > 0) {
    return { allowed: false, reason: 'Monitor active physiological response before repeating intervention' };
  }
  if (p.treatmentLog.length >= 3) {
    return { allowed: false, reason: 'Case protocol ceiling reached for this transport' };
  }
  const activeAppropriate = p.treatmentLog.filter(t => t.appropriate && t.agent !== 'monitor_hold');
  if (activeAppropriate.length >= 1) {
    const driftedAgain = p.stability < p.initial - 6;
    if (!driftedAgain || !p.treatmentWorkflow?.reassessedAfterAdmin) {
      return {
        allowed: false,
        reason: 'Patient stabilised on active protocol — complete repeat reassessment before further intervention'
      };
    }
  }
  return { allowed: true, reason: 'eligible' };
}

export function stepClinicalPhysiology(p, dt, onNibpComplete = null) {
  if (!p || dt <= 0) return;
  p.age += dt;
  const ph = p.physiology;

  // Apply active gradual treatment effects
  for (let i = p.activeEffects.length - 1; i >= 0; i--) {
    const ef = p.activeEffects[i];
    const slice = Math.min(dt, ef.remaining);
    const ratio = ef.totalDuration > 0 ? slice / ef.totalDuration : 1;
    ph.preload = clamp(ph.preload + ef.preloadDelta * ratio, 12, 100);
    ph.tone = clamp(ph.tone + ef.toneDelta * ratio, 12, 100);
    ph.adverseHrOffset = clamp(ph.adverseHrOffset + (ef.hrOffsetDelta || 0) * ratio, -10, 26);
    ef.remaining -= slice;
    if (ef.remaining <= 0.001) p.activeEffects.splice(i, 1);
  }

  // Decay transient adverse HR offset & motion artefact naturally
  if (ph.adverseHrOffset > 0) ph.adverseHrOffset = Math.max(0, ph.adverseHrOffset - dt * 0.18);
  if (ph.motionArtefact > 0) ph.motionArtefact = Math.max(0, ph.motionArtefact - dt * 0.45);

  // Underlying physiological progression (strictly independent of conversation/flirtation!)
  if (p.drift === 0 && ph.preloadDrift === 0 && ph.toneDrift === 0) {
    // Stable patient: zero artificial deterioration
    p.stability = clamp(p.stability, 0, 100);
  } else {
    const baseDrift = p.base.drift || 0.1;
    const scale = baseDrift > 0 ? p.drift / baseDrift : p.drift * 10;
    ph.preload = clamp(ph.preload + ph.preloadDrift * scale * dt, 5, 100);
    ph.tone = clamp(ph.tone + ph.toneDrift * scale * dt, 5, 100);
    ph.oxygenation = clamp(ph.oxygenation + (ph.oxygenDrift || 0) * scale * dt, 65, 100);

    const reserveScore = ph.preload * 0.52 + ph.tone * 0.36 + (ph.oxygenation - 85) * 0.8;
    const targetStability = clamp(reserveScore, 0, 100);
    const directNext = clamp(p.stability - dt * p.drift, 0, 100);
    p.stability = Number(clamp(directNext * 0.65 + targetStability * 0.35, 0, 100).toFixed(3));
  }

  ph.symptomLoad = clamp(
    100 - p.stability + (ph.adverseHrOffset > 6 ? 14 : 0),
    6,
    100
  );

  // V0.7b case-specific dynamic responsiveness & trauma bloodLossLoad
  if (p.kind === 'trauma' && p.drift > 0.15) {
    ph.bloodLossLoad = clamp((ph.bloodLossLoad || 0) + dt * p.drift * 0.45, 0, 100);
  }
  if (p.stability < 28) ph.responsiveness = 'pain';
  else if (p.stability < 46) ph.responsiveness = 'voice';
  else ph.responsiveness = 'alert';
  ph.anxietyLevel = Math.round(clamp((ph.anxietyLevel ?? 34) + (p.stability < 55 ? dt * 0.15 : -dt * 0.08), 8, 95));

  // Step active NIBP oscillometric cuff cycle if inflating/deflating
  const eq = p.equipment;
  if (eq.nibpCycle) {
    eq.nibpCycle.elapsed += dt;
    const prog = clamp(eq.nibpCycle.elapsed / eq.nibpCycle.duration, 0, 1);
    eq.nibpCycle.cuffPressure =
      prog < 0.38
        ? Math.round((prog / 0.38) * 164)
        : Math.round(164 - ((prog - 0.38) / 0.62) * 112);
    ph.motionArtefact = Math.max(ph.motionArtefact, 0.15);

    if (eq.nibpCycle.elapsed >= eq.nibpCycle.duration) {
      const actor = eq.nibpCycle.actor;
      const source = eq.nibpCycle.source;
      eq.nibpCycle = null;
      const obs = computeLivePhysiology(p);
      p.measured = { hr: obs.hr, bp: obs.bp, map: obs.map, spo2: obs.spo2, rr: obs.rr };
      p.lastCheck = p.age;
      p.noticed = true;
      p.lastCueAt = null;
      if (actor === 'Michael') p.actorStats.michael = (p.actorStats.michael || 0) + 1;
      else if (actor === 'Liv') p.actorStats.liv = (p.actorStats.liv || 0) + 1;
      if (p.treatmentWorkflow && p.treatmentWorkflow.lastAdminAt !== null && p.age > p.treatmentWorkflow.lastAdminAt) {
        p.treatmentWorkflow.reassessedAfterAdmin = true;
        if (p.adverseEvents.length > 0) p.treatmentWorkflow.adverseRecognised = true;
      }
      p.observationLog.push({
        at: Math.floor(p.age),
        actor,
        type: source,
        hr: obs.hr,
        bp: obs.bp,
        map: obs.map,
        spo2: obs.spo2,
        rr: obs.rr,
        perfusionIndex: obs.perfusionIndex
      });
      if (eq.autoNibpSeconds > 0) {
        eq.nextAutoNibpAt = p.age + eq.autoNibpSeconds;
      }
      if (onNibpComplete) onNibpComplete(obs, actor, source);
    }
  } else if (
    eq.autoNibpSeconds > 0 &&
    eq.nibpCuffApplied &&
    eq.nextAutoNibpAt !== null &&
    p.age >= eq.nextAutoNibpAt
  ) {
    startNibpCycle(p, 'Auto-NIBP', 'auto_nibp', 5.5);
  }

  // Delayed reassessment & unverified cue checks
  if (p.kind === 'evening' && p.age - p.lastCheck > 42 && p.stability < p.initial - 6 && !p.delay) {
    p.delay = true;
    p.clinicalEvents.push({ type: 'delayed_reassessment', at: Math.floor(p.age) });
  }
  if (
    p.kind === 'evening' &&
    p.lastCueAt !== null &&
    p.age - p.lastCueAt > 24 &&
    p.lastCheck < p.lastCueAt &&
    !p.missedCue
  ) {
    p.missedCue = true;
    p.clinicalEvents.push({ type: 'unverified_cue', at: Math.floor(p.age) });
  }
}

export function startNibpCycle(p, actorLabel, source = 'nibp_measure', duration = 5.5) {
  p.equipment.nibpCuffApplied = true;
  if (p.equipment.nibpCycle) return false;
  p.equipment.nibpCycle = {
    actor: actorLabel,
    source,
    elapsed: 0,
    duration,
    cuffPressure: 18
  };
  return true;
}

export function recordFinding(p, key, label, detail, actor) {
  const who = typeof actor === 'string' && ['Liv', 'Michael', 'Auto-NIBP'].includes(actor) ? actor : roleLabel(actor);
  if (who === 'Michael' && p.actorStats) p.actorStats.michael = (p.actorStats.michael || 0) + 1;
  if (who === 'Liv' && p.actorStats) p.actorStats.liv = (p.actorStats.liv || 0) + 1;
  const existing = p.findings.find(f => f.key === key);
  const item = { key, label, detail, actor: who, at: Math.floor(p.age) };
  if (existing) Object.assign(existing, item);
  else p.findings.push(item);
}

export function verifyTreatmentContraindications(p, actorRole) {
  const who = roleLabel(actorRole);
  const freshObs = Boolean(p.measured && p.age - p.lastCheck < freshWindow);
  const flagKnown = p.enquiriesAsked.includes('meds_allergies') || p.completed.includes('history');
  const wf = p.treatmentWorkflow;
  wf.contraVerified = true;
  wf.contraVerifiedBy = who;
  wf.contraVerifiedAt = Math.floor(p.age);

  const obsText = freshObs
    ? `NIBP ${p.measured.bp.join('/')} current (${Math.floor(p.age - p.lastCheck)}s old)`
    : 'NIBP missing or stale (>55s)';
  const flagText = flagKnown ? `flag ${p.treatmentFlag} confirmed (NKDA)` : 'meds/allergy flag NOT yet queried';
  const summary = `Protocol cross-check: ${flagText}; ${obsText}.`;
  recordFinding(p, 'contra_check', 'Contraindication Cross-Check', summary, who);
  p.communications.push({ type: 'contra_check', actor: who, at: Math.floor(p.age) });
  return { freshObs, flagKnown, summary };
}

export function evaluateAndApplyTreatment(p, cfg, actorRole, phaseId, provenance = {}) {
  const f = formulary.find(a => a.id === cfg.id);
  if (!f) throw Error('Unknown formulary option');
  const freshObs = Boolean(p.measured && p.age - p.lastCheck < freshWindow);
  const blocked = Boolean(f.blockedFlag && p.treatmentFlag === f.blockedFlag);
  const flagMatch = p.treatmentFlag === f.requiredFlag;
  const configMatch = cfg.amount === f.amount && cfg.route === f.route;
  const valid = flagMatch && !blocked && configMatch && freshObs;

  let reason = 'appropriate';
  if (!valid) {
    if (blocked) reason = 'contraindicated';
    else if (!freshObs) reason = 'staleObservation';
    else if (!flagMatch) reason = 'unindicated';
    else reason = 'wrongConfig';
  }

  const ef = f.effects?.[reason] ?? {
    preloadDelta: valid ? 12 : -5,
    toneDelta: valid ? 6 : -5,
    stabilityDelta: valid ? 10 : -7,
    driftFactor: 1,
    responseDelaySec: 5,
    adverse: null,
    note: valid ? 'Matched fictional test rules.' : 'Did not match fictional test rules.'
  };

  if (!p.base.unsurvivable) {
    const immediateStep = ef.stabilityDelta * 0.55;
    p.stability = clamp(p.stability + immediateStep, 0, p.initial + 10);
    p.physiology.preload = clamp(p.physiology.preload + (ef.preloadDelta || 0) * 0.45, 10, 100);
    p.physiology.tone = clamp(p.physiology.tone + (ef.toneDelta || 0) * 0.45, 10, 100);

    if (typeof ef.driftFactor === 'number') {
      p.drift = Number(Math.max(0, p.drift * ef.driftFactor).toFixed(4));
      p.physiology.preloadDrift = Number((p.physiology.preloadDrift * ef.driftFactor).toFixed(4));
      p.physiology.toneDrift = Number((p.physiology.toneDrift * ef.driftFactor).toFixed(4));
    }

    p.activeEffects.push({
      label: f.label,
      totalDuration: Math.max(2, ef.responseDelaySec || 6),
      remaining: Math.max(2, ef.responseDelaySec || 6),
      preloadDelta: (ef.preloadDelta || 0) * 0.55,
      toneDelta: (ef.toneDelta || 0) * 0.55,
      hrOffsetDelta: ef.adverse ? 11 : valid ? -3 : 4
    });
  } else if (!valid) {
    p.stability = clamp(p.stability - 7, 0, 100);
  }

  if (ef.adverse) {
    const adv = { at: Math.floor(p.age), label: f.label, detail: ef.adverse };
    p.adverseEvents.push(adv);
    p.clinicalEvents.push({ type: 'adverse_treatment_response', detail: ef.adverse, at: Math.floor(p.age) });
  }

  if (phaseId === 'on_scene_care') p.onSceneTreated = true;

  const wf = p.treatmentWorkflow || {};
  const preparedBy =
    provenance.preparedBy ||
    (wf.preparedAgent === cfg.id ? wf.preparedBy : null) ||
    p.equipment?.kitPreparedBy ||
    roleLabel(actorRole);
  const contraVerified = Boolean(provenance.contraVerified ?? wf.contraVerified);
  const contraVerifiedBy = provenance.contraVerifiedBy || wf.contraVerifiedBy || null;
  const obsAgeAtAdmin = p.measured ? Math.floor(p.age - p.lastCheck) : null;
  const bpAtAdmin = p.measured?.bp ? [...p.measured.bp] : null;

  if (p.treatmentWorkflow) {
    p.treatmentWorkflow.lastAdminAt = Math.floor(p.age);
    p.treatmentWorkflow.reassessedAfterAdmin = false;
    p.treatmentWorkflow.preparedAgent = null;
    p.treatmentWorkflow.preparedBy = null;
  }

  const entry = {
    actor: actorRole,
    administeredBy: roleLabel(actorRole),
    preparedBy,
    contraVerified,
    contraVerifiedBy,
    bpAtAdmin,
    obsAgeAtAdmin,
    phase: phaseId || 'review',
    agent: cfg.id,
    label: f.label,
    amount: cfg.amount,
    route: cfg.route,
    at: Math.floor(p.age),
    appropriate: Boolean(valid),
    reason,
    adverse: ef.adverse || null,
    reviewNote: ef.note,
    freshObservation: freshObs
  };
  p.treatmentLog.push(entry);
  return { f, entry, valid, reason, ef };
}

export function runPatientEnquiry(p, enquiryKey, actorRole) {
  const who = roleLabel(actorRole);
  const spec = p.base.enquiries?.[enquiryKey];
  if (!p.enquiriesAsked.includes(enquiryKey)) p.enquiriesAsked.push(enquiryKey);
  p.physiology.motionArtefact = Math.max(p.physiology.motionArtefact, 0.22);

  const titles = {
    onset: 'Onset & Trigger',
    symptoms: 'Associated Symptoms',
    meds_allergies: 'Meds, Allergies & Intake',
    prior_episodes: 'Prior Episodes & Baseline',
    environment: 'Scene & Access Clues',
    perfusion: 'Perfusion & Radial Pulse',
    orthostatic: 'Neuro & Positional Check'
  };

  if (spec) {
    recordFinding(p, enquiryKey, titles[enquiryKey] || enquiryKey, spec.summary, who);
    if (spec.de) {
      let deText = spec.de;
      let enText = spec.en;
      // Subtle personality nuance without altering clinical facts
      if (enquiryKey === 'prior_episodes' && p.personality === 'anxious' && p.base.course !== 'stable') {
        deText += ' Hoffentlich ist das nichts Ernstes.';
        enText += ' Hopefully its nothing serious.';
      } else if (enquiryKey === 'onset' && p.personality === 'cheerful' && p.base.course === 'stable') {
        deText += ' Mein Stolz hat wahrscheinlich den meisten Schaden genommen.';
        enText += ' My pride probably took most of the damage.';
      }
      const line = {
        at: Math.floor(p.age),
        askedBy: who,
        topic: enquiryKey,
        speaker: p.name || 'Patient',
        text: deText,
        translation: enText
      };
      p.patientDialogueLog.push(line);
      return { summary: spec.summary, spokenLine: line };
    }
    return { summary: spec.summary, spokenLine: null };
  }

  const fallback = `${p.base.symptomHistory || 'Reports dizziness.'} (Flag: ${p.treatmentFlag})`;
  recordFinding(p, enquiryKey, titles[enquiryKey] || 'History', fallback, who);
  return { summary: fallback, spokenLine: null };
}

export function runLiveVerbalCheck(p, actorRole) {
  const who = roleLabel(actorRole);
  p.physiology.motionArtefact = Math.max(p.physiology.motionArtefact, 0.2);
  if (p.treatmentWorkflow && p.treatmentWorkflow.lastAdminAt !== null && p.adverseEvents.length > 0) {
    p.treatmentWorkflow.adverseRecognised = true;
  }
  const stage =
    p.stability < p.initial - 14
      ? 'moderate'
      : p.stability < p.initial - 5
        ? 'mild'
        : 'calm';
  const vc = p.base.verbalCheck || {};
  const chosen = vc[stage] || vc.mild || vc.calm || {
    de: 'Geht schon, danke.',
    en: 'Doing alright, thanks.'
  };
  const line = {
    at: Math.floor(p.age),
    askedBy: who,
    topic: 'verbal_recheck',
    speaker: p.name || 'Patient',
    text: chosen.de,
    translation: chosen.en
  };
  p.patientDialogueLog.push(line);
  recordFinding(p, 'latest_symptom', 'Verbal Re-check', `"${chosen.en}"`, who);
  return line;
}
