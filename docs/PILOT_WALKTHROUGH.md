# Chapter 8 Pilot Walkthrough — V0.5

> **Gate Notice:** This walkthrough documents the V0.5 Chapter 8 pilot candidate across both player perspectives (**Michael** and **Liv**) and three tested desktop viewports (`1920×1080`, `1600×900`, `1366×768`). The pilot is **not** approved until personally playtested by the user.

## 1. Phase-by-Phase Visual & Gameplay Walkthrough

### Phase A (`08.01`) — Extended Dispatch & Response Journey (`1920×1080`)
- Liv drives `F-RK 9202` across the Main (`D05`); Michael is passenger. No patient monitor is active yet.
- Five distinct openers branch into up to **15 player turns (21+ spoken lines)** across three optional mid-drive sub-threads (innocence trial, Minecraft/gaming disasters, IgM/IgG pop quiz) separated by natural environmental beats (Untermainbrücke tram signal).
- `data-choice-style="banter"` renders rounded conversational chips; only the active speaker sees choices while the partner watches with zero exposure of private options.
- Staged reveal displays automatic micro-reactions (`Impossible.`, `WOWWWW.`) one beat at a time with explicit character expression portraits.

![08.01 Phase A Liv Banter Choices (1920x1080)](./screenshots/v05_0801_phaseA_liv_choices_1920.png)

### Phase B (`08.02`) — Rain-Slicked Curbside Arrival (`1600×900`)
- Arrival at Schweizer Straße 14 (`D07`); unlatching the portable Corpuls C3 & PAX jump bag triggers natural accidental hand contact (`pB_02_m_curb_brush`) with varied follow-up reactions before entering the Altbau stairwell.

![08.02 Phase B Curbside Arrival (1600x900)](./screenshots/v05_0802_phaseB_curbside_1600.png)

### Phase C (`08.03`) — Flat Contact, Case-Specific Assessment & Corpuls Monitor (`1920×1080`)
- Clearly labelled temporary residential staging card (no RTW interior substituted).
- Patient starts **leads-off** (`HR/SpO₂/BP = null`); Michael and Liv independently connect SpO₂, 4-lead ECG, cycle NIBP, and ask granular German/English enquiries (`onset`, `symptoms`, `meds_allergies`, `prior_episodes`, `perfusion`).
- Compact permanent Corpuls C3 remains docked upper-left; expanding it reveals **MAP**, live 60 FPS waveforms (`SIMULATED · SCHEMATIC`), and **Monitor / Trends / Sensors** tabs.

![08.03 Phase C Expanded Corpuls Monitor with MAP (1920x1080)](./screenshots/v05_0803_corpuls_monitor_map_1920.png)
![08.03 Phase C Corpuls Trends Tab (1920x1080)](./screenshots/v05_0803_corpuls_trends_1920.png)

### Phase D (`08.04`) — On-Scene Care & Five-Stage Cooperative Treatment (`1366×768`)
- `data-choice-style="clinical"` switches to compact tactical monospace choices.
- Both crew members participate in the **Five-Stage Treatment Workflow** (`Select` → `Verify contraindications` → `Prepare` → `Administer` → `Note response`): Liv selects the fictional protocol, Michael verifies contraindications and prepares the kit, and Liv authorises administration with full provenance logged.
- Supporting driver **Jonas** announces curbside arrival over radio (off-camera) before transport.

![08.04 Phase D Multi-Stage Treatment Stepper (1366x768)](./screenshots/v05_0804_phaseD_treatment_stepper_1366.png)

### Phase E (`08.05`–`08.09`) — Rear-Compartment Transport, Proximity & Blurred Choices (`1366×768`)
- Resumes interrupted cab subjects (`08.05`), introduces natural seated accidental contact (`08.06`), and moves into `08.07` where **all conversational choices are personal** (`data-choice-style="personal"`) while clinical tools and the compact Corpuls C3 remain independently usable.
- On deteriorating cases (`evening_c`), crossing critical stability `< 36` interrupts banter into `08.09`.
- Pre-bay teasing in `08.09` sets `handoverPlan.leadSpeaker` (`liv` or `michael`), genuinely changing who leads `08.10`.

![08.07 Phase E Blurred Personal Choices (1366x768)](./screenshots/v05_0807_phaseE_blurred_1366.png)

### Phase F (`08.10`) — Interactive Notaufnahme Handover & End-of-Shift Review (`1920×1080`)
- `data-choice-style="handover"` presents a paper-style `HANDOVER · SBAR` clipboard with **Consult Corpuls chart** access.
- Case-exact `handoverFacts` only appear if genuinely asked; bluffing is caught immediately by Herr Lindner and Schwester Katja (`unverified_claims`), while attentive partners can recover a rushed opening (`partner_recovery`).
- Concludes with both **Optional Clinical & Teamwork Debrief** (distinguishing underlying case severity from avoidable process gaps) and **Optional Personal & Crew Highlights** (ungraded, reflecting actual playthrough events).

![08.10 Phase F Handover Clipboard (1920x1080)](./screenshots/v05_0810_phaseF_handover_1920.png)
![V0.5 End-of-Shift Review & Highlights (1920x1080)](./screenshots/v05_review_debrief_highlights_1920.png)
