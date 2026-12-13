import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create, join,  scenes } from '../src/engine.mjs';
import { evaluateHandoverSummary } from '../src/conversation.mjs';
import { completeMovementIfGated } from './helpers.mjs';

// V0.5 acceptance tests: long conversation, reading/clinical time separation, multi-stage treatment
// provenance, Michael-led handover, case-exact handover facts, and all 8 handover classifications.

const cases = JSON.parse(readFileSync(new URL('../content/clinical_cases.json', import.meta.url), 'utf8'));
function factsFor(variant) {
  const json = JSON.stringify(cases);
  const all = [];
  (function walk(o) {
    if (o && typeof o === 'object') {
      if (o.handoverFacts && (o.id === variant || o.key === variant)) all.push(o.handoverFacts);
      for (const k of Object.keys(o)) {
        if (k === variant && o[k]?.handoverFacts) all.push(o[k].handoverFacts);
        walk(o[k]);
      }
    }
  })(cases);
  assert(all.length, `handoverFacts for ${variant} missing (${json.length} bytes scanned)`);
  return all[0];
}

const ADVANCE_RX = /handbrake|pull in|heading_up|After u|talk plan|Down to the ambulance|Smooth road|One-nil|wheel him in|sign off|back to the truck|curtain closed/i;
const MICHAEL_LEAD = new Set(['m_ill_start_watch_me', 'l_u_start_it_test']);

function pilot(seed, variant) {
  const t = 100000;
  const s = create(seed, t, 'pilot');
  if (variant) s.caseOverride = { evening: variant };
  join(s, s.invite, t);
  return { s, t };
}
const sceneId = s => scenes[s.index]?.id;
function waitMs(s, t, ms, step = 500) {
  for (let e = 0; e < ms; e += step) {
    t += Math.min(step, ms - e);
    for (const r of ['michael', 'liv']) advanceAndView(s, r, t);
  }
  return t;
}
const wait = (s, t, sec) => waitMs(s, t, sec * 1000);

// Walk until targetScene, preferring choice IDs in `prefer`, else advancing choices, else first non-Michael-lead.
function walkTo(s, t, target, prefer = []) {
  let guard = 600;
  while (sceneId(s) !== target && !s.finished && guard-- > 0) {
    const mv = advanceAndView(s, 'michael', t);
    if (!mv.scene?.multiNode || mv.conv?.quiet || !mv.turn) {
      if (completeMovementIfGated(s, t)) {
        t += 200;
        continue;
      }
      t = waitMs(s, t, 1000);
      continue;
    }
    const v = advanceAndView(s, mv.turn, t);
    const choices = v.scene.choices;
    const preferred = choices.find(c => prefer.includes(c.id));
    const pool = choices.filter(c => !MICHAEL_LEAD.has(c.id));
    const pick = preferred || pool.find(c => ADVANCE_RX.test(c.text)) || pool[0] || choices[0];
    assert(pick, `No choice at ${v.conv?.nodeId}`);
    act(s, mv.turn, { type: 'reply', scene: v.scene.id, nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: pick.id }, t);
    t += 150;
  }
  assert.equal(sceneId(s), target);
  if (target === '08.10') completeMovementIfGated(s, t);
  return t;
}

function finishHandover(s, t, prefer = []) {
  let guard = 80;
  while (!s.finished && guard-- > 0) {
    const mv = advanceAndView(s, 'michael', t);
    if (!mv.turn || mv.conv?.quiet) {
      t = waitMs(s, t, 1000);
      continue;
    }
    const v = advanceAndView(s, mv.turn, t);
    const pick = v.scene.choices.find(c => prefer.includes(c.id)) || v.scene.choices[0];
    act(s, mv.turn, { type: 'reply', scene: v.scene.id, nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: pick.id }, t);
    t += 150;
  }
  t = wait(s, t, 3);
  return t;
}

function attachCuff(s, t, scene = '08.03') {
  if (!s.patient.equipment.nibpCuffApplied) {
    act(s, 'liv', { type: 'procedure', scene, op: 'start', procedureType: 'spo2_nibp_setup' }, t);
    let sp = advanceAndView(s, 'liv', t).procedures.active.find(x => x.type === 'spo2_nibp_setup');
    for (const region of ['finger_sensor', 'upper_arm_cuff', 'hose_lock']) {
      act(s, 'liv', { type: 'procedure', scene, op: 'step', instanceId: sp.instanceId, expectedRev: sp.rev, action: 'place_region', payload: { region } }, t);
      sp = advanceAndView(s, 'liv', t).procedures.active.find(x => x.type === 'spo2_nibp_setup');
    }
    act(s, 'liv', { type: 'procedure', scene, op: 'step', instanceId: sp.instanceId, expectedRev: sp.rev, action: 'confirm_connection' }, t);
  }
  return t;
}

function baseline(s, t, scene = '08.03', extra = []) {
  t = attachCuff(s, t, scene);
  act(s, 'michael', { type: 'task', scene, task: 'ask_onset' }, t);
  act(s, 'liv', { type: 'task', scene, task: 'ask_meds_allergies' }, t);
  t = wait(s, t, 5);
  for (const task of extra) {
    act(s, 'michael', { type: 'task', scene, task }, t);
    t = wait(s, t, 5);
  }
  act(s, 'liv', { type: 'task', scene, task: 'nibp_measure' }, t);
  return wait(s, t, 7);
}

test('V0.5-1. 08.01 sustains a 15+ turn branching conversation before arrival', () => {
  const N = JSON.parse(readFileSync(new URL('../content/chapter8_v05.json', import.meta.url), 'utf8')).scenes['08.01'].nodes;
  const nextsOf = c => (Array.isArray(c.next) ? c.next.map(x => x.to) : [c.next]);
  const depth = (id, stack = new Set()) => {
    if (!N[id] || stack.has(id)) return 0;
    stack.add(id);
    let best = 0;
    for (const c of N[id].choices || []) for (const n of nextsOf(c)) best = Math.max(best, 1 + depth(n, stack));
    stack.delete(id);
    return best;
  };
  const depthOf = c => Math.max(...nextsOf(c).map(n => depth(n)));
  let { s, t } = pilot(5101, 'evening_a');
  let turns = 0;
  const nodes = new Set();
  let guard = 80;
  while (sceneId(s) === '08.01' && guard-- > 0) {
    const mv = advanceAndView(s, 'michael', t);
    if (!mv.turn || mv.conv?.quiet) {
      t = waitMs(s, t, 500);
      continue;
    }
    const v = advanceAndView(s, mv.turn, t);
    nodes.add(v.conv.nodeId);
    // Follow the deepest available branch (players who keep chatting); look up raw next from graph since view strips next.
    const rawChoices = N[v.conv.nodeId]?.choices || [];
    const depthForViewChoice = vc => {
      const rc = rawChoices.find(x => x.id === vc.id);
      return rc ? depthOf(rc) : 0;
    };
    const pick = [...v.scene.choices].sort((a, b) => depthForViewChoice(b) - depthForViewChoice(a))[0];
    act(s, mv.turn, { type: 'reply', scene: '08.01', nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: pick.id }, t);
    turns++;
    t = waitMs(s, t, 1500);
  }
  assert(turns >= 15, `Expected >=15 turns in 08.01, got ${turns}`);
  assert(nodes.size >= 15, `Expected >=15 distinct nodes, got ${nodes.size}`);
});

test('V0.5-2. reading/idle time is separate from the clinical clock', () => {
  let { s, t } = pilot(5102, 'evening_b');
  t = walkTo(s, t, '08.03');
  const age0 = s.patient.age;
  const elapsed0 = s.conv.elapsedSeconds;
  t = wait(s, t, 6);
  assert(s.conv.idleSeconds >= 5, 'idle time accumulates while players read');
  // A reply resets idle time but neither rewinds nor accelerates the clinical clock.
  const mv = advanceAndView(s, 'michael', t);
  if (mv.turn) {
    const v = advanceAndView(s, mv.turn, t);
    act(s, mv.turn, { type: 'reply', scene: '08.03', nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: v.scene.choices[0].id }, t);
    assert.equal(s.conv.idleSeconds, 0);
  } else {
    act(s, 'michael', { type: 'task', scene: '08.03', task: 'ask_onset' }, t);
    assert.equal(s.conv.idleSeconds, 0);
  }
  t = wait(s, t, 4);
  assert(Math.abs(s.patient.age - age0 - 10) < 1.1, `patient clock follows wall time (${s.patient.age - age0})`);
  assert(s.conv.elapsedSeconds - elapsed0 >= 9, 'conversation elapsed time is not reset by replies');
  assert(advanceAndView(s, 'liv', t).phaseDurations, 'phase durations exposed in view');
});

test('V0.5-3. multi-stage treatment: Michael prepares via med_preparation, Liv independently verifies & administers; provenance recorded', () => {
  let { s, t } = pilot(5103, 'evening_b');
  t = walkTo(s, t, '08.03');
  t = baseline(s, t);
  t = walkTo(s, t, '08.04');
  act(s, 'michael', { type: 'inventory', scene: '08.04', op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t);
  t = wait(s, t, 5);
  act(s, 'michael', { type: 'procedure', scene: '08.04', op: 'start', procedureType: 'med_preparation' }, t);
  let p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  act(s, 'michael', { type: 'procedure', scene: '08.04', op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'select_agent', payload: { agent: 'support_a', amount: 'A2', route: 'Route X' } }, t);
  p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  act(s, 'michael', { type: 'procedure', scene: '08.04', op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'draw_syringe' }, t);
  p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  act(s, 'michael', { type: 'procedure', scene: '08.04', op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'label_item' }, t);
  p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  act(s, 'liv', { type: 'procedure', scene: '08.04', op: 'verify', instanceId: p.instanceId, expectedRev: p.rev }, t);
  p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  assert.throws(() => act(s, 'michael', { type: 'procedure', scene: '08.04', op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'administer' }, t));
  act(s, 'liv', { type: 'procedure', scene: '08.04', op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'administer' }, t);
  t = wait(s, t, 5);
  const rec = s.patient.treatmentLog.at(-1);
  assert.equal(rec.appropriate, true);
  assert.equal(rec.administeredBy, 'Liv');
  assert.equal(rec.preparedBy, 'Michael');
  assert.equal(rec.contraVerified, true);
  assert.equal(rec.contraVerifiedBy, 'Liv');
});

test('V0.5-4. 08.09 dare makes Michael lead the 08.10 handover', () => {
  let { s, t } = pilot(5104, 'evening_a');
  t = walkTo(s, t, '08.03');
  t = baseline(s, t, '08.03', ['exam_perfusion']);
  t = walkTo(s, t, '08.10', ['l_test_michael_memory', 'm_ill_start_watch_me']);
  assert.equal(s.convMemory.handoverPlan.leadSpeaker, 'michael');
  act(s, 'michael', { type: 'task', scene: '08.10', task: 'handover' }, t);
  t = wait(s, t, 3);
  const mv = advanceAndView(s, 'michael', t);
  assert.equal(mv.turn, 'michael');
  assert.equal(mv.conv.nodeId, 'pF_01_m_opening_style');
  assert(mv.scene.choices.some(c => c.id === 'm_lead_open_detailed'));
  t = finishHandover(s, t, ['m_lead_open_detailed']);
  assert(s.finished);
  assert.equal(s.outcomes[0].leadSpeaker ?? s.convMemory.handoverPlan.leadSpeaker, 'michael');
});

test('V0.5-5. handover lines quote case-exact facts for all three variants, and "unverified" when not asked', () => {
  const seen = new Set();
  for (const variant of ['evening_a', 'evening_b', 'evening_c']) {
    const facts = factsFor(variant);
    let { s, t } = pilot(5105, variant);
    t = walkTo(s, t, '08.03');
    t = baseline(s, t);
    t = walkTo(s, t, '08.10', ['l_test_michael_memory', 'm_ill_start_watch_me']);
    act(s, 'michael', { type: 'task', scene: '08.10', task: 'handover' }, t);
    t = wait(s, t, 3);
    // Walk the handover, collecting every offered choice and spoken line from both players.
    let texts = '';
    let guard = 40;
    while (!s.finished && guard-- > 0) {
      const mv = advanceAndView(s, 'michael', t);
      const lv = advanceAndView(s, 'liv', t);
      texts += JSON.stringify(mv.scene?.choices || []) + JSON.stringify(lv.scene?.choices || []) + JSON.stringify(mv.conv?.history || []);
      if (!mv.turn || mv.conv?.quiet) {
        t = waitMs(s, t, 1000);
        continue;
      }
      const v = mv.turn === 'michael' ? mv : lv;
      const pick = v.scene.choices.find(c => /\{|verified|detailed|full/i.test(c.id)) || v.scene.choices[0];
      act(s, mv.turn, { type: 'reply', scene: '08.10', nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: pick.id }, t);
      t += 150;
    }
    assert(texts.includes(facts.meds), `${variant}: meds fact missing`);
    assert(texts.includes(facts.onset), `${variant}: onset fact missing`);
    seen.add(facts.meds);
  }
  assert.equal(seen.size, 3, 'each variant has distinct handover facts');

  // Without asking, the placeholders never leak facts.
  let { s, t } = pilot(5106, 'evening_c');
  t = walkTo(s, t, '08.10', ['l_test_michael_memory', 'm_ill_start_watch_me']);
  act(s, 'michael', { type: 'task', scene: '08.10', task: 'handover' }, t);
  t = wait(s, t, 3);
  const all = JSON.stringify(advanceAndView(s, 'michael', t).scene.choices) + JSON.stringify(advanceAndView(s, 'liv', t).scene.choices);
  assert(!all.includes(factsFor('evening_c').meds));
});

test('V0.5-6. evaluator produces all 8 handover classifications', () => {
  const mk = (over = {}, claims = []) => ({
    patient: {
      stability: 85,
      delay: false,
      adverseEvents: [],
      escalated: false,
      base: { escalationNeeded: false, conciseHandoverAppropriate: true },
      observationLog: [{}, {}],
      enquiriesAsked: ['onset', 'meds_allergies', 'perfusion'],
      completed: [],
      ...over
    },
    convMemory: { handoverClaims: claims.map(q => ({ quality: q })), handoverPlan: { leadSpeaker: 'liv' } }
  });
  const got = {
    excellent_detailed: mk({}, ['accurate_detailed', 'accurate_detailed']),
    concise_sufficient: mk({}, ['concise_appropriate']),
    incomplete_honest: mk({ enquiriesAsked: ['onset'] }, ['incomplete_honest']),
    uncertainty_requiring_clarification: mk({}, ['uncertainty_clarified']),
    conflicting_accounts: mk({}, ['conflicting_account']),
    unverified_claims: mk({}, ['unverified_claim']),
    significant_omissions: mk({ enquiriesAsked: [], observationLog: [] }, []),
    professional_concern: mk({ stability: 40, adverseEvents: [{}] }, ['accurate_detailed'])
  };
  for (const [expected, state] of Object.entries(got)) {
    assert.equal(evaluateHandoverSummary(state).classification, expected);
  }
});

test('V0.5-7. integrated play reaches distinct handover classes end-to-end', () => {
  const results = {};
  // Thorough + concise on stable patient
  {
    let { s, t } = pilot(5201, 'evening_a');
    t = walkTo(s, t, '08.03');
    t = baseline(s, t);
    t = walkTo(s, t, '08.10');
    t = finishHandover(s, t, ['l_open_concise_stable', 'm_concise_with_meds', 'l_clean_professional_close']);
    results.concise = s.outcomes[0].handoverStyle;
  }
  // No assessment + bluff
  {
    let { s, t } = pilot(5202, 'evening_a');
    t = walkTo(s, t, '08.10');
    t = finishHandover(s, t, ['l_open_detailed', 'm_bluff_history']);
    results.bluff = s.outcomes[0].handoverStyle;
  }
  // No assessment + honest
  {
    let { s, t } = pilot(5203, 'evening_a');
    t = walkTo(s, t, '08.10');
    t = finishHandover(s, t, ['l_open_detailed', 'm_no_history_honest']);
    results.honest = s.outcomes[0].handoverStyle;
  }
  assert.equal(results.concise, 'concise_sufficient');
  assert(['unverified_claims', 'conflicting_accounts'].includes(results.bluff), results.bluff);
  assert(['incomplete_honest', 'significant_omissions', 'uncertainty_requiring_clarification'].includes(results.honest), results.honest);
  assert.notEqual(results.bluff, results.honest);
});

test('V0.5-8. partner recovery, conflicting accounts, record retrieval, and professional_concern end-to-end', () => {
  // 1) One attentive player recovers a rushed opening using verified baseline
  {
    let { s, t } = pilot(5301, 'evening_a');
    t = walkTo(s, t, '08.03');
    t = baseline(s, t, '08.03', ['exam_perfusion']);
    t = walkTo(s, t, '08.08');
    act(s, 'michael', { type: 'task', scene: '08.08', task: 'nibp_measure' }, t);
    t = wait(s, t, 6);
    t = walkTo(s, t, '08.10');
    act(s, 'michael', { type: 'task', scene: '08.10', task: 'handover' }, t);
    t = wait(s, t, 3);
    assert(s.patient.observationLog.length >= 2, 'documented observations remain intact for handover review');
    t = finishHandover(s, t, ['l_open_rushed_shortcut', 'l_open_rushed_tempted', 'm_recover_with_real_facts']);
    assert(s.finished);
    assert(s.convMemory.handoverClaims.some(c => c.quality === 'partner_recovery'));
    assert.notEqual(s.outcomes[0].handoverStyle, 'significant_omissions');
  }

  // 2) Guessing timeline with <= 1 observation yields conflicting_accounts
  {
    let { s, t } = pilot(5302, 'evening_a');
    t = walkTo(s, t, '08.03');
    t = baseline(s, t);
    t = walkTo(s, t, '08.10');
    t = finishHandover(s, t, ['l_open_detailed', 'm_full_verified_history', 'l_guess_timeline']);
    assert(s.finished);
    assert.equal(s.outcomes[0].handoverStyle, 'conflicting_accounts');
  }

  // 3) Neglected deteriorating evening_c + rushed handover yields professional_concern
  {
    let { s, t } = pilot(5303, 'evening_c');
    t = walkTo(s, t, '08.07');
    t = wait(s, t, 145); // deteriorates & interrupts to 08.09
    t = walkTo(s, t, '08.10');
    t = finishHandover(s, t, ['l_open_rushed_shortcut', 'l_open_rushed_tempted', 'm_double_down_rushed']);
    assert(s.finished);
    assert.equal(s.outcomes[0].handoverStyle, 'professional_concern');
  }
});

test('V0.5.2-9. fist-bump gesture requires explicit partner resolution before recording', () => {
  let { s, t } = pilot(5401, 'evening_a');
  t = walkTo(s, t, '08.06');
  const step = (role, id) => {
    const v = advanceAndView(s, role, t);
    assert.equal(v.turn, role);
    act(s, role, { type: 'reply', scene: '08.06', nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: id }, t);
    t += 150;
  };
  step('michael', 'm_that_was_ur_fault');
  step('liv', 'l_u_moved_first');
  step('michael', 'm_neither_complaining');
  step('liv', 'l_offer_formal_truce_fistbump');
  // Gesture is NOT marked completed until Michael actually resolves it
  assert(!s.convMemory.jokes.includes('fistbump_paper_win'));
  assert(!s.convMemory.jokes.includes('fistbump_accepted'));
  const mv = advanceAndView(s, 'michael', t);
  assert.equal(mv.conv.nodeId, 'pE2_05_m_fistbump_resolve');
  step('michael', 'm_fistbump_paper_covers_rock');
  assert(s.convMemory.jokes.includes('fistbump_paper_win'));
});

test('V0.5.2-10. 08.07 gates patient-shift remark strictly on observable patientDrifted cue and keeps 4 personal choices', () => {
  // Stable evening_a -> patientDrifted is false -> m_even_he_uncomfortable NOT offered; m_quiet_tunnel_alt IS offered
  {
    let { s, t } = pilot(5402, 'evening_a');
    t = walkTo(s, t, '08.07');
    const ids = advanceAndView(s, 'michael', t).scene.choices.map(c => c.id);
    assert.equal(ids.length, 4);
    assert(!ids.includes('m_even_he_uncomfortable'));
    assert(ids.includes('m_quiet_tunnel_alt'));
  }
  // Deteriorating evening_c -> patientDrifted is true -> m_even_he_uncomfortable IS offered
  {
    let { s, t } = pilot(5403, 'evening_c');
    t = walkTo(s, t, '08.03');
    t = wait(s, t, 35);
    t = walkTo(s, t, '08.07');
    const ids = advanceAndView(s, 'michael', t).scene.choices.map(c => c.id);
    assert.equal(ids.length, 4);
    assert(ids.includes('m_even_he_uncomfortable'));
  }
});

test('V0.5.2-11. NIBP cycle progress updates continuously across 500ms telemetry frames and all autoExchange delays are reading-paced (>=680ms)', () => {
  const ch8 = JSON.parse(readFileSync(new URL('../content/chapter8_v05.json', import.meta.url), 'utf8'));
  for (const sc of Object.values(ch8.scenes)) {
    for (const n of Object.values(sc.nodes)) {
      for (const c of n.choices || []) {
        for (const b of c.autoExchange || []) {
          assert(b.delayMs >= 680 && b.delayMs <= 1800, `Expected reading-paced delayMs on ${c.id}, got ${b.delayMs}`);
        }
      }
    }
  }
  let { s, t } = pilot(5404, 'evening_a');
  t = walkTo(s, t, '08.03');
  t = attachCuff(s, t, '08.03');
  act(s, 'liv', { type: 'monitor_control', scene: '08.03', control: 'trigger_nibp' }, t);
  const seenProgress = new Set();
  for (let i = 0; i < 8; i++) {
    t = waitMs(s, t, 500, 500);
    const cyc = advanceAndView(s, 'michael', t).patient.equipment.nibpCycle;
    if (cyc) seenProgress.add(Math.round((cyc.progress || 0) * 100));
  }
  assert(seenProgress.size >= 3, `Expected >=3 distinct NIBP progress percentages across 500ms frames, got ${seenProgress.size}`);
});

test('V0.5.3-12. pE3_sub_dating_4 replies match Michael’s actual choice and never cite an unmade 7/10 claim', () => {
  // Path A: Michael declines to rate himself -> Liv gets l_rf_exit_tunnel_dodged, NOT l_rf_exit_tunnel_seven
  {
    let { s, t } = pilot(5501, 'evening_a');
    t = walkTo(s, t, '08.07');
    const step = (role, id) => {
      const v = advanceAndView(s, role, t);
      act(s, role, { type: 'reply', scene: '08.07', nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: id }, t);
      t += 150;
    };
    step('michael', 'm_forgot_question');
    step('liv', 'l_pivot_dating_hypo');
    step('michael', 'm_rf_brags_smooth');
    step('liv', 'l_rf_overconfident_ask');
    step('michael', 'm_rf_pass_to_liv');
    const lChoices = advanceAndView(s, 'liv', t).scene.choices.map(c => c.id);
    assert(lChoices.includes('l_rf_exit_tunnel_dodged'));
    assert(!lChoices.includes('l_rf_exit_tunnel_seven'));
    assert(!lChoices.includes('l_rf_exit_tunnel_chaotic'));
  }
  // Path B: Michael rates himself 7/10 -> Liv gets l_rf_exit_tunnel_seven
  {
    let { s, t } = pilot(5502, 'evening_a');
    t = walkTo(s, t, '08.07');
    const step = (role, id) => {
      const v = advanceAndView(s, role, t);
      act(s, role, { type: 'reply', scene: '08.07', nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: id }, t);
      t += 150;
    };
    step('michael', 'm_forgot_question');
    step('liv', 'l_pivot_dating_hypo');
    step('michael', 'm_rf_brags_smooth');
    step('liv', 'l_rf_overconfident_ask');
    step('michael', 'm_rf_solid_seven');
    const lChoices = advanceAndView(s, 'liv', t).scene.choices.map(c => c.id);
    assert(lChoices.includes('l_rf_exit_tunnel_seven'));
    assert(!lChoices.includes('l_rf_exit_tunnel_dodged'));
  }
});

test('V0.5.3-13. clinically stable patient with conflicting or incomplete handover never receives clean praise or playful exit', () => {
  // Clinically stable evening_a, Michael leads, but makes an unverified/conflicting claim -> verdict MUST NOT offer l_clean_* or l_clean_dared_praise
  let { s, t } = pilot(5503, 'evening_a');
  t = walkTo(s, t, '08.03');
  t = baseline(s, t); // 1 NIBP obs, onset + meds asked, patient is 100% stable (stability ~90, delay false)
  t = walkTo(s, t, '08.10', ['l_test_michael_memory', 'm_ill_start_watch_me']);
  // Inject a conflicting timeline claim at pF_03_l_timeline_q -> forces conflicting_accounts even on stable evening_a
  const mv0 = advanceAndView(s, 'michael', t);
  assert.equal(mv0.conv.nodeId, 'pF_01_m_opening_style');
  act(s, 'michael', { type: 'reply', scene: '08.10', nodeId: mv0.conv.nodeId, nodeRev: mv0.conv.nodeRev, choice: 'm_lead_open_detailed' }, t);
  t += 150;
  // Simulate reaching pF_05_l_nurse_verdict with a conflicting_account claim recorded on a stable patient
  s.convMemory.handoverClaims.push({ question: 'timeline_obs', quality: 'conflicting_account', detail: 'Guessed timeline on stable patient' });
  const evalCls = evaluateHandoverSummary(s).classification;
  assert.equal(evalCls, 'conflicting_accounts');
  // Advance to pF_05_l_nurse_verdict by setting node directly via honest path on treatment or walking
  const lv1 = advanceAndView(s, 'liv', t);
  act(s, 'liv', { type: 'reply', scene: '08.10', nodeId: lv1.conv.nodeId, nodeRev: lv1.conv.nodeRev, choice: 'l_single_or_zero_bp_honest' }, t);
  t += 150;
  const mv2 = advanceAndView(s, 'michael', t);
  act(s, 'michael', { type: 'reply', scene: '08.10', nodeId: mv2.conv.nodeId, nodeRev: mv2.conv.nodeRev, choice: 'm_report_no_tx' }, t);
  t += 150;
  const verdictView = advanceAndView(s, 'liv', t);
  assert.equal(verdictView.conv.nodeId, 'pF_05_l_nurse_verdict');
  const verdictChoiceIds = verdictView.scene.choices.map(c => c.id);
  assert(verdictChoiceIds.includes('l_conflict_unverified_close'), `Expected l_conflict_unverified_close, got ${verdictChoiceIds}`);
  assert(!verdictChoiceIds.includes('l_clean_professional_close'));
  assert(!verdictChoiceIds.includes('l_clean_dared_praise'));
  assert(!verdictChoiceIds.includes('l_clean_cheeky_close'));
  const katjaLine = verdictView.conv.history.at(-1)?.text || '';
  assert(!/Sauber und strukturiert/i.test(katjaLine), 'Katja must not praise a conflicting handover');
});



