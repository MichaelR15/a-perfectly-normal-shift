# Clinical Simulation Audit — Chapter 8 Pilot (V0.5)

> **Important Notice:** All clinical cases, physiological parameters, waveforms and treatment protocols in this build are **SIMULATED / FICTIONAL TEST DATA** for game-design prototyping only. They are **not** medical advice and have **not** undergone qualified German/Frankfurt clinical review.

## 1. Architecture Verified
- **Coupled Fictional Physiological Model (`src/clinical.mjs`)**: Separates true underlying physiology (`preload`, `vascularTone`, `perfusion`, `oxygenation`, `sympatheticDrive`, `rhythm`) from sensor-derived live observations (`hr`, `spo2`, `rr`, `map`), intermittently measured cuff readings (`bp`, `measurementAge`), recorded `observationLog`, `findings`, `enquiriesAsked`, `treatmentLog`, `adverseEvents`, and `outcome`.
- **Independent Timing (`src/engine.mjs`)**:
  - Server simulation tick: **250 ms** (`SIM_STEP_MS = 250`).
  - Numerical telemetry broadcast (SSE `telemetry` frames): **500 ms** (`TELEMETRY_MS = 500`).
  - Waveform rendering (`public/monitor_canvas.js`): continuous `requestAnimationFrame` canvas sweep driven by live HR, SpO₂, RR, rhythm and perfusion amplitude.
  - Reading/idle conversation timers (`conv.idleSeconds`) are decoupled from clinical time (`patient.age`) and pause cleanly on accessibility pause or disconnect.
- **Non-Continuous NIBP & MAP**: Blood pressure (`bp`) and Mean Arterial Pressure (`map`) remain `null` until an oscillometric cuff cycle completes, stay constant between cuff cycles, and update only on manual NIBP trigger or configured Auto-NIBP intervals.

## 2. Three-Variant Physiological Behaviour (Measured Over 120 s Untreated)
Measured via automated engine audit (`tests/engine.test.mjs`, `tests/v05.test.mjs`, and `v05_narrative_clinical_audit.mjs`, seed `9001`):

| Variant | Case Profile | Start HR / SpO₂ / BP (MAP) | +120 s Untreated HR / SpO₂ / BP (MAP) | Distinct Live HR Values (30 s @ 500 ms) | Behaviour Verified |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `evening_a` | Stable positional dizziness (no flag) | `78 / 98% / 123/78 (93)` | `77 / 98% / 123/78 (93)` | 5 | Natural sinus micro-variation; **zero artificial deterioration**; NIBP unchanged between cycles. |
| `evening_b` | Recurrent GI-loss presyncope (flag `F1`) | `89 / 97% / 112/73 (86)` | `94 / 97% / 112/73 (86)` | 7 | Gradual upward HR drift & preload depletion; responds positively to `support_a` (`A2 · Route X`). |
| `evening_c` | Acute unprovoked weakness / clammy (flag `F2`) | `98 / 96% / 107/70 (82)` | `113 / 93% / 107/70 (82)` | 9 | Progressive deterioration; `support_a` is contraindicated (triggers adverse event); critical stability `< 36` interrupts active conversation into `08.09`. |

## 3. Multi-Stage Cooperative Treatment Workflow (V0.5)
Replaced the single-click V0.3/V0.4 treatment trigger with a five-stage server-authoritative workflow (`treatment_stage`):
1. **Select (`select`)** — Liv (clinical lead) selects fictional agent, dose and route; Michael cannot override clinical lead selection.
2. **Verify Contraindications (`verify_contra`)** — Either player cross-checks recorded history/flags (`F1`/`F2`/allergies) and logs `contraVerifiedBy`.
3. **Prepare (`prepare`)** — Either player (e.g., Michael) prepares the kit & line over a timed task (`prepDurationSeconds`, e.g. `3.4 s`), recording `preparedBy`.
4. **Administer (`administer`)** — Liv authorises and administers over `adminDurationSeconds` (`2.2 s`); requires prior preparation when `prepRequired: true`; records full provenance (`administeredBy`, `preparedBy`, `contraVerified`, `contraVerifiedBy`, `bpAtAdmin`, `obsAgeAtAdmin`).
5. **Monitor & Note Response (`note_response`)** — Either player logs physiological response or flags an adverse effect (`adverseRecognised`).

### Repeat Intervention Guardrails
- `canAdministerMoreTreatments(p)` blocks stacking during an active ramp, caps total interventions at 3, and requires observable drift + reassessment before repeating an active agent (preventing arbitrary stability-farming while allowing rescue protocol after a contraindicated intervention).

## 4. Handover Provenance & Case-Exact Facts
- All three variants define distinct `handoverFacts` (`onset`, `symptoms`, `meds`, `prior`, `exam`) in `content/clinical_cases.json`.
- Template placeholders (`{{onsetSummary}}`, `{{medsSummary}}`, etc.) in `08.10` resolve **only** to facts genuinely obtained via patient enquiries (`ask_onset`, `ask_meds_allergies`, `ask_prior_episodes`, `exam_perfusion`); unasked facts render as `"unverified"` and never leak into dialogue.
- Documented observations (`observationLog`) remain permanently accessible via `handover` review and are never artificially erased to manufacture failure.
- Verified across all 8 handover outcome classifications (`excellent_detailed`, `concise_sufficient`, `incomplete_honest`, `uncertainty_requiring_clarification`, `conflicting_accounts`, `unverified_claims`, `significant_omissions`, `professional_concern`).

## 5. Known Clinical Limitations
- **Fictional formulary only:** `support_a`, `support_b` and `conservative_monitor` are placeholder test agents. Real German/Frankfurt *Notfallsanitäter* protocols, medications, doses and contraindication algorithms require qualified clinical review before implementation.
- **Schematic waveforms:** ECG, pleth and respiratory sweeps reflect simulated HR/SpO₂/RR/rhythm schematically and are not clinically validated rhythm synthesis.
- **Compressed game-pace timings:** Task durations (2–6 s) and Auto-NIBP intervals (60 s) are tuned for interactive pacing, not real-world clinical timing standards.
