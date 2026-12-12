# Cinematic UI correction and full responsive audit

12 December 2026 · Local branch `codex/cinematic-shift` · Supersedes the visual assessment in [the previous polish report](UI_POLISH_V072.md).

**Subsequent visual-quality findings:** the [medical artwork audit](MEDICAL_ART_QUALITY_V072.md) finds all ten procedure games below the cinematic production bar, including canvas distortion and targets detached from their objects. The layout/control results below do not establish finished task artwork.

The submitted phone monitor was not acceptable: it duplicated the device view, crowded task and dialogue surfaces together, and applied scene gradients to controls. This correction separates the visual roles of scene text, buttons and instruments. The result has flat controls, transparent scene scrims, one focused work surface, and a compact route back to the full bilingual dialogue.

The scope is the shared UI across all **75 scene anchors**, not a new story or engine architecture. The authored scenes, private options, 38 task definitions, ten procedure types, clinical model, saved checkpoints, character/vehicle references and read-only 115-entry catalogue are preserved. **Original audit items 45 and 46 remain excluded:** no role tutorial or new waiting-player activity was added.

## Research and design decisions

Research covered medical information displays, cinematic dialogue, ordinary game menus, accessibility, and the difference between pointer and keyboard navigation. The games are design references, not clinical authorities. Their artwork and assets have not been copied into this project.

| Reference | Observation and application |
| --- | --- |
| [Ambulance Life screenshots](https://www.xboxachievements.com/game/ambulance-life-a-paramedic-simulator/screenshots/) and [developer updates](https://steamcommunity.com/app/1926520/announcements/?l=english) | The patient tablet provides a specific place for medical detail. This supports a coherent instrument/record view and explicit tool state. The public screenshot gallery was viewed; the Steam store age gate was not bypassed. |
| [Project Hospital patient card](https://www.gamepressure.com/project-hospital/patients-card/z1b924) | An older comparison for separating findings, available actions and recorded work. Its dense management screen is unsuitable as this game's main scene presentation; the useful information is retained behind the patient chart and task details. |
| [Detroit: Become Human dialogue example](https://www.alza.cz/detroit-become-human-recenze) | Contextual responses can sit beside a scene without turning each response into a large card. Replies here use numbered text, restrained focus feedback and a scene scrim. |
| [Control equipment menu](https://www.pcgamer.com/control-abilities-mods-skill-tree-levitate/) | Clear selection hierarchy and restrained flat surfaces informed the task list, primary/secondary controls and persistent Back/Close navigation. |
| [The Last of Us Part II accessibility controls](https://www.playstation.com/en-gb/games/the-last-of-us-part-ii/accessibility/) | Subtitle background, readable text, alternate input and motion settings have distinct purposes. Scene text treatment is separated from buttons; translations, manual reading and reduced motion remain available. |
| [Current Xbox navigation guidance](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-112-ui-navigation) and [text guidance](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-101-text-display) | Predictable focus, persistent return controls, reflow, readable text and multiple inputs informed the keyboard tabs, input prompts and responsive work area. These are design references, not an accessibility certification. |

The layout responds to **available height as well as width**. Phones prioritize readings before traces. Desktop has room for traces alongside readings. Short landscape windows use a compact vital rail and a Read dialogue control instead of compressing a full transcript below the task. Long records scroll inside their own view; the navigation and next clinical action stay visible.

## Findings corrected

| Area | Defect or quirk | Final correction |
| --- | --- | --- |
| Style hierarchy | Legacy component selectors overrode later visual fixes. | Imported the existing base styling into a legacy CSS layer and consolidated the cinematic presentation. The base file and working components remain. |
| Controls | Transparent gradients spread onto buttons. | Flat primary and secondary controls; reply text has restrained selection/focus feedback. No button background images in the layout checks. |
| Scene presentation | Large bordered cards competed with the artwork. | Transparent scene/text scrims, quiet top rail, smaller supporting controls and no large reply cards. |
| Monitor duplication | Compact and expanded monitors appeared together. | Expanded monitor replaces the compact view. |
| Monitor heading | Long uppercase device/patient headings crowded Close and repeated sensor labels. | Short device heading, separate patient/age/simulation line, consistent Back and Close controls; sensor detail remains in Sensors. |
| Phone monitor | Traces dominated while useful readings were lower down. | Readings first on phones; traces alongside them on desktop. |
| Waveform rendering | Backing pixels were treated as CSS pixels, shrinking text on high-density displays. | Device-pixel-ratio backing resolution with drawing in logical CSS dimensions; 12px channel labels. |
| Disconnected traces | Repeated large disconnected captions crowded channel labels. | Concise channel status plus the full sensor status view. No readings invented for disconnected sensors. |
| Pressure action | Primary measurement/setup action could disappear below scroll content. | Pinned action below the monitor body; a running cuff cycle disables duplicate measurement commands. |
| Sensor actions | A sensor button led to another button that started the same task. | Directly start the existing interactive procedure, or reopen its saved instance. |
| Monitor reopening | Opening the monitor could land on a stale Sensors tab. | New openings show readings. Returning from dialogue restores the prior tab and scroll position. |
| Monitor keyboard tabs | Selection did not provide complete tab keyboard navigation. | Roving tab focus, Arrow keys, Home/End, labelled panel relationships and visible focus. |
| Alarm presentation | Expanded view lacked the compact view's full alarm text. | Both views receive the authoritative alarm text; pausing alarm audio retains the visible text. No new alarm thresholds. |
| Clinical detail | Removing clutter risked hiding useful patient information. | Patient cues remain in the chart and Sensors, updated without replacing the view. |
| Chart measurements | Recorded detail could be less complete than the underlying observation. | Display recorded MAP, SpO₂, PI and RR when present, alongside BP/HR. |
| Empty chart | Empty section headings looked like missing content. | Explicit messages for unrecorded findings, care and measurements. |
| Work/dialogue competition | Full captions consumed task space and created competing scroll regions. | Compact live caption ribbon with an explicit full bilingual dialogue view. Short windows retain the Read control. |
| History return | Reading dialogue lost the selected work context. | Back/Escape return to the same surface, procedure, monitor tab and scroll position. |
| History freshness | Automatic committed entries could leave the full-history cache stale without a new player action. | Cache identity includes the conversation position and latest retained entries. |
| Manual reading in care | Players could read history but had to leave the task to acknowledge the current dialogue. | Explicit Continue/Mark current dialogue read footer in history, using the existing server acknowledgement. Opening history does not acknowledge automatically. |
| Caption controls | A cached button could say Close log after history had closed. | Stable Transcript label on the scene. |
| Reading preferences | Changing reduced motion could reset manual readiness unnecessarily. | Reset readiness only when actually switching into manual pace. |
| Care discoverability | Loading/active work obscured access to examination and preparation. | More patient care reuses the existing procedures and puts examination, positioning and preparation in a clear list. |
| Explicit loading action | Load the stretcher could reopen an unrelated active examination. | Explicit procedure destinations select movement; unrelated saved work remains available under Other procedures. |
| Partner requests | Generic task selection could reopen the wrong active procedure. | Partner prompts target the corresponding procedure instance. |
| Task headings | Long generic headings and repeated instructions consumed the interaction area. | Short task heading, pinned control hint, current object/instruction; broader guide material remains in Task details. |
| Reopening tasks | Returning to an existing challenge could leave part of its canvas below the work area. | Restore its interaction into view on reopen and preserve the challenge/progress. |
| Task feedback | Progress/errors and pause/cancel could disappear inside the scrolling body. | Feedback and recovery actions remain in a fixed footer; partner checks have a feedback footer too. |
| Incorrect blocked reason | Driving or retrieval could be described as a general pause. | Separate messages for driving, partner connection, pause, current work and saving; disabled canvas semantics. |
| Fleeting errors | Invalid-input instructions could be replaced on the next animation frame. | Notices persist for at least 1.8 seconds, longer for longer messages, and clear on corrected input. Server errors remain until resolved/restarted. |
| Status announcements | Percentage changes risked flooding assistive announcements. | Percent updates are quiet; state/error notices use polite announcements. |
| Motor targets | Small screen targets were harder to acquire than intended. | Minimum pointer tolerances for drag/trace/sequence, larger point numbering and keyboard alternatives. Drag completion matches the existing server tolerance. |
| Short desktop | A task edge could cover part of the compact NIBP value. | Compact landscape presentation also applies to short desktop windows; vital and work rectangles no longer overlap in the checked views. |
| UI layering | The task drawer's leftover blur/stacking layer could obscure Read dialogue. | Removed the drawer blur and put the workspace within the common app layer. Verified the visible link's hit target and ordinary pointer activation. |
| Compact status | A one-pixel overflow produced a stray vertical scrollbar. | Enough height for the actual compact status row. |
| Scroll/focus stability | Rebuilding records could jump the detail view or focus. | Preserve body scroll within a session/scene/tab context; retain focus and restore it on return. |
| Outcome language | A pre-loading loss route could be labelled as ordinary handover work. | Incident records label and conditional available actions follow the existing authoritative care status. |

## Verification

The [full layout results](UI_FOCUS_LAYOUT_CHECKS.csv) contain **765 views**, with no remaining failures against their recorded checks. The [75-scene checklist](UI_FOCUS_SCENE_CHECKLIST.csv) groups the scene results. The [live interaction checklist](UI_FOCUS_LIVE_CHECKS.csv) records **26 passing checks**.

| Coverage | Method and result |
| --- | --- |
| All 75 scenes, both roles | **600 views:** 320×568, 390×844, 1366×768 and 1920×1080. No document overflow, clipped control text, gradient buttons, caption bottoms outside the frame or launcher/caption collisions were found. All 75 desktop compositions were visually reviewed in five contact sheets. |
| All ten procedure types | **110 views:** each type at all eleven sizes below. Interaction canvases fit their scroll bodies; recovery controls fit the work surface. Final task checks were rerun after the layering correction. |
| Expanded monitor | **11 views**, one at each size below. No duplicate compact monitor, clipped controls or off-panel primary action. |
| Supporting screens | **36 views:** dialogue/picture/sound settings, patient care, chart, supplies, equipment, radio and history at 320×568, 390×844, 844×390 and 1366×768. |
| Device destinations | **Four additional phone views:** suction, ventilator, oxygen and stair chair. Stretcher navigation is checked through its shared movement procedure. |
| Manual history footer | **Four additional views:** 320×568, 390×844, 960×540 and 1366×768. Unread acknowledgement stays inside the panel and clear of the vital rail. |
| Actual input | Dragged all four ECG leads; steady sensor fitting; cuff tracing by number keys; hose drag; examination holds; ordered rig checks; eight separate fastener presses; timed preparation, separate Liv verification and final authorisation holds; keyboard positioning after returning from history. |
| Shared state | Both player sessions connected. Retrieved equipment through the timed action, completed ECG/sensor setup, performed two real shared cuff cycles, reviewed their Trends rows, and recorded examination findings in all three evening variants. |
| Restrictions/outcomes | Verified pause/pending restrictions, live driver guard, pre-loading loss closure/Incident records, unstable transport presentation, manual reading, title/practice, ending/review/replay and enabled invitation recovery. The driver guard uses an intentionally unusual saved-task fixture, not a normal story branch. |
| Regression suite | `npm test`: **98/98 pass**, rerun after the final JavaScript layering change. Includes HTTP/SSE, authentication, server-authoritative procedures, inventory, all case variants and continuity checks. |
| Content validator | `node scripts/validate.mjs`: 75 scenes, 115 catalogue IDs, 439 conversation nodes, 997 authored choices plus four mutual scenes; 864 clinical/handover permutations, no dangling nodes/dead ends/prohibited assets. |
| Dialogue traversal | `node scripts/audit-dialogue.mjs`: **288 complete runs**, all 75 anchors, all **1,049 options**, 26 mutual combinations, no uncovered options or traversal failures. 964 options reached by traversal and 85 conditional fixtures. No direct-cut reveal/hold timing mismatch. |
| Catalogue and media | `node scripts/assets.mjs`: **115/115 hashes**, dry run. `node scripts/production-manifests.mjs --check` and `node scripts/audit-media.mjs --check` pass. No reference changes or paid media. |
| Source hygiene | Changed JavaScript passes `node --check`; `git diff --check` passes. Audit sessions, invitation tokens and raw logs remain under ignored `.local`. |

The eleven task/monitor sizes are **320×568, 390×844, 640×360, 844×390, 768×1024, 1024×768, 1280×720, 1366×768, 1920×1080, 2560×1080 and 960×540**. These include narrow phones, phone landscape, tablets, short desktop windows, laptops, desktop and ultrawide.

Caption pacing is text-only. The existing 1.4-second minimum dwell, translation-aware reading duration, Relaxed/Normal/Brisk choices and manual continuation remain. Explicit Skip can shorten a line by player choice. Task error feedback now also survives long enough to read. No character voice system was introduced.

## What this establishes, and what remains

The scene sweep uses isolated, paused canonical checkpoints with opening captions already read and reduced motion for repeatable capture. Live work is tested separately. The fixed-size frames establish game layout at those dimensions; they are not physical phone/tablet testing or a certification of every browser, screen reader, controller, touch device, zoom level or frame rate. The native browser's available window can be smaller than a desktop test frame; screenshots capture the full test frame. Live pointer checks use controls inside the visible input viewport.

All ten task types and six input mechanics remain. This does not mean every stage of every task, every long-history combination and all 1,049 dialogue options were manually played in the browser. Engine execution coverage, layout coverage and the live checklist are separate evidence. A first-time paired playtest and physical touch-device pass remain useful production checks. The old report's blocked phone/driver rechecks have now been completed; there was no browser block in this final pass.

The temporary medical/station schematics are not final cinematic assets. [Every scene's image/video status](SCENE_MEDIA_AUDIT.md) and the [75-row media inventory](SCENE_MEDIA_INVENTORY.csv) still report **48 assigned still files, 27 missing image files and zero playable scene videos**. The full-motion plan has **526 coverage slots**. UI polish does not complete those videos, replace the artwork, or establish qualified clinical validation. No additional story expansion was undertaken.

## Screenshots

Live scene with transparent text treatment and flat replies:

![Cinematic desktop scene](screenshots/ui-focus-scene-pc.jpg)

Live recorded observations in the expanded monitor, paused for the screenshot:

![Desktop monitor](screenshots/ui-focus-monitor-pc.jpg)

The same recorded monitor state on a phone:

![Phone monitor](screenshots/ui-focus-monitor-phone.jpg)

Phone movement task, paused fixture with retained detail and recovery controls:

![Phone task](screenshots/ui-focus-task-phone.jpg)

Short desktop treatment-preparation layout:

![Short desktop task](screenshots/ui-focus-short-desktop.jpg)
