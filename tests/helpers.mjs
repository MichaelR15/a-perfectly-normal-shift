import { act, view, tick } from '../src/engine.mjs';
import { procedureInteraction } from '../public/interaction_rules.mjs';
import { taskGeometry } from '../public/task_geometry.mjs';

const motorOffsets = new WeakMap();
const fixtureTime = (s, now) => Math.max(now + (motorOffsets.get(s) || 0), s.lastTick || 0);

// Synthetic functional-test driver, not a production control bypass. It uses
// ordinary engagement, simulation time and versioned geometry proofs. Negative
// motor/security tests call the raw engine themselves.
export function performFixtureAction(s, role, input, now) {
  let at = fixtureTime(s, now);
  // Functional care fixtures explicitly fetch an absent monitor through the
  // ordinary timed inventory action. Raw authority tests control their own kit.
  if (input.type === 'procedure' && input.op === 'start' && ['ecg_placement','spo2_nibp_setup'].includes(input.procedureType)) {
    const context = view(s, role, at).envContext;
    if (!context.atStation && !context.inVehicle && !['carried','patient_side'].includes(s.inventory.devices.corpuls_c3.location)) {
      act(s,role,{type:'inventory',scene:input.scene,op:'retrieve_bag',equipmentId:'corpuls_c3'},at);
      for(let time=at+250;time<=at+4750;time+=250){s.presence.michael=time;s.presence.liv=time;tick(s,time);}
      at+=4750;motorOffsets.set(s,at-now);
    }
  }
  const inst = s.procedures?.active?.[input.instanceId];
  const action = input.op === 'verify' ? 'verify' : input.action;
  const challenge = input.type === 'procedure' && ['step', 'verify'].includes(input.op) && inst?.interactive
    ? procedureInteraction(inst.type, action, input.payload) : null;
  if (!challenge || input.payload?.proof) return act(s, role, input, at);
  act(s, role, { ...input, op: 'engage', action }, at);
  const attempt = inst.engagements[role];
  const duration = Math.ceil((attempt.seconds + .3) * 1000 / 250) * 250;
  for (let time = at + 250; time <= at + duration; time += 250) {
    s.presence.michael = time; s.presence.liv = time; tick(s, time);
  }
  motorOffsets.set(s, at + duration - now);
  const values = attempt.mode === 'drag' ? taskGeometry(inst.type, action, input.payload).target
    : attempt.mode === 'hold' ? [.8] : attempt.mode === 'steady' ? [1]
    : attempt.mode === 'repeat' ? [1,2,3,4,5,6,7,8] : [1,2,3,4];
  const proof = {token:attempt.token,layoutVersion:2,values};
  if(inst.type === 'med_preparation' && action === 'verify') proof.labelChecks = {agent:inst.steps.agent,amount:inst.steps.amount,route:inst.steps.route};
  return act(s, role, { ...input, expectedRev:inst.rev, payload:{...input.payload,proof} }, at + duration);
}

// Explicit virtual-clock fixture input. Production view() is read-only.
// This preserves the historical test drivers' deliberate clock/role activity.
export function advanceAndView(s, role, now) {
  now = fixtureTime(s, now);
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
  if (Object.values(s.pending || {}).some(Boolean)) return false;
  const sceneId = mv.scene.id;
  let inst = mv.procedures.active.find(p => p.type === 'patient_movement' && p.status !== 'completed');
  if (!inst) {
    performFixtureAction(s, 'michael', { type: 'procedure', scene: sceneId, op: 'start', procedureType: 'patient_movement' }, t);
    inst = advanceAndView(s, 'michael', t).procedures.active.find(p => p.type === 'patient_movement');
  }
  if (!inst) return false;
  const owner = inst.owner;
  const partner = owner === 'michael' ? 'liv' : 'michael';
  if (inst.status === 'interrupted') {
    performFixtureAction(s, owner, { type: 'procedure', scene: sceneId, op: 'resume', instanceId: inst.instanceId }, t);
    inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
  }
  if (inst.steps.direction === 'unload') {
    const step = (action, role = owner) => {
      performFixtureAction(s, role, { type: 'procedure', scene: sceneId, op: action === 'verify' ? 'verify' : 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action }, t);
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
    performFixtureAction(s, owner, { type: 'procedure', scene: sceneId, op: 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action: 'deploy' }, t);
    inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
  }
  if (!inst.steps?.partnerLifted) {
    performFixtureAction(s, partner, { type: 'procedure', scene: sceneId, op: 'verify', instanceId: inst.instanceId, expectedRev: inst.rev }, t);
    inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
  }
  if (!inst.steps?.beltsLatched) {
    performFixtureAction(s, owner, { type: 'procedure', scene: sceneId, op: 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action: 'rails_belts' }, t);
    inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
  }
  if (!inst.steps?.docked) {
    for (const stage of inst.steps.routeRequired ?? []) {
      if (inst.steps.routeCompleted.includes(stage)) continue;
      performFixtureAction(s, owner, { type: 'procedure', scene: sceneId, op: 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action: 'move_route', payload: { stage } }, t);
      inst = advanceAndView(s, owner, t).procedures.active.find(p => p.instanceId === inst.instanceId);
    }
    performFixtureAction(s, owner, { type: 'procedure', scene: sceneId, op: 'step', instanceId: inst.instanceId, expectedRev: inst.rev, action: 'dock' }, t);
  }
  return true;
}
