const sharedHistory = new Set(['checkpoints','transcript','journal']);
const object = value => value !== null && typeof value === 'object';

function restore(target, source, skip = new Set()) {
  for (const key of Object.keys(target)) if (!skip.has(key) && !Object.hasOwn(source,key)) delete target[key];
  if (Array.isArray(target)) target.length = source.length;
  for (const [key,value] of Object.entries(source)) {
    if (skip.has(key)) continue;
    if (object(value) && object(target[key]) && Array.isArray(value) === Array.isArray(target[key])) restore(target[key],value);
    else target[key] = structuredClone(value);
  }
}

// Capture after legitimate elapsed simulation. Existing checkpoint payloads and
// history entries are immutable; actions only append to their outer collections.
// Excluding their payload avoids copying an entire shift on every click.
export function runAtomicAction(session, role, input, apply) {
  const {checkpoints,transcript,journal,...mutable} = session;
  const checkpointEntries = {...checkpoints};
  const transcriptLength = transcript.length, journalLength = journal.length;
  const snapshot = structuredClone(mutable);
  try { return apply(); }
  catch (error) {
    restore(session,snapshot,sharedHistory);
    session.checkpoints = checkpoints;
    for (const key of Object.keys(checkpoints)) if (!Object.hasOwn(checkpointEntries,key)) delete checkpoints[key];
    Object.assign(checkpoints,checkpointEntries);
    session.transcript = transcript; transcript.length = transcriptLength;
    session.journal = journal; journal.length = journalLength;
    const diagnostic = {actor:role,type:input.type,scene:input.scene || null,at:Math.floor(session.clockSeconds),detail:error.message};
    session.rejectedActions ??= [];
    session.rejectedActions.push(diagnostic);
    if (session.rejectedActions.length > 80) session.rejectedActions.shift();
    const instance = input.instanceId && Object.hasOwn(session.procedures?.active || {},input.instanceId) ? session.procedures.active[input.instanceId] : null;
    if (instance) {
      instance.errors ??= [];
      instance.errors.push({at:diagnostic.at,detail:diagnostic.detail});
      if (instance.errors.length > 80) instance.errors.shift();
    }
    session.rev++;
    throw error;
  }
}
