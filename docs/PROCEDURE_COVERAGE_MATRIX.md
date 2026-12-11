# V0.7.1 Comprehensive Procedure Coverage Matrix (Auto-Calculated from Source)

> Generated from src/clinical.mjs, src/procedures.mjs, src/inventory.mjs, src/engine.mjs, and all 71 migrated sequential scenes.
> **Clinical Validation Gate:** CLOSED — all drug labels, protocols, and anatomical schematics remain fictional prototype data pending qualified German/Frankfurt clinical review.

| Task ID | Category | Scenes Used | V0.7.1 Server Status | Authoritative Replacement / Mechanics | Tests |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `monitor_check` | Retired Physical | 02.01 | **RETIRED & REJECTED** (hidden from UI) | `inventory:move_equipment` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `connection_check` | Retired Physical | 02.02 | **RETIRED & REJECTED** (hidden from UI) | `spo2_nibp_setup` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `supply_check` | Retired Physical | 02.03 | **RETIRED & REJECTED** (hidden from UI) | `inventory:transfer_item` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `restock` | Retired Physical | 02.03, 04.02, 07.01, 09.01 | **RETIRED & REJECTED** (hidden from UI) | `decon_cleanup` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `ppe_check` | Retired Physical | 02.05 | **RETIRED & REJECTED** (hidden from UI) | `decon_cleanup` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `scene_check` | Environmental / Position | 03.02, 06.02 | **ACTIVE** (brief contextual action) | Contextual scene/position check | 7, V0.7.1-6, V0.7.1-7 |
| `equipment_ready` | Retired Physical | 03.02, 06.05, 06.10, 06.12 | **RETIRED & REJECTED** (hidden from UI) | `inventory:move_equipment` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `history` | Verbal / MDT | 03.03, 03.05 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `assessment` | Retired Physical | 03.03, 03.04, 06.03, 06.04, 06.08 | **RETIRED & REJECTED** (hidden from UI) | `physical_assessment` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `measure` | Timed Measurement | 03.04, 06.06 | **ACTIVE** (requires nibpCuffApplied) | spo2_nibp_setup + live Corpuls NIBP cuff cycle | 8, 12, V0.5.2-11, V0.7.1-1 |
| `reassess` | Timed Measurement | 03.06, 03.09, 06.07, 06.14, 06.15 | **ACTIVE** (requires nibpCuffApplied) | spo2_nibp_setup + live Corpuls NIBP cuff cycle | 8, 12, V0.5.2-11, V0.7.1-1 |
| `share_findings` | Verbal / MDT | 03.05, 03.07, 06.05, 06.07, 06.09, 06.13, 08.05, 08.06, 08.07, 08.08, 08.09 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `lead_review` | Verbal / MDT | 03.07, 06.09, 06.15, 08.09 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `movement_plan` | Retired Physical | 03.08, 06.11 | **RETIRED & REJECTED** (hidden from UI) | `patient_movement` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `handover` | Verbal / MDT | 03.10, 06.16, 08.10 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `urgent_support` | Verbal / MDT | 06.04, 06.08, 06.10, 06.14, 08.09 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `review_mdt_notes` | Verbal / MDT | 03.01, 06.01, 08.01 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `prep_gloves_radio` | Environmental / Position | 03.01, 06.01, 08.01 | **ACTIVE** (brief contextual action) | Contextual scene/position check | 7, V0.7.1-6, V0.7.1-7 |
| `check_access_route` | Environmental / Position | 08.02 | **ACTIVE** (brief contextual action) | Contextual scene/position check | 7, V0.7.1-6, V0.7.1-7 |
| `grab_corpuls` | Retired Physical | 08.02 | **RETIRED & REJECTED** (hidden from UI) | `inventory:move_equipment` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `grab_pax_bags` | Retired Physical | 08.02 | **RETIRED & REJECTED** (hidden from UI) | `inventory:retrieve_bag` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `ring_buzzer_enter` | Environmental / Position | 08.02 | **ACTIVE** (brief contextual action) | Contextual scene/position check | 7, V0.7.1-6, V0.7.1-7 |
| `ask_onset` | Verbal / MDT | 08.03 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `ask_symptoms` | Verbal / MDT | 08.03 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `ask_meds_allergies` | Verbal / MDT | 08.03, 08.04 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `ask_prior_episodes` | Verbal / MDT | 08.03, 08.04 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `check_environment` | Environmental / Position | 08.03 | **ACTIVE** (brief contextual action) | Contextual scene/position check | 7, V0.7.1-6, V0.7.1-7 |
| `attach_spo2` | Retired Physical | 08.03 | **RETIRED & REJECTED** (hidden from UI) | `spo2_nibp_setup` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `attach_ecg` | Retired Physical | 08.03 | **RETIRED & REJECTED** (hidden from UI) | `ecg_placement` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `nibp_measure` | Timed Measurement | 08.03, 08.04, 08.05, 08.06, 08.07, 08.08, 08.09 | **ACTIVE** (requires nibpCuffApplied) | spo2_nibp_setup + live Corpuls NIBP cuff cycle | 8, 12, V0.5.2-11, V0.7.1-1 |
| `exam_perfusion` | Environmental / Position | 08.03, 08.04, 08.06, 08.07, 08.08 | **ACTIVE** (brief contextual action) | Contextual scene/position check | 7, V0.7.1-6, V0.7.1-7 |
| `exam_orthostatic` | Environmental / Position | 08.03 | **ACTIVE** (brief contextual action) | Contextual scene/position check | 7, V0.7.1-6, V0.7.1-7 |
| `position_supine` | Environmental / Position | 08.04, 08.05, 08.07 | **ACTIVE** (brief contextual action) | Contextual scene/position check | 7, V0.7.1-6, V0.7.1-7 |
| `verify_contraindications` | Environmental / Position | 08.04, 08.05, 08.06, 08.09 | **ACTIVE** (brief contextual action) | Contextual scene/position check | 7, V0.7.1-6, V0.7.1-7 |
| `prep_access_kit` | Retired Physical | 08.04, 08.09 | **RETIRED & REJECTED** (hidden from UI) | `med_preparation` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `prep_carry_transfer` | Retired Physical | 08.04 | **RETIRED & REJECTED** (hidden from UI) | `patient_movement` (SVG/inventory workspace) | V0.7.1-1, V0.7a-1..4, V0.7b-1..4 |
| `check_patient_verbal` | Verbal / MDT | 08.05, 08.06, 08.07, 08.08, 08.09 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |
| `pre_alert_hospital` | Verbal / MDT | 08.08, 08.09 | **ACTIVE** (dialogue/MDT appropriate) | Verbal enquiry / MDT radio / handover | V0.5-5, V0.6.1-1, V0.7a-4 |

## Summary
- **Retired legacy physical task bypasses:** 14 (all rejected server-side & removed from view().scene.tasks)
- **Legacy combined treatment endpoint:** RETIRED & REJECTED server-side
- **Active-drug treatment_stage bypass:** REJECTED server-side (must use interactive med_preparation with mandatory expectedRev, transactional inventory check, and independent partner verification; conservative monitor_hold preserved)
- **mountAmbulanceSensors auto-connect:** REMOVED (unattached sensors remain disconnected on transport entry)
- **Clinical scenes integrated:** 44 / 44 (0 v07ClinicalPlaceholder flags remaining)
