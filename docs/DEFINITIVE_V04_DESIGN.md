# A Perfectly Normal Shift — Definitive Design V0.4

**Status**: Authoritative V0.4 corrective specification and Chapter 8 pilot implementation contract. Supersedes any conflicting creative or gameplay rules in V0.1–V0.3 while preserving all compatible continuity, safety, privacy, and technical foundations from [`docs/DEFINITIVE_V03_DESIGN.md`](./DEFINITIVE_V03_DESIGN.md). **Prototype awaiting personal user playtest approval at the Chapter 8 gate** — do not expand Chapters `01`–`07` or `09`–`10` beyond compatibility until approved.

---

## 1. V0.4 30-Point Redesign Traceability Contract

| Item | V0.4 Redesign Requirement | Implementation & Status |
|---|---|---|
| **R01** | Cinematic cooperative drama, not a dashboard, questionnaire, or open-world 3D simulator | Edge-to-edge fullscreen viewport (`overflow: hidden`), zero dashboard columns, two-player cooperative roles (`Michael` & `Liv`) |
| **R02** | Separate Chapter, Location, Phase, Scene, Conversation, Node, Spoken Line, Decision, Clinical Action & Environmental Event | Formalised across [`src/conversation.mjs`](../src/conversation.mjs), [`src/clinical.mjs`](../src/clinical.mjs), [`src/engine.mjs`](../src/engine.mjs), and [`content/chapter8_v04.json`](../content/chapter8_v04.json) |
| **R03** | Reusable multi-node conversation engine supporting variable-length multi-turn exchanges inside a single cinematic scene | 116 authored nodes across `08.01`–`08.10`; Phase A (`08.01`) supports 6–10+ player turns (12–16+ lines) in one scene |
| **R04** | Strict sequential turn-taking: only active speaker receives ordinary dialogue choices (`choices: []` for waiting partner) | Enforced server-side in `getAvailableNodeChoices()`; waiting client receives `choices: []` over both HTTP and SSE |
| **R05** | Immediate dialogue commitment without a separate *Confirm and continue* button on ordinary turns | Clicking a card or pressing `1`–`5` commits immediately and broadcasts via SSE (`event: state`) |
| **R06** | Exact choice-ID conditional branching (prohibit generic `banter`/`care`/`assumption` event-bucket reply maps) | Every choice transitions to an explicit `next` node or conditional `[ { when, to } ]` rule; validator rejects legacy `replies` maps |
| **R07** | Short automatic character reactions (`OI.` / `WHATTT.` / `GIHIHI.`, `Impossible.` / `WOWWWW.`) without overriding player agency | Supported via `autoExchange` and `speaker: "auto"` nodes; never makes clinical decisions or accepts affection on a player's behalf |
| **R08** | Variable conversation duration ending via clinical/environmental events or natural quiet lulls (`QUIET`) | Scenes advance via natural transition nodes, `QUIET` continuation windows, environmental arrival, or critical clinical alarms |
| **R09** | Ability for either player to disengage, change subject, or keep things professional without penalty | Grounded/quiet/redirect options authored across cab, curbside, flat, and rear-compartment scenes |
| **R10** | Stale `(scene, nodeId, nodeRev)` submission rejection & reconnect dialogue history preservation | Server validates `nodeId` and monotonic `nodeRev` on every reply; reconnect restores exact node and full `transcript` |
| **R11** | Natural, idiomatic banter between people who know each other well (short bursts, interruptions, callbacks, zero robotic clinical jokes) | Rewritten screenplay eliminating legacy telemetry-plus-joke phrasing and banning overused crutch nicknames (`tea boy`, `Princess Ego`) |
| **R12** | Balanced reciprocal character dynamic (Liv initiates slightly more cheekiness; Michael challenges, teases back & catches her off guard) | Authored across cab bets, German dare, RV driving roast, clipboard collision, upside-down pen catch, and pre-bay teasing |
| **R13** | Complete 6-phase incident lifecycle (~50% outside the rear compartment) while preserving `08.01`–`08.10` anchor IDs | Phase A Cab (`08.01`, ~25%), Phase B Curbside (`08.02`, ~10%), Phase C Flat Assessment (`08.03`, ~15%), Phase D On-Scene Care (`08.04`, ~15%), Phase E Loading/Transport (`08.05`–`08.09`, ~25%), Phase F Handover (`08.10`, ~10%) |
| **R14** | Driver safety in Phase A response journey (driver cannot operate distracting equipment or unsafe physical interactions) | `location.driverRole: "liv"` blocks `passengerOnly` MDT/radio tasks and monitor controls for Liv while Michael sits passenger |
| **R15** | Curbside arrival, equipment grab (`Corpuls C3`, `PAX` packs), stairwell entry & approved location staging | `08.02` (`D07` wet evening street) + temporary residential/hospital location staging cards for `08.03`, `08.04`, `08.10` (no fake interior reuse) |
| **R16** | Granular interactive patient assessment where Herr Lindner responds as a person in German + English subtitles | Six distinct enquiries/exams (`ask_onset`, `ask_symptoms`, `ask_meds_allergies`, `check_environment`, `exam_perfusion`, `exam_orthostatic`) + live `check_patient_verbal` |
| **R17** | On-scene contextual treatment & preparation before loading (not artificially delayed to `08.09`) + natural arrival of driver Jonas | `08.04` enables supine positioning, kit prep, stairwell transfer coordination, Jonas radio arrival, and full lead-gated protocol formulary |
| **R18** | Varied accidental physical comedy respecting seatbelts & geometry, developing over multiple turns (max 2 near-face moments, no kissing) | Locker handle brush (`08.02`) and Schaumainkai clipboard/shoulder collision (`08.06`) with multi-turn follow-ups and clean opt-outs |
| **R19** | Extremely blurred distraction sequences where ALL dialogue options sound personal while clinical tools remain independently usable | `08.07` and `08.08` present 100% conversational choices (indirect cue mentions, unverified sleep assumptions, pure banter) alongside live tools |
| **R20** | Independent physiological progression: flirting never directly harms stable patients; delays, missed cues & wrong treatments drive consequences | `stepClinicalPhysiology()` runs on an independent 250 ms server clock with zero coupling to flirtation flags |
| **R21** | Multi-variable coupled fictional physiological model replacing the single-stability-variable formula | Coupled `preload`, `tone`, `oxygenation`, `sympathetic`, `symptomLoad`, `perfusionIndex`, respiratory sinus micro-variation, and ectopy risk |
| **R22** | 250–500 ms server simulation, 500 ms numerical sync via SSE, 30–60 FPS continuous waveforms, separated async persistence | 250 ms server loop, 500 ms SSE `telemetry` stream, 60 FPS `<canvas>` sweep renderer, 3 s debounced async disk writes |
| **R23** | Dual-mode Corpuls-inspired monitor (compact permanent monitor + expanded interactive console) with non-continuous oscillometric NIBP | Compact top-left monitor never hides when drawers open; Expanded C3 console provides 3 traces, manual/Auto-NIBP (60s/120s), trend table & alarm pause |
| **R24** | Contextual lead-gated fictional formulary across on-scene & transport phases with modeled gradual responses and adverse effects | Up to 2 interventions across `08.04`–`08.09`, fresh-BP window check, gradual preload/tone ramps, and contraindication/config adverse events |
| **R25** | Differentiated realistic task durations (`2.0s`–`6.0s`) and simultaneous independent crew actions | Distinct timings per task (`prep_gloves_radio: 2.0s`, `attach_ecg: 4.8s`, `nibp_measure: 5.5s` cuff cycle) usable during partner's dialogue turn |
| **R26** | Interactive multi-question hospital handover (`08.10`) with Nurse Katja dependent on genuinely obtained/documented clinical facts | Pre-bay teasing (`08.09`) + multi-stage Nurse Katja questioning, recoverable Corpuls chart, gap realization (`"Oh."` / `"Oh nooo."`), bluff detection, and 7 outcome classifications |
| **R27** | Dynamic cinematic framing, temporary 4×3 character expression portraits, multi-line dialogue trail & unobtrusive waiting UI | Approved `EXPR_Michael_01_Master` / `EXPR_Liv_01_Master` mood portraits, 3-line trail, node-aware framing, minimal partner pill, zero face overlap |
| **R28** | Structured long-term conversation memory (jokes, subjects, compliments, touches, challenges, unfinished topics) without romance scores | `createConversationMemory()` drives cross-phase callbacks and interrupted-topic resumption (`08.01` -> `08.05`, transport -> `08.10`) with zero affection meters |
| **R29** | End-of-shift review combining Optional Clinical & Teamwork Debrief AND separate Optional Personal Highlights | Clinical debrief separates underlying illness severity from avoidable process factors; Personal Highlights lists ungraded jokes, callbacks & physical comedy |
| **R30** | Strengthened graph validator, 7-approach two-browser transcript verification, multi-viewport screenshot audit & Chapter 8 pilot gate | `scripts/validate.mjs` verifies 116 nodes across 216 clinical states; 15 automated suites + 7 live two-browser CDP playthroughs across 3 viewports |

---

## 2. Revised Chapter 8 Incident Lifecycle (6 Phases)

All 10 established Chapter 8 scene IDs (`08.01`–`08.10`) are preserved as narrative anchors while restructuring the call so roughly half of the gameplay unfolds outside the ambulance rear compartment:

```mermaid
flowchart LR
  A["Phase A (08.01, ~25%)<br/>Cab Response Drive (D05)<br/>Liv driving · Michael passenger"] --> B["Phase B (08.02, ~10%)<br/>Curbside Arrival (D07)<br/>Corpuls C3 & PAX packs"]
  B --> C["Phase C (08.03, ~15%)<br/>2. OG Flat Assessment<br/>Granular enquiries & sensor hookup"]
  C --> D["Phase D (08.04, ~15%)<br/>On-Scene Care & Jonas Radio<br/>Positioning, formulary & transfer prep"]
  D --> E["Phase E (08.05–08.09, ~25%)<br/>Rear Compartment Transport (X03–X07)<br/>Resumed jokes, collision, blurred banter"]
  E --> F["Phase F (08.10, ~10%)<br/>Notaufnahme Bay 2 Handover<br/>Interactive Nurse Katja exchange"]
```

- **Supporting Driver (`Jonas`)**: Introduced naturally over tactical radio in `08.04` arriving curbside outside Schweizer Straße 14 so both Michael and Liv can work together in the rear patient compartment during `08.05`–`08.09`. Explicitly documented as a fictional cooperative gameplay staffing arrangement.

---

## 3. Multi-Node Conversation Engine & Memory Architecture

Implemented in [`src/conversation.mjs`](../src/conversation.mjs) and [`src/engine.mjs`](../src/engine.mjs):

- **State & Revision Integrity**: Each scene initializes `state.conv` (`id`, `sceneId`, `phase`, `location`, `nodeId`, `nodeRev`, `prevChoiceId`, `exchangeCount`, `quiet`, `history`). Every transition increments `nodeRev`; any `POST /api/action` carrying a stale `nodeId` or `nodeRev` is rejected with HTTP `400`, preventing duplicate clicks or race conditions from skipping subsequent turns.
- **Privacy Guarantee**: `getAvailableNodeChoices(state, convSpec, role)` returns `[]` whenever `node.speaker !== role` (unless `node.speaker === 'joint'`). Waiting players never receive upcoming private reply options in HTTP or SSE payloads.
- **Automatic Micro-Exchanges**: Choices may attach `autoExchange` arrays (e.g., `Liv: OI.` / `Michael: WHATTT.`, `Liv: Impossible.` / `Michael: WOWWWW.`, `Liv: GIHIHI.`) that commit immediately alongside the chosen line before resolving the next speaker node.
- **Interruption & Resumption**: When an environmental timeout (`maxDurationSeconds`), arrival beat (`l_finish_later`), or critical clinical alarm (`stability < 36`) interrupts an active node carrying a `topic`, `interruptActiveConversation()` records `{ topic, resumeNode, interruptedBy, resolved: false }` in `convMemory.unfinishedTopics`. Later scenes (`08.05` `entryNode`, `08.10` `pF_06_m_playful_exit`) check `hasUnfinishedTopic` to resume the exact interrupted thread naturally.

---

## 4. Dialogue-Writing Standards

- **Conversational Authenticity**: Short bursts, incomplete sentences, sudden pivots, mock outrage, dry British vs Frankfurt teasing, and natural callbacks (virtual RV cliff incident, four-pretzel glass-door bakery German, IgM revision arguments, 10pm corniness rule, station coffee vs British tea).
- **Prohibited Writing Patterns**: No robotic clinical instructions bolted onto a punchline; no repetitive crutch nicknames (`tea boy` and `Princess Ego` are enforced at `0` occurrences in V0.4 Chapter 8 by [`scripts/validate.mjs`](../scripts/validate.mjs)); no explicit sexual dialogue, actual kissing, romance scores, or forced affection.
- **Blurred Distraction Design (`08.07`–`08.08`)**: During peak distraction, every dialogue option reads like a believable personal remark. Some options subtly draw attention toward Herr Lindner or the monitor (`clinicalEffect.mentionCue`), some make unverified comfort/sleep assumptions (`clinicalEffect.assumption`), and none automatically execute a medical check merely because the patient was mentioned.

---

## 5. Coupled Clinical Simulation & Dual-Mode Corpuls Monitor

Implemented in [`src/clinical.mjs`](../src/clinical.mjs), [`src/server.mjs`](../src/server.mjs), and [`public/monitor_canvas.js`](../public/monitor_canvas.js):

- **Coupled Fictional Physiology**: Separates underlying case course (`evening_a` stable positional dizziness, `evening_b` recurring preload/hydration drift `F1`, `evening_c` progressive preload & vasomotor decompensation `F2`) from live coupled variables (`preload`, `tone`, `oxygenation`, `sympathetic`, `symptomLoad`, `adverseHrOffset`, `motionArtefact`).
  - Stable `evening_a` exhibits natural respiratory sinus micro-variation (`~1–2 bpm` oscillation) so the monitor feels alive while experiencing **zero** net deterioration (`stability === 90`).
  - Preload and vasomotor loss couple coherently into compensatory tachycardia, narrowing pulse pressure, falling peripheral `perfusionIndex` (`0.16`–`1.0`, visibly flattening the SpO₂ plethysmogram!), tachypnoea, and ectopy risk.
- **Non-Continuous Oscillometric NIBP**: Blood pressure starts `null` (`—/—`) and **never** changes continuously. An NIBP measurement inflates (`cuffPressure` rising to `164 mmHg` and stepping down over `5.5s`) and updates `bp` + `observationLog` only upon cuff completion, supporting both manual triggers and `Auto 60s` / `Auto 120s` cycles.
- **Update Cadence & Layer Separation**:
  - **Server authoritative simulation**: `250 ms` tick loop in [`src/server.mjs`](../src/server.mjs).
  - **Numerical telemetry sync**: `500 ms` lightweight SSE `event: telemetry` frames updated in-place via `.textContent` (`syncTelemetryDomInPlace`), causing **zero** DOM replacement or input focus loss.
  - **Dialogue & discrete event sync**: Immediate event-driven SSE `event: state` push (`<15 ms` local latency).
  - **Waveform rendering**: Continuous `60 FPS` `requestAnimationFrame` HTML5 `<canvas>` sweep traces (ECG Lead II, SpO₂ Plethysmogram, Impedance Respiration), paused cleanly under `reducedMotion` or shift pause, and explicitly stamped `SIMULATED · SCHEMATIC`.
  - **Persistence**: Asynchronous debounced atomic file flush every `3000 ms` to `.local/sessions-v04.json`.

---

## 6. Interactive Hospital Handover Architecture (`08.10`)

- **Pre-Handover Teasing (`08.09`)**: When Herr Lindner is stable, Liv and Michael tease about getting through handover quickly to finish their argument, creating organic temptation for a shorter handover without labelling options as "bad medicine". When Herr Lindner has drifted or triggered a critical interruption, `08.09` switches immediately to serious clinical stabilisation.
- **State-Dependent Questioning (`08.10`)**: Receiving Nurse `Schwester Katja` conducts a multi-step German/English handover covering presentation, history/medications/intake, transport NIBP trend, and recorded interventions.
  - Players can open **Consult Corpuls chart** at any point to read their real timestamped records.
  - Unasked history or unmeasured NIBP values are never fabricated by the game. If players had a transport monitoring gap (`delay: true`), they can experience an organic realization (`"wait. Michael, when DID we run the next cuff?"` / `"Oh."` / `"Oh nooo."`) and own the gap honestly.
  - Attempting to bluff unasked medications or unmeasured normal pressures is caught directly by Herr Lindner and Nurse Katja (`conflicting_accounts_clarified`).
  - Evaluates into distinct classifications: `excellent_detailed`, `concise_accurate`, `incomplete_with_questioning`, `uncertainty_honestly_acknowledged`, `conflicting_accounts_clarified`, `significant_omissions`, and `clinical_concern_incident_review`.

---

## 7. Media, Audio & Continuity Rules

- **Immutable Reference Catalogue**: All `115/115` catalogue entries and SHA-256 hashes in [`content/asset_manifest.json`](../content/asset_manifest.json) remain untouched. `73` approved stills (`A01`–`F10`, `X01`–`X07`, plus temporary approved character expression sheets `EXPR_Michael_01_Master` and `EXPR_Liv_01_Master`) are verified and copied into gitignored `public/references/` via `node scripts/assets.mjs --apply`.
- **Continuity & Location Placeholders**: Evening Chapter 8 uses evening stills (`D05` blue-light urban response, `D07` wet evening street, `X03`–`X07` rear compartment) plus explicit temporary location staging cards for Herr Lindner's apartment (`08.03`, `08.04`) and Notaufnahme Bay 2 (`08.10`) rather than substituting daytime stills or unrelated ambulance interiors. Restricted variants (`X05P`–`X05W`, `X05M`) and kissing asset `X05V` are strictly blocked.
- **Procedural Audio**: Local Web Audio API synthesis provides cab rain/engine ambience, wet curbside rain, quiet apartment room tone, rear ambulance transit hum, tense/critical beds, and Corpuls observation/alarm tones with independent Master, Ambience, and Monitor Cue sliders and zero character voices.

---

## 8. Known Limitations & Remaining Post-Gate Tasks

1. **Provisional Fictional Clinical Content**: All physiological coefficients, schematic waveforms, and coded formulary options (`Test-Agent Alpha`, `Test-Agent Beta`, `Conservative Monitoring Hold`) are fictional gameplay test constructs — **not** validated medical algorithms or clinical advice. Qualified clinician review of German/Frankfurt Rettungsdienst SOPs is required before introducing real drug names or doses.
2. **Temporary Visual & Audio Media**: Scene motion currently uses verified canonical stills, temporary 4×3 approved expression portraits (not claimed as character animation), temporary location staging cards for `08.03`/`08.04`/`08.10`, and procedural Web Audio placeholders pending pilot approval and shot-list budgeting.
3. **Other Chapters (`01`–`07`, `09`–`10`)**: Remain traversable in legacy compatibility mode and have **not** been expanded to the V0.4 multi-node architecture yet, respecting the mandatory Chapter 8 pilot approval gate.
4. **Local Loopback Hosting**: [`src/server.mjs`](../src/server.mjs) targets local two-browser play on `127.0.0.1:4173` and is not hardened for public internet deployment.
