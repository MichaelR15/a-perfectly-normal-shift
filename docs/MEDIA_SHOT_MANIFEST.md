# Provisional Media Shot Manifest — Chapter 8 Pilot (V0.5)

> **Status:** Provisional planning manifest only. **No paid images, videos or audio have been generated during V0.5.** Approved still references from the immutable 115-entry reference catalogue (`public/references/`, gitignored) and clearly labelled schematic/temporary placeholders are used in the playable pilot. Still-image motion/crossfades in the prototype are **not** presented as genuine generated character animation.

## 1. Visual Continuity Rules (Preserved)
- Immutable 115-entry reference catalogue preserved with SHA-256 verification (`node scripts/validate.mjs`).
- Prohibited assets (`X05P`–`X05W`, `X05M`) remain blocked by engine and validator.
- No synthetic character voices (text-only dialogue for Michael, Liv, patients, dispatch and receiving staff).
- Vehicle geometry, seatbelt restraints, stretcher orientation and driver safety (Liv driving in `08.01`; Jonas driving off-camera from `08.05`–`08.09`) are strictly preserved.
- Conversation engine does **not** require a unique video clip per dialogue option; reusable ambient loops, speaker focus clips and reaction plates are keyed to scene phase, location, expression tag and clinical state.

## 2. Scene-by-Scene Provisional Shot List (Chapter 8)

| Scene | Phase | Location | Current Approved Still / Placeholder | Target Video / Cutaway Shots (Future Production) |
| :--- | :--- | :--- | :--- | :--- |
| `08.01` | Phase A · Dispatch & Response | `F-RK 9202` Front Cab (En Route) | `D05` (front cab two-shot) + approved expression plates | 1. Ambient front-cab evening drive loop (Frankfurt rain/streetlights).<br>2. Passenger-side reaction close-up (Michael).<br>3. Driver-side glance reaction (Liv, eyes returning to road).<br>4. Bridge red-light stop ambient plate (`pA_hub1_l_bridge_light`). |
| `08.02` | Phase B · Arrival & Equipment | Schweizer Straße 14 · Curbside & Altbau Gate | `D07` (curbside arrival) + approved expression plates | 1. RTW pulling up to Altbau kerb in Sachsenhausen.<br>2. Side/rear locker equipment pull (Corpuls C3 + jump bag).<br>3. Hand-brush / shared pouch cutaway (`pB_02_m_curb_brush`).<br>4. Altbau intercom buzzer & stairwell entry transition. |
| `08.03` | Phase C · Initial Patient Assessment | Schweizer Straße 14 · Herr Lindner’s Flat (2. OG) | **Temporary placeholder** (clearly labelled schematic residential flat — no RTW interior substituted) | 1. Establishing shot of living room / kitchen table with Herr Lindner seated.<br>2. Patient expression loops: calm/steady (`evening_a`), mildly pale/nauseous (`evening_b`), clammy/grey (`evening_c`).<br>3. Sensor hookup cutaways: SpO₂ finger clip, 3-lead ECG, NIBP cuff wrap.<br>4. Crew two-shot during history taking. |
| `08.04` | Phase D · On-Scene Care & Transfer Prep | Herr Lindner’s Flat · Clinical Plan & Stairwell Prep | **Temporary placeholder** (clearly labelled schematic residential flat) | 1. On-scene Corpuls C3 screen cutaway.<br>2. Cooperative treatment prep cutaway (Michael preparing line/kit, Liv verifying & administering).<br>3. Stair-chair / transfer preparation beat; Jonas arrival cue on radio/doorway (off-camera). |
| `08.05` | Phase E · Loading & Departure | `F-RK 9202` Rear Patient Compartment | `X03` (rear compartment departure) | 1. Stretcher lock-in & rear doors closing.<br>2. Crew belted in rear seats; ambient moving-cab streetlight sweep.<br>3. Resumed-topic reaction shots (Michael & Liv). |
| `08.06` | Phase E · Proximity & Reciprocal Teasing | `F-RK 9202` Rear Compartment (Schaumainkai) | `X04` (rear compartment close interaction) | 1. Shared clipboard / equipment reach cutaway.<br>2. Brief accidental shoulder/hand contact reaction plate (seated/belted geometry preserved).<br>3. Near-face accidental turn (capped at max 2 across full game; no kissing). |
| `08.07` | Phase E · Competing Priorities | `F-RK 9202` Rear Compartment (Theatertunnel) | `X05` (rear compartment banter & subtle cue) | 1. Ambient teasing two-shot loop with subtle patient shift in peripheral frame.<br>2. Subtle patient symptom cue cutaway (fidgeting / pallor / monitor glint).<br>3. Optional Corpuls monitor glance cutaway. |
| `08.08` | Phase E · Late Transport & Cues | `F-RK 9202` Rear Compartment (Theodor-Stern-Kai) | `X06` (drifted) / `X05` (stable) | 1. Calm transport loop (`evening_a`).<br>2. Escalating tension loop with monitor alarm glow (`evening_b`/`evening_c`).<br>3. Reassessment & NIBP cuff inflation cutaway. |
| `08.09` | Phase E · Pre-Arrival Review & Bay Approach | `F-RK 9202` Notaufnahme Ramp | `X07` (urgent) / `X04` (stable) | 1. Hospital glass canopy approach through rear window.<br>2. Critical interruption cut-in (if stability `< 36`) with urgent crew focus.<br>3. Pre-handover teasing two-shot before bay doors open. |
| `08.10` | Phase F · Hospital Handover | Universitätsklinikum · Notaufnahme Bay 2 | **Temporary placeholder** (clearly labelled schematic Notaufnahme bay — no RTW interior substituted) | 1. Bay 2 establishing shot with Schwester Katja & stretcher.<br>2. Receiving-staff questioning reaction plates (satisfied, probing, sceptical, concerned).<br>3. Crew reaction plates (confident, awkward "Oh nooo", accountable).<br>4. Post-handover corridor/ramp decompress shot. |

## 3. Reusable Expression & Media-Director Mapping
All 12 authored expression tags (`calm`, `serious`, `concerned`, `glare`, `talking`, `cheeky`, `smirk`, `laugh`, `surprised`, `flustered`, `deadpan`, `warm`) are attached directly to V0.5 dialogue choices and automatic beats in `content/chapter8_v05.json` and consumed directly by `public/media_director.js` (`resolveExpression` prefers explicit metadata over text heuristics).

## 4. Missing Assets Summary
- **Residential flat interior (`08.03`, `08.04`)**: Currently schematic placeholder; requires non-ambulance residential stills/loops.
- **Notaufnahme Bay 2 (`08.10`)**: Currently schematic placeholder; requires hospital triage/bay stills/loops and Schwester Katja reaction plates.
- **Motion video loops**: All scenes currently use approved stills or schematic backdrops with subtle CSS framing/transitions; no AI-generated or paid video assets exist yet.
