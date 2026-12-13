import { taskGeometry } from './task_geometry.mjs';
// Motor interactions belong to the fictional game. They specify no clinical technique.
export function procedureInteraction(type, action, payload = {}) {
  const version = { layoutVersion: 2, procedureType: type, action, payload };
  const drag = { ...version, mode: 'drag', seconds: 1.2, instruction: 'Drag the highlighted object to its matching position. Arrow keys move it; Enter secures it.' };
  const hold = { ...version, mode: 'hold', seconds: 1.8, instruction: 'Hold the highlighted control; release when its readiness ring reaches the marked band. Space works too.' };
  const steady = { ...version, mode: 'steady', seconds: 2.2, instruction: 'Hold on the highlighted area and follow its small movement. Arrow keys and held Enter work too.' };
  const trace = { ...version, mode: 'trace', seconds: 1.8, instruction: 'Hold and follow the four marked areas in order. Number keys select the same areas.' };
  const sequence = { ...version, mode: 'sequence', seconds: 1.2, instruction: 'Work through the highlighted controls in order. Click each control or press its number.' };
  const repeated = { ...version, mode: 'repeat', seconds: 1.4, instruction: 'Work on each of the eight separate items. Space selects the next unfinished item.' };
  if (action === 'verify') return ['med_preparation', 'patient_movement'].includes(type) ? { ...hold, label: 'Confirm your side' } : null;
  if (type === 'ecg_placement' && action === 'place_region') return { ...drag, label: `Connect ${String(payload.region).toUpperCase()}` };
  if (type === 'spo2_nibp_setup' && action === 'place_region') {
    if (payload.region === 'finger_sensor') return { ...steady, label: 'Fit finger sensor' };
    return { ...(payload.region === 'hose_lock' ? drag : trace), label: payload.region === 'hose_lock' ? 'Connect cuff hose' : 'Wrap the cuff' };
  }
  if (type === 'physical_assessment' && action === 'inspect_region') return { ...steady, label: 'Inspect the selected area' };
  if (type === 'med_preparation') {
    if (action === 'draw_syringe') return { ...hold, label: 'Prepare the selected item' };
    if (action === 'label_item') return { ...sequence, label: 'Secure the preparation label' };
    if (action === 'administer') return { ...hold, label: 'Authorise the verified preparation' };
  }
  if (type === 'bleeding_control' && action === 'treat_site') return { ...(payload.stage === 'dress' ? drag : steady), label: payload.stage === 'dress' ? 'Secure the dressing' : 'Keep the game guide steady' };
  if (type === 'oxygen_ventilator_setup') return { ...(action === 'attach_mask' ? drag : steady), label: action === 'attach_mask' ? 'Connect the mask' : 'Set the simulation preset' };
  if (type === 'patient_movement') return { ...(action === 'move_route' ? steady : action === 'rails_belts' ? sequence : drag), label: 'Coordinate the stretcher move' };
  if (type === 'decon_cleanup') return { ...(['remove_ppe','change_clothing','dispose_supplies'].includes(payload.stepId) ? drag : payload.stepId?.includes('restock') || payload.stepId === 'replace_ppe' ? repeated : payload.stepId === 'confirm_readiness' ? sequence : trace), label: 'Complete the selected reset task' };
  if (type === 'equipment_inspection' && action === 'inspect_item') return { ...(payload.item === 'pax_seals' ? repeated : sequence), label: 'Inspect the selected equipment' };
  if (type === 'patient_positioning' && action === 'set_position') return { ...drag, label: 'Adjust the simulated support' };
  return null;
}

export function validateInteraction(challenge, proof, elapsed) {
  if (!proof || proof.token !== challenge.token) throw Error('Complete the current interaction first');
  if (elapsed + 0.1 < challenge.seconds) throw Error('Finish the current interaction before recording it');
  const values = proof.values;
  if (!Array.isArray(values) || values.length > 80 || values.some(value => !Number.isFinite(value))) throw Error('Invalid interaction record');
  const modern = challenge.layoutVersion === 2 || proof.layoutVersion === 2 && challenge.procedureType;
  const mode = modern && !challenge.layoutVersion ? procedureInteraction(challenge.procedureType, challenge.action, challenge.payload)?.mode || challenge.mode : challenge.mode;
  if (mode === 'hold' && !(values[0] >= 0.7 && values[0] <= 0.9)) throw Error('Release inside the highlighted band');
  const geometry = modern ? taskGeometry(challenge.procedureType, challenge.action, challenge.payload) : null;
  const destination = geometry?.target || [0.8, 0.5];
  if (mode === 'drag' && !(Math.abs(values[0] - destination[0]) <= (modern ? .06 : .1) && Math.abs(values[1] - destination[1]) <= (modern ? .08 : .15))) throw Error('Place the selected object at its matching destination');
  if (mode === 'steady' && !(values[0] >= 0.9 && values[0] <= 1)) throw Error('Keep the cursor in the guide until the check completes');
  if (['trace', 'sequence'].includes(mode) && JSON.stringify(values) !== JSON.stringify([1, 2, 3, 4])) throw Error('Follow the highlighted points in order');
  if (mode === 'repeat' && (modern ? values.length !== 8 || new Set(values).size !== 8 || values.some(id => !Number.isInteger(id) || id < 1 || id > 8) : !(Number.isInteger(values[0]) && values[0] >= 8 && values[0] <= 80))) throw Error('Complete all eight distinct items');
}
