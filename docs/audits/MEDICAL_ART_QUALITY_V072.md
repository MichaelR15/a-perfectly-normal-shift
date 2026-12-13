# Medical minigame visual quality audit

Implementation follow-up, 13 December 2026: [Medical presentation rebuild, checks and remaining production limits](MEDICAL_REBUILD_V072.md). The findings below describe the historical baseline.

12 December 2026 · Reviewed gameplay code `b250c18`, audit baseline `96b1d60` · Read-only review of game code.

**Verdict: all ten procedure games remain below the visual standard needed for this cinematic game.** They need substantial, task-specific visual and interaction work. The earlier polish checks established layout and control behaviour; they did not justify treating the minigames as visually finished. That distinction should have been clearer.

Most of the questionable drawings are **Canvas primitives**, not SVG files. Their simplicity, incorrect visual targeting and responsive distortion are the problems. Properly designed vector art could work well. Merely changing the image format would not resolve these findings.

## What was inspected

- All ten procedure types, before and during their first interaction, at **390×844 and 1366×768**: **40 in-game captures**. All visible reference images loaded successfully in these captures.
- **51 visual variants** in 13 contact sheets, rendering the unchanged `taskPresentation`, `drawTaskObject` and `mountInteraction` code. These comprise 47 authored motor-step variants plus four additional bleeding-site renderings, covering forearm, flank and chest for both bleeding stages. [Every variant and finding](MEDICAL_ART_VARIANTS.csv).
- Five measured examination-canvas sizes, including phone portrait, phone landscape and short desktop. [Measurements](MEDICAL_ART_GEOMETRY.csv).
- Fresh phone views of suction, ventilator, oxygen and stair-chair panels.
- Source mapping of task art, targets, animation, instructions, reference-image selection and completion feedback.

The contact sheets are isolated, frozen inspections of the real renderer, not recordings of 51 completed procedures. Full game captures use isolated paused fixtures. This review did not replay every clinical branch or all 75 scenes again; its scope is medical task art, its surrounding interface and its fit with the established cinematic direction. [In-game capture checklist](MEDICAL_ART_GAME_VIEWS.csv).

## Every procedure

| Procedure | What is currently crude, misleading or broken visually | Work needed | Verdict |
| --- | --- | --- | --- |
| **ECG lead placement** | The four steps show the same tiny stick figure, cable outline and drop target. RA/LA/RL/LL change the text rather than the destination. The moving item is a dot; completed electrodes/cable routing are not built up on the body in this view. | A readable stylised patient closeup, distinct game-defined regions, actual draggable electrodes, attached cable states and visible signal/connection feedback. | Substantial rebuild. |
| **SpO₂, cuff and hose** | Finger/clip are overlapping rounded blocks. Cuff tracing points extend beyond the cuff. The hose target sits over the drawn monitor display rather than an illustrated matching port. | Three purposeful closeups with identifiable objects; clip placement, cuff fastening and hose connection should visibly change those objects. | Substantial rebuild. |
| **Physical assessment** | The highlighted region moves, but every examination uses the same central steady-hand target. Head and extremity checks therefore happen over the torso. The body is a stick figure; results are conveyed in text rather than visible patient responses. The introduction shows an immobilisation-equipment picture instead of the patient. | Distinct body-region interactions and patient reactions in the established art style; clear fictional findings, with relevant target geometry. | Substantial rebuild; high priority. |
| **Treatment preparation and verification** | A primitive syringe and generic hold bar repeat for preparation and authorisation. The label's alleged four corners are four points across a horizontal line. Verification draws two empty readiness boxes. The item does not show its actual selected code/route as a readable label. Even the M0 observation-only fixture draws a syringe. | Protocol-appropriate objects, visibly changing preparation, a readable prepared label, actual label comparison and separate partner confirmation. Keep fictional codes and current authority rules. | Substantial rebuild; high priority. |
| **Bleeding control** | Forearm, flank and chest all draw the same rounded capsule and rectangular dressing. There is no identifiable wound location. Securing the dressing drags a dot toward a target away from the central dressing, using connector/socket wording. | Non-graphic, site-specific patient views, appropriate illustrated materials, contact areas aligned with controls, and visible application/securement. | Substantial rebuild; high priority. |
| **Oxygen setup** | A bottle outline, hose and oval stand in for the system. Mask connection moves a dot. Preset activation uses a steady target floating in otherwise empty space, without an illustrated control being adjusted. | Recognisable patient/device framing, clear connector alignment, a physical preset control and visible connection/activity states. | Substantial rebuild. |
| **Cooperative patient movement** | An empty, stationary stretcher diagram is reused for deployment, securing, travel, docking, unloading and transfer. Route names change while geometry barely changes. Four fastening points do not align with four illustrated catches. Partner readiness is two generic boxes. Receiving transfer shows no receiving trolley, staff or patient transfer. | Distinct patient-and-crew sequences for each location, recognisable handles/catches, direction and clearances, coordinated motion, and an actual visible transfer. Preserve authoritative location transitions. | Substantial rebuild; high cinematic priority. |
| **Decontamination and restock** | Removing PPE, changing clothes, disposal and cleaning different objects use the same dirty rectangle and wipe points. The prompt can tell a player to wipe while the selected action is changing clothing. Wiping does not erase the drawn dirt. Restock/PPE replacement uses eight empty boxes and repeated input. | Task-specific kit, clothing, bin and stock objects; visible dirt clearing, appropriate physical actions and recognisable stock placement. | Substantial rebuild. |
| **Rig readiness checks** | Generic four-point sequences float outside the monitor. The cylinder gauge has a static needle; PPE is four empty boxes. Eight fastener inputs can be entered anywhere on the canvas rather than on eight distinct latches. | Readable illustrated battery/status display, usable gauge and bag fasteners, actual stock objects and meaningful completion feedback. | Substantial rebuild. |
| **Patient positioning** | The patient is a circle and thick bent line on a stretcher. The partly upright option adds another diagonal bar without clearly raising the patient's upper body. Dragging moves a marker rather than the patient/support. All three choices use the same destination. | An articulated patient/support in the established style, clear before/during/after poses, constrained object movement and visible assistance. | Substantial rebuild; high priority. |

**Would proper effort make each one look better? Yes, all ten.** The improvement needs both designed artwork and controls that operate the depicted object. A more detailed decorative drawing behind the same unrelated dots would leave a major part of the problem intact.

## Concrete rendering and interaction defects

### 1. Canvas distortion on constrained screens

The source is **1200×400 (3:1)**. Width and forced minimum/maximum heights stretch it unequally. These are measured CSS boxes, including their border:

| Game frame | Displayed canvas | Vertical scale relative to horizontal | Visible result |
| --- | --- | --- | --- |
| 320×568 | 264×110 | 1.25 | Approximately 25% vertically stretched. |
| 390×844 | 334×145 | 1.30 | Approximately 30% vertically stretched. |
| 844×390 | 684×110 | 0.48 | Approximately 52% vertically flattened. |
| 960×540 | 684×110 | 0.48 | Approximately 52% vertically flattened. |
| 1366×768 | 684×228 | 1.00 | Undistorted 3:1 display. |

This is an actual rendering defect, beyond an artistic judgement. The preceding layout checks tested whether the canvas fitted its container, not whether shapes retained their proportions. They missed this issue. A proper correction must preserve geometry while keeping pointer coordinates, accessible targets and usable work space consistent.

### 2. Controls are detached from the artwork

The [interaction renderer](../../public/task_interaction.js) uses a shared drag destination at normalized **(0.8, 0.5)**, a central moving hold target, four generic trace/sequence points and eight counted presses. The [object renderer](../../public/task_visuals.js) draws the equipment separately. Most objects do not animate with the interaction's progress; the marker/bar changes while the object stays still. Cleanup/restock and bag-check fill changes provide limited exceptions.

Examples confirmed in the rendered sheets:

- All ECG destinations are identical despite different lead names.
- Assessment highlights and steady-hand targets refer to different regions.
- A dressing's drag destination misses the dressing.
- Label points are not at the corners described in the instruction.
- Equipment checks use points in empty space.
- A repeated-input task counts clicks anywhere, despite wording about eight marked clips.

These controls can complete their programmed checks. Their visual meaning does not convincingly represent the named task. Task-specific geometry and shared interaction definitions need to agree with the authoritative validation.

### 3. The task context can disappear during the interaction

The active layout removes the guide title/detail and hides the reference figure; full material remains under Task details. On a phone, automatic canvas scrolling can also hide the object title/instruction. For bleeding, the active headline becomes Bleeding control/Dressing support rather than retaining Left Forearm Wound. For preparation/verification, the selected item/amount-code/route is not carried as a readable on-object label. The task's subject should remain visible alongside its input instruction.

### 4. Reference pictures are often the wrong content for the step

The pre-interaction image is selected by procedure type, not by the current action. Examples:

- Examination and bleeding use `C11`, a trauma/immobilisation equipment view inside the ambulance.
- Sensor fitting and ECG use the same portable-monitor equipment picture.
- Preparation uses a PAX backpack image rather than the selected prepared item.
- Positioning shows an empty stretcher instead of a patient's posture.

The files loaded correctly. These pictures do not illustrate the task being performed. Repeated guide captions and large reference pictures also push primary actions down the phone scroll area: the ECG bag-retrieval control and some positioning/examination choices are below the initial view. They remain accessible by scrolling, but the layout gives the unrelated picture too much prominence.

### 5. Cleanup and device presentation still expose the prototype

Cleanup lists machine-like labels such as `michael ppe`, `corpuls c3` and `vehicle surfaces` in dense small status text. The selected device panel retains a generic Equipment heading and a second device heading/return path. Suction, ventilator and stair-chair views can be largely empty apart from a button and collapsed Device details. They do not yet provide a convincing equipment face or physical interaction.

## Other medical interfaces

| Interface | Assessment |
| --- | --- |
| **Corpuls readings, pressure cycle and traces** | A stronger part of the interface: live values and progress have an actual purpose. Keep this foundation. The schematic traces and trend graphics are appropriate information displays; they are not the crude object-minigame artwork described above. Clinical fidelity is still unvalidated. |
| **ACCUVAC suction** | A configuration/button panel, with no dedicated object-based suction game. Needs recognisable device presentation and state feedback. |
| **MEDUMAT ventilator** | A configuration/button panel, with no dedicated object-based ventilator game. The fresh initial view is mostly empty. |
| **Direct oxygen controls** | Buttons/presets remain; its separate setup game has the defects listed above. |
| **Stair chair** | Deployment and independent crew confirmations are buttons. No bespoke physical carry/seat/strap animation is present. |
| **Stretcher controls** | The physical workflow and location states remain useful. Their shared movement game does not yet depict those operations convincingly. |
| **History, enquiries, chart and handover** | These are primarily choices/records, not physical minigames. They need readable relevant information and responsive dialogue; adding unrelated dexterity tests would not improve them. |

## Recommended production order

1. **Correct proportions and object/target agreement first.** Retain the existing scene IDs, server authority, outcomes, patient locations, procedure state and keyboard alternatives.
2. **Build one strong Chapter 8 task as a visual pilot**, preferably ECG/sensor setup: patient/equipment closeup in the established style; directly manipulable objects; clear states; appropriate pointer/hold/keyboard actions; readable task context on phone and PC. Verify ordinary and constrained windows before copying its visual approach.
3. **Rework assessment, positioning, preparation and movement**, with real visual differences between steps. Keep the patient's pose/location and the partner's contribution evident. For verification, display the prepared item being checked.
4. **Rework trauma and reset tasks with their own objects**, avoiding the repeated generic rectangle. Non-graphic wound/site differences and current fictional scenario rules remain.
5. **Integrate action footage/animation with the interactive layer** when approved media exists. A video of treatment alone would not supply the object interaction. Preserve player input and authoritative completion; link visible feedback to what the game actually records.

This is task presentation work, not a general engine rewrite. No gameplay code, medical rules or reference assets were changed for this audit. Original exclusions 45/46 remain untouched. No media was generated or purchased.

## Evidence and limits

- All **51 variants** were visually reviewed in the 13 contact sheets below. The standalone gallery imports the real renderers and preserves their canvas aspect ratio; it does not substitute new artwork. Actual in-game distortion was measured separately.
- All ten introductions were visually reviewed on phone; the actual game was captured before/during every type on both phone and PC. Direct device views and selected full-screen examples were reviewed too.
- The screenshots use paused fixtures so the state stays fixed. They are artwork evidence, not new medical validation, physical touch-device testing or proof of every procedure's clinical correctness.
- `node scripts/validate.mjs` passes; `npm test` passes **98/98** on the unchanged gameplay code. Passing engine tests do not establish visual quality.

Contact sheets: [ECG](screenshots/medical-art/gallery-01.jpg), [sensors/head](screenshots/medical-art/gallery-02.jpg), [assessment/preparation](screenshots/medical-art/gallery-03.jpg), [preparation/forearm](screenshots/medical-art/gallery-04.jpg), [bleeding sites](screenshots/medical-art/gallery-05.jpg), [dressing/oxygen/deployment](screenshots/medical-art/gallery-06.jpg), [crew/securement/routes](screenshots/medical-art/gallery-07.jpg), [routes/docking](screenshots/medical-art/gallery-08.jpg), [unloading/transfer/PPE](screenshots/medical-art/gallery-09.jpg), [cleanup](screenshots/medical-art/gallery-10.jpg), [clothing/restock/readiness](screenshots/medical-art/gallery-11.jpg), [rig checks](screenshots/medical-art/gallery-12.jpg), [all positions](screenshots/medical-art/gallery-13.jpg).

### Sensor and examination examples

![Actual task artwork: sensors and head assessment](screenshots/medical-art/gallery-02.jpg)

### Short desktop distortion

![Examination artwork flattened in a 960 by 540 game window](screenshots/medical-art/assessment-960x540.jpg)

### Misleading examination reference picture

![Examination introduction uses an immobilisation equipment picture](screenshots/medical-art/idle-physical_assessment-1366.jpg)
