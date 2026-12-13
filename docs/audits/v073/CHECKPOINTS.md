# V0.7.3 tested checkpoints

## 1 — State ordering, history and renderer lifecycle

Full-state reconciliation accepts incoming state during a pending action and rejects older HTTP/poll responses. Telemetry must match role, discrete revision, scene, conversation node and patient identity. Session changes discard the old state. Ordinary dialogue no longer includes portrait badges; speaker and expression metadata remain.

New history uses persisted monotonic sequence numbers and retains a complete shift. Compact state views remain bounded; the history endpoint supports incremental cursors. Migration preserves retained legacy text, repairs duplicate sequence numbers and reports possible pre-existing loss. Direction/delay metadata survives transcript copying. History requests are guarded against session changes, can be replaced by newer requests and offer recovery after failure.

Stored settings accept only supported fields and finite gains. Late video readiness callbacks use current pause/scene state. The monitor schedules no animation for hidden, disconnected, paused, reduced-motion or leads-off static views; it resumes when visible and active.

Validation: `node scripts/validate.mjs` passes; `npm test` passes **111/111**, zero failures, 81.64 seconds. Eight new tests cover reordered state, context identity, long history/restart, legacy sequence repair, corrupt settings, monitor scheduling and delayed video callbacks. Existing HTTP/SSE integration passes. `git diff --check` passes.

Ordinary browser sample: isolated local port 4202, Chromium in-app browser, 1280×720, new full-shift session in both roles. Created/joined through the UI; Michael chose the RV callback and Liv answered; both saw each committed line. Choices stayed private to the active role. Opening/reopening history included the new line without duplicates. Shared pause reached the partner. No console errors in either tab. Screenshot review confirms text gradient and flat controls, no ordinary portrait icons and no horizontal overflow in this sample.

This is a checkpoint, not whole-game acceptance. The 75-scene responsive matrix, ordinary full-shift runs, failure injection, new save subsystem and authoritative procedure enforcement remain pending. Existing scenario rules and task availability have not been changed in this checkpoint.

## 2 — Checkpoint recovery and replay configuration

The server now loads a versioned checkpoint envelope and migrates retained legacy sessions in memory, preserving an immutable original copy before the first rewrite. Campaign and practice sessions have separate persisted namespaces. Every launch mode is durable; practice progress cannot enter a campaign session.

One asynchronous queue owns all writes, including final shutdown. Each replacement uses a unique temporary file, file synchronization and atomic rename. A previous valid checkpoint is retained as a backup. Backup recovery preserves damaged primary bytes in a separate file. Two invalid sources or a future unsupported schema produce an explicit startup error without replacing either source. There is no automatic save deletion. Periodic autosave remains three seconds; graceful shutdown drains requests and awaits the same write queue. A hard process/OS termination can lose progress since the latest completed autosave.

Replay preserves practice chapter/incident and supporting-resource configuration. Requesting a newly seeded case changes the requested case selection while retaining resource configuration. Both roles receive a discrete revision when replay becomes available. Session data is version 6; engineering version is 0.7.3.

Validation: full suite **119/119**, zero failures, 83.91 seconds; validator and syntax checks pass. Seven storage tests exercise legacy migration, durable practice separation, valid-backup recovery, refusal to overwrite invalid/future data, concurrent writes/final flush, injected rename failure and all launch/replay configurations. A new HTTP test starts real isolated servers, creates all six launch configurations, gracefully stops/restarts, verifies role privacy and history cursors, then corrupts the primary and verifies backup recovery. The existing HTTP/SSE full pilot lifecycle also passes. Its scratch cleanup was updated for backup files and graceful shutdown; no gameplay assertion was removed.

The [historical disposition map](HISTORICAL_DISPOSITIONS.md) records all 53 original audit items, including the two explicit exclusions. Remaining reliability, clinical-evidence, dialogue, task-lifecycle and whole-game browser acceptance items remain open in the register.

## 3 — Validated requests and durable retry recovery

New browser mutations use a per-tab client identity and monotonic request number. The server retains bounded receipts and client high-water marks. Concurrent copies, lost responses and retries after restart return the original result or current authoritative state, without repeating effects. Reusing an identity with changed input conflicts; expired requests cannot execute again. Creation, joining, replay and partner follow have the same recovery contract. New identified requests await durable checkpoint completion before acknowledgement. Historical clients without request identities remain compatible.

The client retries transient failures with the same identity and bounded timeouts. An uncertain request survives reload without storing bearer credentials in the outbox. A new mutation waits for confirmation of the previous one. Authentication-changing requests clear only after credentials are saved. Invitation parameters are removed before joining, including failure. Input validation rejects malformed shapes, unsupported physiological fields, coercion-prone values, inherited keys and oversized UTF-8 bodies. Internal engine/inventory validation and atomic action rollback remain separate open work.

Browser acceptance caught an introduced launch defect: native browser `fetch` requires its global receiver, while Node's mocked fetch accepted the wrong receiver. This was corrected and covered by a dedicated regression. WebCrypto contexts without `randomUUID` have a `getRandomValues` fallback. Launch buttons stay disabled until initialization finishes, show opening progress, and startup failure offers a visible reload control.

Validation: full suite **132/132**, zero failures, 55.29 seconds; validator, syntax and diff checks pass. New unit tests cover retry identity, response loss, persisted pending requests, timeout cleanup, rejected requests, native fetch binding, UUID compatibility, malformed input and expired receipt rejection. HTTP tests exercise duplicate creation/action, repeat join, durable restart retries, byte limits, role privacy and repeat replay/follow; the replay retry test uses an explicitly labelled completed-pilot fixture.

Ordinary browser sample: isolated port 4203, Chromium in-app browser, 1280×720. Verified initial disabled/loading controls, opening-mode launch, two-role joining and invitation URL removal. A committed Michael reply remained exactly once in history after immediate reload and appeared for Liv. Shared pause reached both roles and survived reload. Neither tab logged console errors. Network-loss injection is covered by transport/HTTP tests, not claimed as a browser-driven failure experiment. Whole-game responsive and ordinary full-shift acceptance remain pending.
