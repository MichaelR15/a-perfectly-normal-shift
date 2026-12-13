# V0.7.3 baseline and acceptance status

This is an **in-progress engineering audit**, not a release acceptance report. The explicit V0.7.3 whole-game request supersedes the older Chapter 8-only stopping rule for this pass. Items 45 and 46 remain excluded. Paid media, public deployment and clinical validation are outside this work.

Preserved baseline: `fed732135efb80891bb68fdb409eba1ad9e91e38` on `codex/v0.7.3-quality`. The earlier cinematic work is available on `origin/codex/cinematic-shift`. Historical tags and checkpoints remain intact.

## Review method

[The file inventory](baseline-file-inventory.json) covers all 254 tracked baseline files, with original byte counts, SHA256, classification and review method. All active runtime, styles, tests, scripts and chapter graphs were read. Historical content was classified using version, scope and dependency searches. Generated data was parsed and reviewed against its generators, with repeated templates checked structurally. Every committed image decoded successfully; all 123 were inspected in contact sheets, including the old task shapes, later rebuilt illustrations, device panels and historical browser screenshots. Those screenshots are historical evidence, not new acceptance runs. The immutable external reference library was hash-verified without changes.

No implementation changes preceded this baseline review. `content/build_content.py` was read but never run. It is deprecated and can overwrite revised content.

## Baseline checks

| Check | Observed result |
| --- | --- |
| `npm test` | 103 passed, 0 failed; 65.48 seconds |
| `node scripts/validate.mjs` | 75 anchors; 10 variants; 115 references; no dangling or dead-end nodes |
| `node scripts/audit-dialogue.mjs` | 288/288 traversals complete; 1,049 dialogue options and 26 mutual vote combinations covered; 85 options required targeted fixtures |
| `node scripts/assets.mjs --dry-run` | 115/115 source hashes match |
| `node scripts/production-manifests.mjs --check` | Existing generated output matches source |
| `node scripts/audit-media.mjs --check` | Existing generated output matches source; 48 assigned still files, 27 missing, 0 playable scene videos |

Node: v24.16.0, Windows. An isolated local server on port 4201 was opened through ordinary browser controls in both roles. Both players joined, selected opening dialogue and exercised shared pause/return. Private choices and committed lines synchronized in that baseline sample. Profile icons beside ordinary speech remain visible and must be removed. This limited sample does not establish complete browser acceptance.

## Findings that passing tests do not resolve

Busy clients drop incoming state; delayed HTTP/poll/telemetry can overwrite newer state. Persistence has no versioned recovery contract and shutdown can race an in-flight save. Repeated reads affect simulation progression. Transcript truncation reuses sequence numbers. New procedures trust a client flag to enable motor checks. Procedure attempts and task DOM need stricter lifecycle handling. Several dialogue branches assert unrecorded history, checks, timings, printed strips or preceding jokes. Handover quality, care quality and patient severity need distinct evidence.

The later medical illustrations, flat buttons, text gradients, detailed tasks, monitor readings, physical movement gates and opt-outs are preserved. Final patient-inclusive scene artwork and anchored video remain missing production dependencies; existing fallback illustrations do not satisfy that target. No clinical review is claimed.

The issue register tracks corrections and targeted regressions. Final browser, responsive, persistence, performance and full-shift acceptance remain pending.
