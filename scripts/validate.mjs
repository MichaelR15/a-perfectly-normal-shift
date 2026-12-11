import fs from 'node:fs';
import assert from 'node:assert/strict';
import { chapters, scenes, cases, taskNames, chapter8Conversations, conversationRegistry, EXPLICIT_MUTUAL_SCENES } from '../src/engine.mjs';
import { checkCondition } from '../src/conversation.mjs';

const readJson = rel => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));

const assets = readJson('../content/asset_manifest.json');
const treatments = readJson('../content/pilot_treatments.json');
const media = readJson('../public/media.json');

const ids = new Set(assets.map(a => a.ID));
const prohibitedIds = new Set(['X05P', 'X05Q', 'X05R', 'X05S', 'X05T', 'X05U', 'X05V', 'X05W', 'X05M']);

assert.equal(ids.size, 115, 'Catalogue must contain exactly 115 unique entries');
assert.equal(chapters.slice(0, 9).flatMap(c => c.scenes).length, 72, 'Must preserve 72 main scenes');
assert.equal(new Set(scenes.map(s => s.id)).size, 75, 'Must preserve 75 total scenes (72 main + 3 epilogue)');
assert.equal(Object.values(cases).filter(Array.isArray).flat().length, 10, 'Must preserve 10 case variants');

for (const s of scenes) {
  assert(!s.asset || ids.has(s.asset), `Bad asset ${s.id}: ${s.asset}`);
  assert(!s.asset || !prohibitedIds.has(s.asset), `Prohibited restricted asset referenced in ${s.id}: ${s.asset}`);

  for (const role of ['michael', 'liv']) {
    const list = s.choices[role];
    assert(Array.isArray(list) && list.length > 0, `Missing choices for ${role} in ${s.id}`);
    assert.equal(new Set(list.map(c => c.id)).size, list.length, `Duplicate choice ID in ${s.id} (${role})`);
    assert.equal(new Set(list.map(c => c.text)).size, list.length, `Duplicate choice text in ${s.id} (${role})`);

    for (const c of list) {
      if (c.action) assert(taskNames[c.action], `Unknown choice action ${c.action} in ${s.id}`);
    }
  }

  for (const t of s.tasks || []) {
    assert(taskNames[t], `Bad task ${t} in ${s.id}`);
  }
  if (s.caseStart) assert(cases[s.caseStart], `Bad caseStart ${s.caseStart} in ${s.id}`);
}

// Validate V0.4 Multi-Node Chapter 8 Conversation Graph
const ch8Ids = ['08.01', '08.02', '08.03', '08.04', '08.05', '08.06', '08.07', '08.08', '08.09', '08.10'];
assert.deepEqual(Object.keys(chapter8Conversations), ch8Ids, 'Chapter 8 V0.4 must define all 10 anchor scenes 08.01-08.10');

const allGlobalNodes = new Set(
  Object.values(chapter8Conversations).flatMap(sc => Object.keys(sc.nodes))
);
const allResumeTargets = new Set();
for (const sc of Object.values(chapter8Conversations)) {
  for (const node of Object.values(sc.nodes)) {
    if (node.resumeNode) {
      assert(allGlobalNodes.has(node.resumeNode), `Invalid resumeNode "${node.resumeNode}" in ${sc.sceneId}`);
      allResumeTargets.add(node.resumeNode);
    }
  }
}

function extractTargets(nextSpec, contextLabel) {
  assert(nextSpec, `Missing next transition in ${contextLabel}`);
  if (typeof nextSpec === 'string') return [nextSpec];
  if (Array.isArray(nextSpec)) {
    assert(nextSpec.length > 0, `Empty conditional next array in ${contextLabel}`);
    const last = nextSpec.at(-1);
    assert(!last.when, `Conditional entryNode/next array in ${contextLabel} must end with an unconditional fallback`);
    return nextSpec.map(b => {
      assert(typeof b.to === 'string' && b.to.length > 0, `Invalid branch target in ${contextLabel}`);
      return b.to;
    });
  }
  assert.fail(`Unsupported next transition format in ${contextLabel}`);
}

const bannedAuditPhrases = [
  'Decorative AND clinically thorough',
  'Clocked it — his trend shifted a touch',
  'Princess Ego',
  'tea boy',
  'four pretzels',
  'apologised to a door',
  'assessment panel',
  'missed on the panel'
];

const validExpressions = new Set([
  'calm',
  'serious',
  'concerned',
  'glare',
  'talking',
  'cheeky',
  'smirk',
  'laugh',
  'surprised',
  'flustered',
  'deadpan',
  'warm'
]);

const validChoiceStyles = new Set(['banter', 'rapid', 'personal', 'clinical', 'handover']);

const entrySpeakers = new Set();
let totalAuthoredNodes = 0;
let totalAuthoredChoices = 0;

// Build synthetic test contexts to guarantee zero conditional dead-ends across any clinical/memory/handover state
const syntheticContexts = [];
for (const course of ['stable', 'recurring', 'deteriorating']) {
  for (const obsCount of [0, 1, 3]) {
    for (const enquiries of [[], ['onset'], ['onset', 'meds_allergies', 'prior_episodes', 'perfusion']]) {
      for (const delay of [false, true]) {
        for (const treated of [false, true]) {
          for (const critical of [false, true]) {
            for (const handoverLead of ['liv', 'michael']) {
              for (const temptedRush of [false, true]) {
                const obsLog = Array.from({ length: obsCount }, (_, idx) => ({
                  at: idx * 20,
                  bp: [118 - idx * 6, 74 - idx * 4],
                  hr: 80 + idx * 4,
                  spo2: 98,
                  rr: 16
                }));
                syntheticContexts.push({
                  memory: {
                    jokes: [],
                    subjects: [],
                    compliments: [],
                    touches: [],
                    challenges: [],
                    promises: [],
                    funnyMistakes: [],
                    achievements: [],
                    clinicalNotes: [],
                    unfinishedTopics: [],
                    declined: [],
                    highlights: [],
                    committedChoices: [],
                    handoverPlan: { leadSpeaker: handoverLead, style: temptedRush ? 'tempted_rush' : 'standard', temptedRush },
                    handoverClaims: []
                  },
                  patient: {
                    initial: 80,
                    stability: critical ? 30 : delay ? 68 : 78,
                    delay,
                    interrupted: critical,
                    escalated: false,
                    onSceneTreated: false,
                    attention: 0,
                    base: { course },
                    enquiriesAsked: enquiries,
                    completed: [],
                    observationLog: obsLog,
                    adverseEvents: treated && critical ? [{ detail: 'adverse dip' }] : [],
                    treatmentLog: treated ? [{ label: 'Simulation agent A', amount: 'A2', route: 'Route X' }] : [],
                    communications: []
                  },
                  conv: { prevChoiceId: null, exchangeCount: 4 },
                  state: {
                    memories: [],
                    tasks: obsCount > 0 ? { history: 'liv', assessment: 'liv', scene_check: 'michael', movement_plan: 'michael', restock: 'liv', monitor_check: 'michael', connection_check: 'michael', ppe_check: 'michael' } : {},
                    outcomes: [],
                    shiftState: {
                      uniform: { contaminated: critical },
                      contamination: { equipment: critical, ppe: critical, clothing: critical },
                      cleanup: { ppeRemoved: !critical, clothingChanged: !critical, equipmentCleaned: !critical, consumablesReplaced: !critical, vehicleRestored: !critical },
                      supportingResources: {
                        traumaBackupMode: delay ? 'unavailable_before_transport' : 'arrives_before_transport',
                        physicianArrived: !delay,
                        jonasDriving: delay
                      }
                    }
                  }
                });
              }
            }
          }
        }
      }
    }
  }
}

const migratedIds = Object.keys(conversationRegistry);
assert(migratedIds.includes('01.01') && migratedIds.includes('01.02'), 'Opening prototype scenes 01.01 and 01.02 must be in conversationRegistry');
const unmigratedScenes = scenes.filter(s => !conversationRegistry[s.id] && !EXPLICIT_MUTUAL_SCENES.has(s.id));
assert.equal(
  unmigratedScenes.length,
  0,
  `V0.6 requires 0 unmigrated preview placeholders (found: ${unmigratedScenes.map(s => s.id).join(', ')})`
);
for (const sceneId of migratedIds) {
  const sc = conversationRegistry[sceneId];
  assert(sc.phase && sc.phaseLabel && sc.location, `Missing phase or location metadata in ${sceneId}`);
  assert(!sc.asset || (ids.has(sc.asset) && !prohibitedIds.has(sc.asset)), `Invalid asset in ${sceneId}: ${sc.asset}`);
  assert(!sc.stableAsset || (ids.has(sc.stableAsset) && !prohibitedIds.has(sc.stableAsset)), `Invalid stableAsset in ${sceneId}`);

  for (const t of sc.tasks || []) {
    assert(taskNames[t], `Unknown task "${t}" in ${sceneId}`);
  }

  const nodeKeys = Object.keys(sc.nodes);
  const minNodes = sceneId.startsWith('08.') ? 8 : (sceneId === '01.01' || sceneId === '01.02') ? 6 : 2;
  assert(nodeKeys.length >= minNodes, `Scene ${sceneId} must have a multi-node sequential graph (found ${nodeKeys.length})`);
  totalAuthoredNodes += nodeKeys.length;

  const entryTargets = [...new Set(extractTargets(sc.entryNode, `${sceneId}.entryNode`))];
  for (const et of entryTargets) {
    assert(sc.nodes[et], `entryNode target "${et}" missing in ${sceneId}`);
    entrySpeakers.add(sc.nodes[et].speaker);
  }

  const reachable = new Set(entryTargets);
  const queue = [...entryTargets];
  const seenChoiceIds = new Set();
  let hasTerminalExit = false;

  while (queue.length > 0) {
    const nid = queue.shift();
    const node = sc.nodes[nid];
    assert(node, `Missing target node "${nid}" in ${sceneId}`);
    assert(['michael', 'liv', 'joint', 'auto'].includes(node.speaker), `Invalid speaker "${node.speaker}" on ${sceneId}:${nid}`);
    if (node.choiceStyle) {
      assert(validChoiceStyles.has(node.choiceStyle), `Invalid choiceStyle "${node.choiceStyle}" on ${sceneId}:${nid}`);
    }

    if (Array.isArray(node.opening)) {
      for (const op of node.opening) {
        if (op.expression) assert(validExpressions.has(op.expression), `Invalid opening expression "${op.expression}" on ${sceneId}:${nid}`);
        for (const banned of bannedAuditPhrases) {
          if ((banned === 'Princess Ego' || banned === 'tea boy') && !sceneId.startsWith('08.')) continue;
          assert(!op.text.includes(banned), `Banned phrasing "${banned}" in opening of ${sceneId}:${nid}`);
        }
      }
    }

    if (node.speaker === 'auto') {
      const targets = extractTargets(node.next, `${sceneId}:${nid}.next`);
      for (const t of targets) {
        if (t === 'ADVANCE_SCENE' || t === 'QUIET') {
          hasTerminalExit = true;
        } else {
          assert(sc.nodes[t], `Dangling transition "${t}" from auto node ${sceneId}:${nid}`);
          if (!reachable.has(t)) {
            reachable.add(t);
            queue.push(t);
          }
        }
      }
      continue;
    }

    assert(Array.isArray(node.choices) && node.choices.length > 0, `Empty choices on ${sceneId}:${nid}`);
    const textsInNode = new Set();

    for (const c of node.choices) {
      totalAuthoredChoices++;
      assert(c.id && typeof c.id === 'string' && !/\s/.test(c.id), `Invalid choice ID "${c.id}" in ${sceneId}:${nid}`);
      assert(!seenChoiceIds.has(c.id), `Duplicate choice ID "${c.id}" within ${sceneId}`);
      seenChoiceIds.add(c.id);

      assert(c.text && typeof c.text === 'string', `Missing choice text on ${c.id} in ${sceneId}:${nid}`);
      assert(!textsInNode.has(c.text), `Duplicate choice text on ${sceneId}:${nid}`);
      textsInNode.add(c.text);

      if (c.expression) {
        assert(validExpressions.has(c.expression), `Invalid choice expression "${c.expression}" on ${sceneId}:${nid}:${c.id}`);
      }
      if (Array.isArray(c.autoExchange)) {
        for (const ae of c.autoExchange) {
          if (ae.expression) {
            assert(validExpressions.has(ae.expression), `Invalid autoExchange expression "${ae.expression}" on ${sceneId}:${nid}:${c.id}`);
          }
          for (const banned of bannedAuditPhrases) {
            assert(!ae.text.includes(banned), `Banned phrasing "${banned}" in autoExchange of ${sceneId}:${nid}:${c.id}`);
          }
        }
      }

      assert(!c.replies, `Generic event-bucket replies prohibited in V0.5 (${sceneId}:${nid}:${c.id})`);

      for (const banned of bannedAuditPhrases) {
        if ((banned === 'Princess Ego' || banned === 'tea boy') && !sceneId.startsWith('08.')) continue;
        assert(!c.text.includes(banned), `Banned phrasing "${banned}" found in ${sceneId}:${nid}:${c.id}`);
      }

      const targets = extractTargets(c.next, `${sceneId}:${nid}:${c.id}.next`);
      for (const t of targets) {
        if (t === 'ADVANCE_SCENE' || t === 'QUIET') {
          hasTerminalExit = true;
        } else {
          assert(sc.nodes[t], `Invalid transition target "${t}" from ${sceneId}:${nid}:${c.id}`);
          if (!reachable.has(t)) {
            reachable.add(t);
            queue.push(t);
          }
        }
      }
    }

    for (const ctx of syntheticContexts) {
      const avail = node.choices.filter(opt => checkCondition(opt.when, ctx));
      assert(
        avail.length >= 1,
        `Unintended dead-end: 0 choices available on ${sceneId}:${nid} for state course=${ctx.patient.base.course}, obs=${ctx.patient.observationLog.length}, enq=[${ctx.patient.enquiriesAsked}], delay=${ctx.patient.delay}, tx=${ctx.patient.treatmentLog.length}, crit=${ctx.patient.interrupted}, lead=${ctx.memory.handoverPlan.leadSpeaker}`
      );
    }
  }

  assert(hasTerminalExit, `Scene ${sceneId} has no reachable exit (ADVANCE_SCENE or QUIET)`);

  for (const nid of nodeKeys) {
    assert(
      reachable.has(nid) || allResumeTargets.has(nid),
      `Dangling unreachable node "${nid}" in ${sceneId}`
    );
  }
}

assert(entrySpeakers.has('michael') && entrySpeakers.has('liv'), 'Chapter 8 conversations must vary initiators across both Michael and Liv');
assert(Object.keys(chapter8Conversations['08.01'].nodes).length >= 35, 'Phase A (08.01) must support deep multi-subject cab conversation');

assert(Array.isArray(treatments.options) && treatments.options.length >= 2, 'Formulary options missing');
for (const opt of treatments.options) {
  assert(opt.id && opt.label && Array.isArray(opt.amounts) && Array.isArray(opt.routeOptions));
  assert(opt.amounts.includes(opt.amount) && opt.routeOptions.includes(opt.route));
}

for (const [key, cfg] of Object.entries(media)) {
  if (key.startsWith('_')) continue;
  const serialized = JSON.stringify(cfg);
  for (const bad of prohibitedIds) {
    assert(!serialized.includes(bad), `Prohibited asset ${bad} referenced in media.json (${key})`);
  }
}

for (const a of assets) {
  assert(/^[0-9a-f]{64}$/i.test(a.SHA256), `Invalid SHA256 for ${a.ID}`);
  assert(!a.RelativePath.split(/[\\/]/).includes('..'), `Path traversal in ${a.ID}`);
}

console.log(
  `PASS: 72 main scenes, 3 epilogue scenes, 10 case variants, 115 unique reference IDs, and ${totalAuthoredNodes} V0.6 global multi-node conversation nodes (${totalAuthoredChoices} choices across ${migratedIds.length} migrated scenes + ${EXPLICIT_MUTUAL_SCENES.size} explicit mutual scenes, 0 placeholders) validated (0 dangling nodes, 0 dead ends across ${syntheticContexts.length} clinical/handover permutations, 0 banned/fourth-wall phrases, 0 prohibited assets).`
);
