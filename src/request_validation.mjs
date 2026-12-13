const reserved = new Set(['__proto__', 'prototype', 'constructor']);
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));

export function validateJson(value, depth = 0) {
  if (depth > 8) throw Error('Request nesting is too deep');
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) throw Error('Invalid numeric value');
    return;
  }
  if (typeof value === 'string') {
    if (value.length > 2048) throw Error('Request text is too long');
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > 64) throw Error('Request array is too long');
    for (const item of value) validateJson(item, depth + 1);
    return;
  }
  if (!plain(value) || Object.keys(value).length > 64) throw Error('Invalid request object');
  for (const [key, item] of Object.entries(value)) {
    if (reserved.has(key)) throw Error('Reserved object key');
    if (item === undefined) continue; // Equivalent to an omitted optional property in a JSON request.
    validateJson(item, depth + 1);
  }
}

function object(value, name) { if (!plain(value)) throw Error(`${name} must be an object`); }
function keys(value, allowed) {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw Error(`Unsupported request field: ${key}`);
}
function string(value, name, required = false) {
  if (value === undefined && !required) return;
  if (typeof value !== 'string' || !value.length || value.length > 180) throw Error(`Invalid ${name}`);
}
function integer(value, name, minimum = 0) {
  if (value !== undefined && (!Number.isSafeInteger(value) || value < minimum)) throw Error(`Invalid ${name}`);
}
function boolean(value, name, required = false) {
  if ((value !== undefined || required) && typeof value !== 'boolean') throw Error(`Invalid ${name}`);
}

const actionFields = ['type','scene','value','prefs','conversation','seq','nodeId','nodeRev','choice','control','intervalSeconds',
  'stage','agent','amount','route','task','op','procedureType','interactive','instanceId','action','payload','expectedRev','reason','emergency',
  'equipmentId','targetLocation','deviceId','fromBag','fromComp','toBag','toComp','item','qty','stepId','detail'];
const actions = ['pause','accessibility','caption_ack','reply','choose','ready','monitor_control','treatment_stage','treatment','task','procedure','inventory','mdt_radio'];
const modes = ['full','pilot','opening','practice_chapter','practice_incident'];
const variants = { fall:['fall_a','fall_b','fall_c'], trauma:['trauma_a','trauma_b','trauma_c','trauma_d'], evening:['evening_a','evening_b','evening_c'],
  traumaBackupMode:['arrives_before_transport','arrives_late_on_scene','unavailable_before_transport','hospital_only'] };

export function validateAction(input) {
  object(input, 'Action'); validateJson(input); keys(input, actionFields);
  if (!actions.includes(input.type)) throw Error('Unknown action');
  if (input.value !== undefined && !['string','number','boolean'].includes(typeof input.value)) throw Error('Invalid control value');
  for (const key of ['scene','conversation','nodeId','choice','control','stage','agent','amount','route','task','op','procedureType',
    'instanceId','action','reason','equipmentId','targetLocation','deviceId','fromBag','fromComp','toBag','toComp','item','stepId']) {
    string(input[key], key);
    if (reserved.has(input[key])) throw Error(`Invalid ${key}`);
  }
  for (const key of ['seq','nodeRev','expectedRev']) integer(input[key], key);
  integer(input.qty, 'quantity', 1);
  for (const key of ['interactive','emergency']) boolean(input[key], key);
  if (input.type === 'pause') boolean(input.value, 'pause value', true);
  if (input.intervalSeconds !== undefined && (typeof input.intervalSeconds !== 'number' || !Number.isFinite(input.intervalSeconds))) throw Error('Invalid monitor interval');
  if (input.type === 'inventory' && ['power','suction_active'].includes(input.control)) boolean(input.value, 'device value', true);
  if (input.prefs !== undefined) {
    object(input.prefs, 'Preferences');
    keys(input.prefs, ['hintsEnabled','reducedMotion','readingSpeed','injuryIntensity']);
    for (const key of ['hintsEnabled','reducedMotion']) boolean(input.prefs[key], key);
    if (input.prefs.readingSpeed !== undefined && !['normal','relaxed','fast','manual'].includes(input.prefs.readingSpeed)) throw Error('Invalid reading speed');
    if (input.prefs.injuryIntensity !== undefined && !['low','standard'].includes(input.prefs.injuryIntensity)) throw Error('Invalid injury intensity');
  }
  if (input.payload !== undefined) {
    object(input.payload, 'Procedure payload');
    keys(input.payload, ['proof','region','siteId','stage','item','position','agent','amount','route','flowLpm','stepId']);
    for (const key of ['region','siteId','stage','item','position','agent','amount','route','stepId']) {
      string(input.payload[key], key);
      if (reserved.has(input.payload[key])) throw Error(`Invalid ${key}`);
    }
    if (input.payload.flowLpm !== undefined && typeof input.payload.flowLpm !== 'number') throw Error('Invalid flow preset');
    if (input.payload.proof !== undefined) {
      object(input.payload.proof, 'Interaction proof');
      keys(input.payload.proof, ['token','layoutVersion','values','labelChecks']);
      string(input.payload.proof.token, 'attempt token', true);
      if (!Array.isArray(input.payload.proof.values) || input.payload.proof.values.some(value=>typeof value!=='number')) throw Error('Invalid interaction values');
      integer(input.payload.proof.layoutVersion, 'layout version', 1);
      if (input.payload.proof.labelChecks !== undefined) {
        object(input.payload.proof.labelChecks, 'Label checks'); keys(input.payload.proof.labelChecks, ['agent','amount','route']);
        for (const key of ['agent','amount','route']) string(input.payload.proof.labelChecks[key], key, true);
      }
    }
  }
  return input;
}

export function validateRequest(route, input) {
  object(input, 'Request'); validateJson(input);
  if (route === 'action') return validateAction(input);
  if (route === 'create') {
    keys(input, ['mode','chapter','incident','caseVariants','caseVariant']);
    if (input.mode !== undefined && !modes.includes(input.mode)) throw Error('Invalid launch mode');
    if (input.chapter !== undefined && (typeof input.chapter !== 'string' || !/^(0[1-9]|10)$/.test(input.chapter))) throw Error('Invalid practice chapter');
    if (input.incident !== undefined && !['fall','trauma','evening'].includes(input.incident)) throw Error('Invalid practice incident');
    if (input.caseVariant !== undefined && !variants.evening.includes(input.caseVariant)) throw Error('Invalid evening variant');
    if (input.caseVariants !== undefined) {
      object(input.caseVariants, 'Case selections'); keys(input.caseVariants, Object.keys(variants));
      for (const [kind, variant] of Object.entries(input.caseVariants)) if (!variants[kind].includes(variant)) throw Error('Invalid case selection');
    }
  } else if (route === 'join') {
    keys(input, ['invite']); string(input.invite, 'invitation', true);
  } else if (route === 'replay') {
    keys(input, ['chapter','newSeed','caseVariant']);
    if (typeof input.chapter !== 'string' || !/^(0[1-9]|10)$/.test(input.chapter)) throw Error('Invalid replay chapter');
    boolean(input.newSeed, 'new seed');
    if (input.caseVariant !== undefined && input.caseVariant !== null && !Object.values(variants).flat().includes(input.caseVariant)) throw Error('Invalid replay variant');
  } else if (route === 'follow-replay') keys(input, []);
  else if (route === 'presence') {
    keys(input,['clientId']);
    if(typeof input.clientId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.clientId))throw Error('Invalid browser client identity');
  }
  else throw Error('Unknown request route');
  return input;
}
