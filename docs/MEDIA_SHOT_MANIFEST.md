# V0.7.2 visual production manifest

Run `node scripts/production-manifests.mjs` to regenerate this page and the seven JSON manifests. Run with `--check` to check tracked output against source.

| Production count | Value |
| --- | ---: |
| `sceneCount` | 75 |
| `mainScenes` | 72 |
| `sequentialScenes` | 71 |
| `mutualDecisions` | 4 |
| `runtimeRouteConversationVariants` | 29 |
| `nodes` | 468 |
| `choices` | 1049 |
| `conditionalBranches` | 191 |
| `automaticReactions` | 128 |
| `distinctSubjects` | 242 |
| `explicitCrossChapterCallbacks` | 6 |
| `caseVariants` | 10 |
| `procedures` | 10 |
| `canonicalReferences` | 115 |
| `existingReusableReferences` | 36 |
| `essentialImages` | 107 |
| `optionalImages` | 8 |
| `videoSequences` | 48 |
| `essentialVideoSequences` | 20 |
| `proposedUniqueFootageSeconds` | 298 |
| `scenePlateReuseAssignments` | 18 |
| `footageReuseAcrossScenes` | 20 |

Node and choice counts include deterministic route conversations. Mutual decisions are counted separately. Reaction count is authored choice-triggered reaction lines. Explicit cross-chapter callbacks count matching earlier-chapter memory setters and later checks for jokes, subjects, challenges, promises and mistakes. Proposed footage is the sum of unique video groups, before looping or reuse.

## Handover files

- [Image requirements and scene audit](production/image-requirements.json)
- [Video requirements](production/video-requirements.json)
- [Asset dependencies](production/asset-dependencies.json)
- [Canonical reference mapping](production/canonical-reference-mapping.json)
- [Existing asset reuse](production/existing-asset-reuse.json)
- [Procedure-to-media mapping](production/procedure-to-media.json)
- [Clinical validation status](production/clinical-validation-status.json)

## Scene coverage

| Scene | Environment | Production image | Base runtime fallback |
| --- | --- | --- | --- |
| 01.01 | DRK Rettungswache Frankfurt · Vehicle Bay | `IMG-SCENE-01.01` | E01 |
| 01.02 | DRK Rettungswache · Bay 2 (F-RK 9202) | `IMG-SCENE-01.02` | E02 |
| 01.03 | DRK Rettungswache Frankfurt · Bay 2 | `IMG-SCENE-01.03` | F02 |
| 01.04 | F-RK 9202 · Sliding Side Door | `IMG-SCENE-01.04` | F04 |
| 01.05 | F-RK 9202 · Front Cab & MDT | `IMG-SCENE-01.05` | E04 |
| 02.01 | F-RK 9202 · Rear Compartment (Station) | `IMG-SCENE-02.01` | C01 |
| 02.02 | F-RK 9202 · Monitor Lead Check | `IMG-SCENE-02.01` | E10 |
| 02.03 | F-RK 9202 · PAX Bags & Consumables | `IMG-SCENE-02.03` | E05 |
| 02.04 | F-RK 9202 · Rear Bench | `IMG-SCENE-02.03` | E10 |
| 02.05 | F-RK 9202 · PPE & Glove Dispenser | `IMG-SCENE-02.05` | E06 |
| 02.06 | F-RK 9202 · Front Cab (Bay Apron) | `IMG-SCENE-02.06` | B01 |
| 02.07 | Leitstelle Frankfurt 112 → F-RK 9202 MDT | `IMG-SCENE-02.07` | D01 |
| 03.01 | F-RK 9202 · En Route to Bockenheim | `IMG-SCENE-03.01` | A01 |
| 03.02 | Leipziger Straße 18 · Entrance & Stairwell | `IMG-SCENE-03.02` | Neutral staging |
| 03.03 | Weber Flat · 1. OG Hallway | `IMG-SCENE-03.03` | Neutral staging |
| 03.04 | Weber Flat · Baseline Observations | `IMG-SCENE-03.04` | Neutral staging |
| 03.05 | Weber Flat · Focused History | `IMG-SCENE-03.04` | Neutral staging |
| 03.06 | Weber Flat · Rapport & Reassessment | `IMG-SCENE-03.04` | Neutral staging |
| 03.07 | Weber Flat · Transport & Monitoring Plan | `IMG-SCENE-03.04` | Neutral staging |
| 03.08 | F-RK 9202 · Rear Ramp & Stretcher Transfer | `IMG-SCENE-03.08` | E07 |
| 03.09 | F-RK 9202 · Rear Compartment (Transport) | `IMG-SCENE-03.09` | E09 |
| 03.10 | Agaplesion Markus Krankenhaus · ZNA Handover | `IMG-SCENE-03.10` | Neutral staging |
| 04.01 | Markus Krankenhaus · Ambulance Bay | `IMG-SCENE-04.01` | F05 |
| 04.02 | F-RK 9202 · Stretcher Wipe-Down | `IMG-SCENE-04.02` | E11 |
| 04.03 | F-RK 9202 · Quick Crew Debrief | `IMG-SCENE-04.03` | E10 |
| 04.04 | F-RK 9202 · Role Coordination | `IMG-SCENE-04.03` | E10 |
| 04.05 | F-RK 9202 · Status 1 Free on Radio | `IMG-SCENE-04.05` | E12 |
| 05.01 | F-RK 9202 · Parked by the Main Embankment | `IMG-SCENE-05.01` | E12 |
| 05.02 | F-RK 9202 · Rear Bench (Parked) | `IMG-SCENE-05.02` | E14 |
| 05.03 | F-RK 9202 · Rear Compartment (Break) | `IMG-SCENE-05.02` | E14 |
| 05.04 | F-RK 9202 · Parked Embankment | `IMG-SCENE-05.04` | F08 |
| 05.05 | F-RK 9202 · Rear Bench | `IMG-SCENE-05.05` | E14 |
| 05.06 | F-RK 9202 · Rear Aisle (Parked) | `IMG-SCENE-05.06` | E12 |
| 05.07 | F-RK 9202 · Open Side Door | `IMG-SCENE-05.04` | E14 |
| 05.08 | Rear compartment at parked break/support staging | `IMG-SCENE-05.04` | E12 |
| 05.09 | Leitstelle Frankfurt 112 → F-RK 9202 Priority Alarm | `IMG-SCENE-05.09` | D03 |
| 06.01 | F-RK 9202 · Priority 1 Response | `IMG-SCENE-06.01` | A01 |
| 06.02 | Taunusstraße Courtyard · Police Perimeter | `IMG-SCENE-06.02` | Neutral staging |
| 06.03 | Courtyard Archway · Casualty Contact | `IMG-SCENE-06.03` | Neutral staging |
| 06.04 | Courtyard · Haemorrhage Control | `IMG-SCENE-06.03` | Neutral staging |
| 06.05 | Courtyard · Parallel Crew Tasks | `IMG-SCENE-06.03` | Neutral staging |
| 06.06 | Courtyard · Corpuls C3 Baseline | `IMG-SCENE-06.03` | Neutral staging |
| 06.07 | Courtyard · Acute Deterioration | `IMG-SCENE-06.03` | Neutral staging |
| 06.08 | Courtyard · Secondary Complication | `IMG-SCENE-06.03` | Neutral staging |
| 06.09 | Courtyard · Supporting Resource Status | `IMG-SCENE-06.09` | Neutral staging |
| 06.10 | Courtyard · Trauma Packaging | `IMG-SCENE-06.09` | Neutral staging |
| 06.11 | Courtyard Archway · Coordinated Transfer | `IMG-SCENE-06.11` | Neutral staging |
| 06.12 | F-RK 9202 · Rear Doors | `IMG-SCENE-06.12` | E08 |
| 06.13 | F-RK 9202 · En Route to Uniklinik | `IMG-SCENE-06.13` | E10 |
| 06.14 | F-RK 9202 · Critical Transport | `IMG-SCENE-06.14` | E09 |
| 06.15 | Uniklinik Frankfurt · Ambulance approach | `IMG-SCENE-06.15` | Neutral staging |
| 06.16 | Uniklinik Frankfurt · Schockraum 1 | `IMG-SCENE-06.16` | Neutral staging |
| 06.17 | Uniklinik Frankfurt · Outside the Ambulance Bay | `IMG-SCENE-06.17` | F05 |
| 07.01 | F-RK 9202 · Washdown & Restock Bay | `IMG-SCENE-07.01` | E11 |
| 07.02 | F-RK 9202 · Rear Step (Evening) | `IMG-SCENE-07.02` | Neutral staging |
| 07.03 | F-RK 9202 · Rear Compartment | `IMG-SCENE-07.03` | E10 |
| 07.04 | Rear compartment at parked break/support staging | `IMG-SCENE-07.03` | E12 |
| 07.05 | F-RK 9202 · Back in Service (Evening) | `IMG-SCENE-07.05` | Neutral staging |
| 08.01 | F-RK 9202 · Front Cab (En Route) | `IMG-SCENE-08.01` | D05 |
| 08.02 | Schweizer Straße 14 · Curbside & Altbau Gate | `IMG-SCENE-08.02` | D07 |
| 08.03 | Schweizer Straße 14 · Herr Lindner’s Flat (2. OG) | `IMG-SCENE-08.03` | Neutral staging |
| 08.04 | Herr Lindner’s Flat · Clinical Plan & Stairwell Prep | `IMG-SCENE-08.04` | Neutral staging |
| 08.05 | F-RK 9202 · Patient Compartment (Departing) | `IMG-SCENE-08.05` | X03 |
| 08.06 | F-RK 9202 · Patient Compartment (Schaumainkai) | `IMG-SCENE-08.06` | X04 |
| 08.07 | F-RK 9202 · Patient Compartment (Theatertunnel Approach) | `IMG-SCENE-08.07` | Neutral staging |
| 08.08 | F-RK 9202 · Patient Compartment (Theodor-Stern-Kai) | `IMG-SCENE-08.08` | Neutral staging |
| 08.09 | F-RK 9202 · Notaufnahme Approach Ramp | `IMG-SCENE-08.09` | X07 |
| 08.10 | Universitätsklinikum · Notaufnahme Triage & Bay 2 | `IMG-SCENE-08.10` | Neutral staging |
| 09.01 | DRK Rettungswache Frankfurt · Bay 2 (21:10) | `IMG-SCENE-09.01` | E01 |
| 09.02 | F-RK 9202 · Rear Step (End of Shift) | `IMG-SCENE-09.02` | E10 |
| 09.03 | DRK Rettungswache · Locker Hallway | `IMG-SCENE-09.03` | E12 |
| 09.04 | Station exit | `IMG-SCENE-09.03` | E01 |
| 10.01 | DRK Rettungswache · Upstairs Crew Room | `IMG-SCENE-10.01` | Neutral staging |
| 10.02 | Station crew room | `IMG-SCENE-10.01` | Neutral staging |
| 10.03 | Frankfurt · End of Shift | `IMG-SCENE-10.03` | Neutral staging |

For detailed sequencing and approval controls, see [Media production handover](MEDIA_PRODUCTION_HANDOVER.md). All production assets are proposals pending visual approval.
