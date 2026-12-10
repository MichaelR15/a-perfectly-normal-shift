# V0.3 Chapter 8 Vertical Slice — Visual Walkthrough & Stage C Report

> [!IMPORTANT]
> **Pilot Approval Gate (Stage C)**: Per [AGENTS.md](../AGENTS.md) and [ANTIGRAVITY_PROMPT.md](../ANTIGRAVITY_PROMPT.md), development stops at the polished Chapter 8 vertical slice for playtest approval before expanding Chapters `01`–`07` and `09`–`10`, commissioning media, or redesigning storage/authentication for remote hosting.

---

## 1. Before vs. After Layout Audit (`1366x768`)

In the Stage A live two-browser audit of the starter baseline (`v0.3-starter`), the right-docked `.clinical` panel overlapped `#hud` (`2,970 px²`) and obscured Liv's head/face (`26,904 px²` at `1366x768`), `#treatment-root` overlapped `#scene-label` (`1,026 px²`), and `.choices-panel` displayed a horizontal scrollbar during choice transitions.

Docking the compact permanent **Patient Monitor** and contextual **Test Formulary** over the left equipment-wall zone (`<39.5%` viewport width on `1366x768`) leaves **100% of Liv's face, Michael's face, and the patient on the stretcher unobstructed** across `1920x1080`, `1600x900`, and `1366x768`.

### Scene `08.03` (`1366x768`, Liv View)
| Starter Baseline (`v0.3-starter`) | Polished V0.3 Vertical Slice |
|---|---|
| ![Baseline 08.03 at 1366x768](./screenshots/baseline_0803_liv_1366.png) | ![Polished 08.03 at 1366x768](./screenshots/v03_0803_liv_1366.png) |

### Scene `08.09` Formulary + Permanent Monitor (`1366x768`, Liv View)
| Starter Baseline (`v0.3-starter`) | Polished V0.3 Vertical Slice |
|---|---|
| ![Baseline 08.09 formulary at 1366x768](./screenshots/baseline_0809_formulary_1366.png) | ![Polished 08.09 formulary at 1366x768](./screenshots/v03_0809_liv_formulary_1366.png) |

---

## 2. Chapter 8 Playthrough (`1920x1080` Two-Browser Verification)

### Title Screen & Chapter 8 Pilot Entry
![Welcome screen](./screenshots/v03_welcome_1920.png)

### `08.01` — Third Dispatch (German Leitstelle + English Subtitle)
![08.01 Third dispatch](./screenshots/v03_0801_michael_1920.png)

### `08.03` — Loading & Departure (Liv Initiates Turn; Permanent Monitor Active)
![08.03 Loading and departure](./screenshots/v03_0803_liv_1920.png)

### `08.03` — Media Director Equipment Cutaway (`C09` PAX Kit Verification)
![08.03 PAX cutaway](./screenshots/v03_0803_cutaway_1920.png)

### `08.07` — Optional Mutual Quiet Joke & Safe Clipboard Hand Brush Reaction
![08.07 Mutual hand brush reaction](./screenshots/v03_0807_hand_brush_1920.png)

### `08.09` — Pre-Arrival Review, Factual Action Confirmation & Coded Test Formulary
![08.09 Liv formulary](./screenshots/v03_0809_liv_formulary_1920.png)

### `08.10` — Coordinated Joint Handover Decision
![08.10 Joint handover](./screenshots/v03_0810_joint_handover_1920.png)

### End-of-Pilot Optional Clinical/Teamwork Debrief & Variant Replay
![Pilot review and debrief](./screenshots/v03_0810_review_debrief_1920.png)

---

## 3. Summary of Stage A & Stage B Changes

- **Canonical Reference Integrity** ([scripts/assets.mjs](../scripts/assets.mjs), [scripts/validate.mjs](../scripts/validate.mjs)): Verified `115/115` SHA-256 hashes against the immutable reference library; imported only the 71 approved stills into gitignored `public/references/`; enforced exclusion of restricted night variants (`X05P`–`X05W`, `X05M`) and prohibited kissing imagery (`X05V`). All screenshots are verified free of invitation tokens.
- **Polling Focus & Control Stability** ([public/app.js](../public/app.js)): Split live monitor text updates (`#clinical-live`) from interactive controls (`#clinical-drawer`) and implemented `data-focus` restoration across `<select>`, `<input>`, and `<button>` controls so 1-second polling and agent selection never drop focus or clicks.
- **Beat/Turn Resolver & Screenplay** ([src/engine.mjs](../src/engine.mjs), [content/chapters.json](../content/chapters.json)): Six distinct escalating overlap beats (`08.03`–`08.08`) with varied initiators (`Liv` and `Michael`), authored conditional replies per initiator event, `doneText` adaptation for completed one-off tasks, cross-beat memory callbacks, optional safe hand brush in `08.07` (both mutual and opt-out/care paths verified), and a shared **joint handover decision** in `08.10`.
- **Multi-Finding Fictional Clinical Model** ([content/clinical_cases.json](../content/clinical_cases.json), [content/pilot_treatments.json](../content/pilot_treatments.json)): Separate case-dependent coded formulary data layer (`Simulation agent A`, `Simulation agent B`, `Continued monitoring`), timestamped BP/pulse observation log, history/exam/trend findings record, non-grading factual confirmations during play, and an optional post-pilot debrief separating underlying illness course from avoidable process omissions.
- **Media Director & Synthesized Audio** ([public/media_director.js](../public/media_director.js), [public/media.json](../public/media.json)): Dual-buffered film cross-dissolves, optional muted video loop slots, preloading, approved equipment cutaways (`C04`, `C08`, `C09`), reading pace controls, reduced-motion mode, and opt-in procedural Web Audio synthesis with Master/Ambience/Monitor sliders and zero character voices.

---

## 4. Verification Summary

| Check | Command | Result |
|---|---|---|
| Content & schema validation | `node scripts/validate.mjs` | **PASS** (72 main + 3 epilogue scenes, 10 variants, 115 IDs/hashes) |
| Reference SHA-256 verification | `node scripts/assets.mjs` | **PASS** (`115/115` verified; 71 approved stills) |
| Automated Engine + HTTP tests | `npm test` | **21/21 PASS** (`20` engine + `1` live HTTP lifecycle/security/replay test) |
| Live Two-Browser Multi-Viewport E2E | Chromium CDP (`1920x1080`, `1600x900`, `1366x768`) | **PASS** (`0` scrollbars, `0` UI overlaps, `0` crew/patient face overlaps) |

---

## 5. Clinical, Media & Hosting Caveats

> [!WARNING]
> - **Fictional Clinical Data Only**: Patient trajectories, numbers, decorative monitor trace, and coded formulary entries are unvalidated gameplay placeholders — **not** medical advice or clinical instruction. Real drugs, doses, and German/Frankfurt SOP logic require documented review by qualified clinicians before replacement.
> - **Placeholder Motion & Local Loopback Server**: No paid video or voice media has been generated. `src/server.mjs` binds `127.0.0.1:4173` for local two-browser testing only and must not be deployed publicly without production authentication, TLS, durable database storage, and privacy review.
