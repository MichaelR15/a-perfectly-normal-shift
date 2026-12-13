# Patient artwork with direct treatment interactions

User direction recorded 13 December 2026. This is the target presentation for patient treatment scenes and supersedes any assumption that final physical treatment should primarily use menus or standalone schematic diagrams. This document is a production requirement, not a claim that artwork or runtime overlay bindings have been completed.

## Player experience

The patient is present in the scene artwork, in the actual location and pose reached during play. The player acts on that image. For ECG setup, a small tray offers the current electrode; the relevant placement zone appears on the patient's image, the cable follows the drag, and the electrode remains visible once the server records that step. There is no need to open a separate menu for each electrode.

Use the same approach for fitting a finger sensor or cuff, examining a body region, applying a dressing, placing a mask and adjusting a support. Crew handles, rails, belts and receiving surfaces are directly interactive during movement. Preparation and label comparison can use an integrated equipment closeup beside the patient; the observation-only plan uses its own objects. Equipment inspection and cleanup use their actual equipment/environment, without inserting a patient into an empty rig.

Only the current action's relevant zones, short instruction, partner cue and essential progress appear. Do not display every possible body region or tool at once. A clear contextual entry point can select the next care task. Detailed records, inventory, clinical reference and device settings stay available through secondary controls. Preserve every existing clinical decision, vital, record and interaction mode: click, distinct repeated inputs, hold/release, steady input, ordered controls, tracing, dragging and keyboard equivalents.

## Asset package for each compatible treatment view

| Requirement | Production and audit check |
| --- | --- |
| Patient and setting | Correct approved identity/appearance, case variant, room or ambulance, actual support surface and receiving location. Preserve character/vehicle references. |
| Body pose and access | Art clearly shows the region needed for the active task, appropriate clothing/draping and hands. Do not place a target over a covered, hidden or out-of-frame region. Fictional target positions require qualified review before being treated as clinically accurate. |
| Camera | Record source dimensions, orientation and camera view. Provide a useful treatment closeup when the establishing scene is too wide. No arbitrary mirrored image reuse. |
| Named landmarks / zones | Store patient/body-region anchors and polygon or other appropriate hit shapes in normalised source-image coordinates. Each zone maps to a procedure, step and applicable asset/pose revision. Do not reuse coordinates from the current generic illustration without registering them to the generated image. |
| Layers / state variants | Supply separate equipment, cable, hand and dressing layers, or compatible before/working/after images. Base artwork must not already show pads, mask, dressing, completed treatment or transferred patient before those events happen. Keep the same registration between variants. |
| Phone and PC | Specify intentional wide, portrait or closeup framing. Apply the same image transform to art and zones. Touch controls need at least 44-pixel hit areas without visually moving anatomical targets; nearby targets must stay distinct. Do not solve mobile cropping by hiding tasks or shrinking vital text. |
| Outcomes and continuity | Match sensor attachment, supplies, support position, crew roles, contamination and actual patient location. Normal, unstable, receiving and fictional alternative closure states need compatible art. Disable ordinary treatment after staff transfer or on an alternative closure route. |
| Feedback | The selected object visibly follows input, completed items remain where placed, and retry does not silently record success. Hints can reveal a target without filling the entire image with permanent interface decoration. |

An existing reference image or a procedural Canvas illustration does not satisfy these asset requirements. Track approved patient artwork and reviewed overlay registration separately from ordinary scene image/video file presence.

An existing wide establishing-shot prompt is also insufficient when it hides the treatment area. Add a compatible registered treatment view to that scene's asset package rather than forcing the interactive targets onto an unsuitable composition.

## Video compatibility

The long-term full-video plan remains. Treatment footage must support direct interaction rather than replace it with a prerecorded completion. Use locked, compatible treatment shots or tracked body/object anchors; never leave a static ECG zone floating over a moving torso. Camera cuts, pose changes and loops need explicit anchor/state transitions. No treatment object should appear completed in the footage before the authoritative task succeeds.

Keep a registered still/reduced-motion fallback for each interactive shot. Pause, disconnection, replay and retry must preserve the correct art state and current task. Video playback itself never changes physiology, completes treatment, verifies a partner's action or moves the patient.

## Authority and coverage

The server keeps patient identity, eligibility, procedure order, supplies, separate crew verification, outcomes and physical location authoritative. Art/hotspots express that state and submit existing actions; they do not create new medical rules or allow client-supplied physiological changes.

The generated [patient treatment art plan](patient-treatment-art-plan.json) enumerates conditional coverage at existing incident scene anchors and required overlay families for all ten procedure types. It is not a promise that each procedure is available at every anchor or that one image can cover incompatible locations. The [75-scene media audit](../audits/SCENE_MEDIA_AUDIT.md) and its CSV now track this requirement independently of assigned reference stills.

No artwork is generated or purchased by this planning update. The existing 115-entry catalogue, historical checkpoints, fictional clinical model and exclusions 45/46 are preserved.
