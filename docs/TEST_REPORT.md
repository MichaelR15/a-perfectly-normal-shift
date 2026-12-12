# V0.7.2 test report

## Prompt 5 verification

| Requirement | Evidence |
| --- | --- |
| Full shift, all case variants, variable supporting resources, optional ending | Twenty named ordinary-action runs in [v072-production.test.mjs](../tests/v072-production.test.mjs). Each starts at 01.01 and checks each incident outcome. The broader traversal test visits every original scene ID. |
| No unfinished Continue-only scene placeholders or fallback ordinary conversations | Content validator and full-shift privacy/regression tests. Four explicit consent scenes use the existing mutual decision flow. |
| Calls and response journeys, equipment, patient behaviour, assessment, treatment and procedures | Content audit and existing engine, conversation and procedure regressions. Personal tone, pacing and humour remain subject to user playtest. |
| Loading, critical transport, alternate loss closure, unload and transfer, evidence and cleanup | Movement-stage regressions, route tests, patient-location and patient-instance assertions, and the two-view Chapter 8 browser walkthrough described below. |
| Saving, reconnection, private turns and telemetry | Live HTTP/SSE integration, independent client reload and serialised mid-transfer reconnect assertion. |
| Production deliverables and canonical integrity | `node scripts/production-manifests.mjs --check` verifies current manifests. `node scripts/assets.mjs` independently checked all 115 source hashes in dry-run mode. |
| User approvals, clinical review and live media | See [remaining limitations](REMAINING_LIMITATIONS.md). Zero paid generation or public deployment. |

Deterministic engine tests use accelerated simulated time. Terminal test duration is wall-clock test runtime. Historic browser FPS and cadence figures below refer to the listed historic commits and are not results for the revised build.

### Current results

- Gameplay checkpoint `b9b6d35fb47996c5dedbb5096be56bf61b8bc400`, Node 24.16.0. The content validator passed, the manifest regeneration check passed, and `npm test` passed all 85 tests in 37.1 seconds. The suite includes all 20 full-shift combinations, covering all ten case variants and all four trauma backup modes.
- An existing ordinary-browser full-shift walk visited all original scenes on the reviewed baseline `2311645`. On the revised working tree, both browser sessions completed each Chapter 8 variant using ordinary controls, including replay, cooperative loading, receiving transfer and the end review. The stable case completed on the first revision. The recurring and deteriorating cases completed after the transfer wording, controls and monitor state were updated. The deterioration and loss routes themselves have deterministic test coverage.
- The final gameplay checkpoint was checked in both browser roles using an isolated, pre-arrival save produced through the engine action paths. The browser completed the five receiving steps and opened the ordinary handover. The Universitätsklinikum name remained consistent from receiving bay to handover. The client showed recorded NIBP, stable keyboard focus during spot checks and no document overflow at 1366×768. The receiver role also passed screenshot review at 1600×900 and 1920×1080 on the preceding revision. The host’s observed in-app viewport was 818×889, where open procedures partly obscure secondary staging information.
- The live transport integration observed multiple telemetry frames in a 1.65-second window, against the server’s configured 500 ms publish interval. Current waveform FPS, wider performance profiling and a fresh all-scenes browser traversal on the gameplay checkpoint remain unmeasured. Do not carry older CDP measurements forward as current results.

### Full-shift scenario results

| Run | Fall | Trauma | Evening | Backup route | Ending | Result |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | a | a | a | Before transport | Main | Pass |
| 2 | b | b | b | Late on scene | Credits | Pass |
| 3 | c | c | c | Unavailable | Main | Pass |
| 4 | a | d | a | Hospital only | Credits | Pass |
| 5 | b | a | c | Late on scene | Main | Pass |
| 6 | c | b | a | Unavailable | Credits | Pass |
| 7 | a | c | b | Hospital only | Main | Pass |
| 8 | b | d | c | Before transport | Credits | Pass |
| 9 | c | a | b | Unavailable | Main | Pass |
| 10 | a | b | c | Hospital only | Credits | Pass |
| 11 | b | c | a | Before transport | Main | Pass |
| 12 | c | d | b | Late on scene | Credits | Pass |
| 13 | a | a | a | Hospital only | Main | Pass |
| 14 | b | b | b | Before transport | Credits | Pass |
| 15 | c | c | c | Late on scene | Main | Pass |
| 16 | a | d | a | Unavailable | Credits | Pass |
| 17 | b | a | c | Before transport | Main | Pass |
| 18 | c | b | a | Late on scene | Credits | Pass |
| 19 | a | c | b | Unavailable | Main | Pass |
| 20 | b | d | c | Hospital only | Credits | Pass |

## Archived baseline evidence at `2311645`

> **Status:** All automated validators (`node scripts/validate.mjs`), unit/integration/HTTP-SSE tests (**62 / 62 PASS**), and a live uninterrupted two-browser Edge CDP full-shift acceptance playthrough (`01.01` → `10.03`, **75/75 scenes**) pass on **V0.7.2** (`v0.7.2-polish-candidate`). Physical loading gates (`patient_movement` required before ambulance departure in `03.07`, `06.11`, `08.04`), unfinished procedure holds, dynamic incident-specific MDT notes, strict `patientInstanceId` isolation in `checkCondition()`, interactive `equipment_inspection` & `patient_positioning`, all 6 welcome-screen replay/practice modes, and a server-side SSE `actionRev` catch-up broadcast fix are verified. **Personal approval, clinical validation, media production approval, and release approval gates remain explicitly CLOSED.** Zero paid media budget spent.

## 1. Content & Continuity Validator (`node scripts/validate.mjs`)
- **Result:** `PASS` (exit code 0, executed on V0.7.2)
- **Validated (V0.7.2 Current):**
  - `72` main scenes, `3` epilogue scenes, `10` case variants, `115` unique frozen reference catalogue entries (all SHA-256 hashes intact).
  - **`439`** global multi-node conversation nodes (**`997`** authored choices across **`71`** migrated sequential scenes + **`4`** explicit mutual decision scenes; **`0` narrative placeholders**, **`0` clinical placeholders**).
  - `0` dangling nodes, `0` dead ends across **864** clinical/handover/backup/contamination state permutations.

## 2. Automated Test Suite (`npm test`)
- **Result:** **62 / 62 PASS** (`tests/engine.test.mjs`, `tests/server.test.mjs`, `tests/v05.test.mjs`, `tests/v054.test.mjs`, `tests/v06.test.mjs`, `tests/v061.test.mjs`, `tests/v07a.test.mjs`, `tests/v07b.test.mjs`, `tests/v071.test.mjs`, `tests/v072.test.mjs`), 0 failures (executed on V0.7.2).
- **New V0.7.2 Physical Continuity & Polish Tests (`tests/v072.test.mjs` — 6/6 PASS):**
  - `V0.7.2-1`: Physical loading gate (`getPhysicalGate`) holds `08.04 → 08.05` (and `03.07 → 03.08`, `06.11 → 06.12`) until cooperative `patient_movement` docks the Kartsana stretcher; critical loss (`stability <= 0`) bypasses transport loading without dead-ending.
  - `V0.7.2-2`: Unfinished interactive procedure (`status === 'in_progress'`) holds scene auto-advance in `tick()` until completed, paused (`interrupt`), or cancelled; `finishCase()` immediately archives unfinished patient procedures (`status: 'abandoned'`, `interruptedReason: 'case_closed'`).
  - `V0.7.2-3`: `review_mdt_notes` renders dynamic incident-specific MDT data in Incident 1 (Herr Weber) and Incident 2 (Trauma), never hard-coded Markus Lindner strings.
  - `V0.7.2-4`: `checkCondition()` strictly enforces `patientInstanceId` isolation for `hasProcedureCompleted` and structured `hasDocumentedFinding`, quarantining unidentified legacy records.
  - `V0.7.2-5`: Interactive `equipment_inspection` records real station readiness & `vehicleReady`; `patient_positioning` replaces retired `position_supine` with anti-farming idempotency; hands-on patient procedures are blocked while a player is away executing `retrieve_bag`.
  - `V0.7.2-6`: Generic goodbyes in `03.10` (`m310_say_bye_weber`) and `06.16` (`m616_step_out_quietly`) do not inflate `accurate_detailed` handover claims; protocol/strip claims are gated on `hasObsRecorded`.
- **New V0.7.2 Live Uninterrupted Two-Browser Edge CDP Full-Shift Acceptance (`verify_v072_fullshift_uninterrupted.mjs` — PASS):**
  - Two independent headless Edge browsers (`1600×900`, Michael + Liv) played uninterrupted from the 6-mode welcome screen (`#create`) across all **75/75 scenes** (`01.01` → `10.03`, `finalFinished: true`, 0 JS runtime errors, automated zero-reading-delay elapsed time `134.0s` mapping to ~45–60 min human play).
  - Exercised ordinary UI controls throughout: `02.01` interactive `equipment_inspection` (4/4 items + confirm), `03.03` logistical 4.5s `retrieve_bag` + SVG 4-lead ECG, `03.07 → 03.08` physical loading gate (`Procedures · LOAD` badge + cooperative `patient_movement`), `06.03` multi-site `bleeding_control`, `06.11 → 06.12` physical loading gate, `07.01` granular decon (6 steps), `08.03` interactive `patient_positioning`, and `08.04 → 08.05` physical loading gate.
  - Caught and fixed a real server-side SSE synchronization bug in `src/server.mjs` (`sub.lastActionRev !== s.actionRev` catch-up check in the 250ms tick loop so scene transitions triggered during `GET /api/state` always broadcast to all SSE subscribers).
  - Visual evidence saved and reviewed: `docs/screenshots/v072_welcome_6_modes_1600.png`, `docs/screenshots/v072_0201_equip_inspection_1600.png`, `docs/screenshots/v072_0307_physical_gate_1600.png`, `docs/screenshots/v072_final_shift_review_1600.png`.
- **Preserved V0.7.1 Gameplay Integrity Tests (`tests/v071.test.mjs` — 7/7 PASS):**
  - `V0.7.1-1`: All retired physical tasks (`RETIRED_PHYSICAL_TASKS`), legacy `input.type === 'treatment'`, and active-drug `treatment_stage` are rejected server-side and hidden from `view().scene.tasks`; NIBP requires interactive cuff placement first; conservative `monitor_hold` remains valid without a syringe.
  - `V0.7.1-2`: `mountAmbulanceSensors` auto-connect removed — entering `08.05` transport without attaching sensors keeps ECG/SpO₂/NIBP disconnected (`false`), while previously attached sensors persist across transitions.
  - `V0.7.1-3`: Mandatory `expectedRev` rejects omitted/stale revisions; transactional `draw_syringe` deducts ZERO vials when syringes are unavailable; post-draw reconfiguration logs `discardedSupplies` with the exact prior drawn agent.
  - `V0.7.1-4`: Anti-farming guard prevents repeated trauma `bleeding_control` from applying extra physiological drift reduction on already-controlled sites.
  - `V0.7.1-5`: Logistical `retrieve_bag` occupies the retrieving player for `4.5s` when away from the rig while the partner continues patient care independently; `move_equipment` cannot teleport ambulance bags.
  - `V0.7.1-6`: Full-shift 3-incident `patientInstanceId` isolation (`fall` → `trauma` → `evening`) verifies Herr Weber's exam/obs/handover claims NEVER leak into later patients, while consumed supplies and trauma contamination persist accurately across incidents.
  - `V0.7.1-7`: Complete ordinary-gameplay incident matrix verifies all 3 `fall` variants (`fall_a`/`fall_b`/`fall_c`) and all 4 `trauma` variants & 4 backup routes (including crew-only with Jonas driving) complete with evidence-based `handoverDetail`.
- **Preserved V0.7a Core Interactive Medical Engine Tests (`tests/v07a.test.mjs` — 4/4 PASS):**
  - `V0.7a-1`..`V0.7a-4`: ECG placement, SpO₂/NIBP interrupt/resume/reconnect/cancel, fictional med prep/verify/administer, persistent PAX inventory, device controls, cooperative stretcher movement, and standby `pre_alert_hospital` context enforcement.
- **Updated V0.6 / V0.6.1 Granular Contamination & Integration Tests (`tests/v06.test.mjs`, `tests/v061.test.mjs` — 8/8 PASS):**
  - Verified `restock` alone does NOT clear surface/PPE/uniform contamination; each of the 8 granular surfaces clears independently.
- **Preserved V0.5.4 Global Sequential Tests (`tests/v054.test.mjs` — 3/3 PASS):**
  - Scene `01.01` exposes choices exclusively to Michael; Liv receives `[]` and cannot submit before Michael commits.
  - All three of Michael's openers (`m_pretend_happy`, `m_rv_crasher`, `m_guten_morgen`) produce completely distinct Liv reply sets.
  - Stale `(nodeId, nodeRev)` submissions are rejected; reconnecting preserves exact turn without leaking choices.
  - `opening` mode completes `01.01` → `01.02` with cross-scene memory callbacks; `01.03` enters V0.6 migrated sequential conversation while continuing to reject legacy simultaneous `choose`/`c1`/`c2`.
- **V0.5 / V0.5.2 / V0.5.3 Acceptance & Regression Tests (`tests/v05.test.mjs` — 13/13 PASS):**
  1. `V0.5-1`: `08.01` sustains a **15+ turn** branching conversation across 15+ distinct nodes before arrival.
  2. `V0.5-2`: Reading/idle time (`conv.idleSeconds`) resets on player actions without rewinding or accelerating the clinical clock (`patient.age`).
  3. `V0.5-3`: Multi-stage cooperative treatment (`Liv selects` → `Michael verifies contraindications & prepares` → `Liv administers`) records full provenance (`preparedBy: 'Michael'`, `administeredBy: 'Liv'`, `contraVerifiedBy: 'Michael'`) and blocks unverified repeat stacking.
  4. `V0.5-4`: `08.09` dare (`l_test_michael_memory` → `m_ill_start_watch_me`) persists `handoverPlan.leadSpeaker = 'michael'` and opens `08.10` on `pF_01_m_opening_style` with Michael leading.
  5. `V0.5-5`: All 3 patient variants (`evening_a`, `evening_b`, `evening_c`) interpolate distinct case-exact `handoverFacts` when asked, and never leak unasked facts (`"unverified"`).
  6. `V0.5-6`: Handover evaluator produces all **8 classifications**: `excellent_detailed`, `concise_sufficient`, `incomplete_honest`, `uncertainty_requiring_clarification`, `conflicting_accounts`, `unverified_claims`, `significant_omissions`, `professional_concern`.
  7. `V0.5-7`: Integrated end-to-end play reaches distinct handover outcomes (`concise_sufficient`, `unverified_claims`, honest incomplete/omission).
  8. `V0.5-8`: Partner recovery (`m_recover_with_real_facts`), conflicting timeline (`l_guess_timeline` → `conflicting_accounts`), record retention on `handover` review, and neglected deteriorating `evening_c` → `professional_concern`.
  9. `V0.5.2-9`: Fist-bump truce offer (`l_offer_formal_truce_fistbump`) requires explicit partner resolution (`pE2_05_m_fistbump_resolve`) before recording in memory.
  10. `V0.5.2-10`: `08.07` patient-shift remark (`m_even_he_uncomfortable`) is gated strictly on observable `patientDrifted`, keeping 4 personal choices in both stable and drifted states.
  11. `V0.5.2-11`: NIBP cycle progress updates continuously across 500 ms telemetry frames and all `autoExchange` delays are reading-paced (`680–1580 ms`).
  12. `V0.5.3-12`: `pE3_sub_dating_4` replies strictly match Michael's actual choice (declining to rate self offers `l_rf_exit_tunnel_dodged` and never cites a 7/10 claim).
  13. `V0.5.3-13`: Clinically stable `evening_a` with a conflicting handover claim routes strictly to `l_conflict_unverified_close` → `pF_06_m_sober_exit`, never `l_clean_*` or `l_clean_dared_praise`.

## 3. Nine Handover & Playthrough Scenarios Verified (Historical V0.5 Engine Audit + V0.5.3 Verdict Regression)

| # | Scenario | Variant | Handover Outcome | Notes |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Attentive + Extended `08.01` + Multi-Stage Tx + Detailed Handover | `evening_b` | `excellent_detailed` (clean path) / `conflicting_accounts` (if timeline guessed) | Full 6-phase run; measured phase split: 23.6% A, 32.5% B+C, 10.0% D, 26.6% E, 7.2% F |
| 2 | Attentive Crew + Concise Handover | `evening_a` | `concise_sufficient` | Concise handover succeeds cleanly on verified stable patient |
| 3 | Distracted Crew + Detailed Attempt (Honest) | `evening_a` | `significant_omissions` / `incomplete_honest` | Selecting detailed does not guarantee success without baseline |
| 4 | Distracted Crew + Rushed Handover | `evening_a` | `significant_omissions` | Sister Katja probes and notes missing workup |
| 5 | Asymmetric Partner Recovery (Liv rushes, Michael recovers) | `evening_a` | `excellent_detailed` | `partner_recovery` claim logged; documented chart facts recover handover |
| 6 | Unverified Claims / Bluffing | `evening_a` | `unverified_claims` | Herr Lindner and Schwester Katja immediately catch fabricated history |
| 7 | Transport Delay + Honest Uncertainty | `evening_b` | `uncertainty_requiring_clarification` | Triggers `"Oh nooo."` realization and honest acknowledgement |
| 8 | Michael-Led Dare (`08.09`) + Conflicting Timeline | `evening_a` | `conflicting_accounts` | `handoverPlan.leadSpeaker = michael`; verified in V0.5.3-13 never to receive clean praise |
| 9 | Neglected Deterioration + Rushed Handover | `evening_c` | `professional_concern` | Critical alarm (`< 36`) interrupts transport into `08.09` |

## 4. Live Two-Browser CDP Measurements

### 4.1 Newly Executed V0.5.3 Browser Regression Tests (`verify_v053_browser_regressions.mjs` — PASS)
Executed in two isolated headless Chrome browser contexts (Michael & Liv) against `src/server.mjs` on V0.5.3:
- **Live Sensors Tab NIBP Progress & Dual-Browser Sync:** Both Michael and Liv observed **10 identical live telemetry frames** advancing smoothly from `Liv · cuff 17 mmHg · 4%` through `157 mmHg · 42%` to `53 mmHg · 99%`, progress bar `#cp-sensor-nibp-fill` stepping `4% → 13% → 23% → 33% → 42% → 52% → 71% → 80% → 90% → 99%`, completed BP `112/73` displayed on completion, and **`focusRetainedDuringNibp: true`**.
- **Treatment Audio Deduplication (`window.__apnsDirector.cueLog`):**
  - Administration start (`treatment_stage: administer`): `["confirm"]` (`administered` count = `0`).
  - Administration completion (both Liv and Michael): `["confirm", "administered"]` (`livAdminCount: 1`, `micAdminCount: 1`).
  - Reconnect / page reload onto active session: `reconnectAdminCount: 0`.

### 4.2 Historical V0.5 Baseline Viewport & Frame-Rate Evidence (`verify_v05_browsers.mjs`, commit `ea125f0` — not re-run in V0.5.3)
- **Waveform Canvas Frame Rate:** `60 FPS` measured over 2000 ms (`requestAnimationFrame`).
- **Live SSE Numerical Telemetry Cadence:** `6` frames in 3.2 s, mean `514 ms` / median `514 ms`.
- **Viewports Checked (`0` vertical scroll, `0` console errors):** `1920×1080`, `1600×900`, `1366×768`.

## 5. Remaining Limitations
- **Placeholder artwork:** `08.03`, `08.04` and `08.10` use clearly labelled temporary location staging cards rather than finished interior artwork; all stills use subtle CSS framing, not generated video animation.
- **Fictional clinical model:** Not clinically validated; requires qualified German/Frankfurt medical review before real drugs/doses are introduced.
- **Subjective narrative quality:** Automated validation and transcript checks confirm branching consistency, but actual enjoyment and pacing require personal user playtesting.
