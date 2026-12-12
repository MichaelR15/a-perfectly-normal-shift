# V0.7.2 whole-shift UI polish

12 December 2026 · Local branch `codex/cinematic-shift` · Code checkpoint `5719da8` · Supersedes the UI presentation status in [Cinematic corrections](CINEMATIC_CORRECTIONS.md). The original audit and earlier checkpoints remain intact.

**Historical checkpoint:** the subsequent [full responsive correction and audit](UI_FOCUS_V072.md) supersedes this visual assessment and resolves the browser rechecks noted below.

The shared cinematic presentation has been applied across all **75 scene anchors**. Audit items **45 and 46 remain excluded**: no role tutorial or new waiting-player activity was added. This pass preserves the authored scenes, private choices, fictional clinical model, all 38 task definitions, all 10 procedures, patient observations and saved checkpoints.

## Changes

| Area | Result |
| --- | --- |
| Scene presentation | Transparent gradients, consistent readable responses and light secondary controls. Removed residual rapid-choice red borders / uppercase styling and handover paper-card styling. Empty quiet captions no longer show unused tools. |
| Focused work | One work surface at a time. Fixed headings and Back / Close controls, scrolling content below them, explicit keyboard focus and dimmed unavailable background controls. Completed enquiries remain accessible in a disclosure. |
| Settings | One collapsible section at a time for dialogue / accessibility, picture or sound. Pause, tasks and history stay easy to find. Reading pace, translations, reduced motion, framing, fullscreen and all audio sliders remain. |
| Medical information | Compact HR / SpO₂ / RR / NIBP and measurement age remain during care. Detailed MAP / PI / traces / trends / sensor status, every retained measurement, recorded findings, treatment records, reference information, supply compartments, radio and device controls remain available. |
| Medical interaction | Original schematic objects now accompany the six existing motor mechanics across all ten procedure types. Instructions distinguish handles, supports, labels, fasteners, wipe points and connectors. High-resolution canvases retain pointer and keyboard controls. Recovery controls stay below the work area. |
| Pausing and retrieval | Clinical actions and interaction restart respect pause, connection, the actor's pending work and driving restrictions. Dialogue response controls now refresh on pause / connection changes; already-read responses recover after resume. |
| Caption delivery | Clicking the prose no longer skips it. Explicit Skip / Continue controls remain. Manual reading acknowledgment completes before readiness is saved, avoiding a false completed state after a failed request. Existing bilingual timing and minimum dwell are retained. |
| Records | An authenticated read-only history request loads all retained committed dialogue and operational records rather than only the shortened live-state window. Unselected replies remain private. Empty checkpoint transcripts fall back to the visible conversation. Existing engine log retention is unchanged. |
| Monitor | Tabs and reopening reset the work scroll to the top. Monitor settings and detailed readings remain in the scroll area. The final phone-only header adjustment stacks the title / simulation label and keeps Close alongside them. |
| Ending and replay | Closing scene, optional review and replay selection are separate views. One chapter selector, one variation selector and one primary replay action retain the existing replay choices. Missing checkpoints get an explicit alternative. New-session / replay controls unlock when their requests finish, including Copy invitation. |
| Temporary staging | Added a distinct crew-room backdrop and ambulance details to existing schematic staging. These are temporary original drawings, not final approved artwork or video. |

## Verification

- `node scripts/validate.mjs`: passes 75 scenes, 115 catalogue IDs, 439 nodes, 997 authored choices plus four mutual scenes, and 864 clinical / handover permutations.
- `npm test`: **98 / 98 pass**, including HTTP / SSE multiplayer and invalid-token / crew-token checks for the history endpoint. All changed JavaScript passes `node --check`; `git diff --check` passes.
- `node scripts/audit-dialogue.mjs`: **288 complete engine runs**, all 75 anchors, all 1,049 sequential options including conditional routes, 26 mutual vote pairs, no uncovered options or traversal failures, and zero ordinary direct-cut reveal / hold timing mismatches. 964 options were reached by traversal and 85 through conditional fixtures. This is execution coverage, not a manual play of every dialogue branch.
- Final browser layout sweep: **300 views**, all 75 scenes × both roles × actual game frames of **1366 × 768 and 390 × 844**. No page overflow, horizontally clipped buttons / summaries, or caption bottoms outside the frame were detected. See the [75-row checklist](UI_POLISH_LAYOUT_CHECKS.csv). All 75 desktop compositions were visually reviewed in five final contact sheets. An earlier entry-state pass covered 150 role views.
- Task layout sweep: **20 views**, all ten procedure types at both sizes. Every interaction canvas stayed within its work area, recovery controls stayed above the caption, and no page overflow was detected. See the [task checklist](UI_TASK_LAYOUT_CHECKS.csv). These checks preserve scrolling access to additional detail rather than requiring every record to fit at once.
- Live ordinary controls: dragged an ECG lead, fitted a sensor with the steady-hand input, traced the cuff points by keyboard, performed ordered equipment checks, repeated eight bag-fastener presses, completed a timed preparation hold and a separate Liv verification hold. Completed and recorded examinations in both other evening variants. Existing prior checks cover the full loading / receiving sequence and shared pressure cycle; engine tests recheck continuity and variants.
- Inspected settings sections, chart, supplies / bag contents, dispatch, all five device destinations, all monitor tabs and interval settings, accessibility reference, history, ending / replay, manual caption continuation, pause / reload / resume, and replay invitation recovery. The last replay check confirmed Copy invitation was enabled.
- `node scripts/assets.mjs`: **115 / 115 source hashes verified**, dry run only. Production manifests and the scene media audit pass their `--check` commands. No reference files were changed.

The scene checkpoints used for the systematic sweep were frozen after their opening captions had been read. This checks scene composition and response layout without allowing physiology to drift during screenshot capture. Live input tests were separate, with both roles connected. It does not establish touch-hardware performance, native-window resizing, every possible long record / response combination, or zero undiscovered bugs.

**Verification limit:** after the 300 scene views, 20 task views and live checks, automatic browser approval review stopped further reads because the account usage limit was reached. The final phone-only monitor header adjustment was made from the observed screenshot and existing CSS; it still needs a visual recheck. A final source correction also makes the interaction canvas use the existing scene driver-role field, matching the other driving restrictions; this needs a browser recheck in a driving scene. No browser restriction was bypassed. The checklist results precede these two isolated adjustments. JavaScript syntax, source validation and manifest checks were rerun afterward.

## Production limits

UI polish does not supply the missing cinematics. The [scene media audit](SCENE_MEDIA_AUDIT.md) still records **48 assigned image files, 27 missing image files and zero playable scene videos**. The [full-motion inventory](../production/full-motion-coverage.json) remains a production plan. Procedure drawings are interactive schematics rather than filmed treatment animations. Qualified clinical review and a first-time paired playtest remain outstanding.

![Scene caption and response gradients](screenshots/ui-scene-gradient.jpg)

![Transport scene with compact monitor and private responses](screenshots/ui-transport-gradient.jpg)

![Phone stretcher task with fixed recovery controls](screenshots/ui-phone-stretcher.jpg)
