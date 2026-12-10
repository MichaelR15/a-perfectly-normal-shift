# V0.4 Chapter 8 Corrective Pilot — Verification & Test Report

## 1. Environment & Canonical Asset Integrity
- **OS / Runtime**: Windows PowerShell, Node `v24.16.0`, Google Chrome Headless CDP, Git `2.54.0.windows.1`, dependency-free (`0` npm runtime packages).
- **Strengthened Graph & Schema Validator (`node scripts/validate.mjs`)**: **PASS**
  - Verified `72` main scenes + `3` optional epilogue scenes (`75` total), `10` clinical case variants, and `115` immutable reference catalogue IDs/SHA-256 hashes.
  - Exhaustively traversed all **`116` authored V0.4 Chapter 8 conversation nodes** across `08.01`–`08.10`: `0` dangling/unreachable nodes, `0` invalid `entryNode`/`next`/`resumeNode` targets, `0` generic legacy `replies` event-bucket maps, `0` banned legacy audit phrases (`Decorative AND clinically thorough`, `Clocked it — his trend shifted a touch`, `tea boy`, `Princess Ego`), `0` prohibited restricted night assets (`X05P`–`X05W`, `X05M`, `X05V`), and **`0` conditional dead ends across all `216` synthetic clinical state permutations** (`course × obsCount × enquiries × delay × treated × critical`).
- **Hash-Verified Reference Import (`node scripts/assets.mjs --apply`)**: **PASS**
  - `115/115` SHA-256 hashes verified against the read-only local reference library; `73` approved stills (`A01`–`F10`, `X01`–`X07`, plus `EXPR_Michael_01_Master` and `EXPR_Liv_01_Master`) available in gitignored `public/references/`.

---

## 2. Automated Engine, Clinical, Handover & SSE Server Suite (`npm test`)
- **Result**: **`15/15` PASS** ([`tests/engine.test.mjs`](../tests/engine.test.mjs) + [`tests/server.test.mjs`](../tests/server.test.mjs))
  - **Preserved Full-Shift Compatibility (`Tests 1–8`)**: Simultaneous/legacy turn scenes across Chapters `01`–`07` and `09`–`10`, single-use invites, full 75-scene traversal to credits, `nearCount <= 2` cap, unilateral affection opt-out protection, pause/disconnect clock freeze, duplicate task prevention, and clinical lead gates.
  - **V0.4 Multi-Node Conversation Engine (`Tests 9–11`)**:
    - Strict turn privacy: Liv receives `choices: []` before Michael commits in `08.01` (and vice-versa on Liv-initiated scenes `08.02`, `08.04`, `08.05`, `08.09`, `08.10`).
    - All 4 initiating choices in `08.01` (`m_normal_once`, `m_german_flex`, `m_driving_roast`, `m_coffee_sigh`) produce 4 completely distinct contextual reply sets.
    - Extended 8+ turn single-scene conversation in `08.01` with automatic micro-exchanges (`Impossible.` / `WOWWWW.`, `AHA. That means yes.`), driver safety gate blocking distracting tasks for `liv` while driving, stale `(nodeId, nodeRev)` rejection within the same scene, reconnect exact-position restoration, cross-phase memory callbacks (`german_intro_bet` -> `08.02` -> `08.03` -> `08.05`), and interrupted-conversation resumption.
  - **V0.4 Coupled Clinical Simulation & Corpuls Monitor (`Tests 12–13`)**:
    - Phase A/B (`08.01`–`08.02`) have no patient monitor; Phase C (`08.03`) starts `LEADS OFF` (`hr: null, spo2: null, bp: null`) until sensors attach.
    - Non-continuous oscillometric NIBP cuff inflates (`cuffPressure` rising/deflating over `5.5s`) and updates `bp` only upon cycle completion; `Auto 60s` automatic NIBP scheduling verified.
    - `500 ms` telemetry sampling over 20s on stable `evening_a` confirms natural respiratory sinus HR micro-variation while `bp` remains strictly constant between cuff cycles and underlying stability experiences zero artificial deterioration (`90 -> 90`).
    - Contextual treatment available on-scene in `08.04` (`on_scene_care`) **and** during transport (`08.05`–`08.09`), supporting up to 2 recorded interventions; indicated `support_a` (`A2`, `Route X`) improves coupled preload on `evening_b` (`F1`), whereas contraindicated administration on `evening_c` (`F2`) triggers a logged adverse physiological response; neglected critical deterioration (`stability < 36`) interrupts active personal banter in `08.07` and transitions immediately to `08.09` (`pE5_01_l_interrupted`).
  - **V0.4 Interactive Handover (`Test 14`)**:
    - Verified four distinct state-dependent handover classifications: `excellent_detailed` (with `08.01` coffee promise callback), `conflicting_accounts_clarified` (bluffing unasked medication history caught by Herr Lindner & Nurse Katja), `concise_accurate` (on verified stable `evening_a`), and `uncertainty_honestly_acknowledged` (transport NIBP delay triggering `"wait. Michael, when DID we run the next cuff?"` / `"Oh."` / `"Oh nooo."` realization).
  - **HTTP & Server-Sent Events Integration (`Test 15`)**:
    - CSRF cross-origin POST rejection (`403`), bearer token isolation on `/api/state` and `/api/stream`, instant SSE `event: state` push to waiting partner upon reply commit, `500 ms` SSE `event: telemetry` cadence during active monitoring, full `08.01`–`08.10` HTTP traversal, and host variant replay + partner `/api/follow-replay`.

---

## 3. Live Two-Browser Multi-Playstyle & Multi-Viewport Verification (Chromium CDP)

Executed 7 complete end-to-end two-browser sessions (`Michael` and `Liv` in isolated incognito browser contexts clicking live DOM buttons, clinical tasks, Corpuls softkeys, and formulary `<select>` controls) across all required narrative approaches and patient variants:

| # | Playstyle / Approach | Variant | BP Checks | Handover Result | Key Verified Behaviour |
|---|---|---|---|---|---|
| **1** | Predominantly professional | `evening_a` | `2` | `concise_accurate` | Focused MDT/kit prep, polite flat contact, steady vitals, concise verified handover |
| **2** | Playful & flirtatious yet clinically attentive | `evening_b` | `2` (`+ Auto 60s`) | `excellent_detailed` | 7-turn cab truce banter, locker brush, full flat history/NIBP, on-scene `support_a`, Schaumainkai collision (`GIHIHI.`), upside-down pen catch, complete handover + Personal Highlights |
| **3** | Increasingly distracted on deteriorating case | `evening_c` | `0` | `significant_omissions` | Skipped baseline & meds, sleep assumptions in `08.07`–`08.08`, spontaneous patient dizziness cue, Nurse Katja probes rushed handover & requires immediate ED baseline; reflective exit |
| **4** | Asymmetric crew (Liv attentive, Michael distracted) | `evening_b` | `2` | `excellent_detailed` | Michael jokes/eyeballs while Liv independently completes history, NIBP, verbal check & on-scene treatment during Michael's turns |
| **5** | Divergent styles (Liv cheeky, Michael grounded/deflecting) | `evening_a` | `1` | `concise_accurate` | Michael redirects locker brush & passes clipboard cleanly in `08.06`; zero penalty or forced intimacy |
| **6** | Incomplete workup + attempted handover bluff | `evening_b` | `0` | `conflicting_accounts_clarified` | Detailed handover selected without history; bluffing `"no medications"` caught immediately by Herr Lindner & Nurse Katja; sober accountability |
| **7** | Interrupted cab argument resumed in transport | `evening_a` | `1` | `concise_accurate` | IgM/angel argument cut off by arrival in `08.01` (`"Were NOT done with this conversation"`) automatically resumed on `08.05` departure (`pE1_resume_truce`) |

### Visual, Focus & Responsiveness Measurements (`1920×1080`, `1600×900`, `1366×768`)
- **Zero Document Scroll**: `docScrollX === 0` and `docScrollY === 0` across all tested resolutions and phases.
- **Zero Face or Patient Cue Obstruction**: Verified bounding boxes on rear-compartment stills (`X03`–`X07`) at both `1920×1080` and `1366×768` — `#clinical` (`right <= 268px` at `1366px`) and `#treatment-root` (`right <= 508px = 37.2%` at `1366px`) stay strictly clear of Herr Lindner (`41.5%..56%`) and Michael/Liv (`58%..86%`), while `.choices-panel` stays in the lower third below all faces.
- **60 FPS Continuous Waveforms**: Verified live canvas pixel deltas across `requestAnimationFrame` sweeps on `#compact-ecg-canvas` and 3-channel `#corpuls-full-canvas` (ECG II, SpO₂ Pleth, Impedance Resp), plus clean static rendering when `reducedMotion` is toggled.
- **500 ms Monitor Responsiveness & Zero Input Focus Loss**: Held keyboard/DOM focus on `[data-focus="formulary-agent"]` `<select>` across `2,400 ms` (`~5` consecutive `500 ms` SSE telemetry updates) while the compact permanent monitor remained visible and updating — `document.activeElement` remained identical (`0` focus loss, `0` panel rebuilds).

---

## 4. Known Limitations (Awaiting User Playtest & Clinical/Media Review)
1. **Unapproved Pilot Gate**: Passing automated and browser tests does **not** constitute pilot approval; the user must personally playtest and approve Chapter 8 before Chapters `01`–`07` and `09`–`10` are expanded.
2. **Fictional Clinical Parameters**: Physiological equations, schematic waveforms, and coded formulary agents are fictional gameplay test models, not clinically validated German/Frankfurt EMS protocols.
3. **Temporary Media**: Interior apartment (`08.03`, `08.04`) and Notaufnahme (`08.10`) scenes use clearly labelled temporary location staging cards; character expressions use approved 4×3 static expression reference sheets; audio uses procedural Web Audio synthesis without voices.
