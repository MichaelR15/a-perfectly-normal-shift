# Authoring source for starter scene data. No private chat logs included.
import json,pathlib
P=pathlib.Path(__file__).parent
chapters=[]
def chapter(n,title,clock,minutes):
 c={'id':f'{n:02}','title':title,'clock':clock,'targetMinutes':minutes,'scenes':[]};chapters.append(c);return c
def scene(c,title,desc,ref,lines,m,l,**kw):
 i=f"{c['id']}.{len(c['scenes'])+1:02}"
 def opts(items):
  return [{'id':f'c{j+1}','text':x[0],'event':x[1]} if isinstance(x,tuple) else {'id':f'c{j+1}','text':x} for j,x in enumerate(items)]
 c['scenes'].append(dict(id=i,title=title,description=desc,asset=ref,dialogue=[dict(speaker=s,text=t,**({'translation':tr[0]} if tr else {})) for s,t,*tr in lines],choices={'michael':opts(m),'liv':opts(l)},**kw))
M='Michael';L='Liv';D='Leitstelle';P1='Herr Weber';P2='Patient';N='Notarzt'
c=chapter(1,"You're stuck with me",'13:45',4)
scene(c,'Station arrival','A crisp autumn afternoon. Liv waits beside F-RK 9202.','E01',[(L,'Oh god.'),(M,'Whattt?'),(L,'They gave me the tea boy.')],[('You could at least pretend ur happy to see meee.','tea_boy'),('And they gave me the professional RV crasher.','rv_crasher'),'Guten Morgen, Princess Ego.'],['U wish.','Its afternoon u idiot.','At least ur early.'])
scene(c,"Who's in charge?",'They walk towards the ambulance.','E02',[(L,'U actually know anything about this job?')],['Enough to know ur gonna bully me.','Teach me a few things.','Obviously. Im basically German.'],['Lets start simple.','Say something German then.','Dont get over urself.'])
scene(c,'Vehicle reveal','Rear doors open; equipment and seats remain in their fixed positions.','F02',[(M,'Okayyy thats actually quite nice.'),(L,'Better than ur British ones.')],['DONT START.','Fair enough.','Show me around?'],['Ofc.','Look at this.','Thought so.'])
scene(c,'Side door','The pair enter the parked vehicle.','F04',[(L,'Moveee. Thats my seat.')],['Is ur name written on it?','Fineeee.','After you.'],['It should be.','Thank u.','Other seat, tea boy.'])
scene(c,'Shift status','The supporting crew member confirms the vehicle is available for checks.','E04',[(L,'Right. Checks first.')],['Yes boss.','Lets gooo.'],['Dont call me that.','Good.'])
c=chapter(2,'Questionable qualifications','14:00',5)
scene(c,'Monitor challenge','Identify the ECG monitoring device.','C01',[(L,'Which one monitors the ECG?')],['Already know this one.','Gimme a sec.'],['Show me.','No pressure.'],tasks=['monitor_check'])
scene(c,'Connection status','A simulated readiness indicator needs checking. No real device repair.','E10',[(M,'IT person, remember?'),(L,'U fixed Minecraft once calm down.')],['Still counts.','Fineeee.'],['Check it then.','Need a hand?'],tasks=['connection_check'])
scene(c,'Supplies','Check the inventory and flag missing supplies.','E05',[(L,'Ill do this side. U do that one.')],['On it.','Race u.'],['No races.','Deal.'],tasks=['supply_check','restock'])
scene(c,'Knowledge competition','Optional revision callback, no clinical qualifications awarded.','E10',[(M,'One more question.'),(L,'If its IgM again ima cry.')],[('IGM!!','igm'),'Okay okay, different topic.'],['NOOOO.','Ur so mature.','Try me.'])
scene(c,'PPE readiness','Check protective supplies before leaving.','E06',[(L,'Ready?')],['Nearly.','Yep.'],['Double check.','Good.'],tasks=['ppe_check'])
scene(c,'Ready for dispatch','Both confirm preparation.','B01',[(M,'Soooo when do I get promoted?')],['Today?','Next year?'],['Never.','After u pass checks.'])
scene(c,'First call','Radio notification interrupts the conversation.','D01',[(D,'Sturz in Wohnung. Männlicher Patient, 74 Jahre, ansprechbar.','Fall at home. Male patient, 74, responsive.')],['Here we gooo.','Review dispatch.'],['Dont sound too excited.','Lets go.'])
c=chapter(3,'The first patient','14:27',8)
scene(c,'Responding','Cinematic city journey, review the call.','A01',[(M,'First patient of the dayyy.'),(L,'Dont jinx it.')],['Review the details.','Im ready.'],['Lets see.','Get the kit ready.'])
scene(c,'Arrival','Apartment exterior and concerned neighbour; new scene art required.',None,[('Neighbour','Gott sei Dank, dass Sie da sind.','Thank goodness you are here.')],['Bring the monitor.','Ask about access.'],['Speak to the neighbour.','Confirm access.'],caseStart='fall',tasks=['scene_check','equipment_ready'])
scene(c,'Meet Herr Weber','Older patient on the living-room floor.',None,[(P1,'Das ist mir wirklich peinlich.','This is really embarrassing.')],['Introduce yourself.','Ask what happened.'],['Reassure him.','Start assessment.'],tasks=['history','assessment'])
scene(c,'Initial assessment','Divide history, assessment and observation work.',None,[(L,'Can u get the observations?')],['Already on ittt.','What have u found?'],['Ill check the injury.','Tell me when ur ready.'],tasks=['measure','assessment'])
scene(c,'Before the fall','Discover the symptoms preceding the injury.',None,[(P1,'Mir war vorher schwindelig.','I felt dizzy beforehand.')],['Hang on, before the fall?','Tell Liv what he said.'],['Ask for more detail.','Review observations.'],tasks=['history','share_findings'])
scene(c,'Patient conversation','The patient asks about the crew.',None,[(P1,'Arbeiten Sie beide immer zusammen?','Do you two always work together?'),(L,'Heute leider schon.')],['OI.','Im the favourite colleague.'],['Unfortunately.','Hes not that bad.'],tasks=['reassess'])
scene(c,'Clinical plan','Review findings and agree a supervised plan.',None,[(L,'What have we got so far?')],['Share the history.','Raise a concern.'],['Review findings.','Ask for a repeat check.'],tasks=['share_findings','lead_review'])
scene(c,'Moving the patient','Coordinate safe transfer; image is a static reference only.','E07',[(L,'This isnt RV Cooked.')],['I KNOWWW.','Ready when u are.'],['Good.','Lets coordinate.'],tasks=['movement_plan'])
scene(c,'Transport','Continue observations during travel.','E09',[(P1,'Danke für Ihre Hilfe.','Thank you for your help.')],['Alles gut?','Check the monitor.'],['Keep him comfortable.','Repeat observations.'],tasks=['reassess'])
scene(c,'Hospital handover','Provide the recorded information to hospital staff.',None,[(L,'Ready to give the handover?')],['Ill do it.','Help me with it?'],['Go on.','Ill fill in anything missing.'],tasks=['handover'],caseEnd=True)
c=chapter(4,'Not completely useless','15:25',4)
scene(c,'Back at the ambulance','The empty stretcher is back inside.','F05',[(L,'Well. How do u think that went?')],['Not too bad?','A lot to learn.','Was that nearly a compliment?'],['U did good.','We can improve a few things.','Dont ruin it.'])
scene(c,'Cleanup','Restore used supplies and readiness.','E11',[(L,'Lets get cleaned up.')],['On it.','Ill do the equipment.'],['Ill do the supplies.','Thanks.'],tasks=['restock'])
scene(c,'Feedback','The pair exchange feedback.','E10',[(M,'Soooo out of ten?')],['Be niceee.','Actually tell me what to improve.'],['3.','Fine, 4.','Lets talk about the assessment.'])
scene(c,'Delegation','Liv determines responsibilities within the supervised role.','E10',[(L,'U can take a bit more responsibility next time.')],['Sounds good.','Help me if I get stuck.'],['Ofc.','We work together.'])
scene(c,'Back in service','A quiet interval follows.','E12',[(M,'Coffee?')],['Tea for me.','Lets gooo.'],['YES.','Finally.'])
c=chapter(5,'You’re very distracting','16:35',7)
scene(c,'Break','Parked vehicle, no patient, warmer sunlight.','E12',[(L,'Working with u is exhausting.')],['And here I was gonna get u a drink.','Rudeee.'],['Get it anyway.','Ill get yours too.'])
scene(c,'Revision callback','The medical quiz becomes a silly conversation.','E14',[(L,'IgM or IgG?')],[('NOT AGAINNN.','igm'),'Im on my BREAK.'],['Education is important.','Gihihi.'])
scene(c,'Innocence competition','Liv introduces a cheeky double meaning; both can change topic.','E14',[(L,'Ur supposed to be the innocent one.')],['I ammm.','Coming from YOU?','What are we having for food?'],['Nice try.','I am very innocent.','Good question actually.'])
scene(c,'Hair release','Liv loosens her hair in the parked compartment.','F08',[(L,'What.')],['Your hair actually looks really niceee.','Nothinggg Princess Ego.','How am I supposed to concentrate now?'],['Aww thanks.','Skill issue.','Dont exaggerate.'])
scene(c,'Catch each other off guard','A playful challenge, not a romance test.','E14',[(L,'Bet I could embarrass u.')],['Go on thennn.','All talk apparently.','Lets just enjoy the break.'],['Too easy.','Nice try.','Fair.'])
scene(c,'Dropped item','Both reach for a dropped item only if both choose it; optional accidental proximity, no kiss.','E12',[(M,'Oops.')],[('Ill get it.','reach'),'Leave it for now.'],[('Ill get it.','reach'),'U get it.'],mutual='near_collision')
scene(c,'Something nice','A short genuine exchange.','E14',[(M,'Actually glad I got to work with u today.')],['Ur quite fun sometimes.','Dont let that go to ur head.'],['For a brit ur pretty nice.','Dont exaggerate.','Thanks.'])
scene(c,'Quiet moment','Optional brief hug while parked; either can decline without penalty.','E12',[(L,'Got a few minutes.')],[('Hug?','hug'),'Keep chatting.','Enjoy the quiet.'],[('Hug?','hug'),'Keep chatting.','Enjoy the quiet.'],mutual='hug')
scene(c,'Dispatch interruption','The break ends; restore operational clothing and hair.','D03',[(D,'Mehrere Stichverletzungen. Starke Blutung. Polizei vor Ort. Notarzt auf Anfahrt.','Multiple stab wounds. Severe bleeding. Police on scene. Emergency physician en route.')],['Right. Ready.','Review the call.'],['Lets go.','Get the kit ready.'])
c=chapter(6,"This one's different",'17:48',15)
rows=[('Emergency response','Drive to the incident. No assault shown.','A01',[(L,'Review the dispatch.')],[],None),('Approach','Police confirm access to the fictional courtyard.',None,[('Police','Die Einsatzstelle ist gesichert.','The scene is secured.')],['scene_check'],'trauma'),('First contact','Heavily blood-stained clothing; no graphic anatomical detail.',None,[(P2,'Bitte... helfen Sie mir.','Please... help me.')],['assessment'],None),('Immediate priorities','Recognise urgent threats; use abstract reviewed-later action categories.',None,[(L,'We need to work together.')],['assessment','urgent_support'],None),('Divide workload','Avoid duplicating tasks and share information.',None,[(M,'What do u need?')],['equipment_ready','share_findings'],None),('Observations','Obtain and record available observations.',None,[(L,'Tell me the readings.')],['measure'],None),('Change in condition','The patient may become less responsive.',None,[(M,'Liv. Something has changed.')],['reassess','share_findings'],None),('Additional challenge','Review the case-specific complication.',None,[(L,'Lets review what we know.')],['assessment','urgent_support'],None),('Notarzt arrival','Emergency physician requests findings.',None,[(N,'Was wissen wir bisher?','What do we know so far?')],['share_findings','lead_review'],None),('Coordinated care','Assist the physician; no unvalidated procedure steps.',None,[(L,'Ill coordinate with the doctor.')],['urgent_support','equipment_ready'],None),('Prepare to move','Review movement plan.',None,[(N,'Wir bereiten den Transport vor.','We are preparing transport.')],['movement_plan'],None),('Loading','Static stretcher reference only; patient artwork pending.','E08',[(L,'Ready?')],['equipment_ready'],None),('Destination','Prepare a pre-alert from recorded findings.','E10',[(L,'We need to let them know.')],['share_findings'],None),('Critical transport','Monitor and reassess continuously.','E09',[(M,'Ill keep an eye on the readings.')],['reassess','urgent_support'],None),('Decisive branch','Outcome depends on injury variant and timely abstract actions.',None,[(L,'Lets reassess.')],['reassess','lead_review'],None),('Trauma handover','Hospital team receives the patient.',None,[(N,'Übergabe, bitte.','Handover, please.')],['handover'],None),('Silence','After handover, the crew stands beside the empty stretcher.','F05',[],[],None)]
for i,(t,d,a,ls,tasks,start) in enumerate(rows):
 kw={};
 if tasks:kw['tasks']=tasks
 if start:kw['caseStart']=start
 if i==15:kw['caseEnd']=True
 scene(c,t,d,a,ls,['Ready.','What do u need?'],['Lets coordinate.','Ill review the findings.'],**kw)
c=chapter(7,'You alright?','18:45',4)
scene(c,'Getting clean','Post-trauma equipment and clothing cleanup. New PPE shots required.','E11',[(L,'Lets get cleaned up.')],['Ill do the kit.','Need a hand?'],['Thanks.','Ill handle this side.'],tasks=['restock'])
scene(c,'Checking in','Tone depends on the trauma outcome.',None,[(L,'U alright?')],['Yeah. Just thinking.','Need a minute.','Are u okay?'],['Same.','Take ur time.','Im okay.'])
scene(c,'Recognition','Professional trust, without automatic romance.','E10',[(M,'We worked well together.')],['U did really well.','Glad we had help.'],['U did good back there.','We did what we could.','Dont ruin it.'])
scene(c,'A moment together','Optional mutual hug, only in the parked vehicle.','E12',[(L,'Got a minute?')],[('Hug?','hug'),'Talk for a bit.','Sit quietly.'],[('Hug?','hug'),'Talk for a bit.','Sit quietly.'],mutual='hug')
scene(c,'Ready again','If the outcome was difficult, the story includes a debrief and time skip.',None,[(L,'Lets make sure were ready before we go back.')],['Ready after the break.','Lets take more time.'],['Same.','Debrief first.'])
c=chapter(8,'A perfectly normal transport','19:35',8)
scene(c,'Third dispatch','Stable adult requires hospital assessment.','D10',[(D,'Patient mit Schwindel und allgemeiner Schwäche. Ansprechbar.','Patient with dizziness and weakness. Responsive.')],['Surely this ones simple.','Review dispatch.'],['Dont jinx it.','Lets go.'])
scene(c,'Assessment','An initially stable adult, with a case-specific condition.',None,[(P2,'Mir ist etwas schwindelig.','I feel a little dizzy.')],['Ask about symptoms.','Introduce yourself.'],['Ill assess.','Get observations.'],caseStart='evening',tasks=['history','assessment','measure'])
scene(c,'Loading and departure','Separate driver; crew safely restrained. Normal clinical lighting.','X03',[(L,'All set?')],['Yep.','Check the equipment.'],['Lets go.','Repeat the checks.'],tasks=['equipment_ready','reassess'])
scene(c,'Ordinary banter','Patient care continues while the crew talks.','X04',[(L,'Ur awfully quiet.')],['Im being professional.','Whattt?','Hang on a sec.'],['U?','Thats new.','Lets check on our patient.'],tasks=['reassess'])
scene(c,'Innocence argument','Liv initiates a playful challenge.','X05',[(L,'Thought u were supposed to be innocent.')],['I ammm.','Coming from YOU?','Alles in Ordnung?'],['Nice try.','What did I do.','Check the monitor.'],tasks=['reassess'])
scene(c,'Trying not to laugh','Both can continue the joke or turn to clinical tasks.','X05',[(L,'U really think u can catch me off guard?')],['Ohhh is that a challenge?','I KNEW ITTT.','One sec.'],['Too easy.','Gihihi.','Hang on.'],tasks=['reassess'])
scene(c,'Quiet joke','Mutual quiet joke or brief hand brush where safe; no exclusive intimacy unlocked by neglect.','X05',[(L,'Wait till u hear this one.')],[('Go on then.','quiet_joke'),'Tell me later.','Let me check something.'],[('Okay, listen.','quiet_joke'),'Later.','Lets check the patient.'],mutual='quiet_joke',tasks=['reassess'])
scene(c,'Background cues','Patient cues reflect actual simulated state.','X06',[],['What was that?','Ur actually impossible.','Hang onnn.'],['One sec.','Ur so mature.','Alles in Ordnung?'],tasks=['reassess','share_findings'])
scene(c,'Consequences','Routine monitoring or urgent reassessment depending on the case.','X07',[],['Lets review the observations.','What have we got?'],['Ill reassess.','Lets communicate the findings.'],tasks=['reassess','lead_review','urgent_support'])
scene(c,'Final handover','Report actual clinical and professional events.',None,[(L,'Lets give a clear handover.')],['Ill share my notes.','Can u help?'],['Ofc.','Lets include the changes.'],tasks=['handover'],caseEnd=True)
c=chapter(9,'Just five more minutes','21:10',4)
scene(c,'Back at station','Final checks and any required professional review.','E01',[(L,'Finally.')],['Ill do the paperwork.','Lets finish the checks.'],['Ill help.','We need to review what happened.'],tasks=['restock'])
scene(c,'Reflection','Discuss actual recorded outcomes and shared jokes.','E10',[],['We did well together.','What a shifttt.'],['Might work with u again.','Lets talk about what happened.'])
scene(c,'Quiet goodbye','No patient responsibilities. Optional mutually accepted hand holding.','E12',[(M,'Ngl that was quite a day.')],[('Hold hands?','hold_hands'),'Sit and chat.','Get ready to go.'],[('Hold hands?','hold_hands'),'Sit and chat.','Get ready to go.'],mutual='hold_hands')
scene(c,'Finish or continue','Either player can end the story without penalty.','E01',[(L,'Ur free to go.')],[('Five more minutes?','epilogue'),'Same time tomorrow?'],[('Five more minutes?','epilogue'),'Goodnight tea boy.'],mutual='epilogue')
# separate optional epilogue, excluded from 72 main scenes
extra=chapter(10,'Its not even 10 pm','21:20',4)
scene(extra,'Crew room','Off duty. New location and clothing artwork pending.',None,[(L,'Its almost 10.'),(M,'Anddd?')],['Im gonna behave for once.','Ur gonna call me corny again.'],['U?','Nice try.'])
scene(extra,'Favourite bully','A last quiet conversation, no dating declarations.',None,[(L,'Ur actually ridiculous.')],[('Hug before we go?','hug'),'Same time tomorrow?'],[('Hug before we go?','hug'),'Ill consider it.'],mutual='hug')
scene(extra,'Credits','Fade out. Well... relatively normal.',None,[],['Goodnighttt.'],['Nightyyy.'])
assert sum(len(c['scenes']) for c in chapters[:9])==72
(P/'chapters.json').write_text(json.dumps(chapters,ensure_ascii=False,indent=2))
