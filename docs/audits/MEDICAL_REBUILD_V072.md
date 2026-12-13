# Medical task presentation rebuild — V0.7.2

13 December 2026. Implements the renderer, interaction-target and surrounding interface corrections identified in [the medical art audit](MEDICAL_ART_QUALITY_V072.md). This is scoped presentation and interaction work, without a story or clinical-engine rewrite.

Subsequent user art direction: final physical care will use [patient-inclusive artwork with anchored treatment overlays](../production/PATIENT_TREATMENT_ART.md). The rebuilt illustrations described here are fallbacks while those scene assets and registered overlay bindings are produced. The scene audit tracks that work separately.

All ten procedure types now use dedicated illustrated objects, shared object geometry and task-specific feedback. Scene text keeps its transparent scrims; buttons remain distinct flat controls. The patient, selected site, current task and prepared protocol remain above the scrolling work area. Vitals, findings, supplies, detailed settings and clinical actions remain available.

## Corrections by procedure

| Procedure | Implemented correction |
| --- | --- |
| ECG | Four different labelled destinations. Electrode and cable follow the drag; previously placed leads stay attached. |
| Finger sensor / cuff | Recognisable hand and closing clip, four actual cuff fastenings, hose connecting to the illustrated monitor port. |
| Examination | Matching head, chest, abdomen and hand targets; patient closeup replaces the unrelated equipment picture. Recorded findings stay readable. |
| Preparation / verification | Separate observation-plan and test-item views. Actual selected code and route on the label, four real label corners, and three field comparisons before independent partner confirmation. The server checks the current authoritative label. |
| Bleeding support | Different forearm, flank and lateral-chest views, non-graphic sites, and dressing/held input operating at the selected site. |
| Oxygen setup | Mask moves to the face; tubing and preset dial respond to the current step. |
| Cooperative movement | Distinct deployment, handles, catches, route locations, docking, unloading and receiving views. Unloading reverses direction. Receiving transfer keeps both trolleys fixed while the patient moves between them. Existing engine location and crew gates remain authoritative. |
| Positioning | Back and leg supports articulate with the patient. Sofa/floor/stretcher presentation follows the recorded location, without inventing a transfer. |
| Cleanup / restock | Different PPE, used supplies, clean uniform, surfaces and stock objects. Wiping clears marks. Restocking requires eight distinct items. |
| Rig inspection | Monitor controls, cylinder valve/gauge/restraint, PPE packs and eight fasteners align with the illustration. Clicking one object repeatedly cannot finish an eight-item check. |

Direct suction, ventilator, oxygen, chair and stretcher panels also have illustrated equipment faces, current state readouts and a labelled next action. Existing configuration remains under Device details, including suction levels, ventilator modes and the existing simulation rate/volume codes. These remain deliberate settings rather than invented clinical dexterity tasks.

M0 feedback no longer describes drawing or labelling a syringe. Internal action identifiers are retained for saved-state compatibility.

## Shared corrections

- Uniformly scaled 1000 × 600 art space and the matching inverse pointer transform replace distorted canvases.
- Versioned object geometry is shared by rendering and authoritative validation. Historic challenge tokens retain compatible completion paths.
- Per-token progress and completed checks survive ordinary panel re-renders. Readable errors persist; a successful object movement settles before recording.
- Held input uses elapsed time instead of capped frame increments, fixing slow progress under throttled rendering. Pause, connection, driver, supply and clinical eligibility gates remain.
- Object controls are at least 44 pixels. Short landscape screens retain a usable illustration area and scroll supplementary instructions. Old mobile CSS specificity conflicts were corrected.
- Bag retrieval and a single next action stay at the bottom; multiple clinical choices remain accessible in the task area. Dialogue and translations remain accessible.
- Partner label verification has a second hold control directly after its checkboxes and a release cue, avoiding a phone scroll back to the illustration.

## Verification

| Check | Result and scope |
| --- | --- |
| Full regression suite | **103/103 passed**, including HTTP/SSE two-player sync, full-shift routes, receiving/alternative outcomes, saved challenges and label checks. |
| Final focused checks | **18/18 passed** after the final feedback wording correction. |
| Content validation | 75 anchors, 115 catalogue IDs and 864 clinical/handover permutations pass. |
| Source integrity | **115/115 reference hashes verified** in a read-only dry run. |
| Dialogue traversal | **288/288 complete runs**, all 75 anchors and 1,049 options covered by natural/fixture methods, no unplayed options or traversal failures. This is engine evidence, not 288 manual browser playthroughs. |
| Art review | **59 stage/selection variants**, ten procedures, three fictional protocol types and three dressing sites. [Inventory](MEDICAL_REBUILD_VARIANTS.csv). |
| Final responsive matrix | **110 checks**, ten types × eleven viewports. No recorded horizontal overflow, clipped control text, gradient buttons or overlapping object controls. [Measurements](MEDICAL_REBUILD_LAYOUTS.csv). |
| Additional screens | All ten introductions at phone/PC sizes, ten final active phone views and all five direct device panels at phone/PC sizes. |
| Live browser input | Both roles connected. Mouse electrode drag, sensor steady hold, ordered controls, cuff keyboard sequence, eight distinct fasteners and independent label comparison/hold successfully recorded. Device power and ventilator mode changes updated state. Ordinary examination controls worked for evening_a, evening_b and evening_c. |
| Production inventories | Media and production manifests pass their check modes. |

Viewport sizes: 320 × 568, 390 × 844, 640 × 360, 844 × 390, 768 × 1024, 1024 × 768, 1280 × 720, 1366 × 768, 1920 × 1080, 2560 × 1080 and 960 × 540.

Screenshots use isolated paused checkpoints for stable art inspection; live tests are separate. Layout measurements do not establish artistic quality by themselves. Chromium was tested; physical phones, Safari and Firefox remain untested. This turn did not repeat a full manual 75-scene traversal.

## Actual game views

Desktop: [ECG](screenshots/medical-rebuilt/visual-02-1366.jpg), [sensor](screenshots/medical-rebuilt/visual-05-1366.jpg), [examination](screenshots/medical-rebuilt/visual-08-1366.jpg), [label check](screenshots/medical-rebuilt/visual-54-1366.jpg), [dressing](screenshots/medical-rebuilt/visual-20-1366.jpg), [oxygen](screenshots/medical-rebuilt/visual-22-1366.jpg), [receiving transfer](screenshots/medical-rebuilt/visual-35-1366.jpg), [restock](screenshots/medical-rebuilt/visual-43-1366.jpg), [rig check](screenshots/medical-rebuilt/visual-46-1366.jpg), [positioning](screenshots/medical-rebuilt/visual-51-1366.jpg).

Phone: [ECG](screenshots/medical-rebuilt/visual-02-390-final.jpg), [sensor](screenshots/medical-rebuilt/visual-05-390-final.jpg), [examination](screenshots/medical-rebuilt/visual-08-390-final.jpg), [label check](screenshots/medical-rebuilt/visual-54-390-final.jpg), [dressing](screenshots/medical-rebuilt/visual-20-390-final.jpg), [oxygen](screenshots/medical-rebuilt/visual-22-390-final.jpg), [receiving transfer](screenshots/medical-rebuilt/visual-35-390-final.jpg), [restock](screenshots/medical-rebuilt/visual-43-390-final.jpg), [rig check](screenshots/medical-rebuilt/visual-46-390-final.jpg), [positioning](screenshots/medical-rebuilt/visual-51-390-final.jpg).

Complete artwork sheets: [1](screenshots/medical-rebuilt/contact-final-1.jpg), [2](screenshots/medical-rebuilt/contact-final-2.jpg), [3](screenshots/medical-rebuilt/contact-final-3.jpg), [4](screenshots/medical-rebuilt/contact-final-4.jpg), [5](screenshots/medical-rebuilt/contact-final-5.jpg), [6](screenshots/medical-rebuilt/contact-final-6.jpg), [7](screenshots/medical-rebuilt/contact-final-7.jpg), [8](screenshots/medical-rebuilt/contact-final-8.jpg). These are captures of the real renderer, not concept mockups.

## Production limits

The dedicated Canvas illustrations are an implemented interactive presentation layer. They remain stylised procedure illustrations, not final character-matched cinematic treatment footage. Full-motion production remains outstanding: **48 scenes have assigned stills, 27 lack assigned scene images, and no scene videos are installed**. Procedural illustrations do not count as finished scene media. No paid media, paid service or public deployment was used.

The clinical model and codes remain fictional and unvalidated. No new death-recognition, resuscitation or transport rules were introduced. Scene IDs, locations, records, private options, checkpoints and the reference library are preserved. Original exclusions **45 and 46** remain untouched.

A current local preview runs at [127.0.0.1:4194](http://127.0.0.1:4194), with a separate save file. Existing game servers and historical saves were not replaced.
