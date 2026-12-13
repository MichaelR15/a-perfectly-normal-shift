import { taskGeometry, fitTaskSpace, TASK_SPACE } from './task_geometry.mjs';
import { drawMedicalIllustration, drawDeviceIllustration } from './medical_illustration.js';
const regions={head_neuro:'Head and responsiveness',chest_resp:'Chest and breathing',abdomen_pelvis:'Abdomen and pelvis',extremities_perfusion:'Hand and circulation'};
const sites={forearm_bleed:'Left forearm wound',flank_bleed:'Left flank wound',chest_wall_seal:'Lateral chest site'};
const cleanup={remove_ppe:'Remove used PPE',change_clothing:'Change uniform',dispose_supplies:'Dispose of used supplies',clean_equipment:'Clean the monitor',clean_stretcher:'Clean the stretcher',clean_vehicle:'Clean the vehicle surfaces',replace_ppe:'Replace clean PPE',restock_supplies:'Restock the equipment bag',confirm_readiness:'Check the rig is ready'};

export function taskPresentation(type,action,payload={},context={}) {
  const geometry=taskGeometry(type,action,payload);let title=geometry.control,instruction;
  if(type==='ecg_placement')instruction=`Pick up the ${String(payload.region||'RA').toUpperCase()} electrode and place it on its matching highlighted game region. The cable follows your hand.`;
  if(type==='spo2_nibp_setup')instruction=payload.region==='finger_sensor'?'Hold the sensor over the highlighted fingertip until its connection is recorded.':payload.region==='hose_lock'?'Take the hose connector to the matching pressure port below the monitor.':'Follow the four cuff fastenings in order to wrap and secure the illustrated cuff.';
  if(type==='physical_assessment'){title=regions[payload.region];instruction=`Hold over the highlighted ${payload.region==='head_neuro'?'head':payload.region==='chest_resp'?'chest':payload.region==='abdomen_pelvis'?'abdomen':'hand'} region. Findings appear after the examination is recorded.`;}
  if(type==='bleeding_control'){title=sites[payload.siteId]||'Selected wound site';instruction=payload.stage==='dress'?'Move the dressing onto the highlighted site and release to secure it.':'Hold your gloved hand over the selected site while the game records the step.';}
  if(type==='med_preparation'){
    const hold=context.steps?.agent==='monitor_hold';title=action==='verify'?'Independent label check':action==='label_item'?'Secure the prepared label':action==='administer'?'Authorise the recorded plan':hold?'Prepare the observation plan':'Prepare the selected test item';
    instruction=action==='verify'?'Compare all three recorded label fields, then hold the check control and release in its marked band.':action==='label_item'?'Secure the four actual label corners, starting at the highlighted corner.':hold?'Hold the folder control and release in the marked readiness band.':action==='administer'?'Hold the authorisation control and release in the readiness band to record the verified plan.':'Hold the preparation control; the plunger follows your input. Release in the readiness band.';
  }
  if(type==='oxygen_ventilator_setup')instruction=action==='attach_mask'?'Move the mask from the tray to its highlighted position.':'Hold the highlighted simulation preset dial until the device records the setting.';
  if(type==='patient_positioning'){title=({supine:'Lie flat',leg_elevation:'Support the legs',semi_recumbent:'Raise the back support'})[payload.position];instruction='Drag the highlighted support along its guide. The patient and support move together.';}
  if(type==='patient_movement'){
    title=({deploy:'Extend the stretcher',verify:'Confirm your lifting handle',rails_belts:'Secure rails and belts',dock:'Dock in the ambulance',prepare_unload:'Prepare the rear handles',unload:'Unload into the bay',move_to_receiving:'Move into receiving',transfer_to_staff:'Transfer alongside receiving staff',move_route:({landing:'Move to the landing',stairs:'Descend the stairs together',courtyard_exit:'Leave the courtyard',ambulance_rear:'Move to the ambulance'})[payload.stage]})[action]||'Cooperative movement';
    instruction=action==='verify'?'Hold your own handle control, then release in its readiness band. Your partner confirms independently.':action==='rails_belts'?'Close the four illustrated rail and belt catches in order.':action==='move_route'?'Hold the highlighted handle level as the crew moves through this part of the route.':'Drag the highlighted handle to the matching destination. Both crew confirmations and recorded location still apply.';
  }
  if(type==='decon_cleanup'){title=cleanup[payload.stepId];instruction=['remove_ppe','change_clothing','dispose_supplies'].includes(payload.stepId)?`Move the ${payload.stepId==='change_clothing'?'clean uniform to the clean-kit area':'used item into the used-kit container'}.`:['replace_ppe','restock_supplies'].includes(payload.stepId)?'Check and place each of the eight separate illustrated stock items. Space selects the next unfinished item.':payload.stepId==='confirm_readiness'?'Check the four marked areas of the rig in order.':'Hold the wipe and follow the marked surface areas. The cleaned areas clear as you work.';}
  if(type==='equipment_inspection')instruction=payload.item==='pax_seals'?'Close each of the eight distinct bag fasteners. Each one counts once.':payload.item==='oxygen_pressure'?'Inspect the marked valve, gauge, connection and restraint in order.':payload.item==='ppe_stock'?'Check each illustrated PPE pack in order.':'Check the illustrated power, battery, connection and status areas in order.';
  return {type,action,payload,context,geometry,title:title||'Crew task',instruction};
}
export function drawTaskObject(c,presentation,progress=0,attempt={}) {drawMedicalIllustration(c,presentation,{...attempt,progress});}
export function prepareArtCanvas(canvas) {
  const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight),dpr=Math.min(2,window.devicePixelRatio||1),pw=Math.round(width*dpr),ph=Math.round(height*dpr);
  if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
  const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,width,height);const backdrop=c.createLinearGradient(0,0,width,height);backdrop.addColorStop(0,'#18313e');backdrop.addColorStop(.6,'#0a202d');backdrop.addColorStop(1,'#071722');c.fillStyle=backdrop;c.fillRect(0,0,width,height);const transform=fitTaskSpace(width,height);c.translate(transform.x,transform.y);c.scale(transform.scale,transform.scale);
  return {c,width,height,transform,space:TASK_SPACE};
}
export function mountTaskPreview(canvas,{type,action,payload={},context={}}) {
  if(!canvas)return;const presentation=taskPresentation(type,action,payload,context);
  const render=()=>{if(!canvas.isConnected){observer.disconnect();return;}const {c}=prepareArtCanvas(canvas);drawTaskObject(c,presentation,0,{x:presentation.geometry.start[0],y:presentation.geometry.start[1]});};
  const observer=new ResizeObserver(render);observer.observe(canvas);render();
  return ()=>observer.disconnect();
}
export function mountDevicePreview(canvas,id,device,context={}) {
  if(!canvas)return;const render=()=>{if(!canvas.isConnected){observer.disconnect();return;}const {c,transform:t}=prepareArtCanvas(canvas);drawDeviceIllustration(c,id,device,context);const button=canvas.parentElement.querySelector('.device-hotspot');if(button){const control=button.dataset.ctrl;const at=id==='stair_chair'?[context.role==='liv'?615:370,92]:id==='oxygen_unit'?control==='attach_mask'?[839,459]:[370,56]:control==='power'?[279,446]:id==='medumat'?control==='mode'?[727,272]:[902,342]:control==='attach_catheter'?[675,142]:[385,260];button.style.left=`${t.x+at[0]*t.scale}px`;button.style.top=`${t.y+at[1]*t.scale}px`;}};const observer=new ResizeObserver(render);observer.observe(canvas);render();return ()=>observer.disconnect();
}
