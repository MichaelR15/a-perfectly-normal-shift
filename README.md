# A Perfectly Normal Shift — V0.3 (Chapter 8 Polished Vertical Slice)

A dependency-free local cooperative medical drama starter and polished **Chapter 8 vertical slice**. All 72 main scenes, 3 optional epilogue scenes, 10 case variants, and 115 frozen reference catalogue entries are preserved. Earlier/later chapters (`01`–`07`, `09`–`10`) remain traversable placeholders awaiting chapter-by-chapter expansion after pilot approval. See `docs/DEFINITIVE_V03_DESIGN.md` for locked creative and technical rules.

## Quick Start (Windows PowerShell, Node.js 20+)
From this project directory:

```powershell
node scripts/validate.mjs
npm test
node src/server.mjs
```

1. Open `http://127.0.0.1:4173` and click **Play Chapter 8 pilot →**.
2. Copy the single-use invitation link into a separate private/incognito browser window to join as **Liv** (host plays **Michael**).
3. `08.01`–`08.02` establish dispatch and initial scene assessment; `08.03`–`08.09` use explicit turn-based responses with varied initiators, conditional partner replies, and parallel clinical actions; `08.10` uses a coordinated **joint handover decision**.
4. The compact **Patient Monitor** stays permanently visible on the upper-left during patient care (collapsing tools hides only the action/record drawer, never the observations). In `08.09`, Liv can open the separate **Test formulary** overlay alongside the live monitor.
5. After `08.10`, expand the optional clinical & teamwork debrief if desired, or launch a replay (same case, new case, or explicit variant selection: *Stable transport*, *Recurring symptoms*, *Unexpected deterioration*). Liv can click **Join host replay →** directly from her review screen.
6. Keyboard shortcuts: `1`–`4` or `ArrowUp`/`ArrowDown` to navigate choices, `Enter` to confirm simultaneous/joint choices, `M` to toggle opt-in synthesized sound, `T` for transcript, `Escape` to close overlays or open **☰ Menu** (pause clock, letterbox/fill framing, reduced motion, English subtitles, reading pace, and Master/Ambience/Monitor volume sliders).

## Canonical Reference Assets
Six convenience `.webp` previews ship in `public/preview/`. To verify all `115/115` SHA-256 hashes against the immutable local reference library and copy the 71 approved stills (64 primary + 7 night anchors `X01`–`X07`) into gitignored `public/references/`:

```powershell
node scripts/assets.mjs
node scripts/assets.mjs --apply
```

If multiple `Medical_Shift_Definitive_References_*` folders exist in `Downloads`, pass the exact source directory path as the first argument. Restricted night variants (`X05P`–`X05W`, `X05M`) and prohibited kissing assets (`X05V`) are never imported or served. Do **not** run legacy `content/build_content.py`.

## Clinical, Media & Hosting Caveats
- **Fictional Prototype Clinical Model**: Case drift, multi-finding records, decorative monitor trace, and coded formulary options (`Simulation agent A`, `Simulation agent B`, `Continued monitoring`) are unvalidated test abstractions — **not** clinical instruction or medical advice. Real drug names, doses, and German/Frankfurt SOP logic require documented review by qualified clinicians before replacement.
- **Placeholder Motion & Synthesized Audio**: `public/media.json` supports optional muted inline video loops (`null` by default, falling back to verified canonical stills, dual-buffer film dissolves, and approved equipment cutaways `C04`/`C08`/`C09`). Opt-in audio uses local procedural Web Audio synthesis with zero external audio samples and zero character voices. No paid media generation has been performed.
- **Local Loopback Testing Only**: `src/server.mjs` listens on `127.0.0.1:4173` and persists local dev state to `.local/sessions-v03.json`. Do not expose directly to the public internet without production authentication, TLS, durable storage, and privacy review. See `docs/TEST_REPORT.md` for full verification evidence.

## Documentation Index
- [`AGENTS.md`](./AGENTS.md) — Mandatory project rules, privacy/clinical guardrails, and pilot gate constraints
- [`docs/DEFINITIVE_V03_DESIGN.md`](./docs/DEFINITIVE_V03_DESIGN.md) — Authoritative V0.3 creative & technical design specification (50-question traceability)
- [`ANTIGRAVITY_PROMPT.md`](./ANTIGRAVITY_PROMPT.md) — V0.3 vertical slice handover specification (Stages A, B, and C)
- [`docs/PILOT_WALKTHROUGH.md`](./docs/PILOT_WALKTHROUGH.md) — Stage C visual UI audit (`1920x1080` & `1366x768` screenshots) and pilot completion report
- [`docs/TEST_REPORT.md`](./docs/TEST_REPORT.md) — Automated (`21/21`) and live two-browser multi-viewport verification report
- [`docs/STORY_BIBLE.md`](./docs/STORY_BIBLE.md) — Episode 02 narrative structure, character dynamics, and tone guidelines
- [`docs/GAME_DESIGN.md`](./docs/GAME_DESIGN.md) — Systems architecture and staged implementation roadmap
- [`docs/CLINICAL_SPEC.md`](./docs/CLINICAL_SPEC.md) — Provisional clinical case notes and future German/Frankfurt protocol review requirements
- [`docs/CONTINUITY.md`](./docs/CONTINUITY.md) — Canonical Frankfurt DRK RTW (`F-RK 9202`) geometry, wardrobe, and asset restrictions
- [`docs/ACCEPTANCE.md`](./docs/ACCEPTANCE.md) — Acceptance criteria and pre-production test plan
