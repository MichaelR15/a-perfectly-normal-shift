import { advanceAndView, performFixtureAction as act } from '../tests/helpers.mjs';
import fs from 'node:fs';
import { captionDurationMs } from '../public/dialogue_timing.mjs';
import { cases, conversationRegistry, create, EXPLICIT_MUTUAL_SCENES, join, scenes, TRAUMA_BACKUP_MODES } from '../src/engine.mjs';
import { checkCondition, enterConversationNode } from '../src/conversation.mjs';
import { createPatientState } from '../src/clinical.mjs';
import { completeMovementIfGated } from '../tests/helpers.mjs';
import { INCIDENT_ROUTES, lossAftermath, lossClosure, receivingBay, unstableTransport } from '../src/incident_routes.mjs';

const roles = ['michael', 'liv'];
const keyOf = (scene, node, option) => [scene, node, option].join('/');
const outcomeAlternatives = ['loss_on_scene', 'loss_in_transit', 'loss_at_bay'];
const aftermathScenes = {
  '04.01': ['fall', 'loss_reflection'], '04.02': ['fall', 'loss_cleanup'], '04.03': ['fall', 'loss_reflection'],
  '06.17': ['trauma', 'loss_reflection'], '07.01': ['trauma', 'loss_cleanup'], '07.02': ['trauma', 'loss_reflection'],
  '09.01': ['evening', 'loss_cleanup'], '09.02': ['evening', 'loss_reflection']
};
const routeSpecs = [];
for (const route of Object.values(INCIDENT_ROUTES)) {
  const base = conversationRegistry[route.handover];
  routeSpecs.push(receivingBay(base, route));
  for (const outcome of outcomeAlternatives) routeSpecs.push(lossClosure(base, { outcome, location: base.location }));
  for (const id of route.transport) routeSpecs.push(unstableTransport(conversationRegistry[id]));
}
for (const [id, [, phase]] of Object.entries(aftermathScenes)) routeSpecs.push(lossAftermath(conversationRegistry[id], phase));
const specs = [...Object.values(conversationRegistry), ...routeSpecs];
const options = new Map();
for (const spec of specs) {
  for (const [id, node] of Object.entries(spec.nodes)) {
    for (const option of node.choices ?? []) options.set(keyOf(spec.sceneId, id, option.id), { option, spec, id, node });
  }
}

const evidence = new Map();
const attempts = new Map();
const samples = new Map();
const observedNodes = new Set();
const traversalFailures = [];
const snapshots = new Map();
const choiceCounts = new Map();
const compact = s => {
  const { checkpoints, transcript, journal, ...rest } = s;
  return structuredClone({ ...rest, checkpoints: {}, transcript: [], journal: [] });
};

function reply(s, now, v, choice) {
  act(s, v.role, { type: 'reply', scene: v.scene.id, nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: choice.id }, now);
}

function readVisible(s, now) {
  return roles.map(role => advanceAndView(s, role, now));
}

function capture(s, now, v, choice, method) {
  const key = keyOf(v.scene.id, v.conv.nodeId, choice.id);
  if (evidence.has(key)) return;
  try {
    const base = compact(s);
    const old = base.conv.history.length;
    reply(base, now, v, choice);
    const result = advanceAndView(base, v.role, now);
    const newLines = (base.conv?.history ?? []).slice(old);
    const played = newLines.some(line => line.choiceId === choice.id) || base.convMemory.committedChoices.at(-1) === choice.id;
    if (!played) throw Error('Choice was not recorded');
    evidence.set(key, {
      method, text: choice.text, actor: v.role, variant: s.patient?.variant ?? null,
      nextNode: result.conv?.nodeId ?? null, nextScene: result.scene.id,
      advanceHoldMs: result.conv?.advanceHoldMs ?? Math.round((base.conv?.advanceHoldSeconds ?? 0) * 1000),
      exchange: newLines.map(({ speaker, text, translation, delayMs }) => ({ speaker, text, translation, delayMs })),
      following: roles.flatMap(role => advanceAndView(base, role, now).scene.choices.map(({ id, text }) => ({ role, id, text })))
    });
  } catch (error) {
    attempts.set(key, error.message);
  }
}

function performCare(s, now, v, profile) {
  if (!profile) return false;
  if (Object.values(s.pending || {}).some(Boolean)) return false;
  const id = v.scene.id;
  const p = s.patient;
  const op = (actor, fields) => act(s, actor, { scene: id, ...fields }, now);
  const work = (type, actions) => {
    op('michael', { type: 'procedure', op: 'start', procedureType: type });
    for (const [action, payload] of actions) {
      const inst = advanceAndView(s, 'michael', now).procedures.active.find(q => q.type === type);
      op('michael', { type: 'procedure', op: 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action, payload });
    }
  };
  if (id === '02.01' && !s.shiftState.equipment.vehicleReady) {
    work('equipment_inspection', [...['corpuls_battery', 'pax_seals', 'oxygen_pressure', 'ppe_stock'].map(item => ['inspect_item', { item }]), ['confirm_inspection']]);
    return true;
  }
  if (id === '07.01' && v.shiftState.uniform.contaminated) {
    if (profile % 2 === 0) return false;
    for (const role of roles) {
      for (const stepId of ['remove_ppe', 'change_clothing']) op(role, { type: 'inventory', op: 'cleanup_step', stepId });
    }
    for (const stepId of ['clean_equipment', 'clean_stretcher', 'clean_vehicle', 'dispose_supplies', 'restock_supplies', 'confirm_readiness']) {
      op('michael', { type: 'inventory', op: 'cleanup_step', stepId });
    }
    return true;
  }
  if (!p || !['03.03', '03.04', '06.06', '08.03', '08.04', '08.09'].includes(id) || s.pending.michael) return false;
  const task = v.scene.tasks.find(task => {
    if (task.done || task.busy) return false;
    return ['history', 'ask_onset', 'ask_symptoms', 'ask_meds_allergies', 'ask_prior_episodes', 'exam_perfusion'].includes(task.id)
      && !p.completed.includes(task.id);
  });
  if (task) {
    op('michael', { type: 'task', task: task.id });
    return true;
  }
  if (!p.equipment.nibpCuffApplied && ['03.04', '06.06', '08.03'].includes(id)) {
    work('spo2_nibp_setup', [...['finger_sensor', 'upper_arm_cuff', 'hose_lock'].map(region => ['place_region', { region }]), ['confirm_connection']]);
    return true;
  }
  const target = id === '08.09' && profile > 1 ? 3 : 1;
  if (p.equipment.nibpCuffApplied && !p.equipment.nibpCycle && p.observationLog.length < target) {
    op('michael', { type: 'monitor_control', control: 'trigger_nibp' });
    return true;
  }
  return false;
}

function mutual(s, v, now, choices) {
  for (const [i, role] of roles.entries()) {
    act(s, role, { type: 'choose', scene: v.scene.id, choice: choices[i] }, now);
    act(s, role, { type: 'ready', scene: v.scene.id }, now);
  }
}

function traverse(run) {
  let now = 100000;
  let rng = run + 157;
  const random = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 2 ** 32;
  };
  const s = create(72020 + run, now, 'full', {
    caseVariants: {
      fall: cases.fall[run % 3].id,
      trauma: cases.trauma[Math.floor(run / 3) % 4].id,
      evening: cases.evening[Math.floor(run / 12) % 3].id,
      traumaBackupMode: TRAUMA_BACKUP_MODES[Math.floor(run / 36) % 4]
    }
  });
  join(s, s.invite, now);
  let lastScene;
  let sceneStep = 0;
  for (let i = 0; !s.finished && i < 1100; i++) {
    const [host, partner] = readVisible(s, now);
    if (host.finished) break;
    const scene = host.scene.id;
    if (scene !== lastScene) { sceneStep = 0; lastScene = scene; } else sceneStep++;
    if (!samples.has(scene) || (s.patient && samples.get(scene).s.patient?.patientLocation !== 'receiving_staff' && host.patient?.location === 'receiving_staff')) {
      samples.set(scene, { s: compact(s), now });
    }
    if (process.env.AUDIT_SNAPSHOTS && run === 1 && !snapshots.has(scene)) {
      const checkpoint = compact(s);
      delete checkpoint.tokens;
      delete checkpoint.invite;
      snapshots.set(scene, checkpoint);
    }
    if (host.physicalGate && !host.turn) {
      completeMovementIfGated(s, now);
    } else if (host.turn) {
      const v = host.turn === 'michael' ? host : partner;
      const waiting = host.turn === 'michael' ? partner : host;
      if (waiting.scene.choices.length) throw Error(`Other role received private options in ${scene}/${v.conv.nodeId}`);
      observedNodes.add(scene + '/' + v.conv.nodeId);
      if (!v.scene.choices.length) {
        traversalFailures.push({ run, scene, node: v.conv.nodeId, reason: 'Active speaker had zero choices' });
        break;
      }
      for (const choice of v.scene.choices) capture(s, now, v, choice, 'reached_by_gameplay');
      if (performCare(s, now, host, run % 3)) {
        now += 1100;
        continue;
      }
      const candidates = v.scene.choices.map(choice => {
        const key = keyOf(scene, v.conv.nodeId, choice.id);
        return { choice, key, score: random() * 5 - Math.sqrt(choiceCounts.get(key) ?? 0) };
      });
      const selected = candidates.sort((a, b) => b.score - a.score)[0];
      reply(s, now, v, selected.choice);
      choiceCounts.set(selected.key, (choiceCounts.get(selected.key) ?? 0) + 1);
    } else if (EXPLICIT_MUTUAL_SCENES.has(scene)) {
      mutual(s, host, now, scene === '09.04' ? ['c1', 'c1'] :
        [host, partner].map(v => v.scene.choices[Math.floor(random() * v.scene.choices.length)].id));
    }
    if (sceneStep > 400) throw Error(`Stalled in ${scene}`);
    now += host.turn ? 230 : 1000;
  }
  return s.finished;
}

function project(s, requirements) {
  const { convMemory: memory, shiftState: shift, patient: p } = s;
  const all = value => Array.isArray(value) ? value : [value];
  const obs = count => {
    if (p) p.observationLog = Array.from({ length: count }, (_, index) => ({ at: 20 * index, bp: [125 - index * 5, 78], hr: 80 + index, spo2: 97, rr: 16 }));
  };
  const add = (target, key) => target.push(...all(key));
  const remove = (target, key) => target.filter(item => key !== '*' && !all(key).includes(item));
  const effect = {
    prevChoice: v => { s.conv.prevChoiceId = v; }, prevChoiceIn: v => { s.conv.prevChoiceId = v[0]; },
    committedChoice: v => add(memory.committedChoices, v), notCommittedChoice: v => { memory.committedChoices = remove(memory.committedChoices, v); },
    hasJoke: v => add(memory.jokes, v), notJoke: v => { memory.jokes = remove(memory.jokes, v); },
    hasSubject: v => add(memory.subjects, v), notSubject: v => { memory.subjects = remove(memory.subjects, v); },
    hasChallenge: v => add(memory.challenges, v), notChallenge: v => { memory.challenges = remove(memory.challenges, v); },
    hasPromise: v => add(memory.promises, v), hasFunnyMistake: v => add(memory.funnyMistakes, v),
    hasTouch: v => memory.touches.push({ id: v, summary: 'Audit fixture' }),
    hasGesture: v => memory.gestures.push(typeof v === 'string' ? { id: v, status: 'offered' } : v),
    hasCompliment: v => memory.compliments.push({ id: v, from: v }),
    hasDeclined: v => add(memory.declined, v), notDeclined: v => { memory.declined = remove(memory.declined, v); },
    hasMemory: v => add(s.memories, v),
    hasVariant: v => { const id = all(v)[0]; shift.selectedVariants[id.split('_')[0]] = id; },
    fallOutcome: v => { shift.patientOutcomes.fall = all(v)[0]; },
    traumaOutcome: v => { shift.emotionalContext.traumaOutcome = all(v)[0]; },
    hasContamination: v => { for (const key of Object.keys(s.inventory.contamination)) s.inventory.contamination[key] = v; },
    hasContaminationPart: v => { s.inventory.contamination[v] = true; },
    hasCleanSurface: v => { s.inventory.contamination[v] = false; },
    hasProcedureCompleted: v => s.procedures.history.push(...all(v).map(type => ({ type, status: 'completed', patientInstanceId: p?.patientInstanceId }))),
    hasResourceStatus: v => { s.mdt.resources[v.id].status = all(v.status)[0]; },
    hasDocumentedFinding: v => s.findingsLedger.documented.push({ id: v, patientInstanceId: p?.patientInstanceId }),
    cleanupComplete: v => { for (const key of ['ppeRemoved', 'clothingChanged', 'equipmentCleaned', 'consumablesReplaced']) shift.cleanup[key] = v; },
    hasRestocked: v => { shift.equipment.restocked = v; },
    hasEquipmentChecked: v => add(shift.equipment.checked, v),
    hasTaskDone: v => { for (const task of all(v)) s.tasks[task] = true; },
    missingTask: v => { for (const task of all(v)) delete s.tasks[task]; if (p) p.completed = remove(p.completed, v); },
    hasObsRecorded: v => obs(v ? Math.max(1, p?.observationLog.length ?? 0) : 0),
    traumaBackupMode: v => { shift.supportingResources.traumaBackupMode = all(v)[0]; },
    physicianArrived: v => { shift.supportingResources.physicianArrived = v; },
    hasOmissions: v => { s.outcomes.push({ omissions: v ? ['history'] : [] }); },
    hasOutcomeDelay: v => { s.outcomes = v ? [{ delay: true }] : []; },
    hasAnyLoss: v => { s.outcomes = v ? [{ outcome: 'loss' }] : []; },
    handoverClass: v => {
      if (!p) return;
      const classification = all(v)[0];
      p.enquiriesAsked = ['onset', 'meds_allergies', 'perfusion'];
      p.delay = classification === 'professional_concern';
      p.stability = p.delay ? 40 : 85;
      p.adverseEvents = [];
      obs(3);
      const qualities = {
        excellent_detailed: ['accurate_detailed', 'accurate_detailed'],
        concise_sufficient: ['concise_appropriate'],
        incomplete_honest: ['incomplete_honest'],
        uncertainty_requiring_clarification: ['uncertainty_clarified'],
        conflicting_accounts: ['conflicting_account'],
        unverified_claims: ['unverified_claim'],
        significant_omissions: ['rushed_incomplete'],
        professional_concern: ['rushed_incomplete']
      };
      memory.handoverClaims = (qualities[classification] ?? []).map(quality => ({ quality, patientInstanceId: p.patientInstanceId }));
    },
    handoverLead: v => { memory.handoverPlan.leadSpeaker = v; },
    handoverStyle: v => { memory.handoverPlan.style = v; },
    temptedRush: v => { memory.handoverPlan.temptedRush = v; },
    exchangeCountMin: v => { s.conv.exchangeCount = Math.max(s.conv.exchangeCount, v); },
    exchangeCountMax: v => { s.conv.exchangeCount = Math.min(s.conv.exchangeCount, v); },
    hasUnfinishedTopic: v => memory.unfinishedTopics.push({ topic: v, resolved: false }),
    patientCourse: v => { if (p) p.base.course = all(v)[0]; },
    patientDrifted: v => { if (p) p.stability = p.initial - (v ? 9 : 0); },
    patientCritical: v => { if (p) p.stability = v ? 37 : 65; },
    interrupted: v => { if (p) p.interrupted = v; },
    hasEnquiry: v => { if (p) add(p.enquiriesAsked, v); },
    missingEnquiry: v => { if (p) p.enquiriesAsked = remove(p.enquiriesAsked, v); },
    obsCount: obs, obsCountMin: v => obs(Math.max(v, p?.observationLog.length ?? 0)), obsCountMax: v => obs(Math.min(v, p?.observationLog.length ?? 0)),
    hasCompleteBaseline: v => { if (p) { p.enquiriesAsked = v ? ['onset', 'meds_allergies'] : []; obs(v ? 2 : 0); } },
    incompleteWorkup: v => { if (p) { p.enquiriesAsked = v ? [] : ['onset', 'meds_allergies']; obs(v ? 0 : 2); } },
    hasDelay: v => { if (p) p.delay = v; },
    treated: v => { if (p) p.treatmentLog = v ? [{ label: 'Audit test agent', amount: 'A1', route: 'Test route', at: 12 }] : []; },
    adverseOccurred: v => { if (p) p.adverseEvents = v ? [{ detail: 'Audit effect' }] : []; },
    onSceneTreated: v => { if (p) p.onSceneTreated = v; },
    escalated: v => { if (p) p.escalated = v; },
    sharedFindings: v => { if (p) p.communications = v ? [{ type: 'share_findings' }] : []; },
    unverifiedAssumptionsMin: v => { if (p) p.attention = v; }
  };
  for (const [key, value] of Object.entries(requirements ?? {})) effect[key]?.(value);
}

function fixture(spec, nodeId, option, sample) {
  const s = compact(sample.s);
  const now = sample.now;
  const base = conversationRegistry[spec.sceneId];
  const kind = ({ '03': 'fall', '06': 'trauma', '08': 'evening' })[spec.sceneId.slice(0, 2)];
  if (spec.id !== base.id) {
    if (spec.phase.startsWith('loss_') && aftermathScenes[spec.sceneId]) {
      s.shiftState.patientOutcomes[aftermathScenes[spec.sceneId][0]] = 'loss';
      s.incidentStage = null;
    } else {
      s.patient ??= createPatientState(s.seed, kind);
      s.patient.stability = spec.phase.startsWith('loss_') ? 0 : 40;
      s.incidentStage = { scene: spec.sceneId, outcome: spec.phase, location: spec.location };
    }
  }
  s.conv = { ...s.conv, id: spec.id, nodeId, quiet: false, history: [], advanceHoldSeconds: null };
  project(s, option.when);
  enterConversationNode(s, spec, nodeId, now);
  return { s, now };
}

let completeRuns = 0;
const runCount = Number(process.env.AUDIT_RUNS ?? 288);
for (let run = 0; run < runCount; run++) {
  try { if (traverse(run)) completeRuns++; }
  catch (error) { traversalFailures.push({ run, reason: error.message }); }
}
const natural = evidence.size;
for (const [key, { spec, id, node, option }] of options) {
  if (evidence.has(key) || !samples.has(spec.sceneId)) continue;
  try {
    const { s, now } = fixture(spec, id, option, samples.get(spec.sceneId));
    const v = advanceAndView(s, node.speaker, now);
    const choice = v.scene.choices.find(choice => choice.id === option.id);
    if (choice) capture(s, now, v, choice, 'targeted_fixture');
    else {
      const ctx = { memory: s.convMemory, patient: s.patient, conv: s.conv, state: s };
      const failing = Object.entries(option.when ?? {}).filter(([k, value]) => !checkCondition({ [k]: value }, ctx)).map(([k]) => k);
      attempts.set(key, failing.length ? 'Predicate: ' + failing.join(', ') : 'Active route or node changed: ' + v.scene.id + '/' + v.conv?.nodeId);
    }
  } catch (error) { attempts.set(key, error.message); }
}

const mutualResults = [];
for (const id of EXPLICIT_MUTUAL_SCENES) {
  const sample = samples.get(id);
  if (!sample) continue;
  const choices = scenes[sample.s.index].choices;
  for (const m of choices.michael) for (const l of choices.liv) {
    const s = compact(sample.s);
    const v = advanceAndView(s, 'michael', sample.now);
    mutual(s, v, sample.now, [m.id, l.id]);
    mutualResults.push({ scene: id, michael: m.text, liv: l.text, nextScene: scenes[s.index].id, finished: s.finished, reaction: s.transcript.at(-1) });
  }
}
const result = {
  runCount, completeRuns, visitedAnchors: samples.size, reachableOptionNodes: observedNodes.size,
  totalOptions: options.size, natural, fixture: evidence.size - natural,
  unplayed: [...options].filter(([key]) => !evidence.has(key)).map(([key, { option }]) => ({ key, text: option.text, when: option.when, blocker: attempts.get(key) })),
  traversalFailures: traversalFailures.slice(0, 30), mutualResults, evidence: Object.fromEntries(evidence)
};
const directCuts = [...options].filter(([, { option }]) => option.next === 'ADVANCE_SCENE');
result.cutoffRisk = {
  directCutChoices: directCuts.length,
  replyRevealExceedsHold: directCuts.filter(([key]) => {
    const played = evidence.get(key);
    const readingMs = played?.exchange.reduce((total, line) => total + captionDurationMs(line), 0) ?? 0;
    return readingMs > (played?.advanceHoldMs ?? 0);
  }).length,
  directCutChoicesWithAutomaticReplies: directCuts.filter(([, { option }]) => option.autoExchange?.length).length
};
fs.mkdirSync('.local', { recursive: true });
fs.writeFileSync('.local/dialogue-audit.json', JSON.stringify(result, null, 2) + '\n');
if (process.env.AUDIT_SNAPSHOTS) fs.writeFileSync('.local/audit-stage-snapshots.json', JSON.stringify(Object.fromEntries(snapshots)));
if (process.env.AUDIT_COVERAGE_FILE) {
  const escape = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  const rows = [['Scene', 'Node', 'Choice', 'Role', 'Coverage', 'Variant', 'Next Node', 'Observed Scene', 'Played Text']];
  for (const key of options.keys()) {
    const [scene, node, option] = key.split('/');
    const played = evidence.get(key);
    rows.push([scene, node, option, played?.actor, played?.method ?? 'unplayed', played?.variant, played?.nextNode, played?.nextScene, played?.text]);
  }
  for (const [index, result] of mutualResults.entries()) {
    rows.push([result.scene, 'Mutual decision', index + 1, 'both', 'all_vote_pairs', '', '', result.nextScene,
      `Michael: ${result.michael} | Liv: ${result.liv} | finished: ${result.finished}`]);
  }
  fs.writeFileSync(process.env.AUDIT_COVERAGE_FILE, rows.map(row => row.map(escape).join(',')).join('\n') + '\n');
}
console.log(JSON.stringify({ ...result, evidence: undefined, mutualResults: mutualResults.length }, null, 2));
if (result.unplayed.length || traversalFailures.length || completeRuns !== runCount) process.exitCode = 1;
