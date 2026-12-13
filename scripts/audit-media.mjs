import fs from 'node:fs';
import assert from 'node:assert/strict';
import { scenes, conversationRegistry, PROCEDURE_CATALOG, taskSpecs, RETIRED_PHYSICAL_TASKS, CLEANUP_PROCEDURES } from '../src/engine.mjs';
import { INCIDENT_ROUTES } from '../src/incident_routes.mjs';
import { resolveSceneAsset, usesSceneStaging } from '../public/scene_media.mjs';
import { procedureInteraction } from '../public/interaction_rules.mjs';

const root = new URL('../', import.meta.url);
const check = process.argv.includes('--check');
const read = name => JSON.parse(fs.readFileSync(new URL(name, root), 'utf8'));
const manifest = new Map(read('content/asset_manifest.json').map(asset => [asset.ID, asset]));
const media = read('public/media.json');
function output(name, value) {
  const contents = typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n';
  const url = new URL(name, root);
  if (check) assert.equal(fs.readFileSync(url, 'utf8').replaceAll('\r\n', '\n'), contents, `Regenerate ${name}`);
  else { fs.mkdirSync(new URL('.', url), { recursive: true }); fs.writeFileSync(url, contents); }
}
function imageFile(id) {
  const asset = manifest.get(id);
  if (!asset || !(/^[A-F]\d\d$/.test(id) || ['X01','X02','X03','X04','X05','X06','X07'].includes(id))) return '';
  const reference = 'public/references/' + asset.RelativePath.replaceAll('\\', '/');
  if (fs.existsSync(new URL(reference, root))) return reference;
  const preview = `public/preview/${id}.webp`;
  return fs.existsSync(new URL(preview, root)) ? preview : '';
}
function videoFile(url) {
  if (!url || /^https?:/.test(url) || url.includes('..')) return '';
  const name = 'public/' + url.replace(/^\//, '');
  return fs.existsSync(new URL(name, root)) ? name : '';
}
const inventory = scenes.map(base => {
  const authored = conversationRegistry[base.id];
  const scene = { ...base, ...(authored ?? {}), id: base.id };
  const asset = resolveSceneAsset({ scene });
  const file = imageFile(asset);
  const staging = usesSceneStaging({ scene });
  return { sceneId: base.id, title: scene.title ?? base.title ?? '', location: scene.location?.name ?? 'Mutual decision',
    assignedImage: asset, imageFile: file || null, hasImageFile: Boolean(file), displayedBase: staging ? 'Original canvas staging (temporary)' : file ? 'Approved reference still (placeholder)' : 'Missing media fallback',
    hasDisplayedStill: Boolean(file) && !staging, videoConfigured: media[base.id]?.loop ?? null, videoFile: videoFile(media[base.id]?.loop) || null,
    conditionalMedia: ['03.07','06.11','08.04'].includes(base.id) ? 'B08 at ambulance rear / loaded; scene staging for loss routes' : /^(03|06|08)\./.test(base.id) ? 'Incident loss and receiving-bay routes use temporary scene staging' : 'Severe-outcome reflection can select temporary scene staging',
    finalProductionImage: 'Not approved', finalProductionVideo: 'Missing' };
});
assert.equal(inventory.length, 75);
const missing = inventory.filter(scene => !scene.hasImageFile);
const staged = inventory.filter(scene => !scene.hasDisplayedStill);
const quote = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
output('docs/audits/SCENE_MEDIA_INVENTORY.csv', [Object.keys(inventory[0]), ...inventory.map(scene => Object.values(scene))].map(row => row.map(quote).join(',')).join('\n') + '\n');

// Each entry is an event slot, not a unique required clip. States and case identities
// may share footage only when their on-screen physical and equipment state matches.
const slots = [];
function slot(id, scope, event, detail) {
  slots.push({ id, scope, event, detail, status: 'planned_missing', runtimeBinding: event === 'idle' && scope.startsWith('scene:') ? 'public/media.json[sceneId].loop' : 'Event playback integration pending',
    constraints: ['Respect authoritative patient location, equipment, crew role and outcome', 'No patient change or task completion caused by video playback', 'Pause and reduced-motion fallback required', 'No synthetic character voices', 'Clinical actions require qualified review before production'] });
}
for (const scene of inventory) for (const event of ['entry','idle','exit']) slot(`scene-${scene.sceneId}-${event}`, `scene:${scene.sceneId}`, event, `${scene.location}: ${event === 'idle' ? 'seamless dialogue / action background, readable captions' : 'continuous physical transition'}`);
const procedures = {
  ecg_placement: PROCEDURE_CATALOG.ecg_placement.requiredRegions.map(region => ['place_region', { region }]).concat([['remove_region', {}], ['confirm_connection', {}]]),
  spo2_nibp_setup: PROCEDURE_CATALOG.spo2_nibp_setup.requiredRegions.map(region => ['place_region', { region }]).concat([['confirm_connection', {}]]),
  physical_assessment: PROCEDURE_CATALOG.physical_assessment.requiredRegions.map(region => ['inspect_region', { region }]).concat([['complete_assessment', {}]]),
  med_preparation: ['select_agent','draw_syringe','label_item','verify','administer'].map(action => [action, {}]),
  bleeding_control: ['pressure','dress'].map(stage => ['treat_site', { stage }]),
  oxygen_ventilator_setup: [['attach_mask', {}], ['set_flow', {}]],
  patient_movement: ['deploy','verify','rails_belts', ...['landing','stairs','courtyard_exit','ambulance_rear'].map(stage => ['move_route', { stage }]), 'dock','prepare_unload','unload','move_to_receiving','transfer_to_staff'].map(step => Array.isArray(step) ? step : [step, {}]),
  decon_cleanup: Object.keys(CLEANUP_PROCEDURES).map(stepId => ['cleanup_step', { stepId }]),
  equipment_inspection: PROCEDURE_CATALOG.equipment_inspection.requiredChecks.map(item => ['inspect_item', { item }]).concat([['confirm_inspection', {}]]),
  patient_positioning: PROCEDURE_CATALOG.patient_positioning.positions.map(position => ['set_position', { position }])
};
assert.deepEqual(Object.keys(procedures).sort(), Object.keys(PROCEDURE_CATALOG).sort());
const procedureAudit = Object.entries(procedures).map(([id, steps]) => ({ id, label: PROCEDURE_CATALOG[id].label,
  steps: steps.map(([action, payload]) => {
    const interaction = procedureInteraction(id, action, payload);
    const event = [action, ...Object.values(payload)].join('-');
    for (const phase of ['ready','working','success','retry']) slot(`procedure-${id}-${event}-${phase}`, `procedure:${id}`, `${event}:${phase}`, `${PROCEDURE_CATALOG[id].label}: ${event}; ${phase}. Select actual case, wound site, posture and device state.`);
    return { action, payload, interaction: interaction?.mode ?? 'deliberate click / clinical choice', simulatedGameOnly: true };
  }) }));
for (const [id, spec] of Object.entries(taskSpecs)) {
  if (RETIRED_PHYSICAL_TASKS[id]) continue;
  slot(`task-${id}`, `task:${id}`, 'working/result', spec.label ?? spec.name ?? id);
}
for (const device of ['corpuls_c3','accuvac','medumat','oxygen_unit','stair_chair','kartsana_stretcher']) for (const event of ['operate','state_changed','blocked']) slot(`device-${device}-${event}`, `device:${device}`, event, 'Match exact authoritative configuration; device operation alone does not establish a completed clinical procedure.');
for (const [kind, route] of Object.entries(INCIDENT_ROUTES)) for (const event of ['normal_transport','unstable_transport','loss_before_loading','loss_in_transit','loss_at_bay','alternative_closure','arrival','prepare_unload','cooperative_unload','receiving_area','staff_transfer','handover','cleanup','reflection']) slot(`route-${kind}-${event}`, `incident:${kind}`, event, `${route.hospital}: outcome-dependent physical continuity. Fictional outcomes pending qualified clinical review.`);
for (const event of ['welcome','lobby','pause','reconnect','ending','review','replay']) slot(`flow-${event}`, 'game_flow', event, 'Continuous optional background footage, no involuntary progress while disconnected or paused.');
assert.equal(new Set(slots.map(entry => entry.id)).size, slots.length);
output('docs/production/full-motion-coverage.json', { schemaVersion: 1, status: 'planning_only_no_media_generated', sceneCount: inventory.length, actualSceneVideos: inventory.filter(scene => scene.videoFile).length, slotCount: slots.length, note: 'Coverage slots are not a shot count, budget or completed video assets. Existing 48-group proposal is preserved; this expands coverage to every scene, task and route. Only scene loops currently have playback bindings; task and event playback still needs integration after reviewed clips exist.', slots });
output('docs/audits/MEDICAL_INTERACTION_INVENTORY.json', { procedures: procedureAudit,
  timedActions: Object.entries(taskSpecs).map(([id, spec]) => ({ id, label: spec.label ?? spec.name ?? id, mode: RETIRED_PHYSICAL_TASKS[id] ? 'retired: ' + RETIRED_PHYSICAL_TASKS[id] : 'contextual click with server-timed result', availableScenes: scenes.filter(scene => (conversationRegistry[scene.id]?.tasks ?? scene.tasks ?? []).includes(id)).map(scene => scene.id) })),
  directDeviceControls: 'Suction, ventilator, oxygen, chair and monitor controls remain deliberate buttons/selectors. Cooperative patient movement must use the movement procedure. These direct configuration controls do not yet have object-specific motor minigames.',
  limitations: ['Object-specific illustrated interactions are implemented; final cinematic task footage remains outstanding', 'Existing checkpoints retain their tokens and use compatible versioned object geometry', 'Decision, record and enquiry controls intentionally remain readable choices', 'Motor task proof validates nonce, server elapsed time and completion bounds, not an anti-cheat pointer trace', 'Clinical content is fictional and unvalidated'] });
output('docs/audits/MEDICAL_TASK_AUDIT.md', `# Medical task and information audit

Audited all **10 procedure types**, all **${Object.keys(taskSpecs).length} task definitions**, direct device controls and monitor / chart surfaces. Existing task IDs, fictional agents, treatment limits, observations and detailed records are retained. New browser-started procedures use motor interactions; saved procedures retain their existing controls for checkpoint compatibility. Retired task endpoints remain retired and their replacements are listed below.

## Procedures and current inputs

| Procedure | Physical interactions | Decisions and records retained |
| --- | --- | --- |
${procedureAudit.map(proc => `| ${proc.label} | ${[...new Set(proc.steps.map(step => step.interaction).filter(mode => !mode.startsWith('deliberate')))].join(', ')} | ${proc.steps.map(step => [step.action, ...Object.values(step.payload)].join(':')).join('; ')} |`).join('\n')}

**drag**: position a connector with a held pointer, or arrow keys and Enter. **hold**: release inside the green band; Space is equivalent. **steady**: hold a pointer inside the moving guide, or hold Enter and adjust with arrow keys. **trace**: follow four marked points with a held pointer or number keys. **sequence**: engage four catches in order using clicks or number keys. **repeat**: eight separate clicks or Space presses; keyboard auto-repeat does not count. These are fictional game controls, not instruction in clinical technique.

Each interaction has visible instructions, progress, retry and task recovery. A failed attempt records no completed clinical step. The server checks the current procedure revision, actor, attempt token, elapsed simulation time and completion bounds, followed by the existing supplies, role, patient identity and step-order checks. Crew attempts have separate tokens so one player's action cannot replace the other's. The proof is not an anti-cheat recording of actual pointer motion.

## Every task definition

| Task ID | Task | Current interaction |
| --- | --- | --- |
${Object.entries(taskSpecs).map(([id, spec]) => `| \`${id}\` | ${spec.label} | ${RETIRED_PHYSICAL_TASKS[id] ? 'Retired endpoint; use ' + RETIRED_PHYSICAL_TASKS[id] : 'Contextual click; server-timed result (' + spec.duration + ' s)'} |`).join('\n')}

Clinical enquiries, observation cycles, radio, signing, sharing findings and reviewing a plan remain deliberate selections with timed results. Adding a dexterity test to deciding what to ask or reading a chart would obscure those decisions. Physical procedure steps now provide the motor variation. The standalone \`exam_perfusion\` task remains a timed check; the region-based examination provides the steady-hand interaction.

## Direct devices

| Device | Controls retained | Interaction limit |
| --- | --- | --- |
| Corpuls C3 | ECG / SpO₂ / RR / NIBP, MAP, PI, waveforms, measurement age, manual pressure cycle, automatic intervals, alarm controls, trend history, sensor setup links | Buttons / selectors; sensor fitting uses the procedure game |
| ACCUVAC | Power, catheter connection, vacuum level, active / stop, canister state | Buttons; no object-specific suction minigame |
| MEDUMAT | Power, mode, rate, volume, connection and current configuration | Buttons / selectors; no object-specific ventilator minigame |
| Oxygen | Mask, fictional flow preset, cylinder state | Direct controls retained; setup procedure adds drag / steady inputs |
| Stair chair | Deploy, two distinct crew confirmations, stow | Buttons; cannot establish a two-person carry with one confirmation |
| Stretcher | Deploy, rails, belts, docking where permitted; patient handling routed through cooperative procedure | Movement procedure includes drag, sequence, steady control and partner hold |

Device configuration is recorded as configuration. It does not imply a complete intervention or whole clinical record. Direct device controls still need bespoke equipment animation and richer object controls if they are to match the eventual video-led production. That work is **not complete**.

## Information and playability retained

- Compact care monitor: HR, SpO₂, RR, NIBP and observation age. Direct Expand access restores the full monitor.
- Full monitor: MAP, perfusion index, three schematic traces, trends, sensor states, alarm controls and manual / automatic NIBP. Unattached sensors remain OFF rather than inventing readings.
- Patient chart: obtained history, region findings, timestamped observations, interventions and recorded provenance. Unknown facts stay unknown.
- Treatment: fictional protocol reference, agent / amount / route choices, contraindication record, pressure age, supply checks, preparation, label, independent verification, Liv's authorisation and eligibility reason.
- Inventory: compartment contents and quantities, retrieval time, equipment location, supply transfers and cleanup state.
- Movement: landing / stairs or courtyard route, ambulance rear, docking, receiving-bay preparation, cooperative unloading, movement into receiving and staff transfer. The patient's location changes only after the corresponding action.
- Accessibility: keyboard alternatives, readable controls, hints, shared pause, working reading speeds, manual caption continuation and reduced motion.

The [machine-readable inventory](MEDICAL_INTERACTION_INVENTORY.json) lists every procedure step and each task's authored scene availability. The [scene media inventory](SCENE_MEDIA_AUDIT.md) and [motion coverage plan](../production/full-motion-coverage.json) include ready / working / success / retry slots for all listed procedure steps. Current interactions use purpose-built patient and equipment illustrations with versioned object targets; final cinematic footage and clinical review remain outstanding.
`);
output('docs/audits/SCENE_MEDIA_AUDIT.md', `# Complete scene media inventory

Generated from the same scene selection helpers used by the renderer. Reproduce with \`node scripts/audit-media.mjs\`; verify with \`--check\`.

All **75 scenes** checked against the actual served reference / preview files: **${inventory.length - missing.length} have an assigned image file; ${missing.length} have no assigned image file; ${inventory.filter(scene => scene.videoFile).length} have a playable scene video**. These are reference placeholders, not final approved scene art. Canvas staging is counted separately and is not an image or video asset.

Missing image files: **${missing.map(scene => scene.sceneId).join(', ')}**.

Currently staged rather than displaying a still in the base route: **${staged.map(scene => scene.sceneId).join(', ')}**. Some have a reference file assigned, but staging replaces it to avoid incompatible expressions or locations. Receiving, unstable and loss routes can also override base artwork. \`B08\` is used at the ambulance rear after actual movement; \`01.05\` uses cab reference \`B09\`.

| Scene | Location / scene | Image file? | Assigned reference | Base display | Video file? |
| --- | --- | --- | --- | --- | --- |
${inventory.map(scene => `| ${scene.sceneId} | ${scene.location.replaceAll('|', '/')} | ${scene.hasImageFile ? 'Yes' : '**No**'} | ${scene.assignedImage ?? 'None'} | ${scene.displayedBase} | ${scene.videoFile ? 'Yes' : 'No'} |`).join('\n')}

The [CSV](SCENE_MEDIA_INVENTORY.csv) includes paths and conditional notes. The [full-motion plan](../production/full-motion-coverage.json) contains **${slots.length} event slots** covering all scene entries, loops and exits, each procedure step (ready / working / success / retry), timed actions, device changes, all three incident routes and start-to-finish game flow. Slots may reuse compatible footage; they are not a promise of ${slots.length} unique videos. No videos were generated, purchased or deployed. Task-event playback integration remains pending reviewed footage. Preserve overlays and responsive controls while footage plays; never make a clinical effect depend on video completion.
`);
console.log(`Media audit: ${inventory.length} scenes; ${inventory.length - missing.length} assigned image files; ${missing.length} missing images; ${inventory.filter(scene => scene.videoFile).length} scene videos; ${slots.length} motion coverage slots.`);
