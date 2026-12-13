// Original procedural illustrations for fictional game objects. No clinical technique is specified.
// One uniformly scaled art space; interaction hotspots use the same geometry as the server.
const ink = '#13252c', steel = '#a5b8bc', mint = '#a9d7c3';
const lerp = (a,b,t) => a+(b-a)*t;
function paint(c) {
  const gradient=(x,y,w,h,colors)=>{const g=c.createLinearGradient(x,y,x+w,y+h);colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;};
  const path=(d,fill,stroke=null,width=2)=>{const p=new Path2D(d);if(fill){c.fillStyle=fill;c.fill(p)}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}};
  const line=(d,color=steel,width=3)=>path(d,null,color,width);
  const round=(x,y,w,h,r,fill,stroke=null,width=2)=>{c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}};
  const ellipse=(x,y,rx,ry,fill,stroke=null,width=2)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}};
  const text=(t,x,y,size=24,color='#e3ece8',align='left',weight=500)=>{c.font=`${weight} ${size}px system-ui`;c.textAlign=align;c.fillStyle=color;c.fillText(String(t),x,y)};
  const shadow=(fn,blur=24)=>{c.save();c.shadowColor='#0009';c.shadowBlur=blur;c.shadowOffsetY=10;fn();c.restore()};
  const material=(x,y,w,h,r,colors,border='#d3e0da55')=>round(x,y,w,h,r,gradient(x,y,w*.2,h,colors),border);
  const screw=(x,y)=>{ellipse(x,y,5,5,'#c3cfd0','#263d44',1);line(`M${x-2} ${y-2}l4 4`,'#425b62',1)};
  const seam=(x,y,w,h,r=12)=>{c.save();c.setLineDash([4,5]);round(x,y,w,h,r,null,'#c6d5da55',1.5);c.restore()};
  const wire=(d,color='#738b92',width=8)=>{line(d,'#041015',width+4);line(d,color,width);line(d,'#ffffff19',Math.max(1,width*.2))};
  return {gradient,path,line,round,ellipse,text,shadow,material,screw,seam,wire};
}

function hand(c,x,y,angle=0,scale=1) {
  const p=paint(c);c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);
  p.path('M-48 140 L-49 36 Q-58 15 -37 2 L-19 19 L-25 -43 Q-22 -61 -9 -54 L7 7 L7 -73 Q13 -90 27 -74 L32 5 L44 -60 Q55 -74 66 -57 L57 16 L73 -19 Q90 -29 94 -12 L69 58 Q63 76 41 91 L38 140Z',p.gradient(-50,-80,145,230,['#9ed3db','#4d98ad','#28576f']),'#b6e4e666',2);
  p.line('M-19 22Q5 31 8 62M12 12L18 49M34 11L37 48M55 23L52 58','#316d83',3);
  p.material(-52,116,98,29,5,['#263d52','#446b82','#192e43']);p.line('M-45 130H36','#9bbdcc77',2);c.restore();
}

function electrode(c,x,y,color,label,attached=false) {
  const p=paint(c);p.shadow(()=>p.material(x-30,y-28,60,56,19,['#f5f1e4','#e3dfcf','#afb7ac'],'#fff8'),12);
  p.ellipse(x,y,15,15,attached?'#dce6d6':'#c7d2ca','#657e7c',2);p.ellipse(x,y,8,8,color,'#fff7',1);
  p.text(label,x,y+48,20,'#d8e7df','center',650);
}

function patient(c,{breath=0,site=null}={}) {
  const p=paint(c);p.shadow(()=>p.round(330,15,450,550,76,'#233640'),28);
  p.material(345,28,420,530,65,['#c1d0cb','#80999a','#415e67'],'#d4e0da55');
  p.seam(361,42,388,494,52);
  // Cropped, stylised patient closeup rather than an invented character portrait.
  p.path('M500 91L499 145Q470 154 438 155Q395 159 376 196L329 315Q318 350 351 363Q381 365 394 328L435 251L432 438Q433 475 468 482L648 482Q681 472 679 437L672 249L715 337Q729 369 755 352Q780 337 763 304L712 191Q696 162 661 156L609 145L606 91Z',p.gradient(340,100,440,390,['#c69c83','#e4b99a','#b8816a']),'#724f46',2);
  p.path('M435 158Q454 183 498 185M607 185Q648 181 666 158M550 199V423M459 271Q495 253 534 270M568 270Q608 252 648 270',null,'#865f5244',2);
  p.ellipse(551,95,62,75,p.gradient(490,20,125,150,['#d2a286','#edc5a4','#aa755e']),'#895f50',2);
  p.path('M495 85Q501 19 548 15Q605 16 612 85L606 54Q552 27 500 57Z','#51483f');
  for(const eye of [529,574]){p.ellipse(eye,96,10,6,'#e7ddd0','#8b6756',1.5);p.ellipse(eye+1,96,3.5,4,'#4e5143');}
  p.path('M551 101L546 117L557 119M536 137Q550 139 567 136',null,'#865f50',2.5);
  p.ellipse(550,282,94,43+breath*3,'#f4ceb41c');
  p.path('M421 427Q550 449 687 427L716 565H395Z',p.gradient(410,430,280,130,['#526c7a','#2a4357','#172d42']),'#8ba3a266',2);
  for(let i=0;i<5;i++)p.line(`M${430+i*53} 449l-10 100`,'#abc2be16',3);
  // Both forearms continue into hands; neither silhouette ends at the elbow.
  p.path('M329 315Q316 330 315 350L305 383Q305 395 317 392L326 370L322 408Q326 421 337 410L344 380L348 414Q359 423 364 406L363 376L376 396Q388 398 384 384L370 348Q361 326 350 324Z',p.gradient(305,320,85,103,['#edc7a6','#b9856d']),'#805843',2);
  // The hand is a separate, legible area for circulation/wound tasks.
  p.path('M739 329Q775 321 787 347L805 382Q804 394 791 390L780 369L786 409Q777 426 767 409L761 378L757 413Q746 424 741 405L740 378L729 399Q715 402 718 387L728 352Z',p.gradient(720,325,90,100,['#edc7a6','#b9856d']),'#805843',2);
  if(site){const at=({forearm_bleed:[730,360],flank_bleed:[660,372],chest_wall_seal:[640,234]})[site]||[730,360];p.ellipse(at[0],at[1],23,14,'#9d5c594d');p.line(`M${at[0]-13} ${at[1]+3}l26 -6`,'#9b5a58',6);}
}

export function drawMonitorObject(c,x=150,y=40,scale=1,device={}) {
  const p=paint(c);c.save();c.translate(x,y);c.scale(scale,scale);
  p.shadow(()=>p.material(0,34,700,408,38,['#a7aaa3','#ede8d9','#9caaa6'],'#e8eee3bb'));
  p.path('M161 42V17Q161 0 182 0H492Q518 0 518 22V42',null,'#23383c',25);
  p.line('M178 18H497','#c2cbc2',4);
  p.material(31,64,637,348,25,['#b6372d','#e34b36','#8e2728'],'#ffb2a477');
  p.material(63,90,481,251,13,['#1b3039','#0b1921','#304448'],'#819992');
  p.round(80,107,446,216,5,'#061819');
  p.text('C3',93,139,22,'#c8dcd1','left',700);p.text('SIMULATION',507,139,14,'#6faaa7','right');
  p.round(247,136,62,20,3,null,'#a4c6b2',2);p.round(310,141,5,10,1,'#a4c6b2');p.round(251,140,Math.max(2,54*(device.batteryPct??94)/100),12,1,'#a6cfaa');
  p.text(`${Math.round(device.batteryPct??94)}%`,330,152,18,'#a5c8b0');
  p.path('M99 226H146L158 211L171 245L188 183L205 226H271L281 216L293 237L305 196L318 226H496',null,'#8cc6ac',3);
  p.text(device.connected?'CONNECTED':'READY',509,276,19,'#a9c8b6','right');
  p.text('GAME TELEMETRY',98,304,14,'#739b9c');
  for(let i=0;i<5;i++){p.material(577,103+i*44,56,28,7,['#3b4f51','#13282f'],'#e0dfc466');p.line(`M590 ${118+i*44}h28`,'#8ca3a5',2)}
  p.ellipse(610,392,27,27,p.gradient(580,360,55,60,['#253b42','#0c2026']),'#baccc0',3);
  p.path('M610 376V391M599 380A17 17 0 1 0 621 380',null,device.power===false?'#84968c':'#b7dfb9',4);
  for(const [px,color]of [[110,'#a75b43'],[520,'#aec5ce']]){p.round(px-35,373,70,54,12,'#243a42','#dce5dc66');p.ellipse(px,398,19,16,'#06171e',color,4);p.screw(px-27,384);p.screw(px+27,416)}
  for(const [sx,sy]of [[23,58],[677,58],[23,418],[677,418]])p.screw(sx,sy);
  c.restore();
}

function cylinder(c,x=180,y=100,scale=1,pct=92) {
  const p=paint(c);c.save();c.translate(x,y);c.scale(scale,scale);
  p.shadow(()=>p.material(0,89,166,350,68,['#62797a','#eff0de','#879e9c','#2b484d'],'#c7d9d155'));
  p.material(26,64,114,90,22,['#f3f2e5','#d4dfd5','#98b2ab']);
  p.material(59,25,48,46,5,['#8c8f64','#d6cf90','#747d63']);
  p.round(27,11,113,22,7,'#274446','#adc8be');
  p.round(34,205,98,150,7,'#edeedb');p.text('O₂',83,264,42,'#304b49','center',750);p.text('SIM',83,296,18,'#5a7771','center');
  p.material(-16,327,198,43,7,['#294853','#142e3c','#43606a']);p.screw(-4,347);p.screw(170,347);
  p.ellipse(240,116,80,80,p.gradient(160,40,160,160,['#bac8c3','#526f74','#c8d8cf']),'#e0e7dc',3);
  p.ellipse(240,116,66,66,'#f0ecd8','#354d52',4);
  for(let i=0;i<11;i++){const a=(.8+i*.14)*Math.PI;p.line(`M${240+Math.cos(a)*51} ${116+Math.sin(a)*51}L${240+Math.cos(a)*59} ${116+Math.sin(a)*59}`,'#425b57',2)}
  const a=(.8+(pct/100)*1.4)*Math.PI;p.line(`M240 116L${240+Math.cos(a)*49} ${116+Math.sin(a)*49}`,'#b84f41',4);p.ellipse(240,116,7,7,'#34534f');
  p.text(`${Math.round(pct)}%`,240,151,19,'#36534c','center',650);c.restore();
}

function bag(c,{done=[],supplies=false,ppe=false}={}) {
  const p=paint(c);p.shadow(()=>p.material(105,126,790,370,58,['#923b2f','#c54c35','#752d2a'],'#e8956e88'));
  p.path('M330 133V88Q330 68 355 68H650Q675 68 675 92V133',null,'#263e44',30);p.line('M346 85H659','#acbab3',4);
  p.seam(124,148,752,325,42);p.material(138,274,721,25,3,['#adb3a0','#d9d3b8','#738e88']);
  p.round(435,170,132,76,8,'#e2dfc9');p.text('PAX',500,222,38,'#9c4330','center',800);
  const labels=ppe?['Gloves','Mask','Eye protection','Apron','Gloves','Mask','Wipes','Clean pack']:['Electrodes','Dressings','Wipes','Labels','Sensor covers','Tubing','Gloves','Test kit'];
  for(let i=0;i<8;i++){const x=(.2+(i%4)*.2)*1000,y=(.36+Math.floor(i/4)*.28)*600;
    if(supplies){
      p.material(x-68,y-52,136,104,14,['#203b49','#122a38']);const oy=done.includes(i+1)?0:-12;c.save();c.translate(x,y+oy);
      const label=labels[i];
      if(label==='Gloves')hand(c,-5,-18,0,.24);
      else if(label==='Tubing'){p.ellipse(0,0,37,24,null,'#afd2cd',7);p.ellipse(0,0,25,15,null,'#8ebbb8',4);p.material(28,16,29,18,4,['#cbd7c8','#688b91']);}
      else if(label==='Mask'){p.round(-42,-28,84,58,8,'#a9cdbc','#d9e4d1');for(let k=0;k<4;k++)p.line(`M-36 ${-17+k*12}H36`,'#719e95',2);p.line('M-43 -19Q-66 0 -43 21M43 -19Q66 0 43 21','#b5d5cb',3);}
      else if(label==='Eye protection'){p.round(-45,-23,90,46,13,'#93c4c74d','#b6d8cd',4);p.line('M-43 -17Q0 -34 43 -17','#416a78',5);}
      else if(label==='Apron'){p.path('M-20 -38H20L35 -10L45 40H-45L-35 -10Z','#a3cdbb','#e0e7ce',2);p.line('M-20 -38Q0 -63 20 -38','#8bb9aa',4);}
      else{
        p.material(-43,-38,86,74,7,done.includes(i+1)?['#a5cab8','#496f68']:['#ece9d9','#abbab4']);p.line('M-34 -9H34','#718d86',3);
        if(label==='Electrodes'){p.ellipse(0,5,20,17,'#e5e7d6','#638a82',2);p.ellipse(0,5,7,7,'#719e8e');}
        else if(label==='Dressings'||label==='Wipes'){for(let k=0;k<4;k++)p.line(`M-27 ${k*8-2}H27`,'#c3c9b0',3);}
        else if(label==='Labels'){for(let k=0;k<10;k++)p.round(-24+k*5,0,k%3?2:3,19,0,'#557a6c');}
        else if(label==='Sensor covers'){p.material(-23,-2,46,26,8,['#6f9ca1','#244d62']);}
        else p.round(-22,-2,44,23,4,'#698e91','#d8e6d2');
      }
      c.restore();p.text(label,x,y+64,16,'#d4dfd6','center');
    }
    else{p.material(x-32,y-24,64,49,8,['#3e555a','#112b32','#627c79']);p.round(x-18,y-13,36,27,4,done.includes(i+1)?'#a9cbb4':'#697d7a','#e3eadb66');p.line(`M${x-13} ${y}h26`,done.includes(i+1)?'#304f47':'#1c343a',4);p.screw(x-25,y-17);p.screw(x+25,y+17);}
  }
}

function trolley(c,x=180,y=240,scale=1,{patientVisible=false,pose='supine',progress=1,rails=false,belts=false,surface='stretcher',patientOnly=false}={}) {
  const p=paint(c);c.save();c.translate(x,y);c.scale(scale,scale);
  if(!patientOnly){
  p.shadow(()=>p.ellipse(365,300,410,25,'#03101688'),18);
  const lift=lerp(160,280,progress);
  if(surface==='stretcher'){
  p.wire(`M70 ${lift}L480 115M580 ${lift}L205 115`,'#c0a535',18);p.line(`M70 ${lift}L480 115`,'#ffda5c',4);
  p.material(36,lift-5,624,27,8,['#a8b9b8','#445b65','#aec2bd']);
  for(const wx of [90,597]){p.ellipse(wx,lift+39,25,31,'#0c1c25','#425867',8);p.ellipse(wx,lift+39,10,13,'#afc2ba')}
  }else if(surface==='sofa'){
    p.material(-15,112,740,113,28,['#746954','#443e37','#2b302f']);p.seam(10,129,691,69,15);for(const lx of [24,658])p.material(lx,219,23,32,3,['#6a5c44','#2b2b28']);
  }else p.material(-30,125,780,24,8,['#647a77','#2e4a50']);
  p.material(0,61,710,75,22,['#364d5a','#1b3446','#0f2636'],'#7f979f');p.seam(13,73,682,48,15);
  if(surface==='stretcher')p.material(-22,126,754,24,7,['#e7dc9b','#f8cc3b','#a78c25']);
  p.material(9,45,118,75,19,['#546f80','#2c455d','#162d43'],'#b0c3bc66');
  }
  if(patientVisible){
    const t=pose==='semi_recumbent'?progress:pose==='supine'?1-progress:0,legs=pose==='leg_elevation'?progress:0;
    c.save();c.translate(280,44);c.rotate(t*.38);
    p.path('M-154 -26Q-122 -59 -76 -31L35 -6L38 53L-90 40L-148 13Z',p.gradient(-150,-45,200,95,['#647a87','#3f566a','#213a50']),'#9eb5b266',2);
    p.ellipse(-178,-9,36,41,p.gradient(-212,-48,70,80,['#c7987f','#edc6a5','#986950']),'#745145');
    p.path('M-209 -20Q-198 -60 -170 -50Q-146 -44 -143 -24L-156 -33L-196 -27Z','#544637');p.line('M-181 -10l12 2','#805c4d',3);
    c.restore();
    p.path(`M312 41L450 ${41-legs*5}L590 ${60-legs*95}L609 ${95-legs*95}L443 96L312 91Z`,p.gradient(310,25,300,75,['#526c7c','#253f55','#1a3047']),'#8ea8b155');
    p.material(590,55-legs*95,77,40,10,['#353a36','#131f24','#59695f']);
    p.path('M146 21Q193 9 260 53L254 66Q185 42 146 44Z',p.gradient(140,15,130,55,['#dfb298','#9f735d']));
    p.material(161,63,323,38,11,['#b6c4b1','#8fa99c','#5f7b76']);
  }
  if(rails&&!patientOnly){p.line('M20 39H680M20 39V105M680 39V105','#d6dfd1',10);p.line('M38 50H662','#59777e',4)}
  if(belts&&!patientOnly){for(const bx of [220,520]){p.round(bx,26,35,107,5,'#38505c','#8ba7aa');p.material(bx-8,66,51,32,6,['#c0c5aa','#586f68'])}}
  if(!patientOnly)for(const hx of [-12,695])p.material(hx,84,33,37,8,['#728d85','#233e43'],'#a7c4bb');
  c.restore();
}

function room(c,kind,progress=0) {
  const p=paint(c);p.round(0,0,1000,600,0,p.gradient(0,0,1000,600,['#243c49','#102531','#071722']));
  p.path('M0 390L500 245L1000 390V600H0Z',p.gradient(0,280,0,320,['#52646a','#213740','#0e222d']));
  if(kind==='apartment'){
    p.round(0,0,1000,390,0,p.gradient(0,0,1000,390,['#6b6250','#46514d','#203943']));p.material(85,61,226,230,6,['#9ca99a','#526f72']);p.round(104,78,187,194,2,'#284950');p.line('M196 78V272M104 171H291','#a5b5a3',8);p.material(700,174,250,169,25,['#796d57','#4a4b3f']);p.line('M0 392H1000','#83988a66',5);for(let i=0;i<5;i++)p.line(`M${i*260-200} 600L500 245`,'#8a8b6844',2);
  }else if(kind==='stairs'){
    for(let i=0;i<6;i++){const y=300+i*43+progress*20;p.path(`M${130-i*35} ${y}H${750+i*25}L${810+i*25} ${y+29}H${80-i*25}Z`,i%2?'#71817d':'#5d706e','#89999333');}
    p.line('M80 198L900 367','#8b9f9b',10);for(let i=0;i<5;i++)p.line(`M${130+i*180} ${210+i*35}v160`,'#506c70',7);
  }else if(kind==='courtyard_exit'){for(let i=0;i<9;i++)p.line(`M0 ${396+i*27}H1000`,'#7d93913d',2);for(let i=0;i<7;i++)p.line(`M500 245L${-400+i*300} 600`,'#69817e44',2);p.round(80,40,130,330,4,'#132c36','#627b7b');}
  else if(kind==='ambulance_rear'||kind==='dock'||kind==='prepare_unload'||kind==='unload'){
    p.material(610,25,360,400,10,['#d4d7c6','#8caaa7','#c0cbc1']);p.round(641,49,297,341,8,'#183743');p.material(662,73,252,41,5,['#e8ebe0','#b1c5bd']);p.round(671,132,238,185,5,'#314e59');p.material(600,389,380,36,4,['#b8c9c1','#4a6972','#c0d0c6']);p.line('M703 295V414M854 295V414','#ecdc66',8);p.round(620,35,20,192,4,'#b34535');
  }else{for(const x of [90,480,870]){p.material(x,42,150,306,8,['#7d9c9b','#526f79','#2c4d5c']);p.round(x+13,59,124,273,4,'#284b59');p.material(x+18,185,24,8,2,['#c4d7cd','#648486'])}p.line('M0 288H1000','#7e9795',7);}
  p.ellipse(500,500,390,40,'#06151d55');
}

function preparation(c,v,a) {
  const p=paint(c),st=v.context.steps||{},hold=st.agent==='monitor_hold',agent=st.agent==='support_b'?'Agent B':st.agent==='support_a'?'Agent A':'Observation plan';
  p.shadow(()=>p.material(105,90,790,430,35,['#778f91','#385765','#1c3546'],'#a6bcb055'));
  p.seam(125,110,750,390,23);p.round(159,137,685,335,24,'#112a37');
  if(hold||!st.agent||v.action==='label_item'||v.action==='verify'||v.action==='administer'){
    p.material(256,156,540,312,20,['#d5dfd0','#eceada','#a3b9ac'],'#f4f3e4');
    p.material(273,169,30,285,5,['#415d68','#203c49']);
    p.round(390,222,340,174,12,'#f4f0dc','#e0decc');
    p.text(hold?'OBSERVATION PLAN':'PREPARED ITEM',412,258,21,'#667f76','left',700);
    p.text(agent,412,297,31,'#264e49','left',650);p.text(`${st.amount||'—'}  ·  ${st.route||'Not selected'}`,412,335,22,'#4c6b62');
    for(let i=0;i<17;i++)p.round(413+i*8,356,i%3?3:5,20,0,'#607c68');
    p.material(212,278,47,106,12,['#536f78','#213f4d']);
    if(v.action==='verify'){p.material(687,393,86,66,14,['#527e72','#244e4a']);p.text(a.progress>=.7?'✓':'CHECK',730,433,a.progress>=.7?34:17,'#dbe8ce','center',700);}
    if(a.progress>.05&&v.action==='draw_syringe')hand(c,230,330,-.4,.42);
  }else{
    // Coded test item. The plunger follows the player's controlled preparation.
    p.material(327,252,495,113,14,['#e5eee1','#779e9e66','#bfdbcf'],'#d7ece199');
    p.material(430,263,285,91,6,st.agent==='support_b'?['#bba8c555','#9075a888']:['#b1cfba55','#719f9188']);
    for(let i=0;i<12;i++)p.line(`M${365+i*34} 258v${i%2?13:26}`,'#264d5377',2);
    const px=lerp(210,390,a.progress);p.material(px,272,28,75,5,['#d7e7d9','#69908e']);p.line(`M${px} 309H333`,'#d9e7d8',14);p.material(px-11,252,20,113,6,['#d8e2d5','#426970']);
    p.material(820,286,64,46,5,['#c6d7d1','#618a8c']);p.line('M885 309H917','#b8d9d6',4);p.material(885,282,47,55,9,['#869fa3','#324d5e']);
    p.round(473,277,183,62,7,'#edead8');p.text(`${agent} · ${st.amount||'—'}`,564,315,22,'#315b53','center',650);
    hand(c,px-2,330,-.2,.38);
  }
}

function cleanup(c,v,a) {
  const p=paint(c),id=v.payload.stepId;
  if(id==='restock_supplies'||id==='replace_ppe'){bag(c,{done:a.order,supplies:true,ppe:id==='replace_ppe'});return}
  if(['remove_ppe','change_clothing','dispose_supplies'].includes(id)){
    p.shadow(()=>p.material(130,106,420,387,24,['#263e4c','#112b3b']));
    const dx=lerp(0,440,a.progress),dy=lerp(0,132,a.progress);
    c.save();c.translate(dx,dy);
    if(id==='change_clothing'){
      p.path('M235 170L291 139Q320 166 350 139L409 170L452 266L407 289L392 246V417H246V246L229 289L185 266Z',p.gradient(200,140,260,290,['#b94133','#e66045','#81382e']),'#f2b28b66',3);
      p.line('M319 167V417','#4f2926',6);p.round(255,244,46,47,5,'#d9513e','#f6c29866');p.line('M259 355H385','#d2d8bd',13);
    }else if(id==='remove_ppe'){hand(c,318,250,-.25,.8);p.round(215,161,194,121,18,'#d5e8dc33','#bbded8');p.wire('M220 198Q180 245 218 266M400 198Q435 245 406 266','#8eaca7',4);}
    else{p.material(234,177,158,160,13,['#abb6a6','#d9d7c0','#8b9b90']);p.text('USED',313,267,25,'#635e4c','center',650);p.round(258,321,104,48,9,'#548393');}
    c.restore();
    p.material(665,259,209,267,16,id==='change_clothing'?['#3d5d62','#163542']:['#7f3c33','#3f2528']);
    p.material(644,239,252,41,12,['#a2b9ac','#3a5c5c','#b7c8b6']);p.round(698,293,144,165,9,'#142f35');
    p.text(id==='change_clothing'?'CLEAN KIT':'USED KIT',770,487,22,'#c8d7bc','center',650);return;
  }
  if(id==='confirm_readiness'){
    drawMonitorObject(c,65,58,.45,v.context.inventory?.devices?.corpuls_c3);c.save();c.translate(520,15);c.scale(.45,.45);bag(c,{});c.restore();
    for(const pt of v.geometry.points){const x=pt.x*1000,y=pt.y*600;if(a.order.includes(pt.id)){p.ellipse(x,y,29,29,'#5a8c72');p.text('✓',x,y+10,32,'#e0edcf','center',700)}}
    p.material(126,380,200,120,16,['#a3b4aa','#d2d9c5']);p.material(622,380,200,120,16,['#284a58','#102e3e']);return;
  }
  p.shadow(()=>p.material(140,114,720,371,28,['#597b7e','#2c4d59','#172e3d']));
  if(id==='clean_equipment')drawMonitorObject(c,205,125,.78,v.context.inventory?.devices?.corpuls_c3);
  else if(id==='clean_stretcher')trolley(c,136,185,.98,{rails:true,progress:.65});
  else{p.material(184,148,632,290,18,['#d0d4c2','#8ea7a1','#586f70']);p.material(275,232,400,48,12,['#b5c8be','#5c7d7c']);for(const x of [190,800])p.screw(x,160)}
  for(let i=0;i<32;i++){const x=220+(i*137)%560,y=160+(i*73)%280;const cleared=a.order.some(n=>{const pt=v.geometry.points[n-1];return pt&&Math.hypot(x-pt.x*1000,y-pt.y*600)<190});if(!cleared)p.ellipse(x,y,4+(i%4),3+(i%3),'#b3a57788')}
  if(a.pressed||a.progress>0){p.material(a.x*1000-39,a.y*600-26,78,52,7,['#e7e8d4','#b7cbc0']);hand(c,a.x*1000,a.y*600+.4,-.35,.4);}
}

export function drawMedicalIllustration(c,v,a={}) {
  a={progress:0,order:[],x:.17,y:.73,elapsed:0,pressed:false,...a};
  const p=paint(c),g=v.geometry||{target:[.5,.5]},st=v.context?.steps||{};v={...v,context:v.context||{},geometry:g};
  c.save();
  const glow=c.createRadialGradient(530,140,20,530,250,600);glow.addColorStop(0,'#9bbcac17');glow.addColorStop(1,'#11233000');p.round(0,0,1000,600,0,glow);
  if(v.type==='ecg_placement'){
    patient(c);drawMonitorObject(c,10,50,.33,v.context.inventory?.devices?.corpuls_c3);
    const colors={ra:'#c76652',la:'#d6bd57',rl:'#34424b',ll:'#77a487'};
    for(const [region,at]of Object.entries({ra:[430,192],la:[670,192],rl:[430,408],ll:[670,408]})){
      if(st.placed?.[region]){p.wire(`M132 188C250 500 ${at[0]-150} 510 ${at[0]} ${at[1]}`,colors[region],5);electrode(c,...at,colors[region],region.toUpperCase(),true);}
    }
    const active=v.payload.region||'ra',x=a.x*1000,y=a.y*600;
    p.wire(`M133 191C120 460 ${x-100} ${y+70} ${x} ${y}`,colors[active],6);electrode(c,x,y,colors[active],active.toUpperCase(),a.progress>=1);if(a.pressed)hand(c,x,y+17,-.15,.45);
    p.material(88,461,148,62,10,['#739394','#294d5e']);p.text('ELECTRODES',162,502,17,'#c9dacf','center');
  }else if(v.type==='physical_assessment'||v.type==='bleeding_control'){
    patient(c,{breath:Math.sin(a.elapsed*2),site:v.type==='bleeding_control'?v.payload.siteId:null});
    if(v.type==='bleeding_control'&&v.payload.stage==='dress'){
      const x=lerp(g.start[0],g.target[0],a.progress)*1000,y=lerp(g.start[1],g.target[1],a.progress)*600;
      p.shadow(()=>p.material(x-48,y-39,96,78,10,['#efeedb','#d9dfd0','#a0b6ad']));p.seam(x-37,y-28,74,56,4);p.line(`M${x-19} ${y-24}v48M${x+19} ${y-24}v48`,'#c0c8b5',4);
      if(a.pressed)hand(c,x,y+8,-.25,.52);
    }else if(a.pressed||a.progress>0)hand(c,a.x*1000,a.y*600,-.14,.58);
    if(a.progress>.85&&v.type==='bleeding_control')p.round(g.target[0]*1000-43,g.target[1]*600-33,86,66,8,'#d0d8c6cc','#f1f0dd');
  }else if(v.type==='spo2_nibp_setup'){
    if(v.payload.region==='finger_sensor'){
      p.path('M176 513Q252 421 334 367L428 266Q480 210 538 219L612 227Q657 231 658 263Q655 289 623 295L535 292L616 331Q681 361 678 400Q679 437 638 438L485 383Q603 438 585 475Q573 501 540 486L403 429Q481 490 453 519Q431 537 400 512L326 458L284 555Z',p.gradient(190,225,480,335,['#b78970','#edc3a0','#9f705b']),'#865e50',3);
      p.line('M375 397Q411 381 442 396M394 418Q424 407 450 424M481 302L512 279','#9b715a66',3);p.material(556,231,77,39,18,['#e6c8a7','#cda588']);
      p.wire('M597 307C669 449 851 403 882 527','#6392a3',10);
      const jaw=lerp(25,2,a.progress);p.material(540,237-jaw,103,39,15,['#497584','#204958','#102b3a'],'#b0d5ce88');p.material(540,283+jaw,103,30,13,['#2b5669','#123345']);p.material(568,249-jaw,51,17,4,['#9ec4ae','#416b63']);p.text(a.progress>.9?'LINK':'SENSOR',594,365,18,'#bdd7cc','center',650);
      if(a.pressed)hand(c,580,280,-.65,.42);
    }else if(v.payload.region==='hose_lock'){
      drawMonitorObject(c,200,46,1,v.context.inventory?.devices?.corpuls_c3);const x=a.x*1000,y=a.y*600;p.wire(`M96 510C130 570 ${x-70} 510 ${x} ${y}`,'#557f91',16);p.material(x-22,y-23,44,47,7,['#cfddd4','#688b94','#264d60']);if(a.pressed)hand(c,x,y+23,-.2,.42);
    }else{
      p.shadow(()=>p.path('M80 221Q250 177 419 196L914 217Q956 263 914 328L430 365Q231 384 80 328Z',p.gradient(70,190,880,180,['#b68c73','#edc2a0','#ac7c64']),'#74523f',2));
      p.material(370,159,303,270,34,['#577280','#253f55','#152e43'],'#9ab5b1');p.seam(386,173,272,240,24);
      for(let i=0;i<9;i++)p.line(`M${391+i*31} 190v208`,'#acc3bc0c',4);
      p.path(`M${lerp(842,652,a.progress)} 205L${lerp(842,652,a.progress)} 378L591 385L589 207Z`,p.gradient(590,200,250,180,['#3c5667','#132c40','#456a7a']),'#aac3ba66',2);
      for(const pt of g.points){p.material(pt.x*1000-17,pt.y*600-15,34,30,5,a.order.includes(pt.id)?['#d1e1c8','#658876']:['#6c8790','#263f50']);}
      p.text('SIMULATED NIBP',516,309,22,'#ccd7c9','center',700);p.wire('M517 428C500 508 724 483 787 530','#6c96a3',10);
    }
  }else if(v.type==='med_preparation')preparation(c,v,a);
  else if(v.type==='oxygen_ventilator_setup'){
    cylinder(c,140,85,.9,v.context.inventory?.devices?.oxygen_unit?.cylinderPct??92);
    p.shadow(()=>p.ellipse(713,239,121,146,p.gradient(595,100,240,290,['#bf9179','#e9bda1','#93694f']),'#7c5a47',3));
    p.path('M608 217Q602 95 706 78Q813 88 825 204L795 150Q706 114 631 171Z','#51453a');p.line('M645 213q24 -14 45 0M728 213q25 -12 43 2','#825b4e',4);p.path('M709 209L691 259L720 269',null,'#a77960',4);
    const x=v.action==='attach_mask'?lerp(g.start[0],g.target[0],a.progress)*1000:690,y=v.action==='attach_mask'?lerp(g.start[1],g.target[1],a.progress)*600:240;
    p.wire(`M258 200C343 510 ${x-72} 489 ${x} ${y+50}`,'#8eb6b8',12);
    p.path(`M${x} ${y-49}Q${x+72} ${y-12} ${x+56} ${y+51}Q${x} ${y+81} ${x-56} ${y+51}Q${x-69} ${y-12} ${x} ${y-49}Z`,p.gradient(x-60,y-50,120,140,['#d1e2d84d','#8dc5c56b','#5e9da04d']),'#c8e6dc',3);p.ellipse(x,y+43,18,16,'#628f94','#cce3d5',3);p.line(`M${x-35} ${y-16}Q${x} ${y-35} ${x+34} ${y-15}`,'#e5f0df77',4);
    if(a.pressed)hand(c,a.x*1000,a.y*600+14,-.3,.4);
    if(v.action==='set_flow'){p.ellipse(220,192,35,35,'#244852','#b6d2c4',3);p.line(`M220 192l${Math.cos(a.progress*3-2)*24} ${Math.sin(a.progress*3-2)*24}`,mint,5);p.text('SIM PRESET',220,252,19,'#d0dfcb','center',650);}
  }else if(v.type==='patient_movement'){
    const onScene=['deploy','verify','rails_belts'].includes(v.action)||!v.action;
    const route=v.payload.stage||(onScene?(/ground/.test(v.context.patient?.location||'')?'courtyard_exit':'apartment'):v.action);room(c,route,a.progress);
    const hasPatient=!!(st.partnerLifted||st.direction==='unload'||v.action==='move_route');
    if(v.action==='transfer_to_staff'){
      trolley(c,32,246,.57,{patientVisible:false,rails:true,progress:1});trolley(c,549,222,.57,{patientVisible:false,rails:true,progress:1});
      p.material(139,280,719,29,8,['#a5c6be','#537e86']);
      trolley(c,lerp(32,549,a.progress),lerp(246,222,a.progress),.57,{patientVisible:true,progress:1,patientOnly:true});
      hand(c,130,330,-.6,.62);hand(c,860,330,.6,.62);p.text('CREW',150,525,22,'#bfd3c8','center',650);p.text('RECEIVING TEAM',850,525,22,'#bfd3c8','center',650);
    }else{
      const travel=['dock','unload','move_to_receiving'].includes(v.action),hx=lerp(g.start[0],g.target[0],a.progress)*1000,hy=lerp(g.start[1],g.target[1],a.progress)*600,px=travel?Math.max(32,Math.min(430,hx-170)):140,py=travel?hy-103:190;
      const angle=v.action==='move_route'?Math.max(-.055,Math.min(.055,(a.x-g.target[0])*.6)):0;
      c.save();c.translate(510,350);c.rotate(angle);c.translate(-510,-350);
      trolley(c,px,py,travel?.72:1,{patientVisible:hasPatient,rails:st.railsUp||st.direction==='unload',belts:st.beltsLatched||st.direction==='unload',progress:v.action==='deploy'?a.progress:1});c.restore();
      if(travel){p.wire(`M${px+170} ${py+95}L${hx} ${hy}`,'#a5b9aa',11);p.material(hx-32,hy-15,64,30,10,['#6c9489','#244a52']);}
      if(['deploy','prepare_unload'].includes(v.action)){const hx=lerp(g.start[0],g.target[0],a.progress)*1000,hy=lerp(g.start[1],g.target[1],a.progress)*600;p.wire(`M490 332L${hx} ${hy}`,'#a5b9aa',13);p.material(hx-32,hy-15,64,30,10,['#6c9489','#244a52']);}
      if(v.action==='rails_belts')for(const pt of g.points){p.material(pt.x*1000-24,pt.y*600-18,48,36,7,a.order.includes(pt.id)?['#c4dbc6','#527d70']:['#839b92','#294958']);}
      if(v.action==='verify'||v.action==='move_route'){p.wire('M160 288L240 372L830 372L835 288','#91b0a7',10);hand(c,240,372,-.35,.58);hand(c,830,372,.35,.58);p.text('YOUR SIDE',238,528,20,'#b4d1c0','center',650);p.text(st.partnerLifted?'CREW READY':'PARTNER SIDE',810,528,20,'#b4d1c0','center',650);}
    }
  }else if(v.type==='patient_positioning'){
    p.material(64,128,872,389,35,['#43616a','#173343','#0e2637']);
    const location=v.context.patient?.location||'',surface=/stretcher|ambulance|receiving/.test(location)?'stretcher':/floor|ground/.test(location)?'floor':'sofa';
    trolley(c,112,175,1.05,{patientVisible:true,pose:v.payload.position,progress:a.progress,rails:surface==='stretcher',surface});
    const x=lerp(g.start[0],g.target[0],a.progress)*1000,y=lerp(g.start[1],g.target[1],a.progress)*600;
    p.material(x-45,y-17,90,34,12,['#80998b','#d3dbc0','#607e74']);if(a.pressed)hand(c,x,y+13,-.2,.44);
  }else if(v.type==='decon_cleanup')cleanup(c,v,a);
  else if(v.type==='equipment_inspection'){
    if(v.payload.item==='pax_seals')bag(c,{done:a.order});
    else if(v.payload.item==='oxygen_pressure'){
      cylinder(c,217,40,1.1,v.context.inventory?.devices?.oxygen_unit?.cylinderPct??92);
      p.wire('M438 247C610 285 570 401 700 372','#527e8c',12);p.material(681,352,40,43,8,['#d0dbcf','#557a7d']);
    }else if(v.payload.item==='ppe_stock'){
      p.material(112,160,778,275,26,['#668583','#2d4b57','#193441']);
      for(const pt of g.points){const x=pt.x*1000,y=pt.y*600;p.material(x-77,y-91,154,182,14,['#e0e2ce','#91b2aa']);if(pt.id===1)hand(c,x-3,y-25,0,.52);else if(pt.id===2){p.round(x-49,y-38,98,72,9,'#b4d5cc','#4e807c');for(let j=0;j<4;j++)p.line(`M${x-42} ${y-20+j*13}h84`,'#81a79d',2)}else if(pt.id===3){p.round(x-51,y-27,102,54,15,'#719ba055','#345f69',5);p.line(`M${x-52} ${y-8}h104`,'#416a77',4)}else p.path(`M${x-40} ${y-66}h80l23 142H${x-63}Z`,'#a4cbb9','#5f8e7c',2);p.text(pt.label,x,y+119,21,'#cbdcd0','center',650);}
    }else drawMonitorObject(c,150,40,1,v.context.inventory?.devices?.corpuls_c3);
  }
  c.restore();
}

export function drawDeviceIllustration(c,id,device={},context={}) {
  const p=paint(c);
  if(id==='oxygen_unit'){cylinder(c,270,30,1.2,device.cylinderPct??0);p.wire('M470 220C650 480 802 280 848 430','#78a6af',12);p.ellipse(839,459,67,75,'#accfc83d','#a9d4c9',3);p.text(device.maskAttached?'MASK CONNECTED':'MASK DISCONNECTED',750,563,21,'#b7cec1','center');return;}
  if(id==='kartsana_stretcher'){room(c,'ambulance_rear');trolley(c,146,180,1,{patientVisible:false,rails:device.railsUp,belts:device.beltsLatched,progress:['stowed','stowed_clean'].includes(device.state)?0:1});return;}
  if(id==='stair_chair'){
    const open=!['stowed','stowed_clean'].includes(device.state);p.shadow(()=>p.ellipse(515,542,220,24,'#0007'));
    p.wire('M350 86L383 496M637 86L611 496','#b8c8be',18);p.wire(open?'M384 328L680 396L641 503M380 330L289 477':'M384 328L427 395L385 503','#d3cdb2',16);
    p.material(373,111,249,210,21,['#d96840','#a4422e','#e18b4f']);p.seam(387,126,221,181,13);p.material(398,166,202,37,5,['#324d55','#132d3a']);
    if(open){p.path('M383 319L641 319L676 386L383 360Z',p.gradient(380,320,290,90,['#b44e32','#e4884c','#8e392b']),'#f1ba8a55',3);p.wire('M635 495L755 495','#a4bbb7',15);}
    for(const x of [385,614]){p.ellipse(x,511,28,32,'#122733','#748f93',8);p.wire(`M${x-32} 92h64`,'#294e5a',25)}
    for(const [i,role] of ['michael','liv'].entries()){p.ellipse(370+i*245,63,12,12,device.coordinatedBy?.includes(role)?'#a4c5a4':'#475e62');p.text(role==='liv'?'LIV':'MICHAEL',370+i*245,39,20,'#b9cdc1','center');}
    return;
  }
  const suction=id==='accuvac';p.shadow(()=>p.material(180,100,650,390,35,['#b5c4b4','#eee8d2','#819e9b'],'#dde6d3'));
  p.path('M340 102V62Q340 38 364 38H645Q670 38 670 63V102',null,'#2e4b55',25);
  p.material(210,137,suction?366:582,279,22,['#c36b3a','#e17b3f','#94442e']);
  p.material(234,163,suction?305:422,200,12,['#26444c','#0d2533'],'#8aa59c');
  p.text(suction?'ACCUVAC':'MEDUMAT',258,199,25,'#b7cbbf','left',650);p.text('SIM',suction?505:629,198,16,'#77a6a1','right');
  p.text(device.power?(suction?device.vacuumLevel?.toUpperCase()||'READY':device.mode==='standby'?'STANDBY':'SIM MODE'):'POWER OFF',suction?385:439,260,27,device.power?'#b3dbb5':'#657e82','center',650);
  if(!suction&&device.power){p.text(`RATE ${device.ratePerMin??'—'}`,270,311,20,'#8fbcac');p.text(`VOL ${device.tidalVolumeMl??'—'}`,489,311,20,'#8fbcac');}
  if(suction){p.material(602,166,179,284,28,['#aacbc470','#d0e4d050','#4c7b7b60'],'#bad8c2');p.round(615,403-(device.canisterPct||0)*1.8,153,30+(device.canisterPct||0)*1.8,12,'#ac977955');p.material(586,143,210,35,10,['#385a63','#173b4b']);p.wire('M675 142C725 21 913 119 846 346','#9abcb8',10);}
  else{p.ellipse(727,272,51,51,p.gradient(680,220,100,100,['#a6bdaf','#476d70','#1c3e50']),'#cee0cb',3);p.line('M727 272l24 -20','#e6ead2',5);p.wire('M627 440C690 554 895 489 902 342','#77a8b5',16);}
  p.ellipse(279,446,26,26,'#173a48','#bed2bd',3);p.path('M279 430V446M267 435A17 17 0 1 0 291 435',null,device.power?'#b6dcae':'#77948b',4);
  p.text(device.connected||device.catheterAttached?'CONNECTED':'DISCONNECTED',520,459,20,'#345e5c','center',650);for(const x of [205,803])for(const y of [126,465])p.screw(x,y);
}
