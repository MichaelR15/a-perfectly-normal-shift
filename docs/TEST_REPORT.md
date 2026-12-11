# Test Report — V0.7a Core Interactive Medical Engine

> **Status:** All automated validators (`node scripts/validate.mjs`), unit/integration/HTTP-SSE tests (**43 / 43 PASS**), and live two-browser CDP acceptance demonstrations pass on **V0.7a** (`v0.7a-core-medical-engine`). Full incident wiring across Incidents 1, 2, and Chapter 8 physical tasks remains scoped to **Prompt 3 of 5 (V0.7b)**; see [`docs/PROCEDURE_COVERAGE_MATRIX.md`](PROCEDURE_COVERAGE_MATRIX.md) and [`docs/V07_INTEGRATION_CONTRACT.json`](V07_INTEGRATION_CONTRACT.json).

## 1. Content & Continuity Validator (`node scripts/validate.mjs`)
- **Result:** `PASS` (exit code 0, executed on V0.7a)
- **Validated (V0.7a Current):**
  - `72` main scenes, `3` epilogue scenes, `10` case variants, `115` unique frozen reference catalogue entries (all SHA-256 hashes intact).
  - **`439`** global multi-node conversation nodes (**`997`** authored choices across **`71`** migrated sequential scenes + **`4`** explicit mutual decision scenes; **`0` placeholders**).
  - `0` dangling nodes, `0` dead ends across **864** clinical/handover/backup/contamination state permutations.

## 2. Automated Test Suite (`npm test`)
- **Result:** **43 / 43 PASS** (`tests/engine.test.mjs`, `tests/server.test.mjs`, `tests/v05.test.mjs`, `tests/v054.test.mjs`, `tests/v06.test.mjs`, `tests/v061.test.mjs`, `tests/v07a.test.mjs`), 0 failures (executed on V0.7a).
- **New V0.7a Core Interactive Medical Engine Tests (`tests/v07a.test.mjs` — 4/4 PASS):**
  - `V0.7a-1`: Interactive 4-lead ECG placement rejects invalid/incomplete regions with `lead_off_artefact`, enforces exclusive procedure locks, deducts electrodes idempotently, and connects ECG on completion.
  - `V0.7a-2`: Interactive SpO₂/NIBP setup, procedure interrupt/resume, reconnect state persistence mid-procedure, and authoritative abandonment/cancellation.
  - `V0.7a-3`: Fictional medication preparation (`support_a`) enforces independent partner verification (self-verify rejected), clinical-lead administration gate (Liv), idempotent vial+syringe consumption, and double-administration prevention.
  - `V0.7a-4`: Persistent inventory movement, PAX bag supply transfer, functional device controls (ACCUVAC, MEDUMAT, Oxygen, Kartsana Stretcher), cooperative movement, and MDT/radio actions independent of conversational turn.
- **Live Two-Browser Edge CDP Acceptance Demo (`scratch/verify_v07a_browsers.mjs` — PASS):**
  - Verified live across two independent Edge browser contexts (Michael & Liv): PAX bag supply transfer, device controls (ACCUVAC), MDT pre-alert, cooperative Kartsana stretcher procedure with interrupt → full page reload reconnect → resume → partner verify → dock, and granular decon UI (`docs/screenshots/v07a_*.png`).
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
