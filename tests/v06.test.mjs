import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  create,
  join,

  scenes,
  conversationRegistry,
  EXPLICIT_MUTUAL_SCENES
} from '../src/engine.mjs';
import { completeMovementIfGated } from './helpers.mjs';

function openSession(seed = 6000, mode = 'full') {
  const t = 100000;
  const s = create(seed, t, mode);
  join(s, s.invite, t);
  return { s, t };
}

function wait(s, t, seconds) {
  for (let i = 0; i < seconds * 2; i++) {
    t += 500;
    advanceAndView(s, 'michael', t);
    advanceAndView(s, 'liv', t);
  }
  return t;
}

function advanceOneScene(s, t, preferChoiceIds = [], mutualChoices = { michael: 'c1', liv: 'c1' }) {
  const startId = scenes[s.index]?.id;
  let guard = 80;
  while (!s.finished && scenes[s.index]?.id === startId && guard-- > 0) {
    const mv = advanceAndView(s, 'michael', t);
    const lv = advanceAndView(s, 'liv', t);
    if (mv.scene.id !== startId) break;
    if (mv.scene.multiNode) {
      if (!mv.turn || mv.conv?.quiet) {
        if (completeMovementIfGated(s, t)) {
          t += 200;
          continue;
        }
        t = wait(s, t, 1);
        continue;
      }
      const activeRole = mv.turn;
      const inactiveRole = activeRole === 'michael' ? 'liv' : 'michael';
      const activeView = activeRole === 'michael' ? mv : lv;
      const inactiveView = inactiveRole === 'michael' ? mv : lv;

      // Invariant: active speaker has choices, waiting player has 0 choices
      assert(activeView.scene.choices.length >= 1, `Active speaker ${activeRole} has 0 choices in ${startId}`);
      assert.deepEqual(inactiveView.scene.choices, [], `Waiting player ${inactiveRole} leaked choices in ${startId}`);

      const picked =
        activeView.scene.choices.find(c => preferChoiceIds.includes(c.id)) ||
        activeView.scene.choices[0];
      act(
        s,
        activeRole,
        {
          type: 'reply',
          scene: startId,
          nodeId: activeView.conv.nodeId,
          nodeRev: activeView.conv.nodeRev,
          choice: picked.id
        },
        t
      );
      t += 200;
    } else {
      assert(EXPLICIT_MUTUAL_SCENES.has(startId), `Non-mutual scene ${startId} must not use legacy simultaneous flow`);
      for (const r of ['michael', 'liv']) {
        act(s, r, { type: 'choose', scene: startId, choice: mutualChoices[r] }, t);
        act(s, r, { type: 'ready', scene: startId }, t);
      }
      t += 200;
    }
  }
  return t;
}

test('V0.6-1. Every single scene (75/75) is either migrated multi-node sequential (71) or explicit mutual decision (4), with 0 preview placeholders', () => {
  assert.equal(scenes.length, 75);
  const migrated = scenes.filter(sc => Boolean(conversationRegistry[sc.id]));
  const mutual = scenes.filter(sc => EXPLICIT_MUTUAL_SCENES.has(sc.id));
  const unmigrated = scenes.filter(sc => !conversationRegistry[sc.id] && !EXPLICIT_MUTUAL_SCENES.has(sc.id));

  assert.equal(migrated.length, 71);
  assert.equal(mutual.length, 4);
  assert.equal(unmigrated.length, 0);
});

test('V0.6-2. Full-shift traversal across all 10 chapters (01.01 -> 10.03) enforces exclusive active speaker, empty waiting choices, stale/duplicate rejection & persistent shiftState', () => {
  let { s, t } = openSession(6001, 'full');
  s.caseOverride = { trauma: 'trauma_a' };
  const visited = [];
  const prefer = [
    'm_rv_crasher',
    'l05_bet_first_call',
    'm05_bet_fall_at_home',
    'l206_ask_worst_date',
    'm206_flip_question_back',
    'l206_save_for_break',
    'l501_resume_date_story',
    'l1001_revisit_unfinished'
  ];

  let checkedContaminated = false;
  let checkedCleaned = false;
  let checkedHairLoose = false;

  while (!s.finished) {
    const id = scenes[s.index].id;
    visited.push(id);
    const mv = advanceAndView(s, 'michael', t);
    assert.equal(mv.scene.unmigrated, false, `Scene ${id} must not be unmigrated`);
    assert(!mv.scene.choices.some(c => c.id === 'preview_continue'), `Scene ${id} must not have preview_continue`);

    if (id === '05.04') {
      assert.equal(mv.shiftState.uniform.hairLoose, true);
      assert.equal(mv.shiftState.uniform.jacketOpen, true);
      checkedHairLoose = true;
    }
    if (id === '06.12') {
      assert.equal(mv.shiftState.uniform.contaminated, true);
      checkedContaminated = true;
    }
    if (id === '07.01') {
      // V0.7a Section D: entering 07.01 AND restocking supplies must NOT auto-clear PPE/uniform/surface contamination!
      assert.equal(mv.shiftState.uniform.contaminated, true);
      assert.equal(mv.shiftState.contamination.ppe, true);
      act(s, 'liv', { type: 'inventory', scene: '07.01', op: 'cleanup_step', stepId: 'restock_supplies' }, t);
      const afterRestockOnly = advanceAndView(s, 'michael', t);
      assert.equal(afterRestockOnly.shiftState.uniform.contaminated, true, 'Restocking supplies must NOT clear contamination');
      // Now clear all independent granular surfaces
      for (const step of [
        { role: 'michael', stepId: 'remove_ppe' },
        { role: 'liv', stepId: 'remove_ppe' },
        { role: 'michael', stepId: 'change_clothing' },
        { role: 'liv', stepId: 'change_clothing' },
        { role: 'liv', stepId: 'dispose_supplies' },
        { role: 'liv', stepId: 'clean_equipment' },
        { role: 'michael', stepId: 'clean_stretcher' },
        { role: 'michael', stepId: 'clean_vehicle' },
        { role: 'liv', stepId: 'confirm_readiness' }
      ]) {
        act(s, step.role, { type: 'inventory', scene: '07.01', op: 'cleanup_step', stepId: step.stepId }, t);
      }
      const afterClean = advanceAndView(s, 'michael', t);
      assert.equal(afterClean.shiftState.uniform.contaminated, false);
      assert.equal(afterClean.shiftState.cleanup.equipmentCleaned, true);
      assert.equal(afterClean.inventory.vehicleReadinessConfirmed, true);
      checkedCleaned = true;
    }

    // Spot-check stale & duplicate rejection on newly migrated Chapter 1, 5, and 10 scenes
    if (['01.04', '05.03', '10.01'].includes(id) && mv.turn) {
      const activeRole = mv.turn;
      const inactiveRole = activeRole === 'michael' ? 'liv' : 'michael';
      const av = advanceAndView(s, activeRole, t);
      const oldNode = av.conv.nodeId;
      const oldRev = av.conv.nodeRev;
      const firstChoice = av.scene.choices[0].id;

      // Inactive player cannot submit
      assert.throws(() =>
        act(s, inactiveRole, { type: 'reply', scene: id, nodeId: oldNode, nodeRev: oldRev, choice: firstChoice }, t)
      );
      // Commit once
      act(s, activeRole, { type: 'reply', scene: id, nodeId: oldNode, nodeRev: oldRev, choice: firstChoice }, t);
      // Duplicate / stale nodeRev rejected
      assert.throws(() =>
        act(s, activeRole, { type: 'reply', scene: id, nodeId: oldNode, nodeRev: oldRev, choice: firstChoice }, t)
      );
      // Reconnect view does not leak choices to waiting player
      const tRe = wait(s, t, 1);
      const reActive = advanceAndView(s, activeRole, tRe);
      if (reActive.turn !== activeRole) {
        assert.deepEqual(reActive.scene.choices, []);
      }
      t = tRe;
    }

    // Both opt in on 09.04 so we traverse Chapter 10 epilogue as well
    t = advanceOneScene(s, t, prefer, { michael: 'c1', liv: 'c1' });
  }

  assert.equal(visited.length, 75, 'Must traverse all 75 scenes (72 main + 3 epilogue)');
  assert.equal(visited[0], '01.01');
  assert.equal(visited.at(-1), '10.03');
  assert.equal(checkedHairLoose, true);
  assert.equal(checkedContaminated, true);
  assert.equal(checkedCleaned, true);

  // Verify persistent cross-chapter memory & shiftState
  assert(s.convMemory.jokes.includes('rv_crasher_tease'));
  assert(s.convMemory.promises.includes('predicted_fall_call'));
  assert(s.convMemory.unfinishedTopics.some(u => u.topic === 'liv_chaotic_date_story' && u.resolved));
  assert.equal(s.shiftState.crewExperience.incidentsCompleted, 3);
  assert.equal(s.shiftState.crewExperience.traumaHandled, true);
  assert(s.shiftState.selectedVariants.fall);
  assert(s.shiftState.selectedVariants.trauma);
  assert(s.shiftState.selectedVariants.evening);
  assert(s.nearCount <= 2, 'Maximum 2 accidental near-face encounters across the entire shift');
});

test('V0.6-3. Post-trauma recovery (07.02) adapts opening dialogue to actual trauma outcome (stabilised vs loss)', () => {
  // Run 1: trauma_d (overwhelming -> loss)
  let { s: sLoss, t: t1 } = openSession(6010, 'full');
  sLoss.caseOverride = { trauma: 'trauma_d' };
  while (scenes[sLoss.index].id !== '07.02') {
    // Let trauma_d deteriorate during 06.07 so stability hits 0 (loss)
    if (scenes[sLoss.index].id === '06.07') t1 = wait(sLoss, t1, 140);
    t1 = advanceOneScene(sLoss, t1);
  }
  const lossView = advanceAndView(sLoss, 'liv', t1);
  assert.equal(lossView.scene.id, '07.02');
  assert.equal(lossView.shiftState.emotionalContext.traumaOutcome, 'loss');
  assert(
    lossView.conv.history.some(h => h.text.includes('after the incident closure')),
    'Trauma loss outcome must trigger the quiet loss opening in 07.02'
  );

  // Run 2: trauma_a (stabilised / survived)
  let { s: sStab, t: t2 } = openSession(6011, 'full');
  sStab.caseOverride = { trauma: 'trauma_a' };
  while (scenes[sStab.index].id !== '07.02') {
    t2 = advanceOneScene(sStab, t2);
  }
  const stabView = advanceAndView(sStab, 'liv', t2);
  assert.equal(stabView.scene.id, '07.02');
  assert.notEqual(stabView.shiftState.emotionalContext.traumaOutcome, 'loss');
  assert(
    stabView.conv.history.some(
      h => h.text.includes('The receiving team') || h.text.includes('held steady') || h.text.includes('razor-close')
    ),
    'Survived trauma outcome must trigger the corresponding 07.02 opening'
  );
  assert.notEqual(
    lossView.conv.history[0]?.text,
    stabView.conv.history[0]?.text,
    'Different trauma outcomes must produce distinct 07.02 recovery openings'
  );
});

test('V0.6-4. Genuine mutual decision 09.04 allows unilateral opt-out without penalty', () => {
  let { s, t } = openSession(6020, 'full');
  while (scenes[s.index].id !== '09.04') {
    t = advanceOneScene(s, t);
  }
  assert.equal(scenes[s.index].id, '09.04');

  // Michael chooses epilogue (c1), Liv chooses finish (c2) -> shift finishes cleanly without entering Ch 10
  act(s, 'michael', { type: 'choose', scene: '09.04', choice: 'c1' }, t);
  act(s, 'michael', { type: 'ready', scene: '09.04' }, t);
  act(s, 'liv', { type: 'choose', scene: '09.04', choice: 'c2' }, t);
  act(s, 'liv', { type: 'ready', scene: '09.04' }, t);

  assert.equal(s.finished, true);
  assert.equal(scenes[s.index].id, '09.04');
});
