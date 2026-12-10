# V0.3 verification report

- Node v22.16.0. Content validator: 72 main scenes, 3 epilogue scenes, 10 patient variants, 115 unique reference IDs; valid scene links. JavaScript syntax checks passed.
- 14 automated engine tests passed: private choice/auth rules, full shift traversal and epilogue, replay, mutual hug, clock pause, timed tasks, measurement and authority gate, pilot turns, repeat assessments and stable patient, critical interruption, fictional treatment configuration and clinical role, pilot finish and replay, explicit selected-variant replay.
- Live HTTP session smoke test passed: two distinct tokens, create/join, turn enforcement, committed response shared, progression, patient payload and preview asset availability.
- Chromium live navigation blocked by execution environment (`net::ERR_BLOCKED_BY_ADMINISTRATOR`), so no live browser visual or UI interaction claim. Windows PowerShell installation, browser rendering and independent real two-window test still required. All animations are code-level changes, not visually verified here.
- No generated video, character voices, adaptive soundtrack, real clinical validation or remote hosting. Treatment is fictional coded test data. Detailed physiological model, broader screenplay branches, dialogue pacing and actual media director are outstanding. 60/40 balance and 45–60 minute duration targets unmeasured.
- The catalogue hashes are preserved; exact primary PNG assets are not included. Six uploaded WebP preview copies intentionally are not canonical/hash-verified assets. Use hash-checking importer for actual library.
