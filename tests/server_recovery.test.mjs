import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { create, join as joinFixture } from '../src/engine.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
async function start(file) {
  const child = spawn(process.execPath, ['src/server.mjs'], {
    cwd: root, env: { ...process.env, HOST: '127.0.0.1', PORT: '0', SHIFT_SAVE_FILE: file },
    stdio: ['ignore','pipe','pipe','ipc']
  });
  let output = '', errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  const base = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { child.kill(); reject(Error('Isolated recovery server did not start: ' + errors)); }, 10000);
    child.on('error', error => { clearTimeout(timeout); reject(error); });
    child.once('exit', code => { clearTimeout(timeout); reject(Error(`Recovery server exited ${code}: ${errors}`)); });
    child.stdout.on('data', chunk => {
      output += chunk;
      const url = output.match(/Shift starter: (http:\/\/127\.0\.0\.1:\d+)/)?.[1];
      if (url) { clearTimeout(timeout); resolve(url); }
    });
  });
  return {
    child, base,
    async stop() {
      if (child.exitCode !== null) return;
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => { child.kill(); reject(Error('Graceful shutdown timed out')); }, 10000);
        child.once('exit', code => { clearTimeout(timeout); code === 0 ? resolve() : reject(Error(`Shutdown failed ${code}: ${errors}`)); });
        child.send('shutdown');
      });
    },
    async api(route, { data, token, requestId } = {}) {
      const response = await fetch(base + route, {
        method: data === undefined ? 'GET' : 'POST',
        headers: { ...(data === undefined ? {} : { 'Content-Type':'application/json' }), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(requestId ? {'X-Shift-Request-Id':requestId} : {}) },
        body: data === undefined ? undefined : JSON.stringify(data)
      });
      return { status: response.status, body: await response.json() };
    }
  };
}

test('HTTP server gracefully persists every mode, restores private sessions and recovers a corrupt primary', async t => {
  const dir = await fs.mkdtemp(path.join(tmpdir(), 'shift-v073-http-'));
  assert.equal(path.dirname(dir), path.resolve(tmpdir()));
  const file = path.join(dir, 'sessions.json');
  let server;
  t.after(async () => {
    if (server) await server.stop();
    await fs.rm(dir, { recursive: true, force: true });
  });
  server = await start(file);
  const modes = [ { mode:'full' }, { mode:'full', caseVariants:{evening:'evening_c'} }, {mode:'opening'}, {mode:'pilot'},
    {mode:'practice_chapter',chapter:'05'}, {mode:'practice_incident',incident:'trauma'} ];
  const sessions = [];
  for (const data of modes) {
    const result = await server.api('/api/create', { data });
    assert.equal(result.status, 200);
    sessions.push(result.body);
  }
  const first = sessions[0];
  const joined = await server.api('/api/join?id='+first.id, { data:{invite:first.invite} });
  assert.equal(joined.status, 200);
  const history = await server.api('/api/history?id='+first.id, { token:first.token });
  assert.equal(history.status, 200);
  assert.ok(history.body.cursor.transcript > 0);
  assert.equal('choices' in history.body, false);
  const delta = await server.api(`/api/history?id=${first.id}&transcriptAfter=${history.body.cursor.transcript}&journalAfter=${history.body.cursor.journal}`, {token:joined.body.token});
  assert.deepEqual(delta.body.transcript, []);
  assert.deepEqual(delta.body.journal, []);
  assert.equal((await server.api('/api/history?id='+first.id+'&transcriptAfter=-1', {token:first.token})).status, 400);
  await server.stop(); server = null;
  const saved = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.equal(Object.keys(saved.sessions).length, 4);
  assert.equal(Object.keys(saved.practiceSessions).length, 2);
  server = await start(file);
  for (let i = 0; i < sessions.length; i++) {
    const result = await server.api('/api/state?id='+sessions[i].id, {token:sessions[i].token});
    assert.equal(result.status, 200);
    assert.equal(result.body.mode, modes[i].mode);
    assert.equal(result.body.role, 'michael');
    assert.equal(result.body.partnerOnline, false);
  }
  const partner = await server.api('/api/state?id='+first.id, {token:joined.body.token});
  assert.equal(partner.body.role, 'liv');
  assert.deepEqual(partner.body.scene.choices, []);
  assert.equal((await server.api('/api/state?id='+first.id, {token:'invalid'})).status, 403);
  await server.stop(); server = null;
  await fs.writeFile(file, '{interrupted-write');
  server = await start(file);
  const recovered = await server.api('/api/state?id='+first.id, {token:first.token});
  assert.equal(recovered.status, 200);
  const corruptCopy = (await fs.readdir(dir)).find(name=>name.includes('.corrupt-'));
  assert.equal(await fs.readFile(path.join(dir,corruptCopy),'utf8'), '{interrupted-write');
  await server.stop(); server = null;
});

test('HTTP duplicate and lost-response retries preserve one effect and reject malformed or conflicting requests', async t => {
  const dir=await fs.mkdtemp(path.join(tmpdir(),'shift-v073-http-'));
  assert.equal(path.dirname(dir),path.resolve(tmpdir()));
  const file=path.join(dir,'sessions.json'); let server;
  t.after(async()=>{if(server)await server.stop();await fs.rm(dir,{recursive:true,force:true});});
  server=await start(file);
  const client=randomUUID(), createId=`${client}:1`;
  const created=await Promise.all([1,2].map(()=>server.api('/api/create',{data:{mode:'opening'},requestId:createId})));
  assert.equal(created[0].status,200);assert.equal(created[1].status,200);
  assert.equal(created[0].body.id,created[1].body.id);
  const auth=created[0].body, livClient=randomUUID(), joinId=`${livClient}:1`;
  const joined=await server.api('/api/join?id='+auth.id,{data:{invite:auth.invite},requestId:joinId});
  const retriedJoin=await server.api('/api/join?id='+auth.id,{data:{invite:auth.invite},requestId:joinId});
  assert.equal(retriedJoin.status,200);assert.equal(retriedJoin.body.token,joined.body.token);
  const before=(await server.api('/api/state?id='+auth.id,{token:auth.token})).body.actionRev;
  const actionId=`${client}:2`, action={type:'pause',value:true};
  const actions=await Promise.all([1,2].map(()=>server.api('/api/action?id='+auth.id,{data:action,token:auth.token,requestId:actionId})));
  assert.equal(actions[0].status,200);assert.equal(actions[1].status,200);
  assert.equal(actions[1].body.actionRev,before+1);
  assert.equal('requestReceipts' in actions[0].body,false);
  assert.equal((await server.api('/api/action?id='+auth.id,{data:{type:'pause',value:false},token:auth.token,requestId:actionId})).status,409);
  assert.equal((await server.api('/api/create',{data:{mode:'pilot'},requestId:createId})).status,409);
  const invalid=[null,[],{type:'pause',value:'false'},{type:'task',task:'history',stability:100},
    {type:'inventory',op:'transfer_item',qty:-1},{type:'procedure',payload:{region:'constructor'}}];
  for(const data of invalid) assert.equal((await server.api('/api/action?id='+auth.id,{data,token:auth.token})).status,400);
  assert.equal((await server.api('/api/state?id=constructor',{token:auth.token})).status,404);
  const large=await fetch(server.base+'/api/action?id='+auth.id,{method:'POST',headers:{Authorization:'Bearer '+auth.token,'Content-Type':'application/json'},body:JSON.stringify({type:'mdt_radio',detail:'ä'.repeat(9000)})});
  assert.equal(large.status,413);
  const nonJson=await fetch(server.base+'/api/action?id='+auth.id,{method:'POST',headers:{Authorization:'Bearer '+auth.token,'Content-Type':'text/plain'},body:'{}'});
  assert.equal(nonJson.status,415);
  const saved=JSON.parse(await fs.readFile(file,'utf8'));
  assert.equal(Object.keys(saved.sessions).length,1,'All acknowledged requests are already durable');
  await server.stop();server=await start(file);
  const recovered=await server.api('/api/action?id='+auth.id,{data:action,token:auth.token,requestId:actionId});
  assert.equal(recovered.status,200);assert.equal(recovered.body.actionRev,before+1);
  const recoveredCreate=await server.api('/api/create',{data:{mode:'opening'},requestId:createId});
  assert.equal(recoveredCreate.body.id,auth.id);
  assert.equal(recoveredCreate.body.token,auth.token);
  await server.stop();server=null;
});

test('Targeted completed-pilot fixture: host replay and partner follow retries return the same new session', async t => {
  const dir=await fs.mkdtemp(path.join(tmpdir(),'shift-v073-http-'));
  assert.equal(path.dirname(dir),path.resolve(tmpdir()));
  const file=path.join(dir,'sessions.json');let server;
  t.after(async()=>{if(server)await server.stop();await fs.rm(dir,{recursive:true,force:true});});
  const original=create(7304,100000,'pilot');
  const livToken=joinFixture(original,original.invite,100000);
  original.finished=true;
  await fs.writeFile(file,JSON.stringify({[original.id]:original}));
  server=await start(file);
  const hostId=`${randomUUID()}:1`, data={chapter:'08',newSeed:false,caseVariant:'evening_b'};
  const first=await server.api('/api/replay?id='+original.id,{data,token:original.tokens.michael,requestId:hostId});
  const retry=await server.api('/api/replay?id='+original.id,{data,token:original.tokens.michael,requestId:hostId});
  assert.equal(first.status,200);assert.equal(retry.body.id,first.body.id);
  const followId=`${randomUUID()}:1`;
  const followed=await server.api('/api/follow-replay?id='+original.id,{data:{},token:livToken,requestId:followId});
  const followedAgain=await server.api('/api/follow-replay?id='+original.id,{data:{},token:livToken,requestId:followId});
  assert.equal(followed.status,200);assert.equal(followedAgain.body.id,first.body.id);
  assert.equal(followedAgain.body.token,followed.body.token);
  await server.stop();server=null;
});

test('Passive HTTP reads and an open SSE stream cannot keep an inactive role present',async t=>{
  const dir=await fs.mkdtemp(path.join(tmpdir(),'shift-v073-http-'));
  assert.equal(path.dirname(dir),path.resolve(tmpdir()));
  const file=path.join(dir,'sessions.json');let server;
  t.after(async()=>{if(server)await server.stop();await fs.rm(dir,{recursive:true,force:true});});
  server=await start(file);
  const created=await server.api('/api/create',{data:{mode:'opening'}}),auth=created.body;
  const joined=await server.api('/api/join?id='+auth.id,{data:{invite:auth.invite}}),livToken=joined.body.token;
  const mClient=randomUUID(),lClient=randomUUID(),started=Date.now();
  assert.equal((await server.api('/api/presence?id='+auth.id,{data:{clientId:mClient,role:'liv'},token:auth.token})).status,400);
  while(Date.now()-started<12500){
    await server.api('/api/presence?id='+auth.id,{data:{clientId:mClient},token:auth.token});
    await server.api('/api/state?id='+auth.id,{token:livToken});
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  const inactive=(await server.api('/api/state?id='+auth.id,{token:auth.token})).body;
  assert.equal(inactive.partnerOnline,false,'Repeated Liv reads are not Liv heartbeat input');
  const stream=await fetch(server.base+'/api/stream?id='+auth.id,{headers:{Authorization:'Bearer '+livToken}});
  assert.equal(stream.status,200);
  assert.equal((await server.api('/api/state?id='+auth.id,{token:auth.token})).body.partnerOnline,false,'SSE connection does not refresh presence');
  await stream.body.cancel();
  await new Promise(resolve=>setTimeout(resolve,300));
  const frozen=(await server.api('/api/state?id='+auth.id,{token:auth.token})).body;
  assert.equal(frozen.clockSeconds,inactive.clockSeconds);
  await server.api('/api/presence?id='+auth.id,{data:{clientId:lClient},token:livToken});
  assert.equal((await server.api('/api/state?id='+auth.id,{token:auth.token})).body.partnerOnline,true);
  await server.stop();server=null;
});
