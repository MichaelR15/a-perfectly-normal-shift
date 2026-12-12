// Motor interactions belong to the fictional game. They specify no clinical technique.
export function procedureInteraction(type, action, payload = {}) {
  const drag = { mode: 'drag', seconds: 1.2, instruction: 'Drag the marked connector into the highlighted socket. Arrow keys move it, Enter connects.' };
  const hold = { mode: 'hold', seconds: 1.8, instruction: 'Hold the control, then release inside the highlighted band. Space works too.' };
  const steady = { mode: 'steady', seconds: 2.2, instruction: 'Hold the pointer inside the moving guide. Arrow keys and held Enter work too.' };
  const trace = { mode: 'trace', seconds: 1.8, instruction: 'Hold and trace the highlighted points in order. Use number keys for the same points.' };
  const sequence = { mode: 'sequence', seconds: 1.2, instruction: 'Engage the highlighted catches in order. Click them or press their numbers.' };
  const repeated = { mode: 'repeat', seconds: 1.4, instruction: 'Fasten the eight marked clips. Click repeatedly or press Space eight times.' };
  if (action === 'verify') return { ...hold, label: 'Confirm your side' };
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
  if (type === 'decon_cleanup') return { ...(payload.stepId?.includes('restock') || payload.stepId === 'replace_ppe' ? repeated : payload.stepId === 'confirm_readiness' ? sequence : trace), label: 'Complete the selected reset task' };
  if (type === 'equipment_inspection' && action === 'inspect_item') return { ...(payload.item === 'pax_seals' ? repeated : sequence), label: 'Inspect the selected equipment' };
  if (type === 'patient_positioning' && action === 'set_position') return { ...drag, label: 'Adjust the simulated support' };
  return null;
}

export function validateInteraction(challenge, proof, elapsed) {
  if (!proof || proof.token !== challenge.token) throw Error('Complete the current interaction first');
  if (elapsed + 0.1 < challenge.seconds) throw Error('Finish the current interaction before recording it');
  const values = proof.values;
  if (!Array.isArray(values) || values.length > 80 || values.some(value => !Number.isFinite(value))) throw Error('Invalid interaction record');
  if (challenge.mode === 'hold' && !(values[0] >= 0.7 && values[0] <= 0.9)) throw Error('Release inside the highlighted band');
  if (challenge.mode === 'drag' && !(Math.abs(values[0] - 0.8) <= 0.1 && Math.abs(values[1] - 0.5) <= 0.15)) throw Error('Connect the marked socket');
  if (challenge.mode === 'steady' && !(values[0] >= 0.9 && values[0] <= 1)) throw Error('Keep the cursor in the guide until the check completes');
  if (['trace', 'sequence'].includes(challenge.mode) && JSON.stringify(values) !== JSON.stringify([1, 2, 3, 4])) throw Error('Follow the highlighted points in order');
  if (challenge.mode === 'repeat' && !(Number.isInteger(values[0]) && values[0] >= 8 && values[0] <= 80)) throw Error('Fasten all eight clips');
}
