# Cinematic UI correction checkpoint

The later [75-scene UI polish report](UI_POLISH_V072.md) records the completed shared presentation pass, per-scene checks, live controls and remaining verification / production limits. This checkpoint is retained as historical evidence.

Local work on `codex/cinematic-shift`. The original [whole-game audit](WHOLE_GAME_REAUDIT.md) remains unchanged as historical evidence. Items **45 and 46 remain excluded**, as requested. No role tutorial or extra waiting-player activity has been added.

## Implemented corrections

| Area | Result |
| --- | --- |
| Caption shading | Removed the hard rectangular caption background. Full-frame gradients provide contrast without an abrupt edge at the text block. Task surfaces, settings, chart and transcript use the same lighter presentation. |
| Reading and transitions | Working relaxed / normal / brisk reading speeds; manual caption continuation; a 1.4-second minimum dwell; bilingual text included in timing; ordinary scene cuts hold committed dialogue. Pause, disconnect and reload preserve presentation progress. Urgent scenario events can still interrupt. |
| One focused task | Contextual patient actions, one work surface, fixed Back / Close controls, independent content scrolling, focus recovery, keyboard containment, visible errors and busy feedback. A new task resets irrelevant scroll and disclosures. |
| Small screens | Corrected an inherited rule that hid monitor access and measurement age. Short-screen interaction canvases stay inside the scrolling task region. Pause / connection notices use a compact strip instead of covering the header. |
| Preserved information | Compact HR / SpO₂ / RR / NIBP and observation age, detailed MAP / PI / traces / trends / sensors, chart, full measurement history, treatment reference, inventory, dispatch and clinical task controls remain accessible. Recorded measurements are individual timestamped rows, newest first. |
| Missing launcher | Station procedures remain reachable even when the scene's filtered legacy task list is empty. |
| Physical interactions | Six input modes across all ten procedures: drag, hold / release, steady-hand guide, trace, ordered catches and repeated presses. Pointer and keyboard paths are available. See the [complete task audit](MEDICAL_TASK_AUDIT.md). |
| Co-op and integrity | Separate crew interaction attempts; partner verification remains independent; server revisions, elapsed simulation time, role, patient identity, supplies and existing step order are checked before recording completion. Treatment eligibility uses the same ceiling through both entry points. The stair chair requires two distinct confirmations. |
| Physical continuity | Loading includes the route through landing / stairs or courtyard to ambulance rear. Docking cannot skip the route. Hospital preparation, cooperative unloading, receiving-area movement and receiving-staff transfer retain the existing movement architecture. Loss routes retain the location actually reached. |
| Equipment and records | Off-rig equipment uses timed retrieval instead of offering an impossible direct move. Device configuration is recorded as configuration, without implying a complete intervention. |
| Dialogue and delivery | Expanded shorthand in active choice text, separated authored directions from spoken lines, retained direction labels in private reply choices, and replaced several repeated reactions with contextual replies. IDs, branches, opt-outs and mutual consent are retained. |
| Serious outcomes | Quiet staging replaces incompatible imagery during closure and severe-outcome reflection. Temporary staging is original schematic artwork and is not final character / patient art. |
| Supporting flow | Simplified title-screen entry, secondary practice / case selection, explicit same-computer invite wording, visible reconnection pause, optional review after a closing beat, and replay preserved. |

## Verification

- `node scripts/validate.mjs`: 75 scenes, 115 catalogue IDs, 439 authored nodes, 997 authored choices plus four mutual scenes, and 864 clinical / handover permutations pass.
- `npm test`: 98 tests, including real HTTP / SSE multiplayer checks and regressions for reading, clinical guards, movement, interaction proofs, full chart history, severe reflection and private delivery directions.
- `node scripts/audit-dialogue.mjs`: 288 complete engine runs, all 75 anchors, all 1,049 sequential options including route conversations, 26 mutual vote pairs. 964 options reached through traversal; 85 exercised in conditional fixtures. No uncovered options, traversal failures or ordinary direct-cut timing risks. This is execution coverage, not a manual play of every branch.
- `node scripts/assets.mjs`: read-only verification of all 115 source hashes. No reference changes or copying.
- `node scripts/production-manifests.mjs --check` and `node scripts/audit-media.mjs --check`: production and audit output matches source.
- Browser interactions used both crew roles. Played all six input modes, completed sensor fitting and a shared pressure cycle, exercised partner verification, and recorded examination results in the other two evening patient variants. Earlier browser checks also covered the complete loading / receiving sequence; engine tests cover the final ordering and locations.
- Reviewed direct 1280 × 720 screens and actual game frames at 390 × 844, 1366 × 768, 1600 × 900 and 1920 × 1080. Frames were used because the browser's viewport override did not change its live viewport. The final desktop task bounds remained above the caption at every checked size. A test-wrapper observer warning was recorded; no `MutationObserver` exists in the game's source. These checks do not certify FPS, native-window resizing, touch hardware or every possible long-caption / task combination.

## Production and playtest work still outstanding

The correction pass improves the playable prototype. It does not establish finished cinematics or clinical validation.

- **27 scene anchors still lack an assigned image file.** The [75-row scene audit](SCENE_MEDIA_AUDIT.md) distinguishes files, references and temporary canvas staging. Existing stills are reference placeholders, not final approved scene art.
- **Zero playable scene videos exist.** The [full-motion plan](../production/full-motion-coverage.json) adds 526 coverage slots for every scene entry / idle / exit, physical procedure step, timed action, device change, incident route and game-flow state. These are event slots, not 526 unique clips or a budget. Scene-loop playback is supported; reviewed task / action clips and their event-playback integration remain to be produced.
- Generic interaction markers need bespoke device / patient animation. Standalone suction, ventilator and chair controls remain buttons / selectors; the audit names these limits explicitly. Existing saved procedures keep their older controls for compatibility.
- Whole-shift joke rhythm, the balance of conversation against action, first-time two-player clarity and actual session duration need human playtesting. The source preserves the working conversation graph and does not claim that the entire script has received a new dramatic edit.
- Qualified clinical review remains required. All scenarios, observations, treatment codes and motor interactions are fictional prototype data. No real-world death recognition, resuscitation or transport obligations have been introduced.

Audit items 25–32 and the cinematic aspects of 35–36, 41–42 therefore have prototype support and a production plan, rather than final approved media. Item 53 has new automated and browser checks; a first-time paired playtest is still outstanding. The other implemented groups are described above and in the task inventory.
