import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { create, join, act, tick, view, telemetryView, replay, migrateSavedSession } from './engine.mjs';
import { historySince } from './history.mjs';
import { CheckpointStore } from './checkpoint_store.mjs';
import { validateRequest } from './request_validation.mjs';
import { applyOnce, parseRequestIdentity, requestFingerprint } from './request_receipts.mjs';
import { PresenceLeases, isRoleOnline } from './presence.mjs';
import { SseChannel } from './sse_channel.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const local = path.join(root, '.local');
fs.mkdirSync(local, { recursive: true });
const save = process.env.SHIFT_SAVE_FILE || path.join(local, 'sessions-v04.json');

const checkpointStore = new CheckpointStore(save);
const { sessions } = await checkpointStore.load();
const loadedAt = Date.now();
const runtimeEpoch = randomUUID();
const presenceLeases = new PresenceLeases();
const availability = new WeakMap();
function updateAvailability(s,now=Date.now()) {
  const next={michael:isRoleOnline(s,'michael',now),liv:isRoleOnline(s,'liv',now)};
  const previous=availability.get(s);
  availability.set(s,next);
  if(previous&&(previous.michael!==next.michael||previous.liv!==next.liv)){
    s.actionRev++;s.rev++;return true;
  }
  return false;
}
for (const s of Object.values(sessions)) {
  migrateSavedSession(s, loadedAt);
  s.presence = { michael: 0, liv: 0 };
  s.lastTick = loadedAt;
  s.runtimeEpoch = runtimeEpoch;
  updateAvailability(s,loadedAt);
}

// Asynchronous debounced persistence (never blocks 250ms simulation or 500ms telemetry!)
function markDirty() {
  checkpointStore.markDirty();
}

async function flushPersistAsync() {
  try {
    await checkpointStore.flush(() => sessions);
  } catch (e) {
    console.error('Async checkpoint write failed:', e.message);
  }
}

// SSE subscriber registry: Map<sessionId, Set<{ res, role, lastActionRev }>>
const subscribers = new Map();
const channels = new WeakMap();

function addSubscriber(sessionId, sub) {
  let set = subscribers.get(sessionId);
  if (!set) {
    set = new Set();
    subscribers.set(sessionId, set);
  }
  set.add(sub);
}

function removeSubscriber(sessionId, sub) {
  const set = subscribers.get(sessionId);
  if (!set) return;
  set.delete(sub);
  if (set.size === 0) subscribers.delete(sessionId);
}

function writeSse(res, eventName, payload) {
  let channel=channels.get(res);
  if(!channel){channel=new SseChannel(res);channels.set(res,channel);}
  return channel.send(eventName,payload);
}

function broadcastState(s, now = Date.now()) {
  const set = subscribers.get(s.id);
  if (!set || set.size === 0) return;
  for (const sub of set) {
    const statePayload = view(s, sub.role, now);
    sub.lastActionRev = s.actionRev;
    writeSse(sub.res, 'state', statePayload);
  }
}

function broadcastTelemetry(s, now = Date.now()) {
  const set = subscribers.get(s.id);
  if (!set || set.size === 0) return;
  for (const sub of set) {
    writeSse(sub.res, 'telemetry', telemetryView(s, sub.role, now));
  }
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'content/asset_manifest.json'), 'utf8'));
const publicRoot = path.join(root, 'public');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav'
};

function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

async function body(req, route) {
  let size = 0;
  let tooLarge = false;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.byteLength;
    if (size > 16384) tooLarge = true;
    if (!tooLarge) chunks.push(chunk);
  }
  if (tooLarge) throw Object.assign(Error('Request too large'), { status: 413 });
  if (size && !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) throw Object.assign(Error('JSON request required'), { status: 415 });
  return validateRequest(route, JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
}

async function durableMutation(session, role, operation, input, identity, apply) {
  let result, failure;
  try { result = applyOnce(session, role, operation, input, identity, apply); }
  catch (error) { failure = error; }
  markDirty();
  if (identity) {
    try { await checkpointStore.flush(() => sessions); }
    catch { throw Object.assign(Error('The action could not be saved. Reconnect to confirm it before choosing again.'), { status: 503 }); }
  }
  if (failure) throw failure;
  return result;
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname.startsWith('/api/')) {
      if (req.method === 'POST' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
        return send(res, 403, { error: 'Cross-origin request rejected' });
      }
      if (u.pathname === '/api/create' && req.method === 'POST') {
        const b = await body(req, 'create');
        const identity = parseRequestIdentity(req.headers['x-shift-request-id']);
        const existing = identity && Object.values(sessions).find(session => session.creationRequest?.id === identity.id);
        if (existing) {
          if (existing.creationRequest.fingerprint !== requestFingerprint(b)) throw Object.assign(Error('Request identity was reused with different input'), { status: 409 });
          await checkpointStore.flush(() => sessions);
          return send(res, 200, { id: existing.id, token: existing.tokens.michael, invite: existing.invite, mode: existing.mode, isPractice: existing.isPractice });
        }
        const now = Date.now();
        const caseVariants = { ...(b.caseVariants || {}) };
        if (b.caseVariant && ['evening_a', 'evening_b', 'evening_c'].includes(b.caseVariant)) {
          caseVariants.evening = b.caseVariant;
        }
        const s = create(undefined, now, b.mode, {
          chapter: b.chapter,
          incident: b.incident,
          caseVariants
        });
        sessions[s.id] = s;
        s.runtimeEpoch = runtimeEpoch;
        updateAvailability(s,now);
        if (identity) s.creationRequest = { id: identity.id, fingerprint: requestFingerprint(b) };
        markDirty();
        if (identity) await checkpointStore.flush(() => sessions);
        return send(res, 200, { id: s.id, token: s.tokens.michael, invite: s.invite, mode: s.mode, isPractice: s.isPractice });
      }

      const sessionId = u.searchParams.get('id');
      const s = Object.hasOwn(sessions, sessionId) ? sessions[sessionId] : null;
      if (!s) return send(res, 404, { error: 'Session not found' });

      if (u.pathname === '/api/join' && req.method === 'POST') {
        const b = await body(req, 'join');
        const identity = parseRequestIdentity(req.headers['x-shift-request-id']);
        const priorJoin = identity && s.requestReceipts?.find(receipt => receipt.key === `liv:join:${identity.id}` && receipt.fingerprint === requestFingerprint(b));
        if ((!s.invite || b.invite !== s.invite) && !priorJoin) throw Error('Invalid or reused invite');
        const now = Date.now();
        const result = await durableMutation(s, 'liv', 'join', b, identity, () => ({ id: s.id, token: join(s, b.invite, now) }));
        updateAvailability(s);
        broadcastState(s);
        return send(res, 200, result.value);
      }

      const token = req.headers.authorization?.replace(/^Bearer /, '');
      const role = Object.keys(s.tokens).find(r => s.tokens[r] && s.tokens[r] === token);
      if (!role) return send(res, 403, { error: 'Invalid session token' });
      if (u.pathname === '/api/presence' && req.method === 'POST') {
        const input=await body(req,'presence'),now=Date.now(),before=s.rev,beforeAction=s.actionRev;
        tick(s,now);
        if(s.rev!==before)markDirty();
        presenceLeases.touch(s,role,input.clientId,now);
        const reconnected=updateAvailability(s,now);
        s.rev++;
        if(reconnected||s.actionRev!==beforeAction)broadcastState(s,now);
        return send(res,200,{online:true,serverEpoch:runtimeEpoch});
      }
      if (u.pathname === '/api/history' && req.method === 'GET') {
        return send(res, 200, historySince(s, Number(u.searchParams.get('transcriptAfter') || 0), Number(u.searchParams.get('journalAfter') || 0)));
      }

      // V0.4 Server-Sent Events stream (authenticated via Authorization header, zero URL token leakage)
      if (u.pathname === '/api/stream' && req.method === 'GET') {
        const now = Date.now();
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        });
        if (typeof res.flushHeaders === 'function') res.flushHeaders();

        const initial = view(s, role, now);
        const sub = { res, role, lastActionRev: s.actionRev };
        addSubscriber(s.id, sub);
        writeSse(res, 'state', initial);

        // Notify partner immediately that this role connected
        const set = subscribers.get(s.id);
        if (set) {
          for (const other of set) {
            if (other !== sub) writeSse(other.res, 'state', view(s, other.role, now));
          }
        }

        const keepAlive = setInterval(() => {
          channels.get(res)?.comment();
        }, 15000);
        keepAlive.unref?.();

        req.on('close', () => {
          clearInterval(keepAlive);
          channels.get(res)?.dispose();
          removeSubscriber(s.id, sub);
        });
        return;
      }

      if (u.pathname === '/api/state' && req.method === 'GET') {
        return send(res, 200, view(s, role));
      }
      if (u.pathname === '/api/action' && req.method === 'POST') {
        const input = await body(req, 'action');
        const identity = parseRequestIdentity(req.headers['x-shift-request-id']);
        const now = Date.now();
        await durableMutation(s, role, 'action', input, identity, () => act(s, role, input, now));
        const ownView = view(s, role);
        broadcastState(s);
        return send(res, 200, ownView);
      }
      if (u.pathname === '/api/replay' && req.method === 'POST') {
        if (role !== 'michael') throw Error('Host starts replay');
        const b = await body(req, 'replay');
        const identity = parseRequestIdentity(req.headers['x-shift-request-id']);
        const now = Date.now();
        const result = await durableMutation(s, role, 'replay', b, identity, () => {
          const n = replay(s, b.chapter, b.newSeed, now, b.caseVariant);
          n.runtimeEpoch = runtimeEpoch;
          updateAvailability(n,now);
          sessions[n.id] = n;
          return { id: n.id, token: n.tokens.michael, invite: n.invite };
        });
        broadcastState(s);
        return send(res, 200, result.value);
      }
      if (u.pathname === '/api/follow-replay' && req.method === 'POST') {
        if (role !== 'liv') throw Error('Partner joins replay');
        const b = await body(req, 'follow-replay');
        const identity = parseRequestIdentity(req.headers['x-shift-request-id']);
        const now = Date.now();
        const result = await durableMutation(s, role, 'follow-replay', b, identity, () => {
          const targetId = s.nextReplay?.id;
          const target = targetId && Object.hasOwn(sessions, targetId) ? sessions[targetId] : null;
          if (!target || !target.invite) throw Error('Replay session unavailable or already joined');
          return { id: target.id, token: join(target, target.invite, now) };
        });
        broadcastState(sessions[result.value.id]);
        return send(res, 200, result.value);
      }
      return send(res, 404, { error: 'Unknown endpoint' });
    }

    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed' });

    if (u.pathname === '/asset-map') {
      const approved = manifest.filter(
        a =>
          /^[A-F]\d\d$/.test(a.ID) ||
          ['X01', 'X02', 'X03', 'X04', 'X05', 'X06', 'X07', 'EXPR_Michael_01_Master', 'EXPR_Liv_01_Master'].includes(a.ID)
      );
      return send(
        res,
        200,
        approved.map(a => ({
          id: a.ID,
          url: fs.existsSync(path.join(publicRoot, 'references', ...a.RelativePath.split(/[\\/]/)))
            ? '/references/' + a.RelativePath.replaceAll('\\', '/').split('/').map(encodeURIComponent).join('/')
            : fs.existsSync(path.join(publicRoot, 'preview', a.ID + '.webp'))
              ? '/preview/' + a.ID + '.webp'
              : '',
          notes: a.Notes
        }))
      );
    }

    const f = path.resolve(publicRoot, '.' + decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname));
    if (!f.startsWith(publicRoot + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) {
      return send(res, 404, { error: 'Not found' });
    }
    res.writeHead(200, {
      'Content-Type': mime[path.extname(f).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    if (!res.writableEnded && !res.destroyed) send(res, e.status || 400, { error: e.message });
  }
});

// 250ms server-authoritative physiological simulation tick + 500ms telemetry sync
let tickCounter = 0;
const simulationTimer = setInterval(() => {
  tickCounter++;
  const now = Date.now();
  const sendTelemetryThisFrame = tickCounter % 2 === 0; // every 500ms
  presenceLeases.prune(now);

  for (const s of Object.values(sessions)) {
    const set = subscribers.get(s.id);
    const availabilityChanged=updateAvailability(s,now);
    if (s.finished) {
      if(availabilityChanged)broadcastState(s,now);
      continue;
    }
    const recentlyActive =
      (set && set.size > 0) ||
      (isRoleOnline(s,'michael',now) && isRoleOnline(s,'liv',now));
    if (!recentlyActive) continue;

    const prevActionRev = s.actionRev;
    const previousRevision = s.rev;
    tick(s, now);
    if(s.rev!==previousRevision)markDirty();

    const anyBehind = set && Array.from(set).some(sub => sub.lastActionRev !== s.actionRev);
    if (availabilityChanged || s.actionRev !== prevActionRev || anyBehind) {
      broadcastState(s, now);
    } else if (sendTelemetryThisFrame && set && set.size > 0) {
      broadcastTelemetry(s, now);
    }
  }
}, 250).unref();

// Debounced async disk persistence every 3 seconds
const persistenceTimer = setInterval(() => {
  flushPersistAsync();
}, 3000).unref();

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(simulationTimer);
  clearInterval(persistenceTimer);
  const drained = new Promise(resolve => server.close(resolve));
  for (const set of subscribers.values()) for (const sub of set) sub.res.end();
  server.closeIdleConnections();
  const drainTimeout = setTimeout(() => server.closeAllConnections(), 5000);
  try {
    await drained;
    clearTimeout(drainTimeout);
    markDirty();
    // Wait for the same serialized queue used by periodic saves. Never race it.
    await checkpointStore.flush(() => sessions);
    process.exit(0);
  } catch (error) {
    console.error('Final checkpoint write failed; previous checkpoint and backup retained:', error.message);
    process.exit(1);
  }
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, shutdown);
// Only an existing parent IPC channel can request this; no HTTP shutdown endpoint.
if (process.send) process.on('message', message => { if (message === 'shutdown') shutdown(); });

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
server.listen(port, host, () => console.log(`Shift starter: http://${host}:${server.address().port}`));
