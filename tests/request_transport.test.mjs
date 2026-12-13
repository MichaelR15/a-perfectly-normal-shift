import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { RequestTransport, createRequestClientId } from '../public/request_transport.mjs';
const storage = () => {
  const map = new Map();
  return { getItem:key=>map.get(key)||null, setItem:(key,value)=>map.set(key,value), removeItem:key=>map.delete(key) };
};
const response = (value, status = 200) => new Response(JSON.stringify(value), { status });

test('Browser request identity supports WebCrypto contexts without randomUUID', () => {
  const id=createRequestClientId({getRandomValues:bytes=>{for(let i=0;i<bytes.length;i++)bytes[i]=i;return bytes;}});
  assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.throws(()=>createRequestClientId({}),/unavailable/);
  assert.match(new RequestTransport().client.id,/^[0-9a-f-]{36}$/);
});

test('Browser-native fetch retains its required global receiver', async () => {
  const transport=new RequestTransport({uuid:randomUUID,fetchImpl:async function(){
    assert.equal(this,globalThis);return response({id:'session'});
  }});
  assert.equal((await transport.send('state',undefined,{id:'session'})).id,'session');
});

test('Lost responses retry the same identity and body without duplicating a consequential action', async () => {
  const identities = [], bodies = [], committed = new Set();
  let effects = 0, calls = 0;
  const transport = new RequestTransport({ storage:storage(), uuid:randomUUID, delay:async()=>{}, fetchImpl:async (url, options)=>{
    calls++; const id=options.headers['X-Shift-Request-Id']; identities.push(id); bodies.push(options.body);
    if (!committed.has(id)) { committed.add(id); effects++; }
    if (calls === 1) throw Error('Response lost after server commit');
    return response({id:'session',rev:2});
  } });
  assert.equal((await transport.send('action',{type:'pause',value:true},{id:'session',token:'test-token'},{role:'michael'})).rev,2);
  assert.equal(effects,1); assert.equal(calls,2);
  assert.equal(identities[0],identities[1]); assert.equal(bodies[0],bodies[1]);
  assert.equal(transport.pending(),null);
});

test('An uncertain action survives reload without storing credentials and blocks a fresh duplicate', async () => {
  const shared = storage();
  const transport = new RequestTransport({ storage:shared, uuid:randomUUID, delay:async()=>{}, fetchImpl:async()=>{throw Error('offline');} });
  await assert.rejects(transport.send('action',{type:'task',task:'measure'},{id:'session',token:'test-token'},{role:'michael'}),error=>error.pendingRequest);
  const pending=transport.pending();
  assert.equal(pending.route,'action'); assert.equal(pending.role,'michael');
  assert.equal(JSON.stringify(pending).includes('test-token'),false);
  await assert.rejects(transport.send('action',{type:'task',task:'measure'},{id:'session'}),/previous action/);
  let recoveredIdentity;
  const reloaded = new RequestTransport({ storage:shared, uuid:randomUUID, fetchImpl:async(url,opts)=>{
    recoveredIdentity=opts.headers['X-Shift-Request-Id']; return response({id:'session',rev:3});
  } });
  const restored=reloaded.pending();
  await reloaded.send(restored.route,restored.data,{id:restored.sessionId},{requestId:restored.requestId,role:restored.role});
  assert.equal(recoveredIdentity,pending.requestId);
  assert.equal(reloaded.pending(),null);
});

test('Domain rejections are not retried; authentication-changing outbox clears only after saving credentials', async () => {
  let calls=0;
  const transport=new RequestTransport({storage:storage(),uuid:randomUUID,delay:async()=>{},fetchImpl:async()=>{
    calls++; return response({error:'Stale procedure revision'},400);
  }});
  await assert.rejects(transport.send('action',{type:'procedure'},{id:'session'}),/Stale procedure/);
  assert.equal(calls,1); assert.equal(transport.pending(),null);
  transport.fetch=async()=>response({id:'new-session',token:'test-token'});
  await transport.send('create',{mode:'full'},{});
  assert.equal(transport.pending().route,'create');
  transport.clearPending(); assert.equal(transport.pending(),null);
});

test('Each timeout releases its abort controller and retains one recoverable request', async () => {
  let timeouts=0;
  const transport=new RequestTransport({storage:storage(),uuid:randomUUID,timeoutMs:2,attempts:2,delay:async()=>{},fetchImpl:async(url,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>{timeouts++;reject(Error('timeout'));},{once:true});
  })});
  await assert.rejects(transport.send('action',{type:'pause',value:false},{id:'session'}),error=>error.pendingRequest);
  assert.equal(timeouts,2); assert.ok(transport.pending().requestId);
});

test('Blocked browser storage retains an in-memory request and query parameters stay well formed', async () => {
  let url;
  const transport=new RequestTransport({storage:{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');},removeItem(){throw Error('blocked');}},uuid:randomUUID,
    fetchImpl:async value=>{url=value;return response({transcript:[]});}});
  await transport.send('history?transcriptAfter=2&journalAfter=1',undefined,{id:'session'});
  assert.equal(url,'/api/history?transcriptAfter=2&journalAfter=1&id=session');
  transport.write('shift_pending_v073',{route:'action',requestId:'test',data:{type:'pause'},sessionId:'session'});
  assert.equal(transport.pending().route,'action');
  transport.clearPending(); assert.equal(transport.pending(),null);
});
