# V0.7a Comprehensive Procedure Coverage Matrix (All Chapters Including Chapter 8)

> Generated from `src/clinical.mjs`, `src/procedures.mjs`, `src/inventory.mjs`, and all 71 migrated sequential scenes.
> Distinguishes **verbal enquiries** (which remain dialogue-based) from **physical procedures** (which require interactive mechanics, not button-plus-timer placeholders).

| Task ID | Type | Scenes Used | Current Method | V0.7a/V0.7b Interactive Replacement | Equipment | Roles | Status |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- |
| `monitor_check` | Physical | 02.01 | Timed task button | Corpuls C3 inspection | corpuls_c3 | Michael / Liv | V0.7a inventory ready · V0.7b wiring pending |
| `connection_check` | Physical | 02.02 | Timed task button | spo2_nibp_setup / ecg_placement | corpuls_c3 | Michael / Liv | V0.7a engine ready · V0.7b wiring pending |
| `supply_check` | Physical | 02.03 | Timed task button | PAX bag compartment inspection | pax_circulation, pax_airway | Michael / Liv | V0.7a interactive PAX bags ready · V0.7b wiring pending |
| `restock` | Physical | 02.03, 04.02, 07.01, 09.01 | Timed task button | decon_cleanup (independent steps) | vehicle_locker, disinfectant_wipes, spare_uniforms | Michael / Liv | V0.7a granular decon ready · V0.7b wiring pending |
| `ppe_check` | Physical | 02.05 | Timed task button | decon_cleanup (replace_ppe) | vehicle_locker | Michael / Liv | V0.7a inventory ready · V0.7b wiring pending |
| `scene_check` | Physical | 03.02, 06.02 | Timed task button | Interactive contextual action (V0.7b) | Contextual kit | Michael / Liv | Timed placeholder — V0.7b replacement pending |
| `equipment_ready` | Physical | 03.02, 06.05, 06.10, 06.12 | Timed task button | inventory move_equipment / oxygen_ventilator_setup | pax_circulation, oxygen_unit | Michael / Liv | V0.7a engine ready · V0.7b wiring pending |
| `history` | Verbal/MDT | 03.03, 03.05 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |
| `assessment` | Physical | 03.03, 03.04, 06.03, 06.04, 06.08 | Timed task button | bleeding_control / physical exam | pax_circulation | Michael / Liv | V0.7a engine ready · V0.7b Ch3/Ch6 wiring pending |
| `measure` | Physical | 03.04, 06.06 | Timed task button | spo2_nibp_setup + live Corpuls NIBP | corpuls_c3 | Michael / Liv | V0.7a engine ready · V0.7b Ch3/Ch6 wiring pending |
| `reassess` | Physical | 03.06, 03.09, 06.07, 06.14, 06.15 | Timed task button | live Corpuls NIBP + verbal check | corpuls_c3 | Michael / Liv | V0.7a engine ready · V0.7b Ch3/Ch6 wiring pending |
| `share_findings` | Verbal/MDT | 03.05, 03.07, 06.05, 06.07, 06.09, 06.13, 08.05, 08.06, 08.07, 08.08, 08.09 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |
| `lead_review` | Verbal/MDT | 03.07, 06.09, 06.15, 08.09 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Liv (Lead) | Verbal — dialogue appropriate |
| `movement_plan` | Physical | 03.08, 06.11 | Timed task button | patient_movement | kartsana_stretcher, stair_chair | Michael + Liv (coop) | V0.7a engine ready · V0.7b scene wiring pending |
| `handover` | Verbal/MDT | 03.10, 06.16, 08.10 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |
| `urgent_support` | Verbal/MDT | 06.04, 06.08, 06.10, 06.14, 08.09 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |
| `review_mdt_notes` | Verbal/MDT | 03.01, 06.01, 08.01 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Passenger only | Verbal — dialogue appropriate |
| `prep_gloves_radio` | Physical | 03.01, 06.01, 08.01 | Timed task button | Interactive contextual action (V0.7b) | Contextual kit | Passenger only | Timed placeholder — V0.7b replacement pending |
| `check_access_route` | Physical | 08.02 | Timed task button | Interactive contextual action (V0.7b) | Contextual kit | Michael / Liv | Timed placeholder — V0.7b replacement pending |
| `grab_corpuls` | Physical | 08.02 | Timed task button | inventory move_equipment | corpuls_c3 | Michael / Liv | V0.7a inventory ready · V0.7b Ch8 migration pending |
| `grab_pax_bags` | Physical | 08.02 | Timed task button | inventory move_equipment | pax_circulation, pax_airway | Michael / Liv | V0.7a inventory ready · V0.7b Ch8 migration pending |
| `ring_buzzer_enter` | Physical | 08.02 | Timed task button | Interactive contextual action (V0.7b) | Contextual kit | Michael / Liv | Timed placeholder — V0.7b replacement pending |
| `ask_onset` | Verbal/MDT | 08.03 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |
| `ask_symptoms` | Verbal/MDT | 08.03 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |
| `ask_meds_allergies` | Verbal/MDT | 08.03, 08.04 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |
| `ask_prior_episodes` | Verbal/MDT | 08.03, 08.04 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |
| `check_environment` | Physical | 08.03 | Timed task button | Interactive contextual action (V0.7b) | Contextual kit | Michael / Liv | Timed placeholder — V0.7b replacement pending |
| `attach_spo2` | Physical | 08.03 | Timed task button | spo2_nibp_setup | corpuls_c3, spo2_wraps | Michael / Liv | V0.7a engine ready · V0.7b scene wiring pending |
| `attach_ecg` | Physical | 08.03 | Timed task button | ecg_placement | corpuls_c3, ecg_electrodes | Michael / Liv | V0.7a engine ready · V0.7b scene wiring pending |
| `nibp_measure` | Physical | 08.03, 08.04, 08.05, 08.06, 08.07, 08.08, 08.09 | Timed task button | spo2_nibp_setup + live Corpuls NIBP | corpuls_c3 | Michael / Liv | Live NIBP implemented · interactive cuff setup ready |
| `exam_perfusion` | Physical | 08.03, 08.04, 08.06, 08.07, 08.08 | Timed task button | Interactive contextual action (V0.7b) | Contextual kit | Michael / Liv | Timed placeholder — V0.7b replacement pending |
| `exam_orthostatic` | Physical | 08.03 | Timed task button | Interactive contextual action (V0.7b) | Contextual kit | Michael / Liv | Timed placeholder — V0.7b replacement pending |
| `position_supine` | Physical | 08.04, 08.05, 08.07 | Timed task button | Interactive contextual action (V0.7b) | Contextual kit | Michael / Liv | Timed placeholder — V0.7b replacement pending |
| `verify_contraindications` | Physical | 08.04, 08.05, 08.06, 08.09 | Timed task button | med_preparation (verify) | fictional protocol ref | Partner verification | V0.7a engine ready · V0.7b Ch8 migration pending |
| `prep_access_kit` | Physical | 08.04, 08.09 | Timed task button | med_preparation | pax_circulation, syringes_fictional | Michael / Liv (coop verify) | V0.7a engine ready · V0.7b Ch8 migration pending |
| `prep_carry_transfer` | Physical | 08.04 | Timed task button | patient_movement | stair_chair, kartsana_stretcher | Michael + Liv | V0.7a engine ready · V0.7b Ch8 migration pending |
| `check_patient_verbal` | Verbal/MDT | 08.05, 08.06, 08.07, 08.08, 08.09 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |
| `pre_alert_hospital` | Verbal/MDT | 08.08, 08.09 | Dialogue/timed info | Dialogue / MDT (verbal) | None / MDT | Michael / Liv | Verbal — dialogue appropriate |

## V0.7b Interactive Upgrade & Integration Summary
- **SVG Interactive Workspaces Live (`public/procedures_ui.js`):** `ecg_placement` (drag-and-drop + click SVG torso with neutral unhighlighted default targets, sensor tray, remove/reposition), `spo2_nibp_setup` (SVG arm/finger/C3 lock), `physical_assessment` (4-region SVG body map feeding `findingsLedger`), `bleeding_control` (multi-site trauma sites incl. `chest_wall_seal`), `med_preparation` (configurable agent/amount/route with syringe fill bar, immutable `verifiedSnapshot`, and automatic post-verify invalidation), `patient_movement` (2-person cooperative Kartsana stretcher), and 8-surface visual decon grid.
- **Server-Authoritative Enforcement (`src/engine.mjs`, `src/procedures.mjs`, `src/inventory.mjs`, `src/mdt.mjs`):** `expectedRev` revision checks, equipment accessibility (`retrieve_bag` required when away from rig), stretcher dock bypass blocked, standby hospital pre-alert blocked, cross-patient procedure archiving on case transitions, ongoing time-based O₂/MEDUMAT/ACCUVAC simulation, dynamic ETA supporting-resource arrival, and unified 8-outcome handover evaluation across all 3 incidents (`fall`, `trauma`, `evening`).
- **Remaining for Prompt 4 (Clinical Safety & Polish):** Qualified German/Frankfurt clinical review of all fictional drug/protocol/anatomical placeholders, playtest pacing polish, and final media shot-list lock prior to spending any of the ~£60 media budget.
