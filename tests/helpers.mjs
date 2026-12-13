import { act, view, tick } from '../src/engine.mjs';

// Explicit virtual-clock fixture input. Production view() is read-only.
// This preserves the historical test drivers' deliberate clock/role activity.
export function advanceAndView(s, role, now) {
  tick(s,now);
  s.presence[role]=Math.max(s.presence[role]||0,now);
  return view(s,role,now);
}

/**
 * When a scene is held by the V0.7.2 physical loading gate (`patient_movement`),
 * executes the authoritative cooperative stretcher deployment, partner lift verification,
 * rails/belts securement, and ambulance dock so traversal helpers respect physical continuity.
 */
export function completeMovementIfGated(s, t) {
  const mv = advanceAndView(s, 'michael', t);
  if (mv.physicalGate?.required !== 'patient_movement') return false;
  const sceneId = mv.scene.id;
  let inst = mv.procedures.active.find(p => p.type === 'patient_movement' && p.status !== 'completed');
  if (!inst) {
    act(s, 'michael', { type: 'procedure', scene: sceneId, op: 'start', procedureType: 'patient_movement' }, t);
    inst = advanceAndView(s, 'michael', t).procedures.active.find(p => p.type === 'patient_movement');
  }
  if (!inst) return false;
  const owner = inst.owner;
  const partner = owner === 'michael' ? 'liv' : 'michael';
  if (inst.status === 'interrupted') {
    act(s, owner, { type: 'procedure', scene: sceneId, op: 'resume', instanceId: inst.instanceId }, t);
    inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
  }
  if (inst.steps.direction === 'unload') {
    const step = (action, role = owner) => {
      act(s, role, { type: 'procedure', scene: sceneId, op: action === 'verify' ? 'verify' : 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action }, t);
      inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
    };
    if (!inst.steps.prepared) step('prepare_unload');
    if (!inst.steps.partnerLifted) step('verify', partner);
    if (!inst.steps.unloaded) step('unload');
    if (!inst.steps.moved) step('move_to_receiving');
    step('transfer_to_staff');
    return true;
  }
  if (!inst.steps?.deployed) {
    act(s, owner, { type: 'procedure', scene: sceneId, op: 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action: 'deploy' }, t);
    inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
  }
  if (!inst.steps?.partnerLifted) {
    act(s, partner, { type: 'procedure', scene: sceneId, op: 'verify', instanceId: inst.instanceId, expectedRev: inst.rev }, t);
    inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
  }
  if (!inst.steps?.beltsLatched) {
    act(s, owner, { type: 'procedure', scene: sceneId, op: 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action: 'rails_belts' }, t);
    inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
  }
  if (!inst.steps?.docked) {
    for (const stage of inst.steps.routeRequired ?? []) {
      if (inst.steps.routeCompleted.includes(stage)) continue;
      act(s, owner, { type: 'procedure', scene: sceneId, op: 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action: 'move_route', payload: { stage } }, t);
      inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
    }
    act(s, owner, { type: 'procedure', scene: sceneId, op: 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action: 'dock' }, t);
  }
  return true;
}
