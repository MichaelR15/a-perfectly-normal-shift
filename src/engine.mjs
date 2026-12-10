import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import {
  cases,
  formularySpec,
  formulary,
  taskSpecs,
  taskNames,
  createPatientState,
  computeLivePhysiology,
  computeAlarms,
  stepClinicalPhysiology,
  startNibpCycle,
  recordFinding,
  evaluateAndApplyTreatment,
  runPatientEnquiry,
  runLiveVerbalCheck
} from './clinical.mjs';
import {
  createConversationMemory,
  startSceneConversation,
  resolveNextTarget,
  appendConvLine,
  enterConversationNode,
  getAvailableNodeChoices,
  applyMemoryEffects,
  interruptActiveConversation,
  evaluateHandoverSummary
} from './conversation.mjs';

const read = name => JSON.parse(fs.readFileSync(new URL('../content/' + name, import.meta.url), 'utf8'));

export const chapters = read('chapters.json');
export const scenes = chapters.flatMap(c =>
  c.scenes.map(s => ({ ...s, chapter: c.id, chapterTitle: c.title, clock: c.clock }))
);
export const chapter8Spec = read('chapter8_v04.json');
export const chapter8Conversations = chapter8Spec.scenes;
export { cases, taskSpecs, taskNames };
export const roles = ['michael', 'liv'];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const randToken = () => randomBytes(24).toString('hex');
const hasTurns = x => Boolean(x?.turnFirst);
const opposite = r => (r === 'michael' ? 'liv' : 'michael');
const roleLabel = r => (r === 'liv' ? 'Liv' : 'Michael');
const getConvSpec = x => (x ? chapter8Conversations[x.id] || null : null);

function pick(seed, key, n) {
  let h = seed >>> 0;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % n;
}

function legacyTurn(s, x) {
  if (!hasTurns(x)) return null;
  if (!s.ready[x.turnFirst]) return x.turnFirst;
  const second = opposite(x.turnFirst);
  if (!s.ready[second]) return second;
  return null;
}

function legacyChoicesFor(s, x, r) {
  const base = x.choices[r] || [];
  const firstRole = x.turnFirst;
  const firstChoice =
    hasTurns(x) && r !== firstRole && s.choices[firstRole]
      ? (x.choices[firstRole] || []).find(o => o.id === s.choices[firstRole])
      : null;

  return base.map(o => {
    let text = o.text;
    const oneOffDone = o.action && !['reassess', 'measure', 'nibp_measure'].includes(o.action) && Boolean(s.tasks[o.action]);
    if (firstChoice && o.replies) {
      text = o.replies[firstChoice.id] ?? o.replies[firstChoice.event] ?? text;
    }
    if (oneOffDone && o.doneText) {
      text = o.doneText;
    }
    return { ...o, text };
  });
}

function orderLegacyChoices(s, x, r) {
  const list = legacyChoicesFor(s, x, r);
  if (x.joint) {
    return [...list].sort(
      (a, b) => pick(s.seed, x.id + 'joint' + a.id, 100000) - pick(s.seed, x.id + 'joint' + b.id, 100000)
    );
  }
  return [...list].sort(
    (a, b) => pick(s.seed, x.id + r + a.id, 100000) - pick(s.seed, x.id + r + b.id, 100000)
  );
}

export function create(seed = Number.parseInt(randomBytes(4).toString('hex'), 16), now = Date.now(), mode = 'full') {
  const s = {
    version: 4,
    mode: mode === 'pilot' ? 'pilot' : 'full',
    id: randomBytes(5).toString('hex'),
    seed,
    invite: randToken(),
    tokens: { michael: randToken(), liv: null },
    index: mode === 'pilot' ? scenes.findIndex(x => x.id === '08.01') : 0,
    rev: 0,
    actionRev: 1,
    presence: { michael: now, liv: 0 },
    lastTick: now,
    choices: {},
    committedChoices: {},
    ready: {},
    tasks: {},
    pending: {},
    beat: [],
    conv: null,
    convMemory: createConversationMemory(),
    transcript: [],
    advanceAt: null,
    lastAction: null,
    memories: [],
    journal: [],
    outcomes: [],
    patient: null,
    clockSeconds: 0,
    paused: {},
    finished: false,
    checkpoints: {},
    equipment: { checked: [], restocked: false },
    appearance: 'clean_uniform',
    nearCount: 0,
    nextReplay: null
  };
  enter(s, now);
  return s;
}

export function join(s, invite, now = Date.now()) {
  if (invite !== s.invite || s.tokens.liv) throw Error('Invalid or already used invitation');
  s.tokens.liv = randToken();
  s.invite = null;
  s.presence.liv = now;
  s.lastTick = now;
  // Reset active conversation start timer when second player joins so Phase A doesn't time out before join
  if (s.conv) s.conv.startedAt = now;
  s.actionRev++;
  s.rev++;
  return s.tokens.liv;
}

function log(s, text) {
  s.journal.push({ scene: scenes[s.index]?.id, text, time: Math.floor(s.clockSeconds) });
  if (s.journal.length > 400) s.journal.shift();
}

function syncConvHistoryToTranscript(s, syncedFromIndex = 0) {
  if (!s.conv) return;
  const x = scenes[s.index];
  for (let i = syncedFromIndex; i < s.conv.history.length; i++) {
    const item = s.conv.history[i];
    s.transcript.push({
      seq: s.transcript.length + 1,
      scene: x?.id ?? s.conv.sceneId,
      phase: s.conv.phase,
      speaker: item.speaker,
      text: item.text,
      ...(item.translation ? { translation: item.translation } : {}),
      kind: item.kind || 'speech',
      ...(item.choiceId ? { choiceId: item.choiceId } : {}),
      ...(item.nodeId ? { nodeId: item.nodeId } : {}),
      time: item.time
    });
  }
  if (s.transcript.length > 600) s.transcript.splice(0, s.transcript.length - 600);
}

function setFeedback(s, actor, kind, text) {
  s.lastAction = {
    seq: (s.lastAction?.seq ?? 0) + 1,
    scene: scenes[s.index]?.id ?? null,
    actor,
    kind,
    text,
    time: Math.floor(s.clockSeconds)
  };
}

function updateAppearanceForScene(s, id) {
  if (id === '05.04') s.appearance = 'hair_loose_open_jackets';
  if (id === '05.09') s.appearance = 'operational';
  if (id === '06.03') s.appearance = 'trauma_ppe';
  if (id === '06.12') s.appearance = 'blood_stained_ppe';
  if (id === '07.01') s.appearance = 'cleanup';
  if (id === '08.01') s.appearance = 'clean_operational';
  if (id === '09.03') s.appearance = 'off_duty';
}

function enter(s, now) {
  const x = scenes[s.index];
  s.choices = {};
  s.committedChoices = {};
  s.ready = {};
  s.tasks = {};
  s.pending = {};
  s.beat = [];
  s.conv = null;
  s.advanceAt = null;
  s.lastTick = now;
  s.actionRev = (s.actionRev ?? 0) + 1;

  if (!x) {
    s.finished = true;
    return;
  }

  updateAppearanceForScene(s, x.id);

  if (x.id.endsWith('.01')) {
    s.checkpoints[x.chapter] = JSON.parse(
      JSON.stringify({
        index: s.index,
        memories: s.memories,
        convMemory: s.convMemory,
        transcript: s.transcript,
        journal: s.journal,
        outcomes: s.outcomes,
        equipment: s.equipment,
        appearance: s.appearance,
        nearCount: s.nearCount,
        clockSeconds: s.clockSeconds
      })
    );
  }

  const convSpec = getConvSpec(x);
  const caseStartKind = convSpec?.caseStart || x.caseStart;
  if (caseStartKind) {
    const startConnected =
      convSpec?.startSensorsConnected !== undefined
        ? convSpec.startSensorsConnected
        : x.startSensorsConnected !== false;
    s.patient = createPatientState(
      s.seed,
      caseStartKind,
      s.caseOverride?.[caseStartKind] ?? null,
      startConnected
    );
    log(s, `Patient contact started (${s.patient.name}).`);
  }

  if (s.patient && (convSpec?.mountAmbulanceSensors || x.mountAmbulanceSensors)) {
    const eq = s.patient.equipment;
    const newlyDocked = !eq.ecgConnected || !eq.spo2Connected || !eq.nibpCuffApplied;
    eq.ecgConnected = true;
    eq.spo2Connected = true;
    eq.nibpCuffApplied = true;
    if (newlyDocked) {
      recordFinding(s.patient, 'c3_docked', 'Ambulance Monitor', 'Corpuls C3 wall-docked; continuous ECG & SpO₂ live', 'Liv');
    }
  }

  if (convSpec) {
    startSceneConversation(s, convSpec, now);
    syncConvHistoryToTranscript(s, 0);
  }
}

function isRepeatableTask(t) {
  return Boolean(
    taskSpecs[t]?.repeatable ||
      ['reassess', 'measure', 'nibp_measure', 'check_patient_verbal', 'exam_perfusion'].includes(t)
  );
}

function completeTask(s, r, task) {
  const p = s.patient;
  const who = roleLabel(r);
  const pending = s.pending[r];
  const x = scenes[s.index];
  const convSpec = getConvSpec(x);
  delete s.pending[r];
  s.actionRev++;

  if (task === 'treatment') {
    if (!p) return;
    const cfg = pending.config;
    const phaseId = convSpec?.phase || x?.phase || 'review';
    const { f, entry } = evaluateAndApplyTreatment(p, cfg, r, phaseId);
    const msg = entry.adverse
      ? `${who} recorded ${f.label} (${cfg.amount} · ${cfg.route}) — note patient response.`
      : `${who} recorded simulated formulary entry: ${f.label} (${cfg.amount} · ${cfg.route}).`;
    setFeedback(s, who, 'treatment', msg);
    log(s, `${r}: simulated treatment recorded (${f.label}).`);
    return;
  }

  s.tasks[task] = r;

  // Non-patient operational tasks (e.g. Phase A cab prep, Phase B curbside equipment, Ch 1/2/7 checks)
  if (!p) {
    if (task === 'restock') s.equipment.restocked = true;
    else if (!s.equipment.checked.includes(task)) s.equipment.checked.push(task);

    if (task === 'review_mdt_notes') {
      s.convMemory.clinicalNotes.push('mdt_reviewed');
      setFeedback(
        s,
        who,
        task,
        `${who} checked MDT: Markus Lindner, 46, 2. OG left, self-referred via 112 for dizziness & weakness, responsive.`
      );
    } else if (task === 'prep_gloves_radio') {
      s.convMemory.clinicalNotes.push('radio_gloves_ready');
      setFeedback(s, who, task, `${who} switched portable TETRA radio to tactical talkgroup & laid out gloves.`);
    } else if (task === 'grab_corpuls') {
      setFeedback(s, who, task, `${who} unlatched portable Corpuls C3 unit and checked battery (94%).`);
    } else if (task === 'grab_pax_bags') {
      setFeedback(s, who, task, `${who} shouldered red PAX circulation and diagnostic packs.`);
    } else if (task === 'ring_buzzer_enter') {
      setFeedback(s, who, task, `${who} buzzed 2. OG Lindner — stairwell latch released.`);
    } else {
      setFeedback(s, who, task, `${who}: ${taskNames[task] || task} complete.`);
    }
    log(s, `${who}: ${taskNames[task] || task}.`);
    return;
  }

  if (!p.completed.includes(task)) p.completed.push(task);

  // Patient enquiries & physical exam tasks
  const enquiryMap = {
    ask_onset: 'onset',
    ask_symptoms: 'symptoms',
    ask_meds_allergies: 'meds_allergies',
    check_environment: 'environment',
    exam_perfusion: 'perfusion',
    exam_orthostatic: 'orthostatic'
  };

  if (enquiryMap[task]) {
    const key = enquiryMap[task];
    if (key === 'onset' && !p.completed.includes('history')) p.completed.push('history');
    if ((key === 'perfusion' || key === 'orthostatic') && !p.completed.includes('assessment')) {
      p.completed.push('assessment');
    }
    const { summary, spokenLine } = runPatientEnquiry(p, key, r);
    if (spokenLine && s.conv) {
      const beforeLen = s.conv.history.length;
      appendConvLine(s, {
        speaker: spokenLine.speaker,
        text: spokenLine.text,
        translation: spokenLine.translation,
        kind: 'patient'
      });
      syncConvHistoryToTranscript(s, beforeLen);
    }
    setFeedback(s, who, task, `${who}: ${summary}`);
  } else if (task === 'attach_spo2') {
    p.equipment.spo2Connected = true;
    const live = computeLivePhysiology(p);
    recordFinding(p, 'spo2_lead', 'SpO₂ Sensor', `Connected · SpO₂ ${live.spo2}% (PI ${live.perfusionIndex})`, who);
    setFeedback(s, who, task, `${who} clipped on SpO₂ finger sensor — pleth trace live (${live.spo2}%).`);
  } else if (task === 'attach_ecg') {
    p.equipment.ecgConnected = true;
    const live = computeLivePhysiology(p);
    recordFinding(p, 'ecg_leads', '4-Lead ECG', `Connected · HR ${live.hr} bpm, RR ${live.rr}/min`, who);
    setFeedback(s, who, task, `${who} connected 4-lead ECG — Lead II live (HR ${live.hr} bpm).`);
  } else if (task === 'nibp_measure' || task === 'measure' || task === 'reassess') {
    // Legacy fast-complete if cycle wasn't already started, or confirm cuff inflating
    if (!p.equipment.nibpCycle) {
      const obs = computeLivePhysiology(p);
      p.equipment.nibpCuffApplied = true;
      p.measured = { hr: obs.hr, bp: obs.bp, spo2: obs.spo2, rr: obs.rr };
      p.lastCheck = p.age;
      p.noticed = true;
      p.lastCueAt = null;
      p.observationLog.push({
        at: Math.floor(p.age),
        actor: who,
        type: task,
        hr: obs.hr,
        bp: obs.bp,
        spo2: obs.spo2,
        rr: obs.rr,
        perfusionIndex: obs.perfusionIndex
      });
      setFeedback(
        s,
        who,
        task,
        `${who} ${task === 'reassess' ? 'reassessed' : 'recorded NIBP'}: BP ${obs.bp[0]}/${obs.bp[1]}, HR ${obs.hr}, SpO₂ ${obs.spo2}% (${Math.floor(p.age)}s).`
      );
    } else {
      setFeedback(s, who, task, `${who} started NIBP cuff inflation (${p.equipment.nibpCycle.cuffPressure} mmHg)...`);
    }
  } else if (task === 'check_patient_verbal') {
    const line = runLiveVerbalCheck(p, r);
    p.noticed = true;
    if (s.conv) {
      const beforeLen = s.conv.history.length;
      appendConvLine(s, {
        speaker: line.speaker,
        text: line.text,
        translation: line.translation,
        kind: 'patient'
      });
      syncConvHistoryToTranscript(s, beforeLen);
    }
    setFeedback(s, who, task, `${who} checked in with ${p.name}: "${line.translation}"`);
  } else if (task === 'position_supine') {
    if (!p.equipment.supinePositioned) {
      p.equipment.supinePositioned = true;
      if (!p.base.unsurvivable) {
        p.physiology.preload = clamp(p.physiology.preload + 5, 10, 100);
        p.stability = clamp(p.stability + 3, 0, p.initial + 8);
      }
    }
    recordFinding(p, 'positioning', 'Positioning', 'Supine / slight leg elevation to support venous return', who);
    setFeedback(s, who, task, `${who} positioned ${p.name} flat with lower limbs supported.`);
  } else if (task === 'prep_access_kit' || task === 'equipment_ready') {
    p.equipment.kitPrepared = true;
    recordFinding(p, 'equipment', 'Equipment & Kit', 'Treatment line & monitoring kit prepared in reach', who);
    setFeedback(s, who, task, `${who} prepared clinical kit and treatment line ready.`);
  } else if (task === 'prep_carry_transfer') {
    recordFinding(p, 'transfer', 'Stairwell Transfer', 'Carry sheet & stairwell descent coordinated with Jonas', who);
    setFeedback(s, who, task, `${who} coordinated carry transfer down the 2nd-floor stairs with Jonas.`);
  } else if (task === 'history') {
    const histDetail = `${p.base.symptomHistory || 'Patient reports dizziness.'} Fictional test flag: ${p.treatmentFlag}.`;
    if (!p.enquiriesAsked.includes('onset')) p.enquiriesAsked.push('onset');
    if (!p.enquiriesAsked.includes('meds_allergies')) p.enquiriesAsked.push('meds_allergies');
    recordFinding(p, 'history', 'History', histDetail, r);
    setFeedback(s, who, task, `${who} recorded symptom history (${Math.floor(p.age)}s).`);
  } else if (task === 'assessment') {
    const exam = (p.base.examFindings || ['Responsive, airway clear.']).join(' · ');
    if (!p.enquiriesAsked.includes('perfusion')) p.enquiriesAsked.push('perfusion');
    recordFinding(p, 'assessment', 'Assessment', exam, r);
    setFeedback(s, who, task, `${who} completed physical assessment (${Math.floor(p.age)}s).`);
  } else if (task === 'share_findings') {
    p.communications.push({ type: 'share_findings', actor: who, at: Math.floor(p.age) });
    const live = computeLivePhysiology(p);
    const trend =
      p.observationLog.length >= 2
        ? `BP ${p.observationLog[0].bp.join('/')} → ${p.observationLog.at(-1).bp.join('/')}`
        : p.measured
          ? `BP ${p.measured.bp.join('/')}, HR ${p.measured.hr}`
          : p.equipment.ecgConnected
            ? `HR ${live.hr} bpm (no NIBP yet)`
            : 'Observations pending';
    recordFinding(p, 'trend', 'Shared Trend', trend, r);
    setFeedback(s, who, task, `${who} cross-checked findings with partner (${trend}).`);
  } else if (task === 'lead_review') {
    p.noticed = true;
    p.communications.push({ type: 'lead_review', actor: who, at: Math.floor(p.age) });
    setFeedback(s, who, task, `Liv reviewed clinical trend and receiving plan (${Math.floor(p.age)}s).`);
  } else if (task === 'urgent_support' || task === 'pre_alert_hospital') {
    const firstEscalation = !p.escalated;
    p.escalated = true;
    p.communications.push({ type: task, actor: who, at: Math.floor(p.age) });
    if (firstEscalation && !p.base.unsurvivable) {
      p.stability = clamp(p.stability + 5, 0, p.initial + 8);
      p.drift = Number((p.drift * 0.85).toFixed(4));
      p.physiology.preloadDrift = Number((p.physiology.preloadDrift * 0.85).toFixed(4));
      p.physiology.toneDrift = Number((p.physiology.toneDrift * 0.85).toFixed(4));
    }
    recordFinding(p, 'pre_alert', 'Hospital Pre-Alert', 'Notaufnahme bay notified ahead of arrival', who);
    setFeedback(s, who, task, `${who} radioed pre-alert to receiving Notaufnahme (${Math.floor(p.age)}s).`);
  } else if (task === 'handover') {
    p.communications.push({ type: 'handover', actor: who, at: Math.floor(p.age) });
    setFeedback(s, who, task, `${who} compiled and signed the digital receiving protocol.`);
  } else {
    setFeedback(s, who, task, `${who}: ${taskNames[task] || task}.`);
  }

  log(s, `${who}: ${taskNames[task] || task}.`);
}

function stepSlice(s, dt) {
  s.clockSeconds += dt;
  const x = scenes[s.index];

  if (s.patient) {
    const p = s.patient;
    stepClinicalPhysiology(p, dt, (obs, actor, source) => {
      if (!p.completed.includes('measure')) p.completed.push('measure');
      if (!p.completed.includes('nibp_measure')) p.completed.push('nibp_measure');
      setFeedback(
        s,
        actor,
        source,
        `${actor} NIBP complete: BP ${obs.bp[0]}/${obs.bp[1]} mmHg, HR ${obs.hr} bpm, SpO₂ ${obs.spo2}% (${Math.floor(p.age)}s).`
      );
      log(s, `${actor}: NIBP ${obs.bp[0]}/${obs.bp[1]} (${Math.floor(p.age)}s).`);
      s.actionRev++;
    });

    // Subtle spontaneous patient cues during transport (coexist with banter without force-ending scene)
    if (p.kind === 'evening' && x && x.id >= '08.06' && x.id <= '08.08' && s.conv) {
      if (p.stability < p.initial - 8 && !p._mildSpoken) {
        p._mildSpoken = true;
        p.lastCueAt = p.age;
        const line = {
          speaker: p.name,
          text: 'Entschuldigung... mir dreht sich gerade wieder ein bisschen.',
          translation: 'Excuse me... things are spinning a little again right now.',
          kind: 'patient'
        };
        const beforeLen = s.conv.history.length;
        appendConvLine(s, line);
        syncConvHistoryToTranscript(s, beforeLen);
        p.patientDialogueLog.push({
          at: Math.floor(p.age),
          askedBy: 'Spontaneous',
          topic: 'drift_cue_mild',
          speaker: p.name,
          text: line.text,
          translation: line.translation
        });
        s.actionRev++;
      } else if (p.stability < p.initial - 16 && !p._modSpoken) {
        p._modSpoken = true;
        p.lastCueAt = p.age;
        const line = {
          speaker: p.name,
          text: 'Entschuldigung... mir wird gerade ziemlich flau und kalt.',
          translation: 'Excuse me... Im feeling quite faint and cold right now.',
          kind: 'patient'
        };
        const beforeLen = s.conv.history.length;
        appendConvLine(s, line);
        syncConvHistoryToTranscript(s, beforeLen);
        p.patientDialogueLog.push({
          at: Math.floor(p.age),
          askedBy: 'Spontaneous',
          topic: 'drift_cue_moderate',
          speaker: p.name,
          text: line.text,
          translation: line.translation
        });
        s.actionRev++;
      }
    }
  }

  for (const r of roles) {
    if (s.pending[r]) {
      s.pending[r].remaining -= dt;
      if (s.pending[r].remaining <= 0) completeTask(s, r, s.pending[r].task);
    }
  }
}

export function tick(s, now = Date.now()) {
  const rawDt = Math.max(0, (now - s.lastTick) / 1000);
  s.lastTick = now;
  if (
    s.finished ||
    !roles.every(r => s.tokens[r] && now - s.presence[r] < 12000) ||
    roles.some(r => s.paused[r])
  ) {
    return;
  }

  const totalDt = clamp(rawDt, 0, 12);
  let rem = totalDt;
  while (rem > 1e-6) {
    const stepDt = Math.min(0.5, rem);
    rem -= stepDt;
    stepSlice(s, stepDt);
  }
  if (totalDt > 0) s.rev++;

  const x = scenes[s.index];
  if (!x) return;
  const convSpec = getConvSpec(x);
  const anyPending = roles.some(r => s.pending[r]);
  const cuffRunning = Boolean(s.patient?.equipment?.nibpCycle);

  // Unmistakable critical clinical deterioration interrupts ongoing transport banter immediately
  if (
    s.patient?.kind === 'evening' &&
    s.patient.stability < 36 &&
    x.id >= '08.05' &&
    x.id <= '08.08' &&
    !anyPending
  ) {
    s.patient.interrupted = true;
    s.patient.clinicalEvents.push({ type: 'urgent_interrupt', at: Math.floor(s.patient.age) });
    if (convSpec && s.conv) {
      const beforeLen = s.conv.history.length;
      interruptActiveConversation(s, convSpec, 'critical_deterioration', {
        speaker: 'Corpuls C3',
        kind: 'interrupt',
        text: 'CRITICAL ALARM — acute haemodynamic deterioration requires immediate intervention.'
      });
      syncConvHistoryToTranscript(s, beforeLen);
    }
    setFeedback(s, 'Corpuls C3', 'urgent_interrupt', 'CRITICAL: Acute change in patient condition — conversation interrupted.');
    log(s, 'Patient requires urgent attention; conversation interrupted.');
    s.index = scenes.findIndex(q => q.id === '08.09');
    enter(s, now);
    return;
  }

  // V0.4 Multi-Node Conversation scene progression
  if (convSpec && s.conv) {
    if (s.conv.advanceReadyAt !== null && now >= s.conv.advanceReadyAt && !anyPending && !cuffRunning) {
      advanceScene(s, now);
      return;
    }
    if (
      s.conv.quiet &&
      s.conv.quietSince !== null &&
      s.conv.advanceReadyAt === null &&
      (now - s.conv.quietSince) / 1000 >= (convSpec.quietAdvanceSeconds ?? 10) &&
      !anyPending &&
      !cuffRunning
    ) {
      advanceScene(s, now);
      return;
    }
    if (
      convSpec.maxDurationSeconds &&
      (now - s.conv.startedAt) / 1000 >= convSpec.maxDurationSeconds &&
      !anyPending &&
      !cuffRunning
    ) {
      const beforeLen = s.conv.history.length;
      interruptActiveConversation(s, convSpec, 'environmental_progression', convSpec.interruptOnTimeout || null);
      syncConvHistoryToTranscript(s, beforeLen);
      advanceScene(s, now);
      return;
    }
    return;
  }

  // Legacy Chapters 01–07 & 09–10 scene progression
  if (hasTurns(x) && roles.every(r => s.ready[r]) && !anyPending && now >= s.advanceAt) {
    resolveLegacyScene(s, now);
  } else if (!hasTurns(x) && roles.every(r => s.ready[r]) && !anyPending) {
    resolveLegacyScene(s, now);
  }
}

function finishCase(s) {
  const p = s.patient;
  if (!p) return;
  const outcome =
    p.stability <= 0
      ? 'critical loss (fictional)'
      : p.stability < 32
        ? 'critical instability'
        : p.stability < 60
          ? 'ongoing concern'
          : 'handover';

  const hasBp = p.observationLog.length > 0;
  const hasHistory = p.enquiriesAsked.includes('onset') || p.completed.includes('history');
  const hasMeds = p.enquiriesAsked.includes('meds_allergies') || p.completed.includes('history');
  const hasAssessment = p.enquiriesAsked.includes('perfusion') || p.completed.includes('assessment');

  const omissions = [];
  if (!hasHistory) omissions.push('history');
  if (!hasMeds && p.kind === 'evening') omissions.push('meds_allergies');
  if (!hasAssessment) omissions.push('assessment');
  if (!hasBp) omissions.push('measure');
  if (!p.completed.includes('handover') && (s.convMemory.handoverClaims?.length ?? 0) === 0) {
    omissions.push('handover');
  }

  const missedPriorities = [];
  if (!hasBp) missedPriorities.push('no_documented_blood_pressure');
  if (!hasMeds && p.kind === 'evening') missedPriorities.push('medications_allergies_not_checked');
  if (p.delay) missedPriorities.push('delayed_reassessment_interval');
  if (p.missedCue) missedPriorities.push('mentioned_cue_not_verified');
  if (p.base.escalationNeeded && p.stability < 58 && !p.escalated) {
    missedPriorities.push('escalation_not_pre_alerted');
  }

  const handoverSummary = p.kind === 'evening' ? evaluateHandoverSummary(s) : null;
  const intervals = [];
  for (let i = 1; i < p.observationLog.length; i++) {
    intervals.push(p.observationLog[i].at - p.observationLog[i - 1].at);
  }

  const underlyingSeverity = p.base.unsurvivable
    ? 'overwhelming'
    : p.base.course === 'stable'
      ? 'stable_baseline'
      : p.base.course === 'deteriorating'
        ? 'progressive_instability'
        : 'variable';

  const avoidableFactors = [];
  if (!hasBp) avoidableFactors.push('No NIBP cuff pressure measured prior to handover.');
  if (p.delay) avoidableFactors.push('Extended unmonitored transport interval during physiological drift.');
  if (p.missedCue) avoidableFactors.push('Spoken or physical patient change went unverified by reassessment.');
  if (p.adverseEvents.length > 0) {
    avoidableFactors.push(`Adverse protocol effect: ${p.adverseEvents.map(a => a.detail).join('; ')}`);
  }
  if (handoverSummary?.bluffedCount > 0) {
    avoidableFactors.push('Unverified or conflicting claims made during receiving handover.');
  }

  const caseDrivenFactors =
    p.base.unsurvivable
      ? ['Underlying catastrophic injury pattern (fictional) exceeded pre-hospital survivability even with attentive care.']
      : p.base.course === 'deteriorating'
        ? ['Progressive underlying preload/vasomotor decline required active reassessment, escalation and protocol intervention.']
        : p.base.course === 'recurring'
          ? ['Intermittent positional/preload drift caused recurring symptoms during transit.']
          : ['Benign self-limiting presentation remained haemodynamically stable without intervention.'];

  s.outcomes.push({
    kind: p.kind,
    patientName: p.name,
    course: p.base.course ?? 'variable',
    outcome,
    delay: p.delay,
    complaint: p.complaint,
    omissions,
    missedPriorities,
    enquiriesAsked: [...p.enquiriesAsked],
    observationCount: p.observationLog.length,
    observationTimeline: p.observationLog,
    reassessmentIntervals: intervals,
    communications: p.communications,
    tasks: p.completed,
    treatmentLog: p.treatmentLog ?? [],
    adverseEvents: p.adverseEvents ?? [],
    personality: p.personality,
    clinicalEvents: p.clinicalEvents ?? [],
    handoverStyle: handoverSummary?.classification ?? p.handoverStyle ?? 'standard',
    handoverDetail: handoverSummary,
    underlyingSeverity,
    avoidableFactors,
    caseDrivenFactors
  });
  log(s, `Case closed: ${outcome} (${handoverSummary?.classification ?? 'standard'}).`);
  s.patient = null;
}

function advanceScene(s, now) {
  const x = scenes[s.index];
  if (x?.caseEnd) finishCase(s);
  if (s.mode === 'pilot' && x?.id === '08.10') {
    s.finished = true;
    s.actionRev++;
    s.rev++;
    return;
  }
  s.index++;
  enter(s, now);
  s.rev++;
}

function resolveLegacyScene(s, now) {
  const x = scenes[s.index];
  const chosen = roles.map(
    r => s.committedChoices?.[r] ?? (x.choices[r] || []).find(o => o.id === s.choices[r])
  );

  for (let i = 0; i < 2; i++) {
    const v = chosen[i];
    if (
      v?.event &&
      !['reach', 'hug', 'hold_hands', 'epilogue', 'quiet_joke', 'care', 'banter', 'notice', 'assumption', 'delegate'].includes(v.event) &&
      !s.memories.includes(v.event)
    ) {
      s.memories.push(v.event);
    }
    if (v && !hasTurns(x)) log(s, `${roles[i]}: ${v.text}`);
  }

  const both = key => chosen.every(v => v?.event === key);

  if (x.joint && s.patient) {
    s.patient.handoverStyle = both('structured_handover')
      ? 'structured_joint'
      : chosen.some(v => v?.event === 'transparent_handover')
        ? 'transparent_joint'
        : chosen.every(v => v?.event === 'assumption')
          ? 'brief_assumed'
          : 'mixed_handover';
  }

  if (x.mutual === 'near_collision' && both('reach') && s.nearCount < 2) {
    s.nearCount++;
    log(s, 'Both reach at once, briefly come unexpectedly close, then move apart laughing. No kiss.');
  }
  if (x.mutual === 'hug' && both('hug')) {
    log(s, 'Both accept a brief hug while parked.');
  }
  if (x.mutual === 'hold_hands' && both('hold_hands')) {
    log(s, 'Both accept holding hands after duty.');
  }
  if (x.mutual === 'quiet_joke' && both('quiet_joke')) {
    log(s, 'Both share a quiet joke; routine care remains available.');
  }

  if (x.caseEnd) finishCase(s);
  if (s.mode === 'pilot' && x.id === '08.10') {
    s.finished = true;
    s.actionRev++;
    return;
  }
  if (x.id === '09.04' && !both('epilogue')) {
    s.finished = true;
    s.actionRev++;
    return;
  }
  s.index++;
  enter(s, now);
}

export function act(s, role, input, now = Date.now()) {
  if (!roles.includes(role)) throw Error('Invalid role');
  tick(s, now);
  s.presence[role] = now;

  if (input.type === 'pause') {
    s.paused[role] = Boolean(input.value);
    s.actionRev++;
    s.rev++;
    return;
  }
  if (s.finished) throw Error('Shift completed');

  const x = scenes[s.index];
  if (input.scene !== x.id) throw Error('Scene changed; refresh and try again');
  if (!s.tokens.liv) throw Error('Waiting for second player');
  if (roles.some(r => s.paused[r]) || !roles.every(r => now - s.presence[r] < 12000)) {
    throw Error('Shift paused or partner reconnecting');
  }

  const convSpec = getConvSpec(x);

  // V0.4 Multi-Node Conversation Reply
  if (input.type === 'reply' && convSpec && s.conv) {
    if (s.conv.quiet || !s.conv.nodeId) {
      throw Error('Conversation is currently quiet');
    }
    if (input.nodeId !== undefined && input.nodeId !== s.conv.nodeId) {
      throw Error('Conversation moved to another node; stale response rejected');
    }
    if (input.nodeRev !== undefined && Number(input.nodeRev) !== s.conv.nodeRev) {
      throw Error('Stale conversation revision rejected');
    }

    const node = convSpec.nodes[s.conv.nodeId];
    if (!node || (node.speaker !== role && node.speaker !== 'joint')) {
      throw Error('Not your turn to speak');
    }

    const available = getAvailableNodeChoices(s, convSpec, role);
    const opt = available.find(item => item.id === input.choice);
    if (!opt) throw Error('Invalid or unavailable choice');

    const beforeLen = s.conv.history.length;
    s.convMemory.committedChoices.push(opt.id);
    s.conv.prevChoiceId = opt.id;
    s.conv.prevSpeaker = role;
    s.conv.exchangeCount++;

    appendConvLine(
      s,
      { speaker: roleLabel(role), text: opt.text, kind: 'speech' },
      { choiceId: opt.id, nodeId: s.conv.nodeId }
    );
    log(s, `${role}: ${opt.renderedText}`);

    applyMemoryEffects(s, opt, x.id);

    if (s.patient && opt.clinicalEffect) {
      const ce = opt.clinicalEffect;
      if (ce.assumption) {
        s.patient.attention++;
        s.patient.clinicalEvents.push({
          type: 'unverified_assumption',
          choiceId: opt.id,
          actor: role,
          at: Math.floor(s.patient.age)
        });
      }
      if (ce.mentionCue) {
        s.patient.lastCueAt = s.patient.age;
        s.patient.clinicalEvents.push({
          type: 'cue_mentioned',
          choiceId: opt.id,
          actor: role,
          at: Math.floor(s.patient.age)
        });
      }
      if (ce.handoverClaim) {
        s.convMemory.handoverClaims.push({
          ...ce.handoverClaim,
          actor: role,
          choiceId: opt.id
        });
      }
    }

    if (Array.isArray(opt.autoExchange)) {
      for (const autoLine of opt.autoExchange) {
        appendConvLine(s, {
          speaker: autoLine.speaker,
          text: autoLine.text,
          ...(autoLine.translation ? { translation: autoLine.translation } : {}),
          kind: autoLine.kind || 'auto'
        });
        log(s, `${autoLine.speaker.toLowerCase()}: ${autoLine.text}`);
      }
    }

    const nextTarget = resolveNextTarget(opt.next, {
      memory: s.convMemory,
      patient: s.patient,
      conv: s.conv,
      state: s
    });
    enterConversationNode(s, convSpec, nextTarget, now);
    syncConvHistoryToTranscript(s, beforeLen);

    s.actionRev++;
    s.rev++;
    return;
  }

  // Legacy turnFirst reply (if any non-Ch8 scene uses turnFirst)
  if (input.type === 'reply') {
    if (!hasTurns(x) || legacyTurn(s, x) !== role || s.pending[role]) {
      throw Error('Not your response yet or action in progress');
    }
    const o = legacyChoicesFor(s, x, role).find(item => item.id === input.choice);
    if (!o) throw Error('Invalid choice');

    s.choices[role] = o.id;
    s.committedChoices[role] = o;
    s.ready[role] = true;
    s.beat.push({ speaker: roleLabel(role), text: o.text });
    log(s, `${role}: ${o.text}`);

    if (o.action) {
      const repeatable = isRepeatableTask(o.action);
      const alreadyDone = Boolean(s.tasks[o.action]) && !repeatable;
      const partnerRunningSame = roles.some(r => s.pending[r]?.task === o.action);
      if (!alreadyDone && !partnerRunningSame) {
        s.pending[role] = { task: o.action, remaining: taskSpecs[o.action]?.duration ?? 2.5 };
      }
    }
    if (roles.every(r => s.ready[r])) {
      const anyPending = roles.some(r => s.pending[r]);
      s.advanceAt = now + (anyPending ? 3300 : 2400);
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  // Interactive Corpuls Monitor Control (usable at any time during active patient care)
  if (input.type === 'monitor_control') {
    if (!s.patient) throw Error('No active patient monitor');
    if (convSpec?.location?.driverRole === role) throw Error('Driver cannot operate clinical monitor while driving');
    const p = s.patient;
    const who = roleLabel(role);

    if (input.control === 'trigger_nibp') {
      const started = startNibpCycle(p, who, 'monitor_nibp', 5.5);
      if (!started) throw Error('NIBP cuff cycle already running');
      setFeedback(s, who, 'monitor_nibp', `${who} triggered Corpuls NIBP cuff inflation...`);
    } else if (input.control === 'set_auto_nibp') {
      const interval = Number(input.intervalSeconds);
      if (![0, 60, 120].includes(interval)) throw Error('Invalid Auto-NIBP interval');
      p.equipment.autoNibpSeconds = interval;
      p.equipment.nextAutoNibpAt = interval > 0 ? p.age + interval : null;
      p.communications.push({ type: 'auto_nibp_config', interval, actor: who, at: Math.floor(p.age) });
      setFeedback(
        s,
        who,
        'auto_nibp',
        interval > 0 ? `${who} set Corpuls Auto-NIBP to ${interval}s cycle.` : `${who} switched Corpuls NIBP to Manual.`
      );
    } else if (input.control === 'ack_alarm') {
      p.equipment.alarmPausedUntil = p.age + 60;
      setFeedback(s, who, 'ack_alarm', `${who} paused Corpuls audio alarm for 60s.`);
    } else {
      throw Error('Unknown monitor control');
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  // Contextual Medication / Formulary Administration (Phase D on-scene AND Phase E transport)
  if (input.type === 'treatment') {
    const treatmentAllowed = Boolean(convSpec?.allowTreatment || x.allowTreatment || x.id === '08.09');
    if (!s.patient || !treatmentAllowed || role !== 'liv' || s.pending[role]) {
      throw Error('Treatment unavailable');
    }
    if (s.patient.treatmentLog.length >= 2) {
      throw Error('Maximum pilot interventions already recorded');
    }
    const f = formulary.find(a => a.id === input.agent);
    if (!f || !f.amounts.includes(input.amount) || !f.routeOptions.includes(input.route)) {
      throw Error('Invalid test configuration');
    }
    const dur = formularySpec.preparationDurationSeconds ?? 4.2;
    s.pending[role] = {
      task: 'treatment',
      remaining: dur,
      config: { id: f.id, amount: input.amount, route: input.route }
    };
    setFeedback(s, 'Liv', 'treatment_prep', `Liv preparing ${f.label} (${input.amount} · ${input.route})...`);
    if (s.conv?.advanceReadyAt) {
      s.conv.advanceReadyAt = Math.max(s.conv.advanceReadyAt, now + dur * 1000 + 800);
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  // Clinical & Operational Tasks (available independently of whose dialogue turn it is)
  if (input.type === 'task') {
    const t = input.task;
    const allowedTasks = convSpec?.tasks || x.tasks || [];
    const spec = taskSpecs[t];
    if (s.pending[role]) throw Error('Finish current hands-on action first');
    if (!spec || !allowedTasks.includes(t)) throw Error('Task unavailable in this phase');
    if (spec.leadOnly && role !== 'liv') throw Error('Clinical lead only');
    if (spec.passengerOnly && convSpec?.location?.driverRole === role) {
      throw Error('Driver must keep hands and eyes on the road');
    }
    const repeatable = isRepeatableTask(t);
    if ((s.tasks[t] && !repeatable) || roles.some(r => s.pending[r]?.task === t)) {
      throw Error('Task already completed or in progress');
    }
    if (['nibp_measure', 'measure', 'reassess'].includes(t) && s.patient) {
      if (s.patient.equipment.nibpCycle) throw Error('NIBP cuff is already inflating');
      const cuffDuration = t === 'nibp_measure' ? 5.5 : 2.3;
      startNibpCycle(s.patient, roleLabel(role), t, cuffDuration);
      s.pending[role] = { task: t, remaining: t === 'nibp_measure' ? 1.8 : 2.5 };
    } else {
      s.pending[role] = { task: t, remaining: spec.duration ?? 2.8 };
    }
    if (s.conv?.advanceReadyAt) {
      s.conv.advanceReadyAt = Math.max(s.conv.advanceReadyAt, now + (s.pending[role].remaining + 1) * 1000);
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  // Legacy Chapters 01–07 & 09–10 Simultaneous Selection & Ready
  if (input.type === 'choose') {
    if (convSpec || hasTurns(x)) throw Error('Use the active conversation response');
    if (s.ready[role]) throw Error('Already confirmed');
    const o = legacyChoicesFor(s, x, role).find(item => item.id === input.choice);
    if (!o) throw Error('Invalid choice');
    s.choices[role] = o.id;
    s.committedChoices[role] = o;
    s.actionRev++;
    s.rev++;
    return;
  }

  if (input.type === 'ready') {
    if (convSpec || hasTurns(x)) throw Error('Ordinary dialogue commits immediately without Confirm');
    if (!s.choices[role]) throw Error('Select a response first');
    if (s.pending[role]) throw Error('Finish current action');
    s.ready[role] = true;
    if (roles.every(r => s.ready[r]) && !roles.some(r => s.pending[r])) {
      resolveLegacyScene(s, now);
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  throw Error('Unknown action');
}

function buildLegacySceneDialogue(s, x) {
  if (!x) return [];
  const lines = [...(x.dialogue || [])];
  if (x.id === '03.08' && s.memories.includes('rv_crasher')) {
    lines.push({ speaker: 'Liv', text: 'And dont crash the stretcher.' });
  }
  if (x.id === '07.02' && s.outcomes.some(o => o.outcome.includes('loss'))) {
    lines.push({ speaker: 'Liv', text: 'Lets take a minute.' });
  }
  if (x.id === '09.02' && s.outcomes.some(o => o.delay)) {
    lines.push({ speaker: 'Liv', text: 'We need to talk about that delayed check.' });
  }
  return lines;
}

function buildPatientCues(p) {
  if (!p) return null;
  if (p.stability <= 0) return 'Patient critically unresponsive — immediate intervention required.';
  if (p.stability < 36) return p.base.cuesByStage?.urgent ?? 'URGENT: Patient condition has deteriorated markedly.';
  if (p.stability < p.initial - 14) return p.base.cuesByStage?.moderate ?? 'Patient appears pale and increasingly unwell.';
  if (p.stability < p.initial - 6) return p.base.cuesByStage?.mild ?? 'Patient shifts slightly beneath the blanket.';
  if (p.base.cuesByStage?.calm) return p.base.cuesByStage.calm;
  if (p.personality === 'quiet') return 'Patient rests quietly.';
  if (p.personality === 'anxious') return 'Patient glances toward the crew.';
  return 'Patient appears comfortable.';
}

function buildPatientView(s, x, convSpec, r) {
  const p = s.patient;
  if (!p) return null;
  const live = computeLivePhysiology(p);
  const alarms = computeAlarms(p, live);
  const eq = p.equipment;
  const treatmentAllowed = Boolean(convSpec?.allowTreatment || x?.allowTreatment || x?.id === '08.09');

  return {
    name: p.name,
    patientAge: p.patientAge,
    hr: eq.ecgConnected ? live.hr : null,
    spo2: eq.spo2Connected ? live.spo2 : null,
    rr: eq.ecgConnected ? live.rr : null,
    bp: p.measured?.bp ?? null,
    measurementAge: p.measured ? Math.floor(p.age - p.lastCheck) : null,
    perfusionIndex: eq.spo2Connected ? live.perfusionIndex : null,
    equipment: {
      ecgConnected: eq.ecgConnected,
      spo2Connected: eq.spo2Connected,
      nibpCuffApplied: eq.nibpCuffApplied,
      autoNibpSeconds: eq.autoNibpSeconds,
      nibpCycle: eq.nibpCycle
        ? {
            actor: eq.nibpCycle.actor,
            cuffPressure: eq.nibpCycle.cuffPressure,
            progress: Number(clamp(eq.nibpCycle.elapsed / eq.nibpCycle.duration, 0, 1).toFixed(2))
          }
        : null,
      alarmPaused: p.age < eq.alarmPausedUntil,
      kitPrepared: eq.kitPrepared,
      supinePositioned: eq.supinePositioned
    },
    waveform: {
      schematic: true,
      ecgLive: eq.ecgConnected,
      spo2Live: eq.spo2Connected,
      respLive: eq.ecgConnected,
      hr: live.hr,
      rr: live.rr,
      perfusionIndex: live.perfusionIndex,
      rhythm: live.rhythm,
      ectopyRate: live.ectopyRate,
      artefact: live.artefact
    },
    alarms,
    cues: buildPatientCues(p),
    critical: p.stability <= 0 || p.stability < 36,
    interrupted: Boolean(p.interrupted),
    escalated: Boolean(p.escalated),
    enquiriesAsked: [...p.enquiriesAsked],
    history:
      p.enquiriesAsked.includes('meds_allergies') || p.completed.includes('history')
        ? `${p.base.symptomHistory || 'Patient reports dizziness.'} Fictional protocol flag: ${p.treatmentFlag}.`
        : p.enquiriesAsked.includes('onset')
          ? p.findings.find(f => f.key === 'onset')?.detail ?? null
          : null,
    findings: p.findings,
    observations: p.observationLog.slice(-8),
    patientDialogue: p.patientDialogueLog.slice(-6),
    interventions: p.treatmentLog.map(({ label, agent, amount, route, at, actor, phase, adverse }) => ({
      actor: roleLabel(actor),
      phase,
      label: label || agent,
      amount,
      route,
      at,
      adverse: adverse || null
    })),
    adverseEvents: p.adverseEvents,
    treatment:
      treatmentAllowed && r === 'liv' && p.treatmentLog.length < 2
        ? formulary.map(({ id, label, amounts, routeOptions, reference, indicationsSummary }) => ({
            id,
            label,
            amounts,
            routeOptions,
            reference,
            indicationsSummary
          }))
        : null
  };
}

function buildPersonalHighlights(s) {
  if (!s.finished) return null;
  const mem = s.convMemory;
  const anySeriousHarm = s.outcomes.some(
    o => o.outcome.includes('critical') || o.handoverStyle === 'clinical_concern_incident_review'
  );
  return {
    seriousClinicalTone: anySeriousHarm,
    highlights: mem.highlights,
    jokes: mem.jokes,
    touches: mem.touches,
    compliments: mem.compliments,
    challenges: mem.challenges
  };
}

export function telemetryView(s, r, now = Date.now()) {
  const x = scenes[s.index];
  const convSpec = getConvSpec(x);
  const partnerRole = opposite(r);
  return {
    id: s.id,
    rev: s.rev,
    actionRev: s.actionRev,
    clockSeconds: Math.floor(s.clockSeconds),
    partnerOnline: now - s.presence[partnerRole] < 12000,
    paused: roles.some(k => s.paused[k]),
    pending: s.pending[r]
      ? {
          task: s.pending[r].task,
          label:
            s.pending[r].task === 'treatment'
              ? 'Preparing & recording simulated formulary entry'
              : taskNames[s.pending[r].task] || s.pending[r].task,
          remaining: Number(Math.max(0, s.pending[r].remaining).toFixed(1))
        }
      : null,
    partnerPending: s.pending[partnerRole]
      ? {
          actor: roleLabel(partnerRole),
          task: s.pending[partnerRole].task,
          label:
            s.pending[partnerRole].task === 'treatment'
              ? 'Preparing & recording simulated formulary entry'
              : taskNames[s.pending[partnerRole].task] || s.pending[partnerRole].task,
          remaining: Number(Math.max(0, s.pending[partnerRole].remaining).toFixed(1))
        }
      : null,
    patient: buildPatientView(s, x, convSpec, r)
  };
}

export function view(s, r, now = Date.now()) {
  tick(s, now);
  s.presence[r] = now;
  const x = scenes[s.index];
  const convSpec = getConvSpec(x);
  const p = s.patient;
  const partnerRole = opposite(r);

  const partnerPending = s.pending[partnerRole]
    ? {
        actor: roleLabel(partnerRole),
        task: s.pending[partnerRole].task,
        label:
          s.pending[partnerRole].task === 'treatment'
            ? 'Preparing & recording simulated formulary entry'
            : taskNames[s.pending[partnerRole].task] || s.pending[partnerRole].task,
        remaining: Number(Math.max(0, s.pending[partnerRole].remaining).toFixed(1))
      }
    : null;

  let activeTurn = null;
  let renderedChoices = [];
  let sceneDialogue = [];
  let isTurnBased = false;
  let isJoint = false;
  let jointPartnerChoice = null;
  let convPayload = null;

  if (x && convSpec && s.conv) {
    const activeNode = s.conv.nodeId ? convSpec.nodes[s.conv.nodeId] : null;
    activeTurn = s.conv.quiet || !activeNode ? null : activeNode.speaker;
    isTurnBased = true;
    isJoint = activeNode?.speaker === 'joint';
    renderedChoices = getAvailableNodeChoices(s, convSpec, r).map(o => ({
      id: o.id,
      text: o.renderedText
    }));
    sceneDialogue = s.conv.history;
    convPayload = {
      id: s.conv.id,
      phase: convSpec.phase,
      phaseLabel: convSpec.phaseLabel,
      location: convSpec.location,
      nodeId: s.conv.nodeId,
      nodeRev: s.conv.nodeRev,
      speaker: activeTurn,
      quiet: s.conv.quiet,
      exchangeCount: s.conv.exchangeCount,
      history: s.conv.history
    };
  } else if (x) {
    activeTurn = legacyTurn(s, x);
    isTurnBased = hasTurns(x);
    isJoint = Boolean(x.joint);
    jointPartnerChoice =
      x.joint && s.choices[partnerRole]
        ? legacyChoicesFor(s, x, partnerRole).find(o => o.id === s.choices[partnerRole])?.text ?? null
        : null;
    renderedChoices =
      isTurnBased && activeTurn !== r
        ? []
        : orderLegacyChoices(s, x, r).map(({ id, text }) => ({ id, text }));
    sceneDialogue = buildLegacySceneDialogue(s, x);
  }

  const allowedTasks = convSpec?.tasks || x?.tasks || [];
  const driverRole = convSpec?.location?.driverRole || null;

  const resolvedAsset = x
    ? convSpec?.stableAsset && p && p.stability >= p.initial - 6
      ? convSpec.stableAsset
      : x.asset
    : null;

  return {
    id: s.id,
    version: s.version ?? 4,
    role: r,
    mode: s.mode ?? 'full',
    turn: activeTurn,
    beat: s.beat ?? [],
    conv: convPayload,
    holdRemainingMs: s.conv?.advanceReadyAt
      ? Math.max(0, s.conv.advanceReadyAt - now)
      : s.advanceAt
        ? Math.max(0, s.advanceAt - now)
        : 0,
    lastAction: s.lastAction ?? null,
    rev: s.rev,
    actionRev: s.actionRev,
    scene: x
      ? {
          id: x.id,
          title: x.title,
          description: x.description || '',
          phase: convSpec?.phase || x.phase || null,
          phaseLabel: convSpec?.phaseLabel || null,
          location: convSpec?.location || null,
          asset: resolvedAsset,
          chapterTitle: x.chapterTitle,
          chapter: x.chapter,
          clock: x.clock,
          dialogue: sceneDialogue,
          turnBased: isTurnBased,
          multiNode: Boolean(convSpec),
          joint: isJoint,
          jointPartnerChoice,
          choices: renderedChoices,
          tasks: allowedTasks
            .filter(t => (!taskSpecs[t]?.leadOnly || r === 'liv') && (!taskSpecs[t]?.passengerOnly || driverRole !== r))
            .map(t => {
              const rep = isRepeatableTask(t);
              return {
                id: t,
                label: taskNames[t] || t,
                duration: taskSpecs[t]?.duration ?? 2.8,
                repeatable: rep,
                done: Boolean(s.tasks[t]) && !rep,
                busy:
                  roles.some(k => s.pending[k]?.task === t) ||
                  (t === 'nibp_measure' && Boolean(p?.equipment?.nibpCycle))
              };
            })
        }
      : null,
    joined: Boolean(s.tokens.liv),
    invite: r === 'michael' ? s.invite : null,
    partnerOnline: now - s.presence[partnerRole] < 12000,
    choice: s.choices[r],
    ready: Boolean(s.ready[r]),
    otherReady: Boolean(s.ready[partnerRole]),
    pending: s.pending[r]
      ? {
          task: s.pending[r].task,
          label:
            s.pending[r].task === 'treatment'
              ? 'Preparing & recording simulated formulary entry'
              : taskNames[s.pending[r].task] || s.pending[r].task,
          remaining: Number(Math.max(0, s.pending[r].remaining).toFixed(1))
        }
      : undefined,
    partnerPending,
    paused: roles.some(k => s.paused[k]),
    ownPause: Boolean(s.paused[r]),
    clockSeconds: Math.floor(s.clockSeconds),
    patient: buildPatientView(s, x, convSpec, r),
    transcript: s.transcript.slice(-160),
    journal: s.journal.slice(-18),
    outcomes: s.finished ? s.outcomes : [],
    personalHighlights: buildPersonalHighlights(s),
    finished: s.finished,
    nextReplayId: s.finished && s.nextReplay ? s.nextReplay.id : null,
    appearance: s.appearance,
    memories: s.memories,
    checkpoints: s.finished ? Object.keys(s.checkpoints) : [],
    replayVariants: s.finished
      ? Object.fromEntries(
          Object.entries({ '03': 'fall', '06': 'trauma', '08': 'evening' })
            .filter(([ch]) => s.checkpoints[ch])
            .map(([ch, kind]) => [ch, cases[kind].map(({ id, label }) => ({ id, label }))])
        )
      : {}
  };
}

export function replay(s, chapter, newSeed = false, now = Date.now(), caseVariant = null) {
  if (!s.finished || !s.checkpoints[chapter]) throw Error('Replay available after finishing');

  const kind = { '03': 'fall', '06': 'trauma', '08': 'evening' }[chapter];
  let seedToUse = s.seed;
  if (newSeed) {
    const prevVariant = kind
      ? s.caseOverride?.[kind] ?? cases[kind][pick(s.seed, kind, cases[kind].length)]?.id
      : null;
    for (let tries = 0; tries < 16; tries++) {
      const candidate = Number.parseInt(randomBytes(4).toString('hex'), 16);
      seedToUse = candidate;
      if (!kind || caseVariant) break;
      const nextVar = cases[kind][pick(candidate, kind, cases[kind].length)]?.id;
      if (candidate !== s.seed && nextVar !== prevVariant) break;
    }
  }

  const n = create(seedToUse, now, s.mode);
  const cp = s.checkpoints[chapter];
  const priorCheckpoints = Object.fromEntries(
    Object.entries(s.checkpoints)
      .filter(([ch]) => Number(ch) <= Number(chapter))
      .map(([ch, val]) => [ch, JSON.parse(JSON.stringify(val))])
  );
  Object.assign(n, JSON.parse(JSON.stringify(cp)));
  n.convMemory = cp.convMemory ? JSON.parse(JSON.stringify(cp.convMemory)) : createConversationMemory();
  n.transcript = cp.transcript ? JSON.parse(JSON.stringify(cp.transcript)) : [];
  n.checkpoints = priorCheckpoints;
  n.patient = null;
  n.nextReplay = null;
  n.caseOverride = newSeed ? {} : { ...(s.caseOverride ?? {}) };

  if (caseVariant) {
    if (!kind || !cases[kind].some(v => v.id === caseVariant)) throw Error('Invalid case variant');
    n.caseOverride[kind] = caseVariant;
  }

  enter(n, now);
  s.nextReplay = { id: n.id };
  return n;
}
