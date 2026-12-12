# Whole-game cinematic and playability audit

Reviewed commit `4c252bc` on 12 December 2026.

The current build still presents most of its play through conversation cards and detached work panels. The guided procedure pass improved legibility and reduced simultaneous menus. It has not yet made the patient, environment, crew movement and practical actions the centre of the experience. That is the next production priority.

## Coverage and limits

- Re-ran the validator and all 85 tests. All passed.
- Re-ran 288 complete engine traversals covering all 75 scene anchors. Exercised all 1,049 sequential options, with 958 covered through traversal and 91 through targeted conditional fixtures. Exercised 26 joint vote combinations. No traversal failures or uncovered options were reported.
- Inspected the rendered state of both roles at all 75 anchors through isolated checkpoints, for 150 role views. Inspected representative scenes visually and operated preparation, assessment, equipment, cleanup, treatment and navigation controls.
- Used the default 1280 × 720 browser view, a 390 × 844 stress check, and larger viewport checks. The mobile action-list and 1366 × 768 treatment-panel screenshots produced the clearest remaining layout failures. Captures during viewport changes have timing limitations and do not establish certification at every requested desktop size.
- Reviewed the engine, procedure guide, media director, menus, accessibility settings and dialogue sources. Isolated a treatment-rule mismatch with an engine probe.

The engine traversal covers option execution and state transitions. The browser sweep covers scene entry and representative interactions. It does not constitute a manual performance of every branch, every action order, every reconnect or every possible session history. Visual observations made from saved checkpoints can include historical caption text. Editorial findings below use current authored content.

Priority P0 addresses inconsistent game rules or misleading controls. P1 addresses the intended cinematic experience and major usability problems. P2 addresses polish and supporting features. Observations identify browser reproductions or source evidence. Design recommendations describe changes that still need implementation and playtesting.

## Confirmed defects and misleading controls

### 01 · P0 · The guided treatment route bypasses an existing protocol limit

An isolated state with three treatment entries returned `allowed: false` and “Case protocol ceiling reached for this transport” from the existing eligibility function. Starting a new preparation, selecting the observation-only plan, preparing, labelling, obtaining partner verification and authorising through the procedure path appended a fourth entry. This is a consistency defect in the fictional game rules. The procedure administration route needs to use the same authoritative eligibility checks as the other treatment route, with the reason visible before committing. Add a regression for the normal procedure entry point. [Procedure administration](../../src/procedures.mjs) · [Eligibility rules](../../src/clinical.mjs) · [Engine action dispatch](../../src/engine.mjs)

### 02 · P0 · The stair chair becomes “in use” after one crew confirmation

Reproduced in `08.04`. Michael deployed the chair and selected **Confirm your side of the carry**. The next action became **Stow chair** while Liv had supplied no confirmation. The equipment details say both crew members are needed, but `coordinate` immediately sets `state = 'in_use'`. Require both confirmations and show which side is ready. [Device state](../../src/inventory.mjs) · [Equipment guide](../../public/procedures_ui.js)

### 03 · P1 · The reading-pace setting does not affect current conversations

The menu offers Relaxed, Normal and Brisk. Those values change `MediaDirector.readingDelayMs()`, which is used by the legacy line scheduler. Current sequential conversations use `captionDurationMs()` directly and never apply `readingSpeed`. Connect the setting to the current reveal queue and coordinate the server transition budget with the slowest supported reading mode. [Menu and scheduler](../../public/app.js) · [Media preferences](../../public/media_director.js) · [Caption timing](../../public/dialogue_timing.mjs)

### 04 · P1 · Reduced motion has two separate controls with different effects

The main menu changes the media director preference and body motion class. Accessibility options save a separate server value which the renderer does not apply to the director. A player can enable one and see the other disagree. Use one effective preference with predictable persistence. [Main menu](../../public/app.js) · [Accessibility options](../../public/procedures_ui.js) · [Server preferences](../../src/engine.mjs)

### 05 · P1 · Procedure hints and injury-intensity controls promise unsupported behaviour

The buttons save `hintsEnabled` and `injuryIntensity`. Current guide rendering does not consume those values, and the media renderer does not select injury presentation from them. Implement the advertised effect or remove the control until its behaviour is available. [Accessibility options](../../public/procedures_ui.js) · [Procedure guide](../../public/procedure_guide.js) · [Media director](../../public/media_director.js)

### 06 · P1 · A new task inherits old drawer scroll and expanded sections

Reproduced by opening **Other procedures**, scrolling to treatment preparation and starting it. The new preparation view retained the expanded procedure catalogue and scroll offset. Its top navigation was scrolled out of view. State restoration uses the same disclosure identifiers across different content. Reset scroll and disclosures when entering a different task. Preserve them when refreshing the same task. Keep Close and Back visible in a sticky header. [Workspace state restoration](../../public/procedures_ui.js)

### 07 · P1 · Mobile work panels can cover the caption’s speaker

At 390 × 844, the seven-action assessment sheet extended to approximately the first line of the current caption. The patient’s speaker label was covered. Fixed deductions such as `100dvh - 350px` cannot account for the current caption, translation and wrapping. Lay out the work area and captions in reserved regions whose sizes respond to actual content. [Responsive styles](../../public/style.css) · [Caption renderer](../../public/app.js)

### 08 · P1 · Mobile actions become disabled without useful progress feedback

Reproduced by asking about medications in the mobile assessment sheet. Every action greyed out and an ellipsis appeared on the selected action. The compact panel’s progress line is hidden by the mobile rules. Show a short activity label and remaining progress inside the active task, with a clear completion acknowledgement. Keep urgent cues available. [Live task progress](../../public/app.js) · [Mobile clinical styles](../../public/style.css)

### 09 · P1 · Caption presentation continues through pause and disconnect

The reveal queue uses wall-clock timers and does not suspend on `s.paused` or partner disconnection. The simulation pauses, but presentation can consume unread queued lines while a player is dealing with a pause or connection problem. Preserve the visible beat and remaining dwell, then resume deliberately. Verify both clients after reconnect. [Reveal queue](../../public/app.js) · [Pause and presence](../../src/engine.mjs)

### 10 · P1 · Task actions have weak error and busy feedback

`perform()` silently returns while a request is already busy. Procedure controls do not share a rendered request state, and errors appear in a short-lived toast. A fast click can feel ignored. Disable the relevant control while submitting, retain contextual errors beside the step and expose recovery without forcing players to retry blindly. [Action submission](../../public/app.js) · [Procedure handlers](../../public/procedures_ui.js)

### 11 · P2 · Number shortcuts depend on where focus happened to land

The keyboard handler suppresses number shortcuts whenever a button is focused. Buttons are frequent focus destinations after closing a work panel, so visible numbered choices can stop responding to their advertised keys. Make shortcut behaviour consistent while retaining ordinary Enter and Space activation for the focused button. [Keyboard handler](../../public/app.js)

### 12 · P1 · Focused work surfaces do not have a complete keyboard model

The procedure surface declares `role="dialog"` but has no modal semantics or focus containment. Only the dialogue choice area becomes inert. Other HUD and transcript controls remain in the background tab sequence. Either make the work surface a proper modal with focus restoration, or provide an intentional non-modal landmark and consistent keyboard navigation. Apply the same model to chart, monitor, menu and lobby. [Workspace dialog](../../public/procedures_ui.js) · [Surface navigation](../../public/app.js)

## Make the practical action the centre of play

### 13 · P1 · Replace the generic task directory with a scene-specific interaction

**Patient care → Start a procedure → choose a procedure** asks players to navigate the implementation’s categories. At the apartment, the main affordance should directly identify the available interaction, such as speaking to Lindner, inspecting the patient or fitting the monitor. Keep secondary tools available through one discreet access point. [Task directory](../../public/procedures_ui.js)

### 14 · P1 · Show the thing being worked on

ECG, sensors, dressing and equipment procedures currently progress through text buttons. Give each a focused visual using the approved character, patient and equipment designs. A large highlighted connection, lead or dressing site can explain the current step immediately. Reuse the existing authoritative procedure states and actions. [Procedure guide](../../public/procedure_guide.js)

### 15 · P1 · Give each action a visible result

After connecting a sensor, show the connection and the corresponding signal becoming available. After securing a belt, show the belt secured. After moving into receiving, change the composition and patient location together. A confirmation sentence in a monitor panel is insufficient visual feedback for these actions. [Procedure completion](../../src/procedures.mjs) · [Action feedback](../../public/app.js)

### 16 · P1 · Make assessment feel like attending to a person

The current **Crew actions** sheet presents seven similar buttons in a vertical list. Organise the interaction around the patient’s question or visible concern. Let players choose a focused enquiry, see the patient answer and retain its finding in the chart. Comprehensive history remains available without competing with every other action. [Assessment action renderer](../../public/app.js)

### 17 · P1 · Explain the immediate goal and the completion condition

Prompts such as “Choose what you want to do” and “Start a procedure” provide little direction for a new player. Give the crew a concise current objective, a reason grounded in the fictional scenario and a visible completion state. Derive it from recorded state so the UI does not claim that omitted work is complete. [Work and procedure prompts](../../public/procedures_ui.js)

### 18 · P1 · Reduce actions that exist only to confirm a label

Several procedures require a sequence of similarly styled confirmation buttons with no additional observation or decision. Use input where the player identifies, coordinates, checks or decides something. Let an appropriate short action beat convey routine motion. Keep independent verification where it has real co-op purpose. [Procedure guide](../../public/procedure_guide.js)

### 19 · P1 · Make loading, stairs and unloading one coherent physical sequence

The stair chair is a separate device control. Stretcher verification moves the patient to `scene_stretcher`, and docking moves them to `in_ambulance`. The intervening route from the flat, landing and stairs has no corresponding patient-location stages. Add the necessary authored transitions and visible movement while retaining the shared movement architecture. Avoid suggesting that deploying a chair alone moved the patient. [Movement states](../../src/procedures.mjs) · [Device state](../../src/inventory.mjs)

### 20 · P1 · Clarify what device operation actually changes

The equipment catalogue mixes device controls, inventory movement, patient procedures and simulation support. Some routes record documented findings while direct controls primarily update device state. Present the relevant route in the task, and make the resulting state, record and feedback consistent. [Equipment UI](../../public/procedures_ui.js) · [Device simulation](../../src/inventory.mjs) · [Procedure records](../../src/procedures.mjs)

### 21 · P1 · Explain the fictional protocol selection before asking for codes

Treatment preparation shows agent, amount code and route as three narrow dropdowns. The selected agent label is visibly truncated. The reference explains which codes exist but gives little guidance on the game’s decision. Provide readable labels, the patient’s known facts, missing information and the relevant fictional rule in the same focused view. Qualified clinical review remains required for any real-world treatment content. [Treatment draft](../../public/procedures_ui.js)

### 22 · P1 · Keep the next partner action visible where the partner is working

The launcher changes to **Help your partner**, but that launcher disappears while another work surface is open. A partner browsing the chart can miss the confirmation request. Present a small contextual request with the partner’s name, the required action and a direct way to open it. Do not reveal private dialogue choices. [Partner request detection and launcher](../../public/procedures_ui.js)

### 23 · P1 · Make procedure blockers easy to understand and recover from

An in-progress procedure blocks ordinary scene progression. Pause and Cancel live under **Task details**. A player can close the surface and be left wondering why the scene is waiting. Name the active task when it is the blocker, offer **Continue task**, and expose pause/cancel clearly when appropriate. [Scene progression](../../src/engine.mjs) · [Procedure details](../../public/procedures_ui.js)

### 24 · P2 · Make cleanup an earned decompression sequence

**Clean the rig** currently opens generic Tasks, then rig preparation, then a procedure choice. Route it straight to the actual cleanup need. Show dirty equipment becoming clean and each crew member clearing their own kit. Preserve supplies, surfaces, clothing and readiness as separate facts. [Cleanup launcher](../../public/procedures_ui.js) · [Cleanup guide](../../public/procedure_guide.js)

## Scene direction and visual production

### 25 · P1 · Fill the empty scenes at the moments that carry the story

In the browser sweep, 27 anchors showed no scene image. These include most of the first apartment, the trauma courtyard, the evening apartment, receiving bays and epilogue locations. The absence is most damaging during hands-on care and emotional outcomes. Prioritise these locations in the existing production manifest, with clinically reviewed layouts and the established cast. The reference library and catalogue remain immutable. [Scene and conversation assets](../../src/engine.mjs) · [Production manifest](../production/)

### 26 · P1 · Use artwork that matches the current physical location

`01.05` is labelled Front Cab & MDT while the displayed still shows both crew seated in the patient compartment. Other reused stills also carry fixed poses and geography across different narrated actions. Audit each mapping for room, crew placement, vehicle geometry, daylight and patient presence. [Scene mapping](../../src/engine.mjs) · [Media selection](../../public/media_director.js)

### 27 · P1 · Make expressions in the scene match the event

At `06.17`, the caption describes sudden quiet after trauma, while the still shows broadly smiling crew. The small expression badge cannot correct the much larger emotional signal. Author matching reaction stills or restrained crops from approved media. Prioritise critical outcomes and recovery. [Trauma recovery content](../../content/chapter6_v06.json) · [Expression resolver](../../public/media_director.js)

### 28 · P1 · Stage action changes as shots

Patient contact, equipment work, coordinated movement and handover currently keep broadly the same overlay composition. Use authored wide, patient, equipment and crew reaction shots with clear transitions. Start and finish a practical action in a composition that shows its physical context. The existing media director can support this without an architecture rewrite. [Media director](../../public/media_director.js)

### 29 · P1 · Connect framing to the visible beat’s full context

Speaker framing now follows the revealed caption, which is an improvement. Node-level framing still follows the latest server node and a regular expression over node IDs. During queued exchanges this can get ahead of the displayed action. Carry the visible beat’s shot intent and expression with it. [Scene update](../../public/app.js) · [Framing selection](../../public/media_director.js)

### 30 · P1 · Give the scene one visual focal point at a time

The usual care composition occupies the top left with the monitor, top right with the work surface, bottom left with speech and bottom right with choices or a status pill. Much of the centre is unused. Compose around the current patient or action, and place its relevant information beside it. Let inactive chrome recede. [Game shell](../../public/app.js) · [Layout rules](../../public/style.css)

### 31 · P1 · Rework the monitor as an object in the scene

The compact monitor remains a persistent application widget with a header, frame, waveform, labels, timers and feedback messages. Use the device’s placement to establish it in the scene. Keep a small urgent or stale-reading indication available during care and open the detailed screen when players inspect it. Retain the existing continuous monitoring behaviour. [Compact and expanded monitor](../../public/app.js)

### 32 · P1 · Show action cutaways inside the focused interaction

The media director creates task cutaways, but `.surface-open #cutaway` hides them whenever work is open. That removes the action visual at the moment it is most relevant. Integrate the appropriate close-up into the action presentation and avoid a second detached thumbnail. [Cutaway selection](../../public/media_director.js) · [Cutaway visibility](../../public/style.css)

### 33 · P2 · Simplify the permanent header

Chapter number, phase badge, internal scene ID/title, location, time, role, connection, sound and menu all remain present on desktop. Most are session or production information. Use brief location/time establishing stamps and retain only the controls or urgent state needed during the current beat. Put chapter navigation and technical details in the pause menu. [HUD renderer](../../public/app.js)

### 34 · P2 · Establish a consistent readable typography system

Task controls became larger, but clinical dialogue choices still have a 12.5 px rule, treatment field labels use 11 px, and some panel notes use 10 px. Standardise body, caption, label and secondary type. Test long translated text and browser zoom. Use size and weight to communicate importance without proliferating badges and outlines. [Styles](../../public/style.css)

## Dialogue, pacing and fun

### 35 · P1 · Let an exchange lead into something players do

Whole stretches of the game still chain reply selection to reply selection. Break these stretches with meaningful observation, preparation, coordination and environmental interaction already implied by the script. Have the characters react to the result. Preserve optional quiet and professional paths. [Conversation content](../../content/) · [Scene progression](../../src/engine.mjs)

### 36 · P1 · Remove the impression that every line needs a menu

Use choices for intention, attitude, a meaningful question or a decision. Short acknowledgements can be authored reaction beats when they do not decide for the player. Avoid inserting another set of cards just to say “yes” to a routine transition. Playtest the rhythm of the exchange and action together. [Conversation graph](../../src/conversation.mjs)

### 37 · P1 · Give slow readers and busy partners a deliberate reading option

The current timing is a fixed estimate of four words per second plus a short allowance. Players also need to scan controls, understand bilingual captions and coordinate. Add a working slow mode and an explicit continue option for non-urgent presentation. Make the distinction between a presentation pause and active scenario time understandable. Preserve urgent clinical cues and the independent patient model. [Caption duration](../../public/dialogue_timing.mjs) · [Reveal queue](../../public/app.js)

### 38 · P1 · Make the price of menu time legible

The patient simulation can continue while players read charts, inspect options and navigate nested categories. There is no clear onboarding for which states are live or paused. Explain this through the first guided encounter and show current urgency. Review scenario timing against the actual reading and navigation burden. [Tick and presence rules](../../src/engine.mjs)

### 39 · P2 · Separate action directions from spoken words throughout the script

The current base conversation registry still contains 18 choices beginning with a parenthesis. Examples include gestures and delivery directions. Render a silent action beat or a concise action label, then display only the spoken part as speech. Check the physical result and any consent independently. [Current conversation content](../../content/) · [Caption rendering](../../public/app.js)

### 40 · P2 · Edit texting shorthand for the intended spoken voice

The current base graph contains 334 choices using `u` or `ur`. These may suit the established written banter in places, but their frequency makes cinematic speech look like a message thread. Review them in context and agree a consistent script convention. Preserve each character’s voice and the sharper individual jokes. [Conversation content](../../content/)

### 41 · P1 · Trim repeated comic patterns and stage the payoff

Repeated challenges, exaggerated reactions, innocence arguments and proximity jokes can occupy multiple successive choices without a new action or revelation. Keep the strongest setup, reversal and consequence in an exchange. Test whether a joke changes how the crew acts or pays off later, and allow a clean redirect when the player is done with it. [Evening conversation](../../content/chapter8_v05.json) · [Break conversation](../../content/chapter5_v06.json)

### 42 · P1 · Direct severe outcomes through behaviour and atmosphere

Outcome-dependent routes exist, but much of their presentation is still a text substitution within the standard interface. Give a loss, a difficult handover and an ordinary transfer distinct quiet, pacing, framing and crew reactions. Keep receiving acceptance, further treatment and final clinical outcomes grounded in recorded facts. [Incident routes](../../src/incident_routes.mjs) · [Review](../../public/app.js)

### 43 · P2 · Keep clinical explanations available in the action

A player should be able to ask what a term, finding or task means at the point of use. Explain the game’s fictional representation, the information the action can reveal and what completion records. Keep the main instruction short. Avoid turning patient dialogue into a tutorial monologue. [Procedure guide](../../public/procedure_guide.js) · [Patient chart](../../public/app.js)

### 44 · P2 · Treat audio as scene feedback

The current sound is procedurally generated ambience and interface cues. The action feedback mapper identifies older treatment action names while the newer procedure route reports generic `proc_step`. Review the sound mapping so connecting, securing, completion and urgency have appropriate feedback. Respect mute and volume choices and the text-only character dialogue requirement. [Audio and feedback mapping](../../public/media_director.js) · [Action dispatch](../../src/engine.mjs)

## Co-op, onboarding and supporting UX

### 45 · P1 · Teach the crew roles through the first useful action

A new player should learn who can lead, who can verify, how to assist and how to resume after a mistake before an unstable case asks them to use those rules. Use a short, skippable cooperative preparation beat. Keep the clinical authority already enforced by the server. [Role checks](../../src/procedures.mjs) · [Session entry](../../public/app.js)

### 46 · P1 · Give the waiting player something relevant to observe or prepare

Private turn-taking correctly prevents the other player seeing unselected dialogue. However, many non-clinical scenes leave that player with a listening indicator for repeated exchanges, and drivers have limited practical input. Stage visible partner reactions, appropriate preparation and meaningful opportunities to respond. Preserve each player’s control over their own decisions. [Choice privacy](../../src/engine.mjs) · [Waiting presentation](../../public/app.js)

### 47 · P2 · Make the invite flow describe the actual connection requirement

The lobby tells players to open a link in a second browser window. The default server binds to loopback, so that URL serves the same computer. Clearly explain the supported local setup, show the two occupied roles and present one copy-invite action. Any future remote connection work needs its own implementation and security review. [Lobby](../../public/app.js) · [Server binding](../../src/server.mjs)

### 48 · P1 · Make reconnection recovery visible and calm

Players need a clear indication that the scenario clock is paused for a missing partner, what will resume and which action is still active. Restore the current caption, focused task and pending cooperation request. Test disconnect during a lift, a prepared item, a question and a scene cut. Existing server presence pausing is a useful foundation. [Stream client](../../public/app.js) · [Presence handling](../../src/engine.mjs)

### 49 · P2 · Give the start screen one obvious starting point

The title screen exposes Full Shift, Chapter 8 Pilot, Opening Sequence and a large custom/practice configuration with raw variant IDs. Lead with the intended playable experience. Put testing, practice and detailed case selection in a secondary route with readable case descriptions. Keep historical practice and replay functionality accessible. [Title screen](../../public/index.html)

### 50 · P2 · Make the chart scannable during handover

The chart is a vertical series of finding rows and a joined string of readings. Group known history, measurements, interventions and unresolved information into a readable summary. Let a player inspect timestamps and provenance without losing the place in the handover. [Chart renderer](../../public/app.js)

### 51 · P2 · Reduce the form-like rhythm around mutual choices

Four scenes still use a select-and-confirm interaction. Consent and opt-outs must remain explicit, but the surrounding presentation can be more natural. Show the partner invitation and response in context, with a clear private choice and a deliberate opt-out. Keep personal choices ungraded. [Mutual choice renderer](../../public/app.js) · [Mutual scenes](../../src/engine.mjs)

### 52 · P2 · Let the ending breathe before presenting review and replay

The ending still immediately leads with a prototype disclaimer and review surface, followed by replay selectors. Stage a final quiet shot and closing beat, then offer **Review the shift** or **Play again**. Keep the factual clinical review optional and personal highlights separate from performance scoring. [Review renderer](../../public/app.js)

### 53 · P1 · Add usability checks that the current passing tests cannot provide

The 85 tests and option traversal passed while the treatment-limit bypass, stair-chair mismatch and no-effect settings remained. Add targeted regressions for those rules. Add browser checks for effective settings, focused-task scroll reset, long-caption clearance, keyboard recovery and progress visibility. A first-time two-player pilot playtest should measure wrong-menu openings, unexplained waits, missed partner requests and moments where neither player knows what to do.

## Chapter-specific production priorities

| Chapter | Next changes |
| --- | --- |
| 01 · Arrival | Establish the crew through the scene. Reduce permanent metadata and teach the basic input rhythm. Correct the front-cab media mismatch. |
| 02 · Readiness | Make monitor/kit preparation a short cooperative activity with visible completion. Move quizzes and longer personal exchanges into optional quiet moments. |
| 03 · First call | Supply the apartment and patient staging. Make enquiries, examination, monitoring and the route out of the flat clear. Use this encounter to teach the care interaction. |
| 04 · Reset | Direct one concise reset and feedback sequence. Let actual cleaned/restocked state drive the visible result. |
| 05 · Break | Give banter physical business and room to land. Stage the pen, coffee and crew reactions. Keep the mutual opt-out natural and explicit. |
| 06 · Trauma | Prioritise courtyard/patient visuals, readable urgent priorities, coherent movement and co-op feedback. Align recovery faces and sound with the event. |
| 07 · Recovery | Open the actual cleanup task directly. Stage quiet and reaction around the recorded outcome. Avoid the same celebratory composition across severe outcomes. |
| 08 · Evening call | Use the approved pilot to prove the complete interaction language from arrival through care, transport and handover. Repair the confirmed defects and reduce catalogue navigation. |
| 09 · End of shift | Give final cleanup a visible result and the conversation an outcome-aware ending. Delay technical review until requested. |
| 10 · Epilogue | Replace blank location cards, preserve established callbacks and give the goodbye a final shot before replay controls appear. |

## Recommended next milestone

Apply findings 01–12 as a focused correctness and usability pass. Then produce a complete Chapter 8 experience around the apartment, one cooperative care action, loading, a transport exchange, receiving and the ending. Prove that players can understand the next action without opening a catalogue, see their actions happen, follow the conversation and coordinate without unexplained waiting.

The production loop should let players enter a place, notice something, act together, hear a reaction and see the result. Dialogue supplies personality and decisions throughout that loop. The existing server engine, scene IDs, case variants, private options, consent and historical checkpoints can support it.

After the pilot is personally playtested, carry the approved presentation pattern through the remaining chapters in small checkpoints. The whole-game audit identifies the necessary work across all chapters. The current project instructions place implementation approval at the polished-pilot boundary.
