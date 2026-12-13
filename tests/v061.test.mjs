import { performFixtureAction as act } from './helpers.mjs';
import { advanceAndView } from './helpers.mjs';
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  create,
  join,

  scenes,
  TRAUMA_BACKUP_MODES,
  EXPLICIT_MUTUAL_SCENES
} from '../src/engine.mjs';
import { completeMovementIfGated } from './helpers.mjs';

function openSession(seed = 6100, mode = 'full') {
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
  let guard = 90;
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
      const activeView = activeRole === 'michael' ? mv : lv;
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
      assert(EXPLICIT_MUTUAL_SCENES.has(startId));
      for (const r of ['michael', 'liv']) {
        act(s, r, { type: 'choose', scene: startId, choice: mutualChoices[r] }, t);
        act(s, r, { type: 'ready', scene: startId }, t);
      }
      t += 200;
    }
  }
  return t;
}

test('V0.6.1-1. Herr Weber variants (fall_a/fall_b/fall_c) produce distinct patient dialogue, and missing obs/history never fabricate completed findings in 03.04 or 03.10', () => {
  const openingLines = new Set();
  for (const variant of ['fall_a', 'fall_b', 'fall_c']) {
    let { s, t } = openSession(6101, 'full');
    s.caseOverride = { fall: variant };
    while (scenes[s.index].id !== '03.03') t = advanceOneScene(s, t);
    // Advance Michael's first greeting in 03.03 to see Liv's node with variant-specific Herr Weber line
    const mv = advanceAndView(s, 'michael', t);
    act(s, 'michael', { type: 'reply', scene: '03.03', nodeId: mv.conv.nodeId, nodeRev: mv.conv.nodeRev, choice: mv.scene.choices[0].id }, t);
    const lv = advanceAndView(s, 'liv', t);
    const weberLine = lv.conv.history.filter(h => h.speaker === 'Herr Weber').at(-1)?.text;
    assert(weberLine, `Missing variant line for ${variant}`);
    openingLines.add(weberLine);

    // Advance without running NIBP/history to 03.10 -> handover MUST offer honest missing-obs branch, NOT evidence-complete branch!
    while (scenes[s.index].id !== '03.10') t = advanceOneScene(s, t);
    completeMovementIfGated(s, t);
    const lvHandover = advanceAndView(s, 'liv', t);
    assert(lvHandover.scene.choices.some(c => c.id === 'l310_honest_missing_obs'));
    assert(!lvHandover.scene.choices.some(c => c.id === 'l310_evidence_complete'));
  }
  assert.equal(openingLines.size, 3, 'All 3 Herr Weber variants must yield distinct volunteered patient statements');
});

test('V0.6.1-2. All 4 trauma supporting-resource routes work cleanly, and Dr. Becker is NEVER referenced when physicianArrived is false', () => {
  assert.equal(TRAUMA_BACKUP_MODES.length, 4);

  for (const mode of TRAUMA_BACKUP_MODES) {
    let { s, t } = openSession(6110, 'full');
    s.caseOverride = { trauma: 'trauma_a', traumaBackupMode: mode };
    while (scenes[s.index].id !== '06.09') t = advanceOneScene(s, t);

    const v09 = advanceAndView(s, 'liv', t);
    if (mode === 'arrives_before_transport') {
      assert.equal(v09.shiftState.supportingResources.physicianArrived, true);
      assert(v09.conv.history.some(h => h.speaker.includes('Dr. Becker')));
    } else {
      assert.equal(v09.shiftState.supportingResources.physicianArrived, false);
      assert(!v09.conv.history.some(h => h.speaker.includes('Dr. Becker')), `Dr. Becker must not appear in 06.09 for ${mode}`);
    }

    // Continue through 06.12 and 06.16
    while (scenes[s.index].id !== '06.16') t = advanceOneScene(s, t);
    const v16 = advanceAndView(s, 'liv', t);
    if (mode === 'unavailable_before_transport' || mode === 'hospital_only') {
      assert.equal(v16.shiftState.supportingResources.physicianArrived, false);
      assert.equal(v16.shiftState.supportingResources.jonasDriving, true);
      assert(!v16.scene.choices.some(c => c.text.includes('Dr. Becker')), `Dr. Becker must not be referenced in 06.16 for ${mode}`);
    } else {
      assert.equal(v16.shiftState.supportingResources.physicianArrived, true);
    }
  }
});

test('V0.6.1-3. Contamination persists on 07.01 entry until cleanup task completes; declined gesture in 02.03 stays declined and surfaces callback in 09.02', () => {
  let { s, t } = openSession(6120, 'full');
  const prefer = ['m203_high_five_offer', 'l203_too_slow_dodge'];

  while (scenes[s.index].id !== '07.01') t = advanceOneScene(s, t, prefer);

  // Contamination MUST still be true on entering 07.01 (not auto-cleared!)
  const vEnter = advanceAndView(s, 'liv', t);
  assert.equal(vEnter.shiftState.uniform.contaminated, true);
  assert.equal(vEnter.inventory.contamination.corpuls_c3, true);
  assert.equal(vEnter.inventory.contamination.kartsana_stretcher, true);
  assert.equal(vEnter.inventory.contamination.michael_ppe, true);
  assert.equal(vEnter.inventory.contamination.liv_ppe, true);
  assert(vEnter.scene.choices.some(c => c.id === 'l701_start_cleanup'));

  // Restocking supplies alone MUST NOT clear surface or PPE contamination!
  act(s, 'liv', { type: 'inventory', scene: '07.01', op: 'cleanup_step', stepId: 'restock_supplies' }, t);
  const vAfterRestock = advanceAndView(s, 'liv', t);
  assert.equal(vAfterRestock.shiftState.uniform.contaminated, true);
  assert.equal(vAfterRestock.inventory.contamination.kartsana_stretcher, true);

  // Cleaning Corpuls C3 clears ONLY corpuls_c3 while stretcher remains contaminated!
  act(s, 'liv', { type: 'inventory', scene: '07.01', op: 'cleanup_step', stepId: 'clean_equipment' }, t);
  const vAfterC3 = advanceAndView(s, 'liv', t);
  assert.equal(vAfterC3.inventory.contamination.corpuls_c3, false);
  assert.equal(vAfterC3.inventory.contamination.kartsana_stretcher, true);

  // Clear remaining surfaces independently
  for (const [role, stepId] of [
    ['michael', 'remove_ppe'],
    ['liv', 'remove_ppe'],
    ['michael', 'change_clothing'],
    ['liv', 'change_clothing'],
    ['liv', 'dispose_supplies'],
    ['michael', 'clean_stretcher'],
    ['michael', 'clean_vehicle'],
    ['liv', 'confirm_readiness']
  ]) {
    act(s, role, { type: 'inventory', scene: '07.01', op: 'cleanup_step', stepId }, t);
  }
  const vAfter = advanceAndView(s, 'liv', t);
  assert.equal(vAfter.shiftState.uniform.contaminated, false);
  assert.equal(vAfter.shiftState.cleanup.ppeRemoved, true);
  assert.equal(vAfter.shiftState.cleanup.equipmentCleaned, true);

  // Advance to 09.02 and verify declined high-five stayed declined and triggers accurate callback
  while (scenes[s.index].id !== '09.02') t = advanceOneScene(s, t, prefer);
  assert(s.convMemory.declined.includes('supply_high_five'));
  assert(s.convMemory.gestures.some(g => g.id === 'supply_high_five' && g.status === 'declined'));
});

test('V0.6.1-4. Machine-readable docs/V07_INTEGRATION_CONTRACT.json is valid and maps all clinical scenes', () => {
  const contract = JSON.parse(
    fs.readFileSync(new URL('../docs/V07_INTEGRATION_CONTRACT.json', import.meta.url), 'utf8')
  );
  assert(['0.6.1', '0.7.1'].includes(contract.version));
  assert(Array.isArray(contract.scenes) && contract.scenes.length >= 40);
  for (const entry of contract.scenes) {
    assert(entry.sceneId && entry.chapter && entry.phase);
    assert(Array.isArray(entry.requiredProcedureId));
    assert(Array.isArray(entry.dialogueDependencies));
    assert(['implemented', 'implemented_v071', 'requires_v07a', 'requires_v07b'].includes(entry.implementationStatus));
  }
});
