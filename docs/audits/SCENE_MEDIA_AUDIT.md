# Complete scene media inventory

Generated from the same scene selection helpers used by the renderer. Reproduce with `node scripts/audit-media.mjs`; verify with `--check`.

All **75 scenes** checked against the actual served reference / preview files: **48 have an assigned image file; 27 have no assigned image file; 0 have a playable scene video**. These are reference placeholders, not final approved scene art. Canvas staging is counted separately and is not an image or video asset.

Missing image files: **03.02, 03.03, 03.04, 03.05, 03.06, 03.07, 03.10, 06.02, 06.03, 06.04, 06.05, 06.06, 06.07, 06.08, 06.09, 06.10, 06.11, 06.15, 06.16, 07.02, 07.05, 08.03, 08.04, 08.10, 10.01, 10.02, 10.03**.

## Patient artwork and direct treatment overlays

The production target for every patient treatment is **patient-inclusive scene artwork with interactions anchored to the patient or visible equipment**. ECG zones, examination areas, dressing sites and support handles belong on that artwork, with only the active step's prompts and a small contextual tool tray. Records, reference and settings are secondary interfaces.

**32 scene anchors** need conditional patient treatment / movement art coverage, based on the engine's case-start and case-end markers. This is not a count of unique images, nor permission to offer every procedure in every scene. Existing location, role, task eligibility and outcome gates determine the active view; receiving transfer and alternative closure require their own compatible states. An assigned reference still does **not** establish that approved treatment art or overlay binding exists. Both remain planned for these anchors.

Use the [production specification](../production/PATIENT_TREATMENT_ART.md) and [per-scene / per-procedure plan](../production/patient-treatment-art-plan.json) when commissioning or generating these assets. Patient identity, pose, clothing, treatment access, camera, safe crops, landmark coordinates and before / working / after layers must be specified together. Existing Canvas illustrations are temporary fallbacks. Moving footage needs a stable camera or tracked anchors so interactive zones stay attached to the patient.

Currently staged rather than displaying a still in the base route: **03.02, 03.03, 03.04, 03.05, 03.06, 03.07, 03.10, 06.02, 06.03, 06.04, 06.05, 06.06, 06.07, 06.08, 06.09, 06.10, 06.11, 06.15, 06.16, 06.17, 07.02, 07.05, 08.03, 08.04, 08.10, 10.01, 10.02, 10.03**. Some have a reference file assigned, but staging replaces it to avoid incompatible expressions or locations. Receiving, unstable and loss routes can also override base artwork. `B08` is used at the ambulance rear after actual movement; `01.05` uses cab reference `B09`.

| Scene | Location / scene | Image file? | Assigned reference | Base display | Video file? | Patient art + overlay binding |
| --- | --- | --- | --- | --- | --- | --- |
| 01.01 | DRK Rettungswache Frankfurt · Vehicle Bay | Yes | E01 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 01.02 | DRK Rettungswache · Bay 2 (F-RK 9202) | Yes | E02 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 01.03 | DRK Rettungswache Frankfurt · Bay 2 | Yes | F02 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 01.04 | F-RK 9202 · Sliding Side Door | Yes | F04 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 01.05 | F-RK 9202 · Front Cab & MDT | Yes | B09 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 02.01 | F-RK 9202 · Rear Compartment (Station) | Yes | C01 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 02.02 | F-RK 9202 · Monitor Lead Check | Yes | E10 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 02.03 | F-RK 9202 · PAX Bags & Consumables | Yes | E05 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 02.04 | F-RK 9202 · Rear Bench | Yes | E10 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 02.05 | F-RK 9202 · PPE & Glove Dispenser | Yes | E06 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 02.06 | F-RK 9202 · Front Cab (Bay Apron) | Yes | B01 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 02.07 | Leitstelle Frankfurt 112 → F-RK 9202 MDT | Yes | D01 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 03.01 | F-RK 9202 · En Route to Bockenheim | Yes | A01 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 03.02 | Leipziger Straße 18 · Entrance & Stairwell | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 03.03 | Weber Flat · 1. OG Hallway | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 03.04 | Weber Flat · Baseline Observations | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 03.05 | Weber Flat · Focused History | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 03.06 | Weber Flat · Rapport & Reassessment | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 03.07 | Weber Flat · Transport & Monitoring Plan | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 03.08 | F-RK 9202 · Rear Ramp & Stretcher Transfer | Yes | E07 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 03.09 | F-RK 9202 · Rear Compartment (Transport) | Yes | E09 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 03.10 | Agaplesion Markus Krankenhaus · ZNA Handover | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 04.01 | Markus Krankenhaus · Ambulance Bay | Yes | F05 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 04.02 | F-RK 9202 · Stretcher Wipe-Down | Yes | E11 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 04.03 | F-RK 9202 · Quick Crew Debrief | Yes | E10 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 04.04 | F-RK 9202 · Role Coordination | Yes | E10 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 04.05 | F-RK 9202 · Status 1 Free on Radio | Yes | E12 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 05.01 | F-RK 9202 · Parked by the Main Embankment | Yes | E12 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 05.02 | F-RK 9202 · Rear Bench (Parked) | Yes | E14 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 05.03 | F-RK 9202 · Rear Compartment (Break) | Yes | E14 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 05.04 | F-RK 9202 · Parked Embankment | Yes | F08 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 05.05 | F-RK 9202 · Rear Bench | Yes | E14 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 05.06 | F-RK 9202 · Rear Aisle (Parked) | Yes | E12 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 05.07 | F-RK 9202 · Open Side Door | Yes | E14 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 05.08 | Mutual decision | Yes | E12 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 05.09 | Leitstelle Frankfurt 112 → F-RK 9202 Priority Alarm | Yes | D03 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 06.01 | F-RK 9202 · Priority 1 Response | Yes | A01 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 06.02 | Taunusstraße Courtyard · Police Perimeter | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.03 | Courtyard Archway · Casualty Contact | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.04 | Courtyard · Haemorrhage Control | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.05 | Courtyard · Parallel Crew Tasks | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.06 | Courtyard · Corpuls C3 Baseline | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.07 | Courtyard · Acute Deterioration | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.08 | Courtyard · Secondary Complication | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.09 | Courtyard · Supporting Resource Status | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.10 | Courtyard · Trauma Packaging | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.11 | Courtyard Archway · Coordinated Transfer | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.12 | F-RK 9202 · Rear Doors | Yes | E08 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 06.13 | F-RK 9202 · En Route to Uniklinik | Yes | E10 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 06.14 | F-RK 9202 · Critical Transport | Yes | E09 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 06.15 | Uniklinik Frankfurt · Ambulance approach | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.16 | Uniklinik Frankfurt · Schockraum 1 | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 06.17 | Uniklinik Frankfurt · Outside the Ambulance Bay | Yes | F05 | Original canvas staging (temporary) | No | No active incident patient requirement |
| 07.01 | F-RK 9202 · Washdown & Restock Bay | Yes | E11 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 07.02 | F-RK 9202 · Rear Step (Evening) | **No** | None | Original canvas staging (temporary) | No | No active incident patient requirement |
| 07.03 | F-RK 9202 · Rear Compartment | Yes | E10 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 07.04 | Mutual decision | Yes | E12 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 07.05 | F-RK 9202 · Back in Service (Evening) | **No** | None | Original canvas staging (temporary) | No | No active incident patient requirement |
| 08.01 | F-RK 9202 · Front Cab (En Route) | Yes | D05 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 08.02 | Schweizer Straße 14 · Curbside & Altbau Gate | Yes | D07 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 08.03 | Schweizer Straße 14 · Herr Lindner’s Flat (2. OG) | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 08.04 | Herr Lindner’s Flat · Clinical Plan & Stairwell Prep | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 08.05 | F-RK 9202 · Patient Compartment (Departing) | Yes | X03 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 08.06 | F-RK 9202 · Patient Compartment (Schaumainkai) | Yes | X04 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 08.07 | F-RK 9202 · Patient Compartment (Theatertunnel Approach) | Yes | X05 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 08.08 | F-RK 9202 · Patient Compartment (Theodor-Stern-Kai) | Yes | X06 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 08.09 | F-RK 9202 · Notaufnahme Approach Ramp | Yes | X07 | Approved reference still (placeholder) | No | **Planned — conditional treatment / movement coverage** |
| 08.10 | Universitätsklinikum · Notaufnahme Triage & Bay 2 | **No** | None | Original canvas staging (temporary) | No | **Planned — conditional treatment / movement coverage** |
| 09.01 | DRK Rettungswache Frankfurt · Bay 2 (21:10) | Yes | E01 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 09.02 | F-RK 9202 · Rear Step (End of Shift) | Yes | E10 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 09.03 | DRK Rettungswache · Locker Hallway | Yes | E12 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 09.04 | Mutual decision | Yes | E01 | Approved reference still (placeholder) | No | No active incident patient requirement |
| 10.01 | DRK Rettungswache · Upstairs Crew Room | **No** | None | Original canvas staging (temporary) | No | No active incident patient requirement |
| 10.02 | Mutual decision | **No** | None | Original canvas staging (temporary) | No | No active incident patient requirement |
| 10.03 | Frankfurt · End of Shift | **No** | None | Original canvas staging (temporary) | No | No active incident patient requirement |

The [CSV](SCENE_MEDIA_INVENTORY.csv) includes paths and conditional notes. The [full-motion plan](../production/full-motion-coverage.json) contains **526 event slots** covering all scene entries, loops and exits, each procedure step (ready / working / success / retry), timed actions, device changes, all three incident routes and start-to-finish game flow. Slots may reuse compatible footage; they are not a promise of 526 unique videos. No videos were generated, purchased or deployed. Task-event playback integration remains pending reviewed footage. Preserve overlays and responsive controls while footage plays; never make a clinical effect depend on video completion.
