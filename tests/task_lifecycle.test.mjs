import test from 'node:test';
import assert from 'node:assert/strict';
import { mountInteraction } from '../public/task_interaction.js';
import { procedureInteraction } from '../public/interaction_rules.mjs';
import { reconcileWorkspace } from '../public/workspace_dom.mjs';

function harness() {
  const keys=['document','window','performance','requestAnimationFrame','cancelAnimationFrame','ResizeObserver','Path2D'];
  const previous=Object.fromEntries(keys.map(key=>[key,globalThis[key]]));
  let now=0,next=0,focus=null;const frames=new Map(),events=new Map(),observers=new Set();
  const context=new Proxy({}, {get:(o,key)=>o[key] ?? (key==='measureText'?()=>({width:30}):key.startsWith('create')?()=>({addColorStop(){}}):()=>{}),set:(o,key,value)=>(o[key]=value,true)});
  class Element {
    constructor(tag='div',attrs={}) {this.nodeType=1;this.tagName=tag.toUpperCase();this.attrs={...attrs};this.childNodes=[];this.dataset={};this.style={};this.isConnected=true;this.classList={toggle(){}};this.clientWidth=1000;this.clientHeight=600;this.clientLeft=0;this.clientTop=0;}
    get id(){return this.attrs.id||'';}get className(){return this.attrs.class||'';}set className(v){this.attrs.class=v;}
    get attributes(){return Object.entries(this.attrs).map(([name,value])=>({name,value}));}
    setAttribute(k,v){this.attrs[k]=String(v);}getAttribute(k){return this.attrs[k]??null;}hasAttribute(k){return k in this.attrs;}removeAttribute(k){delete this.attrs[k];}
    append(...nodes){for(const n of nodes)this.insertBefore(n,null);}appendChild(n){this.append(n);}
    insertBefore(n,before){if(n.parentElement)n.parentElement.childNodes.splice(n.parentElement.childNodes.indexOf(n),1);const i=before?this.childNodes.indexOf(before):this.childNodes.length;this.childNodes.splice(i,0,n);n.parentElement=this;return n;}
    replaceChildren(...nodes){for(const n of this.childNodes)n.parentElement=null;this.childNodes=[];this.append(...nodes);}
    remove(){if(this.parentElement)this.parentElement.childNodes.splice(this.parentElement.childNodes.indexOf(this),1);this.parentElement=null;}
    querySelectorAll(selector){const all=this.childNodes.flatMap(n=>[n,...n.querySelectorAll(selector)]);return all.filter(n=>selector==='input'?n.tagName==='INPUT':false);}
    focus(){focus=this;}setPointerCapture(){}getBoundingClientRect(){return {left:0,top:0,width:1000,height:600};}getContext(){return context;}
  }
  const listenerTarget=name=>({addEventListener:(key,fn)=>events.set(name+key,fn),removeEventListener:key=>events.delete(name+key)});
  globalThis.document={hidden:false,createElement:tag=>new Element(tag),...listenerTarget('doc')};
  globalThis.window={devicePixelRatio:1,...listenerTarget('win')};
  globalThis.performance={now:()=>now};
  globalThis.requestAnimationFrame=fn=>{frames.set(++next,fn);return next;};globalThis.cancelAnimationFrame=id=>frames.delete(id);
  globalThis.ResizeObserver=class{constructor(fn){this.fn=fn;observers.add(this);}observe(){}disconnect(){observers.delete(this);}};
  globalThis.Path2D=class{};
  const advance=ms=>{now+=ms;const pending=[...frames.values()];frames.clear();for(const fn of pending)fn(now);};
  const run=ms=>{for(let i=0;i<ms;i+=20)advance(20);};
  const key=(element,value,up=false)=>element[up?'onkeyup':'onkeydown']?.({key:value,repeat:false,preventDefault(){}});
  return {Element,frames,events,observers,advance,run,key,get focus(){return focus;},restore(){for(const key of keys){if(previous[key]===undefined)delete globalThis[key];else globalThis[key]=previous[key];}}};
}

test('Reconciliation leaves a held canvas attached and disposes only a replaced token',()=>{
  const h=harness();try{
    const root=new h.Element(),old=new h.Element('div',{'data-interaction-token':'one'}),canvas=new h.Element('canvas');old.append(canvas);root.append(old);
    let detach=0;const original=root.insertBefore.bind(root);root.insertBefore=(node,before)=>{if(node===old)detach++;return original(node,before);};
    const incoming=new h.Element();incoming.append(new h.Element('div',{'data-interaction-token':'one'}));
    reconcileWorkspace(root,incoming,()=>assert.fail('A retained interaction must not be disposed'));
    assert.equal(root.childNodes[0],old);assert.equal(old.childNodes[0],canvas);assert.equal(detach,0);
    const changed=new h.Element();changed.append(new h.Element('div',{'data-interaction-token':'two'}));let disposed;
    reconcileWorkspace(root,changed,node=>disposed=node);assert.equal(disposed,old);assert.equal(root.childNodes[0].getAttribute('data-interaction-token'),'two');
  }finally{h.restore();}
});

test('Held input survives state updates, uses the latest callback, and cancels on pause/background/sleep',()=>{
  const h=harness();try{
    const root=new h.Element(),challenge={...procedureInteraction('med_preparation','draw_syringe'),token:'hold-lifecycle',action:'draw_syringe',payload:{}};
    let old=0,fresh=0;const options={challenge,procedureType:'med_preparation',context:{steps:{agent:'monitor_hold'}},paused:false,onComplete:()=>old++,onRestart(){}};
    const controller=mountInteraction(root,options),canvas=h.focus;
    h.key(canvas,' ');h.run(900);
    assert.equal(mountInteraction(root,{...options,onComplete:()=>fresh++}),controller);assert.equal(h.focus,canvas);
    h.run(1020);h.key(canvas,' ',true);h.run(500);assert.equal(old,0);assert.equal(fresh,1);
    controller.dispose();assert.equal(h.observers.size,0);assert.equal(h.events.size,0);assert.equal(h.frames.size,0);

    for(const kind of ['pause','hidden','sleep','blur','capture']) {
      const c=mountInteraction(root,{...options,challenge:{...challenge,token:'cancel-'+kind},onComplete:()=>assert.fail(kind+' completed cancelled input')});const target=h.focus;
      h.key(target,' ');h.run(900);
      if(kind==='pause'){c.update({...options,paused:true});h.run(3000);c.update(options);}
      if(kind==='hidden'){document.hidden=true;h.events.get('docvisibilitychange')();h.advance(5000);document.hidden=false;h.events.get('docvisibilitychange')();}
      if(kind==='sleep')h.advance(5000);
      if(kind==='blur')h.events.get('winblur')();
      if(kind==='capture')target.onlostpointercapture();
      h.run(1100);h.key(target,' ',true);h.run(500);c.dispose();
    }
  }finally{h.restore();}
});

test('All six motor modes complete through supported keyboard controls and dispose listeners',()=>{
  const cases=[['med_preparation','draw_syringe',{}],['ecg_placement','place_region',{region:'ra'}],['physical_assessment','inspect_region',{region:'head_neuro'}],['spo2_nibp_setup','place_region',{region:'upper_arm_cuff'}],['equipment_inspection','inspect_item',{item:'corpuls_battery'}],['equipment_inspection','inspect_item',{item:'pax_seals'}]];
  const h=harness();try{
    for(const [i,[type,action,payload]]of cases.entries()){
      let proof;const challenge={...procedureInteraction(type,action,payload),token:'keyboard-'+i,action,payload};
      const root=new h.Element(),controller=mountInteraction(root,{challenge,procedureType:type,context:{steps:{agent:'monitor_hold'}},paused:false,onComplete:p=>proof=p,onRestart(){}}),canvas=h.focus;
      if(challenge.mode==='hold'){h.key(canvas,' ');h.run(1920);h.key(canvas,' ',true);}
      if(['trace','sequence'].includes(challenge.mode))for(const n of ['1','2','3','4'])h.key(canvas,n);
      if(challenge.mode==='repeat')for(let j=0;j<8;j++)h.key(canvas,' ');
      if(challenge.mode==='drag'){for(let j=0;j<10;j++)h.key(canvas,'ArrowRight');for(let j=0;j<16;j++)h.key(canvas,'ArrowUp');h.key(canvas,'Enter');}
      if(challenge.mode==='steady'){for(let j=0;j<15;j++)h.key(canvas,'ArrowRight');for(let j=0;j<21;j++)h.key(canvas,'ArrowUp');h.key(canvas,'Enter');}
      h.run(4000);assert.ok(proof,challenge.mode+' must complete');assert.equal(proof.token,challenge.token);controller.dispose();
    }
    assert.equal(h.frames.size,0);assert.equal(h.events.size,0);assert.equal(h.observers.size,0);
  }finally{h.restore();}
});
