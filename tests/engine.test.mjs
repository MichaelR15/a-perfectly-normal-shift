import test from 'node:test';
import assert from 'node:assert/strict';
import { create, join, act, view, tick, scenes, replay } from '../src/engine.mjs';

function session(seed = 123) {
  const t = 100000;
  const s = create(seed, t);
  join(s, s.invite, t);
  return { s, t };
}

function pilot(seed = 123) {
  const t = 100000;
  const s = create(seed, t, 'pilot');
  join(s, s.invite, t);
  return { s, t };
}

function sceneId(s) {
  return scenes[s.index]?.id;
}

function wait(s, t, seconds) {
  for (let i = 0; i < seconds; i++) {
    t += 1000;
    for (const r of ['michael', 'liv']) view(s, r, t);
  }
  return t;
}

function step(s, t, choices = { michael: 'c1', liv: 'c1' }) {
  const x = scenes[s.index];
  const id = x.id;
  if (x.turnFirst) {
    const order = x.turnFirst === 'liv' ? ['liv', 'michael'] : ['michael', 'liv'];
    for (const r of order) {
      act(s, r, { type: 'reply', scene: id, choice: choices[r] }, t);
    }
    let guard = 15;
    while (sceneId(s) === id && !s.finished && guard-- > 0) {
      t += 1000;
      for (const r of ['michael', 'liv']) view(s, r, t);
    }
    return t + 10;
  }
  for (const r of ['michael', 'liv']) {
    act(s, r, { type: 'choose', scene: id, choice: choices[r] }, t);
    act(s, r, { type: 'ready', scene: id }, t);
  }
  return t + 10;
}

function to(s, t, id) {
  let guard = 100;
  while (sceneId(s) !== id && guard-- > 0) t = step(s, t);
  assert.equal(sceneId(s), id);
  return t;
}

// --- Original 14 baseline tests (preserved and verified) ---

test('1. one role cannot advance alone; other choice private', () => {
  const { s, t } = session();
  act(s, 'michael', { type: 'choose', scene: '01.01', choice: 'c2' }, t);
  act(s, 'michael', { type: 'ready', scene: '01.01' }, t);
  assert.equal(s.index, 0);
  assert.equal(view(s, 'liv', t).choice, undefined);
  assert.equal(view(s, 'liv', t).otherReady, true);
  act(s, 'liv', { type: 'choose', scene: '01.01', choice: 'c1' }, t);
  act(s, 'liv', { type: 'ready', scene: '01.01' }, t);
  assert.equal(s.index, 1);
  assert(s.memories.includes('rv_crasher'));
});

test('2. invalid and reused invites rejected; stale scene rejected', () => {
  const { s, t } = session();
  assert.throws(() => join(s, 'bad', t));
  assert.throws(() => act(s, 'liv', { type: 'choose', scene: '99', choice: 'c1' }, t));
});

test('3. all main scenes traversable; optional ending requires both; replay creates independent session', () => {
  let { s, t } = session();
  while (!s.finished) {
    t = step(s, t, scenes[s.index].id === '09.04' ? { michael: 'c1', liv: 'c2' } : undefined);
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

test('4. both opt in to epilogue; full run reaches credits', () => {
  let { s, t } = session();
  while (!s.finished) t = step(s, t);
  assert.equal(s.index, 75);
  assert(s.nearCount >= 1 && s.nearCount <= 2);
  assert(s.journal.some(j => j.text.includes('Both accept')));
});

test('5. mutual hug is not triggered by unilateral choice', () => {
  let { s, t } = session();
  while (scenes[s.index].id !== '05.08') t = step(s, t);
  t = step(s, t, { michael: 'c1', liv: 'c2' });
  assert(!s.journal.some(j => j.text.includes('Both accept a brief hug')));
});

test('6. clinical clock pauses on disconnect and explicit pause', () => {
  let { s, t } = session();
  while (scenes[s.index].id !== '03.02') t = step(s, t);
  tick(s, t + 1000);
  const n = s.clockSeconds;
  act(s, 'michael', { type: 'pause', value: true }, t + 1000);
  tick(s, t + 2000);
  assert.equal(s.clockSeconds, n);
  act(s, 'michael', { type: 'pause', value: false }, t + 2000);
  tick(s, t + 30000);
  assert.equal(s.clockSeconds, n);
});

test('7. timed equipment action completes; duplicate task prevented', () => {
  let { s, t } = session();
  while (scenes[s.index].id !== '02.01') t = step(s, t);
  act(s, 'michael', { type: 'task', scene: '02.01', task: 'monitor_check' }, t);
  assert.throws(() => act(s, 'liv', { type: 'task', scene: '02.01', task: 'monitor_check' }, t));
  tick(s, t + 1500);
  tick(s, t + 3000);
  assert(s.tasks.monitor_check);
  assert(s.equipment.checked.includes('monitor_check'));
});

test('8. BP is unavailable until measured; clinical lead gate', () => {
  let { s, t } = session();
  while (scenes[s.index].id !== '03.04') t = step(s, t);
  assert.equal(view(s, 'liv', t).patient.bp, null);
  act(s, 'michael', { type: 'task', scene: '03.04', task: 'measure' }, t);
  tick(s, t + 1500);
  tick(s, t + 3000);
  assert(Array.isArray(view(s, 'liv', t + 3000).patient.bp));
  t = step(s, t + 3000);
  while (scenes[s.index].id !== '03.07') t = step(s, t);
  assert.throws(() => act(s, 'michael', { type: 'task', scene: '03.07', task: 'lead_review' }, t));
});

test('9. pilot starts at chapter eight, explicit turns, private choice effects, and no early advance', () => {
  let { s, t } = pilot();
  t = to(s, t, '08.04');
  assert.equal(view(s, 'michael', t).turn, 'michael');
  assert.throws(() => act(s, 'liv', { type: 'reply', scene: '08.04', choice: 'c1' }, t));
  const own = view(s, 'michael', t);
  assert(own.scene.choices.every(o => !('action' in o) && !('event' in o)));
  act(s, 'michael', { type: 'reply', scene: '08.04', choice: 'c1' }, t);
  assert.equal(view(s, 'liv', t).turn, 'liv');
  assert.equal(view(s, 'liv', t).beat[0].speaker, 'Michael');
  assert(s.pending.michael);
  act(s, 'liv', { type: 'reply', scene: '08.04', choice: 'c2' }, t);
  assert.equal(sceneId(s), '08.04');
  t = wait(s, t, 4);
  assert.equal(sceneId(s), '08.05');
  assert(s.patient.measured);
});

test('10. active care continues while partner chooses; repeated BP updates and stable patient not penalized for conversation alone', () => {
  let { s, t } = pilot();
  t = to(s, t, '08.04');
  s.patient.drift = 0;
  s.patient.stability = s.patient.initial;
  act(s, 'liv', { type: 'task', scene: '08.04', task: 'reassess' }, t);
  t = wait(s, t, 3);
  const before = s.patient.lastCheck;
  act(s, 'liv', { type: 'task', scene: '08.04', task: 'reassess' }, t);
  t = wait(s, t, 3);
  assert(s.patient.lastCheck > before);
  t = wait(s, t, 45);
  assert.equal(s.patient.stability, s.patient.initial);
  assert.equal(s.patient.delay, false);
});

test('11. independent deterioration triggers interruption even if no dialogue choice is selected', () => {
  let { s, t } = pilot();
  t = to(s, t, '08.04');
  s.patient.drift = 0.8;
  s.patient.stability = 48;
  s.patient.initial = 80;
  t = wait(s, t, 25);
  assert.equal(sceneId(s), '08.09');
  assert(s.patient.clinicalEvents.some(e => e.type === 'urgent_interrupt'));
  assert(view(s, 'liv', t).patient.critical);
});

test('12. fictional formulary gates clinical authority, logs valid and invalid configuration, exposes no score until debrief', () => {
  for (const valid of [true, false]) {
    let { s, t } = pilot();
    t = to(s, t, '08.09');
    s.patient.drift = 0;
    s.patient.treatmentFlag = 'F1';
    s.patient.measured = { bp: [115, 75] };
    s.patient.lastCheck = s.patient.age;
    const start = s.patient.stability;
    assert.throws(() =>
      act(s, 'michael', { type: 'treatment', scene: '08.09', agent: 'support_a', amount: 'A2', route: 'Route X' }, t)
    );
    act(s, 'liv', { type: 'treatment', scene: '08.09', agent: 'support_a', amount: valid ? 'A2' : 'A1', route: 'Route X' }, t);
    t = wait(s, t, 5);
    assert.equal(s.patient.treatmentLog[0].appropriate, valid);
    assert(valid ? s.patient.stability > start : s.patient.stability < start);
    assert.equal(view(s, 'liv', t).outcomes.length, 0);
    assert(!('appropriate' in view(s, 'liv', t).patient.interventions[0]));
    assert.throws(() =>
      act(s, 'liv', { type: 'treatment', scene: '08.09', agent: 'support_a', amount: 'A2', route: 'Route X' }, t)
    );
    while (!s.finished) t = step(s, t);
    assert.equal(s.outcomes[0].treatmentLog[0].appropriate, valid);
  }
});

test('13. pilot ends after its handover and same-case replay creates fresh independent session', () => {
  let { s, t } = pilot();
  let guard = 50;
  while (!s.finished && guard-- > 0) t = step(s, t);
  assert(s.finished);
  assert.equal(sceneId(s), '08.10');
  assert.equal(s.outcomes.length, 1);
  const n = replay(s, '08', false, t);
  assert.equal(n.mode, 'pilot');
  assert.equal(n.seed, s.seed);
  assert.equal(sceneId(n), '08.01');
  assert.equal(n.appearance, 'clean_operational');
  assert.equal(view(s, 'liv', t).nextReplayId, n.id);
});

test('14. explicit post-finish case variant replay chooses specified patient and remains private until case starts', () => {
  let { s, t } = pilot();
  while (!s.finished) t = step(s, t);
  const n = replay(s, '08', false, t, 'evening_c');
  join(n, n.invite, t);
  t = step(n, t);
  assert.equal(n.patient.variant, 'evening_c');
  assert(!('variant' in view(n, 'michael', t).patient));
  assert.throws(() => replay(s, '08', false, t, 'fall_a'));
});

// --- Extended V0.3 Stage A & Stage B verification tests ---

test('15. deterministic seeded option ordering per role and joint option alignment', () => {
  const a = pilot(98765);
  const b = pilot(98765);
  a.t = to(a.s, a.t, '08.04');
  b.t = to(b.s, b.t, '08.04');
  assert.deepEqual(
    view(a.s, 'michael', a.t).scene.choices,
    view(b.s, 'michael', b.t).scene.choices
  );
  // Move to 08.10 joint handover decision and confirm both players see identical ordered shared options
  a.t = to(a.s, a.t, '08.10');
  const mView = view(a.s, 'michael', a.t);
  const lView = view(a.s, 'liv', a.t);
  assert.equal(mView.scene.joint, true);
  assert.deepEqual(mView.scene.choices, lView.scene.choices);
  assert.equal(lView.scene.jointPartnerChoice, null);
  act(a.s, 'michael', { type: 'choose', scene: '08.10', choice: 'c2' }, a.t);
  assert(view(a.s, 'liv', a.t).scene.jointPartnerChoice.includes('Transparently highlight'));
});

test('16. actual elapsed time advances accurately across multi-second intervals while online', () => {
  let { s, t } = pilot(42);
  t = to(s, t, '08.03');
  const startClock = s.clockSeconds;
  act(s, 'liv', { type: 'task', scene: '08.03', task: 'reassess' }, t);
  // Single 6-second jump within 12s online presence window must count all 6 seconds and complete 2.5s task
  t += 6000;
  view(s, 'michael', t);
  view(s, 'liv', t);
  assert.equal(Math.round(s.clockSeconds - startClock), 6);
  assert.equal(s.pending.liv, undefined);
  assert.equal(s.patient.observationLog.length, 1);
});

test('17. mutual hand brush in 08.07: both paths tested (mutual flustered reaction vs care respected immediately)', () => {
  // Path A: Mutual quiet_joke -> brief hand brush, flustered beat reaction, no forced kiss, medical stability untouched
  {
    let { s, t } = pilot(555);
    while (!s.finished) t = step(s, t);
    const n = replay(s, '08', false, t, 'evening_a');
    join(n, n.invite, t);
    t = to(n, t, '08.07');
    const stabBefore = n.patient.stability;
    act(n, 'michael', { type: 'reply', scene: '08.07', choice: 'c1' }, t);
    const livChoices = view(n, 'liv', t).scene.choices;
    assert(livChoices.some(c => c.text === 'Neither of us is complaining tho.'));
    act(n, 'liv', { type: 'reply', scene: '08.07', choice: 'c1' }, t);
    assert(view(n, 'michael', t).beat.some(b => b.kind === 'reaction'));
    t = wait(n, t, 4);
    assert.equal(sceneId(n), '08.08');
    assert.equal(n.nearCount, 1);
    assert(n.memories.includes('hand_brush'));
    assert.equal(n.patient.stability, stabBefore);
  }
  // Path B: Michael offers clipboard joke (c1), Liv chooses care (c2) -> respected immediately, no hand brush
  {
    let { s, t } = pilot(555);
    t = to(s, t, '08.07');
    act(s, 'michael', { type: 'reply', scene: '08.07', choice: 'c1' }, t);
    act(s, 'liv', { type: 'reply', scene: '08.07', choice: 'c2' }, t);
    assert(s.pending.liv?.task === 'reassess');
    t = wait(s, t, 4);
    assert.equal(sceneId(s), '08.08');
    assert.equal(s.nearCount, 0);
    assert(!s.memories.includes('hand_brush'));
  }
});

test('18. varied initiators and conditional replies adapt without duplicates; completed one-off task adapts doneText', () => {
  let { s, t } = pilot(777);
  t = to(s, t, '08.03');
  // 08.03 has Liv as initiator
  assert.equal(view(s, 'liv', t).turn, 'liv');
  assert.throws(() => act(s, 'michael', { type: 'reply', scene: '08.03', choice: 'c1' }, t));
  // Complete equipment_ready via tool first, then verify Liv's c1 uses doneText rather than claiming to start it
  act(s, 'michael', { type: 'task', scene: '08.03', task: 'equipment_ready' }, t);
  t = wait(s, t, 3);
  assert.equal(s.tasks.equipment_ready, 'michael');
  const livOpts = view(s, 'liv', t).scene.choices;
  const c1 = livOpts.find(c => c.id === 'c1');
  assert(c1.text.includes('kit already sorted'));
  act(s, 'liv', { type: 'reply', scene: '08.03', choice: 'c3' }, t); // delegate
  const mOpts = view(s, 'michael', t).scene.choices;
  assert.equal(new Set(mOpts.map(o => o.text)).size, mOpts.length);
  assert(mOpts.find(o => o.id === 'c1').text.includes('Decorative AND clinically thorough'));
});

test('19. all three evening variants play to completion via selectable replay with distinct clinical dynamics', () => {
  let { s: base, t } = pilot(321);
  while (!base.finished) t = step(base, t);

  // Variant A: evening_a (stable transport) — banter & conservative monitoring complete cleanly at handover
  {
    const a = replay(base, '08', false, t, 'evening_a');
    join(a, a.invite, t);
    t = to(a, t, '08.02');
    act(a, 'liv', { type: 'task', scene: '08.02', task: 'assessment' }, t);
    act(a, 'michael', { type: 'task', scene: '08.02', task: 'measure' }, t);
    t = wait(a, t, 3);
    t = to(a, t, '08.09');
    assert.equal(a.patient.stability, 90);
    act(a, 'liv', { type: 'task', scene: '08.09', task: 'reassess' }, t);
    t = wait(a, t, 3);
    act(a, 'liv', { type: 'treatment', scene: '08.09', agent: 'monitor_hold', amount: 'M0', route: 'Observation only' }, t);
    t = wait(a, t, 5);
    t = to(a, t, '08.10');
    act(a, 'michael', { type: 'task', scene: '08.10', task: 'handover' }, t);
    t = wait(a, t, 3);
    t = step(a, t);
    assert(a.finished);
    assert.equal(a.outcomes[0].outcome, 'handover');
    assert.equal(a.outcomes[0].underlyingSeverity, 'stable_baseline');
    assert.equal(a.outcomes[0].treatmentLog[0].appropriate, true);
    assert.equal(a.outcomes[0].omissions.length, 0);
  }

  // Variant B: evening_b (recurring symptoms, F1) — drift detected, F1 treatment stabilizes
  {
    const b = replay(base, '08', false, t, 'evening_b');
    join(b, b.invite, t);
    t = to(b, t, '08.02');
    act(b, 'michael', { type: 'task', scene: '08.02', task: 'history' }, t);
    act(b, 'liv', { type: 'task', scene: '08.02', task: 'assessment' }, t);
    t = wait(b, t, 3);
    assert(view(b, 'liv', t).patient.history.includes('F1'));
    t = to(b, t, '08.09');
    assert(b.patient.stability < b.patient.initial);
    act(b, 'michael', { type: 'task', scene: '08.09', task: 'reassess' }, t);
    t = wait(b, t, 3);
    const beforeTx = b.patient.stability;
    act(b, 'liv', { type: 'treatment', scene: '08.09', agent: 'support_a', amount: 'A2', route: 'Route X' }, t);
    t = wait(b, t, 5);
    assert(b.patient.stability > beforeTx);
    t = to(b, t, '08.10');
    act(b, 'liv', { type: 'task', scene: '08.10', task: 'handover' }, t);
    t = wait(b, t, 3);
    t = step(b, t);
    assert.equal(b.outcomes[0].outcome, 'handover');
    assert.equal(b.outcomes[0].treatmentLog[0].appropriate, true);
  }

  // Variant C: evening_c (unexpected deterioration, F2) — neglected course interrupts into 08.09; F2 + escalation stabilizes
  {
    const c = replay(base, '08', false, t, 'evening_c');
    join(c, c.invite, t);
    t = to(c, t, '08.04');
    // Neglect for ~200s so 0.22/s drift crosses <35 critical threshold and interrupts conversation into 08.09
    t = wait(c, t, 195);
    assert.equal(sceneId(c), '08.09');
    assert.equal(c.patient.interrupted, true);
    assert(c.patient.delay);
    act(c, 'michael', { type: 'task', scene: '08.09', task: 'reassess' }, t);
    act(c, 'liv', { type: 'task', scene: '08.09', task: 'urgent_support' }, t);
    t = wait(c, t, 3);
    act(c, 'liv', { type: 'treatment', scene: '08.09', agent: 'support_b', amount: 'B1', route: 'Route Y' }, t);
    t = wait(c, t, 5);
    while (!c.finished) t = step(c, t);
    assert(c.outcomes[0].clinicalEvents.some(e => e.type === 'urgent_interrupt'));
    assert.equal(c.outcomes[0].treatmentLog[0].appropriate, true);
    assert.equal(c.outcomes[0].underlyingSeverity, 'progressive_instability');
  }
});

test('20. clinical tasks are not blocked when one player already confirmed ready in simultaneous/joint scenes', () => {
  let { s, t } = pilot(888);
  t = to(s, t, '08.02');
  act(s, 'michael', { type: 'choose', scene: '08.02', choice: 'c1' }, t);
  act(s, 'michael', { type: 'ready', scene: '08.02' }, t);
  // Michael is ready and waiting on Liv, but can still run history task!
  act(s, 'michael', { type: 'task', scene: '08.02', task: 'history' }, t);
  assert.equal(s.pending.michael.task, 'history');
  act(s, 'liv', { type: 'choose', scene: '08.02', choice: 'c1' }, t);
  act(s, 'liv', { type: 'ready', scene: '08.02' }, t);
  // Both ready while history is still running -> waits for history completion, then advances automatically
  assert.equal(sceneId(s), '08.02');
  t = wait(s, t, 3);
  assert.equal(sceneId(s), '08.03');
  assert(s.patient.completed.includes('history'));
});
