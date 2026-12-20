# ADR 0006 – Shared groove identity and performance

- **Date** 2026-12-20
- **Status** Accepted

## Context

Phase 04 introduced deterministic musical identity, preservation and related variation. The pitched and percussion parts still originated in largely independent rhythmic plans. A common subdivision ensured compatible timing, while individual layer evolution and velocity rules offered limited awareness of the ensemble. The project owner approved Phase 04 after listening and authorized Phase 05 to develop rhythmic interaction, pocket and expressive performance.

## Decision

- Derive a transient groove description from the canonical `GeneratedLoop`, alongside the existing musical identity. Inspect actual performed anchors, nominal rhythmic positions, accents, phrase activity and bass/kick relationships. Use the existing musical document to store the final result.
- Introduce one shared groove development stage after the harmonic, melodic, bass and percussion plans are produced. Invoke it for original generation, single-layer regeneration and all variation strengths. A single-layer reroll uses the retained ensemble as context. Keep selections supply explicit constraints for every variation.
- Keep the fundamental pulse and harmonic anchors, and coordinate selected attacks, complementary gates, accents and space in response to the musical setting and actual ensemble. Existing mood, section, density, style, groove and evolution controls guide the internal behavior.
- Derive expressive timing from nominal rhythmic positions and the existing shared swing/triplet mapping. Use bounded, musically related timing adjustments and preserve their provenance in the existing event fields. Source events and their canonical onsets remain authoritative for previously saved ideas, playback and export.
- Preserve rhythmic calls and harmonic intent through development. Use the existing Phase 04 phrase transformations and harmonic constraints, while centralizing bass and drum interaction in the shared groove stage. Preserve entire locked layers, including their original event identities and performance details.
- Retain musical document schema 2 and the existing browser stack and dependencies. Record new generation and variation engine versions `5.0.0` and display application version `1.0.005` under the approved phase-based footer convention.

## Alternatives considered

| Approach | Assessment |
| --- | --- |
| Independent random humanization of each part | Produces displacement and dynamic differences without establishing a shared pocket or responding to the musical relationships. |
| Persistent groove pattern or separate performance model | Adds synchronization requirements to editing, persistence and output. A derived description can follow canonical performances, including manually edited ideas. |
| New groove editor or additional performance parameters | The existing settings offer useful musical direction. Internal interpretation keeps discovery and development fast. |
| External rhythm datasets or generative services | Current rule-based generation and shared deterministic processing support the authorized work with the existing local architecture. |

## Consequences

The same underlying seed remains reproducible with the matching engine, settings and context. Single-layer rerolls preserve all other layers exactly. Their performance may depend on the order of earlier rerolls because it responds to the actual ensemble. Changing the generated layer selection can also change the performance of the remaining parts. Full saved documents retain their actual events across engine updates. The previous generator's versioned fixture remains historical evidence and current deterministic fixtures represent engine 5.0.0. The groove description complements the Phase 04 motif description without requiring a new persistence schema or playback/export adaptation.

See the [Phase 05 report](../phases/phase-05-groove-intelligence.md) for implementation details, measurements and remaining listening evaluation.
