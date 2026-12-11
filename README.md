# A Perfectly Normal Shift — V0.5 (Chapter 8 Pilot Candidate)

A dependency-free local cooperative medical drama and **V0.5 Chapter 8 vertical slice** featuring Michael and Liv working an evening DRK ambulance call across Frankfurt (`F-RK 9202`). All 72 main scenes, 3 optional epilogue scenes, 10 case variants, and 115 frozen reference catalogue entries are preserved. Chapters `01`–`07` and `09`–`10` remain traversable compatibility placeholders awaiting chapter-by-chapter expansion **after personal user playtest approval of Chapter 8**. See [`docs/DEFINITIVE_V05_DESIGN.md`](./docs/DEFINITIVE_V05_DESIGN.md) for the authoritative V0.5 design contract.

## Quick Start (Windows PowerShell, Node.js 20+)

From this project directory:

```powershell
node scripts/validate.mjs
npm test
node src/server.mjs
```

1. Open `http://127.0.0.1:4173` in Browser Window 1 and choose:
   - **Play Chapter 8 pilot →** *(Current detailed development candidate — full 6-phase incident)*
   - **Play opening prototype (01.01–01.02) →** *(Global sequential conversation demo outside Chapter 8)*
   - **Full shift (dev preview) →** *(Unfinished preview; unmigrated scenes use explicit `preview_continue` placeholders and never fall back to simultaneous dialogue)*
2. Copy the single-use invitation link into a second private/incognito browser window (`http://127.0.0.1:4173/?join=...`) to join as **Liv**.
3. **V0.5.4 Global Sequential Multi-Node Conversations (`229` nodes, `546` choices across `12` migrated scenes: `01.01`–`01.02` + `08.01`–`08.10`)**:
   - Only the active speaker sees dialogue choices (`1`–`5` or click to commit immediately). The waiting partner watches the live scene with zero exposure of upcoming private options.
   - New lines and rapid automatic micro-reactions (`Impossible.` / `WOWWWW.` / `EXCUSE ME?`) reveal sequentially in a staged queue with explicit expression tags (12 authored moods); click-to-skip and `prefers-reduced-motion` instant reveal are supported.
   - Five contextual choice layouts (`banter`, `rapid`, `personal`, `clinical`, `handover`) adapt the interface to the moment.
   - Reading/idle timers (`idleSeconds`) are decoupled from clinical physiology (`patient.age`), letting Phase A (`08.01`) sustain 15-turn / 21-line conversations before arrival.
4. **Complete 6-Phase Incident Lifecycle**:
   - **Phase A (`08.01`)**: Extended response drive across the Main (`D05`) with 5 distinct openers and 3 optional mid-drive sub-threads (innocence trial, Minecraft/gaming disasters, IgM/IgG pop quiz).
   - **Phase B (`08.02`)**: Rain-slicked curbside arrival at Schweizer Straße 14 (`D07`; portable Corpuls C3 unlatching & accidental hand contact).
   - **Phase C (`08.03`)**: Second-floor flat contact with Herr Markus Lindner (`46`); case-specific German/English enquiries (`onset`, `symptoms`, `meds_allergies`, `prior_episodes`, `perfusion`), physical exams, and portable Corpuls sensor hookup.
   - **Phase D (`08.04`)**: On-scene care with the **V0.5 Five-Stage Cooperative Treatment Workflow** (`Select` → `Verify contraindications` → `Prepare` → `Administer` → `Note response`, where Michael can verify and prepare while Liv leads administration) and supporting driver **Jonas** arriving curbside.
   - **Phase E (`08.05`–`08.09`)**: Rear-compartment transport (`X03`–`X07`) combining resumed cab arguments, accidental physical comedy, all-personal blurred distraction sequences, independent 250 ms coupled physiology, and pre-bay handover dares that dynamically determine who leads `08.10`.
   - **Phase F (`08.10`)**: Interactive Notaufnahme Bay 2 handover with Receiving Nurse `Schwester Katja` (led by Liv or Michael depending on `08.09`), case-exact interpolated facts, partner recovery, and **8 distinct handover outcome classifications**.
5. **Dual-Mode Corpuls C3-Inspired Monitor**:
   - **Compact Permanent Monitor** stays docked upper-left throughout active patient care (never hidden by drawers or the treatment workflow).
   - Click **Expand ⤢** (or press `C`) to open the **Expanded Interactive Corpuls Console** with **MAP** alongside NIBP, three `60 FPS` simulated sweep waveforms (ECG Lead II, SpO₂ Plethysmogram, Impedance Respiration), manual & Auto-NIBP cycling, alarm pause, and **Monitor / Trends / Sensors** tabs.
6. **Keyboard Shortcuts**: `1`–`5` or `ArrowUp`/`ArrowDown` for dialogue choices, `C` for Expanded Corpuls C3 console, `T` for full shift transcript & clinical log, `M` for opt-in procedural Web Audio cues, and `Escape` to close modals or open **☰ Menu**.

## Canonical Reference Assets

Six convenience `.webp` previews ship in `public/preview/`. To verify all `115/115` SHA-256 hashes against the immutable local reference library and import the 73 approved stills into gitignored `public/references/`:

```powershell
node scripts/assets.mjs
node scripts/assets.mjs --apply
```

Restricted night variants (`X05P`–`X05W`, `X05M`) and prohibited kissing assets (`X05V`) are never imported or served. Do **not** run legacy `content/build_content.py`.

## Clinical, Media & Hosting Caveats

- **Fictional Prototype Clinical Model**: Coupled physiological variables, schematic waveforms (`SIMULATED · SCHEMATIC`), and coded formulary options (`Simulation agent A`, `Simulation agent B`, `Continued conservative monitoring`) are unvalidated gameplay placeholders — **not** medical advice or clinical training.
- **Placeholder Motion & Procedural Audio**: Scene visuals use verified canonical stills, temporary approved 4×3 character expression portraits (not claimed as character animation), clearly labelled temporary location staging cards for interior flat/Notaufnahme scenes (`08.03`, `08.04`, `08.10`), and local procedural Web Audio synthesis with zero character voices and zero paid media generation.
- **Local Loopback Testing Only**: `src/server.mjs` listens on `127.0.0.1:4173`, streams authenticated Server-Sent Events (`/api/stream`), and persists local dev sessions asynchronously to `.local/`. Do not deploy publicly without production authentication, TLS, durable storage, and privacy review.

## Documentation Index

- [`docs/DEFINITIVE_V05_DESIGN.md`](./docs/DEFINITIVE_V05_DESIGN.md) — **Authoritative V0.5 design specification**
- [`docs/MIGRATION_INVENTORY.md`](./docs/MIGRATION_INVENTORY.md) — **V0.5.4 global 75-scene sequential migration inventory** (12 migrated, 4 explicit mutual, 59 unmigrated placeholders)
- [`docs/NARRATIVE_QUALITY_REPORT.md`](./docs/NARRATIVE_QUALITY_REPORT.md) — V0.5 editorial audit, graph metrics (`191` nodes / `438` choices), and verbatim branching transcripts
- [`docs/CLINICAL_SIMULATION_AUDIT.md`](./docs/CLINICAL_SIMULATION_AUDIT.md) — V0.5 3-variant physiological audit, multi-stage treatment provenance, and known clinical limitations
- [`docs/MEDIA_SHOT_MANIFEST.md`](./docs/MEDIA_SHOT_MANIFEST.md) — Provisional Chapter 8 shot list and missing-asset inventory
- [`docs/TEST_REPORT.md`](./docs/TEST_REPORT.md) — V0.5 validator (`864` permutations), automated (`23/23`), and live two-browser CDP metrics report
- [`docs/PILOT_WALKTHROUGH.md`](./docs/PILOT_WALKTHROUGH.md) — V0.5 multi-perspective visual walkthrough (`1920×1080`, `1600×900`, `1366×768`) and handover outcomes
- [`AGENTS.md`](./AGENTS.md) — Mandatory project rules, privacy/clinical guardrails, and Chapter 8 pilot gate constraints
- [`docs/DEFINITIVE_V04_DESIGN.md`](./docs/DEFINITIVE_V04_DESIGN.md) / [`docs/DEFINITIVE_V03_DESIGN.md`](./docs/DEFINITIVE_V03_DESIGN.md) — Earlier design baselines
- [`docs/STORY_BIBLE.md`](./docs/STORY_BIBLE.md), [`docs/GAME_DESIGN.md`](./docs/GAME_DESIGN.md), [`docs/CLINICAL_SPEC.md`](./docs/CLINICAL_SPEC.md), [`docs/CONTINUITY.md`](./docs/CONTINUITY.md), [`docs/ACCEPTANCE.md`](./docs/ACCEPTANCE.md) — Supporting project specifications
