import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {create,join,act,tick,view,telemetryView,scenes} from '../src/engine.mjs';
import {createPatientState} from '../src/clinical.mjs';

function fixture(){
  const s=create(7310,100000,'pilot');join(s,s.invite,100000);
  s.index=scenes.findIndex(scene=>scene.id==='08.03');s.conv=null;
  s.patient=createPatientState(7310,'evening','evening_b');
  return s;
}
const hash=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');

test('Full state and telemetry reads neither progress simulation nor refresh presence',()=>{
  const s=fixture(),before=hash(s);
  for(let i=0;i<100;i++){
    const now=100000+i*200;
    assert.equal(view(s,'michael',now).clockSeconds,0);
    telemetryView(s,'liv',now);
  }
  assert.equal(hash(s),before);
  assert.equal(s.patient.age,0);assert.equal(s.lastTick,100000);
  assert.deepEqual(s.presence,{michael:100000,liv:100000});
});

test('Equal elapsed time produces identical physiology, task results and history across tick/read cadence',()=>{
  const original=fixture();
  act(original,'michael',{type:'task',scene:'08.03',task:'ask_onset'},100000);
  const run=pattern=>{
    const s=structuredClone(original);let now=100000,index=0;
    while(now<140000){
      const delta=Math.min(pattern[index++%pattern.length],140000-now);now+=delta;
      // Explicit active-client input, independent of the following passive reads.
      s.presence.michael=s.presence.liv=now;
      tick(s,now);
      for(let reads=0;reads<index%5;reads++){view(s,'michael',now);telemetryView(s,'liv',now);}
    }
    const {rev,lastTick,presence,...result}=s;return result;
  };
  const expected=run([250]);
  for(const cadence of [[100],[500],[1000],[100,300,600],[127,371,49,863]])assert.equal(hash(run(cadence)),hash(expected));
  assert.equal(expected.patient.age,40);assert.equal(expected.clockSeconds,40);
  assert.ok(expected.patient.enquiriesAsked.includes('onset'));
});

test('Pause, stale client leases and backward timestamps cannot create catch-up or repeated elapsed time',()=>{
  const s=fixture();
  tick(s,100500);assert.equal(s.patient.age,.5);
  tick(s,100250);assert.equal(s.patient.age,.5);assert.equal(s.lastTick,100500);
  tick(s,100750);assert.equal(s.patient.age,.75);
  act(s,'michael',{type:'pause',value:true},100750);
  tick(s,105750);assert.equal(s.patient.age,.75);
  act(s,'michael',{type:'pause',value:false},105750);
  tick(s,106000);assert.equal(s.patient.age,1);
  tick(s,130000);assert.equal(s.patient.age,1,'Expired presence freezes the missed interval');
  s.presence.michael=s.presence.liv=130000;
  tick(s,130250);assert.equal(s.patient.age,1.25,'Wake resumes from the retained clock');
  assert.throws(()=>tick(s,NaN),/simulation time/);
});
