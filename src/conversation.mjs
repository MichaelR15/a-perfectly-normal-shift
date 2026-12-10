// V0.4 Reusable Multi-Node Conversation Resolver, Structured Memory & Handover Evaluator

const roleLabel = r => (r === 'liv' ? 'Liv' : 'Michael');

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
    challenges: [],
    clinicalNotes: [],
    unfinishedTopics: [], // [{ topic, resumeNode, interruptedBy, sceneId, resolved }]
    declined: [],
    highlights: [], // [{ category, summary, quote, scene }]
    committedChoices: [], // exact choice IDs committed across the shift
    handoverClaims: [] // [{ question, stance, quality, detail }]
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
  if (cond.hasChallenge && !memory.challenges.includes(cond.hasChallenge)) return false;
  if (cond.hasTouch && !memory.touches.some(t => t.id === cond.hasTouch || cond.hasTouch === '*')) return false;
  if (cond.hasMemory && !state.memories.includes(cond.hasMemory) && !memory.jokes.includes(cond.hasMemory)) {
    return false;
  }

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

  if (cond.hasDelay !== undefined) {
    if (Boolean(patient?.delay) !== cond.hasDelay) return false;
  }

  if (cond.treated !== undefined) {
    const hasTx = Boolean(patient && patient.treatmentLog.length > 0);
    if (hasTx !== cond.treated) return false;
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

  return text
    .replaceAll('{{firstBp}}', firstObs ? firstObs.bp.join('/') : 'unrecorded')
    .replaceAll('{{lastBp}}', lastObs ? lastObs.bp.join('/') : 'unrecorded')
    .replaceAll('{{lastHr}}', lastObs ? String(lastObs.hr) : p?.measured ? String(p.measured.hr) : 'unrecorded')
    .replaceAll('{{obsCount}}', String(p?.observationLog?.length ?? 0))
    .replaceAll('{{lastTx}}', lastTx ? `${lastTx.label} (${lastTx.amount}, ${lastTx.route})` : 'no active agent')
    .replaceAll('{{flag}}', p?.enquiriesAsked?.includes('meds_allergies') ? p.treatmentFlag : 'unverified');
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
    advanceReadyAt: null,
    startedAt: now,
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
  const item = {
    seq: state.conv.history.length + 1,
    speaker: line.speaker,
    text,
    ...(translation ? { translation } : {}),
    kind: line.kind || 'speech',
    ...(meta.choiceId ? { choiceId: meta.choiceId } : {}),
    ...(meta.nodeId ? { nodeId: meta.nodeId } : {}),
    time: Math.floor(state.clockSeconds)
  };
  state.conv.history.push(item);
  state.beat = state.conv.history.slice(-4);
}

export function enterConversationNode(state, convSpec, targetId, now) {
  const conv = state.conv;
  conv.nodeRev++;

  if (!targetId || targetId === 'QUIET') {
    conv.nodeId = null;
    conv.quiet = true;
    conv.quietSince = now;
    return;
  }

  if (targetId === 'ADVANCE_SCENE') {
    conv.nodeId = null;
    conv.quiet = true;
    conv.advanceReadyAt = now + 1100;
    return;
  }

  const node = convSpec.nodes[targetId];
  if (!node) {
    conv.nodeId = null;
    conv.quiet = true;
    conv.quietSince = now;
    return;
  }

  conv.nodeId = targetId;
  conv.quiet = false;
  conv.quietSince = null;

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
  const rawChoices =
    node.speaker === 'joint'
      ? node.choices || []
      : (node.choices || []);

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
  if (eff.decline) pushUnique(mem.declined, eff.decline);
  if (eff.clinicalNote) pushUnique(mem.clinicalNotes, eff.clinicalNote);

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

export function evaluateHandoverSummary(state) {
  const p = state.patient;
  const mem = state.convMemory;
  const claims = mem.handoverClaims || [];
  if (!p) return null;

  const obsCount = p.observationLog.length;
  const hasHistory = p.enquiriesAsked.includes('onset') || p.completed.includes('history');
  const hasMeds = p.enquiriesAsked.includes('meds_allergies');
  const hasExam = p.enquiriesAsked.includes('perfusion') || p.completed.includes('assessment');
  const bluffedCount = claims.filter(c => c.quality === 'bluffed_or_conflicting').length;
  const honestGapCount = claims.filter(c => c.quality === 'honest_uncertainty').length;
  const accurateCount = claims.filter(c => c.quality === 'accurate_detailed').length;
  const conciseChoice = claims.some(c => c.quality === 'concise_appropriate');
  const rushedInappropriate = claims.some(c => c.quality === 'rushed_incomplete');

  let classification = 'concise_accurate';
  if (bluffedCount > 0) {
    classification = 'conflicting_accounts_clarified';
  } else if (rushedInappropriate || (!hasHistory && obsCount === 0)) {
    classification = p.stability < 55 ? 'clinical_concern_incident_review' : 'significant_omissions';
  } else if (p.delay && p.stability < 48 && !p.escalated) {
    classification = 'clinical_concern_incident_review';
  } else if (honestGapCount > 0) {
    classification = 'uncertainty_honestly_acknowledged';
  } else if (conciseChoice && p.base.conciseHandoverAppropriate && obsCount >= 1 && hasHistory) {
    classification = 'concise_accurate';
  } else if (accurateCount >= 2 && obsCount >= 2 && hasHistory && hasMeds && hasExam) {
    classification = 'excellent_detailed';
  } else if (obsCount < 2 || !hasMeds) {
    classification = 'incomplete_with_questioning';
  } else {
    classification = 'concise_accurate';
  }

  return {
    classification,
    accurateCount,
    honestGapCount,
    bluffedCount,
    obsCount,
    hasHistory,
    hasMeds,
    hasExam
  };
}
