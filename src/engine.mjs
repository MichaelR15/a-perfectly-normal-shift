import fs from 'node:fs';
import { appendHistory, migrateHistory } from './history.mjs';
import { validateAction } from './request_validation.mjs';
import { runAtomicAction } from './action_transaction.mjs';
import { isRoleOnline } from './presence.mjs';
import { randomBytes } from 'node:crypto';
import {
  cases,
  formularySpec,
  formulary,
  taskSpecs,
  taskNames,
  createPatientState,
  computeLivePhysiology,
  computeAlarms,
  canAdministerMoreTreatments,
  stepClinicalPhysiology,
  startNibpCycle,
  recordFinding,
  verifyTreatmentContraindications,
  evaluateAndApplyTreatment,
  runPatientEnquiry,
  runLiveVerbalCheck
} from './clinical.mjs';
import {
  createConversationMemory,
  startSceneConversation,
  resolveNextTarget,
  appendConvLine,
  enterConversationNode,
  getAvailableNodeChoices,
  applyMemoryEffects,
  interruptActiveConversation,
  evaluateHandoverSummary
} from './conversation.mjs';
import {
  CONTAMINATION_SURFACES,
  CLEANUP_PROCEDURES,
  createInventoryState,
  isLocationAccessible,
  getAccessibleBags,
  moveEquipmentLocation,
  transferBagItem,
  controlMedicalDevice,
  stepDeviceSimulation,
  performGranularCleanupStep,
  getContaminatedSurfaces,
  inventoryStockGaps,
  releasePatientEquipment,
  returnCrewEquipmentToRig,
  setTraumaContamination
} from './inventory.mjs';
import {
  PROCEDURE_CATALOG,
  recordLedger,
  createProcedureState,
  getAvailableProcedures,
  startProcedure,
  engageProcedure,
  stepProcedure,
  interruptProcedure,
  resumeProcedure,
  cancelProcedure,
  archiveObsoleteProcedures
} from './procedures.mjs';
import {
  FMS_STATUS_LABELS,
  createMdtState,
  syncMdtForScene,
  stepMdtTimers,
  handleMdtRadioAction
} from './mdt.mjs';
import { INCIDENT_ROUTES, fictionalLoss, patientLocation, setPatientLocation, receivingBay, lossClosure, unstableTransport, lossAftermath } from './incident_routes.mjs';

export const RETIRED_PHYSICAL_TASKS = {
  attach_ecg: 'ecg_placement',
  attach_spo2: 'spo2_nibp_setup',
  assessment: 'physical_assessment',
  exam_orthostatic: 'physical_assessment',
  position_supine: 'patient_positioning',
  movement_plan: 'patient_movement',
  prep_carry_transfer: 'patient_movement',
  prep_access_kit: 'med_preparation',
  restock: 'decon_cleanup',
  grab_corpuls: 'inventory:move_equipment',
  grab_pax_bags: 'inventory:retrieve_bag',
  equipment_ready: 'equipment_inspection',
  connection_check: 'spo2_nibp_setup',
  supply_check: 'equipment_inspection',
  ppe_check: 'equipment_inspection',
  monitor_check: 'equipment_inspection'
};

export { CONTAMINATION_SURFACES, CLEANUP_PROCEDURES, PROCEDURE_CATALOG, FMS_STATUS_LABELS };

const read = name => JSON.parse(fs.readFileSync(new URL('../content/' + name, import.meta.url), 'utf8'));

export const chapters = read('chapters.json');
export const scenes = chapters.flatMap(c =>
  c.scenes.map(s => ({ ...s, chapter: c.id, chapterTitle: c.title, clock: c.clock }))
);
export const chapter1Spec = read('chapter1_v06.json');
export const chapter2Spec = read('chapter2_v06.json');
export const chapter3Spec = read('chapter3_v06.json');
export const chapter4Spec = read('chapter4_v06.json');
export const chapter5Spec = read('chapter5_v06.json');
export const chapter6Spec = read('chapter6_v06.json');
export const chapter7Spec = read('chapter7_v06.json');
export const chapter8Spec = read('chapter8_v05.json');
export const chapter9Spec = read('chapter9_v06.json');
export const chapter10Spec = read('chapter10_v06.json');
export const chapter8Conversations = chapter8Spec.scenes;
export const conversationRegistry = {
  ...chapter1Spec.scenes,
  ...chapter2Spec.scenes,
  ...chapter3Spec.scenes,
  ...chapter4Spec.scenes,
  ...chapter5Spec.scenes,
  ...chapter6Spec.scenes,
  ...chapter7Spec.scenes,
  ...chapter8Spec.scenes,
  ...chapter9Spec.scenes,
  ...chapter10Spec.scenes
};
export const EXPLICIT_MUTUAL_SCENES = new Set(['05.08', '07.04', '09.04', '10.02']);
export { cases, taskSpecs, taskNames };
export const roles = ['michael', 'liv'];

export const TRAUMA_BACKUP_MODES = [
  'arrives_before_transport',
  'arrives_late_on_scene',
  'unavailable_before_transport',
  'hospital_only'
];

export function createShiftState() {
  return {
    currentChapter: '01',
    currentScene: '01.01',
    incidentPhase: null,
    selectedVariants: { fall: null, trauma: null, evening: null },
    patientOutcomes: { fall: null, trauma: null, evening: null },
    equipment: {
      checked: [],
      restocked: false,
      vehicleReady: false,
      ppeAvailable: true,
      consumables: {
        gloves: 100,
        dressings: 10,
        salineBags: 6,
        ecgElectrodes: 12
      },
      locations: {
        corpuls: 'ambulance_dock',
        paxCirculation: 'ambulance_rack',
        paxAirway: 'ambulance_rack'
      }
    },
    uniform: {
      state: 'clean_uniform',
      jacketOpen: false,
      hairLoose: false,
      contaminated: false,
      ppeWorn: false
    },
    contamination: {
      equipment: false,
      ppe: false,
      clothing: false
    },
    cleanup: {
      ppeRemoved: false,
      clothingChanged: false,
      equipmentCleaned: false,
      consumablesReplaced: false,
      vehicleRestored: false
    },
    supportingResources: {
      traumaBackupMode: null,
      physicianArrived: false,
      jonasDriving: false
    },
    completedProcedures: [],
    incompleteProcedures: [],
    clinicalDocumentation: [],
    communicationEvents: [],
    crewExperience: {
      incidentsCompleted: 0,
      delegations: 0,
      traumaHandled: false
    },
    emotionalContext: {
      traumaOutcome: null,
      tone: 'light'
    }
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const randToken = () => randomBytes(24).toString('hex');
const hasTurns = x => Boolean(x?.turnFirst);
const opposite = r => (r === 'michael' ? 'liv' : 'michael');
const roleLabel = r => (r === 'liv' ? 'Liv' : 'Michael');
const lossAftermathScenes = {
  '04.01': ['fall', 'loss_reflection'], '04.02': ['fall', 'loss_cleanup'], '04.03': ['fall', 'loss_reflection'],
  '06.17': ['trauma', 'loss_reflection'], '07.01': ['trauma', 'loss_cleanup'], '07.02': ['trauma', 'loss_reflection'],
  '09.01': ['evening', 'loss_cleanup'], '09.02': ['evening', 'loss_reflection']
};

function getConvSpec(x, s) {
  const base = conversationRegistry[x?.id];
  if (!base || !s) return base ?? null;
  const route = INCIDENT_ROUTES[s.patient?.kind];
  if (s.incidentStage?.scene === x.id) {
    if (s.incidentStage.outcome.startsWith('loss_')) return lossClosure(base, s.incidentStage);
    if (s.incidentStage.outcome === 'receiving_bay') return receivingBay(base, route, patientLocation(s.patient));
    if (s.incidentStage.outcome === 'critical_transport') return unstableTransport(base);
  }
  const aftermath = lossAftermathScenes[x.id];
  if (aftermath && s.shiftState?.patientOutcomes?.[aftermath[0]] === 'loss') return lossAftermath(base, aftermath[1]);
  return base;
}
const isUnmigratedPreview = x => Boolean(x && !getConvSpec(x) && !hasTurns(x) && !EXPLICIT_MUTUAL_SCENES.has(x.id));

function pick(seed, key, n) {
  let h = seed >>> 0;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % n;
}

function legacyTurn(s, x) {
  if (!hasTurns(x)) return null;
  if (!s.ready[x.turnFirst]) return x.turnFirst;
  const second = opposite(x.turnFirst);
  if (!s.ready[second]) return second;
  return null;
}

function legacyChoicesFor(s, x, r) {
  if (isUnmigratedPreview(x)) {
    return [{ id: 'preview_continue', text: 'Continue development preview →' }];
  }
  const base = x.choices[r] || [];
  const firstRole = x.turnFirst;
  const firstChoice =
    hasTurns(x) && r !== firstRole && s.choices[firstRole]
      ? (x.choices[firstRole] || []).find(o => o.id === s.choices[firstRole])
      : null;

  return base.map(o => {
    let text = o.text;
    const oneOffDone = o.action && !['reassess', 'measure', 'nibp_measure'].includes(o.action) && Boolean(s.tasks[o.action]);
    if (firstChoice && o.replies) {
      text = o.replies[firstChoice.id] ?? o.replies[firstChoice.event] ?? text;
    }
    if (oneOffDone && o.doneText) {
      text = o.doneText;
    }
    return { ...o, text };
  });
}

function orderLegacyChoices(s, x, r) {
  const list = legacyChoicesFor(s, x, r);
  if (x.joint) {
    return [...list].sort(
      (a, b) => pick(s.seed, x.id + 'joint' + a.id, 100000) - pick(s.seed, x.id + 'joint' + b.id, 100000)
    );
  }
  return [...list].sort(
    (a, b) => pick(s.seed, x.id + r + a.id, 100000) - pick(s.seed, x.id + r + b.id, 100000)
  );
}

const VEHICLE_SCENES = new Set([
  '03.01', '03.08', '03.09',
  '06.01', '06.02', '06.12', '06.13', '06.14',
  '08.01', '08.05', '08.06', '08.07', '08.08', '08.09'
]);

export function buildEnvContext(x, convSpec, patient = null) {
  if (!x) return { inVehicle: false, atStation: true, sceneId: null };
  const inVehicle = Boolean(convSpec?.location?.inVehicle || VEHICLE_SCENES.has(x.id));
  const atStation = ['01', '02', '09', '10'].includes(x.chapter) || ['04.01', '04.02', '07.01'].includes(x.id);
  return { inVehicle, atStation, sceneId: x.id, receivingBay: convSpec?.phase === 'receiving_bay', driverRole: convSpec?.location?.driverRole || null,
    patientInstanceId: patient?.patientInstanceId || null, patientLocation: patientLocation(patient) };
}

export function create(
  seed = Number.parseInt(randomBytes(4).toString('hex'), 16),
  now = Date.now(),
  mode = 'full',
  opts = {}
) {
  const validModes = ['full', 'pilot', 'opening', 'practice_chapter', 'practice_incident'];
  const normalizedMode = validModes.includes(mode) ? mode : 'full';
  let startIndex = 0;
  let practiceChapter = null;
  if (normalizedMode === 'pilot') {
    startIndex = scenes.findIndex(x => x.id === '08.01');
  } else if (normalizedMode === 'practice_chapter') {
    const ch = String(opts.chapter || '02').padStart(2, '0');
    const idx = scenes.findIndex(x => x.chapter === ch);
    startIndex = idx >= 0 ? idx : 0;
    practiceChapter = ch;
  } else if (normalizedMode === 'practice_incident') {
    const incMap = { fall: '03.01', trauma: '06.01', evening: '08.01' };
    const targetId = incMap[opts.incident] || '03.01';
    const idx = scenes.findIndex(x => x.id === targetId);
    startIndex = idx >= 0 ? idx : 0;
    practiceChapter = scenes[startIndex]?.chapter || '03';
  }

  const caseOverride = opts.caseVariants && typeof opts.caseVariants === 'object' ? { ...opts.caseVariants } : {};
  const isPractice = normalizedMode === 'practice_chapter' || normalizedMode === 'practice_incident';

  const s = {
    version: 6,
    engineVersion: '0.7.3',
    mode: normalizedMode,
    isPractice,
    practiceChapter,
    configuration: {
      chapter: opts.chapter || null,
      incident: opts.incident || null
    },
    caseOverride,
    id: randomBytes(5).toString('hex'),
    seed,
    invite: randToken(),
    tokens: { michael: randToken(), liv: null },
    index: startIndex,
    rev: 0,
    actionRev: 1,
    presence: { michael: now, liv: 0 },
    lastTick: now,
    clockRemainder: 0,
    choices: {},
    committedChoices: {},
    ready: {},
    tasks: {},
    pending: {},
    beat: [],
    conv: null,
    convMemory: createConversationMemory(),
    transcript: [],
    advanceAt: null,
    lastAction: null,
    memories: [],
    journal: [],
    outcomes: [],
    patient: null,
    clockSeconds: 0,
    phaseDurations: {},
    paused: {},
    finished: false,
    checkpoints: {},
    equipment: { checked: [], restocked: false },
    appearance: 'clean_uniform',
    shiftState: createShiftState(),
    inventory: createInventoryState(),
    procedures: createProcedureState(),
    mdt: createMdtState(),
    findingsLedger: { observed: [], documented: [], communicated: [] },
    accessibility: {
      michael: { hintsEnabled: false, reducedMotion: false, injuryIntensity: 'standard', uiScale: 1, subtitleSpeed: 1 },
      liv: { hintsEnabled: false, reducedMotion: false, injuryIntensity: 'standard', uiScale: 1, subtitleSpeed: 1 }
    },
    nearCount: 0,
    nextReplay: null
  };
  enter(s, now);
  return s;
}

export function join(s, invite, now = Date.now()) {
  if (invite !== s.invite || s.tokens.liv) throw Error('Invalid or already used invitation');
  s.tokens.liv = randToken();
  s.invite = null;
  s.presence.liv = now;
  s.lastTick = now;
  if (s.conv) {
    s.conv.startedAt = now;
    s.conv.elapsedSeconds = 0;
    s.conv.idleSeconds = 0;
  }
  s.actionRev++;
  s.rev++;
  return s.tokens.liv;
}

function fillMissing(target, defaults) {
  for (const [key,value] of Object.entries(defaults)) {
    if (target[key] === undefined) target[key] = structuredClone(value);
    else if (value && target[key] && typeof value === 'object' && typeof target[key] === 'object' && !Array.isArray(value) && !Array.isArray(target[key])) fillMissing(target[key],value);
  }
}

export function migrateSavedSession(s, now = Date.now()) {
  const x = scenes[s.index] ?? (s.finished && s.index === scenes.length ? scenes.at(-1) : null);
  if (!x) throw Error('Saved scene index is unavailable; checkpoint left untouched');
  const missingInventory=!s.inventory;
  const legacyPractice=['practice_chapter','practice_incident'].includes(s.mode);
  fillMissing(s, {
    actionRev:1,engineVersion:'0.7.3',mode:'full',isPractice:legacyPractice,practiceChapter:legacyPractice?x.chapter:null,
    configuration:{chapter:null,incident:null},caseOverride:{},phaseDurations:{},clockRemainder:0,conv:null,
    convMemory:createConversationMemory(),shiftState:createShiftState(),inventory:createInventoryState(),
    procedures:createProcedureState(),mdt:createMdtState(),findingsLedger:{observed:[],documented:[],communicated:[]},
    accessibility:{michael:{},liv:{}},checkpoints:{},captionAcks:{},transcript:[],journal:[]
  });
  fillMissing(s.shiftState,createShiftState());
  fillMissing(s.convMemory,createConversationMemory());
  fillMissing(s.inventory,createInventoryState());
  fillMissing(s.procedures,createProcedureState());
  fillMissing(s.mdt,createMdtState());
  if (missingInventory) {
    s.saveMigration ??={};s.saveMigration.inventoryInitialized=true;
    appendHistory(s,'journal',{scene:x.id,time:Math.floor(s.clockSeconds),text:'Older checkpoint: item-level stock was not recorded. Fictional default inventory initialized; no restock or inspection credited.'});
  }
  s.shiftState.currentChapter=x.chapter;s.shiftState.currentScene=x.id;
  if (s.patient) {
    const p=s.patient;
    const missingLocation=!p.patientLocation&&!p.physiology?.patientLocation;
    if (!Object.hasOwn(cases,p.kind) || !cases[p.kind].some(item=>item.id===p.variant)) throw Error('Saved case variant is unavailable; checkpoint left untouched');
    const template=createPatientState(s.seed,p.kind,p.variant,false);
    const missingPhysiology=!p.physiology;
    // Preserve every retained authored fact, measurement and completed action.
    // New systems begin unverified; missing records never become performed care.
    const {base,...defaults}=template;
    defaults.patientInstanceId=`legacy_${s.id}_${p.kind}_${p.variant}`;
    defaults.incidentId=`legacy_incident_${s.id}_${p.kind}`;
    fillMissing(p,defaults);
    if (!p.base) throw Error('Saved case source is missing; checkpoint left untouched');
    if (missingPhysiology) {
      p.physiology.preload=p.stability;p.physiology.tone=p.stability;
      p.physiology.oxygenation=p.measured?.spo2 ?? p.base.spo2 ?? template.physiology.oxygenation;
      s.saveMigration ??={};s.saveMigration.legacyPhysiologyInitialized=true;
    }
    fillMissing(p.equipment,template.equipment);
    fillMissing(p.treatmentWorkflow,template.treatmentWorkflow);
    if (!p.patientLocation) p.patientLocation=p.physiology.patientLocation;
    const route=INCIDENT_ROUTES[p.kind];
    if(missingLocation&&(s.saveMigration?.sourceVersion||6)<=5&&route&&[route.departure,...route.transport,route.handover].includes(x.id)){
      // These older checkpoints reached transport through an authored scripted
      // transition, before physical movement records existed. Preserve that
      // historical route; do not grant any new cooperative receiving steps.
      setPatientLocation(p,'in_ambulance');
      s.inventory.devices.kartsana_stretcher.state='docked';
      s.inventory.devices.kartsana_stretcher.location='ambulance_dock';
      s.saveMigration.legacyScriptedTransport=true;
    }
    s.shiftState.selectedVariants[p.kind]=p.variant;
    const legacyDevices = [
      ['oxygen_unit', 'maskAttached', ['oxygen_delivery', 'device_oxygen_unit_attach_mask']],
      ['medumat', 'connected', ['device_medumat_connect']],
      ['accuvac', 'catheterAttached', ['device_accuvac_attach_catheter']]
    ];
    for (const [id, flag, findingKeys] of legacyDevices) {
      const device = s.inventory.devices[id];
      if (device[flag] && device.attachmentPatientId === undefined) {
        const recorded = p.findings?.some(finding => findingKeys.includes(finding.key));
        if (recorded && isLocationAccessible(device.location, { inVehicle: patientLocation(p) === 'in_ambulance' })) {
          device.attachmentPatientId = p.patientInstanceId;
          device.patientLocation = patientLocation(p);
        } else {
          device.legacyAttachmentUnattributed = true;
          s.saveMigration ??= {};
          s.saveMigration.deviceSetupNeedsReconnect = true;
        }
      }
    }
  }
  for (const instance of Object.values(s.procedures.active)) {
    fillMissing(instance,{errors:[],discardedSupplies:[],engagements:{}});
    if (instance.inputSchema === undefined && instance.interactive !== true) {
      instance.legacyControls=true;
      instance.inputSchema=1;
    }
  }
  migrateHistory(s);
  const spec=getConvSpec(x,s);
  if (!s.finished && spec) {
    const valid=s.conv && s.conv.id===spec.id && (s.conv.quiet || (s.conv.nodeId && Object.hasOwn(spec.nodes,s.conv.nodeId)));
    if (!valid) {
      s.saveMigration ??={};
      if (s.conv) {
        s.saveMigration.previousConversation=structuredClone(s.conv);
        const lineKey=line=>JSON.stringify([line.speaker,line.text,line.time??null]);
        const retained=new Map();
        for (const line of s.transcript.filter(line=>line.scene===x.id)) retained.set(lineKey(line),(retained.get(lineKey(line))||0)+1);
        for (const line of s.conv.history || []) {
          const key=lineKey(line),count=retained.get(key)||0;
          if(count)retained.set(key,count-1);
          else appendHistory(s,'transcript',{...line,scene:x.id,provenance:'legacy_conversation'});
        }
      }
      s.saveMigration.conversationRestarted=true;
      startSceneConversation(s,spec,now);
      syncConvHistoryToTranscript(s,0);
      s.actionRev++;s.rev++;
    } else {
      const hold=s.conv.advanceReadyAt ? Math.max(0,(s.conv.advanceReadyAt-s.lastTick)/1000) : null;
      fillMissing(s.conv,{advanceHoldSeconds:hold,quietElapsedSeconds:0,readingSeconds:0,elapsedSeconds:0,idleSeconds:0});
    }
  }
  if(s.patient&&!s.finished)processSceneProgress(s,now,true);
  s.version=6;s.engineVersion='0.7.3';
  return s;
}

function log(s, text) {
  appendHistory(s, 'journal', { scene: scenes[s.index]?.id, text, time: Math.floor(s.clockSeconds) });
}

function syncConvHistoryToTranscript(s, syncedFromIndex = 0) {
  if (!s.conv) return;
  const x = scenes[s.index];
  for (let i = syncedFromIndex; i < s.conv.history.length; i++) {
    const item = s.conv.history[i];
    appendHistory(s, 'transcript', {
      scene: x?.id ?? s.conv.sceneId,
      phase: s.conv.phase,
      speaker: item.speaker,
      text: item.text,
      ...(item.translation ? { translation: item.translation } : {}),
      kind: item.kind || 'speech',
      ...(item.expression ? { expression: item.expression } : {}),
      ...(item.direction ? { direction: item.direction } : {}),
      ...(typeof item.delayMs === 'number' ? { delayMs: item.delayMs } : {}),
      ...(item.choiceId ? { choiceId: item.choiceId } : {}),
      ...(item.nodeId ? { nodeId: item.nodeId } : {}),
      time: item.time
    });
  }
}

function setFeedback(s, actor, kind, text) {
  s.lastAction = {
    seq: (s.lastAction?.seq ?? 0) + 1,
    scene: scenes[s.index]?.id ?? null,
    actor,
    kind,
    text,
    time: Math.floor(s.clockSeconds)
  };
}

function syncShiftContaminationFromInventory(s) {
  if (!s.shiftState) s.shiftState = createShiftState();
  if (!s.inventory) s.inventory = createInventoryState();
  const ic = s.inventory.contamination;
  const sc = s.shiftState.contamination || (s.shiftState.contamination = { equipment: false, ppe: false, clothing: false });
  sc.equipment = Boolean(ic.corpuls_c3 || ic.kartsana_stretcher || ic.vehicle_surfaces || ic.used_supplies);
  sc.ppe = Boolean(ic.michael_ppe || ic.liv_ppe);
  sc.clothing = Boolean(ic.michael_uniform || ic.liv_uniform);
  s.shiftState.uniform.contaminated = Boolean(sc.equipment || sc.ppe || sc.clothing);
  if (s.shiftState.cleanup) {
    s.shiftState.cleanup.ppeRemoved = !sc.ppe;
    s.shiftState.cleanup.clothingChanged = !sc.clothing;
    s.shiftState.cleanup.equipmentCleaned = !ic.corpuls_c3 && !ic.kartsana_stretcher && !ic.vehicle_surfaces;
    s.shiftState.cleanup.vehicleRestored = Boolean(s.inventory.vehicleReadinessConfirmed);
    if (s.inventory.cleanupLog?.some(entry => entry.sceneId === s.shiftState.currentScene && entry.stepId === 'restock_supplies')) {
      const complete = inventoryStockGaps(s.inventory).length === 0;
      s.shiftState.cleanup.consumablesReplaced = complete;
      s.shiftState.equipment.restocked = complete;
      if (complete) s.tasks.restock = true;
      else delete s.tasks.restock;
    }
  }
}

function updateAppearanceForScene(s, id) {
  if (!s.shiftState) s.shiftState = createShiftState();
  if (!s.inventory) s.inventory = createInventoryState();
  const u = s.shiftState.uniform;
  if (id === '05.04') {
    s.appearance = 'hair_loose_open_jackets';
    u.hairLoose = true;
    u.jacketOpen = true;
  }
  if (id === '05.09') {
    s.appearance = 'operational';
    u.hairLoose = false;
    u.jacketOpen = false;
  }
  if (id === '06.03') {
    s.appearance = 'trauma_ppe';
    u.ppeWorn = true;
  }
  if (id === '06.12') {
    s.appearance = 'blood_stained_ppe';
    setTraumaContamination(s.inventory);
    s.shiftState.cleanup.consumablesReplaced = false;
    s.shiftState.equipment.restocked = false;
  }
  if (id === '07.01') {
    // Entering cleanup bay sets staging appearance ONLY; granular contamination persists until individual cleanup procedures complete!
    s.appearance = 'cleanup';
  }
  if (id === '08.01') {
    s.appearance = 'clean_operational';
    u.hairLoose = false;
    u.jacketOpen = false;
  }
  if (id === '09.03') {
    s.appearance = 'off_duty';
    u.jacketOpen = true;
  }
  syncShiftContaminationFromInventory(s);
  u.state = s.appearance;
}

function enter(s, now) {
  const x = scenes[s.index];
  if (s.incidentStage?.scene !== x?.id) s.incidentStage = null;
  s.choices = {};
  s.committedChoices = {};
  s.ready = {};
  s.tasks = {};
  s.pending = {};
  s.beat = [];
  s.conv = null;
  s.captionAcks = {};
  s.advanceAt = null;
  s.lastTick = now;
  s.actionRev = (s.actionRev ?? 0) + 1;

  if (!x) {
    s.finished = true;
    return;
  }

  if (!s.shiftState) s.shiftState = createShiftState();
  if (!s.inventory) s.inventory = createInventoryState();
  if (!s.procedures) s.procedures = createProcedureState();
  if (!s.mdt) s.mdt = createMdtState();
  s.shiftState.currentChapter = x.chapter;
  s.shiftState.currentScene = x.id;
  updateAppearanceForScene(s, x.id);

  // V0.6.1 / V0.7a Supporting-resource availability for Chapter 6 major trauma
  const sr = s.shiftState.supportingResources || (s.shiftState.supportingResources = { traumaBackupMode: null, physicianArrived: false, jonasDriving: false });
  if (x.id === '06.01') {
    const overrideMode = s.caseOverride?.traumaBackupMode;
    sr.traumaBackupMode = TRAUMA_BACKUP_MODES.includes(overrideMode)
      ? overrideMode
      : TRAUMA_BACKUP_MODES[pick(s.seed, 'trauma_backup', TRAUMA_BACKUP_MODES.length)];
    sr.physicianArrived = false;
    sr.jonasDriving = false;
  }
  if (x.id === '06.09' && sr.traumaBackupMode === 'arrives_before_transport') {
    sr.physicianArrived = true;
  }
  if (x.id === '06.10' && sr.traumaBackupMode === 'arrives_late_on_scene') {
    sr.physicianArrived = true;
  }
  if (x.id === '06.12' && !sr.physicianArrived) {
    sr.jonasDriving = true;
  }

  const route = INCIDENT_ROUTES[s.patient?.kind];
  if (!s.incidentStage && x.id === route?.handover && patientLocation(s.patient) !== 'receiving_staff') {
    s.incidentStage = { scene: x.id, outcome: 'receiving_bay' };
  }
  if (!s.incidentStage && route?.transport.includes(x.id) && s.patient.stability < 32) {
    s.incidentStage = { scene: x.id, outcome: 'critical_transport' };
    s.patient.criticalTransport = true;
  }
  const convSpec = getConvSpec(x, s);
  if (!s.patient && buildEnvContext(x, convSpec, s.patient).atStation) returnCrewEquipmentToRig(s.inventory);
  if (s.incidentStage?.outcome.startsWith('loss_')) {
    s.mdt.vehicleStatus = 6;
    s.mdt.resources.jonas.drivingActive = false;
    s.mdt.timeline.push({ time: Math.floor(s.clockSeconds), label: 'Dispatch coordinating scripted incident closure' });
  } else {
    syncMdtForScene(s.mdt, x, convSpec, s.shiftState, s.clockSeconds);
    if (s.incidentStage?.outcome === 'receiving_bay') s.mdt.resources.jonas.drivingActive = false;
  }

  if (x.id.endsWith('.01')) {
    s.checkpoints[x.chapter] = JSON.parse(
      JSON.stringify({
        index: s.index,
        memories: s.memories,
        convMemory: s.convMemory,
        transcript: s.transcript,
        journal: s.journal,
        historySchema: s.historySchema,
        transcriptSeq: s.transcriptSeq,
        journalSeq: s.journalSeq,
        historyLimitations: s.historyLimitations,
        outcomes: s.outcomes,
        equipment: s.equipment,
        appearance: s.appearance,
        shiftState: s.shiftState,
        inventory: s.inventory,
        procedures: s.procedures,
        mdt: s.mdt,
        findingsLedger: s.findingsLedger,
        nearCount: s.nearCount,
        clockSeconds: s.clockSeconds,
        phaseDurations: s.phaseDurations || {}
      })
    );
  }

  s.shiftState.incidentPhase = convSpec?.phase || x.phase || null;
  const caseStartKind = convSpec?.caseStart || x.caseStart;
  if (caseStartKind) {
    archiveObsoleteProcedures(s);
    const startConnected =
      convSpec?.startSensorsConnected !== undefined
        ? Boolean(convSpec.startSensorsConnected)
        : false;
    s.patient = createPatientState(
      s.seed,
      caseStartKind,
      s.caseOverride?.[caseStartKind] ?? null,
      startConnected
    );
    s.shiftState.selectedVariants[caseStartKind] = s.patient.variant;
    log(s, `Patient contact started (${s.patient.name}).`);
  } else if (['04', '05', '07', '09', '10'].includes(x.chapter)) {
    archiveObsoleteProcedures(s);
  }

  // V0.7.1: Never auto-connect missing sensors on scene transitions!
  // Previously attached sensors remain attached; unattached sensors require interactive setup.

  if (convSpec) {
    startSceneConversation(s, convSpec, now);
    syncConvHistoryToTranscript(s, 0);
  }
}

function isRepeatableTask(t) {
  return Boolean(
    taskSpecs[t]?.repeatable ||
      ['reassess', 'measure', 'nibp_measure', 'check_patient_verbal', 'exam_perfusion', 'verify_contraindications'].includes(t)
  );
}

function completeTask(s, r, task) {
  const p = s.patient;
  const who = roleLabel(r);
  const pending = s.pending[r];
  const x = scenes[s.index];
  const convSpec = getConvSpec(x, s);
  delete s.pending[r];
  s.actionRev++;

  if (task === 'retrieve_bag') {
    const eqId = pending?.equipmentId || 'pax_circulation';
    const moved = moveEquipmentLocation(s.inventory, eqId, 'patient_side', r, { allowAmbulanceAccess: true });
    const msg = `${who} returned from the ambulance with ${moved.id.replaceAll('_', ' ')} (now at patient side).`;
    setFeedback(s, who, 'inv_retrieve_bag', msg);
    log(s, msg);
    return;
  }

  if (task === 'treatment_prepare') {
    if (!p) return;
    const cfg = pending.config;
    const f = formulary.find(a => a.id === cfg.id);
    p.equipment.kitPrepared = true;
    p.equipment.kitPreparedBy = who;
    if (p.treatmentWorkflow) {
      p.treatmentWorkflow.preparedAgent = cfg.id;
      p.treatmentWorkflow.preparedBy = who;
      p.treatmentWorkflow.preparedAt = Math.floor(p.age);
    }
    recordFinding(p, 'protocol_prep', 'Protocol Preparation', `${f ? f.label : cfg.id} prepared & line ready`, who);
    setFeedback(s, who, 'treatment_prep', `${who} prepared ${f ? f.label : cfg.id} ready for lead administration.`);
    log(s, `${who}: prepared ${f ? f.label : cfg.id}.`);
    return;
  }

  if (task === 'treatment' || task === 'treatment_administer') {
    if (!p) return;
    const cfg = pending.config;
    const phaseId = convSpec?.phase || x?.phase || 'review';
    const { f, entry } = evaluateAndApplyTreatment(p, cfg, r, phaseId, pending.provenance || {});
    const prepCredit = entry.preparedBy && entry.preparedBy !== who ? ` (prepped by ${entry.preparedBy})` : '';
    const msg = entry.adverse
      ? `${who} administered ${f.label} (${cfg.amount} · ${cfg.route})${prepCredit} — monitor response closely.`
      : `${who} recorded simulated protocol: ${f.label} (${cfg.amount} · ${cfg.route})${prepCredit}.`;
    setFeedback(s, who, 'treatment', msg);
    log(s, `${r}: simulated treatment recorded (${f.label}, prepped by ${entry.preparedBy}).`);
    return;
  }

  s.tasks[task] = r;
  if (s.shiftState) {
    if (!s.shiftState.completedProcedures.includes(`${x?.id || ''}:${task}`)) {
      s.shiftState.completedProcedures.push(`${x?.id || ''}:${task}`);
    }
    if (task === 'restock') {
      if (s.inventory) {
        const result = performGranularCleanupStep(s.inventory, { stepId: 'restock_supplies', role: r, clockSeconds: s.clockSeconds, sceneId: x.id, envContext: buildEnvContext(x, convSpec, s.patient) });
        s.shiftState.equipment.restocked = result.complete;
        const compartments = s.inventory.bags.pax_circulation.compartments;
        s.shiftState.equipment.consumables.dressings = compartments.haemorrhage.items.pressure_dressings;
        s.shiftState.equipment.consumables.salineBags = compartments.treatment_fictional.items.saline_bags;
        s.shiftState.equipment.consumables.gloves = compartments.diagnostics.items.nitrile_gloves;
        if (!result.complete) {
          delete s.tasks.restock;
          s.shiftState.completedProcedures = s.shiftState.completedProcedures.filter(tag => tag !== `${x.id}:restock`);
        }
      }
      // Section D: Restocking supplies NEVER automatically clears PPE, uniform, equipment, stretcher, or vehicle contamination!
      syncShiftContaminationFromInventory(s);
    } else if (!p && !s.shiftState.equipment.checked.includes(task)) {
      s.shiftState.equipment.checked.push(task);
    }
    if (task === 'ppe_check') s.shiftState.equipment.vehicleReady = Boolean(s.inventory?.vehicleReadinessConfirmed);
    if (task === 'handover') {
      s.shiftState.clinicalDocumentation.push({ scene: x?.id, actor: who, time: Math.floor(s.clockSeconds) });
    }
    if (['share_findings', 'pre_alert_hospital', 'urgent_support'].includes(task)) {
      s.shiftState.communicationEvents.push({ scene: x?.id, task, actor: who, time: Math.floor(s.clockSeconds) });
    }
  }

  // Non-patient operational tasks (e.g. Phase A cab prep, Phase B curbside equipment, Ch 1/2/7 checks)
  if (!p) {
    if (task === 'restock') s.equipment.restocked = s.shiftState.equipment.restocked;
    else if (!s.equipment.checked.includes(task)) s.equipment.checked.push(task);

    if (task === 'review_mdt_notes') {
      s.convMemory.clinicalNotes.push('mdt_reviewed');
      const m = s.mdt || {};
      const summary = `${m.incidentId || 'Standby'} · ${m.category || 'Dispatch'} · ${m.location || 'Frankfurt'} — Reported: ${m.reportedPatient || 'Unconfirmed'}. Access: ${m.accessInfo || 'Check on arrival'}.`;
      setFeedback(s, who, task, `${who} reviewed MDT: ${summary}`);
    } else if (task === 'prep_gloves_radio') {
      s.convMemory.clinicalNotes.push('radio_gloves_ready');
      setFeedback(s, who, task, `${who} switched portable TETRA radio to tactical talkgroup & laid out gloves.`);
    } else if (task === 'check_access_route') {
      s.convMemory.clinicalNotes.push('access_checked');
      const acc = s.mdt?.accessInfo || 'curb clearance and entry route';
      setFeedback(s, who, task, `${who} verified curb clearance and approach (${acc}).`);
    } else if (task === 'ring_buzzer_enter') {
      const loc = s.mdt?.location || 'entrance';
      setFeedback(s, who, task, `${who} checked entry access at ${loc} — door latch released.`);
    } else {
      setFeedback(s, who, task, `${who}: ${taskNames[task] || task} complete.`);
    }
    log(s, `${who}: ${taskNames[task] || task}.`);
    return;
  }

  if (!p.completed.includes(task)) p.completed.push(task);

  // Patient enquiries & physical exam tasks
  const enquiryMap = {
    ask_onset: 'onset',
    ask_symptoms: 'symptoms',
    ask_meds_allergies: 'meds_allergies',
    ask_prior_episodes: 'prior_episodes',
    check_environment: 'environment',
    exam_perfusion: 'perfusion',
    exam_orthostatic: 'orthostatic'
  };

  if (enquiryMap[task]) {
    const key = enquiryMap[task];
    if (key === 'onset' && !p.completed.includes('history')) p.completed.push('history');
    if ((key === 'perfusion' || key === 'orthostatic') && !p.completed.includes('assessment')) {
      p.completed.push('assessment');
    }
    const { summary, spokenLine } = runPatientEnquiry(p, key, r);
    if (spokenLine && s.conv) {
      const beforeLen = s.conv.history.length;
      appendConvLine(s, {
        speaker: spokenLine.speaker,
        text: spokenLine.text,
        translation: spokenLine.translation,
        kind: 'patient'
      });
      syncConvHistoryToTranscript(s, beforeLen);
    }
    setFeedback(s, who, task, `${who}: ${summary}`);
  } else if (task === 'verify_contraindications') {
    const { summary } = verifyTreatmentContraindications(p, r);
    setFeedback(s, who, task, `${who}: ${summary}`);
  } else if (task === 'attach_spo2') {
    p.equipment.spo2Connected = true;
    const live = computeLivePhysiology(p);
    recordFinding(p, 'spo2_lead', 'SpO₂ Sensor', `Connected · SpO₂ ${live.spo2}% (PI ${live.perfusionIndex})`, who);
    setFeedback(s, who, task, `${who} clipped on SpO₂ finger sensor — pleth trace live (${live.spo2}%).`);
  } else if (task === 'attach_ecg') {
    p.equipment.ecgConnected = true;
    const live = computeLivePhysiology(p);
    recordFinding(p, 'ecg_leads', '4-Lead ECG', `Connected · HR ${live.hr} bpm, RR ${live.rr}/min`, who);
    setFeedback(s, who, task, `${who} connected 4-lead ECG — Lead II live (HR ${live.hr} bpm).`);
  } else if (task === 'nibp_measure' || task === 'measure' || task === 'reassess') {
    if (!p.equipment.nibpCycle) {
      const obs = computeLivePhysiology(p);
      p.equipment.nibpCuffApplied = true;
      p.measured = { hr: obs.hr, bp: obs.bp, map: obs.map, spo2: obs.spo2, rr: obs.rr };
      p.lastCheck = p.age;
      p.noticed = true;
      p.lastCueAt = null;
      if (p.treatmentWorkflow && p.treatmentWorkflow.lastAdminAt !== null && p.age > p.treatmentWorkflow.lastAdminAt) {
        p.treatmentWorkflow.reassessedAfterAdmin = true;
        if (p.adverseEvents.length > 0) p.treatmentWorkflow.adverseRecognised = true;
      }
      p.observationLog.push({
        at: Math.floor(p.age),
        actor: who,
        type: task,
        hr: obs.hr,
        bp: obs.bp,
        map: obs.map,
        spo2: obs.spo2,
        rr: obs.rr,
        perfusionIndex: obs.perfusionIndex
      });
      setFeedback(
        s,
        who,
        task,
        `${who} ${task === 'reassess' ? 'reassessed' : 'recorded NIBP'}: BP ${obs.bp[0]}/${obs.bp[1]}, HR ${obs.hr}, SpO₂ ${obs.spo2}% (${Math.floor(p.age)}s).`
      );
    } else {
      setFeedback(s, who, task, `${who} started NIBP cuff inflation (${p.equipment.nibpCycle.cuffPressure} mmHg)...`);
    }
  } else if (task === 'check_patient_verbal') {
    const line = runLiveVerbalCheck(p, r);
    p.noticed = true;
    if (s.conv) {
      const beforeLen = s.conv.history.length;
      appendConvLine(s, {
        speaker: line.speaker,
        text: line.text,
        translation: line.translation,
        kind: 'patient'
      });
      syncConvHistoryToTranscript(s, beforeLen);
    }
    setFeedback(s, who, task, `${who} checked in with ${p.name}: "${line.translation}"`);
  } else if (task === 'position_supine') {
    if (!p.equipment.supinePositioned) {
      p.equipment.supinePositioned = true;
      if (!p.base.unsurvivable) {
        p.physiology.preload = clamp(p.physiology.preload + 5, 10, 100);
        p.stability = clamp(p.stability + 3, 0, p.initial + 8);
      }
    }
    recordFinding(p, 'positioning', 'Positioning', 'Supine / slight leg elevation to support venous return', who);
    setFeedback(s, who, task, `${who} positioned ${p.name} flat with lower limbs supported.`);
  } else if (task === 'prep_access_kit' || task === 'equipment_ready') {
    p.equipment.kitPrepared = true;
    p.equipment.kitPreparedBy = who;
    if (p.treatmentWorkflow && p.treatmentWorkflow.selectedAgent) {
      p.treatmentWorkflow.preparedAgent = p.treatmentWorkflow.selectedAgent;
      p.treatmentWorkflow.preparedBy = who;
      p.treatmentWorkflow.preparedAt = Math.floor(p.age);
    }
    recordFinding(p, 'equipment', 'Equipment & Kit', 'Treatment line & monitoring kit prepared in reach', who);
    setFeedback(s, who, task, `${who} prepared clinical kit and treatment line ready.`);
  } else if (task === 'prep_carry_transfer') {
    recordFinding(p, 'transfer', 'Stairwell Transfer', 'Carry sheet & stairwell descent coordinated with Jonas', who);
    setFeedback(s, who, task, `${who} coordinated carry transfer down the 2nd-floor stairs with Jonas.`);
  } else if (task === 'history') {
    const histDetail = `${p.base.symptomHistory || 'Patient reports dizziness.'} Fictional test flag: ${p.treatmentFlag}.`;
    if (!p.enquiriesAsked.includes('onset')) p.enquiriesAsked.push('onset');
    if (!p.enquiriesAsked.includes('meds_allergies')) p.enquiriesAsked.push('meds_allergies');
    recordFinding(p, 'history', 'History', histDetail, r);
    setFeedback(s, who, task, `${who} recorded symptom history (${Math.floor(p.age)}s).`);
  } else if (task === 'assessment') {
    const exam = (p.base.examFindings || ['Responsive, airway clear.']).join(' · ');
    if (!p.enquiriesAsked.includes('perfusion')) p.enquiriesAsked.push('perfusion');
    recordFinding(p, 'assessment', 'Assessment', exam, r);
    setFeedback(s, who, task, `${who} completed physical assessment (${Math.floor(p.age)}s).`);
  } else if (task === 'share_findings') {
    p.communications.push({ type: 'share_findings', actor: who, at: Math.floor(p.age) });
    const live = computeLivePhysiology(p);
    const trend =
      p.observationLog.length >= 2
        ? `BP ${p.observationLog[0].bp.join('/')} → ${p.observationLog.at(-1).bp.join('/')}`
        : p.measured
          ? `BP ${p.measured.bp.join('/')}, HR ${p.measured.hr}`
          : p.equipment.ecgConnected
            ? `HR ${live.hr} bpm (no NIBP yet)`
            : 'Observations pending';
    recordFinding(p, 'trend', 'Shared Trend', trend, r);
    setFeedback(s, who, task, `${who} cross-checked findings with partner (${trend}).`);
  } else if (task === 'lead_review') {
    p.noticed = true;
    p.communications.push({ type: 'lead_review', actor: who, at: Math.floor(p.age) });
    setFeedback(s, who, task, `Liv reviewed clinical trend and receiving plan (${Math.floor(p.age)}s).`);
  } else if (task === 'urgent_support' || task === 'pre_alert_hospital') {
    const firstEscalation = !p.escalated;
    p.escalated = true;
    p.communications.push({ type: task, actor: who, at: Math.floor(p.age) });
    if (firstEscalation && !p.base.unsurvivable) {
      p.stability = clamp(p.stability + 5, 0, p.initial + 8);
      p.drift = Number((p.drift * 0.85).toFixed(4));
      p.physiology.preloadDrift = Number((p.physiology.preloadDrift * 0.85).toFixed(4));
      p.physiology.toneDrift = Number((p.physiology.toneDrift * 0.85).toFixed(4));
    }
    recordFinding(p, 'pre_alert', 'Hospital Pre-Alert', 'Notaufnahme bay notified ahead of arrival', who);
    setFeedback(s, who, task, `${who} radioed pre-alert to receiving Notaufnahme (${Math.floor(p.age)}s).`);
  } else if (task === 'handover') {
    p.communications.push({ type: 'handover', actor: who, at: Math.floor(p.age) });
    setFeedback(s, who, task, `${who} compiled and signed the digital receiving protocol.`);
  } else {
    setFeedback(s, who, task, `${who}: ${taskNames[task] || task}.`);
  }

  log(s, `${who}: ${taskNames[task] || task}.`);
}

function stepSlice(s, dt) {
  s.clockSeconds += dt;
  if (s.mdt) stepMdtTimers(s.mdt, dt, s.shiftState, s.clockSeconds);
  const activePatient = s.patient && patientLocation(s.patient) !== 'receiving_staff' && !fictionalLoss(s.patient);
  if (s.inventory) stepDeviceSimulation(s.inventory, activePatient ? s.patient : null, dt);
  const x = scenes[s.index];
  const convSpec = getConvSpec(x, s);

  // Measure active unpaused duration per incident phase (V0.5 Section 7 & 17D)
  if (x) {
    const phaseKey = convSpec?.phase || x.phase || 'other';
    if (!s.phaseDurations) s.phaseDurations = {};
    s.phaseDurations[phaseKey] = Number(((s.phaseDurations[phaseKey] || 0) + dt).toFixed(3));
  }

  // Advance pause-safe conversation/journey timers separately from raw wall-clock Date.now()
  if (s.conv) {
    s.conv.elapsedSeconds = (s.conv.elapsedSeconds || 0) + dt;
    s.conv.idleSeconds = (s.conv.idleSeconds || 0) + dt;
    s.conv.readingSeconds = Math.max(0, (s.conv.readingSeconds ?? 0) - dt);
    if (s.conv.quiet && s.conv.advanceHoldSeconds === null) {
      s.conv.quietElapsedSeconds = (s.conv.quietElapsedSeconds || 0) + dt;
    }
    if (typeof s.conv.advanceHoldSeconds === 'number') {
      s.conv.advanceHoldSeconds = Math.max(0, s.conv.advanceHoldSeconds - dt);
    }
  }

  if (activePatient) {
    const p = s.patient;
    stepClinicalPhysiology(p, dt, (obs, actor, source) => {
      if (!p.completed.includes('measure')) p.completed.push('measure');
      if (!p.completed.includes('nibp_measure')) p.completed.push('nibp_measure');
      if (!s.findingsLedger) s.findingsLedger = { observed: [], documented: [], communicated: [] };
      const nibpEntry = {
        key: 'nibp_obs',
        id: `nibp_${p.observationLog.length}`,
        source,
        actor,
        value: `BP ${obs.bp[0]}/${obs.bp[1]} mmHg (MAP ${obs.map}), HR ${obs.hr}, SpO₂ ${obs.spo2}%`,
        at: Math.floor(p.age),
        patientId: p.variant,
        patientInstanceId: p.patientInstanceId,
        incidentId: p.incidentId
      };
      s.findingsLedger.observed.push(nibpEntry);
      s.findingsLedger.documented.push(nibpEntry);
      setFeedback(
        s,
        actor,
        source,
        `${actor} NIBP complete: BP ${obs.bp[0]}/${obs.bp[1]} mmHg, HR ${obs.hr} bpm, SpO₂ ${obs.spo2}% (${Math.floor(p.age)}s).`
      );
      log(s, `${actor}: NIBP ${obs.bp[0]}/${obs.bp[1]} (${Math.floor(p.age)}s).`);
      s.actionRev++;
    });

    // Subtle spontaneous patient cues during transport (coexist with banter without force-ending scene)
    if (p.kind === 'evening' && x && x.id >= '08.06' && x.id <= '08.08' && s.conv) {
      if (p.stability < p.initial - 8 && !p._mildSpoken) {
        p._mildSpoken = true;
        p.lastCueAt = p.age;
        const line = {
          speaker: p.name,
          text: 'Entschuldigung... mir dreht sich gerade wieder ein bisschen.',
          translation: 'Excuse me... things are spinning a little again right now.',
          kind: 'patient'
        };
        const beforeLen = s.conv.history.length;
        appendConvLine(s, line);
        syncConvHistoryToTranscript(s, beforeLen);
        p.patientDialogueLog.push({
          at: Math.floor(p.age),
          askedBy: 'Spontaneous',
          topic: 'drift_cue_mild',
          speaker: p.name,
          text: line.text,
          translation: line.translation
        });
        s.actionRev++;
      } else if (p.stability < p.initial - 16 && !p._modSpoken) {
        p._modSpoken = true;
        p.lastCueAt = p.age;
        const line = {
          speaker: p.name,
          text: 'Entschuldigung... mir wird gerade ziemlich flau und kalt.',
          translation: 'Excuse me... Im feeling quite faint and cold right now.',
          kind: 'patient'
        };
        const beforeLen = s.conv.history.length;
        appendConvLine(s, line);
        syncConvHistoryToTranscript(s, beforeLen);
        p.patientDialogueLog.push({
          at: Math.floor(p.age),
          askedBy: 'Spontaneous',
          topic: 'drift_cue_moderate',
          speaker: p.name,
          text: line.text,
          translation: line.translation
        });
        s.actionRev++;
      }
    }
  }

  for (const r of roles) {
    if (fictionalLoss(s.patient)) break;
    if (s.pending[r]) {
      s.pending[r].remaining -= dt;
      if (s.pending[r].remaining <= 0) completeTask(s, r, s.pending[r].task);
    }
  }
}

export function getPhysicalGate(s) {
  const sceneId = scenes[s.index]?.id;
  const p = s.patient;
  const route = INCIDENT_ROUTES[p?.kind];
  if (!route || fictionalLoss(p)) return null;
  if (sceneId === route.handover && patientLocation(p) !== 'receiving_staff') return {
    required: 'patient_movement',
    direction: 'unload',
    targetScene: route.handover,
    message: 'Prepare the stretcher, confirm the unload with your partner, then move into receiving and transfer care.'
  };
  if (sceneId !== route.loading || patientLocation(p) === 'in_ambulance') return null;
  return {
    required: 'patient_movement',
    direction: 'load',
    targetScene: route.departure,
    message: 'Complete cooperative Kartsana stretcher loading and securement before departure.'
  };
}

function beginLossClosure(s, x, route, now) {
  const base = conversationRegistry[x.id];
  const atBay = x.id === route.handover;
  const inTransit = route.transport.includes(x.id) && !atBay;
  const outcome = atBay ? 'loss_at_bay' : inTransit ? 'loss_in_transit' : 'loss_on_scene';
  const location = {
    ...base.location,
    ...(inTransit ? { id: 'incident_safe_stop', name: 'Stationary ambulance · Safe stopping area' } : {}),
    subtitle: 'Waiting for dispatch', moving: false, driverRole: null
  };
  if (atBay) {
    location.name = route.hospital + ' · Receiving bay';
    location.id = conversationRegistry[route.handover].location.id + '_receiving_bay';
  }
  s.incidentStage = { scene: route.handover, outcome, location };
  s.patient.equipment.nibpCycle = null;
  archiveObsoleteProcedures(s, 'incident_route_closed', true);
  s.index = scenes.findIndex(scene => scene.id === route.handover);
  enter(s, now);
  s.rev++;
}

export function tick(s, now = Date.now()) {
  if (!Number.isFinite(now)) throw Error('Invalid simulation time');
  const rawDt = Math.max(0, (now - s.lastTick) / 1000);
  s.lastTick = Math.max(s.lastTick, now);
  if (
    s.finished ||
    !roles.every(r => isRoleOnline(s,r,now)) ||
    roles.some(r => s.paused[r])
  ) {
    return;
  }

  const accumulated = (s.clockRemainder || 0) + clamp(rawDt, 0, 12);
  s.clockRemainder = accumulated;
  let steps = 0;
  while (s.clockRemainder + 1e-9 >= 0.25 && !s.finished) {
    const stepTime=now-(accumulated-(steps+1)*0.25)*1000;
    // Recognize already-established outcome/location changes before progressing
    // physiology; a passive read still cannot trigger either transition.
    processSceneProgress(s,stepTime-250,true);
    if(s.finished)break;
    s.clockRemainder = Math.max(0,Number((s.clockRemainder - 0.25).toFixed(9)));
    stepSlice(s, 0.25);
    steps++;
    processSceneProgress(s,stepTime);
  }
  if (s.finished) s.clockRemainder = 0;
  s.lastTick = Math.max(s.lastTick, now);
  if (steps) s.rev++;
}

function processSceneProgress(s, now, routesOnly=false) {
  const x = scenes[s.index];
  if (!x) return;
  const route = INCIDENT_ROUTES[s.patient?.kind];
  if (route && fictionalLoss(s.patient) && !s.incidentStage?.outcome.startsWith('loss_')) {
    beginLossClosure(s, x, route, now);
    return;
  }
  if (route && x.id === route.handover && !s.incidentStage && patientLocation(s.patient) !== 'receiving_staff') {
    // Older saves may be parked at the handover anchor without this phase.
    if (patientLocation(s.patient) !== 'in_ambulance') s.index = scenes.findIndex(scene => scene.id === route.loading);
    enter(s, now);
    s.rev++;
    return;
  }
  const convSpec = getConvSpec(x, s);
  const anyPending = roles.some(r => s.pending[r]);
  const cuffRunning = Boolean(s.patient?.equipment?.nibpCycle);
  const hasActiveProcedure = Object.values(s.procedures?.active || {}).some(pr => pr.status === 'in_progress');
  const physGate = getPhysicalGate(s);
  const captionsRead = roles.every(role => s.accessibility?.[role]?.readingSpeed !== 'manual' ||
    (s.captionAcks?.[role]?.conversation === s.conv?.id && s.captionAcks[role].seq >= s.conv.history.length));

  // Unmistakable critical clinical deterioration interrupts ongoing transport banter immediately
  if (
    s.patient?.kind === 'evening' &&
    s.patient.stability < 36 &&
    x.id >= '08.05' &&
    x.id <= '08.08' &&
    !anyPending
  ) {
    s.patient.interrupted = true;
    s.patient.criticalTransport = true;
    s.patient.clinicalEvents.push({ type: 'urgent_interrupt', at: Math.floor(s.patient.age) });
    if (convSpec && s.conv) {
      const beforeLen = s.conv.history.length;
      interruptActiveConversation(s, convSpec, 'critical_deterioration', {
        speaker: 'Corpuls C3',
        kind: 'interrupt',
        text: 'CRITICAL ALARM — acute haemodynamic deterioration requires immediate intervention.'
      });
      syncConvHistoryToTranscript(s, beforeLen);
    }
    setFeedback(s, 'Corpuls C3', 'urgent_interrupt', 'CRITICAL: Acute change in patient condition — conversation interrupted.');
    log(s, 'Patient requires urgent attention; conversation interrupted.');
    s.index = scenes.findIndex(q => q.id === '08.09');
    enter(s, now);
    return;
  }

  if (route?.transport.includes(x.id) && s.patient.stability < 32 && !s.incidentStage) {
    s.patient.criticalTransport = true;
    s.incidentStage = { scene: x.id, outcome: 'critical_transport' };
    startSceneConversation(s, getConvSpec(x, s), now);
    syncConvHistoryToTranscript(s, 0);
    s.actionRev++;
    return;
  }

  if(routesOnly)return;
  // V0.5–V0.7.2 Multi-Node Conversation scene progression (respects active procedures & physical loading gate!)
  if (convSpec && s.conv) {
    if (
      typeof s.conv.advanceHoldSeconds === 'number' &&
      s.conv.advanceHoldSeconds <= 0 &&
      captionsRead &&
      !anyPending &&
      !cuffRunning &&
      !hasActiveProcedure &&
      !physGate
    ) {
      advanceScene(s, now);
      return;
    }
    if (
      s.conv.quiet &&
      s.conv.advanceHoldSeconds === null &&
      (s.conv.quietElapsedSeconds ?? 0) >= (convSpec.quietAdvanceSeconds ?? 10) &&
      !(s.conv.readingSeconds > 0) &&
      captionsRead &&
      !anyPending &&
      !cuffRunning &&
      !hasActiveProcedure &&
      !physGate
    ) {
      advanceScene(s, now);
      return;
    }

    const idleSec = s.conv.idleSeconds ?? 0;
    const elapsedSec = s.conv.elapsedSeconds ?? 0;
    const shouldArriveInterrupt = convSpec.flexibleWhileActive
      ? idleSec >= (convSpec.idleArrivalSeconds ?? 95) ||
        (convSpec.maxDurationSeconds && elapsedSec >= convSpec.maxDurationSeconds)
      : Boolean(convSpec.maxDurationSeconds && elapsedSec >= convSpec.maxDurationSeconds && idleSec >= 18);

    if (shouldArriveInterrupt && s.conv.advanceHoldSeconds === null && captionsRead && !(s.conv.readingSeconds > 0) && !anyPending && !cuffRunning && !hasActiveProcedure && !physGate) {
      const beforeLen = s.conv.history.length;
      interruptActiveConversation(s, convSpec, 'environmental_progression', convSpec.interruptOnTimeout || null);
      syncConvHistoryToTranscript(s, beforeLen);
      if (s.conv.history.length > beforeLen) enterConversationNode(s, convSpec, 'ADVANCE_SCENE', now);
      else advanceScene(s, now);
      return;
    }
    return;
  }

  // Legacy Chapters 01–07 & 09–10 scene progression
  if (hasTurns(x) && roles.every(r => s.ready[r]) && !anyPending && !hasActiveProcedure && !physGate && now >= s.advanceAt) {
    resolveLegacyScene(s, now);
  } else if (!hasTurns(x) && roles.every(r => s.ready[r]) && !anyPending && !hasActiveProcedure && !physGate) {
    resolveLegacyScene(s, now);
  }
}

function finishCase(s) {
  const p = s.patient;
  if (!p) return;
  archiveObsoleteProcedures(s, 'case_closed', true);
  const lossRoute = s.incidentStage?.outcome.startsWith('loss_') ? s.incidentStage.outcome : null;
  const outcome =
    p.stability <= 0 || (p.base.unsurvivable && p.stability < 25)
      ? 'critical loss (fictional)'
      : p.stability < 32
        ? 'critical instability'
        : p.stability < 60
          ? 'ongoing concern'
          : 'handover';

  const patInstId = p.patientInstanceId;
  const rawLedger = s.findingsLedger || { observed: [], documented: [], communicated: [] };
  const observedForPat = (rawLedger.observed || []).filter(f => !patInstId || !f.patientInstanceId || f.patientInstanceId === patInstId);
  const procs = (s.procedures?.history || []).filter(pr => !patInstId || !pr.patientInstanceId || pr.patientInstanceId === patInstId);
  const hasBp = p.observationLog.length > 0;
  const hasHistory =
    p.enquiriesAsked.includes('onset') ||
    p.completed.includes('history') ||
    observedForPat.some(f => f.key === 'onset' || f.key === 'history' || f.id === 'onset' || f.id === 'history');
  const hasMeds =
    p.enquiriesAsked.includes('meds_allergies') ||
    p.completed.includes('history') ||
    observedForPat.some(f => f.key === 'meds_allergies' || f.id === 'meds_allergies');
  const hasAssessment =
    p.enquiriesAsked.includes('perfusion') ||
    p.completed.includes('assessment') ||
    procs.some(pr => (pr.type === 'physical_assessment' || pr.type === 'bleeding_control') && pr.status === 'completed');

  const omissions = [];
  if (!hasHistory) omissions.push('history');
  if (!hasMeds && p.kind === 'evening') omissions.push('meds_allergies');
  if (!hasAssessment) omissions.push('assessment');
  if (!hasBp) omissions.push('measure');
  const claims = s.convMemory.handoverClaims?.filter(c => c.patientInstanceId === p.patientInstanceId) ?? [];
  if (!lossRoute && !p.completed.includes('handover') && !claims.length) {
    omissions.push('handover');
  }

  const missedPriorities = [];
  if (!hasBp) missedPriorities.push('no_documented_blood_pressure');
  if (!hasMeds && p.kind === 'evening') missedPriorities.push('medications_allergies_not_checked');
  if (p.delay) missedPriorities.push('delayed_reassessment_interval');
  if (p.missedCue) missedPriorities.push('mentioned_cue_not_verified');
  if (p.base.escalationNeeded && p.stability < 58 && !p.escalated) {
    missedPriorities.push('escalation_not_pre_alerted');
  }

  const handoverSummary = lossRoute ? null : evaluateHandoverSummary(s);
  const intervals = [];
  for (let i = 1; i < p.observationLog.length; i++) {
    intervals.push(p.observationLog[i].at - p.observationLog[i - 1].at);
  }

  const underlyingSeverity = p.base.unsurvivable
    ? 'overwhelming'
    : p.base.course === 'stable'
      ? 'stable_baseline'
      : p.base.course === 'deteriorating'
        ? 'progressive_instability'
        : 'variable';

  const avoidableFactors = [];
  if (!hasBp) avoidableFactors.push('No NIBP cuff pressure recorded before incident closure.');
  if (p.delay) avoidableFactors.push('Extended unmonitored transport interval during physiological drift.');
  if (p.missedCue) avoidableFactors.push('Spoken or physical patient change went unverified by reassessment.');
  if (p.adverseEvents.length > 0) {
    avoidableFactors.push(`Adverse protocol effect: ${p.adverseEvents.map(a => a.detail).join('; ')}`);
  }
  if (handoverSummary?.bluffedCount > 0) {
    avoidableFactors.push('Unverified or conflicting claims made during receiving handover.');
  }

  const caseDrivenFactors =
    p.base.unsurvivable
      ? ['Underlying catastrophic injury pattern (fictional) exceeded pre-hospital survivability even with attentive care.']
      : p.base.course === 'deteriorating'
        ? ['Progressive underlying preload/vasomotor decline required active reassessment, escalation and protocol intervention.']
        : p.base.course === 'recurring'
          ? ['Intermittent positional/preload drift caused recurring symptoms during transit.']
          : ['Benign self-limiting presentation remained haemodynamically stable without intervention.'];

  if (lossRoute) {
    const stretcher = s.inventory.devices.kartsana_stretcher;
    stretcher.state = 'empty_after_incident_closure';
    stretcher.railsUp = false;
    stretcher.beltsLatched = false;
    stretcher.coordinatedBy = [];
  }
  s.outcomes.push({
    kind: p.kind,
    patientName: p.name,
    course: p.base.course ?? 'variable',
    outcome,
    route: lossRoute ?? (p.criticalTransport ? 'critical_transport' : 'ordinary_transport'),
    finalLocation: patientLocation(p),
    physicalClosure: lossRoute ? {fictional:true, recordedLocation:patientLocation(p), custody:'incident_support_team', crewEquipmentReleased:true} : null,
    delay: p.delay,
    complaint: p.complaint,
    omissions,
    missedPriorities,
    enquiriesAsked: [...p.enquiriesAsked],
    observationCount: p.observationLog.length,
    observationTimeline: p.observationLog,
    reassessmentIntervals: intervals,
    communications: p.communications,
    tasks: p.completed,
    treatmentLog: p.treatmentLog ?? [],
    adverseEvents: p.adverseEvents ?? [],
    personality: p.personality,
    clinicalEvents: p.clinicalEvents ?? [],
    handoverStyle: lossRoute ? 'incident_closure' : handoverSummary?.classification ?? p.handoverStyle ?? 'standard',
    handoverDetail: handoverSummary,
    underlyingSeverity,
    avoidableFactors,
    caseDrivenFactors
  });
  if (s.shiftState) {
    const shortOutcome =
      outcome.includes('loss')
        ? 'loss'
        : outcome.includes('critical')
          ? 'critical'
          : outcome.includes('concern')
            ? 'concern'
            : 'stabilised';
    s.shiftState.patientOutcomes[p.kind] = shortOutcome;
    s.shiftState.crewExperience.incidentsCompleted = (s.shiftState.crewExperience.incidentsCompleted || 0) + 1;
    if (p.kind === 'trauma') {
      s.shiftState.crewExperience.traumaHandled = true;
      s.shiftState.emotionalContext.traumaOutcome = shortOutcome;
      s.shiftState.emotionalContext.tone = shortOutcome === 'loss' ? 'quiet' : 'reflective';
    }
    for (const om of omissions) {
      if (!s.shiftState.incompleteProcedures.includes(`${p.kind}:${om}`)) {
        s.shiftState.incompleteProcedures.push(`${p.kind}:${om}`);
      }
    }
  }
  if (releasePatientEquipment(s.inventory, p, true)) log(s, 'The crew disconnects and secures its equipment as this fictional incident route closes.');
  log(s, `Case closed: ${outcome} (${handoverSummary?.classification ?? 'standard'}).`);
  s.patient = null;
}

function advanceScene(s, now) {
  const x = scenes[s.index];
  if (x?.caseEnd) finishCase(s);
  const nextScene = scenes[s.index + 1];
  const endsPractice =
    s.isPractice && s.practiceChapter && (!nextScene || nextScene.chapter !== s.practiceChapter);
  if ((s.mode === 'pilot' && x?.id === '08.10') || (s.mode === 'opening' && x?.id === '01.02') || endsPractice) {
    s.finished = true;
    s.actionRev++;
    s.rev++;
    return;
  }
  s.index++;
  enter(s, now);
  s.rev++;
}

function resolveLegacyScene(s, now) {
  const x = scenes[s.index];
  const chosen = roles.map(
    r => s.committedChoices?.[r] ?? (x.choices[r] || []).find(o => o.id === s.choices[r])
  );

  for (let i = 0; i < 2; i++) {
    const v = chosen[i];
    if (
      v?.event &&
      !['reach', 'hug', 'hold_hands', 'epilogue', 'quiet_joke', 'care', 'banter', 'notice', 'assumption', 'delegate'].includes(v.event) &&
      !s.memories.includes(v.event)
    ) {
      s.memories.push(v.event);
    }
    if (v && !hasTurns(x)) log(s, `${roles[i]}: ${v.text}`);
  }

  const both = key => chosen.every(v => v?.event === key);

  if (x.joint && s.patient) {
    s.patient.handoverStyle = both('structured_handover')
      ? 'structured_joint'
      : chosen.some(v => v?.event === 'transparent_handover')
        ? 'transparent_joint'
        : chosen.every(v => v?.event === 'assumption')
          ? 'brief_assumed'
          : 'mixed_handover';
  }

  if (x.mutual === 'near_collision' && both('reach') && s.nearCount < 2) {
    s.nearCount++;
    log(s, 'Both reach at once, briefly come unexpectedly close, then move apart laughing. No kiss.');
  }
  if (x.mutual === 'hug' && both('hug')) {
    log(s, 'Both accept a brief hug while parked.');
  }
  if (x.mutual === 'hold_hands' && both('hold_hands')) {
    log(s, 'Both accept holding hands after duty.');
  }
  if (x.mutual === 'quiet_joke' && both('quiet_joke')) {
    log(s, 'Both share a quiet joke; routine care remains available.');
  }

  if (x.caseEnd) finishCase(s);
  if (s.mode === 'pilot' && x.id === '08.10') {
    s.finished = true;
    s.actionRev++;
    return;
  }
  if (x.id === '09.04' && !both('epilogue')) {
    s.finished = true;
    s.actionRev++;
    return;
  }
  s.index++;
  enter(s, now);
}

export function act(s, role, input, now = Date.now()) {
  if (!roles.includes(role)) throw Error('Invalid role');
  validateAction(input);
  tick(s, now);
  s.presence[role] = Math.max(s.presence[role] || 0, now);
  return runAtomicAction(s, role, input, () => applyAction(s, role, input, now));
}

function applyAction(s, role, input, now) {

  if (input.type === 'pause') {
    s.paused[role] = Boolean(input.value);
    s.actionRev++;
    s.rev++;
    return;
  }
  if (input.type === 'accessibility') {
    const patch = input.prefs || {};
    const prefs = {};
    for (const key of ['hintsEnabled', 'reducedMotion']) {
      if (typeof patch[key] === 'boolean') prefs[key] = patch[key];
    }
    if (['relaxed', 'normal', 'fast', 'manual'].includes(patch.readingSpeed)) prefs.readingSpeed = patch.readingSpeed;
    if (['low', 'standard'].includes(patch.injuryIntensity)) prefs.injuryIntensity = patch.injuryIntensity;
    s.accessibility ??= { michael: {}, liv: {} };
    s.accessibility[role] = { ...s.accessibility[role], ...prefs };
    s.actionRev++;
    s.rev++;
    return;
  }
  if (input.type === 'caption_ack') {
    if (input.conversation !== s.conv?.id) throw Error('Conversation changed');
    const seq = Number(input.seq);
    if (!Number.isInteger(seq) || seq < 0 || seq > s.conv.history.length) throw Error('Invalid caption position');
    s.captionAcks ??= {};
    s.captionAcks[role] = { conversation: s.conv.id, seq };
    s.rev++;
    return;
  }
  if (s.finished) throw Error('Shift completed');

  const x = scenes[s.index];
  if (input.scene !== x.id) throw Error('Scene changed; refresh and try again');
  if (!s.tokens.liv) throw Error('Waiting for second player');
  if (roles.some(r => s.paused[r]) || !roles.every(r => isRoleOnline(s,r,now))) {
    throw Error('Shift paused or partner reconnecting');
  }

  const convSpec = getConvSpec(x, s);

  // V0.5 Multi-Node Conversation Reply
  if (s.incidentStage?.outcome.startsWith('loss_') && !['reply', 'mdt_radio'].includes(input.type)) {
    throw Error('Patient care has reached scripted incident closure');
  }
  if (input.type === 'reply' && convSpec && s.conv) {
    if (s.conv.quiet || !s.conv.nodeId) {
      throw Error('Conversation is currently quiet');
    }
    if (input.nodeId !== undefined && input.nodeId !== s.conv.nodeId) {
      throw Error('Conversation moved to another node; stale response rejected');
    }
    if (input.nodeRev !== undefined && Number(input.nodeRev) !== s.conv.nodeRev) {
      throw Error('Stale conversation revision rejected');
    }

    const node = convSpec.nodes[s.conv.nodeId];
    if (!node || (node.speaker !== role && node.speaker !== 'joint')) {
      throw Error('Not your turn to speak');
    }

    const available = getAvailableNodeChoices(s, convSpec, role);
    const opt = available.find(item => item.id === input.choice);
    if (!opt) throw Error('Invalid or unavailable choice');

    const beforeLen = s.conv.history.length;
    s.convMemory.committedChoices.push(opt.id);
    s.conv.prevChoiceId = opt.id;
    s.conv.prevSpeaker = role;
    s.conv.exchangeCount++;
    s.conv.idleSeconds = 0;
    s.conv.readingSeconds = 0;

    appendConvLine(
      s,
      {
        speaker: opt.kind === 'action' ? 'Scene' : roleLabel(role),
        text: opt.text,
        translation: opt.translation,
        direction: opt.direction,
        kind: opt.kind || 'speech',
        ...(opt.expression ? { expression: opt.expression } : {})
      },
      { choiceId: opt.id, nodeId: s.conv.nodeId }
    );
    log(s, `${role}: ${opt.renderedText}`);

    applyMemoryEffects(s, opt, x.id);

    if (opt.clinicalEffect) {
      const ce = opt.clinicalEffect;
      if (s.patient && ce.assumption) {
        s.patient.attention++;
        s.patient.clinicalEvents.push({
          type: 'unverified_assumption',
          choiceId: opt.id,
          actor: role,
          at: Math.floor(s.patient.age)
        });
      }
      if (s.patient && ce.mentionCue) {
        s.patient.lastCueAt = s.patient.age;
        s.patient.clinicalEvents.push({
          type: 'cue_mentioned',
          choiceId: opt.id,
          actor: role,
          at: Math.floor(s.patient.age)
        });
      }
      if (ce.handoverClaim) {
        s.convMemory.handoverClaims.push({
          ...ce.handoverClaim,
          actor: role,
          choiceId: opt.id,
          patientInstanceId: s.patient?.patientInstanceId || null,
          incidentId: s.patient?.incidentId || s.mdt?.incidentId || null
        });
      }
    }

    if (Array.isArray(opt.autoExchange)) {
      for (const autoLine of opt.autoExchange) {
        appendConvLine(s, {
          speaker: autoLine.speaker,
          text: autoLine.text,
          ...(autoLine.translation ? { translation: autoLine.translation } : {}),
          ...(autoLine.expression ? { expression: autoLine.expression } : {}),
          ...(typeof autoLine.delayMs === 'number' ? { delayMs: autoLine.delayMs } : {}),
          kind: autoLine.kind || 'auto'
        });
        log(s, `${autoLine.speaker.toLowerCase()}: ${autoLine.text}`);
      }
    }

    const nextTarget = resolveNextTarget(opt.next, {
      memory: s.convMemory,
      patient: s.patient,
      conv: s.conv,
      state: s
    });
    enterConversationNode(s, convSpec, nextTarget, now);
    syncConvHistoryToTranscript(s, beforeLen);

    s.actionRev++;
    s.rev++;
    return;
  }

  // Legacy turnFirst reply (if any non-Ch8 scene uses turnFirst)
  if (input.type === 'reply') {
    if (!hasTurns(x) || legacyTurn(s, x) !== role || s.pending[role]) {
      throw Error('Not your response yet or action in progress');
    }
    const o = legacyChoicesFor(s, x, role).find(item => item.id === input.choice);
    if (!o) throw Error('Invalid choice');

    s.choices[role] = o.id;
    s.committedChoices[role] = o;
    s.ready[role] = true;
    s.beat.push({ speaker: roleLabel(role), text: o.text });
    log(s, `${role}: ${o.text}`);

    if (o.action) {
      const repeatable = isRepeatableTask(o.action);
      const alreadyDone = Boolean(s.tasks[o.action]) && !repeatable;
      const partnerRunningSame = roles.some(r => s.pending[r]?.task === o.action);
      if (!alreadyDone && !partnerRunningSame) {
        s.pending[role] = { task: o.action, remaining: taskSpecs[o.action]?.duration ?? 2.5 };
      }
    }
    if (roles.every(r => s.ready[r])) {
      const anyPending = roles.some(r => s.pending[r]);
      s.advanceAt = now + (anyPending ? 3300 : 2400);
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  // Interactive Corpuls Monitor Control (usable at any time during active patient care)
  if (input.type === 'monitor_control') {
    if (!s.patient) throw Error('No active patient monitor');
    if (patientLocation(s.patient) === 'receiving_staff') throw Error('Receiving staff have accepted the patient');
    if (convSpec?.location?.driverRole === role) throw Error('Driver cannot operate clinical monitor while driving');
    if (s.conv) s.conv.idleSeconds = 0;
    const p = s.patient;
    const who = roleLabel(role);

    if (input.control === 'trigger_nibp') {
      if (!p.equipment.nibpCuffApplied) {
        throw Error('Attach NIBP cuff via interactive SpO₂ & NIBP Setup before cycling blood pressure');
      }
      const started = startNibpCycle(p, who, 'monitor_nibp', 5.5);
      if (!started) throw Error('NIBP cuff cycle already running');
      setFeedback(s, who, 'monitor_nibp', `${who} triggered Corpuls NIBP cuff inflation...`);
    } else if (input.control === 'set_auto_nibp') {
      const interval = Number(input.intervalSeconds);
      if (![0, 60, 120].includes(interval)) throw Error('Invalid Auto-NIBP interval');
      p.equipment.autoNibpSeconds = interval;
      p.equipment.nextAutoNibpAt = interval > 0 ? p.age + interval : null;
      p.communications.push({ type: 'auto_nibp_config', interval, actor: who, at: Math.floor(p.age) });
      setFeedback(
        s,
        who,
        'auto_nibp',
        interval > 0 ? `${who} set Corpuls Auto-NIBP to ${interval}s cycle.` : `${who} switched Corpuls NIBP to Manual.`
      );
    } else if (input.control === 'ack_alarm') {
      p.equipment.alarmPausedUntil = p.age + 60;
      setFeedback(s, who, 'ack_alarm', `${who} paused Corpuls audio alarm for 60s.`);
    } else {
      throw Error('Unknown monitor control');
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  // V0.5 Multi-Stage Cooperative Treatment Workflow (Select -> Verify Contra -> Prepare -> Administer -> Monitor/Note)
  if (input.type === 'treatment_stage') {
    const treatmentAllowed = Boolean(convSpec?.allowTreatment || x.allowTreatment || x.id === '08.09');
    if (!s.patient || !treatmentAllowed) throw Error('Treatment workflow unavailable');
    if (s.pending[role]) throw Error('Finish current hands-on action first');
    if (s.conv) s.conv.idleSeconds = 0;

    const p = s.patient;
    const wf = p.treatmentWorkflow;
    const who = roleLabel(role);
    const stage = input.stage;

    if (stage === 'select') {
      if (role !== 'liv') throw Error('Clinical lead selects protocol option');
      const f = formulary.find(a => a.id === input.agent);
      if (!f) throw Error('Unknown protocol option');
      wf.selectedAgent = f.id;
      wf.selectedAmount = input.amount && f.amounts.includes(input.amount) ? input.amount : (f.amounts.length === 1 ? f.amounts[0] : wf.selectedAmount || '');
      wf.selectedRoute = input.route && f.routeOptions.includes(input.route) ? input.route : (f.routeOptions.length === 1 ? f.routeOptions[0] : wf.selectedRoute || '');
      if (p.equipment.kitPrepared && !wf.preparedAgent) {
        wf.preparedAgent = f.id;
        wf.preparedBy = p.equipment.kitPreparedBy || 'Michael';
      }
      setFeedback(s, who, 'treatment_select', `Liv selected ${f.label} for protocol review.`);
    } else if (stage === 'verify_contra') {
      const { summary } = verifyTreatmentContraindications(p, role);
      setFeedback(s, who, 'verify_contra', `${who} verified protocol checks: ${summary}`);
    } else if (stage === 'prepare') {
      const targetId = input.agent || wf.selectedAgent;
      const f = formulary.find(a => a.id === targetId);
      if (!f) throw Error('Select a protocol option to prepare first');
      if (f.prepRequired) {
        throw Error('Active fictional medication requires interactive med_preparation procedure with independent partner verification');
      }
      wf.preparedAgent = f.id;
      wf.preparedBy = who;
      wf.preparedAt = Math.floor(p.age);
      setFeedback(s, who, 'treatment_prep', `${who} confirmed conservative monitoring plan ready.`);
    } else if (stage === 'administer') {
      if (role !== 'liv') throw Error('Clinical lead authorises and administers protocol');
      const elig = canAdministerMoreTreatments(p);
      if (!elig.allowed) throw Error(elig.reason);
      const agentId = input.agent || wf.selectedAgent;
      const amount = input.amount || wf.selectedAmount;
      const route = input.route || wf.selectedRoute;
      const f = formulary.find(a => a.id === agentId);
      if (!f || !f.amounts.includes(amount) || !f.routeOptions.includes(route)) {
        throw Error('Invalid protocol dose/route configuration');
      }
      if (f.prepRequired) {
        throw Error('Active fictional medication requires interactive med_preparation procedure with independent partner verification');
      }
      const dur = f.adminDurationSeconds ?? 1.2;
      s.pending[role] = {
        task: 'treatment_administer',
        remaining: dur,
        config: { id: f.id, amount, route },
        provenance: {
          preparedBy: wf.preparedBy || who,
          contraVerified: wf.contraVerified,
          contraVerifiedBy: wf.contraVerifiedBy
        }
      };
      setFeedback(s, 'Liv', 'treatment_admin', `Liv documenting conservative monitoring plan (${f.label})...`);
    } else if (stage === 'note_response') {
      wf.adverseRecognised = true;
      p.communications.push({ type: 'treatment_response_review', actor: who, at: Math.floor(p.age) });
      const detail =
        p.adverseEvents.length > 0
          ? `Adverse effect noted & flagged (${p.adverseEvents.at(-1).detail})`
          : 'Post-protocol physiological response reviewed';
      recordFinding(p, 'tx_response', 'Protocol Response Review', detail, who);
      setFeedback(s, who, 'tx_response', `${who}: ${detail}.`);
    } else {
      throw Error('Unknown treatment stage');
    }

    s.actionRev++;
    s.rev++;
    return;
  }

  // V0.7.1: Legacy combined treatment endpoint RETIRED to eliminate bypasses
  if (input.type === 'treatment') {
    throw Error('Legacy treatment endpoint retired — use interactive med_preparation procedure (or monitor_hold via treatment_stage)');
  }

  // Clinical & Operational Tasks (verbal enquiries, MDT comms, timed NIBP cycles; retired physical tasks rejected!)
  if (input.type === 'task') {
    const t = input.task;
    if (RETIRED_PHYSICAL_TASKS[t]) {
      throw Error(`Retired physical task '${t}' — use interactive '${RETIRED_PHYSICAL_TASKS[t]}' workspace instead`);
    }
    const allowedTasks = convSpec?.tasks || x.tasks || [];
    const spec = taskSpecs[t];
    if (s.pending[role]) throw Error('Finish current hands-on action first');
    if (!spec || !allowedTasks.includes(t)) throw Error('Task unavailable in this phase');
    if (spec.leadOnly && role !== 'liv') throw Error('Clinical lead only');
    if (spec.passengerOnly && convSpec?.location?.driverRole === role) {
      throw Error('Driver must keep hands and eyes on the road');
    }
    const repeatable = isRepeatableTask(t);
    if ((s.tasks[t] && !repeatable) || roles.some(r => s.pending[r]?.task === t)) {
      throw Error('Task already completed or in progress');
    }
    if (s.conv) s.conv.idleSeconds = 0;
    if (['nibp_measure', 'measure', 'reassess'].includes(t) && s.patient) {
      if (!s.patient.equipment.nibpCuffApplied) {
        throw Error('Attach NIBP cuff via interactive SpO₂ & NIBP Setup before cycling blood pressure');
      }
      if (s.patient.equipment.nibpCycle) throw Error('NIBP cuff is already inflating');
      const cuffDuration = t === 'nibp_measure' ? 5.5 : 2.3;
      startNibpCycle(s.patient, roleLabel(role), t, cuffDuration);
      s.pending[role] = { task: t, remaining: t === 'nibp_measure' ? 1.8 : 2.5 };
    } else {
      s.pending[role] = { task: t, remaining: spec.duration ?? 2.8 };
    }
    if (typeof s.conv?.advanceHoldSeconds === 'number') {
      s.conv.advanceHoldSeconds = Math.max(s.conv.advanceHoldSeconds, s.pending[role].remaining + 1.0);
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  // Legacy Chapters 01–07 & 09–10 Simultaneous Selection & Ready
  if (input.type === 'choose') {
    if (convSpec || hasTurns(x)) throw Error('Use the active conversation response');
    if (s.ready[role]) throw Error('Already confirmed');
    const o = legacyChoicesFor(s, x, role).find(item => item.id === input.choice);
    if (!o) throw Error('Invalid choice');
    s.choices[role] = o.id;
    s.committedChoices[role] = o;
    s.actionRev++;
    s.rev++;
    return;
  }

  if (input.type === 'ready') {
    if (convSpec || hasTurns(x)) throw Error('Ordinary dialogue commits immediately without Confirm');
    if (!s.choices[role]) throw Error('Select a response first');
    if (s.pending[role]) throw Error('Finish current action');
    s.ready[role] = true;
    if (roles.every(r => s.ready[r]) && !roles.some(r => s.pending[r])) {
      resolveLegacyScene(s, now);
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  // V0.7a–V0.7b Reusable Interactive Medical Procedure Engine (independent of conversational turn!)
  if (input.type === 'procedure') {
    if (convSpec?.location?.driverRole === role) {
      throw Error('Driver must keep hands and eyes on the road');
    }
    if (!s.procedures) s.procedures = createProcedureState();
    if (!s.inventory) s.inventory = createInventoryState();
    if (s.conv) s.conv.idleSeconds = 0;

    const envContext = buildEnvContext(x, convSpec, s.patient);
    const op = input.op;
    let feedbackText = '';
    if (op === 'start') {
      const inst = startProcedure(s, { type: input.procedureType, role, sceneId: x.id, envContext });
      feedbackText = `${roleLabel(role)} started ${inst.label}.`;
    } else if (op === 'engage') {
      engageProcedure(s, { instanceId: input.instanceId, role, action: input.action, payload: input.payload || {}, expectedRev: input.expectedRev, envContext });
      feedbackText = `${roleLabel(role)} is working on the current step.`;
    } else if (op === 'step' || op === 'verify') {
      const res = stepProcedure(s, {
        instanceId: input.instanceId,
        role,
        action: op === 'verify' ? 'verify' : input.action,
        payload: input.payload || {},
        expectedRev: input.expectedRev,
        envContext
      });
      res.inst.engagement = null;
      if (res.inst.engagements) delete res.inst.engagements[role];
      if (res.completed && res.inst.type === 'patient_movement' && patientLocation(s.patient) === 'receiving_staff') {
        s.patient.equipment.nibpCycle = null;
        archiveObsoleteProcedures(s, 'receiving_transfer', true);
        s.incidentStage = null;
        const handover = getConvSpec(x, s);
        s.shiftState.incidentPhase = handover.phase;
        startSceneConversation(s, handover, now);
        syncConvHistoryToTranscript(s, 0);
      }
      syncShiftContaminationFromInventory(s);
      feedbackText = res.feedback;
    } else if (op === 'interrupt') {
      const inst = interruptProcedure(s, {
        instanceId: input.instanceId,
        role,
        reason: input.reason || 'paused',
        emergency: Boolean(input.emergency)
      });
      feedbackText = `${roleLabel(role)} paused ${inst.label} (progress preserved).`;
    } else if (op === 'resume') {
      const inst = resumeProcedure(s, { instanceId: input.instanceId, role });
      feedbackText = `${roleLabel(role)} resumed ${inst.label}.`;
    } else if (op === 'cancel') {
      const inst = cancelProcedure(s, { instanceId: input.instanceId, role, emergency: Boolean(input.emergency) });
      feedbackText = `${roleLabel(role)} abandoned ${inst.label}.`;
    } else {
      throw Error(`Unknown procedure op: ${op}`);
    }

    setFeedback(s, roleLabel(role), `proc_${op}`, feedbackText);
    log(s, feedbackText);
    s.actionRev++;
    s.rev++;
    return;
  }

  // V0.7a–V0.7b Persistent Equipment Inventory, PAX Bags, Device Controls & Independent Granular Cleanup
  if (input.type === 'inventory') {
    if (convSpec?.location?.driverRole === role) {
      throw Error('Driver must keep hands and eyes on the road');
    }
    if (!s.inventory) s.inventory = createInventoryState();
    if (s.conv) s.conv.idleSeconds = 0;

    const envContext = buildEnvContext(x, convSpec, s.patient);
    const op = input.op;
    let feedbackText = '';
    if (op === 'move_equipment') {
      const targetId = input.equipmentId;
      const curBag = s.inventory.bags?.[targetId];
      const curDev = s.inventory.devices?.[targetId];
      const curLoc = curBag?.location || curDev?.location;
      if (
        !envContext.inVehicle &&
        !envContext.atStation &&
        (curLoc === 'ambulance_rack' || curLoc === 'ambulance_dock') &&
        (input.targetLocation === 'patient_side' || input.targetLocation === 'carried')
      ) {
        throw Error('Equipment is in the ambulance — use retrieve_bag to go fetch it from the rig');
      }
      const r = moveEquipmentLocation(s.inventory, targetId, input.targetLocation, role, envContext);
      feedbackText = `${roleLabel(role)} moved ${r.id} to ${r.location}.`;
    } else if (op === 'retrieve_bag') {
      const targetId = input.equipmentId || 'pax_circulation';
      const curBag = s.inventory.bags?.[targetId];
      const curDev = s.inventory.devices?.[targetId];
      const curLoc = curBag?.location || curDev?.location;
      if (!curLoc) throw Error(`Unknown equipment: ${targetId}`);
      if (curLoc === 'patient_side' || curLoc === 'carried') {
        feedbackText = `${targetId.replaceAll('_', ' ')} is already with the crew.`;
      } else if (!envContext.inVehicle && !envContext.atStation) {
        if (s.pending[role]) throw Error('Finish current hands-on action first');
        if (roles.some(k => s.pending[k]?.task === 'retrieve_bag' && s.pending[k]?.equipmentId === targetId)) {
          throw Error('Partner is already retrieving that equipment from the ambulance');
        }
        const dur = 4.5;
        s.pending[role] = { task: 'retrieve_bag', equipmentId: targetId, remaining: dur };
        feedbackText = `${roleLabel(role)} heading down to the ambulance to retrieve ${targetId.replaceAll('_', ' ')} (${dur}s)...`;
      } else {
        const r = moveEquipmentLocation(s.inventory, targetId, 'patient_side', role, envContext);
        feedbackText = `${roleLabel(role)} brought ${r.id.replaceAll('_', ' ')} to patient side.`;
      }
    } else if (op === 'transfer_item') {
      const r = transferBagItem(s.inventory, { ...input, actor: role, envContext });
      feedbackText = `${roleLabel(role)} moved ${r.qty}x ${r.item} from ${r.fromBag} to ${r.toBag}.`;
    } else if (op === 'control_device') {
      if (input.deviceId === 'kartsana_stretcher' && s.patient) {
        throw Error('Use the cooperative stretcher procedure during patient care');
      }
      const dev = controlMedicalDevice(s.inventory, {
        deviceId: input.deviceId,
        control: input.control,
        value: input.value,
        actor: role,
        envContext
      });
      feedbackText = `${roleLabel(role)} adjusted ${dev.label} (${input.control}).`;
      if (s.patient) {
        const detail = `${dev.label} · ${String(input.control).replaceAll('_', ' ')} set to ${String(input.value)}`;
        recordFinding(s.patient, `device_${input.deviceId}_${input.control}`, dev.label, detail, roleLabel(role));
        recordLedger(s, 'documented', { id: `device_${input.deviceId}_${input.control}`, source: 'device_control', detail, actor: roleLabel(role), scene: x.id });
      }
    } else if (op === 'cleanup_step') {
      const res = performGranularCleanupStep(s.inventory, {
        stepId: input.stepId,
        role,
        sceneId: x.id,
        clockSeconds: s.clockSeconds,
        envContext
      });
      syncShiftContaminationFromInventory(s);
      feedbackText = `${roleLabel(role)}: ${CLEANUP_PROCEDURES[input.stepId]?.label || input.stepId} (${res.remainingContamination.length} contaminated surfaces remaining).`;
      if (!res.complete) feedbackText += ` Stock remains incomplete: ${res.shortages.map(gap => `${gap.item.replaceAll('_', ' ')} short ${gap.missing}`).join(', ')}. Shortages recorded.`;
    } else {
      throw Error(`Unknown inventory op: ${op}`);
    }

    setFeedback(s, roleLabel(role), `inv_${op}`, feedbackText);
    log(s, feedbackText);
    s.actionRev++;
    s.rev++;
    return;
  }

  // V0.7a–V0.7.1 MDT & Radio Interactions + Partner Finding Sharing (context-enforced)
  if (input.type === 'mdt_radio') {
    if (convSpec?.location?.driverRole === role) {
      throw Error('Driver must keep hands and eyes on the road; passenger operates MDT');
    }
    if (!s.mdt) s.mdt = createMdtState();
    if (s.conv) s.conv.idleSeconds = 0;

    if (input.op === 'pre_alert_hospital' && !s.patient && !s.mdt.incidentId) {
      throw Error('Hospital pre-alert requires an active patient incident');
    }

    if (input.op === 'share_finding') {
      if (!s.findingsLedger) s.findingsLedger = { observed: [], documented: [], communicated: [] };
      const note = String(input.detail || 'Clinical update shared with partner').slice(0, 180);
      s.findingsLedger.communicated.push({
        from: role,
        text: note,
        at: Math.floor(s.clockSeconds),
        scene: x.id,
        patientInstanceId: s.patient?.patientInstanceId || null,
        incidentId: s.patient?.incidentId || s.mdt?.incidentId || null
      });
      setFeedback(s, roleLabel(role), 'mdt_share', `${roleLabel(role)} shared finding: ${note}`);
      log(s, `${roleLabel(role)} shared finding: ${note}`);
    } else {
      const res = handleMdtRadioAction(s.mdt, {
        op: input.op,
        detail: input.detail,
        actor: roleLabel(role),
        clockSeconds: s.clockSeconds
      });
      if (input.op === 'pre_alert_hospital' && s.patient) {
        s.patient.escalated = true;
      }
      setFeedback(s, roleLabel(role), 'mdt_radio', res.text);
      log(s, res.text);
    }
    s.actionRev++;
    s.rev++;
    return;
  }

  throw Error('Unknown action');
}

function pendingTaskLabel(pendingObj) {
  if (!pendingObj) return '';
  if (pendingObj.task === 'retrieve_bag') {
    return `Retrieving ${(pendingObj.equipmentId || 'PAX bag').replaceAll('_', ' ')} from ambulance`;
  }
  if (pendingObj.task === 'treatment_prepare') return 'Preparing protocol agent & line';
  if (pendingObj.task === 'treatment_administer') return 'Logging conservative monitoring plan';
  return taskNames[pendingObj.task] || pendingObj.task;
}

function buildLegacySceneDialogue(s, x) {
  if (!x) return [];
  const lines = [...(x.dialogue || [])];
  if (x.id === '03.08' && s.memories.includes('rv_crasher')) {
    lines.push({ speaker: 'Liv', text: 'And dont crash the stretcher.' });
  }
  if (x.id === '07.02' && s.outcomes.some(o => o.outcome.includes('loss'))) {
    lines.push({ speaker: 'Liv', text: 'Lets take a minute.' });
  }
  if (x.id === '09.02' && s.outcomes.some(o => o.delay)) {
    lines.push({ speaker: 'Liv', text: 'We need to talk about that delayed check.' });
  }
  return lines;
}

function buildPatientCues(p) {
  if (!p) return null;
  if (p.stability <= 0) return 'Patient critically unresponsive — immediate intervention required.';
  if (p.stability < 36) return p.base.cuesByStage?.urgent ?? 'URGENT: Patient condition has deteriorated markedly.';
  if (p.stability < p.initial - 14) return p.base.cuesByStage?.moderate ?? 'Patient appears pale and increasingly unwell.';
  if (p.stability < p.initial - 6) return p.base.cuesByStage?.mild ?? 'Patient shifts slightly beneath the blanket.';
  if (p.base.cuesByStage?.calm) return p.base.cuesByStage.calm;
  if (p.personality === 'quiet') return 'Patient rests quietly.';
  if (p.personality === 'anxious') return 'Patient glances toward the crew.';
  return 'Patient appears comfortable.';
}

function buildPatientView(s, x, convSpec, r) {
  const p = s.patient;
  if (!p) return null;
  const location = patientLocation(p);
  const careStatus = s.incidentStage?.outcome.startsWith('loss_') ? 'incident_closure' : location === 'receiving_staff' ? 'receiving_staff' : 'crew';
  const live = computeLivePhysiology(p);
  const alarms = careStatus === 'crew' ? computeAlarms(p, live) : [];
  const eq = p.equipment;
  const wf = p.treatmentWorkflow || {};
  const treatmentAllowed = Boolean(convSpec?.allowTreatment || x?.allowTreatment || x?.id === '08.09');
  const elig = canAdministerMoreTreatments(p);

  const mapVal = p.measured?.map ?? (p.measured?.bp ? Math.round(p.measured.bp[1] + (p.measured.bp[0] - p.measured.bp[1]) / 3) : null);

  const formularyCatalog = formulary.map(
    ({ id, kind, label, amounts, routeOptions, prepRequired, reference, indicationsSummary, contraCheckSummary }) => ({
      id,
      kind,
      label,
      amounts,
      routeOptions,
      prepRequired: Boolean(prepRequired),
      reference,
      indicationsSummary,
      contraCheckSummary
    })
  );

  return {
    name: p.name,
    patientInstanceId: p.patientInstanceId,
    location,
    careStatus,
    patientAge: p.patientAge,
    personality: p.personality,
    hr: eq.ecgConnected ? live.hr : null,
    spo2: eq.spo2Connected ? live.spo2 : null,
    rr: eq.ecgConnected ? live.rr : null,
    bp: p.measured?.bp ?? null,
    map: mapVal,
    measurementAge: p.measured ? Math.floor(p.age - p.lastCheck) : null,
    perfusionIndex: eq.spo2Connected ? live.perfusionIndex : null,
    equipment: {
      ecgConnected: eq.ecgConnected,
      spo2Connected: eq.spo2Connected,
      nibpCuffApplied: eq.nibpCuffApplied,
      autoNibpSeconds: eq.autoNibpSeconds,
      nibpCycle: eq.nibpCycle
        ? {
            actor: eq.nibpCycle.actor,
            cuffPressure: eq.nibpCycle.cuffPressure,
            progress: Number(clamp(eq.nibpCycle.elapsed / eq.nibpCycle.duration, 0, 1).toFixed(2))
          }
        : null,
      alarmPaused: p.age < eq.alarmPausedUntil,
      kitPrepared: eq.kitPrepared,
      kitPreparedBy: eq.kitPreparedBy || null,
      supinePositioned: eq.supinePositioned
    },
    waveform: {
      schematic: true,
      ecgLive: eq.ecgConnected,
      spo2Live: eq.spo2Connected,
      respLive: eq.ecgConnected,
      hr: live.hr,
      rr: live.rr,
      perfusionIndex: live.perfusionIndex,
      rhythm: live.rhythm,
      ectopyRate: live.ectopyRate,
      artefact: live.artefact
    },
    alarms,
    cues: careStatus === 'incident_closure' ? 'Dispatch is coordinating the next steps.'
      : careStatus === 'receiving_staff' ? 'Receiving staff have accepted the patient.' : buildPatientCues(p),
    critical: p.stability <= 0 || p.stability < 36,
    interrupted: Boolean(p.interrupted),
    escalated: Boolean(p.escalated),
    enquiriesAsked: [...p.enquiriesAsked],
    history:
      p.enquiriesAsked.includes('meds_allergies') || p.completed.includes('history')
        ? `${p.base.symptomHistory || 'Patient reports dizziness.'} Fictional protocol flag: ${p.treatmentFlag}.`
        : p.enquiriesAsked.includes('onset')
          ? p.findings.find(f => f.key === 'onset')?.detail ?? null
          : null,
    findings: p.findings,
    observations: p.observationLog,
    patientDialogue: p.patientDialogueLog.slice(-6),
    interventions: p.treatmentLog.map(
      ({ label, agent, amount, route, at, actor, administeredBy, preparedBy, contraVerified, contraVerifiedBy, bpAtAdmin, phase, adverse, appropriate }) => ({
        actor: administeredBy || roleLabel(actor),
        preparedBy: preparedBy || null,
        contraVerified: Boolean(contraVerified),
        contraVerifiedBy: contraVerifiedBy || null,
        bpAtAdmin: bpAtAdmin || null,
        phase,
        label: label || agent,
        amount,
        route,
        at,
        appropriate: Boolean(appropriate),
        adverse: adverse || null
      })
    ),
    adverseEvents: p.adverseEvents,
    treatmentWorkflow: treatmentAllowed
      ? {
          selectedAgent: wf.selectedAgent || null,
          selectedAmount: wf.selectedAmount || '',
          selectedRoute: wf.selectedRoute || '',
          contraVerified: Boolean(wf.contraVerified),
          contraVerifiedBy: wf.contraVerifiedBy || null,
          preparedAgent: wf.preparedAgent || (eq.kitPrepared && wf.selectedAgent ? wf.selectedAgent : null),
          preparedBy: wf.preparedBy || eq.kitPreparedBy || null,
          kitPrepared: Boolean(eq.kitPrepared),
          freshObservation: Boolean(p.measured && p.age - p.lastCheck < 55),
          flagKnown: Boolean(p.enquiriesAsked.includes('meds_allergies') || p.completed.includes('history')),
          knownFlag: p.enquiriesAsked.includes('meds_allergies') || p.completed.includes('history') ? p.treatmentFlag : null,
          activeRampRemaining: p.activeEffects[0] ? Number(p.activeEffects[0].remaining.toFixed(1)) : 0,
          lastAdminAt: wf.lastAdminAt ?? null,
          reassessedAfterAdmin: Boolean(wf.reassessedAfterAdmin),
          adverseRecognised: Boolean(wf.adverseRecognised),
          canAdminister: elig.allowed,
          eligibilityNote: elig.reason,
          options: formularyCatalog
        }
      : null,
    treatment: treatmentAllowed && r === 'liv' && elig.allowed ? formularyCatalog : null
  };
}

function buildPersonalHighlights(s) {
  if (!s.finished) return null;
  const mem = s.convMemory;
  const anySeriousHarm = s.outcomes.some(
    o =>
      o.outcome.includes('critical') ||
      o.handoverStyle === 'professional_concern' ||
      o.handoverStyle === 'clinical_concern_incident_review'
  );
  return {
    seriousClinicalTone: anySeriousHarm,
    highlights: mem.highlights,
    jokes: mem.jokes,
    touches: mem.touches,
    compliments: mem.compliments,
    challenges: mem.challenges,
    promises: mem.promises || [],
    achievements: mem.achievements || [],
    funnyMistakes: mem.funnyMistakes || []
  };
}

export function telemetryView(s, r, now = Date.now()) {
  const x = scenes[s.index];
  const convSpec = getConvSpec(x, s);
  const partnerRole = opposite(r);
  return {
    id: s.id,
    serverEpoch: s.runtimeEpoch || null,
    observedAt: now,
    role: r,
    context: {
      sceneId: x?.id ?? null,
      conversationId: s.conv?.id ?? null,
      nodeRev: s.conv?.nodeRev ?? null,
      patientInstanceId: s.patient?.patientInstanceId ?? null
    },
    rev: s.rev,
    actionRev: s.actionRev,
    clockSeconds: Math.floor(s.clockSeconds),
    phaseDurations: s.phaseDurations || {},
    partnerOnline: isRoleOnline(s,partnerRole,now),
    paused: roles.some(k => s.paused[k]),
    pending: s.pending[r]
      ? {
          task: s.pending[r].task,
          label: pendingTaskLabel(s.pending[r]),
          remaining: Number(Math.max(0, s.pending[r].remaining).toFixed(1))
        }
      : null,
    partnerPending: s.pending[partnerRole]
      ? {
          actor: roleLabel(partnerRole),
          task: s.pending[partnerRole].task,
          label: pendingTaskLabel(s.pending[partnerRole]),
          remaining: Number(Math.max(0, s.pending[partnerRole].remaining).toFixed(1))
        }
      : null,
    patient: buildPatientView(s, x, convSpec, r)
  };
}

export function view(s, r, now = Date.now()) {
  const x = scenes[s.index];
  const convSpec = getConvSpec(x, s);
  const p = s.patient;
  const partnerRole = opposite(r);

  const partnerPending = s.pending[partnerRole]
    ? {
        actor: roleLabel(partnerRole),
        task: s.pending[partnerRole].task,
        label: pendingTaskLabel(s.pending[partnerRole]),
        remaining: Number(Math.max(0, s.pending[partnerRole].remaining).toFixed(1))
      }
    : null;

  let activeTurn = null;
  let renderedChoices = [];
  let sceneDialogue = [];
  let isTurnBased = false;
  let isJoint = false;
  let jointPartnerChoice = null;
  let convPayload = null;

  if (x && convSpec && s.conv) {
    const activeNode = s.conv.nodeId ? convSpec.nodes[s.conv.nodeId] : null;
    activeTurn = s.conv.quiet || !activeNode ? null : activeNode.speaker;
    isTurnBased = true;
    isJoint = activeNode?.speaker === 'joint';
    renderedChoices = getAvailableNodeChoices(s, convSpec, r).map(o => ({
      id: o.id,
      text: o.renderedText,
      ...(o.direction ? { direction: o.direction } : {}),
      ...(o.kind ? { kind: o.kind } : {}),
      ...(o.expression ? { expression: o.expression } : {})
    }));
    sceneDialogue = s.conv.history;
    convPayload = {
      id: s.conv.id,
      phase: convSpec.phase,
      phaseLabel: convSpec.phaseLabel,
      location: convSpec.location,
      nodeId: s.conv.nodeId,
      nodeRev: s.conv.nodeRev,
      speaker: activeTurn,
      choiceStyle: activeNode?.choiceStyle || 'banter',
      topic: activeNode?.topic || null,
      quiet: s.conv.quiet,
      exchangeCount: s.conv.exchangeCount,
      history: s.conv.history
    };
  } else if (x) {
    activeTurn = legacyTurn(s, x);
    isTurnBased = hasTurns(x);
    isJoint = Boolean(x.joint);
    jointPartnerChoice =
      x.joint && s.choices[partnerRole]
        ? legacyChoicesFor(s, x, partnerRole).find(o => o.id === s.choices[partnerRole])?.text ?? null
        : null;
    renderedChoices =
      isTurnBased && activeTurn !== r
        ? []
        : orderLegacyChoices(s, x, r).map(({ id, text }) => ({ id, text }));
    sceneDialogue = buildLegacySceneDialogue(s, x);
  }

  const allowedTasks = convSpec?.tasks || x?.tasks || [];
  const driverRole = convSpec?.location?.driverRole || null;

  const resolvedAsset = x
    ? convSpec?.stableAsset && p && p.stability >= p.initial - 6
      ? convSpec.stableAsset
      : s.incidentStage?.scene === x.id || convSpec?.phase?.startsWith('loss_') ? null : x.asset
    : null;

  return {
    id: s.id,
    serverEpoch: s.runtimeEpoch || null,
    observedAt: now,
    version: s.version ?? 5,
    role: r,
    mode: s.mode ?? 'full',
    turn: activeTurn,
    beat: s.beat ?? [],
    conv: convPayload,
    holdRemainingMs:
      typeof s.conv?.advanceHoldSeconds === 'number'
        ? Math.max(0, Math.round(s.conv.advanceHoldSeconds * 1000))
        : s.advanceAt
          ? Math.max(0, s.advanceAt - now)
          : 0,
    lastAction: s.lastAction ?? null,
    rev: s.rev,
    actionRev: s.actionRev,
    scene: x
      ? {
          id: x.id,
          title: convSpec?.title || x.title,
          description: convSpec?.phase === 'receiving_bay' || convSpec?.phase?.startsWith('loss_') ? '' : x.description || '',
          phase: convSpec?.phase || x.phase || null,
          phaseLabel: convSpec?.phaseLabel || null,
          location: convSpec?.location || null,
          asset: resolvedAsset,
          chapterTitle: x.chapterTitle,
          chapter: x.chapter,
          clock: x.clock,
          dialogue: sceneDialogue,
          turnBased: isTurnBased,
          multiNode: Boolean(convSpec),
          unmigrated: isUnmigratedPreview(x),
          developmentStatus: isUnmigratedPreview(x)
            ? 'Development preview placeholder — sequential conversation migration pending Chapter 8 approval gate'
            : null,
          joint: isJoint,
          jointPartnerChoice,
          choices: renderedChoices,
          tasks: allowedTasks
            .filter(t => !RETIRED_PHYSICAL_TASKS[t] && (!taskSpecs[t]?.leadOnly || r === 'liv') && (!taskSpecs[t]?.passengerOnly || driverRole !== r))
            .map(t => {
              const rep = isRepeatableTask(t);
              return {
                id: t,
                label: taskNames[t] || t,
                duration: taskSpecs[t]?.duration ?? 2.8,
                repeatable: rep,
                done: Boolean(s.tasks[t]) && !rep,
                busy:
                  roles.some(k => s.pending[k]?.task === t) ||
                  (t === 'nibp_measure' && Boolean(p?.equipment?.nibpCycle))
              };
            })
        }
      : null,
    joined: Boolean(s.tokens.liv),
    invite: r === 'michael' ? s.invite : null,
    partnerOnline: isRoleOnline(s,partnerRole,now),
    choice: s.choices[r],
    ready: Boolean(s.ready[r]),
    otherReady: Boolean(s.ready[partnerRole]),
    pending: s.pending[r]
      ? {
          task: s.pending[r].task,
          label: pendingTaskLabel(s.pending[r]),
          remaining: Number(Math.max(0, s.pending[r].remaining).toFixed(1))
        }
      : undefined,
    partnerPending,
    paused: roles.some(k => s.paused[k]),
    ownPause: Boolean(s.paused[r]),
    clockSeconds: Math.floor(s.clockSeconds),
    phaseDurations: s.phaseDurations || {},
    patient: buildPatientView(s, x, convSpec, r),
    transcript: s.transcript.slice(-180),
    journal: s.journal.slice(-20),
    historyCursor: { transcript: s.transcriptSeq || 0, journal: s.journalSeq || 0 },
    historyLimitations: s.historyLimitations || {},
    saveNotice: s.saveMigration?.conversationRestarted ? 'This older checkpoint has resumed at the start of its current conversation. Earlier records are preserved.'
      : s.saveMigration?.inventoryInitialized ? 'This older checkpoint predates detailed stock tracking. Fictional starting stock is listed in the log; checks still need completing.'
      : s.saveMigration?.deviceSetupNeedsReconnect ? 'Some saved equipment connections could not be matched to this patient. Reconnect that equipment before using it here; earlier records are preserved.' : null,
    outcomes: s.finished ? s.outcomes : [],
    personalHighlights: buildPersonalHighlights(s),
    finished: s.finished,
    nextReplayId: s.finished && s.nextReplay ? s.nextReplay.id : null,
    appearance: s.appearance,
    engineVersion: s.engineVersion ?? '0.7.2',
    isPractice: Boolean(s.isPractice),
    physicalGate: getPhysicalGate(s),
    envContext: buildEnvContext(x, convSpec, s.patient),
    accessibleBags: getAccessibleBags(s.inventory ?? createInventoryState(), buildEnvContext(x, convSpec, s.patient)),
    shiftState: s.shiftState ?? createShiftState(),
    inventory: s.inventory ?? createInventoryState(),
    procedures: {
      catalog: PROCEDURE_CATALOG,
      available: getAvailableProcedures(s, r, buildEnvContext(x, convSpec, s.patient)),
      active: Object.values(s.procedures?.active || {}),
      history: (s.procedures?.history || []).slice(-25)
    },
    mdt: s.mdt ?? createMdtState(),
    findingsLedger: s.findingsLedger ?? { observed: [], documented: [], communicated: [] },
    accessibility: s.accessibility?.[r] ?? { hintsEnabled: false, reducedMotion: false, injuryIntensity: 'standard', uiScale: 1, subtitleSpeed: 1 },
    memories: s.memories,
    checkpoints: s.finished ? Object.keys(s.checkpoints) : [],
    replayVariants: s.finished
      ? Object.fromEntries(
          Object.entries({ '03': 'fall', '06': 'trauma', '08': 'evening' })
            .filter(([ch]) => s.checkpoints[ch])
            .map(([ch, kind]) => [ch, cases[kind].map(({ id, label }) => ({ id, label }))])
        )
      : {}
  };
}

export function replay(s, chapter, newSeed = false, now = Date.now(), caseVariant = null) {
  if (!s.finished || !s.checkpoints[chapter]) throw Error('Replay available after finishing');

  const kind = { '03': 'fall', '06': 'trauma', '08': 'evening' }[chapter];
  let seedToUse = s.seed;
  if (newSeed) {
    const prevVariant = kind
      ? s.caseOverride?.[kind] ?? cases[kind][pick(s.seed, kind, cases[kind].length)]?.id
      : null;
    for (let tries = 0; tries < 16; tries++) {
      const candidate = Number.parseInt(randomBytes(4).toString('hex'), 16);
      seedToUse = candidate;
      if (!kind || caseVariant) break;
      const nextVar = cases[kind][pick(candidate, kind, cases[kind].length)]?.id;
      if (candidate !== s.seed && nextVar !== prevVariant) break;
    }
  }

  const n = create(seedToUse, now, s.mode, {
    chapter: s.configuration?.chapter || s.practiceChapter || chapter,
    incident: s.configuration?.incident || ({ '03': 'fall', '06': 'trauma', '08': 'evening' })[s.practiceChapter || chapter],
    caseVariants: s.caseOverride
  });
  const cp = s.checkpoints[chapter];
  const priorCheckpoints = Object.fromEntries(
    Object.entries(s.checkpoints)
      .filter(([ch]) => Number(ch) <= Number(chapter))
      .map(([ch, val]) => [ch, JSON.parse(JSON.stringify(val))])
  );
  Object.assign(n, JSON.parse(JSON.stringify(cp)));
  n.convMemory = cp.convMemory ? JSON.parse(JSON.stringify(cp.convMemory)) : createConversationMemory();
  n.shiftState = cp.shiftState ? JSON.parse(JSON.stringify(cp.shiftState)) : createShiftState();
  n.inventory = cp.inventory ? JSON.parse(JSON.stringify(cp.inventory)) : createInventoryState();
  n.procedures = cp.procedures ? JSON.parse(JSON.stringify(cp.procedures)) : createProcedureState();
  n.mdt = cp.mdt ? JSON.parse(JSON.stringify(cp.mdt)) : createMdtState();
  n.findingsLedger = cp.findingsLedger ? JSON.parse(JSON.stringify(cp.findingsLedger)) : { observed: [], documented: [], communicated: [] };
  n.transcript = cp.transcript ? JSON.parse(JSON.stringify(cp.transcript)) : [];
  // Historical checkpoints lack counters; derive them from the checkpoint itself.
  n.historySchema = cp.historySchema;
  n.transcriptSeq = cp.transcriptSeq;
  n.journalSeq = cp.journalSeq;
  migrateHistory(n);
  n.checkpoints = priorCheckpoints;
  n.patient = null;
  n.nextReplay = null;
  n.caseOverride = { ...(s.caseOverride ?? {}) };
  if (newSeed) {
    for (const key of kind ? [kind] : ['fall', 'trauma', 'evening']) delete n.caseOverride[key];
  }

  if (caseVariant) {
    if (!kind || !cases[kind].some(v => v.id === caseVariant)) throw Error('Invalid case variant');
    n.caseOverride[kind] = caseVariant;
  }

  enter(n, now);
  s.nextReplay = { id: n.id };
  s.actionRev++;
  s.rev++;
  return n;
}
