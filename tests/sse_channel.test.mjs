import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {SseChannel} from '../src/sse_channel.mjs';

class Response extends EventEmitter {
  constructor(){super();this.frames=[];this.ready=true;this.writableLength=0;this.destroyed=false;}
  write(frame){this.frames.push(frame);this.writableLength+=Buffer.byteLength(frame);return this.ready;}
  destroy(){this.destroyed=true;this.emit('close');}
  drain(){this.writableLength=0;this.emit('drain');}
}
const data=frame=>JSON.parse(frame.split('data: ')[1]);

test('Slow SSE subscribers retain only the latest state and matching later telemetry',()=>{
  const response=new Response(),channel=new SseChannel(response);
  response.ready=false;
  channel.send('state',{rev:1,role:'liv',choices:[]});
  for(let rev=2;rev<=1000;rev++){
    channel.send('state',{rev,role:'liv',choices:[]});
    channel.send('telemetry',{rev,actionRev:rev});
  }
  assert.equal(response.frames.length,1);
  assert.ok(channel.framesCoalesced>900);
  response.ready=true;response.drain();
  assert.equal(response.frames.length,3);
  assert.equal(data(response.frames[1]).rev,1000);
  assert.equal(data(response.frames[2]).rev,1000);
  assert.deepEqual(data(response.frames[1]).choices,[]);
  channel.dispose();assert.equal(response.listenerCount('drain'),0);assert.equal(response.listenerCount('error'),0);
});

test('A later full state discards obsolete queued telemetry and keepalive never adds backlog',()=>{
  const response=new Response(),channel=new SseChannel(response);response.ready=false;
  channel.send('state',{rev:1});channel.send('telemetry',{rev:2});channel.send('state',{rev:3});channel.comment();
  assert.equal(response.frames.length,1);
  response.ready=true;response.drain();
  assert.equal(response.frames.length,2);assert.equal(data(response.frames[1]).rev,3);
  channel.dispose();
});

test('Oversized or persistently blocked SSE output disconnects instead of growing memory',async()=>{
  const oversized=new Response(),first=new SseChannel(oversized,{maxFrameBytes:100});
  first.send('state',{text:'x'.repeat(200)});assert.equal(oversized.destroyed,true);assert.equal(oversized.frames.length,0);
  const blocked=new Response(),second=new SseChannel(blocked,{drainTimeoutMs:5});blocked.ready=false;
  second.send('state',{rev:1});
  await new Promise(resolve=>setTimeout(resolve,15));
  assert.equal(blocked.destroyed,true);assert.equal(second.state,null);assert.equal(second.timer,null);
  const failed=new Response(),third=new SseChannel(failed);failed.write=()=>{throw Error('closed socket');};
  third.send('state',{rev:1});assert.equal(failed.destroyed,true);
});
