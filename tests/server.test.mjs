import test from 'node:test';
import assert from 'node:assert/strict';
import { taskGeometry } from '../public/task_geometry.mjs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtemp, rm, rmdir, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = 4197;
const BASE = `http://127.0.0.1:${PORT}`;

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function req(path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  let json = null;
  try {
    json = await res.json();
  } catch {}
  return { status: res.status, json };
}

async function openSseReader(sessionId, token) {
  const clientId=randomUUID();
  const heartbeat=()=>req(`/api/presence?id=${sessionId}`,{method:'POST',token,body:{clientId}});
  assert.equal((await heartbeat()).status,200);
  const presenceTimer=setInterval(()=>heartbeat().catch(()=>{}),3000);
  presenceTimer.unref();
  const controller = new AbortController();
  const res = await fetch(`${BASE}/api/stream?id=${sessionId}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: controller.signal
  });
  assert.equal(res.status, 200);
  assert(res.headers.get('content-type')?.includes('text/event-stream'));

  const events = [];
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';

  const pump = (async () => {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let sep;
        while ((sep = buf.indexOf('\n\n')) !== -1) {
          const block = buf.slice(0, sep);
          buf = buf.slice(sep + 2);
          let evType = 'message';
          let dataStr = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('event: ')) evType = line.slice(7).trim();
            else if (line.startsWith('data: ')) dataStr += line.slice(6);
          }
          if (dataStr) {
            events.push({ type: evType, at: Date.now(), data: JSON.parse(dataStr) });
          }
        }
      }
    } catch {}
  })();

  return {
    events,
    close: async () => {
      clearInterval(presenceTimer);
      controller.abort();
      await pump;
    }
  };
}

test('HTTP & SSE server: V0.4 multi-node Chapter 8 lifecycle, SSE immediate sync & 500ms telemetry, privacy, stale node rejection, and follow-replay', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'shift-test-'));
  const proc = spawn(process.execPath, ['src/server.mjs'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', SHIFT_SAVE_FILE: join(scratch, 'sessions.json') },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc']
  });
  let startupErrors = '';
  proc.stderr.on('data', chunk => { startupErrors += chunk; });

  try {
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(BASE + '/');
        if (r.ok) {
          ready = true;
          break;
        }
      } catch {}
      await sleep(100);
    }
    assert(ready, 'Server failed to listen on test port: ' + startupErrors);

    // Cross-origin POST rejected
    const csrf = await req('/api/create', {
      method: 'POST',
      body: { mode: 'pilot' },
      headers: { Origin: 'https://evil.example' }
    });
    assert.equal(csrf.status, 403);

    // Create pilot session
    const created = await req('/api/create', { method: 'POST', body: { mode: 'pilot', caseVariant: 'evening_a' } });
    assert.equal(created.status, 200);
    const { id, token: mToken, invite } = created.json;
    assert(id && mToken && invite);

    // Join as Liv; second join with same invite rejected
    const joined = await req(`/api/join?id=${id}`, { method: 'POST', body: { invite } });
    assert.equal(joined.status, 200);
    const lToken = joined.json.token;
    assert.notEqual(lToken, mToken);

    const dupJoin = await req(`/api/join?id=${id}`, { method: 'POST', body: { invite } });
    assert.equal(dupJoin.status, 400);

    // Bad bearer token rejected on both /api/state and /api/stream
    const badAuth = await req(`/api/state?id=${id}`, { token: 'invalid' });
    assert.equal(badAuth.status, 403);
    const badStream = await fetch(`${BASE}/api/stream?id=${id}`, {
      headers: { Authorization: 'Bearer invalid' }
    });
    assert.equal(badStream.status, 403);
    const badHistory = await req(`/api/history?id=${id}`, { token: 'invalid' });
    assert.equal(badHistory.status, 403);
    const sharedHistory = await req(`/api/history?id=${id}`, { token: lToken });
    assert.equal(sharedHistory.status, 200);
    assert(Array.isArray(sharedHistory.json.transcript));
    assert(Array.isArray(sharedHistory.json.journal));
    assert(!('choices' in sharedHistory.json));

    // Asset map serves approved canonical/preview URLs and excludes restricted X05V
    const assetMap = await req('/asset-map');
    assert.equal(assetMap.status, 200);
    assert(!assetMap.json.some(a => a.id === 'X05V'));
    assert(assetMap.json.some(a => a.id === 'X05'));

    // Connect SSE streams for both Michael and Liv
    const mStream = await openSseReader(id, mToken);
    const lStream = await openSseReader(id, lToken);
    await sleep(150);

    assert(mStream.events.some(e => e.type === 'state'));
    assert(lStream.events.some(e => e.type === 'state'));
    const livInitial = lStream.events.filter(e => e.type === 'state').at(-1).data;
    assert.equal(livInitial.scene.id, '08.01');
    assert.deepEqual(livInitial.scene.choices, [], 'Waiting player must receive zero choices over SSE');

    // Michael commits opening line -> Liv immediately receives SSE state push with contextual replies!
    const mInitial = mStream.events.filter(e => e.type === 'state').at(-1).data;
    const oldNodeId = mInitial.conv.nodeId;
    const oldNodeRev = mInitial.conv.nodeRev;

    const rOpen = await req(`/api/action?id=${id}`, {
      method: 'POST',
      token: mToken,
      body: {
        type: 'reply',
        scene: '08.01',
        nodeId: oldNodeId,
        nodeRev: oldNodeRev,
        choice: 'm_normal_once'
      }
    });
    assert.equal(rOpen.status, 200);

    // Stale submission with old nodeId/nodeRev in the same scene rejected with 400
    const staleResp = await req(`/api/action?id=${id}`, {
      method: 'POST',
      token: mToken,
      body: {
        type: 'reply',
        scene: '08.01',
        nodeId: oldNodeId,
        nodeRev: oldNodeRev,
        choice: 'm_normal_once'
      }
    });
    assert.equal(staleResp.status, 400);

    await sleep(120);
    const livAfterPush = lStream.events.filter(e => e.type === 'state').at(-1).data;
    assert.equal(livAfterPush.turn, 'liv');
    assert(livAfterPush.scene.choices.some(c => c.id === 'l_define_normal'));

    // Walk full Chapter 8 multi-node pilot 08.01 -> 08.10 over HTTP, verifying 500ms telemetry in 08.03
    let checked500msTelemetry = false;
    let safety = 400;
    while (safety-- > 0) {
      const mState = (await req(`/api/state?id=${id}`, { token: mToken })).json;
      const lState = (await req(`/api/state?id=${id}`, { token: lToken })).json;
      if (mState.finished) break;

      if (mState.scene.id === '08.03' && !checked500msTelemetry) {
        checked500msTelemetry = true;
        // Connect ECG lead and measure ~1.6s of SSE telemetry events (expect >= 2 telemetry pushes at ~500ms cadence)
        await req(`/api/action?id=${id}`, {
          method: 'POST',
          token: lToken,
          body: { type: 'task', scene: '08.03', task: 'attach_ecg' }
        });
        const countBefore = lStream.events.filter(e => e.type === 'telemetry').length;
        await sleep(1650);
        const countAfter = lStream.events.filter(e => e.type === 'telemetry').length;
        assert(countAfter - countBefore >= 2, `Expected >=2 500ms SSE telemetry frames, got ${countAfter - countBefore}`);
      }

      if (mState.conv?.quiet || !mState.turn) {
        if (mState.physicalGate?.required === 'patient_movement') {
          const sc = mState.scene.id;
          let inst = mState.procedures?.active?.find(p => p.type === 'patient_movement');
          if (!inst) {
            await req(`/api/action?id=${id}`, { method: 'POST', token: mToken, body: { type: 'procedure', scene: sc, op: 'start', procedureType: 'patient_movement' } });
            inst = (await req(`/api/state?id=${id}`, { token: mToken })).json.procedures?.active?.find(p => p.type === 'patient_movement');
          }
          assert(inst, 'Expected an active stretcher procedure');
          const movementSteps = mState.physicalGate.direction === 'unload'
            ? ['prepare_unload', 'verify', 'unload', 'move_to_receiving', 'transfer_to_staff']
            : ['deploy', 'verify', 'rails_belts', ...(inst.steps.routeRequired ?? []).map(stage => 'route:' + stage), 'dock'];
          for (const action of movementSteps) {
            const verify = action === 'verify';
            const stepAction = action.startsWith('route:') ? 'move_route' : action;
            const payload = action.startsWith('route:') ? { stage: action.slice(6) } : {};
            const actorToken = verify ? lToken : mToken;
            const engaged = await req(`/api/action?id=${id}`, {
              method: 'POST', token: actorToken,
              body: { type: 'procedure', scene: sc, op: 'engage', instanceId: inst.instanceId, expectedRev: inst.rev, action: stepAction, payload }
            });
            assert.equal(engaged.status, 200, `Stretcher engagement failed: ${action}`);
            const current = engaged.json.procedures.active.find(p => p.instanceId === inst.instanceId);
            const attempt = current.engagements[verify ? 'liv' : 'michael'];
            await sleep((attempt.seconds + .4) * 1000);
            const values = attempt.mode === 'hold' ? [.8] : attempt.mode === 'steady' ? [1]
              : attempt.mode === 'sequence' ? [1,2,3,4] : taskGeometry('patient_movement',stepAction,payload).target;
            const result = await req(`/api/action?id=${id}`, {
              method: 'POST', token: actorToken,
              body: { type: 'procedure', scene: sc, op: verify ? 'verify' : 'step', instanceId: inst.instanceId, expectedRev: current.rev, action: stepAction, payload: { ...payload, proof: { token: attempt.token, layoutVersion: 2, values } } }
            });
            assert.equal(result.status, 200, `Stretcher step failed: ${action}`);
            inst = (await req(`/api/state?id=${id}`, { token: mToken })).json.procedures?.active?.find(p => p.instanceId === inst.instanceId);
          }
          await sleep(150);
          continue;
        }
        await sleep(450);
        continue;
      }

      const activeTok = mState.turn === 'michael' ? mToken : lToken;
      const activeState = mState.turn === 'michael' ? mState : lState;
      const usable = activeState.scene.choices.filter(c => !['m_ill_start_watch_me', 'l_u_start_it_test'].includes(c.id));
      const pool = usable.length ? usable : activeState.scene.choices;
      const pickChoice =
        pool.find(c =>
          /handbrake|pull in|heading_up|After u|talk plan|Down to the ambulance|Smooth road|One-nil|wheel him in|sign off|back to the truck|curtain closed/i.test(
            c.text
          )
        ) || pool[0];
      assert(pickChoice, `Missing choice on ${activeState.scene.id}:${activeState.conv.nodeId}`);

      const actRes = await req(`/api/action?id=${id}`, {
        method: 'POST',
        token: activeTok,
        body: {
          type: 'reply',
          scene: activeState.scene.id,
          nodeId: activeState.conv.nodeId,
          nodeRev: activeState.conv.nodeRev,
          choice: pickChoice.id
        }
      });
      assert.equal(actRes.status, 200);
    }

    assert(checked500msTelemetry, 'Should have reached 08.03 and verified 500ms SSE telemetry');
    const finState = (await req(`/api/state?id=${id}`, { token: mToken })).json;
    assert.equal(finState.finished, true);

    await mStream.close();
    await lStream.close();

    // Late command on finished shift rejected cleanly
    const late = await req(`/api/action?id=${id}`, {
      method: 'POST',
      token: mToken,
      body: { type: 'reply', scene: '08.10', choice: 'c1' }
    });
    assert.equal(late.status, 400);

    // Host starts variant replay; Liv follows via /api/follow-replay
    const rep = await req(`/api/replay?id=${id}`, {
      method: 'POST',
      token: mToken,
      body: { chapter: '08', newSeed: false, caseVariant: 'evening_b' }
    });
    assert.equal(rep.status, 200);

    const follow = await req(`/api/follow-replay?id=${id}`, {
      method: 'POST',
      token: lToken,
      body: {}
    });
    assert.equal(follow.status, 200);
    assert.equal(follow.json.id, rep.json.id);

    const newLivState = (await req(`/api/state?id=${follow.json.id}`, { token: follow.json.token })).json;
    assert.equal(newLivState.joined, true);
    assert.equal(newLivState.scene.id, '08.01');
  } finally {
    if (proc.exitCode === null && proc.signalCode === null) {
      await new Promise(resolve => {
        const timeout = setTimeout(() => proc.kill(), 10000);
        proc.once('exit', () => { clearTimeout(timeout); resolve(); });
        proc.send('shutdown');
      });
    }
    assert.equal(dirname(scratch), resolve(tmpdir()));
    for (const file of await readdir(scratch)) {
      assert(file.startsWith('sessions.json'), 'Only checkpoint test files belong in this scratch directory');
      await rm(join(scratch, file), { force: true });
    }
    await rmdir(scratch);
  }
});
