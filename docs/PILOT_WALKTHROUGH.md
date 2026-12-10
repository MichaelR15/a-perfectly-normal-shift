# V0.4 Chapter 8 Corrective Vertical Slice — Visual Walkthrough & Transcript Evidence

> [!IMPORTANT]
> **Chapter 8 Pilot Approval Gate**: Passing automated and two-browser tests does **not** mean the pilot is approved. Development stops here so the user can personally playtest and evaluate the V0.4 Chapter 8 experience before any expansion of Chapters `01`–`07` or `09`–`10`.

---

## 1. Complete 6-Phase Incident Lifecycle & Both Player Perspectives

### Phase A (`08.01`) — Extended Response Journey Across the Main (`1920×1080`)
Liv drives safely (distracting MDT/radio tasks blocked for the driver) while Michael sits in the passenger seat. Only the active speaker sees response choices; the waiting partner watches the cinematic scene with a multi-line exchange trail, expression portrait badge, and minimal turn pill (`• LIV...`) with zero leakage of private upcoming replies.

| Michael's Browser (Waiting after automatic `Impossible.` / `WOWWWW.` micro-exchange) | Liv's Browser (Active turn — 4 contextual responses, no *Confirm* button) |
|---|---|
| ![Phase A Michael waiting](./screenshots/v04_0801_phaseA_michael_waiting_1920.png) | ![Phase A Liv choosing](./screenshots/v04_0801_phaseA_liv_choices_1920.png) |

---

### Phase B (`08.02`) — Curbside Arrival & Equipment Unlatching (`1600×900`)
Arriving at rain-slicked Schweizer Straße 14 (`D07`), the crew unlatches the portable Corpuls C3 (`C05` cutaway) and PAX packs before entering the Altbau stairwell, with an optional accidental hand brush on the locker handle.

![Phase B curbside 1600x900](./screenshots/v04_0802_phaseB_curbside_1600.png)

---

### Phase C (`08.03`) — Second-Floor Flat Assessment & Dual-Mode Corpuls C3 (`1920×1080`)
Inside Herr Markus Lindner's flat (`2. OG`), sensors begin `LEADS OFF` until attached. Each enquiry (`ask_onset`, `ask_symptoms`, `ask_meds_allergies`, `check_environment`, `exam_perfusion`, `exam_orthostatic`) elicits case-specific German replies with English subtitles rather than dumping the whole case via one button. Pressing **Expand ⤢** (or `C`) opens the **Expanded Interactive Corpuls Console** with three `60 FPS` simulated sweep waveforms (ECG Lead II, SpO₂ Plethysmogram scaled by Perfusion Index, Impedance Respiration), manual/Auto-NIBP (`60s`/`120s`) controls, and trend memory while the compact monitor stays permanently mounted on the left.

| Flat Contact & Granular Enquiries | Expanded Interactive Corpuls C3 Console (`60 FPS` 3-Channel Sweep) |
|---|---|
| ![Phase C flat assessment](./screenshots/v04_0803_phaseC_flat_assessment_1920.png) | ![Phase C Expanded Corpuls C3](./screenshots/v04_0803_corpuls_expanded_1920.png) |

---

### Phase D (`08.04`) — On-Scene Care, Contextual Formulary & Jonas Arrival (`1366×768`)
Treatment is no longer artificially delayed until `08.09`. Supporting driver **Jonas** radios from downstairs while Liv can open the lead-gated **Protocol Formulary** right inside the flat alongside the permanent compact monitor (`0` focus loss across `500 ms` SSE telemetry updates).

![Phase D on-scene formulary 1366x768](./screenshots/v04_0804_phaseD_onscene_formulary_1366.png)

---

### Phase E (`08.05`–`08.09`) — Rear-Compartment Physical Comedy & Blurred Distraction (`1920×1080` & `1366×768`)
With Jonas driving up front, both crew members work belted in the right-hand attendant seats (`X03`–`X07`). Interrupted cab arguments resume naturally on departure (`08.05`), accidental clipboard/shoulder collisions develop across multiple turns (`08.06`), and peak distraction beats (`08.07`–`08.08`) present **100% personal/conversational dialogue options** while independent clinical tools and the permanent left monitor remain live (`0` face or patient-cue obstruction at `1920×1080` and `1366×768`).

| `08.06` Multi-Turn Clipboard Collision (`1920×1080`, Liv View) | `08.07` All-Personal Blurred Distraction (`1366×768`, Michael View) |
|---|---|
| ![08.06 clipboard collision](./screenshots/v04_0806_phaseE_collision_1920.png) | ![08.07 blurred priorities 1366x768](./screenshots/v04_0807_phaseE_blurred_1366.png) |

---

### Phase F (`08.10`) — Interactive Hospital Handover & End-of-Shift Review (`1920×1080`)
Receiving Nurse `Schwester Katja` conducts a multi-question German/English handover shaped by what the crew actually asked, measured, and recorded (`Consult Corpuls chart` stays accessible throughout). Afterwards, players can inspect both the **Optional Clinical & Teamwork Debrief** (separating underlying case severity from avoidable omissions) and the ungraded **Optional Personal & Crew Highlights**.

| `08.10` Interactive Nurse Katja Handover (`1920×1080`) | End-of-Pilot Clinical Debrief & Personal Highlights (`1920×1080`) |
|---|---|
| ![08.10 interactive handover](./screenshots/v04_0810_phaseF_handover_1920.png) | ![End of pilot review and highlights](./screenshots/v04_review_debrief_highlights_1920.png) |

---

## 2. Representative Branching Conversation Transcripts

### Excerpt A — Extended Multi-Turn Cab Banter (`08.01`, Truce & Five-Minute Nice Challenge)
> - **Leitstelle**: RTW 92/02: Einsatz Sachsenhausen, Schweizer Straße 14, zweiter Stock. 46-jähriger Patient, Schwindel und Schwächegefühl, ansprechbar. *(“Unit 92/02: Call in Sachsenhausen, Schweizer Straße 14, 2nd floor. 46-year-old male, dizziness and weakness, responsive.”)*
> - **Michael**: Surely this ones actually normal for once.
> - **Liv**: Define normal.
> - **Michael**: A shift where u dont bully me every five seconds.
> - **Liv** *(auto)*: Impossible.
> - **Michael** *(auto)*: WOWWWW.
> - **Liv**: Fineee. Ill be nice for five minutes. Starting now.
> - **Michael**: 19:37. Im timing this. Say one nice thing right now to prove it.
> - **Liv**: Ur... hair looks slightly less ridiculous than usual today. There. Happy?
> - **Michael**: Watch out, its not even 10pm and ur nearly giving me compliments. Lets go meet Herr Lindner.

### Excerpt B — Distinct Alternate Cab Opener (`08.01`, Four-Pretzel Bakery German Callback)
> - **Michael**: Schwindel. Second floor. Didnt even need u to translate that one.
> - **Liv**: Last time u freestyled German u accidentally ordered four pretzels and apologised to a door.
> - **Michael** *(auto)*: IT WAS A GLASS DOOR.
> - **Liv** *(auto)*: GIHIHI.
> - **Michael**: U still ate two of those pretzels, zero complaints at the time.
> - **Liv**: Ten seconds in hes gonna switch to English out of pure sympathy, watch.

### Excerpt C — Interrupted Cab Argument (`08.01`) Automatically Resumed on Ambulance Departure (`08.05`)
> - **[08.01] Liv**: Excuse me, Im literally an angel to work with.
> - **[08.01] Michael**: Yea, pure angel — except when were revising immunoglobulins and u argue for forty minutes.
> - **[08.01] Liv**: Were NOT done with this conversation by the way. Pulling in right here.
> - *(Phases B, C, and D play out curbside and upstairs in Herr Lindner's flat...)*
> - **[08.05] Markus Lindner**: Danke Ihnen beiden... hier drin ist es wenigstens schön warm. *(“Thank you both... at least its nice and warm in here.”)*
> - **[08.05] Liv**: All strapped in. Now — before the street sign saved u earlier, u were admitting u look forward to our shifts.
> - **[08.05] Michael**: I mean... shifts with anyone else ARE considerably more boring.
> - **[08.05] Liv** *(auto)*: Oh?
> - **[08.05] Liv**: Careful, that almost sounded sincere and its nowhere near 10pm.

### Excerpt D — Blurred Distraction & Upside-Down Pen Catch (`08.07`)
> - **Liv**: Bet I could make u forget what ur doing.
> - **Michael**: Youre awfully confident for someone whos just as distracted as meee.
> - **Liv**: Bold accusation. Whats your evidence?
> - **Michael**: Evidence: uve been holding that pen upside down for two streets.
> - **Liv** *(auto)*: ...No I havent.
> - **Michael** *(auto)*: U literally just flipped it round.
> - **Liv** *(auto)*: SHUT UP.

---

## 3. Examples of State-Dependent Handover Outcomes (`08.10`)

1. **`excellent_detailed` (Attentive Workup + Multi-Point NIBP + On-Scene Protocol)**:
   - **Michael**: *"We took full history on scene: confirmed onset pattern, no allergies, intake/medication check logged (protocol note F1), plus physical check."*
   - **Liv**: *"Tracked him across 2 cuff cycles — 112/73 on baseline to 114/74 arriving (HR 83), lying flat kept his head much calmer."*
   - **Schwester Katja**: *"Sauber strukturiert, danke euch beiden. Unterschrift aufs Protokoll, dann seid ihr frei."* -> unlocks playful post-handover callback (`08.01` coffee debt or rematch tease).
2. **`uncertainty_honestly_acknowledged` (Distracted Transport Monitoring Gap)**:
   - **Liv**: *"We had 114/74 earlier, and then— wait. Michael, when DID we run the next cuff?"*
   - **Michael** *(auto)*: *"Uhhh... wasnt that before the tunnel?"* / **Liv** *(auto)*: *"Oh."* / **Michael** *(auto)*: *"Oh nooo."*
   - **Michael**: *"Katja — looking at the C3 timestamps, there was a gap between checks while he went quiet, and when we rechecked he'd drifted to 98/62. Our delay."*
3. **`significant_omissions` (Rushed Shortcut Without Baseline BP or Medication List)**:
   - **Schwester Katja**: *"Moment — so schnell kommst du mir nicht davon. Seit wann besteht der Schwindel, und nimmt er Medikamente?"*
   - **Liv**: *"Checking the C3 memory — we actually didnt complete a cuff pressure before rolling in, so he needs an immediate baseline on ur monitor."*
   - **Schwester Katja**: *"Danke für die Offenheit — aber ohne vollständige Basiswerte und Medikationsliste müssen wir das hier jetzt direkt selbst nachholen."* -> reflective crew debrief (`"Next call we lock baseline and meds before we even touch the stairs."`).
4. **`conflicting_accounts_clarified` (Attempted Fabrication Caught by Patient & Corpuls Memory)**:
   - **Michael**: *"Gradual evening dizziness, no medications or allergies of note."*
   - **Markus Lindner**: *"Ähm... danach hatten Sie mich vorhin eigentlich gar nicht gefragt..."* *(“Um... you didnt actually ask me about that earlier...”)*
   - **Schwester Katja**: *"Moment mal — im Corpuls-Speicher steht auch was anderes. Bitte nur übergeben, was ihr wirklich erhoben habt. Wir übernehmen ihn jetzt sofort."* -> sober accountability (`"Yea. No jokes on that one — lets sign off the transfer record and debrief properly."`).

---

## 4. Remaining Limitations

- **Clinical**: Physiological dynamics, schematic waveforms, and coded formulary options are fictional test placeholders — **not** clinically validated medical algorithms.
- **Cinematic**: Interior flat (`08.03`, `08.04`) and Notaufnahme (`08.10`) scenes use clearly marked temporary location cards; character expressions use static approved 4×3 portrait sheets; audio uses procedural Web Audio synthesis without character voices.
- **Scope**: Chapters `01`–`07` and `09`–`10` remain unexpanded pending the user's personal playtest approval of Chapter 8.
