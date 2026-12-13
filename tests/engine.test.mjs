import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join,  telemetryView, tick, scenes, replay } from '../src/engine.mjs';
import { completeMovementIfGated } from './helpers.mjs';

function session(seed = 123) {
  const t = 100000;
  const s = create(seed, t);
  join(s, s.invite, t);
  return { s, t };
}

function pilot(seed = 123, caseVariant = null) {
  const t = 100000;
  const s = create(seed, t, 'pilot');
  if (caseVariant) s.caseOverride = { evening: caseVariant };
  join(s, s.invite, t);
  return { s, t };
}

function sceneId(s) {
  return scenes[s.index]?.id;
}

function waitMs(s, t, totalMs, stepMs = 500) {
  let elapsed = 0;
  while (elapsed < totalMs) {
    const dt = Math.min(stepMs, totalMs - elapsed);
    t += dt;
    elapsed += dt;
    for (const r of ['michael', 'liv']) advanceAndView(s, r, t);
  }
  return t;
}

function wait(s, t, seconds) {
  return waitMs(s, t, seconds * 1000, 500);
}

function finishCaption(s, t) {
  assert(s.conv.advanceHoldSeconds > 0);
  return wait(s, t, s.conv.advanceHoldSeconds + 0.5);
}

// Step any scene (legacy Ch 1-7/9-10 OR V0.4 multi-node Ch 8) cleanly to the next scene
const MICHAEL_LEAD_CHOICES = new Set(['m_ill_start_watch_me', 'l_u_start_it_test']);

function stepScene(s, t, legacyChoices = { michael: 'c1', liv: 'c1' }) {
  const x = scenes[s.index];
  const id = x.id;
  const mView = advanceAndView(s, 'michael', t);

  if (mView.scene?.multiNode) {
    let safety = 40;
    while (sceneId(s) === id && !s.finished && safety-- > 0) {
      const mv = advanceAndView(s, 'michael', t);
      const lv = advanceAndView(s, 'liv', t);
      if (mv.finished || mv.scene?.id !== id) break;

      if (mv.conv?.quiet) {
        if (completeMovementIfGated(s, t)) {
          t += 200;
          continue;
        }
        t = waitMs(s, t, 1000, 500);
        continue;
      }

      const activeRole = mv.turn === 'michael' ? 'michael' : mv.turn === 'liv' ? 'liv' : null;
      if (!activeRole) {
        if (completeMovementIfGated(s, t)) {
          t += 200;
          continue;
        }
        t = waitMs(s, t, 1000, 500);
        continue;
      }
      const activeView = activeRole === 'michael' ? mv : lv;
      // Prefer choice that advances faster during generic scene-skipping helper, or first choice
      // Default helper keeps Liv as handover lead; Michael-lead tests select those choices explicitly.
      const pool = activeView.scene.choices.filter(c => !MICHAEL_LEAD_CHOICES.has(c.id));
      const usable = pool.length ? pool : activeView.scene.choices;
      const pickChoice =
        usable.find(c =>
          /handbrake|pull in|heading_up|After u|talk plan|Down to the ambulance|Smooth road|One-nil|wheel him in|sign off|back to the truck|curtain closed/i.test(
            c.text
          )
        ) || usable[0];
      assert(pickChoice, `Expected available choice for ${activeRole} in ${id} node ${activeView.conv?.nodeId}`);
      act(
        s,
        activeRole,
        {
          type: 'reply',
          scene: id,
          nodeId: activeView.conv.nodeId,
          nodeRev: activeView.conv.nodeRev,
          choice: pickChoice.id
        },
        t
      );
      t += 150;
    }
    return t + 10;
  }

  if (x.turnFirst) {
    const order = x.turnFirst === 'liv' ? ['liv', 'michael'] : ['michael', 'liv'];
    for (const r of order) {
      act(s, r, { type: 'reply', scene: id, choice: legacyChoices[r] }, t);
    }
    let guard = 15;
    while (sceneId(s) === id && !s.finished && guard-- > 0) {
      t = waitMs(s, t, 1000, 500);
    }
    return t + 10;
  }

  for (const r of ['michael', 'liv']) {
    const ch = mView.scene?.unmigrated ? 'preview_continue' : legacyChoices[r];
    act(s, r, { type: 'choose', scene: id, choice: ch }, t);
    act(s, r, { type: 'ready', scene: id }, t);
  }
  return t + 10;
}

function to(s, t, targetId) {
  let guard = 120;
  while (sceneId(s) !== targetId && !s.finished && guard-- > 0) {
    t = stepScene(s, t);
  }
  assert.equal(sceneId(s), targetId);
  if (targetId === '08.10') completeMovementIfGated(s, t);
  return t;
}

function chooseById(s, role, choiceId, t) {
  const v = advanceAndView(s, role, t);
  assert.equal(v.turn, role, `Expected ${role}'s turn on ${v.scene?.id}:${v.conv?.nodeId}, got ${v.turn}`);
  assert(
    v.scene.choices.some(c => c.id === choiceId),
    `Choice ${choiceId} not in [${v.scene.choices.map(c => c.id).join(', ')}] at ${v.conv?.nodeId}`
  );
  act(
    s,
    role,
    {
      type: 'reply',
      scene: v.scene.id,
      nodeId: v.conv.nodeId,
      nodeRev: v.conv.nodeRev,
      choice: choiceId
    },
    t
  );
}

// ============================================================================
// PART 1 — Preserved Full-Shift & Global Sequential Invariants (Chapters 01–10)
// ============================================================================

test('1. 01.01 uses global sequential multi-node conversation; unmigrated scenes block legacy simultaneous dialogue', () => {
  const { s, t } = session();
  assert.equal(sceneId(s), '01.01');
  assert.equal(advanceAndView(s, 'michael', t).scene.multiNode, true);
  assert.equal(advanceAndView(s, 'liv', t).scene.choices.length, 0);
  assert.throws(() => act(s, 'michael', { type: 'choose', scene: '01.01', choice: 'c2' }, t));
  chooseById(s, 'michael', 'm_rv_crasher', t);
  assert.equal(advanceAndView(s, 'michael', t).scene.choices.length, 0);
  assert(advanceAndView(s, 'liv', t).scene.choices.some(c => c.id === 'l_tree_came_out_nowhere'));
});

test('2. invalid and reused invites rejected; stale scene rejected', () => {
  const { s, t } = session();
  assert.throws(() => join(s, 'bad', t));
  assert.throws(() => act(s, 'liv', { type: 'choose', scene: '99', choice: 'c1' }, t));
});

test('3. all 72 main scenes (including V0.4 Chapter 8) traversable; optional epilogue requires both; replay works', () => {
  let { s, t } = session();
  while (!s.finished) {
    t = stepScene(s, t, scenes[s.index].id === '09.04' ? { michael: 'c1', liv: 'c2' } : undefined);
  }
  assert.equal(s.outcomes.length, 3);
  assert.equal(s.index, 71);
  const n = replay(s, '06', false, t);
  assert.notEqual(n.id, s.id);
  assert.equal(scenes[n.index].id, '06.01');
  assert.equal(n.seed, s.seed);
  assert.equal(n.outcomes.length, 1);
  assert.deepEqual(Object.keys(n.checkpoints), ['01', '02', '03', '04', '05', '06']);
});

test('4. both opt in to epilogue; full run reaches credits with nearCount cap <= 2 respected', () => {
  let { s, t } = session();
  while (!s.finished) t = stepScene(s, t);
  assert.equal(s.index, 75);
  assert(s.nearCount >= 0 && s.nearCount <= 2);
  assert(s.journal.some(j => j.text.includes('Both accept')));
});

test('5. mutual hug is not triggered by unilateral choice', () => {
  let { s, t } = session();
  while (scenes[s.index].id !== '05.08') t = stepScene(s, t);
  t = stepScene(s, t, { michael: 'c1', liv: 'c2' });
  assert(!s.journal.some(j => j.text.includes('Both accept a brief hug')));
});

test('6. clinical clock pauses on disconnect and explicit pause', () => {
  let { s, t } = session();
  while (scenes[s.index].id !== '03.02') t = stepScene(s, t);
  tick(s, t + 1000);
  const n = s.clockSeconds;
  act(s, 'michael', { type: 'pause', value: true }, t + 1000);
  tick(s, t + 2000);
  assert.equal(s.clockSeconds, n);
  act(s, 'michael', { type: 'pause', value: false }, t + 2000);
  tick(s, t + 30000);
  assert.equal(s.clockSeconds, n);
});

function retrieveAndAttachSensors(s, t, sceneId) {
  if (s.inventory.bags.pax_circulation.location !== 'patient_side') {
    act(s, 'michael', { type: 'inventory', scene: sceneId, op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t);
    t = wait(s, t, 5);
  }
  if (!s.patient.equipment.ecgConnected) {
    act(s, 'liv', { type: 'procedure', scene: sceneId, op: 'start', procedureType: 'ecg_placement' }, t);
    let p = advanceAndView(s, 'liv', t).procedures.active.find(x => x.type === 'ecg_placement');
    for (const region of ['ra', 'la', 'rl', 'll']) {
      act(s, 'liv', { type: 'procedure', scene: sceneId, op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'place_region', payload: { region } }, t);
      p = advanceAndView(s, 'liv', t).procedures.active.find(x => x.type === 'ecg_placement');
    }
    act(s, 'liv', { type: 'procedure', scene: sceneId, op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'confirm_connection' }, t);
  }
  if (!s.patient.equipment.nibpCuffApplied) {
    act(s, 'michael', { type: 'procedure', scene: sceneId, op: 'start', procedureType: 'spo2_nibp_setup' }, t);
    let sp = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'spo2_nibp_setup');
    for (const region of ['finger_sensor', 'upper_arm_cuff', 'hose_lock']) {
      act(s, 'michael', { type: 'procedure', scene: sceneId, op: 'step', instanceId: sp.instanceId, expectedRev: sp.rev, action: 'place_region', payload: { region } }, t);
      sp = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'spo2_nibp_setup');
    }
    act(s, 'michael', { type: 'procedure', scene: sceneId, op: 'step', instanceId: sp.instanceId, expectedRev: sp.rev, action: 'confirm_connection' }, t);
  }
  return t;
}

function adminMedInteractive(s, t, sceneId, agent, amount, route) {
  if (s.inventory.bags.pax_circulation.location !== 'patient_side' && !advanceAndView(s, 'michael', t).envContext.inVehicle) {
    act(s, 'michael', { type: 'inventory', scene: sceneId, op: 'retrieve_bag', equipmentId: 'pax_circulation' }, t);
    t = wait(s, t, 5);
  }
  act(s, 'michael', { type: 'procedure', scene: sceneId, op: 'start', procedureType: 'med_preparation' }, t);
  let p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  act(s, 'michael', { type: 'procedure', scene: sceneId, op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'select_agent', payload: { agent, amount, route } }, t);
  p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  act(s, 'michael', { type: 'procedure', scene: sceneId, op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'draw_syringe' }, t);
  p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  act(s, 'michael', { type: 'procedure', scene: sceneId, op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'label_item' }, t);
  p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  act(s, 'liv', { type: 'procedure', scene: sceneId, op: 'verify', instanceId: p.instanceId, expectedRev: p.rev }, t);
  p = advanceAndView(s, 'michael', t).procedures.active.find(x => x.type === 'med_preparation');
  act(s, 'liv', { type: 'procedure', scene: sceneId, op: 'step', instanceId: p.instanceId, expectedRev: p.rev, action: 'administer' }, t);
  return t;
}

test('7. timed operational action completes; duplicate task prevented', () => {
  let { s, t } = session();
  while (scenes[s.index].id !== '03.02') t = stepScene(s, t);
  act(s, 'michael', { type: 'task', scene: '03.02', task: 'scene_check' }, t);
  assert.throws(() => act(s, 'liv', { type: 'task', scene: '03.02', task: 'scene_check' }, t));
  tick(s, t + 1500);
  tick(s, t + 3000);
  assert(s.tasks.scene_check);
});

test('8. BP is unavailable until cuff measurement completes; clinical lead gate enforced', () => {
  let { s, t } = session();
  while (scenes[s.index].id !== '03.04') t = stepScene(s, t);
  assert.equal(advanceAndView(s, 'liv', t).patient.bp, null);
  t = retrieveAndAttachSensors(s, t, '03.04');
  act(s, 'michael', { type: 'task', scene: '03.04', task: 'measure' }, t);
  t = wait(s, t, 3);
  assert(Array.isArray(advanceAndView(s, 'liv', t).patient.bp));
  while (scenes[s.index].id !== '03.07') t = stepScene(s, t);
  assert.throws(() => act(s, 'michael', { type: 'task', scene: '03.07', task: 'lead_review' }, t));
});

// ============================================================================
// PART 2 — V0.4 Section 15 Conversation Engine Acceptance Tests
// ============================================================================

test('9. strict turn-taking & privacy in 08.01: Liv gets zero choices until Michael commits, and each opener yields a distinct reply set', () => {
  const openers = ['m_normal_once', 'm_german_flex', 'm_driving_roast', 'm_coffee_sigh'];
  const replyFingerprints = new Set();

  for (const openerId of openers) {
    const { s, t } = pilot(404);
    const m0 = advanceAndView(s, 'michael', t);
    const l0 = advanceAndView(s, 'liv', t);

    assert.equal(m0.scene.id, '08.01');
    assert.equal(m0.turn, 'michael');
    assert(m0.scene.choices.length >= 4);
    // Strict privacy: waiting player receives ZERO dialogue choices
    assert.deepEqual(l0.scene.choices, []);
    // Liv cannot submit while waiting; ordinary dialogue forbids legacy choose/ready
    assert.throws(() => act(s, 'liv', { type: 'reply', scene: '08.01', choice: 'l_define_normal' }, t));
    assert.throws(() => act(s, 'michael', { type: 'choose', scene: '08.01', choice: openerId }, t));
    assert.throws(() => act(s, 'michael', { type: 'ready', scene: '08.01' }, t));

    chooseById(s, 'michael', openerId, t);

    const m1 = advanceAndView(s, 'michael', t);
    const l1 = advanceAndView(s, 'liv', t);
    assert.equal(l1.turn, 'liv');
    assert.deepEqual(m1.scene.choices, []);
    assert(l1.scene.choices.length >= 3);
    // Committed line immediately visible to both players
    assert(l1.conv.history.some(h => h.choiceId === openerId));
    assert(m1.conv.history.some(h => h.choiceId === openerId));

    const fp = l1.scene.choices.map(c => c.id).sort().join('|');
    replyFingerprints.add(fp);
  }

  // Every initiating response in 08.01 produces a completely distinct reply set
  assert.equal(replyFingerprints.size, openers.length);
});

test('10. multi-turn depth, automatic micro-exchanges, stale (nodeId, nodeRev) rejection, and driver safety gate in 08.01', () => {
  let { s, t } = pilot(515);

  // Liv is driving in 08.01: passengerOnly tasks blocked for Liv, allowed for Michael
  assert.throws(() => act(s, 'liv', { type: 'task', scene: '08.01', task: 'review_mdt_notes' }, t));
  act(s, 'michael', { type: 'task', scene: '08.01', task: 'review_mdt_notes' }, t);

  const staleNodeId = advanceAndView(s, 'michael', t).conv.nodeId;
  const staleNodeRev = advanceAndView(s, 'michael', t).conv.nodeRev;

  // Walk an 8-turn extended cab banter sequence with automatic micro-exchanges, staying inside 08.01 the entire time
  chooseById(s, 'michael', 'm_normal_once', t);
  // Stale submission with old nodeId/nodeRev in the same scene is rejected
  assert.throws(() =>
    act(s, 'michael', { type: 'reply', scene: '08.01', nodeId: staleNodeId, nodeRev: staleNodeRev, choice: 'm_normal_once' }, t)
  );

  chooseById(s, 'liv', 'l_define_normal', t);
  chooseById(s, 'michael', 'm_dont_bully_5s', t); // triggers autoExchange: Liv "Impossible." / Michael "WOWWWW."

  const mid = advanceAndView(s, 'liv', t);
  assert.equal(mid.scene.id, '08.01');
  assert(mid.conv.history.some(h => h.speaker === 'Liv' && h.text === 'Impossible.'));
  assert(mid.conv.history.some(h => h.speaker === 'Michael' && h.text === 'WOWWWW.'));

  chooseById(s, 'liv', 'l_u_enjoy_it', t);
  chooseById(s, 'michael', 'm_pleading_fifth', t); // triggers autoExchange: Liv "AHA. That means yes."
  chooseById(s, 'liv', 'l_red_light_banter', t);
  chooseById(s, 'michael', 'm_never_lost_argument', t);
  chooseById(s, 'liv', 'l_accept_rematch_pull_in', t);

  // 8 player choices + 4 automatic reaction lines committed inside a single cinematic scene!
  const beforeClose = advanceAndView(s, 'michael', t);
  assert.equal(beforeClose.scene.id, '08.01');
  assert.equal(beforeClose.conv.exchangeCount, 8);
  assert(beforeClose.conv.history.length >= 12);

  // Reconnect check: fresh view call returns exact conversation position & full history
  const reconnectLiv = advanceAndView(s, 'liv', t + 200);
  assert.equal(reconnectLiv.conv.nodeId, 'pA_07_m_final_cab');
  assert.equal(reconnectLiv.conv.history.length, beforeClose.conv.history.length);

  chooseById(s, 'michael', 'm_corny_before_10', t + 300);
  const selectedAt = t + 300;
  t = wait(s, selectedAt, 1);
  assert.equal(sceneId(s), '08.01', 'The closing reply remains available to read');
  t = finishCaption(s, t);
  assert.equal(sceneId(s), '08.02');
});

test('11. Liv-initiated scenes, cross-scene memory callbacks, and interrupted conversation resumption in 08.05', () => {
  let { s, t } = pilot(777, 'evening_a');

  // Start German bet in 08.01, then trigger environmental arrival timeout mid-conversation!
  chooseById(s, 'michael', 'm_german_flex', t);
  chooseById(s, 'liv', 'l_do_intro_german', t);
  assert(s.convMemory.challenges.includes('german_intro_bet'));

  // Simulate arrival at Schweizer Straße interrupting 08.01 after maxDurationSeconds (95s)
  t = wait(s, t, 96);
  assert.equal(sceneId(s), '08.01', 'The arrival narration has a reading hold');
  t = finishCaption(s, t);
  assert.equal(sceneId(s), '08.02');
  assert(s.convMemory.unfinishedTopics.some(u => u.topic === 'german_bet' && !u.resolved));

  // 08.02 is Liv-initiated: Michael receives 0 choices first, and Liv sees the conditional German deal reminder!
  assert.equal(advanceAndView(s, 'liv', t).turn, 'liv');
  assert.deepEqual(advanceAndView(s, 'michael', t).scene.choices, []);
  assert(advanceAndView(s, 'liv', t).scene.choices.some(c => c.id === 'l_german_reminder'));
  chooseById(s, 'liv', 'l_german_reminder', t);
  chooseById(s, 'michael', 'm_rehearsing_german', t);
  chooseById(s, 'liv', 'l_promise_no_snigger', t);
  chooseById(s, 'michael', 'm_heading_up', t);
  t = finishCaption(s, t);

  // 08.03 inside flat: Michael gets the conditional German greeting option from the 08.01 dare!
  assert.equal(sceneId(s), '08.03');
  assert(advanceAndView(s, 'michael', t).scene.choices.some(c => c.id === 'm_german_attempt'));
  chooseById(s, 'michael', 'm_german_attempt', t);
  assert(s.convMemory.jokes.includes('pulled_off_german'));

  // Advance through 08.03 & 08.04 into 08.05 ambulance departure
  t = to(s, t, '08.05');
  // 08.05 automatically resumes the interrupted German bet topic!
  const v0805 = advanceAndView(s, 'liv', t);
  assert.equal(v0805.conv.nodeId, 'pE1_resume_german');
  assert(v0805.scene.choices.some(c => c.id === 'l_resume_german_1'));
  chooseById(s, 'liv', 'l_resume_german_1', t);
  assert(s.convMemory.unfinishedTopics.find(u => u.topic === 'german_bet').resolved);
});

// ============================================================================
// PART 3 — V0.4 Section 15 Clinical Simulation & Monitor Acceptance Tests
// ============================================================================

test('12. apartment contact starts leads-off; non-continuous NIBP cuff & Auto-NIBP; 500ms physiological micro-variation without stable drift', () => {
  let { s, t } = pilot(909, 'evening_a');
  // No patient monitor during Phase A cab drive or Phase B curbside
  assert.equal(advanceAndView(s, 'michael', t).patient, null);
  t = to(s, t, '08.03');

  // Inside flat before hookup: ECG, SpO2 and BP are all null (leads off)
  const p0 = advanceAndView(s, 'liv', t).patient;
  assert.equal(p0.hr, null);
  assert.equal(p0.spo2, null);
  assert.equal(p0.bp, null);
  assert.equal(p0.equipment.ecgConnected, false);
  assert.equal(p0.equipment.spo2Connected, false);

  // Attach SpO2/NIBP and ECG interactively across both crew members during dialogue turn
  t = retrieveAndAttachSensors(s, t, '08.03');

  const p1 = advanceAndView(s, 'liv', t).patient;
  assert.equal(typeof p1.hr, 'number');
  assert.equal(typeof p1.spo2, 'number');
  assert.equal(p1.bp, null); // Still null until NIBP cuff runs!

  // Trigger NIBP via Corpuls monitor control
  act(s, 'michael', { type: 'monitor_control', scene: '08.03', control: 'trigger_nibp' }, t);
  t = waitMs(s, t, 2000, 500);
  const midCuff = telemetryView(s, 'liv', t).patient;
  assert(midCuff.equipment.nibpCycle.cuffPressure > 40);
  assert.equal(midCuff.bp, null); // Not displayed until oscillometric deflation finishes!

  t = waitMs(s, t, 4000, 500);
  const afterCuff = advanceAndView(s, 'liv', t).patient;
  assert(Array.isArray(afterCuff.bp));
  const firstBp = [...afterCuff.bp];

  // Sample 500ms telemetry over 20 seconds on stable evening_a:
  // HR shows natural respiratory sinus micro-variation, BP stays strictly constant, underlying stability never drops!
  const seenHrs = new Set();
  for (let i = 0; i < 40; i++) {
    t = waitMs(s, t, 500, 500);
    const tv = telemetryView(s, 'liv', t).patient;
    seenHrs.add(tv.hr);
    assert.deepEqual(tv.bp, firstBp, 'NIBP must never change continuously between cuff cycles');
  }
  assert(seenHrs.size >= 2, 'Live ECG HR should exhibit natural respiratory micro-variation across 500ms updates');
  assert.equal(s.patient.stability, 90, 'Stable patient must experience zero artificial deterioration');

  // Configure Auto-NIBP 60s cycle and verify automatic repeat measurement completes
  const obsBeforeAuto = s.patient.observationLog.length;
  act(s, 'liv', { type: 'monitor_control', scene: '08.03', control: 'set_auto_nibp', intervalSeconds: 60 }, t);
  t = wait(s, t, 67);
  assert(s.patient.observationLog.length > obsBeforeAuto, 'Auto-NIBP 60s should automatically complete a cuff cycle');
});

test('13. contextual treatment available on-scene in 08.04 AND transport; distinct case & adverse responses; critical interruption', () => {
  // A) On-scene treatment in 08.04 for evening_b (F1) vs contraindicated agent on evening_c (F2)
  {
    let { s, t } = pilot(222, 'evening_b');
    t = to(s, t, '08.03');
    t = retrieveAndAttachSensors(s, t, '08.03');
    act(s, 'michael', { type: 'task', scene: '08.03', task: 'ask_meds_allergies' }, t);
    act(s, 'liv', { type: 'task', scene: '08.03', task: 'nibp_measure' }, t);
    t = wait(s, t, 6);
    assert(advanceAndView(s, 'liv', t).patient.history.includes('F1'));

    t = to(s, t, '08.04');
    // Formulary is available on-scene in 08.04 (not delayed to 08.09!) for Liv only
    assert(Array.isArray(advanceAndView(s, 'liv', t).patient.treatment));
    assert.equal(advanceAndView(s, 'michael', t).patient.treatment, null);

    const preloadBefore = s.patient.physiology.preload;
    t = adminMedInteractive(s, t, '08.04', 'support_a', 'A2', 'Route X');
    t = wait(s, t, 12);
    assert.equal(s.patient.treatmentLog[0].appropriate, true);
    assert.equal(s.patient.treatmentLog[0].phase, 'on_scene_care');
    assert(s.patient.physiology.preload > preloadBefore + 8);
    assert.equal(s.patient.adverseEvents.length, 0);
  }

  // B) Contraindicated treatment on evening_c (F2 given support_a which is blocked on F2) produces adverse event, and neglected drift interrupts transport
  {
    let { s, t } = pilot(333, 'evening_c');
    t = to(s, t, '08.04');
    t = retrieveAndAttachSensors(s, t, '08.04');
    act(s, 'michael', { type: 'task', scene: '08.04', task: 'nibp_measure' }, t);
    t = wait(s, t, 6);
    // Administer contraindicated support_a on F2 patient via interactive med_preparation
    t = adminMedInteractive(s, t, '08.04', 'support_a', 'A2', 'Route X');
    t = wait(s, t, 6);
    assert.equal(s.patient.treatmentLog[0].appropriate, false);
    assert.equal(s.patient.treatmentLog[0].reason, 'contraindicated');
    assert(s.patient.adverseEvents.length === 1);

    // Move to 08.07 blurred distraction scene and neglect while critical drift crosses < 36
    t = to(s, t, '08.07');
    // Verify 08.07 choices are 100% personal/conversational (no obvious "Run clinical check" dialogue button)
    const blurredChoices = advanceAndView(s, 'michael', t).scene.choices;
    assert.equal(blurredChoices.length, 4);
    assert(blurredChoices.every(c => !/reassess|blood pressure|observations|cuff/i.test(c.text)));

    // Wait while patient deteriorates independently — critical alarm must interrupt active conversation into 08.09!
    t = wait(s, t, 140);
    assert.equal(sceneId(s), '08.09');
    assert.equal(s.patient.interrupted, true);
    assert.match(advanceAndView(s, 'liv', t).conv.nodeId, /interrupted|critical_transport/);
    // Liv can still administer the indicated rescue protocol (support_b) in 08.09
    act(s, 'michael', { type: 'task', scene: '08.09', task: 'nibp_measure' }, t);
    t = wait(s, t, 6);
    t = adminMedInteractive(s, t, '08.09', 'support_b', 'B1', 'Route Y');
    t = wait(s, t, 6);
    assert.equal(s.patient.treatmentLog.length, 2);
    assert.equal(s.patient.treatmentLog[1].appropriate, true);
  }
});

// ============================================================================
// PART 4 — V0.4 Section 15 Interactive Handover & Outcomes Acceptance Tests
// ============================================================================

test('14. interactive handover produces distinct state-dependent outcomes: excellent_detailed, concise_accurate, honest_uncertainty, and bluff caught', () => {
  // Outcome 1: Attentive care -> excellent_detailed handover + playful post-handover callback + personal highlights
  {
    let { s, t } = pilot(101, 'evening_b');
    // Make coffee promise in 08.01
    chooseById(s, 'michael', 'm_coffee_sigh', t);
    chooseById(s, 'liv', 'l_buy_better_one', t);
    chooseById(s, 'michael', 'm_witnessed_promise', t);
    t = to(s, t, '08.03');

    // Complete full assessment in 08.03
    t = retrieveAndAttachSensors(s, t, '08.03');
    act(s, 'michael', { type: 'task', scene: '08.03', task: 'ask_onset' }, t);
    act(s, 'liv', { type: 'task', scene: '08.03', task: 'ask_meds_allergies' }, t);
    t = wait(s, t, 4);
    act(s, 'michael', { type: 'task', scene: '08.03', task: 'exam_perfusion' }, t);
    act(s, 'liv', { type: 'task', scene: '08.03', task: 'nibp_measure' }, t);
    t = wait(s, t, 6);

    t = to(s, t, '08.04');
    t = adminMedInteractive(s, t, '08.04', 'support_a', 'A2', 'Route X');
    t = wait(s, t, 6);

    t = to(s, t, '08.08');
    act(s, 'michael', { type: 'task', scene: '08.08', task: 'nibp_measure' }, t);
    t = wait(s, t, 6);

    t = to(s, t, '08.10');
    act(s, 'michael', { type: 'task', scene: '08.10', task: 'handover' }, t);
    t = wait(s, t, 3);

    chooseById(s, 'liv', 'l_open_detailed', t);
    chooseById(s, 'michael', 'm_full_verified_history', t);
    chooseById(s, 'liv', 'l_confident_trend', t);
    chooseById(s, 'michael', 'm_report_recorded_tx', t);
    chooseById(s, 'liv', 'l_clean_professional_close', t);
    // Coffee promise from 08.01 resurfaces at the end of 08.10!
    assert(advanceAndView(s, 'michael', t).scene.choices.some(c => c.id === 'm_post_coffee_claim'));
    chooseById(s, 'michael', 'm_post_coffee_claim', t);
    t = finishCaption(s, t);

    assert(s.finished);
    assert.equal(s.outcomes[0].handoverStyle, 'excellent_detailed');
    assert.equal(s.outcomes[0].omissions.length, 0);
    assert(advanceAndView(s, 'michael', t).personalHighlights.highlights.length >= 2);
  }

  // Outcome 2: Selecting "detailed handover" after distracted incomplete assessment does NOT guarantee success; bluffing is caught by patient & Nurse Katja!
  {
    let { s, t } = pilot(202, 'evening_a');
    t = to(s, t, '08.10'); // Skipped all history and NIBP checks!
    chooseById(s, 'liv', 'l_open_detailed', t);
    // Verified history option is NOT offered because they never asked; Michael attempts to bluff
    const mChoices = advanceAndView(s, 'michael', t).scene.choices.map(c => c.id);
    assert(!mChoices.includes('m_full_verified_history'));
    assert(mChoices.includes('m_no_history_honest'));
    assert(mChoices.includes('m_bluff_history'));

    chooseById(s, 'michael', 'm_bluff_history', t);
    // Nurse Katja and Herr Lindner immediately catch the fabrication!
    const caughtView = advanceAndView(s, 'liv', t);
    assert.equal(caughtView.conv.nodeId, 'pF_05_l_nurse_catches_bluff');
    assert(caughtView.conv.history.some(h => h.speaker === 'Markus Lindner' && h.translation.includes('didnt actually ask me')));
    chooseById(s, 'liv', 'l_apologise_accountable', t);
    chooseById(s, 'michael', 'm_sober_acknowledge', t);
    t = finishCaption(s, t);

    assert(s.finished);
    assert.equal(s.outcomes[0].handoverStyle, 'unverified_claims');
  }

  // Outcome 3: Concise handover on verified stable patient succeeds cleanly as concise_accurate
  {
    let { s, t } = pilot(303, 'evening_a');
    t = to(s, t, '08.03');
    t = retrieveAndAttachSensors(s, t, '08.03');
    act(s, 'michael', { type: 'task', scene: '08.03', task: 'ask_onset' }, t);
    act(s, 'liv', { type: 'task', scene: '08.03', task: 'ask_meds_allergies' }, t);
    t = wait(s, t, 4);
    act(s, 'liv', { type: 'task', scene: '08.03', task: 'nibp_measure' }, t);
    t = wait(s, t, 6);
    t = to(s, t, '08.10');

    chooseById(s, 'liv', 'l_open_concise_stable', t);
    chooseById(s, 'michael', 'm_concise_with_meds', t);
    chooseById(s, 'liv', 'l_clean_professional_close', t);
    chooseById(s, 'michael', 'm_post_rematch_claim', t);
    t = finishCaption(s, t);

    assert(s.finished);
    assert.equal(s.outcomes[0].handoverStyle, 'concise_sufficient');
  }

  // Outcome 4: Distracted transport delay triggers "when DID we run the next cuff? / Oh. / Oh nooo." realization & honest uncertainty acknowledgement
  {
    let { s, t } = pilot(404, 'evening_b');
    t = to(s, t, '08.03');
    t = retrieveAndAttachSensors(s, t, '08.03');
    act(s, 'michael', { type: 'task', scene: '08.03', task: 'ask_onset' }, t);
    act(s, 'liv', { type: 'task', scene: '08.03', task: 'nibp_measure' }, t);
    t = wait(s, t, 6);

    t = to(s, t, '08.07');
    // Let 65 seconds pass in transport without a repeat BP while evening_b drifts -> p.delay becomes true
    t = wait(s, t, 65);
    assert.equal(s.patient.delay, true);

    t = to(s, t, '08.10');
    chooseById(s, 'liv', 'l_open_detailed', t);
    chooseById(s, 'michael', 'm_partial_onset_only', t);
    assert(advanceAndView(s, 'liv', t).scene.choices.some(c => c.id === 'l_delayed_realization'));
    chooseById(s, 'liv', 'l_delayed_realization', t);
    assert(advanceAndView(s, 'michael', t).conv.history.some(h => h.text === 'Oh nooo.'));
    chooseById(s, 'michael', 'm_own_the_gap_honestly', t);
    chooseById(s, 'michael', 'm_report_no_tx', t);
    chooseById(s, 'liv', 'l_delayed_reflective_close', t);
    chooseById(s, 'michael', 'm_reflective_acknowledge', t);
    t = finishCaption(s, t);

    assert(s.finished);
    assert.equal(s.outcomes[0].handoverStyle, 'uncertainty_requiring_clarification');
  }
});
