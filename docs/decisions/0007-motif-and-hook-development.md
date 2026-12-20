# ADR 0007 – Motif and hook development

- **Date** 2026-12-20
- **Status** Accepted for Phase 06 implementation

## Context

Phase 05 established shared rhythmic interaction and expressive performance. Earlier generation produced recurring rhythm patterns and melodic contour suggestions, while Keep & Vary derived musical identity from accepted events. Phase 06 develops short recognizable musical gestures at generation time, and uses the actual performed material to guide subsequent development.

## Decision

- Plan a short musical gesture with a seeded choice of melodic, bass or rhythmic focus. Mood, style, phrase evolution and density influence that choice and its development. Supporting layers leave space for the focal material.
- Preserve rhythmic and pitch relationships across statements and responses. Realize pitches through the existing harmonic constraints, including bass intent, register and stepwise melodic tension resolution. Continue to use the shared groove performance stage for timing, articulation and ensemble relationships.
- Extend the existing transient musical identity to describe relative pitch, nominal and performed rhythm, accents, gates, rests, articulation, harmony and phrase recurrence. Derive primary and supporting motif references from the actual active material. Use kept material and retained reroll layers as musical context.
- Preserve characteristic structural and expressive relationships in Subtle and use bounded transformation of related material in Moderate and Strong. Keep preserves complete layer records and variation provenance identifies the actual parent revision.
- Retain musical document schema 2, the existing controls and browser-local dependencies. Update the generation and variation engines to 6.0.0 and the visible application version to `1.0.006`.

## Alternatives considered

| Approach | Assessment |
| --- | --- |
| Independent phrase generation | Limits recognizable recurrence and complementary development across bars. |
| A persistent motif score with its own editing and playback | Adds synchronization and migration requirements to the existing canonical document. |
| A dedicated motif editor and new generation controls | Adds decisions to the existing rapid exploratory workflow. |
| External composition service | Introduces availability and privacy dependencies into browser-local generation. |

## Consequences

Musical identity can be derived from existing generated and manually edited ideas. A new interpretation stores the actual canonical performance, so playback, editing, Library, backup and export use the established document and adapters. Seeded generation and reroll streams remain reproducible with their matching engine and context. Musical roles and similarity scores are local compositional heuristics. The owner's listening evaluation will help determine which approaches should be developed further across song sections in Phase 07.

See the [Phase 06 record](../phases/phase-06-motif-and-hook-engine.md) for implementation and verification details.
