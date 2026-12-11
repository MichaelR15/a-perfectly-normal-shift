# A Perfectly Normal Shift — Definitive V0.5 Design Document

> **Authority:** This document defines the **V0.5 Gameplay, Dialogue, Clinical Realism and Cinematic Quality Refinement** of the Chapter 8 pilot. It builds directly upon V0.4 (`be21ce0`, tagged `v0.4-baseline-checkpoint`) and supersedes conflicting earlier specifications while preserving all compatible V0.3/V0.4 rules.
> **Gate Status:** The Chapter 8 approval gate remains **CLOSED**. Other chapters are not expanded until the user personally playtests and approves the Chapter 8 pilot.

## 1. Core Creative & Technical Pillars Preserved
- Two independently controlled players (Michael and Liv) with separate authentication tokens and private unselected dialogue options.
- Server-authoritative state machine (`src/engine.mjs`), deterministic replay (`seed`), SSE real-time updates, and asynchronous persistence.
- Text-only dialogue (no synthetic character voices); German patient/dispatch/hospital lines with English translations; English banter between Michael and Liv.
- Immutable 115-entry reference catalogue with SHA-256 verification; prohibited assets (`X05P`–`X05W`, `X05M`) strictly blocked; no kissing, explicit sexual dialogue, romance scores, or forced intimacy; opt-outs respected.
- All clinical cases, vitals, waveforms and treatments are **SIMULATED / FICTIONAL TEST DATA** pending qualified German/Frankfurt clinical review.

## 2. V0.5 Architectural Upgrades

### 2.1 Deepened Multi-Node Conversation Graph (`content/chapter8_v05.json`, `src/conversation.mjs`)
- Expanded from 116 nodes / 258 choices (V0.4) to **211 nodes / 497 choices (61 conditional) / 95 reading-paced automatic reaction beats (`680–1800 ms`)** across **25** distinct conversational subjects (`08.05`–`08.09` transport expanded to 89 nodes / 191 choices).
- **No blind convergence:** Pre-handover choices in `08.09` persist `convMemory.handoverPlan { leadSpeaker, style, temptedRush }`, dynamically switching who opens the `08.10` handover (`pF_01_m_opening_style` for Michael vs `pF_01_l_opening_style` for Liv).
- **Structured conversation memory:** Extended with `promises`, `funnyMistakes`, `achievements`, `declined`, `challenges`, `jokes`, `unfinishedTopics`, and `handoverPlan`, wired to 12+ condition evaluators (`hasPromise`, `hasFunnyMistake`, `handoverLead`, `temptedRush`, `hasCompleteBaseline`, `adverseOccurred`, etc.).
- **Editorial authenticity:** Removed invented real-world memories (bakery/glass door); anchored callbacks to established shared jokes (`RV Cooked`, `Minecraft`, `IgM/IgG`, `Britishness`, `questionable German`, `Prince Corny`, `innocence` challenges); validator enforces blocklist.
- **Reading time vs. clinical time:** `conv.idleSeconds` (reset on any player reply, clinical task, or monitor action) is decoupled from `patient.age` and `conv.elapsedSeconds`. Phase A (`08.01`) supports flexible active chatting (`idleArrivalSeconds: 95`, `maxDurationSeconds: 260`), allowing 15-turn / 21-line conversations before arrival.

### 2.2 Staged Automatic Beat Reveal & Contextual Layouts (`public/app.js`, `public/media_director.js`, `public/style.css`)
- Conversation lines and choices carry explicit `expression` metadata (12 authored moods: `calm`, `serious`, `concerned`, `glare`, `talking`, `cheeky`, `smirk`, `laugh`, `surprised`, `flustered`, `deadpan`, `warm`) and `delayMs` pacing hints.
- `resolveExpression` prefers explicit metadata over text heuristics.
- New dialogue lines and automatic micro-reactions (`Impossible.`, `WOWWWW.`, `EXCUSE ME?`) reveal sequentially in a staged queue so players read each beat cleanly before choices appear (instant under `prefers-reduced-motion` or click-to-skip; deduplicated across SSE re-renders).
- Every node specifies `choiceStyle` (`banter`, `rapid`, `personal`, `clinical`, `handover`), driving distinct layout treatments (`data-choice-style`) rather than a single static rectangular panel.

### 2.3 Multi-Stage Cooperative Treatment & Expanded Corpuls Monitor (`src/clinical.mjs`, `src/engine.mjs`, `public/monitor_canvas.js`)
- **Five-stage treatment workflow (`treatment_stage`):**
  1. `select` (Liv — clinical lead chooses fictional agent, dose, route).
  2. `verify_contra` (either player cross-checks recorded history/flags).
  3. `prepare` (either player — e.g., Michael — prepares kit & line over a timed task).
  4. `administer` (Liv — authorises and administers after preparation; records full provenance: `administeredBy`, `preparedBy`, `contraVerified`, `contraVerifiedBy`, `bpAtAdmin`, `obsAgeAtAdmin`).
  5. `note_response` (either player documents response or recognises adverse effect).
- **Repeat-treatment guardrails:** `canAdministerMoreTreatments(p)` prevents stacking during active ramps, caps interventions at 3, and requires observable drift + reassessment before repeating an active agent.
- **Corpuls-inspired monitor:** Displays **MAP** alongside NIBP, maintains 250 ms server simulation / 500 ms SSE numerical telemetry / continuous `requestAnimationFrame` waveforms, and provides **Monitor / Trends / Sensors** tabs without hiding the compact monitor during drawer use.
- **Procedural WebAudio profiles:** Distinct non-voice synthesized cues for incoming messages, committed replies, completed tasks, NIBP cuff inflation, medium vs. critical alarms, treatment administration, and scene transitions, with mute/volume controls.

### 2.4 Interactive 8-Outcome Hospital Handover (`08.10`)
- Evaluates actual gameplay state (obtained enquiries, observation count, transport delay, adverse events, partner recovery, unverified bluffs, and conflicting claims) into **8 distinct classifications**:
  1. `excellent_detailed`
  2. `concise_sufficient`
  3. `incomplete_honest`
  4. `uncertainty_requiring_clarification`
  5. `conflicting_accounts`
  6. `unverified_claims`
  7. `significant_omissions`
  8. `professional_concern`
- Case-exact `handoverFacts` (`onset`, `symptoms`, `meds`, `prior`, `exam`) for `evening_a`, `evening_b` and `evening_c` are interpolated only when genuinely asked; otherwise placeholders render `"unverified"`.

## 3. Incident Lifecycle & Measured Pacing Targets
- **Phase A (`08.01`)** — Dispatch & Response Journey (target ~25%; measured 23.6% in extended playthrough).
- **Phase B (`08.02`) + Phase C (`08.03`)** — Arrival, Equipment & Flat Assessment (target ~25%; measured 32.5%).
- **Phase D (`08.04`)** — On-Scene Care & Transfer Prep (target ~15%; measured 10.0%).
- **Phase E (`08.05`–`08.09`)** — Loading, Transport, Proximity & Competing Priorities (target ~25%; measured 26.6%).
- **Phase F (`08.10`)** — Interactive Notaufnahme Handover & Optional Debrief / Personal Highlights (target ~10%; measured 7.2%).

## 4. Acceptance Criteria & Approval Gate
- All automated validators (`node scripts/validate.mjs`) and tests (`npm test`, including `tests/v05.test.mjs`) must pass.
- Two-browser live CDP verification across 1920×1080, 1600×900 and 1366×768 with measured FPS, SSE telemetry cadence, and focus retention.
- Clean privacy scan (no credentials, session tokens, `.local` saves, raw private chats, or restricted reference files tracked in Git).
- **User approval required** via personal playtest before any work on Chapters 1–7 or 9–10.

## 5. V0.5.2 Mature Comedy-Drama, Physical Comedy & Post-Gate Creative Plan
- **Voice, Variety & Rhythm Applied in Chapter 8 (`211` nodes, `497` choices, `95` reading-paced beats, `25` subjects):**
  - Expanded beyond innocence/competence jokes into original adult comedy: cooking/casserole double-meaning reversal (`08.01`), British apology reflex vs German *Stoßlüften* (`08.06`), Liv-initiated first-date red-flags & smoothness banter (`08.07`), and late-transport apocalypse-RTW / meal-deal hypotheticals (`08.08`).
  - Strictly non-sexual accidental physical comedy (`curb_handle_brush`, `curb_pouch_catch`, `seat_shoulder_brush`, `pen_catch_proximity`, `glovebox_catch_elbow`) plus resolved optional gestures (`m_mock_salute_c3`, `pE2_05_m_fistbump_resolve`), always with clean opt-outs and observable patient cue gating.
- **Post-Gate Creative Plan for Remaining Chapters (NOT implemented until Chapter 8 is approved):**
  - **Chapters 1–2 (Station & Morning Drive):** Establish the dry-humour / "well-behaved" dynamic and running jokes naturally before any clinical urgency.
  - **Chapter 3 & Chapter 6 (First & Major Incidents):** Apply the 6-phase incident lifecycle; suspend cheeky humour completely during the major trauma incident (Section 20), returning to natural decompression banter afterwards.
  - **Chapter 4–5 (Afternoon Break — Section 19):** Longest optional personal comedy branches (no active patient) featuring innocence challenges, unexpected reversals, and ordinary physical comedy.
  - **Chapter 9 & Optional Epilogue (Sections 26–27):** Station-bay wrap-up and optional extended epilogue paying off shift-long callbacks (who won the innocence trial, who moved first, unfinished cab arguments) with zero compulsory romance or kissing.

