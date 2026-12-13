import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join,  scenes, conversationRegistry } from '../src/engine.mjs';

function openSession(seed = 5400, mode = 'opening') {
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

test('V0.5.4-1..4. Scene 01.01 exposes choices exclusively to Michael, Liv gets 0 choices and cannot submit before Michael commits, and each of Michael’s 3 openers produces a distinct Liv reply set', () => {
  const openers = [
    { id: 'm_pretend_happy', expectedNode: 'p1_02_l_from_pretend', expectedLivChoice: 'l_smiling_inside' },
    { id: 'm_rv_crasher', expectedNode: 'p1_02_l_from_rv', expectedLivChoice: 'l_tree_came_out_nowhere' },
    { id: 'm_guten_morgen', expectedNode: 'p1_02_l_from_german', expectedLivChoice: 'l_its_afternoon_idiot' }
  ];
  const seenReplySets = new Set();

  for (const op of openers) {
    const { s, t } = openSession(5401, 'opening');
    const mv0 = advanceAndView(s, 'michael', t);
    const lv0 = advanceAndView(s, 'liv', t);

    // 1. Active speaker only; 2. Waiting player receives empty choices
    assert.equal(mv0.scene.id, '01.01');
    assert.equal(mv0.turn, 'michael');
    assert.equal(mv0.scene.choices.length, 3);
    assert.deepEqual(lv0.scene.choices, []);

    // 4. Liv cannot submit before Michael commits
    assert.throws(() =>
      act(s, 'liv', { type: 'reply', scene: '01.01', nodeId: mv0.conv.nodeId, nodeRev: mv0.conv.nodeRev, choice: op.expectedLivChoice }, t)
    );
    assert.throws(() => act(s, 'liv', { type: 'choose', scene: '01.01', choice: 'c1' }, t));

    // Michael commits his choice -> 6. Both see exact line; 7. Michael's choices removed immediately
    const chosenText = mv0.scene.choices.find(c => c.id === op.id).text;
    act(s, 'michael', { type: 'reply', scene: '01.01', nodeId: mv0.conv.nodeId, nodeRev: mv0.conv.nodeRev, choice: op.id }, t);

    const mv1 = advanceAndView(s, 'michael', t);
    const lv1 = advanceAndView(s, 'liv', t);
    assert.deepEqual(mv1.scene.choices, []);
    assert.equal(lv1.turn, 'liv');
    assert.equal(lv1.conv.nodeId, op.expectedNode);
    assert(lv1.scene.choices.some(c => c.id === op.expectedLivChoice));
    assert(mv1.conv.history.some(h => h.text === chosenText));
    assert(lv1.conv.history.some(h => h.text === chosenText));

    seenReplySets.add(lv1.scene.choices.map(c => c.id).sort().join(','));
  }

  // 3. All three openers produce completely distinct Liv reply sets
  assert.equal(seenReplySets.size, 3);
});

test('V0.5.4-5 & 8. Stale nodeId/nodeRev rejected and reconnecting preserves exact turn without leaking invalid choices', () => {
  const { s, t } = openSession(5402, 'opening');
  const mv0 = advanceAndView(s, 'michael', t);
  const oldNodeId = mv0.conv.nodeId;
  const oldNodeRev = mv0.conv.nodeRev;

  act(s, 'michael', { type: 'reply', scene: '01.01', nodeId: oldNodeId, nodeRev: oldNodeRev, choice: 'm_rv_crasher' }, t);

  // 5. Stale nodeId / nodeRev rejected
  assert.throws(() =>
    act(s, 'michael', { type: 'reply', scene: '01.01', nodeId: oldNodeId, nodeRev: oldNodeRev, choice: 'm_rv_crasher' }, t)
  );
  assert.throws(() =>
    act(s, 'liv', { type: 'reply', scene: '01.01', nodeId: oldNodeId, nodeRev: oldNodeRev, choice: 'l_tree_came_out_nowhere' }, t)
  );

  // 8. Reconnect (fresh view call after elapsed time) still hides choices from waiting player and exposes exact current node to active player
  const t2 = wait(s, t, 3);
  const mvRe = advanceAndView(s, 'michael', t2);
  const lvRe = advanceAndView(s, 'liv', t2);
  assert.deepEqual(mvRe.scene.choices, []);
  assert.equal(lvRe.conv.nodeId, 'p1_02_l_from_rv');
  assert(lvRe.scene.choices.length >= 3);
});

test('V0.5.4-11 & 12. Opening prototype completes 01.01 -> 01.02 with cross-scene memory callback; unmigrated 01.03 never falls back to simultaneous dialogue', () => {
  // Opening prototype mode: completes cleanly after 01.02 using global conversationRegistry
  {
    let { s, t } = openSession(5403, 'opening');
    assert(conversationRegistry['01.01'] && conversationRegistry['01.02']);
    let guard = 40;
    while (!s.finished && guard-- > 0) {
      const mv = advanceAndView(s, 'michael', t);
      if (!mv.turn || mv.conv?.quiet) {
        t = wait(s, t, 1);
        continue;
      }
      const v = advanceAndView(s, mv.turn, t);
      const pick = v.scene.choices.find(c => c.id === 'm_rv_crasher' || c.id === 'l_know_anything_rv_cb') || v.scene.choices[0];
      act(s, mv.turn, { type: 'reply', scene: v.scene.id, nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: pick.id }, t);
      t += 200;
    }
    assert.equal(s.finished, true);
    assert(s.convMemory.jokes.includes('rv_crasher_tease'));
  }

  // Full mode: advancing past 01.02 into 01.03 now enters V0.6 migrated sequential scene and still rejects legacy simultaneous choices
  {
    let { s, t } = openSession(5404, 'full');
    let guard = 40;
    while (scenes[s.index].id !== '01.03' && guard-- > 0) {
      const mv = advanceAndView(s, 'michael', t);
      if (!mv.turn || mv.conv?.quiet) {
        t = wait(s, t, 1);
        continue;
      }
      const v = advanceAndView(s, mv.turn, t);
      act(s, mv.turn, { type: 'reply', scene: v.scene.id, nodeId: v.conv.nodeId, nodeRev: v.conv.nodeRev, choice: v.scene.choices[0].id }, t);
      t += 200;
    }
    assert.equal(scenes[s.index].id, '01.03');
    const mv = advanceAndView(s, 'michael', t);
    const lv = advanceAndView(s, 'liv', t);
    assert.equal(mv.scene.unmigrated, false);
    assert.equal(mv.scene.multiNode, true);
    assert.equal(lv.turn, 'liv');
    assert.deepEqual(mv.scene.choices, []);
    assert(lv.scene.choices.length >= 2);
    // Legacy simultaneous choice IDs ('c1', 'c2', 'c3') are still rejected!
    assert.throws(() => act(s, 'michael', { type: 'choose', scene: '01.03', choice: 'c1' }, t));
    assert.throws(() => act(s, 'liv', { type: 'choose', scene: '01.03', choice: 'c2' }, t));
  }
});
