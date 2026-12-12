import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scenes, cases, conversationRegistry, EXPLICIT_MUTUAL_SCENES, PROCEDURE_CATALOG, RETIRED_PHYSICAL_TASKS } from '../src/engine.mjs';
import { INCIDENT_ROUTES, lossAftermath, lossClosure, receivingBay, unstableTransport } from '../src/incident_routes.mjs';
import { CONTAMINATION_SURFACES, CLEANUP_PROCEDURES } from '../src/inventory.mjs';

const file = path => new URL('../' + path, import.meta.url);
const read = path => JSON.parse(fs.readFileSync(file(path), 'utf8'));
const catalogue = read('content/asset_manifest.json');
const canonical = new Map(catalogue.map(ref => [ref.ID, ref]));
const runtime = read('public/media.json');
const check = process.argv.includes('--check');
const directory = 'docs/production/';
if (!check) fs.mkdirSync(file(directory), { recursive: true });

function write(path, value) {
  const output = typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n';
  if (check) assert.equal(fs.readFileSync(file(path), 'utf8').replaceAll('\r\n', '\n'), output, `Regenerate ${path}`);
  else fs.writeFileSync(file(path), output);
}

const unique = items => [...new Set(items.filter(Boolean))];
const prohibited = id => /Alternates_Restricted|Night_Variants_Restricted/.test(canonical.get(id)?.RelativePath ?? '') || ['X05', 'X06'].includes(id);
const crew = ['Michael', 'Liv'];
const crewRef = 'JOINT_Scale_01_Professional_Uniform';
const geometry = 'FAHRTEC_INTERIOR_REVIEWED';
const noPreview = 'Neutral location staging with existing public dialogue, action and monitor overlays';
const variants = kind => cases[kind]?.map(c => c.id) ?? [];
const sceneById = new Map(scenes.map(scene => [scene.id, scene]));
const routeKind = id => ({ '03': 'fall', '06': 'trauma', '08': 'evening' })[id.slice(0, 2)];
const inPatientContact = id => id >= ({ fall: '03.02', trauma: '06.02', evening: '08.03' })[routeKind(id)];
const photos = [];
const videos = [];

const knowledge = {
  ecg_placement: ['ECG electrodes and Corpuls C3', 'REVIEWED_Corpuls_C3', 'crew fits the game’s schematic electrodes and confirms the cable connection'],
  spo2_nibp_setup: ['SpO₂ clip, cuff, hose and Corpuls C3', 'C05', 'crew fits the game sensors and confirms connection'],
  physical_assessment: ['gloves and assessment chart', 'JOINT_PPE_01_Clinical_Configurations', 'crew observes the selected region and records the finding'],
  med_preparation: ['PAX circulation bag and fictional-labelled equipment', 'REVIEWED_PAX_Circulation', 'crew prepares labelled kit, partner verifies the label, and Liv authorises the completed preparation'],
  bleeding_control: ['trauma pouch and covered dressings', 'C11', 'crew checks and secures a covered dressing at one selected site'],
  oxygen_ventilator_setup: ['oxygen equipment, MEDUMAT and ACCUVAC when selected', 'C08', 'crew sets up the selected schematic device'],
  decon_cleanup: ['wipes, used PPE, spare uniform and supply kit', 'E11', 'crew cleans the selected marked surface or replaces used stock'],
  equipment_inspection: ['C3, PAX circulation bag, oxygen and PPE', 'E05', 'crew checks readiness at the parked rig'],
  patient_positioning: ['patient support and blanket', 'JOINT_PPE_01_Clinical_Configurations', 'crew supports the selected scripted position with game feedback']
};

const procedureScenes = {
  ecg_placement: ['03.04', '06.06', '08.03'],
  spo2_nibp_setup: ['03.04', '06.06', '08.03'],
  physical_assessment: ['03.04', '06.03', '08.03'],
  med_preparation: ['08.04', '08.09'],
  bleeding_control: ['06.04', '06.07', '06.08'],
  oxygen_ventilator_setup: ['02.05', '06.08', '08.04'],
  decon_cleanup: ['04.02', '07.01', '09.01'],
  equipment_inspection: ['02.01', '02.03', '02.05'],
  patient_positioning: ['03.07', '06.10', '08.04']
};

function wardrobe(id) {
  if (id.startsWith('10.') || id === '09.03' || id === '09.04') return 'Off-duty staging after operational duties';
  if (id >= '05.04' && id <= '05.08') return 'Jackets open and Liv hair loose in parked rig';
  if (id >= '06.03' && id <= '06.11') return 'Operational uniform and trauma PPE';
  if (id >= '06.12' && id <= '07.04') return 'Read persisted PPE and uniform contamination flags before choosing clean or soiled layers';
  return 'Approved clean operational uniform and secured hair, subject to persisted contamination flags';
}

function specFor(scene) {
  return conversationRegistry[scene.id];
}

function sceneMeta(id) {
  const scene = sceneById.get(id);
  const spec = specFor(scene);
  const kind = routeKind(id);
  const patientVisible = inPatientContact(id);
  const location = spec?.location;
  const opening = Object.values(spec?.nodes ?? {}).flatMap(n => n.opening ?? []);
  const speakers = opening.map(line => line.speaker).filter(s => !['Narrator', 'Corpuls C3'].includes(s));
  const driving = Boolean(location?.moving);
  const code = (spec?.phase ?? '').toLowerCase();
  const categories = spec?.location?.id ?? '';
  const inRig = location?.inVehicle || /^(rtw_|drk_cab)/.test(categories);
  const cab = /cab|response/.test(categories);
  const light = id >= '08.01' ? 'Evening / night practicals keyed to scene' : 'Afternoon / dusk practicals keyed to scene';
  return {
    environment: location?.name ?? (id === '10.02' ? 'Station crew room' : id === '09.04' ? 'Station exit' : 'Rear compartment at parked break/support staging'),
    locationId: location?.id ?? 'explicit_mutual_decision',
    timeOfDay: scene.clock,
    lighting: light,
    weather: id.startsWith('08.') ? 'Wet evening continuity where visible' : 'Preserve local continuity. Weather unspecified unless established in scene.',
    charactersPresent: unique([...crew, ...(patientVisible ? [{ fall: 'Herr Weber', trauma: 'Trauma patient', evening: 'Herr Lindner' }[kind]] : [])]),
    dialogueVoicesInTextOnly: unique(speakers),
    patientVariant: patientVisible ? variants(kind) : [],
    patientAppearanceState: patientVisible ? 'Match approved identity and authoritative response, sensor, position and location states for the selected event' : 'No active patient in frame',
    clothing: wardrobe(id),
    ppe: patientVisible ? 'Use attire and gloves shown by the selected scene state. Trauma uses established protective configuration.' : 'Operational PPE only where the scene calls for it',
    contamination: kind === 'trauma' || id.startsWith('07.') ? 'Select clean or non-graphic soiling from recorded scene and persistent surface flags' : 'Use actual surface flags; avoid rendering an unsupported cleaning or contamination change',
    equipmentConfiguration: [...(spec?.tasks ?? scene.tasks ?? [])].map(task => RETIRED_PHYSICAL_TASKS[task] ?? task),
    vehicleConfiguration: inRig || driving ? { id: 'F-RK 9202', moving: driving, compartment: cab ? 'cab' : 'rear', driverRole: location?.driverRole ?? null } : null,
    cameraPosition: inRig ? (cab ? 'Forward seat-level, inboard of the passenger seat' : 'Rear threshold looking forward, remote fixed camera') : 'At the room or area entrance, clear of the crew working path',
    cameraAngle: inRig ? (cab ? 'Wide oblique across the seats and windscreen' : 'Longitudinal wide with both seat positions and the aisle legible') : 'Eye-level three-quarter establishing composition',
    gameplayPurpose: scene.description || scene.title,
    interactionRequirements: { conversation: spec ? code : 'Explicit two-player consent', contextualControls: unique([...(spec?.tasks ?? scene.tasks ?? [])].map(task => RETIRED_PHYSICAL_TASKS[task] ?? task)) },
    mediaFallback: scene.asset && !prohibited(scene.asset) && !['X05', 'X06'].includes(scene.asset) ? { type: 'existing_still', assetId: scene.asset, alternate: noPreview } : { type: 'neutral_staging', description: noPreview }
  };
}

function image(id, scenes, details) {
  assert(scenes.length && !photos.some(asset => asset.assetId === id), id);
  const primary = sceneMeta(scenes[0]);
  const {
    canonicalReferences = [], dependencies = [], priority = 'essential', intendedAction,
    startState, endState, ...overrides
  } = details;
  const referenceIds = unique(canonicalReferences);
  for (const ref of referenceIds) assert(canonical.has(ref) && !prohibited(ref), ref);
  assert(referenceIds.length <= 5, id);
  const entry = {
    assetId: id, chapterIds: unique(scenes.map(s => s.slice(0, 2))), sceneIds: scenes,
    ...primary, ...overrides,
    sceneBindings: scenes.map(sceneId => {
      const setting = sceneMeta(sceneId);
      return {
        sceneId, locationId: setting.locationId, environment: overrides.environment ?? setting.environment,
        timeOfDay: setting.timeOfDay, weather: setting.weather, lighting: setting.lighting,
        patientVariant: overrides.patientVariant ?? setting.patientVariant,
        charactersPresent: overrides.charactersPresent ?? setting.charactersPresent,
        clothing: overrides.clothing ?? setting.clothing, ppe: setting.ppe, contamination: setting.contamination
      };
    }),
    intendedAction, startState, endState,
    canonicalReferences: referenceIds,
    reusableAlternatives: [primary.mediaFallback],
    imageRequirements: {
      description: details.description ?? `${intendedAction}. Place the camera ${(overrides.cameraPosition ?? primary.cameraPosition).toLowerCase()} in ${overrides.environment ?? primary.environment}. Use ${(overrides.cameraAngle ?? primary.cameraAngle).toLowerCase()} and ${primary.lighting.toLowerCase()}. Keep the UI and caption safe areas visually quiet.`,
      continuity: ['Match approved identity, scale, clothing, hair and PPE state', 'Match selected variant, equipment, patient location and documented contamination', 'Crew remain individually restrained when the vehicle is moving'],
      negativeContinuity: ['No mirrored livery or cabin geometry', 'No graphic wounds, intimacy, printed records, active sensors or patient transfers invented from dialogue', 'No synthetic voices or human-readable clinical instructions', 'No captions or numerical telemetry baked into image'],
      output: { format: 'PNG', aspectRatio: '16:9', colourSpace: 'sRGB', minWidth: 1920, minHeight: 1080 }
    },
    priority, dependencies, implementationStatus: 'missing_production_asset', approvalStatus: 'pending_manifest_review'
  };
  photos.push(entry);
  return entry;
}

function motion(id, start, end, seconds, overrides = {}) {
  const source = photos.find(asset => asset.assetId === start);
  assert(source && photos.some(asset => asset.assetId === end), id);
  const { priority = source.priority, actionBeats = [], ...direction } = overrides;
  videos.push({
    ...source, assetId: id, priority, ...direction,
    imageRequirements: undefined,
    videoRequirements: {
      sourceImageApproval: 'Approve exact source frames before submitting this sequence',
      startingFrame: start, endingFrame: end,
      supportingReferences: source.canonicalReferences,
      durationSeconds: seconds,
      shots: [{ durationSeconds: seconds, cameraPosition: source.cameraPosition, cameraAngle: source.cameraAngle, action: direction.intendedAction ?? source.intendedAction }],
      internalCuts: [],
      actionBeats,
      cameraChanges: 'One continuous shot unless editorial review approves a cut. Record separate camera angles as separate approved source pairs.',
      characterBehaviour: 'Maintain assigned crew roles and positions throughout the action. Read responses from the current branch.',
      patientBehaviour: source.patientAppearanceState,
      equipmentContinuity: source.equipmentConfiguration,
      extractableShots: actionBeats.length ? actionBeats.map(beat => beat.action) : ['Clean starting hold', 'Clean ending hold'],
      transitionCompatibility: { opensAt: source.startState, resolvesAt: photos.find(asset => asset.assetId === end).endState, interruptible: true },
      output: { format: 'MP4', aspectRatio: '16:9', audio: 'none', nominalFrameRate: 30 }
    },
    dependencies: unique([start, end]),
    implementationStatus: 'missing_production_asset'
  });
}

const occupied = scenes.filter(scene => inPatientContact(scene.id));
const sceneAudit = [];
const imageForScene = new Map();
const videoForScene = new Map();
const sceneAliases = {
  '02.02': '02.01', '02.04': '02.03', '03.05': '03.04', '03.06': '03.04', '03.07': '03.04',
  '04.04': '04.03', '05.03': '05.02', '05.07': '05.04', '05.08': '05.04',
  '06.04': '06.03', '06.05': '06.03', '06.06': '06.03', '06.07': '06.03', '06.08': '06.03',
  '06.10': '06.09', '07.04': '07.03', '09.04': '09.03', '10.02': '10.01'
};

image('IMG-GEOMETRY-REAR', ['01.04', '02.01'], {
  purpose: 'Shared interior geometry plate', intendedAction: 'Lock the approved seat, wall, stretcher and door spacing for every rear-compartment angle',
  charactersPresent: [], canonicalReferences: ['B01', 'B02', 'F03', 'F04', geometry],
  startState: 'Empty parked vehicle with clear sight lines', endState: 'Approved clean rear geometry'
});
image('IMG-CREW-CLEAN', ['01.01'], {
  intendedAction: 'Match paired character scale and clean operational appearance in station light',
  canonicalReferences: [crewRef, 'CORR_Michael_M01_Clean_Ungloved', 'CORR_Liv_L01_Clean_Ungloved'],
  startState: 'Clean uniform identity reference', endState: 'Approved clean crew continuity'
});

for (const [kind, route] of Object.entries(INCIDENT_ROUTES)) {
  const contact = occupied.find(scene => routeKind(scene.id) === kind).id;
  const identity = {
    fall: 'Fictional Herr Weber, 74, ordinary home clothes and age-appropriate features, use one face across the fall variants',
    trauma: 'Fictional adult male trauma patient, about 30, baseline face, build and clothing held across variants. Establish identity without showing injury detail',
    evening: 'Fictional Markus Lindner, 46, ordinary apartment wear, hold the same face and proportions across all symptoms'
  }[kind];
  image(`IMG-PATIENT-${kind.toUpperCase()}`, [contact, route.handover], {
    intendedAction: identity, description: identity + '. Neutral eye-level identity frame with diffuse light and an unobstructed face.',
    charactersPresent: [sceneMeta(contact).charactersPresent.at(-1)], canonicalReferences: [],
    startState: 'Original fictional identity design', endState: 'Approved recurring patient identity'
  });
}

for (let index = 0; index < scenes.length; index++) {
  const scene = scenes[index];
  const { id } = scene;
  const kind = routeKind(id);
  const meta = sceneMeta(id);
  const status = meta.patientVariant.length ? 'Patient-contact scene with selected case and current physiological, sensor and location states' : 'Crew or dispatch scene before or between active cases';
  const newImage = `IMG-SCENE-${id}`;
  const assetId = sceneAliases[id] ? `IMG-SCENE-${sceneAliases[id]}` : newImage;
  imageForScene.set(id, assetId);
  if (assetId === newImage) {
    const inRear = meta.vehicleConfiguration?.compartment === 'rear';
    const cab = meta.vehicleConfiguration?.compartment === 'cab';
    const approvedSceneRef = meta.mediaFallback.assetId;
    const cameraRefs = cab ? ['B09', 'REVIEWED_Sprinter_VS30_Cab'] : inRear ? ['B01', geometry] : [];
    const refs = unique([approvedSceneRef, crewRef, ...cameraRefs, ...(kind === 'trauma' ? ['JOINT_PPE_01_Clinical_Configurations'] : [])]).slice(0, 5);
    image(assetId, [id, ...Object.keys(sceneAliases).filter(key => sceneAliases[key] === id)], {
      canonicalReferences: refs,
      dependencies: ['IMG-CREW-CLEAN', ...(inRear ? ['IMG-GEOMETRY-REAR'] : []), ...(meta.patientVariant.length ? [`IMG-PATIENT-${kind.toUpperCase()}`] : [])],
      priority: scene.chapter === '10' ? 'optional' : 'essential',
      clinicalState: status,
      intendedAction: scene.title + ' as staged in the live scene, holding on crew reaction or the actual workstation',
      startState: meta.environment + ' at entry with existing equipment and clothing state',
      endState: 'Same camera setup and physical state, with scene-specific action provided by the event assets'
    });
  }
  const incident = INCIDENT_ROUTES[kind];
  sceneAudit.push({
    sceneId: id, ...meta, clinicalState: status,
    cinematics: { baseImage: assetId, timeSafeFraming: 'Keep faces visible above subtitles and clear of right-side procedure controls' },
    possibleTransitions: {
      sequentialScene: scenes[index + 1]?.id ?? 'shift_complete',
      ...((id === '09.04' || id === '10.03') ? { optionalEnding: 'shift_complete' } : {}),
      ...(incident && meta.patientVariant.length ? { fictionalLoss: incident.handover } : {}),
      ...(incident?.loading === id ? { requiresLoadBeforeAdvancing: true } : {}),
      ...(incident?.handover === id ? { gates: ['hospital_arrival', 'prepare_unload', 'verify', 'unload', 'move_to_receiving', 'transfer_to_staff', 'clinical_handover'] } : {}),
      ...(id >= '08.05' && id <= '08.08' ? { urgentInterrupt: '08.09' } : {})
    }
  });
  if (meta.vehicleConfiguration?.moving && assetId === newImage) {
    const motionId = `VID-TRAVEL-${id}`;
    motion(motionId, assetId, assetId, 6, { priority: ({ '03.01': 'essential', '03.09': 'essential', '06.13': 'essential', '08.01': 'essential', '08.05': 'essential' })[id] ?? 'optional', intendedAction: 'Passing practical lights and road parallax, safely restrained crew in fixed positions. Match the route time, weather and current patient state.' });
    videoForScene.set(id, motionId);
  }
}

const movementIds = {};
for (const [kind, route] of Object.entries(INCIDENT_ROUTES)) {
  const prefix = kind.toUpperCase();
  const patient = `IMG-PATIENT-${prefix}`;
  const loadSource = imageForScene.get(route.loading);
  const transferSource = imageForScene.get(route.handover);
  const equipment = ['Kartsana TG1000', 'existing Corpuls configuration', 'safety rails and belts'];
  const assets = {};
  const shared = {
    patientVariant: variants(kind),
    clothing: wardrobe(route.loading),
    equipmentConfiguration: equipment,
    vehicleConfiguration: { id: 'F-RK 9202', moving: false, compartment: 'rear threshold', doors: 'rear open' },
    canonicalReferences: [crewRef, 'REVIEWED_Kartsana_TG1000', 'C03', 'B08']
  };
  const endpoints = [
    ['load_start', route.loading, 'Crew deploys stretcher beside patient and agrees the lift', 'Patient at incident location', 'Stretcher deployed, patient remains at scene', [loadSource]],
    ['load_end', route.departure, 'Both crew members complete lift, raise rails, latch belts and dock longitudinally', 'Patient supported on scene stretcher', 'Stretcher docked with patient in ambulance', [loadSource]],
    ['hospital_approach', route.handover, 'Show the destination entrance and front of the rig rolling slowly toward signed receiving-bay access', 'Ambulance approaching hospital', 'Rig at receiving-bay entrance', ['IMG-GEOMETRY-REAR']],
    ['parked_bay', route.handover, 'Show the parked rig with rear access and receiving path clear', 'Rig parked with patient docked', 'Crew prepares and partner confirms both sides', [transferSource]],
    ['unloaded_bay', route.handover, 'Two crew coordinate the roll-out, keeping patient and monitor leads with the stretcher', 'Prepared stretcher locked in bay-side rig', 'Stretcher with patient on receiving bay floor', [transferSource]],
    ['receiving_area', route.handover, 'Crew move the supported patient across the threshold to the marked receiving area', 'Patient in receiving bay', 'Patient in receiving area awaiting staff acceptance', [transferSource]],
    ['staff_transfer', route.handover, 'Receiving staff accept the patient beside the stretcher. Hold on crew giving an evidence-based report', 'Patient and crew in receiving area', 'Patient in receiving staff care, empty stretcher accessible to crew', [transferSource]]
  ];
  for (const [key, sceneId, action, startState, endState, deps] of endpoints) {
    const assetId = `IMG-${prefix}-${key.toUpperCase()}`;
    const hospital = sceneId === route.handover;
    image(assetId, [sceneId], {
      ...shared,
      ...(hospital ? { environment: route.hospital + (key === 'hospital_approach' ? ' · signed exterior approach' : key === 'staff_transfer' || key === 'receiving_area' ? ' · receiving area' : ' · ambulance receiving bay') } : {}),
      ...(key === 'hospital_approach' ? { charactersPresent: [], patientAppearanceState: 'Patient stays inside the vehicle, out of frame', canonicalReferences: ['A01', 'D06'] } : {}),
      ...(key === 'staff_transfer' ? { charactersPresent: [...sceneMeta(sceneId).charactersPresent, kind === 'evening' ? 'Nurse Katja' : 'Receiving clinician'] } : {}),
      intendedAction: action, startState, endState, dependencies: unique(['IMG-CREW-CLEAN', 'IMG-GEOMETRY-REAR', patient, ...deps])
    });
    assets[key] = assetId;
  }
  const movementVideo = [
    ['load', 'load_start', 'load_end', 'Show deployment, two-person coordination, staged securement and docking', [[2, 'Deploy at the load point'], [3, 'Partner coordinates lift'], [2, 'Confirm rails and belts'], [2, 'Dock and hold']]],
    ['arrive', 'hospital_approach', 'parked_bay', 'Show the vehicle slow and stop at the receiving bay', [[3, 'Roll toward the marked bay'], [2, 'Stop and hold at bay']]],
    ['unload', 'parked_bay', 'unloaded_bay', 'Show preparation, partner confirmation and the coordinated unload', [[2, 'Check path and prepare'], [2, 'Partner confirms readiness'], [4, 'Cooperative unload and bay hold']]],
    ['move', 'unloaded_bay', 'receiving_area', 'Track the stretcher crossing the receiving threshold with stable crew positions', [[4, 'Move through receiving doors'], [2, 'Hold at marked receiving position']]],
    ['transfer', 'receiving_area', 'staff_transfer', 'Show staff accept the patient, then hold a clean handover frame', [[4, 'Staff physically accept handoff'], [3, 'Hold crew and staff for clinical report']]]
  ];
  for (const [verb, start, end, action, beats] of movementVideo) {
    const videoId = `VID-${prefix}-${verb.toUpperCase()}`;
    const seconds = beats.reduce((sum, [duration]) => sum + duration, 0);
    let offset = 0;
    const actionBeats = beats.map(([durationSeconds, action]) => {
      const startSeconds = offset;
      offset += durationSeconds;
      return { startSeconds, durationSeconds, action };
    });
    motion(videoId, assets[start], assets[end], seconds, {
      sceneIds: unique([...photos.find(p => p.assetId === assets[start]).sceneIds, ...photos.find(p => p.assetId === assets[end]).sceneIds]),
      intendedAction: action, actionBeats
    });
    assets[verb] = videoId;
  }
  for (const outcome of ['critical_transport', 'loss_on_scene', 'loss_in_transit', 'loss_at_bay']) {
    const departure = outcome === 'critical_transport' ? route.transport[0] : route.handover;
    const closure = outcome.startsWith('loss');
    const routeScenes = closure ? [route.handover] : route.transport;
    const sceneLocation = outcome === 'loss_on_scene' ? 'Actual incident location before departure' : outcome === 'loss_in_transit' ? 'Stationary rig at safe stopping area' : outcome === 'loss_at_bay' ? route.hospital + ' · current receiving location' : 'Rear compartment during critical transport';
    const assetId = `IMG-${prefix}-${outcome.toUpperCase()}`;
    image(assetId, routeScenes, {
      ...shared, environment: sceneLocation, priority: 'essential', clinicalState: outcome,
      vehicleConfiguration: outcome === 'loss_on_scene' ? null : { id: 'F-RK 9202', moving: !closure, compartment: 'rear' },
      patientAppearanceState: closure ? 'Obscured or covered patient consistent with actual location; focus on crew and dispatch closure' : 'Reduced responsiveness consistent with the selected fictional case. Equipment remains correctly connected only if used.',
      intendedAction: closure ? 'Hold on the crew coordinating scripted alternative incident closure' : 'Crew switch from ordinary conversation to focused patient care',
      startState: closure ? 'Existing location and unfinished movement preserved' : 'Docked patient with critical instability',
      endState: closure ? 'Dispatch-coordinated closure without conventional receiving handover' : 'Continued supervised critical transport toward the bay',
      dependencies: unique([patient, imageForScene.get(departure), 'IMG-CREW-CLEAN', ...(outcome === 'loss_on_scene' ? [loadSource] : ['IMG-GEOMETRY-REAR'])])
    });
    assets[outcome] = assetId;
    if (outcome === 'critical_transport' || outcome === 'loss_in_transit') {
      motion(`VID-${prefix}-${outcome.toUpperCase()}`, assetId, assetId, 6, { priority: 'optional' });
    }
  }
  movementIds[kind] = assets;
}

function addExtra(id, sceneIds, action, refs, extra = {}) {
  return image(id, sceneIds, {
    intendedAction: action,
    startState: 'Initial condition established by the bound scene and event',
    endState: 'Event-specific beat completed; underlying state stays server-authoritative',
    canonicalReferences: refs,
    dependencies: unique(sceneIds.map(id => imageForScene.get(id))),
    ...extra
  });
}

const extras = [
  ['DISPATCH', ['02.07', '05.09', '08.01'], 'Dispatch-centre headset, radio and console insert keyed to actual call text', [], 'optional', 'Leitstelle console, no legible personal information'],
  ['CALLER-FALL', ['02.07'], 'Establish the caller-side end of the existing fall call without inventing signs, responses or a second conversation', [], 'optional', 'Bockenheim residence, caller identity obscured'],
  ['CALLER-TRAUMA', ['05.09'], 'Tight insert of reporting call and secured-route environment, assault remains off-screen', [], 'optional', 'Frankfurt courtyard perimeter, caller identity obscured'],
  ['CALLER-EVENING', ['08.01'], 'Show caller-side context for Lindner’s report, in the same apartment, with a generic phone interface', [], 'optional', 'Sachsenhausen flat'],
  ['STAIR-ACCESS', ['08.02', '08.04'], 'Establish the curving Altbau stairwell and carry path before using it for a supported movement shot', ['C12'], 'essential', 'Sachsenhausen Altbau entrance and stairwell'],
  ['TRAUMA-SUPPORT', ['06.02', '06.09', '06.10'], 'Show police and the assigned support resource when the route records actual presence. Use crew-only alternate where NEF is absent.', ['A01', 'JOINT_PPE_01_Clinical_Configurations'], 'essential', 'Police perimeter and courtyard archway'],
  ['TRAUMA-SOILING', ['06.12', '07.01'], 'Show non-graphic contamination on actual marked PPE and equipment surfaces, then match the clean approved version after cleanup', ['E11', 'JOINT_PPE_01_Clinical_Configurations'], 'essential', 'Parked rig rear and assigned decontamination staging'],
  ['AFTERMATH-CLEANUP', ['04.02', '07.01', '09.01'], 'Inspect equipment and surfaces actually used in the incident. Clean marked surfaces, replace used stock and retain flags for unfinished cleanup.', ['E11'], 'essential', 'Station or dispatch-assigned vehicle staging'],
  ['AFTERMATH-REFLECTION', ['04.01', '04.03', '06.17', '07.02', '09.02'], 'Hold on a quiet voluntary reflection after scripted incident closure and respect each player’s choice to talk or sit quietly', [crewRef], 'essential', 'Crew support staging or matching stopped vehicle'],
  ['HAIR-AND-JACKETS', ['05.04', '05.09'], 'Hold on the parked change in Liv’s hair and crew jacket state, then resume operational appearance for dispatch', ['F07', 'F08', 'F09'], 'optional', 'Parked rear compartment'],
  ['REACTIONS', ['02.04', '05.06', '08.06', '09.02'], 'Intercut neutral, amused, concerned and warm reaction singles only after matching player choice or environmental event', ['EXPR_Michael_01_Master', 'EXPR_Liv_01_Master'], 'optional', 'Approved interior angle or neutral framing matching scene lighting']
];
for (const [key, ids, action, refs, priority, environment] of extras) {
  addExtra('IMG-' + key, ids, action, refs, {
    priority, environment,
    ...(key.startsWith('CALLER-') || key === 'DISPATCH' ? { charactersPresent: key === 'DISPATCH' ? ['Dispatcher'] : ['Caller'], equipmentConfiguration: ['Telephone or dispatch workstation'] } : {}),
    ...(key.startsWith('CALLER-') ? { dependencies: [imageForScene.get({ 'CALLER-FALL': '03.03', 'CALLER-TRAUMA': '06.02', 'CALLER-EVENING': '08.03' }[key])] } : {}),
    ...(key === 'TRAUMA-SOILING' ? { dependencies: ['IMG-CREW-CLEAN', 'IMG-GEOMETRY-REAR', imageForScene.get('07.01')] } : {})
  });
}
for (const [id, seconds] of [['DISPATCH', 4], ['STAIR-ACCESS', 5], ['TRAUMA-SUPPORT', 6], ['AFTERMATH-CLEANUP', 7], ['HAIR-AND-JACKETS', 5], ['REACTIONS', 4]]) {
  motion('VID-' + id, 'IMG-' + id, 'IMG-' + id, seconds, { priority: 'optional' });
}

const procedureMap = [];
for (const [procedureId, [equipment, referenceId, action]] of Object.entries(knowledge)) {
  const ids = procedureScenes[procedureId];
  const suffix = procedureId.toUpperCase();
  const asset = addExtra('IMG-PROC-' + suffix, ids, action, [referenceId, crewRef], {
    equipmentConfiguration: [equipment],
    cameraPosition: 'At arm’s length outside the crew path, looking down at the selected equipment',
    cameraAngle: 'Schematic three-quarter insert with hands and device visible and labels soft',
    mediaFallback: { type: 'implemented_schematic_interface', description: PROCEDURE_CATALOG[procedureId].label }
  });
  motion('VID-PROC-' + suffix, asset.assetId, asset.assetId, 6, { priority: 'optional' });
  procedureMap.push({ procedureId, representativeSceneIds: ids, assetIds: [asset.assetId, 'VID-PROC-' + suffix], fallback: asset.mediaFallback });
}
procedureMap.push({
  procedureId: 'patient_movement',
  representativeSceneIds: Object.values(INCIDENT_ROUTES).flatMap(r => [r.loading, r.departure, r.handover]),
  triggerContract: {
    loading: ['deploy', 'verify', 'rails_belts', 'move_route', 'dock'],
    receiving: ['hospital_arrival', 'prepare_unload', 'verify', 'unload', 'move_to_receiving', 'transfer_to_staff', 'clinical_handover']
  },
  byIncident: movementIds,
  assetIds: Object.values(movementIds).flatMap(Object.values),
  fallback: { type: 'implemented_schematic_interface', description: 'Kartsana procedure, shared action feedback and neutral staging' }
});
assert.deepEqual(procedureMap.map(p => p.procedureId).sort(), Object.keys(PROCEDURE_CATALOG).sort());

const validation = [
  ['patient_assessment', ['physical_assessment', 'patient_positioning'], 'Case findings, history and exam coverage, methods, contraindications and role scope'],
  ['observation_interpretation', ['ecg_placement', 'spo2_nibp_setup'], 'Measurement timing, alarms, waveforms, sensor artefact and interpretation'],
  ['sensor_placement', ['ecg_placement', 'spo2_nibp_setup'], 'Regions, connections, quality and training suitability'],
  ['treatment_indications', ['med_preparation', 'bleeding_control', 'oxygen_ventilator_setup'], 'Scenario eligibility, alerting, stop rules and escalation'],
  ['medication_selection', ['med_preparation'], 'Coded placeholder agents, role scope and locally governed options'],
  ['dose_and_preparation', ['med_preparation'], 'Fictional amounts, preparation, labels, routes and administration mechanics'],
  ['contraindications', ['med_preparation', 'patient_positioning'], 'History reliability, fictional flags, interaction and repeat guardrails'],
  ['ventilation', ['oxygen_ventilator_setup'], 'Schematic console, oxygen and ventilation simulation'],
  ['suction', ['oxygen_ventilator_setup'], 'Schematic controls, indications and scene-specific consequences'],
  ['movement_and_handover', ['patient_movement'], 'Patient movement, equipment operation, unloading, responsibility transfer and record standards'],
  ['contamination', ['decon_cleanup', 'equipment_inspection'], 'Equipment and uniform cleaning, readiness and contamination model'],
  ['patient_outcomes', [], 'Simulated physiology, outcome timing, alternative dispatch closure and clinical/legal review before any real-world protocol']
].map(([topic, procedureIds, reviewRequired]) => ({ topic, procedureIds, reviewRequired, clinicalStatus: 'fictional_unvalidated', approvalStatus: 'qualified_review_pending' }));

const all = [...photos, ...videos];
const byId = new Map(all.map(entry => [entry.assetId, entry]));
assert.equal(byId.size, all.length);
for (const asset of all) {
  for (const id of asset.sceneIds) assert(sceneById.has(id), id);
  for (const dep of asset.dependencies) assert(byId.has(dep) && dep !== asset.assetId, dep);
}
function visit(id, stack = []) {
  assert(!stack.includes(id), `Asset dependency cycle ${[...stack, id].join(' -> ')}`);
  for (const dep of byId.get(id).dependencies) visit(dep, [...stack, id]);
}
for (const id of byId.keys()) visit(id);

const mapOf = iterable => Object.fromEntries(iterable);
const entries = data => ({ schemaVersion: 1, milestone: 'V0.7.2', approvalStatus: 'review_required', ...data });
const reused = [];
const trackedPreviews = fs.readdirSync(file('public/preview/')).filter(name => name.endsWith('.webp')).sort();
for (const id of unique([...trackedPreviews.map(name => name.slice(0, -5)), ...sceneAudit.map(scene => scene.mediaFallback.assetId), ...Object.values(runtime._cutaways ?? {}).map(shot => shot.asset), 'EXPR_Michael_01_Master', 'EXPR_Liv_01_Master'])) {
  const ref = canonical.get(id);
  assert(ref && (!prohibited(id) || ['X05', 'X06'].includes(id)));
  reused.push({
    canonicalId: id, relativeReferencePath: ref.RelativePath, sourceHash: ref.SHA256,
    previewFile: trackedPreviews.includes(id + '.webp') ? 'public/preview/' + id + '.webp' : null,
    sceneIds: scenes.filter(scene => scene.asset === id || conversationRegistry[scene.id]?.stableAsset === id).map(scene => scene.id),
    reuse: prohibited(id) ? 'Existing runtime preview only. Withhold from production references pending shot review.'
      : 'Fallback only. Original hash identifies canonical source, preview copies have independent encoding.'
  });
}

const generatedSpecs = [];
for (const [kind, route] of Object.entries(INCIDENT_ROUTES)) {
  const handover = conversationRegistry[route.handover];
  generatedSpecs.push(receivingBay(handover, route));
  generatedSpecs.push(...['loss_on_scene', 'loss_in_transit', 'loss_at_bay'].map(outcome => lossClosure(handover, { outcome, location: handover.location })));
  generatedSpecs.push(...route.transport.map(id => unstableTransport(conversationRegistry[id])));
}
for (const [id, phase] of [['04.01', 'loss_reflection'], ['04.02', 'loss_cleanup'], ['04.03', 'loss_reflection'], ['06.17', 'loss_reflection'], ['07.01', 'loss_cleanup'], ['07.02', 'loss_reflection'], ['09.01', 'loss_cleanup'], ['09.02', 'loss_reflection']]) {
  generatedSpecs.push(lossAftermath(conversationRegistry[id], phase));
}
const graphs = [...Object.values(conversationRegistry), ...generatedSpecs];
const nodeRecords = graphs.flatMap(graph => Object.values(graph.nodes).map(node => ({ graph, node })));
const choices = nodeRecords.flatMap(({ node }) => node.choices ?? []);
const authoredObjects = graphs.flatMap(graph => [graph, ...Object.values(graph.nodes).flatMap(node => [node, ...(node.opening ?? []), ...(node.choices ?? []), ...(node.choices ?? []).flatMap(choice => choice.autoExchange ?? [])])]);
const knownMemory = {
  hasJoke: 'addJoke', hasSubject: 'addSubject', hasChallenge: 'addChallenge', hasPromise: 'addPromise', hasFunnyMistake: 'addFunnyMistake'
};
const callbacks = new Set();
for (const { graph, node } of nodeRecords) {
  for (const item of [...(node.choices ?? []), ...(node.opening ?? [])]) {
    for (const [condition, memory] of Object.entries(knownMemory)) {
      const value = item.when?.[condition];
      if (!value) continue;
      const targets = nodeRecords.filter(record => record.graph.sceneId.slice(0, 2) < graph.sceneId.slice(0, 2)
        && record.node.choices?.some(choice => choice.memory?.[memory] === value));
      if (targets.length) callbacks.add(`${graph.sceneId}:${condition}:${value}`);
    }
  }
}
const stats = {
  sceneCount: scenes.length,
  mainScenes: scenes.filter(s => s.chapter !== '10').length,
  sequentialScenes: Object.keys(conversationRegistry).length,
  mutualDecisions: EXPLICIT_MUTUAL_SCENES.size,
  runtimeRouteConversationVariants: generatedSpecs.length,
  nodes: nodeRecords.length,
  choices: choices.length,
  conditionalBranches: authoredObjects.reduce((sum, entry) => sum + Number(Boolean(entry.when)) + ['next', 'entryNode'].flatMap(key => Array.isArray(entry[key]) ? entry[key] : []).filter(branch => branch.when).length, 0),
  automaticReactions: choices.reduce((sum, choice) => sum + (choice.autoExchange?.length ?? 0), 0),
  distinctSubjects: unique(nodeRecords.map(({ node }) => node.topic)).length,
  explicitCrossChapterCallbacks: callbacks.size,
  caseVariants: Object.values(cases).filter(Array.isArray).flat().length,
  procedures: Object.keys(PROCEDURE_CATALOG).length,
  canonicalReferences: catalogue.length,
  existingReusableReferences: reused.length,
  essentialImages: photos.filter(image => image.priority === 'essential').length,
  optionalImages: photos.filter(image => image.priority === 'optional').length,
  videoSequences: videos.length,
  essentialVideoSequences: videos.filter(video => video.priority === 'essential').length,
  proposedUniqueFootageSeconds: videos.reduce((sum, video) => sum + video.videoRequirements.durationSeconds, 0),
  scenePlateReuseAssignments: Object.keys(sceneAliases).length,
  footageReuseAcrossScenes: videos.filter(video => video.sceneIds.length > 1).length
};

write(directory + 'image-requirements.json', entries({ stats, sceneAudit, assets: photos }));
write(directory + 'video-requirements.json', entries({ stats, assets: videos }));
write(directory + 'asset-dependencies.json', entries({ dependencies: mapOf(all.map(asset => [asset.assetId, asset.dependencies])) }));
write(directory + 'canonical-reference-mapping.json', entries({
  references: catalogue.map(ref => ({
    id: ref.ID, relativePath: ref.RelativePath, sha256: ref.SHA256, intendedUse: ref.Use,
    permittedForProduction: !prohibited(ref.ID) && !['X05', 'X06'].includes(ref.ID)
  })),
  byAsset: mapOf(all.map(asset => [asset.assetId, asset.canonicalReferences]))
}));
write(directory + 'existing-asset-reuse.json', entries({ existing: reused, scenePlates: mapOf(imageForScene), travelLoops: mapOf(videoForScene), sceneFallbacks: mapOf(sceneAudit.map(scene => [scene.sceneId, scene.mediaFallback])) }));
write(directory + 'procedure-to-media.json', entries({ procedures: procedureMap }));
write(directory + 'clinical-validation-status.json', entries({
  inventory: validation, procedures: Object.values(PROCEDURE_CATALOG).map(({ id, label, category }) => ({ id, label, category, clinicallyValidated: false })),
  cases: mapOf(Object.keys(INCIDENT_ROUTES).map(kind => [kind, variants(kind)])),
  contaminationSurfaces: CONTAMINATION_SURFACES, cleanupSteps: Object.keys(CLEANUP_PROCEDURES)
}));

write('docs/MEDIA_SHOT_MANIFEST.md', `# V0.7.2 visual production manifest

Run \`node scripts/production-manifests.mjs\` to regenerate this page and the seven JSON manifests. Run with \`--check\` to check tracked output against source.

| Production count | Value |
| --- | ---: |
${Object.entries(stats).map(([name, count]) => `| \`${name}\` | ${count} |`).join('\n')}

Node and choice counts include deterministic route conversations. Mutual decisions are counted separately. Reaction count is authored choice-triggered reaction lines. Explicit cross-chapter callbacks count matching earlier-chapter memory setters and later checks for jokes, subjects, challenges, promises and mistakes. Proposed footage is the sum of unique video groups, before looping or reuse.

## Handover files

- [Image requirements and scene audit](production/image-requirements.json)
- [Video requirements](production/video-requirements.json)
- [Asset dependencies](production/asset-dependencies.json)
- [Canonical reference mapping](production/canonical-reference-mapping.json)
- [Existing asset reuse](production/existing-asset-reuse.json)
- [Procedure-to-media mapping](production/procedure-to-media.json)
- [Clinical validation status](production/clinical-validation-status.json)

## Scene coverage

| Scene | Environment | Production image | Base runtime fallback |
| --- | --- | --- | --- |
${sceneAudit.map(scene => `| ${scene.sceneId} | ${scene.environment} | \`${scene.cinematics.baseImage}\` | ${scene.mediaFallback.assetId ?? 'Neutral staging'} |`).join('\n')}

For detailed sequencing and approval controls, see [Media production handover](MEDIA_PRODUCTION_HANDOVER.md). All production assets are proposals pending visual approval.
`);

console.log(`Production inventory: ${stats.sceneCount} scenes, ${photos.length} image groups, ${videos.length} video groups, ${stats.proposedUniqueFootageSeconds}s proposed unique footage.`);
