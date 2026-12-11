# Test Report — Chapter 8 Pilot (V0.5)

> **Status:** All automated validators, unit/integration tests, and live two-browser CDP checks pass on V0.5. **The Chapter 8 user approval gate remains CLOSED** pending personal user playtest.

## 1. Content & Continuity Validator (`node scripts/validate.mjs`)
- **Result:** `PASS` (exit code 0)
- **Validated (V0.5.2 Current):**
  - `72` main scenes, `3` epilogue scenes, `10` case variants, `115` unique frozen reference catalogue entries (all SHA-256 hashes intact).
  - `211` V0.5.2 Chapter 8 conversation nodes, `497` authored choices (`61` conditional), `95` reading-paced automatic reaction beats (`680–1800 ms`), `25` distinct subjects.
  - `0` dangling nodes, `0` dead ends across **864** clinical/handover state permutations (`handoverLead`, `temptedRush`, enquiries, observations, treatment/adverse state, stability).
  - `0` banned/fourth-wall phrases (`pretzels`, `door`, `assessment panel`, `missed on the panel`).
  - `0` prohibited assets (`X05P`–`X05W`, `X05M`, `X05V`).
  - All `expression` tags validated against the 12 authored moods; all `choiceStyle` values validated against the 5 contextual styles (`banter`, `rapid`, `personal`, `clinical`, `handover`).

## 2. Automated Test Suite (`npm test`)
- **Result:** **26 / 26 PASS** (`tests/engine.test.mjs`, `tests/server.test.mjs`, `tests/v05.test.mjs`), 0 failures.
- **V0.5 / V0.5.2 Acceptance & Regression Tests (`tests/v05.test.mjs` — 11/11 PASS):**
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
  11. `V0.5.2-11`: NIBP cycle progress updates continuously across 500 ms telemetry frames and all `autoExchange` delays are reading-paced (`680–1800 ms`).

## 3. Nine Handover & Playthrough Scenarios Verified

| # | Scenario | Variant | Handover Outcome | Notes |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Attentive + Extended `08.01` + Multi-Stage Tx + Detailed Handover | `evening_b` | `excellent_detailed` (clean path) / `conflicting_accounts` (if timeline guessed) | Full 6-phase run; measured phase split: 23.6% A, 32.5% B+C, 10.0% D, 26.6% E, 7.2% F |
| 2 | Attentive Crew + Concise Handover | `evening_a` | `concise_sufficient` | Concise handover succeeds cleanly on verified stable patient |
| 3 | Distracted Crew + Detailed Attempt (Honest) | `evening_a` | `significant_omissions` / `incomplete_honest` | Selecting detailed does not guarantee success without baseline |
| 4 | Distracted Crew + Rushed Handover | `evening_a` | `significant_omissions` | Sister Katja probes and notes missing workup |
| 5 | Asymmetric Partner Recovery (Liv rushes, Michael recovers) | `evening_a` | `excellent_detailed` | `partner_recovery` claim logged; documented chart facts recover handover |
| 6 | Unverified Claims / Bluffing | `evening_a` | `unverified_claims` | Herr Lindner and Schwester Katja immediately catch fabricated history |
| 7 | Transport Delay + Honest Uncertainty | `evening_b` | `uncertainty_requiring_clarification` | Triggers `"Oh nooo."` realization and honest acknowledgement |
| 8 | Michael-Led Dare (`08.09`) + Conflicting Timeline | `evening_a` | `conflicting_accounts` | `handoverPlan.leadSpeaker = michael` verified end-to-end |
| 9 | Neglected Deterioration + Rushed Handover | `evening_c` | `professional_concern` | Critical alarm (`< 36`) interrupts transport into `08.09` |

## 4. Live Two-Browser CDP Measurements (`verify_v05_browsers.mjs`)
Executed with two isolated headless Chrome browser contexts (Michael & Liv) connected to `src/server.mjs` over HTTP + SSE:

- **Waveform Canvas Frame Rate:** **60 FPS** measured over 2000 ms (`requestAnimationFrame`).
- **Live SSE Numerical Telemetry Cadence:** **6 frames in 3.2 s**, intervals `[500, 513, 514, 516, 529] ms` (**mean 514 ms, median 514 ms**).
- **Input Focus Retention:** **`true`** — focused control retained focus across 2200 ms of continuous 500 ms telemetry updates without DOM rebuild disruption.
- **Viewport & Layout Checks (0 vertical scroll, 0 runtime console errors):**
  - `1920×1080` (`08.01` Michael/Liv `banter`, `08.03` Corpuls Monitor/Trends/Sensors, `08.10` `handover` clipboard, Review & Highlights): `scrollHeight === 1080`, `noVerticalScroll: true`.
  - `1600×900` (`08.02` curbside arrival `banter`): `scrollHeight === 900`, `noVerticalScroll: true`.
  - `1366×768` (`08.04` multi-stage treatment `clinical`, `08.07` blurred distraction `personal` with `mood: cheeky`): `scrollHeight === 768`, `noVerticalScroll: true`.
- **Console / Page Exceptions:** **0**.

## 5. Known Limitations & Resolved V0.5.2 Defects
- **Resolved in V0.5.2:**
  - **Sensors tab NIBP cycle `%`:** Now updates live in-place (`#cp-sensor-nibp-detail`, `#cp-sensor-nibp-fill`) on every 500 ms SSE telemetry frame without DOM rebuild or focus loss.
  - **Duplicate treatment administration audio:** Start of administration now plays a soft `'confirm'` cue in `media_director.js`, while `'administered'` plays strictly once per unique completed intervention via `seenInterventions` deduplication in `app.js`.
- **Remaining Limitations:**
  - **Placeholder artwork:** `08.03`, `08.04` and `08.10` use clearly labelled temporary location staging cards rather than finished interior artwork; all stills use subtle CSS framing, not generated video animation.
  - **Fictional clinical model:** Not clinically validated; requires qualified German/Frankfurt medical review before real drugs/doses are introduced.
