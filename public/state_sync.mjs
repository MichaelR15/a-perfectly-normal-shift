// Ordering is independent of input availability: busy controls must still receive state.
const revision = value => Number.isSafeInteger(value) && value >= 0;

function belongsToSession(frame, sessionId) {
  return Boolean(frame && frame.id === sessionId && revision(frame.rev) && revision(frame.actionRev));
}

export function acceptFullState(current, incoming, sessionId) {
  if (!belongsToSession(incoming, sessionId)) return current;
  if (current?.id !== sessionId) return incoming;
  if (incoming.role !== current.role) return current;
  if ((incoming.serverEpoch ?? null) !== (current.serverEpoch ?? null)) {
    if (!incoming.serverEpoch || current._retiredServerEpochs?.includes(incoming.serverEpoch)) return current;
    return { ...incoming, _retiredServerEpochs: [...(current._retiredServerEpochs || []),current.serverEpoch].filter(Boolean).slice(-32) };
  }
  if (incoming.actionRev < current.actionRev || incoming.rev < current.rev) return current;
  if (incoming.actionRev === current.actionRev && incoming.rev === current.rev && (incoming.observedAt ?? 0) < (current.observedAt ?? 0)) return current;
  if (current._retiredServerEpochs) return { ...incoming, _retiredServerEpochs: current._retiredServerEpochs };
  return incoming;
}

export function telemetryContext(state) {
  return {
    sceneId: state.scene?.id ?? null,
    conversationId: state.conv?.id ?? null,
    nodeRev: state.conv?.nodeRev ?? null,
    patientInstanceId: state.patient?.patientInstanceId ?? null
  };
}

export function acceptTelemetry(current, frame, sessionId) {
  if (!current || current.finished || !belongsToSession(frame, sessionId) || current.id !== sessionId) return current;
  if ((frame.serverEpoch ?? null) !== (current.serverEpoch ?? null)) return current;
  // An ahead-of-state telemetry frame must wait for its discrete snapshot. Otherwise
  // it can combine an old choice/scene with a new patient or completed task.
  if (frame.actionRev !== current.actionRev || frame.rev < current.rev || frame.role !== current.role) return current;
  if (frame.rev === current.rev && (frame.observedAt ?? 0) < (current.observedAt ?? 0)) return current;
  const context = telemetryContext(current);
  if (!frame.context || Object.keys(context).some(key => frame.context[key] !== context[key])) return current;
  if ((frame.patient?.patientInstanceId ?? null) !== context.patientInstanceId) return current;
  return {
    ...current,
    rev: frame.rev,
    observedAt: frame.observedAt,
    clockSeconds: frame.clockSeconds,
    phaseDurations: frame.phaseDurations,
    partnerOnline: frame.partnerOnline,
    paused: frame.paused,
    pending: frame.pending || undefined,
    partnerPending: frame.partnerPending || null,
    patient: frame.patient
  };
}
