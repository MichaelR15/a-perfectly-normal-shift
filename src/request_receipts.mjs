import { createHash } from 'node:crypto';

export function parseRequestIdentity(value) {
  if (value === undefined) return null; // Historical clients are supported; new clients always send an identity.
  if (typeof value !== 'string') throw Error('Invalid request identity');
  const match = /^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}):([1-9][0-9]{0,14})$/i.exec(value);
  if (!match || !Number.isSafeInteger(Number(match[2]))) throw Error('Invalid request identity');
  return { id: value, client: match[1].toLowerCase(), sequence: Number(match[2]) };
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
  return value;
}
export function requestFingerprint(value) {
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}
function conflict(message) { return Object.assign(Error(message), { status: 409 }); }

export function applyOnce(session, role, operation, input, identity, apply) {
  if (!identity) return { value: apply(), replayed: false };
  const fingerprint = requestFingerprint(input);
  const key = `${role}:${operation}:${identity.id}`;
  const existing = (session.requestReceipts || []).find(receipt=>receipt.key === key);
  if (existing) {
    if (existing.fingerprint !== fingerprint) throw conflict('Request identity was reused with different input');
    if (!existing.ok) throw Object.assign(Error(existing.error), { status: existing.status, replayed: true });
    return { value: existing.value, replayed: true };
  }
  session.requestCursors ??= {};
  const cursorKey = `${role}:${identity.client}`;
  const previous = Object.hasOwn(session.requestCursors, cursorKey) ? session.requestCursors[cursorKey] : 0;
  if (identity.sequence <= previous) throw conflict('This request is older than retained retry history; refresh before choosing again');
  if (!previous && Object.keys(session.requestCursors).length >= 128) throw conflict('Too many client identities in this session');
  const receipt = { key, fingerprint, at: Math.floor(session.clockSeconds || 0) };
  try {
    receipt.value = apply(); receipt.ok = true;
  } catch (error) {
    receipt.ok = false; receipt.error = error.message; receipt.status = error.status || 400;
    throw error;
  } finally {
    session.requestCursors[cursorKey] = identity.sequence;
    session.requestReceipts ??= [];
    session.requestReceipts.push(receipt);
    if (session.requestReceipts.length > 256) session.requestReceipts.splice(0, session.requestReceipts.length - 256);
  }
  return { value: receipt.value, replayed: false };
}
