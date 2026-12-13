import test from 'node:test';
import assert from 'node:assert/strict';
import { taskGeometry, fitTaskSpace } from '../public/task_geometry.mjs';
import { procedureInteraction, validateInteraction } from '../public/interaction_rules.mjs';

test('ECG electrodes have distinct destinations and a different lead destination is rejected',()=>{
  const targets=['ra','la','rl','ll'].map(region=>taskGeometry('ecg_placement','place_region',{region}).target);
  assert.equal(new Set(targets.map(JSON.stringify)).size,4);
  const challenge={...procedureInteraction('ecg_placement','place_region',{region:'ra'}),token:'test'};
  validateInteraction(challenge,{token:'test',values:targets[0]},5);
  assert.throws(()=>validateInteraction(challenge,{token:'test',values:targets[3]},5),/destination/);
});

test('Fastening checks require eight different objects rather than eight arbitrary presses',()=>{
  const challenge={...procedureInteraction('equipment_inspection','inspect_item',{item:'pax_seals'}),token:'test'};
  assert.throws(()=>validateInteraction(challenge,{token:'test',values:[8]},5),/distinct/);
  assert.throws(()=>validateInteraction(challenge,{token:'test',values:[1,2,3,4,5,6,7,7]},5),/distinct/);
  validateInteraction(challenge,{token:'test',values:[8,7,6,5,4,3,2,1]},5);
});

test('Historic attempts remain completable by historic and upgraded clients without changing their tokens',()=>{
  const old={mode:'drag',seconds:1.2,token:'saved',procedureType:'ecg_placement',action:'place_region',payload:{region:'ll'}};
  validateInteraction(old,{token:'saved',values:[.8,.5]},5);
  validateInteraction(old,{token:'saved',layoutVersion:2,values:[.67,.68]},5);
  const oldClothing={mode:'trace',seconds:1.8,token:'clothing',procedureType:'decon_cleanup',action:'cleanup_step',payload:{stepId:'change_clothing'}};
  validateInteraction(oldClothing,{token:'clothing',values:[1,2,3,4]},5);
  validateInteraction(oldClothing,{token:'clothing',layoutVersion:2,values:[.76,.64]},5);
});

test('Responsive drawing transforms preserve geometry in narrow and short viewports',()=>{
  for(const [w,h] of [[264,180],[334,220],[684,110],[1000,600]]){
    const transform=fitTaskSpace(w,h);
    assert(transform.scale>0);
    assert(1000*transform.scale<=w+.001&&600*transform.scale<=h+.001);
    const x=transform.x+430*transform.scale,y=transform.y+320*transform.scale;
    assert(Math.abs((x-transform.x)/transform.scale-430)<.001);
    assert(Math.abs((y-transform.y)/transform.scale-320)<.001);
  }
});
