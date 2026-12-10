# A Perfectly Normal Shift — V0.3

A self-contained local development starter plus Chapter 8 vertical slice. All 72 main scenes and 3 optional epilogue scenes retained. This is not the finished 45–60 minute game. Earlier chapters still use legacy UI flow and provisional clinical gameplay. Read docs/DEFINITIVE_V03_DESIGN.md for the full locked design, and ANTIGRAVITY_PROMPT.md for the next development phase.

## Start (Windows PowerShell, Node.js 20+)
Extract this ZIP into a NEW directory, then open the `A_Perfectly_Normal_Shift` subfolder. Do not overwrite the old project. From this subfolder:

```powershell
node scripts/validate.mjs
npm test
node src/server.mjs
```

Open http://127.0.0.1:4173 and choose **Play Chapter 8 pilot** (recommended). Copy the invite into a private browser window. Control Michael in one, Liv in the other. On the first two beats, select and confirm; subsequent beats have direct turn-based responses. Use the clinical tools when available, including repeat observations. The monitor stays visible while a patient is active. Only Liv can record the fictional treatment in the review scene. End-of-pilot debrief is optional; replay the same case, a random seed or explicitly select a variant after finishing. Full shift is available from the other start button. Use Ctrl+C to stop. If 4173 is occupied, stop previous server before launching. New sessions are separate from V0.1/V0.2; old saves are not migrated.

## Assets
Six bundled WebP previews are supplied conversation attachments, not byte-identical canonical PNGs. They are convenience fallbacks only, kept in public/preview. To use exact canonical references, run `node scripts/assets.mjs` then `node scripts/assets.mjs --apply` only after 115/115 verification. If multiple folders, give exact folder path as first argument. Script copies approved 64 primary and seven night anchors; never overwrites source or differing target. Restricted night variants remain excluded. Restart/refresh after import. No paid generation. Missing assets intentionally show placeholders. Optional loop mapping: see docs/DEFINITIVE_V03_DESIGN.md. No actual videos included.

## Clinical and privacy limitations
Fictional observations, simple scalar patient state and test agents/dose codes are not medical guidance or validated training. Do not use in patient care. Real medication content requires clinician review. Private invitation is local testing only; localhost will not work remotely for Liv. No raw Discord history, API keys or previous sessions included. No external dependencies or installation calls required (npm is bundled with Node). Git checkpoints are recommended, not pre-created.

## Handover
Open this project folder in Antigravity and supply ANTIGRAVITY_PROMPT.md. Do not use the obsolete unrestricted simulator brief. Prioritise the polished pilot; do not commission media or rewrite the entire shift yet. See docs/TEST_REPORT.md for actual checks and blockers.
