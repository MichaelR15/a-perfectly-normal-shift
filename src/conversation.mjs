// V0.5 Reusable Multi-Node Conversation Resolver, Structured Memory, Presentation Metadata & Handover Evaluator
import { captionDurationMs } from '../public/dialogue_timing.mjs';

function pick(seed, key, n) {
  let h = seed >>> 0;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % n;
}

export function createConversationMemory() {
  return {
    jokes: [],
    subjects: [],
    compliments: [],
    touches: [],
    gestures: [], // [{ id, status: 'offered'|'accepted'|'declined', summary, scene }]
    challenges: [],
    promises: [],
    funnyMistakes: [],
    achievements: [],
    clinicalNotes: [],
    unfinishedTopics: [], // [{ topic, resumeNode, interruptedBy, sceneId, resolved }]
    declined: [],
    highlights: [], // [{ category, summary, quote, scene }]
    committedChoices: [], // exact choice IDs committed across the shift
    handoverPlan: {
      leadSpeaker: 'liv', // 'liv' | 'michael'
      style: 'standard', // 'standard' | 'tempted_rush' | 'thorough_first' | 'memory_dare'
      temptedRush: false
    },
    handoverClaims: [] // [{ question, stance, quality, detail, actor, choiceId }]
  };
}

function pushUnique(arr, val) {
  if (val && !arr.includes(val)) arr.push(val);
}

export function checkCondition(cond, ctx) {
  if (!cond) return true;
  const { memory, patient, conv, state } = ctx;

  if (cond.prevChoice && conv?.prevChoiceId !== cond.prevChoice) return false;
  if (cond.prevChoiceIn && !cond.prevChoiceIn.includes(conv?.prevChoiceId)) return false;
  if (cond.committedChoice && !memory.committedChoices.includes(cond.committedChoice)) return false;
  if (cond.notCommittedChoice && memory.committedChoices.includes(cond.notCommittedChoice)) return false;

  if (cond.hasJoke && !memory.jokes.includes(cond.hasJoke)) return false;
  if (cond.notJoke && memory.jokes.includes(cond.notJoke)) return false;
  if (cond.hasSubject && !memory.subjects.includes(cond.hasSubject)) return false;
  if (cond.notSubject && memory.subjects.includes(cond.notSubject)) return false;
  if (cond.hasChallenge && !memory.challenges.includes(cond.hasChallenge)) return false;
  if (cond.notChallenge && memory.challenges.includes(cond.notChallenge)) return false;
  if (cond.hasPromise && !(memory.promises || []).includes(cond.hasPromise)) return false;
  if (cond.hasFunnyMistake && !(memory.funnyMistakes || []).includes(cond.hasFunnyMistake)) return false;
  if (cond.hasTouch && !memory.touches.some(t => t.id === cond.hasTouch || cond.hasTouch === '*')) return false;
  if (cond.hasGesture) {
    const gList = memory.gestures || [];
    const ok =
      typeof cond.hasGesture === 'string'
        ? gList.some(g => g.id === cond.hasGesture && g.status !== 'declined')
        : gList.some(g => g.id === cond.hasGesture.id && (!cond.hasGesture.status || g.status === cond.hasGesture.status));
    if (!ok) return false;
  }
  if (cond.hasCompliment) {
    const match = memory.compliments.some(
      c => cond.hasCompliment === '*' || c.id === cond.hasCompliment || c.from === cond.hasCompliment
    );
    if (!match) return false;
  }
  if (cond.hasDeclined) {
    const match = cond.hasDeclined === '*' ? memory.declined.length > 0 : memory.declined.includes(cond.hasDeclined);
    if (!match) return false;
  }
  if (cond.notDeclined) {
    const match = cond.notDeclined === '*' ? memory.declined.length === 0 : !memory.declined.includes(cond.notDeclined);
    if (!match) return false;
  }
  if (cond.hasMemory && !state.memories.includes(cond.hasMemory) && !memory.jokes.includes(cond.hasMemory)) {
    return false;
  }

  // V0.6 Persistent Shift State & Cross-Chapter Outcome Conditions
  const ss = state?.shiftState;
  if (cond.hasVariant) {
    const allowed = Array.isArray(cond.hasVariant) ? cond.hasVariant : [cond.hasVariant];
    const active = patient?.variant;
    const selected = ss?.selectedVariants ? Object.values(ss.selectedVariants) : [];
    if (!allowed.some(v => v === active || selected.includes(v))) return false;
  }
  if (cond.traumaOutcome) {
    const allowed = Array.isArray(cond.traumaOutcome) ? cond.traumaOutcome : [cond.traumaOutcome];
    const actual = ss?.emotionalContext?.traumaOutcome ?? ss?.patientOutcomes?.trauma ?? null;
    if (!allowed.includes(actual)) return false;
  }
  if (cond.fallOutcome) {
    const allowed = Array.isArray(cond.fallOutcome) ? cond.fallOutcome : [cond.fallOutcome];
    const actual = ss?.patientOutcomes?.fall ?? null;
    if (!allowed.includes(actual)) return false;
  }
  if (cond.hasContamination !== undefined) {
    const invC = state?.inventory?.contamination;
    const c = invC || ss?.contamination;
    const anyContam = c ? Object.values(c).some(Boolean) : Boolean(ss?.uniform?.contaminated);
    if (anyContam !== cond.hasContamination) return false;
  }
  if (cond.hasContaminationPart) {
    const part = cond.hasContaminationPart;
    const invVal = state?.inventory?.contamination?.[part];
    const ssVal = ss?.contamination?.[part];
    if (!invVal && !ssVal) return false;
  }
  if (cond.hasCleanSurface) {
    const invC = state?.inventory?.contamination;
    if (invC && invC[cond.hasCleanSurface]) return false;
  }
  if (cond.hasProcedureCompleted) {
    const reqs = Array.isArray(cond.hasProcedureCompleted) ? cond.hasProcedureCompleted : [cond.hasProcedureCompleted];
    const patInstId = patient?.patientInstanceId || null;
    const hist = (state?.procedures?.history || []).filter(p => {
      if (p.status !== 'completed') return false;
      if (patInstId) return p.patientInstanceId === patInstId;
      return !p.patientInstanceId;
    });
    if (!reqs.every(t => hist.some(p => p.type === t))) return false;
  }
  if (cond.hasResourceStatus) {
    const { id, status } = cond.hasResourceStatus;
    const actual = state?.mdt?.resources?.[id]?.status;
    const allowed = Array.isArray(status) ? status : [status];
    if (!allowed.includes(actual)) return false;
  }
  if (cond.hasDocumentedFinding) {
    const target = cond.hasDocumentedFinding;
    const patInstId = patient?.patientInstanceId || null;
    const docs = (state?.findingsLedger?.documented || []).filter(d => {
      if (patInstId) return d && typeof d === 'object' && d.patientInstanceId === patInstId;
      return true;
    });
    const matched = docs.some(d =>
      typeof d === 'string'
        ? !patInstId && d === target
        : d && (d.id === target || d.key === target || d.source === target)
    );
    if (!matched) return false;
  }
  if (cond.cleanupComplete !== undefined) {
    const cl = ss?.cleanup;
    const done = Boolean(cl?.ppeRemoved && cl?.clothingChanged && cl?.equipmentCleaned && cl?.consumablesReplaced);
    if (done !== cond.cleanupComplete) return false;
  }
  if (cond.hasRestocked !== undefined) {
    if (Boolean(ss?.equipment?.restocked ?? state?.equipment?.restocked) !== cond.hasRestocked) return false;
  }
  if (cond.hasEquipmentChecked) {
    const checked = ss?.equipment?.checked ?? state?.equipment?.checked ?? [];
    if (!checked.includes(cond.hasEquipmentChecked)) return false;
  }
  if (cond.hasTaskDone) {
    const reqs = Array.isArray(cond.hasTaskDone) ? cond.hasTaskDone : [cond.hasTaskDone];
    const done = reqs.every(t => Boolean(state?.tasks?.[t] || patient?.completed?.includes(t)));
    if (!done) return false;
  }
  if (cond.missingTask) {
    const reqs = Array.isArray(cond.missingTask) ? cond.missingTask : [cond.missingTask];
    const anyMissing = reqs.some(t => !state?.tasks?.[t] && !patient?.completed?.includes(t));
    if (!anyMissing) return false;
  }
  if (cond.hasObsRecorded !== undefined) {
    const hasObs = (patient?.observationLog?.length ?? 0) > 0;
    if (hasObs !== cond.hasObsRecorded) return false;
  }
  if (cond.traumaBackupMode) {
    const allowed = Array.isArray(cond.traumaBackupMode) ? cond.traumaBackupMode : [cond.traumaBackupMode];
    const actual = ss?.supportingResources?.traumaBackupMode ?? null;
    if (!allowed.includes(actual)) return false;
  }
  if (cond.physicianArrived !== undefined) {
    if (Boolean(ss?.supportingResources?.physicianArrived) !== cond.physicianArrived) return false;
  }
  if (cond.hasOmissions !== undefined) {
    const lastOutcome = (state?.outcomes || []).at(-1);
    const hasOm = Boolean(lastOutcome && ((lastOutcome.omissions?.length ?? 0) > 0 || lastOutcome.delay));
    if (hasOm !== cond.hasOmissions) return false;
  }
  if (cond.hasOutcomeDelay !== undefined) {
    const hadDelay = Boolean((state?.outcomes || []).some(o => o.delay));
    if (hadDelay !== cond.hasOutcomeDelay) return false;
  }
  if (cond.hasAnyLoss !== undefined) {
    const hadLoss = Boolean((state?.outcomes || []).some(o => String(o.outcome || '').includes('loss')));
    if (hadLoss !== cond.hasAnyLoss) return false;
  }

  if (cond.handoverLead && (memory.handoverPlan?.leadSpeaker || 'liv') !== cond.handoverLead) return false;
  if (cond.handoverStyle && (memory.handoverPlan?.style || 'standard') !== cond.handoverStyle) return false;
  if (cond.temptedRush !== undefined && Boolean(memory.handoverPlan?.temptedRush) !== cond.temptedRush) {
    return false;
  }
  if (cond.handoverClass || cond.notHandoverClass) {
    const cls = patient ? evaluateHandoverSummary({ patient, convMemory: memory })?.classification : null;
    if (cond.handoverClass) {
      const allowed = Array.isArray(cond.handoverClass) ? cond.handoverClass : [cond.handoverClass];
      if (!allowed.includes(cls)) return false;
    }
    if (cond.notHandoverClass) {
      const blocked = Array.isArray(cond.notHandoverClass) ? cond.notHandoverClass : [cond.notHandoverClass];
      if (blocked.includes(cls)) return false;
    }
  }

  if (cond.exchangeCountMin !== undefined && (conv?.exchangeCount ?? 0) < cond.exchangeCountMin) return false;
  if (cond.exchangeCountMax !== undefined && (conv?.exchangeCount ?? 0) > cond.exchangeCountMax) return false;

  if (cond.hasUnfinishedTopic) {
    const match = memory.unfinishedTopics.some(
      u => !u.resolved && (cond.hasUnfinishedTopic === '*' || u.topic === cond.hasUnfinishedTopic)
    );
    if (!match) return false;
  }

  if (cond.patientCourse) {
    const allowed = Array.isArray(cond.patientCourse) ? cond.patientCourse : [cond.patientCourse];
    if (!patient || !allowed.includes(patient.base?.course)) return false;
  }

  if (cond.patientDrifted !== undefined) {
    const drifted = Boolean(patient && patient.stability < patient.initial - 6);
    if (drifted !== cond.patientDrifted) return false;
  }

  if (cond.patientCritical !== undefined) {
    const crit = Boolean(patient && patient.stability < 38);
    if (crit !== cond.patientCritical) return false;
  }

  if (cond.interrupted !== undefined) {
    if (Boolean(patient?.interrupted) !== cond.interrupted) return false;
  }

  if (cond.hasEnquiry) {
    const reqs = Array.isArray(cond.hasEnquiry) ? cond.hasEnquiry : [cond.hasEnquiry];
    if (!patient || !reqs.every(k => patient.enquiriesAsked.includes(k))) return false;
  }

  if (cond.missingEnquiry) {
    const reqs = Array.isArray(cond.missingEnquiry) ? cond.missingEnquiry : [cond.missingEnquiry];
    if (patient && reqs.every(k => patient.enquiriesAsked.includes(k))) return false;
  }

  if (cond.obsCount !== undefined) {
    const count = patient?.observationLog?.length ?? 0;
    if (count !== cond.obsCount) return false;
  }

  if (cond.obsCountMin !== undefined) {
    const count = patient?.observationLog?.length ?? 0;
    if (count < cond.obsCountMin) return false;
  }

  if (cond.obsCountMax !== undefined) {
    const count = patient?.observationLog?.length ?? 0;
    if (count > cond.obsCountMax) return false;
  }

  if (cond.incompleteWorkup !== undefined) {
    const hasBp = (patient?.observationLog?.length ?? 0) >= 1;
    const hasOnset = Boolean(patient?.enquiriesAsked?.includes('onset') || patient?.completed?.includes('history'));
    const hasMeds = Boolean(patient?.enquiriesAsked?.includes('meds_allergies') || patient?.completed?.includes('history'));
    const incomplete = !hasBp || !hasOnset || !hasMeds;
    if (incomplete !== cond.incompleteWorkup) return false;
  }

  if (cond.hasCompleteBaseline !== undefined) {
    const hasBp = (patient?.observationLog?.length ?? 0) >= 1;
    const hasOnset = Boolean(patient?.enquiriesAsked?.includes('onset') || patient?.completed?.includes('history'));
    const hasMeds = Boolean(patient?.enquiriesAsked?.includes('meds_allergies') || patient?.completed?.includes('history'));
    const complete = hasBp && hasOnset && hasMeds;
    if (complete !== cond.hasCompleteBaseline) return false;
  }

  if (cond.hasDelay !== undefined) {
    if (Boolean(patient?.delay) !== cond.hasDelay) return false;
  }

  if (cond.treated !== undefined) {
    const hasTx = Boolean(patient && patient.treatmentLog.length > 0);
    if (hasTx !== cond.treated) return false;
  }

  if (cond.adverseOccurred !== undefined) {
    const hasAdv = Boolean(patient && (patient.adverseEvents?.length ?? 0) > 0);
    if (hasAdv !== cond.adverseOccurred) return false;
  }

  if (cond.onSceneTreated !== undefined) {
    if (Boolean(patient?.onSceneTreated) !== cond.onSceneTreated) return false;
  }

  if (cond.escalated !== undefined) {
    if (Boolean(patient?.escalated) !== cond.escalated) return false;
  }

  if (cond.sharedFindings !== undefined) {
    const shared = Boolean(patient?.communications?.some(c => c.type === 'share_findings'));
    if (shared !== cond.sharedFindings) return false;
  }

  if (cond.unverifiedAssumptionsMin !== undefined) {
    const count = patient?.attention ?? 0;
    if (count < cond.unverifiedAssumptionsMin) return false;
  }

  return true;
}

export function interpolateDialogueText(text, state) {
  if (!text || !text.includes('{{')) return text;
  const p = state.patient;
  const firstObs = p?.observationLog?.[0];
  const lastObs = p?.observationLog?.at(-1);
  const lastTx = p?.treatmentLog?.at(-1);
  const hf = p?.base?.handoverFacts || {};

  const askedOnset = Boolean(p?.enquiriesAsked?.includes('onset') || p?.completed?.includes('history'));
  const askedSymptoms = Boolean(p?.enquiriesAsked?.includes('symptoms'));
  const askedMeds = Boolean(p?.enquiriesAsked?.includes('meds_allergies') || p?.completed?.includes('history'));
  const askedPrior = Boolean(p?.enquiriesAsked?.includes('prior_episodes'));
  const askedExam = Boolean(p?.enquiriesAsked?.includes('perfusion') || p?.completed?.includes('assessment'));

  return text
    .replaceAll('{{firstBp}}', firstObs ? firstObs.bp.join('/') : 'unrecorded')
    .replaceAll('{{lastBp}}', lastObs ? lastObs.bp.join('/') : 'unrecorded')
    .replaceAll('{{lastHr}}', lastObs ? String(lastObs.hr) : p?.measured ? String(p.measured.hr) : 'unrecorded')
    .replaceAll('{{obsCount}}', String(p?.observationLog?.length ?? 0))
    .replaceAll('{{lastTx}}', lastTx ? `${lastTx.label} (${lastTx.amount}, ${lastTx.route})` : 'no active agent')
    .replaceAll('{{flag}}', askedMeds ? p.treatmentFlag : 'unverified')
    .replaceAll('{{onsetSummary}}', askedOnset ? hf.onset || p.base?.enquiries?.onset?.summary || 'confirmed evening onset' : 'onset unverified')
    .replaceAll('{{symptomsSummary}}', askedSymptoms ? hf.symptoms || p.base?.enquiries?.symptoms?.summary || 'associated symptoms checked' : 'symptoms not separately queried')
    .replaceAll('{{medsSummary}}', askedMeds ? hf.meds || p.base?.enquiries?.meds_allergies?.summary || `NKDA, flag ${p.treatmentFlag}` : 'medications and allergies unverified')
    .replaceAll('{{priorSummary}}', askedPrior ? hf.prior || p.base?.enquiries?.prior_episodes?.summary || 'prior baseline checked' : 'prior episodes not queried')
    .replaceAll('{{examSummary}}', askedExam ? hf.exam || p.base?.enquiries?.perfusion?.summary || 'peripheral perfusion checked' : 'peripheral exam unrecorded');
}

export function startSceneConversation(state, convSpec, now) {
  const conv = {
    id: convSpec.id,
    sceneId: convSpec.sceneId,
    phase: convSpec.phase,
    location: convSpec.location,
    nodeId: null,
    nodeRev: (state.conv?.nodeRev ?? 0) + 1,
    prevChoiceId: null,
    prevSpeaker: null,
    exchangeCount: 0,
    quiet: false,
    quietSince: null,
    quietElapsedSeconds: 0,
    advanceReadyAt: null,
    advanceHoldSeconds: null,
    readingSeconds: 0,
    startedAt: now,
    elapsedSeconds: 0,
    idleSeconds: 0,
    history: []
  };
  state.conv = conv;
  const entry = resolveNextTarget(convSpec.entryNode, {
    memory: state.convMemory,
    patient: state.patient,
    conv,
    state
  });
  enterConversationNode(state, convSpec, entry, now);
}

export function resolveNextTarget(nextSpec, ctx) {
  if (!nextSpec) return 'QUIET';
  if (typeof nextSpec === 'string') return nextSpec;
  if (Array.isArray(nextSpec)) {
    for (const branch of nextSpec) {
      if (checkCondition(branch.when, ctx)) return branch.to;
    }
  }
  return 'QUIET';
}

export function appendConvLine(state, line, meta = {}) {
  if (!state.conv) return;
  const text = interpolateDialogueText(line.text, state);
  const translation = line.translation ? interpolateDialogueText(line.translation, state) : undefined;
  const expression = line.expression || meta.expression || undefined;
  const delayMs = typeof line.delayMs === 'number' ? line.delayMs : meta.delayMs;
  const item = {
    seq: state.conv.history.length + 1,
    speaker: line.speaker,
    text,
    ...(translation ? { translation } : {}),
    kind: line.kind || 'speech',
    ...(line.direction && line.kind !== 'action' ? { direction: line.direction } : {}),
    ...(expression ? { expression } : {}),
    ...(typeof delayMs === 'number' ? { delayMs } : {}),
    ...(meta.choiceId ? { choiceId: meta.choiceId } : {}),
    ...(meta.nodeId ? { nodeId: meta.nodeId } : {}),
    time: Math.floor(state.clockSeconds)
  };
  state.conv.history.push(item);
  // Budget for the slowest supported pace on both crew screens.
  state.conv.readingSeconds = (state.conv.readingSeconds ?? 0) + captionDurationMs(item, true, 'relaxed') / 1000;
  if (typeof state.conv.advanceHoldSeconds === 'number') {
    state.conv.advanceHoldSeconds = Math.max(state.conv.advanceHoldSeconds, state.conv.readingSeconds + 0.35);
  }
  state.beat = state.conv.history.slice(-4);
}

export function enterConversationNode(state, convSpec, targetId, now) {
  const conv = state.conv;
  conv.nodeRev++;

  if (!targetId || targetId === 'QUIET') {
    conv.nodeId = null;
    conv.quiet = true;
    conv.quietSince = now;
    conv.quietElapsedSeconds = 0;
    return;
  }

  if (targetId === 'ADVANCE_SCENE') {
    conv.nodeId = null;
    conv.quiet = true;
    conv.advanceHoldSeconds = Math.max(1.4, (conv.readingSeconds ?? 0) + 0.35);
    conv.advanceReadyAt = now + conv.advanceHoldSeconds * 1000;
    return;
  }

  const node = convSpec.nodes[targetId];
  if (!node) {
    conv.nodeId = null;
    conv.quiet = true;
    conv.quietSince = now;
    conv.quietElapsedSeconds = 0;
    return;
  }

  conv.nodeId = targetId;
  conv.quiet = false;
  conv.quietSince = null;
  conv.quietElapsedSeconds = 0;

  const ctx = { memory: state.convMemory, patient: state.patient, conv, state };
  if (Array.isArray(node.opening)) {
    for (const line of node.opening) {
      if (checkCondition(line.when, ctx)) {
        appendConvLine(state, line, { nodeId: targetId });
      }
    }
  }

  // Automatic pure-exchange node (no player choice, immediately chains to node.next)
  if (node.speaker === 'auto') {
    const nextId = resolveNextTarget(node.next, ctx);
    enterConversationNode(state, convSpec, nextId, now);
  }
}

export function getAvailableNodeChoices(state, convSpec, role) {
  const conv = state.conv;
  if (!conv || conv.quiet || !conv.nodeId) return [];
  const node = convSpec.nodes[conv.nodeId];
  if (!node) return [];

  // Strict privacy: waiting player receives ZERO ordinary dialogue choices!
  if (node.speaker !== 'joint' && node.speaker !== role) return [];

  const ctx = { memory: state.convMemory, patient: state.patient, conv, state };
  const rawChoices = node.choices || [];
  const filtered = rawChoices.filter(opt => checkCondition(opt.when, ctx));

  const ordered = [...filtered].sort((a, b) => {
    const keyPrefix = node.speaker === 'joint' ? conv.nodeId + 'joint' : conv.nodeId + role;
    return pick(state.seed, keyPrefix + a.id, 100000) - pick(state.seed, keyPrefix + b.id, 100000);
  });

  return ordered.map(opt => ({
    ...opt,
    renderedText: interpolateDialogueText(opt.text, state)
  }));
}

export function applyMemoryEffects(state, opt, sceneId) {
  const mem = state.convMemory;
  const eff = opt.memory;
  if (!eff) return;

  if (eff.addJoke) {
    pushUnique(mem.jokes, eff.addJoke);
    pushUnique(state.memories, eff.addJoke);
  }
  if (eff.addSubject) pushUnique(mem.subjects, eff.addSubject);
  if (eff.addChallenge) pushUnique(mem.challenges, eff.addChallenge);
  if (eff.addPromise) pushUnique(mem.promises, eff.addPromise);
  if (eff.addFunnyMistake) pushUnique(mem.funnyMistakes, eff.addFunnyMistake);
  if (eff.addAchievement) pushUnique(mem.achievements, eff.addAchievement);
  if (eff.decline) pushUnique(mem.declined, eff.decline);
  if (eff.clinicalNote) pushUnique(mem.clinicalNotes, eff.clinicalNote);

  if (eff.handoverPlan) {
    mem.handoverPlan = {
      ...(mem.handoverPlan || { leadSpeaker: 'liv', style: 'standard', temptedRush: false }),
      ...eff.handoverPlan
    };
  }

  if (eff.compliment) {
    mem.compliments.push({ ...eff.compliment, scene: sceneId });
  }

  if (eff.touch) {
    const isNear = Boolean(eff.touch.nearFace);
    if (!isNear || state.nearCount < 2) {
      if (isNear) state.nearCount++;
      mem.touches.push({
        id: eff.touch.id,
        summary: eff.touch.summary,
        scene: sceneId
      });
      pushUnique(state.memories, eff.touch.id);
    }
  }

  if (eff.addUnfinishedTopic) {
    const topic = typeof eff.addUnfinishedTopic === 'string' ? eff.addUnfinishedTopic : eff.addUnfinishedTopic.topic;
    if (topic && !mem.unfinishedTopics.some(u => u.topic === topic && !u.resolved)) {
      mem.unfinishedTopics.push({
        topic,
        resumeNode: eff.addUnfinishedTopic.resumeNode || null,
        interruptedBy: eff.addUnfinishedTopic.interruptedBy || 'arrival',
        sceneId,
        resolved: false
      });
    }
  }

  if (eff.resolveTopic) {
    for (const u of mem.unfinishedTopics) {
      if (u.topic === eff.resolveTopic || eff.resolveTopic === '*') {
        u.resolved = true;
      }
    }
  }

  if (eff.gesture) {
    if (!mem.gestures) mem.gestures = [];
    const existing = mem.gestures.find(g => g.id === eff.gesture.id);
    if (existing) {
      existing.status = eff.gesture.status || existing.status;
      if (eff.gesture.summary) existing.summary = eff.gesture.summary;
      existing.scene = sceneId;
    } else {
      mem.gestures.push({
        id: eff.gesture.id,
        status: eff.gesture.status || 'accepted',
        summary: eff.gesture.summary || eff.gesture.id,
        scene: sceneId
      });
    }
    if (eff.gesture.status === 'declined') pushUnique(mem.declined, eff.gesture.id);
  }

  if (eff.shiftFlag && state.shiftState) {
    const sf = eff.shiftFlag;
    const ss = state.shiftState;
    if (sf.hairLoose !== undefined) ss.uniform.hairLoose = Boolean(sf.hairLoose);
    if (sf.jacketOpen !== undefined) ss.uniform.jacketOpen = Boolean(sf.jacketOpen);
    if (sf.contaminated !== undefined) ss.uniform.contaminated = Boolean(sf.contaminated);
    if (sf.ppeWorn !== undefined) ss.uniform.ppeWorn = Boolean(sf.ppeWorn);
    if (sf.vehicleReady !== undefined) ss.equipment.vehicleReady = Boolean(sf.vehicleReady);
    if (sf.restocked !== undefined) {
      ss.equipment.restocked = Boolean(sf.restocked);
      state.equipment.restocked = Boolean(sf.restocked);
    }
    if (sf.tone) ss.emotionalContext.tone = sf.tone;
    if (sf.delegation) ss.crewExperience.delegations = (ss.crewExperience.delegations || 0) + 1;
  }

  if (eff.consume && state.shiftState?.equipment?.consumables) {
    const { item, amount = 1 } = eff.consume;
    if (typeof state.shiftState.equipment.consumables[item] === 'number') {
      state.shiftState.equipment.consumables[item] = Math.max(
        0,
        state.shiftState.equipment.consumables[item] - amount
      );
    }
  }

  if (eff.highlight) {
    if (!mem.highlights.some(h => h.summary === eff.highlight.summary)) {
      mem.highlights.push({
        category: eff.highlight.category || 'banter',
        summary: eff.highlight.summary,
        quote: eff.highlight.quote ? interpolateDialogueText(eff.highlight.quote, state) : null,
        scene: sceneId
      });
    }
  }
}

export function interruptActiveConversation(state, convSpec, reason, spokenInterruptLine = null) {
  const conv = state.conv;
  if (!conv) return;
  if (conv.nodeId && !conv.quiet) {
    const node = convSpec?.nodes?.[conv.nodeId];
    if (node?.topic) {
      const existing = state.convMemory.unfinishedTopics.find(u => u.topic === node.topic && !u.resolved);
      if (!existing) {
        state.convMemory.unfinishedTopics.push({
          topic: node.topic,
          resumeNode: node.resumeNode || null,
          interruptedBy: reason,
          sceneId: conv.sceneId,
          resolved: false
        });
      }
    }
  }
  if (spokenInterruptLine) {
    appendConvLine(state, spokenInterruptLine);
  }
  conv.nodeRev++;
}

// V0.5–V0.7.1 — Unified 8-Outcome Evidence-Based Handover Evaluator (strictly isolated per patientInstanceId)
export function evaluateHandoverSummary(state) {
  const p = state.patient;
  const mem = state.convMemory;
  const patInstId = p?.patientInstanceId || null;
  const matchesClaim = rec => !patInstId || !rec?.patientInstanceId || rec.patientInstanceId === patInstId;
  const matchesEvidence = rec => !patInstId ? true : Boolean(rec && rec.patientInstanceId === patInstId);
  const claims = (mem.handoverClaims || []).filter(matchesClaim);
  const rawLedger = state.findingsLedger || { observed: [], documented: [], communicated: [] };
  const ledger = {
    observed: (rawLedger.observed || []).filter(matchesEvidence),
    documented: (rawLedger.documented || []).filter(matchesEvidence),
    communicated: (rawLedger.communicated || []).filter(matchesEvidence)
  };
  const allProcs = Array.isArray(state.procedures) ? state.procedures : state.procedures?.history || [];
  const procs = allProcs.filter(pr => {
    if (patInstId) return pr.patientInstanceId === patInstId;
    return true;
  });
  if (!p) return null;

  const obsCount = p.observationLog.length;
  const hasHistory =
    p.enquiriesAsked.includes('onset') ||
    p.completed.includes('history') ||
    ledger.observed.some(f => f.key === 'onset' || f.key === 'history' || f.id === 'onset' || f.id === 'history');
  const hasMeds =
    p.enquiriesAsked.includes('meds_allergies') ||
    p.completed.includes('history') ||
    ledger.observed.some(f => f.key === 'meds_allergies' || f.id === 'meds_allergies');
  const hasExam =
    p.enquiriesAsked.includes('perfusion') ||
    p.completed.includes('assessment') ||
    procs.some(pr => (pr.type === 'physical_assessment' || pr.type === 'bleeding_control') && pr.status === 'completed') ||
    ledger.observed.some(f => f.key?.startsWith('assessment:') || f.id?.startsWith('exam_') || f.id?.startsWith('trauma_'));

  const unverifiedCount = claims.filter(c => c.quality === 'unverified_claim').length;
  const conflictCount = claims.filter(
    c => c.quality === 'conflicting_account' || c.quality === 'bluffed_or_conflicting'
  ).length;
  const partnerRecoveryCount = claims.filter(c => c.quality === 'partner_recovery').length;
  const uncertaintyCount = claims.filter(c => c.quality === 'uncertainty_clarified').length;
  const honestIncompleteCount = claims.filter(
    c => c.quality === 'incomplete_honest' || c.quality === 'honest_uncertainty'
  ).length;
  const accurateCount = claims.filter(c => c.quality === 'accurate_detailed').length;
  const conciseChoice = claims.some(c => c.quality === 'concise_appropriate');
  const rushedInappropriate = claims.some(c => c.quality === 'rushed_incomplete');

  const bluffedCount = unverifiedCount + conflictCount;
  const honestGapCount = uncertaintyCount + honestIncompleteCount;

  // Strictly separate patient physiological severity from handover quality:
  // A critically unstable patient with accurate, detailed, honest, escalated care can still earn excellent_detailed.
  const patientSeverity = p.stability < 38 ? 'critical' : p.stability < 64 ? 'moderate' : 'stable';
  const avoidableClinicalFailure = Boolean(
    p.delay || p.adverseEvents.length > 0 || (p.base.escalationNeeded && !p.escalated)
  );

  let classification = 'concise_sufficient';
  if (
    (p.stability < 48 && avoidableClinicalFailure) ||
    (rushedInappropriate && partnerRecoveryCount === 0 && p.stability < 58)
  ) {
    classification = 'professional_concern';
  } else if (conflictCount > 0) {
    classification = 'conflicting_accounts';
  } else if (unverifiedCount > 0) {
    classification = 'unverified_claims';
  } else if ((rushedInappropriate && partnerRecoveryCount === 0) || (!hasHistory && obsCount === 0)) {
    classification = 'significant_omissions';
  } else if (uncertaintyCount > 0 || (p.delay && honestGapCount > 0)) {
    classification = 'uncertainty_requiring_clarification';
  } else if (conciseChoice && p.base.conciseHandoverAppropriate && obsCount >= 1 && hasHistory && hasMeds) {
    classification = 'concise_sufficient';
  } else if ((accurateCount + partnerRecoveryCount) >= 2 && obsCount >= 2 && hasHistory && hasMeds && hasExam && !p.delay) {
    classification = 'excellent_detailed';
  } else if (honestIncompleteCount > 0 || obsCount < 2 || !hasMeds || !hasHistory) {
    classification = 'incomplete_honest';
  } else {
    classification = 'concise_sufficient';
  }

  return {
    classification,
    incidentKind: p.kind,
    patientVariant: p.variant,
    patientSeverity,
    avoidableClinicalFailure,
    leadSpeaker: mem.handoverPlan?.leadSpeaker || 'liv',
    plannedStyle: mem.handoverPlan?.style || 'standard',
    accurateCount,
    partnerRecoveryCount,
    honestGapCount,
    unverifiedCount,
    conflictCount,
    bluffedCount,
    obsCount,
    hasHistory,
    hasMeds,
    hasExam,
    ledgerCounts: {
      observed: ledger.observed?.length ?? 0,
      documented: ledger.documented?.length ?? 0,
      communicated: ledger.communicated?.length ?? 0
    }
  };
}
