# V0.7.3 tested checkpoints

## 1 — State ordering, history and renderer lifecycle

Full-state reconciliation accepts incoming state during a pending action and rejects older HTTP/poll responses. Telemetry must match role, discrete revision, scene, conversation node and patient identity. Session changes discard the old state. Ordinary dialogue no longer includes portrait badges; speaker and expression metadata remain.

New history uses persisted monotonic sequence numbers and retains a complete shift. Compact state views remain bounded; the history endpoint supports incremental cursors. Migration preserves retained legacy text, repairs duplicate sequence numbers and reports possible pre-existing loss. Direction/delay metadata survives transcript copying. History requests are guarded against session changes, can be replaced by newer requests and offer recovery after failure.

Stored settings accept only supported fields and finite gains. Late video readiness callbacks use current pause/scene state. The monitor schedules no animation for hidden, disconnected, paused, reduced-motion or leads-off static views; it resumes when visible and active.

Validation: `node scripts/validate.mjs` passes; `npm test` passes **111/111**, zero failures, 81.64 seconds. Eight new tests cover reordered state, context identity, long history/restart, legacy sequence repair, corrupt settings, monitor scheduling and delayed video callbacks. Existing HTTP/SSE integration passes. `git diff --check` passes.

Ordinary browser sample: isolated local port 4202, Chromium in-app browser, 1280×720, new full-shift session in both roles. Created/joined through the UI; Michael chose the RV callback and Liv answered; both saw each committed line. Choices stayed private to the active role. Opening/reopening history included the new line without duplicates. Shared pause reached the partner. No console errors in either tab. Screenshot review confirms text gradient and flat controls, no ordinary portrait icons and no horizontal overflow in this sample.

This is a checkpoint, not whole-game acceptance. The 75-scene responsive matrix, ordinary full-shift runs, failure injection, new save subsystem and authoritative procedure enforcement remain pending. Existing scenario rules and task availability have not been changed in this checkpoint.
