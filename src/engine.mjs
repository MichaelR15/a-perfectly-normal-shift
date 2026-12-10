import fs from 'node:fs';
import { randomBytes } from 'node:crypto';

const read = name => JSON.parse(fs.readFileSync(new URL('../content/' + name, import.meta.url), 'utf8'));

export const chapters = read('chapters.json');
export const scenes = chapters.flatMap(c =>
  c.scenes.map(s => ({ ...s, chapter: c.id, chapterTitle: c.title, clock: c.clock }))
);
export const cases = read('clinical_cases.json');
export const roles = ['michael', 'liv'];

const formularySpec = read('pilot_treatments.json');
const formulary = formularySpec.options;
const freshWindow = formularySpec.freshObservationWindowSeconds ?? 40;

export const taskNames = {
  monitor_check: 'Identify ECG monitor',
  connection_check: 'Check connection status',
  supply_check: 'Inspect supplies',
  restock: 'Restore supplies',
  ppe_check: 'Check PPE',
  scene_check: 'Confirm scene safety',
  equipment_ready: 'Prepare equipment',
  history: 'Ask patient / record history',
  assessment: 'Assess patient',
  measure: 'Obtain observations',
  share_findings: 'Share findings',
  reassess: 'Reassess patient',
  lead_review: 'Review clinical plan',
  movement_plan: 'Coordinate movement',
  handover: 'Prepare handover',
  urgent_support: 'Coordinate urgent care (abstract)'
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const randToken = () => randomBytes(24).toString('hex');
const hasTurns = x => Boolean(x?.turnFirst);
const opposite = r => (r === 'michael' ? 'liv' : 'michael');
const roleLabel = r => (r === 'liv' ? 'Liv' : 'Michael');

function pick(seed, key, n) {
  let h = seed >>> 0;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % n;
}

function turn(s, x) {
  if (!hasTurns(x)) return null;
  if (!s.ready[x.turnFirst]) return x.turnFirst;
  const second = opposite(x.turnFirst);
  if (!s.ready[second]) return second;
  return null;
}

function choicesFor(s, x, r) {
  const base = x.choices[r] || [];
  const firstRole = x.turnFirst;
  const firstChoice =
    hasTurns(x) && r !== firstRole && s.choices[firstRole]
      ? (x.choices[firstRole] || []).find(o => o.id === s.choices[firstRole])
      : null;

  return base.map(o => {
    let text = o.text;
    const oneOffDone = o.action && !['reassess', 'measure'].includes(o.action) && Boolean(s.tasks[o.action]);
    if (firstChoice && o.replies) {
      text = o.replies[firstChoice.id] ?? o.replies[firstChoice.event] ?? text;
    }
    if (oneOffDone && o.doneText) {
      text = o.doneText;
    }
    return { ...o, text };
  });
}

function orderChoices(s, x, r) {
  const list = choicesFor(s, x, r);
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
    version: 3,
    mode: mode === 'pilot' ? 'pilot' : 'full',
    id: randomBytes(5).toString('hex'),
    seed,
    invite: randToken(),
    tokens: { michael: randToken(), liv: null },
    index: mode === 'pilot' ? scenes.findIndex(x => x.id === '08.01') : 0,
    rev: 0,
    presence: { michael: now, liv: 0 },
    lastTick: now,
    choices: {},
    committedChoices: {},
    ready: {},
    tasks: {},
    pending: {},
    beat: [],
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
  s.rev++;
  return s.tokens.liv;
}

function log(s, text) {
  s.journal.push({ scene: scenes[s.index]?.id, text, time: Math.floor(s.clockSeconds) });
  if (s.journal.length > 300) s.journal.shift();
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
  s.advanceAt = null;
  s.lastTick = now;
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
        journal: s.journal,
        outcomes: s.outcomes,
        equipment: s.equipment,
        appearance: s.appearance,
        nearCount: s.nearCount,
        clockSeconds: s.clockSeconds
      })
    );
  }

  if (x.caseStart) {
    const list = cases[x.caseStart];
    const v =
      list.find(item => item.id === s.caseOverride?.[x.caseStart]) ??
      list[pick(s.seed, x.caseStart, list.length)];
    const flag = v.treatmentFlag ?? (v.id.endsWith('b') ? 'F1' : v.id.endsWith('c') ? 'F2' : 'none');
    s.patient = {
      kind: x.caseStart,
      variant: v.id,
      initial: v.stability,
      stability: v.stability,
      drift: v.drift,
      base: v,
      age: 0,
      lastCheck: 0,
      measured: null,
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
      personality: ['quiet', 'cheerful', 'anxious'][pick(s.seed, x.caseStart + 'personality', 3)],
      treatmentFlag: flag,
      treatmentLog: [],
      clinicalEvents: [],
      attention: 0
    };
    s.clockSeconds = 0;
    log(s, 'Patient care started.');
  }
}

function observed(p) {
  const delta = p.initial - p.stability;
  return {
    hr: Math.round(clamp(p.base.hr + delta * 0.65, 35, 180)),
    bp: [
      Math.round(clamp(p.base.bp[0] - delta * 0.7, 35, 190)),
      Math.round(clamp(p.base.bp[1] - delta * 0.4, 20, 110))
    ],
    spo2: Math.round(clamp(p.base.spo2 - delta * 0.14, 60, 100)),
    rr: Math.round(clamp(p.base.rr + delta * 0.18, 6, 45))
  };
}

function recordFinding(p, key, label, detail, actor) {
  const existing = p.findings.find(f => f.key === key);
  const item = { key, label, detail, actor: roleLabel(actor), at: Math.floor(p.age) };
  if (existing) Object.assign(existing, item);
  else p.findings.push(item);
}

function evaluateTreatment(p, f, cfg) {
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
  const effect = f.effects?.[reason] ?? {
    stabilityDelta: valid ? 9 : -7,
    driftFactor: 1,
    note: valid ? 'Matched fictional test rules.' : 'Did not match fictional test rules.'
  };
  return { valid, reason, effect, freshObs };
}

function complete(s, r, task) {
  const p = s.patient;
  const who = roleLabel(r);
  const pending = s.pending[r];

  if (task === 'treatment') {
    delete s.pending[r];
    const cfg = pending.config;
    const f = formulary.find(a => a.id === cfg.id);
    const { valid, reason, effect, freshObs } = evaluateTreatment(p, f, cfg);
    const entry = {
      actor: r,
      agent: cfg.id,
      label: f.label,
      amount: cfg.amount,
      route: cfg.route,
      at: Math.floor(p.age),
      appropriate: Boolean(valid),
      reason,
      reviewNote: effect.note,
      freshObservation: freshObs
    };
    p.treatmentLog.push(entry);
    if (!p.base.unsurvivable) {
      p.stability = clamp(p.stability + effect.stabilityDelta, 0, p.initial + 8);
      if (typeof effect.driftFactor === 'number') {
        p.drift = Number(Math.max(0, p.drift * effect.driftFactor).toFixed(4));
      }
    } else if (!valid) {
      p.stability = clamp(p.stability - 7, 0, 100);
    }
    const msg = `${who} recorded simulated formulary entry: ${f.label} (${cfg.amount} · ${cfg.route}).`;
    setFeedback(s, who, 'treatment', msg);
    log(s, `${r}: simulated treatment recorded.`);
    return;
  }

  s.tasks[task] = r;
  delete s.pending[r];

  if (!p) {
    if (task === 'restock') s.equipment.restocked = true;
    else if (!s.equipment.checked.includes(task)) s.equipment.checked.push(task);
    const msg = `${who}: ${taskNames[task]} complete.`;
    setFeedback(s, who, task, msg);
    log(s, `${who}: ${taskNames[task]}.`);
    return;
  }

  if (!p.completed.includes(task)) p.completed.push(task);

  if (task === 'measure' || task === 'reassess') {
    const obs = observed(p);
    p.measured = obs;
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
      rr: obs.rr
    });
    const summary = `${who} ${task === 'measure' ? 'recorded baseline' : 'reassessed'}: BP ${obs.bp[0]}/${obs.bp[1]}, HR ${obs.hr}, SpO₂ ${obs.spo2}% (${Math.floor(p.age)}s).`;
    setFeedback(s, who, task, summary);
  } else if (task === 'history') {
    const histDetail = `${p.base.symptomHistory || 'Patient reports dizziness.'} Fictional test flag: ${p.treatmentFlag}.`;
    recordFinding(p, 'history', 'History', histDetail, r);
    setFeedback(s, who, task, `${who} recorded symptom history (${Math.floor(p.age)}s).`);
  } else if (task === 'assessment') {
    const exam = (p.base.examFindings || [' Responsive, airway clear.']).join(' · ');
    recordFinding(p, 'assessment', 'Assessment', exam, r);
    setFeedback(s, who, task, `${who} completed physical assessment (${Math.floor(p.age)}s).`);
  } else if (task === 'share_findings') {
    p.communications.push({ type: 'share_findings', actor: who, at: Math.floor(p.age) });
    const trend =
      p.observationLog.length >= 2
        ? `BP ${p.observationLog[0].bp.join('/')} → ${p.observationLog.at(-1).bp.join('/')}`
        : p.measured
          ? `BP ${p.measured.bp.join('/')}, HR ${p.measured.hr}`
          : `HR ${observed(p).hr}, SpO₂ ${observed(p).spo2}%`;
    recordFinding(p, 'trend', 'Shared trend', trend, r);
    setFeedback(s, who, task, `${who} shared findings with crew (${trend}).`);
  } else if (task === 'lead_review') {
    p.noticed = true;
    p.communications.push({ type: 'lead_review', actor: who, at: Math.floor(p.age) });
    setFeedback(s, who, task, `Liv reviewed clinical findings and working plan (${Math.floor(p.age)}s).`);
  } else if (task === 'urgent_support') {
    p.escalated = true;
    p.communications.push({ type: 'urgent_support', actor: who, at: Math.floor(p.age) });
    if (!p.base.unsurvivable) {
      p.stability = clamp(p.stability + 6, 0, p.initial + 8);
      p.drift = Number((p.drift * 0.85).toFixed(4));
    }
    setFeedback(s, who, task, `${who} pre-alerted receiving support (${Math.floor(p.age)}s).`);
  } else if (task === 'equipment_ready') {
    recordFinding(p, 'equipment', 'Equipment', 'Monitoring leads and response bags ready', r);
    setFeedback(s, who, task, `${who} verified monitoring and response kit ready.`);
  } else if (task === 'handover') {
    p.communications.push({ type: 'handover', actor: who, at: Math.floor(p.age) });
    setFeedback(s, who, task, `${who} prepared structured receiving handover notes.`);
  } else {
    setFeedback(s, who, task, `${who}: ${taskNames[task]}.`);
  }

  log(s, `${who}: ${taskNames[task]}.`);
}

function stepPatientAndTasks(s, dt) {
  if (s.patient) {
    const p = s.patient;
    p.age += dt;
    s.clockSeconds += dt;
    p.stability = clamp(p.stability - dt * p.drift, 0, 100);
    if (p.kind === 'evening' && p.age - p.lastCheck > 35 && p.stability < p.initial - 6 && !p.delay) {
      p.delay = true;
      p.clinicalEvents.push({ type: 'delayed_reassessment', at: Math.floor(p.age) });
    }
    if (
      p.kind === 'evening' &&
      p.lastCueAt !== null &&
      p.age - p.lastCueAt > 22 &&
      p.lastCheck < p.lastCueAt &&
      !p.missedCue
    ) {
      p.missedCue = true;
      p.clinicalEvents.push({ type: 'unverified_cue', at: Math.floor(p.age) });
    }
  }
  for (const r of roles) {
    if (s.pending[r]) {
      s.pending[r].remaining -= dt;
      if (s.pending[r].remaining <= 0) complete(s, r, s.pending[r].task);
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
    const stepDt = Math.min(1, rem);
    rem -= stepDt;
    stepPatientAndTasks(s, stepDt);
  }
  if (totalDt > 0) s.rev++;

  const x = scenes[s.index];
  const anyPending = roles.some(r => s.pending[r]);
  if (hasTurns(x) && roles.every(r => s.ready[r]) && !anyPending && now >= s.advanceAt) {
    resolve(s, now);
  } else if (!hasTurns(x) && roles.every(r => s.ready[r]) && !anyPending) {
    resolve(s, now);
  } else if (
    s.patient?.kind === 'evening' &&
    s.patient.stability < 35 &&
    x?.id >= '08.04' &&
    x.id <= '08.08' &&
    !anyPending
  ) {
    s.patient.interrupted = true;
    s.patient.clinicalEvents.push({ type: 'urgent_interrupt', at: Math.floor(s.patient.age) });
    setFeedback(s, 'Monitor', 'urgent_interrupt', 'Urgent change in patient condition — conversation interrupted.');
    log(s, 'Patient requires urgent attention; conversation interrupted.');
    s.index = scenes.findIndex(q => q.id === '08.09');
    enter(s, now);
  }
}

function finishCase(s) {
  const p = s.patient;
  if (!p) return;
  const outcome =
    p.stability <= 0
      ? 'critical loss (fictional)'
      : p.stability < 30
        ? 'critical instability'
        : p.stability < 60
          ? 'ongoing concern'
          : 'handover';

  const omissions = ['assessment', 'measure', 'handover'].filter(
    t => !p.completed.includes(t) && !(t === 'measure' && p.completed.includes('reassess'))
  );
  const missedPriorities = [];
  if (omissions.includes('measure')) missedPriorities.push('no_documented_blood_pressure');
  if (p.delay) missedPriorities.push('delayed_reassessment_interval');
  if (p.missedCue) missedPriorities.push('mentioned_cue_not_verified');
  if (p.base.escalationNeeded && p.stability < 58 && !p.escalated) {
    missedPriorities.push('escalation_not_pre_alerted');
  }

  s.outcomes.push({
    kind: p.kind,
    course: p.base.course ?? 'variable',
    outcome,
    delay: p.delay,
    complaint: p.complaint,
    omissions,
    missedPriorities,
    observationCount: p.observationLog.length,
    communications: p.communications,
    tasks: p.completed,
    treatmentLog: p.treatmentLog ?? [],
    personality: p.personality,
    clinicalEvents: p.clinicalEvents ?? [],
    handoverStyle: p.handoverStyle ?? 'standard',
    underlyingSeverity: p.base.unsurvivable
      ? 'overwhelming'
      : p.base.course === 'stable'
        ? 'stable_baseline'
        : p.base.course === 'deteriorating'
          ? 'progressive_instability'
          : 'variable'
  });
  log(s, `Case closed: ${outcome}.`);
  s.patient = null;
}

function resolve(s, now) {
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
    if (s.patient && s.patient.age - s.patient.lastCheck > 35 && s.patient.stability < s.patient.initial - 4) {
      s.patient.complaint = true;
    }
    if (s.patient && x.id === '08.07' && s.nearCount < 2) {
      s.nearCount++;
      if (!s.memories.includes('hand_brush')) s.memories.push('hand_brush');
      log(s, 'Hands brush briefly as both reach for the same item; both move apart. Neither is complaining.');
    }
  }

  if (x.caseEnd) finishCase(s);
  if (s.mode === 'pilot' && x.id === '08.10') {
    s.finished = true;
    return;
  }
  if (x.id === '09.04' && !both('epilogue')) {
    s.finished = true;
    return;
  }
  s.index++;
  enter(s, now);
}

function appendTurnReaction(s, x) {
  const m = s.committedChoices?.michael;
  const l = s.committedChoices?.liv;
  if (!m || !l) return;

  if (x.id === '08.07') {
    if (m.event === 'quiet_joke' && l.event === 'quiet_joke' && s.nearCount < 2) {
      const reactions = [
        'Both reach for the clipboard strap at once — fingers brush briefly before both pull back, slightly flustered.',
        'Hands brush over the clipboard clip; Liv clears her throat while Michael tries not to grin.',
        'A brief accidental brush of hands over the clipboard — both look away laughing, safely belted in.'
      ];
      s.beat.push({
        speaker: 'Scene',
        kind: 'reaction',
        text: reactions[pick(s.seed, '08.07reaction', reactions.length)]
      });
    } else if (m.event === 'quiet_joke' && l.action) {
      s.beat.push({
        speaker: 'Scene',
        kind: 'reaction',
        text: 'Liv takes the clipboard cleanly and turns straight back to the patient check.'
      });
    }
  }
}

export function act(s, role, input, now = Date.now()) {
  if (!roles.includes(role)) throw Error('Invalid role');
  tick(s, now);
  s.presence[role] = now;

  if (input.type === 'pause') {
    s.paused[role] = Boolean(input.value);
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

  if (input.type === 'reply') {
    if (!hasTurns(x) || turn(s, x) !== role || s.pending[role]) {
      throw Error('Not your response yet or action in progress');
    }
    const o = choicesFor(s, x, role).find(item => item.id === input.choice);
    if (!o) throw Error('Invalid choice');

    s.choices[role] = o.id;
    s.committedChoices[role] = o;
    s.ready[role] = true;
    s.beat.push({ speaker: roleLabel(role), text: o.text });
    log(s, `${role}: ${o.text}`);

    if (o.action) {
      const repeatable = ['reassess', 'measure'].includes(o.action);
      const alreadyDone = Boolean(s.tasks[o.action]) && !repeatable;
      const partnerRunningSame = roles.some(r => s.pending[r]?.task === o.action);
      if (!alreadyDone && !partnerRunningSame) {
        s.pending[role] = { task: o.action, remaining: 2.5 };
      } else if (partnerRunningSame) {
        setFeedback(s, roleLabel(role), 'assist', `${roleLabel(role)} joined ${taskNames[o.action].toLowerCase()} in progress.`);
      }
    }

    if (s.patient && o.event === 'assumption') {
      s.patient.attention++;
      s.patient.clinicalEvents.push({ type: 'unverified_assumption', actor: role, at: Math.floor(s.patient.age) });
    }
    if (s.patient && o.event === 'notice') {
      s.patient.lastCueAt = s.patient.age;
      s.patient.clinicalEvents.push({ type: 'cue_mentioned', actor: role, at: Math.floor(s.patient.age) });
    }

    if (roles.every(r => s.ready[r])) {
      appendTurnReaction(s, x);
      const anyPending = roles.some(r => s.pending[r]);
      s.advanceAt = now + (anyPending ? 3300 : 2400);
    }
  } else if (input.type === 'treatment') {
    if (!s.patient || x.id !== '08.09' || role !== 'liv' || s.pending[role] || s.patient.treatmentLog.length) {
      throw Error('Treatment unavailable');
    }
    const f = formulary.find(a => a.id === input.agent);
    if (!f || !f.amounts.includes(input.amount) || !f.routeOptions.includes(input.route)) {
      throw Error('Invalid test configuration');
    }
    s.pending[role] = {
      task: 'treatment',
      remaining: 4,
      config: { id: f.id, amount: input.amount, route: input.route }
    };
    if (roles.every(r => s.ready[r])) {
      s.advanceAt = Math.max(s.advanceAt ?? 0, now + 4600);
    }
  } else if (input.type === 'choose') {
    if (hasTurns(x)) throw Error('Use the active response');
    if (s.ready[role]) throw Error('Already confirmed');
    const o = choicesFor(s, x, role).find(item => item.id === input.choice);
    if (!o) throw Error('Invalid choice');
    s.choices[role] = o.id;
    s.committedChoices[role] = o;
  } else if (input.type === 'task') {
    const t = input.task;
    if (s.pending[role]) throw Error('Player busy or ready');
    if (
      !x.tasks?.includes(t) ||
      (s.tasks[t] && !['reassess', 'measure'].includes(t)) ||
      roles.some(r => s.pending[r]?.task === t)
    ) {
      throw Error('Task unavailable');
    }
    if (t === 'lead_review' && role !== 'liv') throw Error('Clinical lead only');
    s.pending[role] = { task: t, remaining: 2.5 };
    if (hasTurns(x) && roles.every(r => s.ready[r])) {
      s.advanceAt = Math.max(s.advanceAt ?? 0, now + 3200);
    }
  } else if (input.type === 'ready') {
    if (hasTurns(x)) throw Error('Use the active response');
    if (!s.choices[role]) throw Error('Select a response first');
    if (s.pending[role]) throw Error('Finish current action');
    s.ready[role] = true;
    if (roles.every(r => s.ready[r]) && !roles.some(r => s.pending[r])) {
      resolve(s, now);
    }
  } else {
    throw Error('Unknown action');
  }
  s.rev++;
}

function buildSceneDialogue(s, x, p) {
  if (!x) return [];
  const lines = [...x.dialogue];

  if (x.id === '03.08' && s.memories.includes('rv_crasher')) {
    lines.push({ speaker: 'Liv', text: 'And dont crash the stretcher.' });
  }
  if (x.id === '07.02' && s.outcomes.some(o => o.outcome.includes('loss'))) {
    lines.push({ speaker: 'Liv', text: 'Lets take a minute.' });
  }
  if (x.id === '09.02' && s.outcomes.some(o => o.delay)) {
    lines.push({ speaker: 'Liv', text: 'We need to talk about that delayed check.' });
  }

  if (x.id === '08.05') {
    if (s.memories.includes('igm')) {
      lines.push({ speaker: 'Liv', text: 'Still havent forgiven u for that IgM revision argument either.' });
    } else if (s.memories.includes('bad_german')) {
      lines.push({ speaker: 'Liv', text: 'Mr One-German-Noun sitting over there looking smug.' });
    } else if (p && p.attention > 0) {
      lines.push({ speaker: 'Liv', text: 'Pretty relaxed for someone guessing at baseline numbers earlier.' });
    }
  }

  if (x.id === '08.06' && p && p.stability < p.initial - 6) {
    lines.push({
      speaker: 'Patient',
      text: 'Entschuldigung... mir dreht sich gerade wieder ein bisschen.',
      translation: 'Excuse me... things are spinning a little again right now.'
    });
  }

  if (x.id === '08.08') {
    if (p && p.stability < p.initial - 9) {
      lines.splice(0, lines.length, {
        speaker: 'Patient',
        text: 'Entschuldigung... mir wird gerade ziemlich flau.',
        translation: 'Excuse me... Im feeling quite faint right now.'
      });
    } else if (s.memories.includes('hand_brush')) {
      lines.splice(0, lines.length, {
        speaker: 'Michael',
        text: 'U went awfully quiet after that clipboard handoff, by the way. Hospital lights ahead.'
      });
    }
  }

  if (x.id === '08.09' && p) {
    if (p.interrupted || p.stability < 35) {
      lines.splice(0, lines.length, {
        speaker: 'Liv',
        text: 'Hold everything — his condition just shifted hard. Lets get on top of this right now.'
      });
    } else if (p.stability < p.initial - 6) {
      lines.splice(0, lines.length, {
        speaker: 'Liv',
        text: 'Hospital bay ahead — his observations drifted from baseline. Lets review properly before handover.'
      });
    } else {
      lines.splice(0, lines.length, {
        speaker: 'Liv',
        text: 'Pulling up to Notaufnahme. Lets run one clean final review before handover.'
      });
    }
  }

  return lines;
}

function buildPatientCues(p) {
  if (!p) return null;
  if (p.stability <= 0) return 'Patient critically unresponsive — simulation requires immediate review.';
  if (p.stability < 35) return p.base.cuesByStage?.urgent ?? 'URGENT: Patient condition has changed significantly.';
  if (p.stability < p.initial - 12) return p.base.cuesByStage?.moderate ?? 'Patient appears increasingly unwell.';
  if (p.stability < p.initial - 5) return p.base.cuesByStage?.mild ?? 'Patient shifts slightly beneath the blanket.';
  if (p.base.cuesByStage?.calm) return p.base.cuesByStage.calm;
  if (p.personality === 'quiet') return 'Patient rests quietly.';
  if (p.personality === 'anxious') return 'Patient looks towards the crew.';
  return 'Patient appears comfortable.';
}

export function view(s, r, now = Date.now()) {
  tick(s, now);
  s.presence[r] = now;
  const x = scenes[s.index];
  const p = s.patient;
  const obs = p ? observed(p) : null;
  const cues = buildPatientCues(p);
  const partnerRole = opposite(r);
  const partnerPending = s.pending[partnerRole]
    ? {
        actor: roleLabel(partnerRole),
        task: s.pending[partnerRole].task,
        label:
          s.pending[partnerRole].task === 'treatment'
            ? 'Recording simulated formulary entry'
            : taskNames[s.pending[partnerRole].task] || s.pending[partnerRole].task,
        remaining: Math.ceil(s.pending[partnerRole].remaining)
      }
    : null;

  const jointPartnerChoice =
    x?.joint && s.choices[partnerRole]
      ? choicesFor(s, x, partnerRole).find(o => o.id === s.choices[partnerRole])?.text ?? null
      : null;

  return {
    id: s.id,
    role: r,
    mode: s.mode ?? 'full',
    turn: turn(s, x),
    beat: s.beat ?? [],
    holdRemainingMs: s.advanceAt ? Math.max(0, s.advanceAt - now) : 0,
    lastAction: s.lastAction ?? null,
    rev: s.rev,
    scene: x
      ? {
          id: x.id,
          title: x.title,
          description: x.description || (x.chapter === '08' ? 'The shift continues through Frankfurt.' : ''),
          asset:
            x.id === '08.08' && p && p.stability >= p.initial - 5
              ? 'X05'
              : x.id === '08.09' && p && p.stability >= p.initial - 5
                ? 'X04'
                : x.asset,
          chapterTitle: x.chapterTitle,
          chapter: x.chapter,
          clock: x.clock,
          dialogue: buildSceneDialogue(s, x, p),
          turnBased: hasTurns(x),
          joint: Boolean(x.joint),
          jointPartnerChoice,
          choices: orderChoices(s, x, r).map(({ id, text }) => ({ id, text })),
          tasks: (x.tasks || [])
            .filter(t => t !== 'lead_review' || r === 'liv')
            .map(t => ({
              id: t,
              label: taskNames[t],
              repeatable: ['reassess', 'measure'].includes(t),
              done: Boolean(s.tasks[t]) && !['reassess', 'measure'].includes(t),
              busy: roles.some(k => s.pending[k]?.task === t)
            }))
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
              ? 'Recording simulated formulary entry'
              : taskNames[s.pending[r].task] || s.pending[r].task,
          remaining: s.pending[r].remaining
        }
      : undefined,
    partnerPending,
    paused: roles.some(k => s.paused[k]),
    ownPause: Boolean(s.paused[r]),
    clockSeconds: Math.floor(s.clockSeconds),
    patient: p
      ? {
          hr: obs.hr,
          spo2: obs.spo2,
          rr: obs.rr,
          bp: p.measured?.bp ?? null,
          measurementAge: p.measured ? Math.floor(p.age - p.lastCheck) : null,
          cues,
          critical: p.stability <= 0 || p.stability < 35,
          interrupted: Boolean(p.interrupted),
          escalated: Boolean(p.escalated),
          history: p.completed.includes('history')
            ? `${p.base.symptomHistory || 'Patient reports dizziness.'} Fictional test flag: ${p.treatmentFlag}.`
            : null,
          findings: p.findings,
          observations: p.observationLog.slice(-4),
          interventions: p.treatmentLog.map(({ label, agent, amount, route, at, actor }) => ({
            actor: roleLabel(actor),
            label: label || agent,
            amount,
            route,
            at
          })),
          treatment:
            x?.id === '08.09' && r === 'liv' && !p.treatmentLog.length
              ? formulary.map(({ id, label, amounts, routeOptions, reference }) => ({
                  id,
                  label,
                  amounts,
                  routeOptions,
                  reference
                }))
              : null
        }
      : null,
    journal: s.journal.slice(-10),
    outcomes: s.finished ? s.outcomes : [],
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
