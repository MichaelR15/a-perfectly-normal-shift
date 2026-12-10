# A Perfectly Normal Shift — V0.4 (Chapter 8 Corrective Vertical Slice)

A dependency-free local cooperative medical drama starter and **V0.4 Chapter 8 vertical slice** featuring Michael and Liv working an evening DRK ambulance call across Frankfurt (`F-RK 9202`). All 72 main scenes, 3 optional epilogue scenes, 10 case variants, and 115 frozen reference catalogue entries are preserved. Chapters `01`–`07` and `09`–`10` remain traversable compatibility placeholders awaiting chapter-by-chapter expansion **after personal user playtest approval of Chapter 8**. See [`docs/DEFINITIVE_V04_DESIGN.md`](./docs/DEFINITIVE_V04_DESIGN.md) for the authoritative V0.4 design contract.

## Quick Start (Windows PowerShell, Node.js 20+)

From this project directory:

```powershell
node scripts/validate.mjs
npm test
node src/server.mjs
```

1. Open `http://127.0.0.1:4173` in Browser Window 1 and click **Play Chapter 8 pilot →** (host plays **Michael**).
2. Copy the single-use invitation link into a second private/incognito browser window (`http://127.0.0.1:4173/?join=...`) to join as **Liv**.
3. **V0.4 Multi-Node Conversations**: Only the active speaker sees dialogue choices (`1`–`5` or click to commit immediately — no *Confirm* button on ordinary turns). The waiting partner watches the live scene with an unobtrusive turn indicator and zero exposure of upcoming private options. Conversations span variable-length multi-turn exchanges, rapid automatic character reactions (`OI.` / `WHATTT.` / `GIHIHI.`), interrupted-topic resumption, and quiet lulls.
4. **Complete 6-Phase Incident Lifecycle**:
   - **Phase A (`08.01`)**: Extended response drive across the Main (`D05`; Liv driving safely, Michael passenger with MDT/radio prep and multi-branch banter).
   - **Phase B (`08.02`)**: Rain-slicked curbside arrival at Schweizer Straße 14 (`D07`; portable Corpuls C3 & PAX pack unlatching).
   - **Phase C (`08.03`)**: Second-floor flat contact with Herr Markus Lindner (`46`); granular German/English enquiries, physical exams, and portable Corpuls lead attachment.
   - **Phase D (`08.04`)**: On-scene clinical positioning, lead-gated fictional protocol formulary (not delayed until late transport), and supporting driver **Jonas** arriving curbside.
   - **Phase E (`08.05`–`08.09`)**: Rear-compartment transport (`X03`–`X07`) combining resumed cab arguments, accidental physical comedy, all-personal blurred distraction sequences, independent 250 ms coupled physiology, and pre-bay handover teasing (or critical alarm interruption).
   - **Phase F (`08.10`)**: Interactive multi-question hospital handover with Receiving Nurse `Schwester Katja` in Notaufnahme Bay 2, shaped by what the crew actually asked, measured, and documented.
5. **Dual-Mode Corpuls C3-Inspired Monitor**:
   - **Compact Permanent Monitor** stays docked upper-left throughout active patient care (never hidden by drawers or the formulary).
   - Click **Expand ⤢** (or press `C`) to open the **Expanded Interactive Corpuls Console** with three `60 FPS` simulated sweep waveforms (ECG Lead II, SpO₂ Plethysmogram scaled by Perfusion Index, Impedance Respiration), manual NIBP cuff start, `Auto 60s` / `Auto 120s` cycling, alarm pause, and timestamped trend memory.
6. **Keyboard Shortcuts**: `1`–`5` or `ArrowUp`/`ArrowDown` for dialogue choices, `C` for Expanded Corpuls C3 console, `T` for full shift transcript & clinical log, `M` for opt-in procedural Web Audio, and `Escape` to close modals or open **☰ Menu** (pause clock, cinema/letterbox framing, reduced motion, English subtitles, reading pace, and Master/Ambience/Monitor volume sliders).

## Canonical Reference Assets

Six convenience `.webp` previews ship in `public/preview/`. To verify all `115/115` SHA-256 hashes against the immutable local reference library and import the 73 approved stills (64 primary + 7 night anchors `X01`–`X07` + 2 approved character expression master sheets `EXPR_Michael_01_Master` / `EXPR_Liv_01_Master`) into gitignored `public/references/`:

```powershell
node scripts/assets.mjs
node scripts/assets.mjs --apply
```

Restricted night variants (`X05P`–`X05W`, `X05M`) and prohibited kissing assets (`X05V`) are never imported or served. Do **not** run legacy `content/build_content.py`.

## Clinical, Media & Hosting Caveats

- **Fictional Prototype Clinical Model**: Coupled physiological variables, schematic 60 FPS waveforms (`SIMULATED · SCHEMATIC`), and coded formulary options (`Simulation agent A`, `Simulation agent B`, `Continued conservative monitoring`) are unvalidated gameplay placeholders — **not** medical advice or clinical training. Real medication names, doses, and German/Frankfurt Rettungsdienst SOP algorithms require documented review by qualified clinicians before replacement.
- **Placeholder Motion & Procedural Audio**: Scene visuals use verified canonical stills, temporary approved 4×3 character expression portraits (not claimed as character animation), temporary location staging cards for interior flat/Notaufnahme scenes (`08.03`, `08.04`, `08.10`), and local procedural Web Audio synthesis with zero character voices and zero paid media generation.
- **Local Loopback Testing Only**: `src/server.mjs` listens on `127.0.0.1:4173`, streams authenticated Server-Sent Events (`/api/stream`), and persists local dev sessions asynchronously to `.local/sessions-v04.json`. Do not deploy publicly without production authentication, TLS, durable database storage, and privacy review.

## Documentation Index

- [`docs/DEFINITIVE_V04_DESIGN.md`](./docs/DEFINITIVE_V04_DESIGN.md) — **Authoritative V0.4 design specification** (30-point redesign traceability, 6-phase lifecycle, multi-node conversation engine, coupled physiology, Dual-Mode Corpuls monitor, interactive handover)
- [`AGENTS.md`](./AGENTS.md) — Mandatory project rules, privacy/clinical guardrails, and Chapter 8 pilot gate constraints
- [`docs/PILOT_WALKTHROUGH.md`](./docs/PILOT_WALKTHROUGH.md) — V0.4 multi-perspective visual walkthrough (`1920×1080`, `1600×900`, `1366×768`), representative branching transcripts, and handover outcomes
- [`docs/TEST_REPORT.md`](./docs/TEST_REPORT.md) — V0.4 validator (`116` nodes × `216` clinical states), automated (`15/15`), and `7`-playstyle live two-browser verification report
- [`docs/DEFINITIVE_V03_DESIGN.md`](./docs/DEFINITIVE_V03_DESIGN.md) — Retained V0.3 baseline design reference (50-question contract)
- [`ANTIGRAVITY_PROMPT.md`](./ANTIGRAVITY_PROMPT.md) — Earlier V0.3 handover brief (superseded where conflicting by V0.4)
- [`docs/STORY_BIBLE.md`](./docs/STORY_BIBLE.md) — Episode 02 narrative structure and character notes
- [`docs/GAME_DESIGN.md`](./docs/GAME_DESIGN.md) — General episode systems overview
- [`docs/CLINICAL_SPEC.md`](./docs/CLINICAL_SPEC.md) — Provisional clinical case notes and future German/Frankfurt protocol review requirements
- [`docs/CONTINUITY.md`](./docs/CONTINUITY.md) — Canonical Frankfurt DRK RTW (`F-RK 9202`) geometry, wardrobe, and asset restrictions
- [`docs/ACCEPTANCE.md`](./docs/ACCEPTANCE.md) — Acceptance criteria reference
