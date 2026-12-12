# Gameplay architecture

The loopback Node server owns time, location, case selection, inventory, journals and all procedural effects. The browser sends intentions. Its immediate feedback is driven by accepted revisions, full state events and numeric SSE telemetry. Refresh restores the private role and authoritative conversation state. Both players must be present and unpaused for simulation time.

| Source | Responsibility |
| --- | --- |
| `src/server.mjs` | Role session and invite lifecycle, API, SSE, async saves, restarts and replay |
| `src/engine.mjs` | Scenes, role visibility, pending actions, time, progression and outcomes |
| `src/conversation.mjs` | Sequential node and choice conditions, memory, automatic reactions, handover evaluation |
| `src/incident_routes.mjs` | Loading, transport and receiving anchors, alternate route dialogue and physical patient location |
| `src/clinical.mjs` | Fictional patient, sensor, observations, alarms and effects |
| `src/procedures.mjs` | Instance IDs, revisions, validation, partner checks and documented effects |
| `src/inventory.mjs`, `src/mdt.mjs` | Equipment, supply access, contamination, MDT status and supporting-resource timers |
| `public/` | Cinematic stage, role controls, procedural workspaces, schematic monitor and local media fallbacks |

Loading and transfer use the same patient-bound movement procedure. The scene ID stays the same across bay and handover, so a fresh node revision separates those phases. Closure archives active patient procedures and diverts future conversation to the closure route. The ordinary receiving conversation and independent clinical tools share the same patient and observer records. Finish results preserve the actual incident route and final patient location.

Explicit mutual votes for hug and epilogue use the consent handshakes associated with their existing IDs. Ordinary dialogue uses the sequential registry. Replay and isolated practice use the existing local history and case overrides. The default save remains `.local/sessions-v04.json`. `SHIFT_SAVE_FILE` lets local integration tests use isolated storage.
