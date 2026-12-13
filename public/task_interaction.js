import { taskPresentation, drawTaskObject, prepareArtCanvas } from './task_visuals.js';
import { procedureInteraction } from './interaction_rules.mjs';
const attempts=new Map();
const mounted=new WeakMap();

export function mountInteraction(root,{challenge,procedureType,context={},reducedMotion,paused,blockedReason,error,onComplete,onRestart}) {
  if(!root)return;
  const existing=mounted.get(root);
  if(existing?.token===challenge.token){existing.update({context,reducedMotion,paused,blockedReason,error,onComplete,onRestart});return existing;}
  existing?.dispose();
  const spec=procedureInteraction(procedureType,challenge.action,challenge.payload),task={...challenge,...spec,token:challenge.token,seconds:Math.max(challenge.seconds,spec.seconds)};
  const presentation=taskPresentation(procedureType,task.action,task.payload,context),g=presentation.geometry;
  if(!attempts.has(task.token))attempts.set(task.token,{x:g.start[0],y:g.start[1],progress:0,visual:0,elapsed:0,order:[],sent:false,readyAt:null,labelChecks:{}});
  if(attempts.size>80)attempts.delete(attempts.keys().next().value);
  const a=attempts.get(task.token);let pressed=false,previous=performance.now(),noticeUntil=0,noticeText='',frame,raf=null,disposed=false,settled=0;
  const inactive=()=>paused||document.hidden||disposed;
  const beginPress=()=>{pressed=true;previous=performance.now();schedule();};
  const cancelInput=()=>{pressed=false;previous=performance.now();if(task.mode==='hold'&&a.readyAt===null)a.progress=0;};
  root.replaceChildren();root.dataset.mode=task.mode;
  const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
  const stage=make('div','task-stage'),canvas=make('canvas','medical-canvas'),overlays=make('div','task-hotspots');
  canvas.tabIndex=0;canvas.setAttribute('role','application');canvas.setAttribute('aria-disabled',String(paused));canvas.setAttribute('aria-label',`${presentation.title}. ${presentation.instruction}`);stage.append(canvas,overlays);
  const guide=make('div','interaction-guide'),instruction=make('p','interaction-instruction',presentation.instruction),keyHelp=make('p','interaction-key-help',({drag:'Arrows move · Enter secures',steady:'Arrows move · Hold Enter',trace:'Trace the areas · or keys 1–4',sequence:'Select controls · or keys 1–4',repeat:'Click each item · or eight separate Space presses',hold:'Hold Space · release in the marked band'})[task.mode]);
  const readout=make('p','interaction-readout'),restart=make('button','work-back','Restart step');restart.disabled=paused;restart.onclick=()=>onRestart();guide.append(instruction,keyHelp,readout);
  const needsLabel=procedureType==='med_preparation'&&task.action==='verify';
  if(needsLabel){const checks=make('fieldset','label-checks');checks.append(make('legend','','Compare the prepared label'));for(const [key,label]of [['agent','Agent / plan'],['amount','Amount code'],['route','Route']]){const row=make('label','label-check'),input=make('input');input.type='checkbox';input.checked=Boolean(a.labelChecks[key]);input.disabled=paused;const val=context.steps?.[key]||'Unrecorded',display=key==='agent'?({support_a:'Simulation agent A',support_b:'Simulation agent B',monitor_hold:'Observation plan'})[val]||val:val;row.append(input,make('span','',`${label}: ${display}`));input.onchange=()=>{a.labelChecks[key]=input.checked;};checks.append(row);}guide.append(checks);}
  guide.append(restart);const progress=make('progress','interaction-progress');progress.max=1;progress.setAttribute('aria-label','Current interaction progress');const feedback=make('p','interaction-feedback');feedback.setAttribute('role','status');root.append(stage,guide,progress,feedback);
  const labelReady=()=>!needsLabel||['agent','amount','route'].every(key=>a.labelChecks[key]);
  const say=text=>{noticeText=text;noticeUntil=performance.now()+Math.max(2200,text.split(/\s+/).length*260);feedback.textContent=text;};
  const bounds=()=>frame?.transform||{scale:1,x:0,y:0};
  const inside=(x,y,at,radius=45)=>{const t=bounds(),hit=Math.max(radius,23/t.scale);return Math.hypot((x-at[0])*1000,(y-at[1])*600)<=hit;};
  const pointer=event=>{const r=canvas.getBoundingClientRect(),t=bounds();return [Math.max(0,Math.min(1,(event.clientX-r.left-canvas.clientLeft-t.x)/(1000*t.scale))),Math.max(0,Math.min(1,(event.clientY-r.top-canvas.clientTop-t.y)/(600*t.scale)))];};
  const target=()=>[g.target[0]+(!reducedMotion&&task.mode==='steady'?Math.sin(a.elapsed*1.1)*.013:0),g.target[1]];
  const select=id=>{if(inactive()||a.sent||a.readyAt!==null)return;if(task.mode==='repeat'){if(a.order.includes(id)){say('That item is already complete. Choose a remaining item.');return;}a.order.push(id);a.progress=a.order.length/8;}else{if(id!==a.order.length+1){say('Start with the highlighted control. Completed checks stay recorded.');return;}a.order.push(id);a.progress=a.order.length/4;}const pt=g.points.find(p=>p.id===id);if(pt){a.x=pt.x;a.y=pt.y;}noticeUntil=0;schedule();};
  function release(){if(!pressed)return;if(inactive()){cancelInput();return;}const now=performance.now();pressed=false;if(task.mode==='hold'){if(a.progress>=.7&&a.progress<=.9)a.readyAt=now;else{a.progress=0;say('Release while the control ring is inside its marked band.');}}if(task.mode==='drag'){if(inside(a.x,a.y,g.target,50)){a.x=g.target[0];a.y=g.target[1];a.progress=1;}else{a.x=g.start[0];a.y=g.start[1];a.progress=0;say('Bring the object all the way to its matching destination.');}}schedule();}
  function update(event){[a.x,a.y]=pointer(event);if(task.mode==='trace'&&pressed){const pt=g.points[a.order.length];if(pt&&inside(a.x,a.y,[pt.x,pt.y],50))select(pt.id);}if(task.mode==='drag'&&pressed){const [sx,sy]=g.start,[tx,ty]=g.target,dx=tx-sx,dy=ty-sy;a.progress=Math.max(0,Math.min(.999,((a.x-sx)*dx+(a.y-sy)*dy)/(dx*dx+dy*dy)));}}
  function down(event){
    if(inactive()||a.sent||a.readyAt!==null)return;event.preventDefault();const at=pointer(event);
    if(!labelReady()){say('Compare and confirm all three label fields first.');return;}
    if(['sequence','repeat'].includes(task.mode)){const pt=g.points.find(p=>inside(...at,[p.x,p.y],40));if(pt)select(pt.id);else say('Choose one of the illustrated controls.');return;}
    if(task.mode==='drag'&&!inside(...at,[a.x,a.y],60)){say('Pick up the highlighted object first.');return;}
    if(task.mode==='hold'&&!inside(...at,g.target,60)){say('Hold the highlighted control on the object.');return;}
    canvas.focus({preventScroll:true});canvas.setPointerCapture(event.pointerId);beginPress();noticeUntil=0;update(event);
  }
  canvas.onpointerdown=down;canvas.onpointermove=e=>{if(!inactive()&&(pressed||task.mode==='steady'))update(e);};canvas.onpointerup=release;canvas.onpointercancel=cancelInput;canvas.onlostpointercapture=cancelInput;canvas.onblur=cancelInput;
  function keydown(event){
    if(inactive()||a.sent||a.readyAt!==null)return;const accepted=[' ','Enter','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','1','2','3','4'];if(!accepted.includes(event.key))return;event.preventDefault();schedule();
    if(event.key.startsWith('Arrow')){a.x=Math.max(0,Math.min(1,a.x+(event.key==='ArrowLeft'?-.025:event.key==='ArrowRight'?.025:0)));a.y=Math.max(0,Math.min(1,a.y+(event.key==='ArrowUp'?-.025:event.key==='ArrowDown'?.025:0)));if(task.mode==='drag'){const d=Math.hypot(g.target[0]-g.start[0],g.target[1]-g.start[1]);a.progress=Math.max(0,Math.min(.999,1-Math.hypot(a.x-g.target[0],a.y-g.target[1])/d));}}
    if(/^[1-4]$/.test(event.key)&&['trace','sequence'].includes(task.mode)&&!event.repeat)select(Number(event.key));
    if(event.key===' '||event.key==='Enter'){if(!labelReady()){say('Compare and confirm all three label fields first.');return;}noticeUntil=0;if(task.mode==='repeat'&&!event.repeat){const next=g.points.find(p=>!a.order.includes(p.id));if(next)select(next.id);}else if(task.mode==='drag'&&inside(a.x,a.y,g.target,50)){a.x=g.target[0];a.y=g.target[1];a.progress=1;}else{beginPress();if(task.mode==='hold'){a.x=g.target[0];a.y=g.target[1];}}}
  }
  canvas.onkeydown=keydown;canvas.onkeyup=e=>{if(e.key===' '||e.key==='Enter')release();};
  let labelConfirm;
  if(needsLabel){
    labelConfirm=make('button','label-confirm','Hold to confirm label');
    labelConfirm.type='button';
    labelConfirm.onpointerdown=e=>{if(inactive()||a.sent||!labelReady())return;e.preventDefault();labelConfirm.setPointerCapture(e.pointerId);beginPress();a.x=g.target[0];a.y=g.target[1];noticeUntil=0;};
    labelConfirm.onpointerup=release;
    labelConfirm.onpointercancel=cancelInput;labelConfirm.onlostpointercapture=cancelInput;
    labelConfirm.onkeydown=keydown;
    labelConfirm.onkeyup=e=>{if(e.key===' '||e.key==='Enter')release();};
    labelConfirm.onblur=cancelInput;
    guide.insertBefore(labelConfirm,restart);
  }
  const buttons=[];
  if(['sequence','repeat'].includes(task.mode))for(const pt of g.points){const b=make('button','task-hotspot',String(pt.id));b.type='button';b.setAttribute('aria-label',`${pt.id}. ${pt.label}`);b.title=pt.label;b.disabled=paused;b.onclick=e=>{e.preventDefault();select(pt.id);canvas.focus({preventScroll:true});};overlays.append(b);buttons.push({b,pt});}
  if(task.mode==='hold'){const b=make('button','task-hold-control','Hold');b.setAttribute('aria-label',`Hold ${g.control}; release in the readiness band`);b.onpointerdown=down;b.onpointerup=release;b.onpointercancel=cancelInput;b.onlostpointercapture=cancelInput;b.onblur=cancelInput;b.onkeydown=keydown;b.onkeyup=e=>{if(e.key===' '||e.key==='Enter')release();};b.disabled=paused;overlays.append(b);buttons.push({b,pt:{x:g.target[0],y:g.target[1]}});}
  let previousSize='';
  function draw(time){
    raf=null;if(disposed)return;if(!root.isConnected){controller.dispose();return;}const gap=(time-previous)/1000,dt=inactive()||gap>.25?0:Math.max(0,gap);previous=time;if(gap>.25)cancelInput();if(!inactive()&&!a.sent)a.elapsed+=dt;
    if(!inactive()&&!a.sent&&a.readyAt===null){if(pressed&&task.mode==='hold'){a.progress=Math.min(1,a.progress+dt*.7/task.seconds);if(a.progress>=1){pressed=false;a.progress=0;say('The control passed its readiness band. Try again.');}}if(pressed&&task.mode==='steady'){a.progress=inside(a.x,a.y,target(),40)?Math.min(1,a.progress+dt/task.seconds):Math.max(0,a.progress-dt*.35);}if(a.progress===1&&a.elapsed>=task.seconds)a.readyAt=time;}
    a.visual=reducedMotion?a.progress:a.visual+(a.progress-a.visual)*Math.min(1,dt*12);frame=prepareArtCanvas(canvas);const {c,transform:t}=frame;drawTaskObject(c,presentation,a.visual,{x:a.x,y:a.y,elapsed:a.elapsed,order:a.order,pressed});c.save();
    const at=task.mode==='steady'?target():g.target;
    if(['drag','steady'].includes(task.mode)&&!a.sent){const x=at[0]*1000,y=at[1]*600,r=Math.max(26,17/t.scale);c.strokeStyle=a.readyAt!==null?'#c0e1b9':'#c6dfc19c';c.lineWidth=2/t.scale;c.beginPath();for(const [sx,sy]of [[-1,-1],[1,-1],[1,1],[-1,1]]){c.moveTo(x+sx*r,y+sy*(r-10));c.lineTo(x+sx*r,y+sy*r);c.lineTo(x+sx*(r-10),y+sy*r);}c.strokeStyle='#061925';c.lineWidth=5/t.scale;c.stroke();c.strokeStyle='#d9e8bc';c.lineWidth=2/t.scale;c.stroke();if(task.mode==='drag'&&!pressed&&a.progress<1){c.strokeStyle='#d3e3c88c';c.setLineDash([5/t.scale,6/t.scale]);c.beginPath();c.moveTo(a.x*1000+30,a.y*600);c.lineTo(x-r-12,y);c.stroke();}}
    if(task.mode==='hold'){const x=g.target[0]*1000,y=g.target[1]*600,r=36/t.scale;c.lineWidth=4/t.scale;c.strokeStyle='#6b938c66';c.beginPath();c.arc(x,y,r,-Math.PI/2,Math.PI*1.5);c.stroke();c.strokeStyle='#d5daa999';c.beginPath();c.arc(x,y,r,-Math.PI/2+Math.PI*1.4,-Math.PI/2+Math.PI*1.8);c.stroke();c.strokeStyle='#c5e1bd';c.beginPath();c.arc(x,y,r,-Math.PI/2,-Math.PI/2+Math.PI*2*a.visual);c.stroke();}c.restore();
    const size=`${frame.width}:${frame.height}`;for(const {b,pt}of buttons){if(size!==previousSize){b.style.left=`${t.x+pt.x*1000*t.scale}px`;b.style.top=`${t.y+pt.y*600*t.scale}px`;}if(pt.id){const complete=a.order.includes(pt.id);b.classList.toggle('complete',complete);b.classList.toggle('next',!complete&&(task.mode==='repeat'||pt.id===a.order.length+1));b.setAttribute('aria-pressed',String(complete));b.disabled=paused||complete||a.sent;}else b.disabled=paused||a.sent||!labelReady();}previousSize=size;progress.value=a.progress;
    if(labelConfirm){labelConfirm.disabled=paused||a.sent||!labelReady();labelConfirm.textContent=a.progress>=.7&&a.progress<=.9?'Release now':pressed?`Keep holding · ${Math.round(a.progress*100)}%`:'Hold to confirm label';}
    const next=g.points.find(pt=>!a.order.includes(pt.id));readout.textContent=['repeat','sequence','trace'].includes(task.mode)?next?`${a.order.length} / ${g.points.length} · ${next.label}`:'All object checks complete':a.readyAt!==null?'Object in position':task.mode==='hold'?'Release in the highlighted section of the control ring':task.mode==='drag'?pressed?'Align with the marked position':'Object ready to pick up':g.control||presentation.title;
    const message=error?`${error} Restart the step when ready.`:paused?blockedReason:a.sent?'Recording the completed step…':a.readyAt!==null?'Finishing the movement…':time<noticeUntil?noticeText:`${Math.round(a.progress*100)}% complete`;if(feedback.textContent!==message){feedback.setAttribute('aria-live',/^\d+%/.test(message)?'off':'polite');feedback.textContent=message;}
    if(a.readyAt!==null&&!inactive()&&!a.sent){settled+=dt;if(settled>=(reducedMotion ? .12 : .42)){a.sent=true;const values=task.mode==='drag'?[...g.target]:task.mode==='hold'?[a.progress]:task.mode==='steady'?[1]:[...a.order];const proof={token:task.token,layoutVersion:2,values};if(needsLabel)proof.labelChecks={agent:context.steps.agent,amount:context.steps.amount,route:context.steps.route};onComplete(proof);}}
    if(!inactive()&&!a.sent)schedule();
  }
  function schedule(){if(raf===null&&!disposed&&!document.hidden)raf=requestAnimationFrame(draw);}
  const visibility=()=>{cancelInput();if(document.hidden){if(raf!==null)cancelAnimationFrame(raf);raf=null;}else schedule();};
  document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',cancelInput);
  const observer=new ResizeObserver(()=>{previousSize='';schedule();});observer.observe(canvas);
  const controller={token:task.token,update(options){const wasPaused=paused;({context,reducedMotion,paused,blockedReason,error,onComplete,onRestart}=options);if(paused&&!wasPaused)cancelInput();restart.disabled=paused;canvas.setAttribute('aria-disabled',String(paused));for(const input of guide.querySelectorAll('input'))input.disabled=paused;schedule();},dispose(){if(disposed)return;disposed=true;cancelInput();if(raf!==null)cancelAnimationFrame(raf);observer.disconnect();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('blur',cancelInput);mounted.delete(root);}};
  mounted.set(root,controller);draw(performance.now());canvas.focus({preventScroll:true});return controller;
}

export function disposeInteraction(root){mounted.get(root)?.dispose();}
