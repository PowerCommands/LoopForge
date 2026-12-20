# ADR 0009 – Optional experimental composition within the existing engines

- **Date** 2026-12-20
- **Status** Accepted for Phase 08

## Context

The [source-based sketch engine](0008-source-based-song-sketches.md) already derives motifs from performed events. The default static sequence tends to repeat the same attack positions. The owner wants more surprising ideas while retaining the existing generator and full control over accepted material.

## Decision

Offer Standard and Experimental in Studio. Keep the existing default, streams and stored snapshots. Use a separate deterministic choice to select one eligible musical idea at a time. Introduce harmonic turns before voicing, or develop the response of actual parts before final groove performance. Reserve a contrasting passage for instrumental exchanges in a sketch. Apply the same layer locks during shaping and transitions. Keep the actual source section.

Persist only the optional composition setting and the initial experimental sketch's layer Keep flags in the existing schemas. Validate present fields at all existing document boundaries. Identify experimental operations as engine 8.0.0. Leave older engine versions and absent optional fields intact. Expose one-time generation seed replay for direct comparisons. Retain the complete performance for ongoing work.

## Alternatives and rationale

| Considered | Decision |
| --- | --- |
| A continuous creativity slider or separate theory switches | Two choices make the result easy to compare. Existing mood, groove, strength and Keep already direct the interpretation. |
| Independently resampling whole layers or stacking effects | Reuse actual musical gestures and select one direction so the reference remains audible and conflicts can be declined locally. |
| A new score, meter, inference dependency or output path | Existing Tonal harmony, fractional beats, pitch registers and performed-event adapters can express the selected changes locally. |
| Saving a separate mutable plan | The performed snapshot already contains the result. A second representation would need synchronization after every edit. |

## Consequences

There is no migration or service requirement. A selected treatment can have little effect in a short, sparse or highly constrained phrase. Standard still creates fresh ideas and explicit rerolls. Experimental adds protection for kept layers on reroll and sketch creation. A seed alone cannot recreate manual work or a section's context. See the [implementation and evaluation report](../phases/phase-08-experimental-composition.md).
