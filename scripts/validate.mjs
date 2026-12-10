import fs from 'node:fs';
import assert from 'node:assert/strict';
import { chapters, scenes, cases, taskNames } from '../src/engine.mjs';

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

  if (s.turnFirst) {
    assert(['michael', 'liv'].includes(s.turnFirst), `Invalid turnFirst in ${s.id}`);
    const responder = s.turnFirst === 'michael' ? 'liv' : 'michael';
    const firstEvents = new Set(s.choices[s.turnFirst].map(c => c.event).filter(Boolean));
    for (const ev of firstEvents) {
      const rendered = s.choices[responder].map(c => c.replies?.[ev] ?? c.text);
      assert.equal(
        new Set(rendered).size,
        rendered.length,
        `Duplicate conditional reply text in ${s.id} (${responder}) for event "${ev}"`
      );
    }
  }

  for (const t of s.tasks || []) {
    assert(taskNames[t], `Bad task ${t} in ${s.id}`);
  }
  if (s.caseStart) assert(cases[s.caseStart], `Bad caseStart ${s.caseStart} in ${s.id}`);
}

const ch8Overlap = scenes.filter(s => s.id >= '08.03' && s.id <= '08.08');
assert.equal(ch8Overlap.length, 6, 'Chapter 8 must have 6 overlap beats (08.03-08.08)');
assert(ch8Overlap.every(s => Boolean(s.turnFirst)), '08.03-08.08 must use explicit turn resolution');
assert(new Set(ch8Overlap.map(s => s.turnFirst)).size === 2, 'Chapter 8 beats must vary initiators across both roles');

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

console.log('PASS: 72 main scenes, 3 epilogue scenes, 10 case variants, 115 unique reference IDs; all scene links, conditional replies, formulary rules and media checks valid.');
