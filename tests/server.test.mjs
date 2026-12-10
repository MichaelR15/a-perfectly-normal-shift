import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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

test('HTTP server: pilot session lifecycle, auth isolation, CSRF check, duplicate/stale rejection, and partner follow-replay', async () => {
  const proc = spawn(process.execPath, ['src/server.mjs'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    // Wait for server listen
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
    assert(ready, 'Server failed to listen on test port');

    // Cross-origin POST rejected
    const csrf = await req('/api/create', {
      method: 'POST',
      body: { mode: 'pilot' },
      headers: { Origin: 'https://evil.example' }
    });
    assert.equal(csrf.status, 403);

    // Create pilot session
    const created = await req('/api/create', { method: 'POST', body: { mode: 'pilot' } });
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

    // Bad bearer token rejected
    const badAuth = await req(`/api/state?id=${id}`, { token: 'invalid' });
    assert.equal(badAuth.status, 403);

    // Asset map serves approved canonical/preview URLs and excludes restricted X05V
    const assetMap = await req('/asset-map');
    assert.equal(assetMap.status, 200);
    assert(!assetMap.json.some(a => a.id === 'X05V'));
    assert(assetMap.json.some(a => a.id === 'X05'));

    // Walk session 08.01 -> 08.10 to finish
    let guard = 30;
    while (guard-- > 0) {
      const mState = (await req(`/api/state?id=${id}`, { token: mToken })).json;
      const lState = (await req(`/api/state?id=${id}`, { token: lToken })).json;
      if (mState.finished) break;
      const sc = mState.scene;
      if (sc.turnBased) {
        const firstTok = mState.turn === 'michael' ? mToken : lToken;
        const secondTok = mState.turn === 'michael' ? lToken : mToken;
        const r1 = await req(`/api/action?id=${id}`, {
          method: 'POST',
          token: firstTok,
          body: { type: 'reply', scene: sc.id, choice: 'c1' }
        });
        assert.equal(r1.status, 200);
        // Duplicate reply by same player rejected
        const dup = await req(`/api/action?id=${id}`, {
          method: 'POST',
          token: firstTok,
          body: { type: 'reply', scene: sc.id, choice: 'c1' }
        });
        assert.equal(dup.status, 400);

        const r2 = await req(`/api/action?id=${id}`, {
          method: 'POST',
          token: secondTok,
          body: { type: 'reply', scene: sc.id, choice: 'c1' }
        });
        assert.equal(r2.status, 200);

        // Wait for hold window to advance
        for (let w = 0; w < 16; w++) {
          await sleep(350);
          const check = (await req(`/api/state?id=${id}`, { token: mToken })).json;
          if (check.finished || check.scene?.id !== sc.id) break;
        }
      } else {
        await req(`/api/action?id=${id}`, {
          method: 'POST',
          token: mToken,
          body: { type: 'choose', scene: sc.id, choice: 'c1' }
        });
        await req(`/api/action?id=${id}`, {
          method: 'POST',
          token: mToken,
          body: { type: 'ready', scene: sc.id }
        });
        assert.equal(lState.choice, undefined);
        await req(`/api/action?id=${id}`, {
          method: 'POST',
          token: lToken,
          body: { type: 'choose', scene: sc.id, choice: 'c1' }
        });
        await req(`/api/action?id=${id}`, {
          method: 'POST',
          token: lToken,
          body: { type: 'ready', scene: sc.id }
        });
      }
    }

    const finState = (await req(`/api/state?id=${id}`, { token: mToken })).json;
    assert.equal(finState.finished, true);

    // Late command on finished shift rejected cleanly
    const late = await req(`/api/action?id=${id}`, {
      method: 'POST',
      token: mToken,
      body: { type: 'choose', scene: '08.10', choice: 'c1' }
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
    try {
      proc.kill();
    } catch {}
  }
});
