# Procedure engine specification

The [procedure-to-media manifest](production/procedure-to-media.json) lists all current procedures with representative scenes and event triggers. The [clinical validation register](production/clinical-validation-status.json) maps each procedure to required review.

Instances are patient-bound, revision-checked and stored with owner, verifier, completed steps and consumed items. Starting and resuming use authoritative context and availability. Background retrieval occupies the actor. Scene transitions wait for active procedures where applicable. Interrupted records can resume or archive when the patient route closes. Supply operations use idempotency keys or transactional checks. Findings, procedure completion and handover claims retain patient identity.

| Movement | Committed steps |
| --- | --- |
| Loading | Deploy equipment, partner confirms lift, secure rails and belts, dock |
| Arrival | Scene switches to parked receiving bay while patient remains docked |
| Unloading | Owner prepares, independent partner confirms, owner unloads to bay floor |
| Transfer | Owner moves patient into receiving area and commits acceptance by staff. Ordinary clinical handover then opens |
| Interruption | Pausing preserves steps. Reopening after cancellation resumes from the recorded bay or receiving location |
| Critical loss | Existing fictional outcome diverts to dispatch-coordinated closure and preserves final location. Active patient procedures archive |

Clinical setup, examination, positioning, multi-site trauma control, preparation/verification, readiness and cleanup are schematic. In-world copies and procedural clips should use established patient, equipment and consent states.
