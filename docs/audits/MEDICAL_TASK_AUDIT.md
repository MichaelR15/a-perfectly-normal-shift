# Medical task and information audit

Audited all **10 procedure types**, all **38 task definitions**, direct device controls and monitor / chart surfaces. Existing task IDs, fictional agents, treatment limits, observations and detailed records are retained. New browser-started procedures use motor interactions; saved procedures retain their existing controls for checkpoint compatibility. Retired task endpoints remain retired and their replacements are listed below.

## Target production presentation: patient artwork with treatment overlays

Physical care should happen directly on generated, patient-inclusive scene artwork: pick up an electrode from a small contextual tray and drag it to the relevant body zone, hold on an examination or dressing site, or manipulate the visible support/device. Show the current step's targets and prompts only. Menus remain secondary for records, detailed reference and settings. Existing procedural illustrations are fallbacks, not the completed target artwork or its overlay integration.

The [patient treatment art specification](../production/PATIENT_TREATMENT_ART.md) defines asset composition, layer states, reviewed anchors, mobile framing and video alignment. The [scene-by-scene plan](../production/patient-treatment-art-plan.json) records conditional coverage at every active incident anchor. Clinical choices, role checks, task depth and all existing input modes must survive the presentation change.

## Procedures and current inputs

| Procedure | Physical interactions | Decisions and records retained |
| --- | --- | --- |
| 4-Lead ECG Placement (Schematic) | drag | place_region:ra; place_region:la; place_region:rl; place_region:ll; remove_region; confirm_connection |
| SpO₂ Sensor & NIBP Cuff Setup (Schematic) | steady, trace, drag | place_region:finger_sensor; place_region:upper_arm_cuff; place_region:hose_lock; confirm_connection |
| Focused Physical Assessment (Schematic) | steady | inspect_region:head_neuro; inspect_region:chest_resp; inspect_region:abdomen_pelvis; inspect_region:extremities_perfusion; complete_assessment |
| Fictional Medication Prep & Cooperative Verification | hold, sequence | select_agent; draw_syringe; label_item; verify; administer |
| Multi-Site Trauma Haemorrhage Control (Schematic) | steady, drag | treat_site:pressure; treat_site:dress |
| Oxygen / MEDUMAT / ACCUVAC Setup (Fictional) | drag, steady | attach_mask; set_flow |
| Kartsana Stretcher / Stair Chair Transfer & Securement | drag, hold, sequence, steady | deploy; verify; rails_belts; move_route:landing; move_route:stairs; move_route:courtyard_exit; move_route:ambulance_rear; dock; prepare_unload; unload; move_to_receiving; transfer_to_staff |
| Granular Decontamination & Restock | drag, trace, repeat, sequence | cleanup_step:remove_ppe; cleanup_step:dispose_supplies; cleanup_step:clean_equipment; cleanup_step:clean_stretcher; cleanup_step:clean_vehicle; cleanup_step:change_clothing; cleanup_step:replace_ppe; cleanup_step:restock_supplies; cleanup_step:confirm_readiness |
| Station Equipment & Rig Readiness Inspection | sequence, repeat | inspect_item:corpuls_battery; inspect_item:pax_seals; inspect_item:oxygen_pressure; inspect_item:ppe_stock; confirm_inspection |
| Interactive Patient Positioning (Fictional) | drag | set_position:supine; set_position:leg_elevation; set_position:semi_recumbent |

**drag**: position a connector with a held pointer, or arrow keys and Enter. **hold**: release inside the green band; Space is equivalent. **steady**: hold a pointer inside the moving guide, or hold Enter and adjust with arrow keys. **trace**: follow four marked points with a held pointer or number keys. **sequence**: engage four catches in order using clicks or number keys. **repeat**: eight separate clicks or Space presses; keyboard auto-repeat does not count. These are fictional game controls, not instruction in clinical technique.

Each interaction has visible instructions, progress, retry and task recovery. A failed attempt records no completed clinical step. The server checks the current procedure revision, actor, attempt token, elapsed simulation time and completion bounds, followed by the existing supplies, role, patient identity and step-order checks. Crew attempts have separate tokens so one player's action cannot replace the other's. The proof is not an anti-cheat recording of actual pointer motion.

## Every task definition

| Task ID | Task | Current interaction |
| --- | --- | --- |
| `monitor_check` | Identify ECG monitor | Retired endpoint; use equipment_inspection |
| `connection_check` | Check connection status | Retired endpoint; use spo2_nibp_setup |
| `supply_check` | Inspect supplies | Retired endpoint; use equipment_inspection |
| `restock` | Restore supplies | Retired endpoint; use decon_cleanup |
| `ppe_check` | Check PPE | Retired endpoint; use equipment_inspection |
| `scene_check` | Confirm scene safety | Contextual click; server-timed result (2.5 s) |
| `equipment_ready` | Prepare monitoring & response kit | Retired endpoint; use equipment_inspection |
| `history` | Take focused symptom history | Contextual click; server-timed result (3.5 s) |
| `assessment` | Perform physical assessment | Retired endpoint; use physical_assessment |
| `measure` | Run NIBP blood pressure cycle | Contextual click; server-timed result (2.5 s) |
| `reassess` | Run repeat NIBP & observation check | Contextual click; server-timed result (2.5 s) |
| `share_findings` | Cross-check findings & trend with partner | Contextual click; server-timed result (2.2 s) |
| `lead_review` | Clinical lead plan review | Contextual click; server-timed result (2.8 s) |
| `movement_plan` | Coordinate movement | Retired endpoint; use patient_movement |
| `handover` | Compile & sign receiving protocol | Contextual click; server-timed result (2.5 s) |
| `urgent_support` | Pre-alert Notaufnahme / urgent escalation | Contextual click; server-timed result (3 s) |
| `review_mdt_notes` | Read MDT dispatch details & previous call notes | Contextual click; server-timed result (2.5 s) |
| `prep_gloves_radio` | Check portable radio channel & nitrile gloves | Contextual click; server-timed result (2 s) |
| `check_access_route` | Inspect street curb clearance & Altbau stairwell | Contextual click; server-timed result (2.3 s) |
| `grab_corpuls` | Unlatch portable Corpuls C3 monitor | Retired endpoint; use inventory:move_equipment |
| `grab_pax_bags` | Shoulder PAX circulation & airway packs | Retired endpoint; use inventory:retrieve_bag |
| `ring_buzzer_enter` | Check street entrance & buzz 2. OG | Contextual click; server-timed result (2.4 s) |
| `ask_onset` | Ask how and when symptoms started | Contextual click; server-timed result (3 s) |
| `ask_symptoms` | Ask about chest pain, breathing, nausea or vision | Contextual click; server-timed result (3.4 s) |
| `ask_meds_allergies` | Ask medications, allergies & today’s fluid intake | Contextual click; server-timed result (3.8 s) |
| `ask_prior_episodes` | Ask about prior episodes & baseline health | Contextual click; server-timed result (3.3 s) |
| `check_environment` | Inspect room & bedside clues | Contextual click; server-timed result (2.6 s) |
| `attach_spo2` | Attach SpO₂ finger sensor | Retired endpoint; use spo2_nibp_setup |
| `attach_ecg` | Attach 4-lead ECG electrodes | Retired endpoint; use ecg_placement |
| `nibp_measure` | Cycle NIBP blood pressure cuff | Contextual click; server-timed result (6 s) |
| `exam_perfusion` | Check radial pulse quality, skin warmth & colour | Contextual click; server-timed result (3.6 s) |
| `exam_orthostatic` | Focused neuro & positional tolerance check | Retired endpoint; use physical_assessment |
| `position_supine` | Position flat / elevate legs for preload | Retired endpoint; use patient_positioning |
| `verify_contraindications` | Cross-check protocol flag & NIBP currency | Contextual click; server-timed result (2.2 s) |
| `prep_access_kit` | Prepare treatment kit & line (fictional) | Retired endpoint; use med_preparation |
| `prep_carry_transfer` | Prepare transfer & coordinate with driver Jonas | Retired endpoint; use patient_movement |
| `check_patient_verbal` | Ask Herr Lindner how he feels right now | Contextual click; server-timed result (2.8 s) |
| `pre_alert_hospital` | Radio pre-alert to receiving Notaufnahme | Contextual click; server-timed result (3.5 s) |

Clinical enquiries, observation cycles, radio, signing, sharing findings and reviewing a plan remain deliberate selections with timed results. Adding a dexterity test to deciding what to ask or reading a chart would obscure those decisions. Physical procedure steps now provide the motor variation. The standalone `exam_perfusion` task remains a timed check; the region-based examination provides the steady-hand interaction.

## Direct devices

| Device | Controls retained | Interaction limit |
| --- | --- | --- |
| Corpuls C3 | ECG / SpO₂ / RR / NIBP, MAP, PI, waveforms, measurement age, manual pressure cycle, automatic intervals, alarm controls, trend history, sensor setup links | Buttons / selectors; sensor fitting uses the procedure game |
| ACCUVAC | Power, catheter connection, vacuum level, active / stop, canister state | Buttons; no object-specific suction minigame |
| MEDUMAT | Power, mode, rate, volume, connection and current configuration | Buttons / selectors; no object-specific ventilator minigame |
| Oxygen | Mask, fictional flow preset, cylinder state | Direct controls retained; setup procedure adds drag / steady inputs |
| Stair chair | Deploy, two distinct crew confirmations, stow | Buttons; cannot establish a two-person carry with one confirmation |
| Stretcher | Deploy, rails, belts, docking where permitted; patient handling routed through cooperative procedure | Movement procedure includes drag, sequence, steady control and partner hold |

Device configuration is recorded as configuration. It does not imply a complete intervention or whole clinical record. Direct device controls still need bespoke equipment animation and richer object controls if they are to match the eventual video-led production. That work is **not complete**.

## Information and playability retained

- Compact care monitor: HR, SpO₂, RR, NIBP and observation age. Direct Expand access restores the full monitor.
- Full monitor: MAP, perfusion index, three schematic traces, trends, sensor states, alarm controls and manual / automatic NIBP. Unattached sensors remain OFF rather than inventing readings.
- Patient chart: obtained history, region findings, timestamped observations, interventions and recorded provenance. Unknown facts stay unknown.
- Treatment: fictional protocol reference, agent / amount / route choices, contraindication record, pressure age, supply checks, preparation, label, independent verification, Liv's authorisation and eligibility reason.
- Inventory: compartment contents and quantities, retrieval time, equipment location, supply transfers and cleanup state.
- Movement: landing / stairs or courtyard route, ambulance rear, docking, receiving-bay preparation, cooperative unloading, movement into receiving and staff transfer. The patient's location changes only after the corresponding action.
- Accessibility: keyboard alternatives, readable controls, hints, shared pause, working reading speeds, manual caption continuation and reduced motion.

The [machine-readable inventory](MEDICAL_INTERACTION_INVENTORY.json) lists every procedure step and each task's authored scene availability. The [scene media inventory](SCENE_MEDIA_AUDIT.md) and [motion coverage plan](../production/full-motion-coverage.json) include ready / working / success / retry slots for all listed procedure steps. Current interactions use purpose-built patient and equipment illustrations with versioned object targets; final cinematic footage and clinical review remain outstanding.
