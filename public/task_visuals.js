// Original schematic game objects; these diagrams specify no clinical technique.
export function taskPresentation(type, action, payload = {}) {
  const regions = { head_neuro:'Head and responsiveness', chest_resp:'Chest and breathing', abdomen_pelvis:'Abdomen and pelvis', extremities_perfusion:'Limbs and circulation' };
  const movement = { deploy:'Extend the stretcher', prepare_unload:'Prepare the rear handles', unload:'Guide the stretcher into the bay', move_to_receiving:'Guide the stretcher into receiving', transfer_to_staff:'Move alongside the receiving trolley', dock:'Align with the ambulance dock', move_route:'Keep the stretcher steady', rails_belts:'Secure the four marked catches' };
  const titles = {
    ecg_placement:`ECG lead ${String(payload.region || '').toUpperCase()}`, spo2_nibp_setup: payload.region==='finger_sensor'?'Finger sensor':payload.region==='hose_lock'?'Cuff hose':'Pressure cuff',
    physical_assessment:regions[payload.region] || 'Focused examination', med_preparation:action==='label_item'?'Preparation label':action==='administer'?'Verified preparation':'Simulation preparation',
    bleeding_control:payload.stage==='dress'?'Covered dressing':'Dressing support', oxygen_ventilator_setup:action==='attach_mask'?'Mask connection':'Simulation control',
    patient_movement:movement[action] || 'Crew readiness', decon_cleanup:payload.stepId?.includes('restock')?'Restock the kit':payload.stepId==='replace_ppe'?'Replace PPE':'Equipment reset',
    equipment_inspection:payload.item==='pax_seals'?'Bag fasteners':payload.item==='oxygen_pressure'?'Cylinder check':payload.item==='ppe_stock'?'PPE check':'Monitor readiness', patient_positioning:'Patient support'
  };
  let instruction;
  if (action==='verify') instruction='Hold your readiness control, then release in the highlighted band. Space works too.';
  else if (type==='patient_movement' && !['move_route','rails_belts'].includes(action)) instruction='Grab the marked stretcher handle and move it to the highlighted stop. Arrow keys move it; Enter secures it.';
  else if (type==='patient_positioning') instruction='Move the support handle to its highlighted stop. Arrow keys move it; Enter confirms.';
  else if (type==='med_preparation' && action==='label_item') instruction='Secure the four marked label corners in order. Click them or press their numbers.';
  else if (type==='decon_cleanup' && payload.stepId?.includes('restock')) instruction='Complete the eight stock checks. Click repeatedly or press Space eight times.';
  else if (type==='decon_cleanup' && payload.stepId!=='replace_ppe' && payload.stepId!=='confirm_readiness') instruction='Hold and follow the four marked wipe points. Number keys work too.';
  else if (type==='equipment_inspection' && payload.item==='pax_seals') instruction='Check the eight marked bag fasteners. Click repeatedly or press Space eight times.';
  return { title: action==='verify'?'Independent crew check':titles[type] || 'Crew task', instruction, type, action, payload };
}

export function drawTaskObject(c, presentation, progress) {
  const {type, action, payload}=presentation;
  c.save();
  const line='#9ec5ce80', light='#c4e3df', fill='#15313d99', accent='#a7d5bf';
  const stroke=(points,color=line,width=2)=>{c.beginPath();c.moveTo(...points[0]);for(const point of points.slice(1))c.lineTo(...point);c.strokeStyle=color;c.lineWidth=width;c.stroke()};
  const box=(x,y,w,h,r=8,color=fill,border=line)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();c.strokeStyle=border;c.lineWidth=2;c.stroke()};
  const circle=(x,y,r,color=fill)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();c.strokeStyle=line;c.stroke()};
  const label=(text,x,y,align='center')=>{c.font='500 18px system-ui';c.textAlign=align;c.fillStyle=light;c.fillText(text,x,y)};
  const person=(x,y,scale=1)=>{c.save();c.translate(x,y);c.scale(scale,scale);circle(0,-45,18);box(-28,-18,56,66,18);stroke([[-20,43],[-29,82]]);stroke([[20,43],[29,82]]);stroke([[-27,-6],[-50,38]]);stroke([[27,-6],[50,38]]);c.restore()};
  const stretcher=()=>{box(120,65,390,72,18);box(135,56,72,78,12,'#b8cdc433');stroke([[130,142],[495,142]],light,4);stroke([[190,146],[220,175],[400,175],[430,146]]);circle(220,178,9);circle(430,178,9);stroke([[238,66],[238,132]],accent,6);stroke([[420,66],[420,132]],accent,6)};
  const monitor=()=>{box(355,37,190,126,12);box(370,53,135,85,5,'#071b2488');stroke([[380,100],[400,100],[407,85],[414,117],[423,72],[433,100],[492,100]],'#a7d5bf70',2);circle(525,80,7);circle(525,108,7);stroke([[390,36],[390,24],[492,24],[492,36]])};
  const gradient=c.createRadialGradient(340,96,10,340,96,290);gradient.addColorStop(0,'#33586045');gradient.addColorStop(1,'#10263100');c.fillStyle=gradient;c.fillRect(0,0,600,200);
  if(type==='ecg_placement'){person(472,93,.76);stroke([[76,100],[130,100],[180,155],[390,155],[440,114]],'#9ec5ce66',3);label(String(payload.region || 'ECG').toUpperCase(),472,188)}
  else if(type==='spo2_nibp_setup'){
    if(payload.region==='finger_sensor'){box(180,78,235,60,24);stroke([[216,78],[216,54],[246,54],[246,79]],line,8);box(256,60,78,90,16,'#bdd8d020');stroke([[335,99],[470,99],[490,137]],line,3)}
    else if(payload.region==='hose_lock'){monitor();stroke([[60,101],[120,150],[285,150],[330,100],[478,100]],line,3)}
    else{box(52,64,496,78,34);box(200,34,198,133,12,'#47667544');stroke([[205,43],[380,156]],'#b6d0c34d',3);label('CUFF',300,188)}
  } else if(type==='physical_assessment'){person(300,82,1.03);const y={head_neuro:34,chest_resp:89,abdomen_pelvis:120,extremities_perfusion:152}[payload.region]||90;box(244,y-13,112,30,13,'#a7d5bf18','#a7d5bf66')}
  else if(type==='med_preparation'){
    if(action==='label_item'){box(66,55,470,90,10);stroke([[88,73],[506,73]],line);label('SIMULATION',300,119)}
    else{box(134,64,382,72,6);stroke([[82,58],[82,142]],light,5);stroke([[82,100],[134,100]],light,9);stroke([[518,100],[568,100]],line,3);for(let x=175;x<490;x+=38)stroke([[x,66],[x,80]],line);label('GAME PREPARATION',322,175)}
  } else if(type==='bleeding_control'){box(130,34,355,130,44);box(235,44,125,110,6,'#bdcfc033');for(let y=60;y<150;y+=18)stroke([[245,y],[350,y]],'#c9ddd033');stroke([[290,33],[290,164]],line,12)}
  else if(type==='oxygen_ventilator_setup'){
    box(48,52,62,119,22);box(64,34,30,23,3);stroke([[79,35],[79,21],[109,21]],line,4);c.beginPath();c.ellipse(462,97,57,62,0,0,Math.PI*2);c.fillStyle='#769c9e25';c.fill();c.strokeStyle=line;c.stroke();stroke([[112,122],[165,160],[320,160],[424,116]],line,3);circle(475,101,12);label('SIMULATION',298,188)
  } else if(type==='patient_movement'||type==='patient_positioning'){
    stretcher();if(type==='patient_positioning'){circle(190,82,18);stroke([[215,91],[330,98],[400,payload.position==='leg_elevation'?65:109]],light,15);if(payload.position==='semi_recumbent')stroke([[214,88],[271,117]],accent,12)}
    if(action==='move_route'){stroke([[50,170],[100,170],[100,150],[150,150]],line);label(String(payload.stage||'').replaceAll('_',' '),302,30)}
    if(action==='dock'||action==='unload'||action==='prepare_unload'){stroke([[530,40],[565,40],[565,173],[530,173]],accent,5)}
  } else if(type==='decon_cleanup'){
    box(42,37,518,126,12,'#24414b44');if(payload.stepId?.includes('restock')||payload.stepId==='replace_ppe'){for(let i=0;i<8;i++)box(43+i*64,68,51,65,6,i<Math.round(progress*8)?'#8ab9a455':fill)}else{for(let i=0;i<11;i++)circle(74+i*44,64+(i%3)*33,3,'#c7d4ba33');stroke([[53,172],[548,172]],line)}
  } else if(type==='equipment_inspection'){
    if(payload.item==='pax_seals'){box(45,48,510,110,18,'#683f3c44');stroke([[80,45],[80,30],[510,30],[510,45]],line);stroke([[48,118],[552,118]],line);for(let i=0;i<8;i++)box(47+i*64,85,42,28,4,i<Math.round(progress*8)?'#8ab9a455':fill)}
    else if(payload.item==='oxygen_pressure'){box(58,92,487,65,24);circle(300,80,49);stroke([[300,80],[330,57]],accent,3);label('READINESS',300,183)}
    else if(payload.item==='ppe_stock'){for(let i=0;i<4;i++)box(43+i*140,58,110,87,8);label('PPE',300,182)}else monitor();
  }
  if(action==='verify'){box(28,36,147,130,12,'#1e424333');box(425,36,147,130,12,'#1e424333');label('YOUR SIDE',100,184);label('CREW CHECK',500,184)}
  c.restore();
}
