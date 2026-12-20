# ADR 0008 – Source-based song sketches

- **Date** 2026-12-20
- **Status** Accepted for Phase 07 implementation

## Context

Phase 06 developed recognizable hooks and motifs within loop generation and variation. The next creative step is to develop the actual accepted musical idea into a larger song structure. The existing arrangement model already preserves canonical loop snapshots and supports preview, continuous playback, editing, Library storage, MIDI and WAV export.

## Decision

- Develop related loop snapshots using the source's derived musical identity, existing variation machinery and the shared harmonic and groove foundation. Use an internal section role and energy profile to guide the extent and manner of development.
- Offer three structures with musically meaningful section roles. Include the exact source document as a kept section, adapting the template when necessary to accommodate its role. Develop returns through the source motif and contrasting surrounding sections.
- Keep `GeneratedLoop` schema 2 as the authoritative performed document. Put optional section role, occurrence, source fingerprint and motif signature, original sketch seed and section interpretation seed, engine version and Keep state on the existing `SavedLoop` arrangement entry. Preserve the metadata through existing draft, Library and backup codecs. Existing arrangements need no migration of their musical events.
- Develop one selected section with the existing variation strength and kept-layer controls. Contextual transition choices affect only that section. Preserve the other entries in full, and use existing arrangement previews, explicit edits and session-local undo/redo for comparison. Creating a sketch from an accepted Library idea starts a separate draft.
- Retain the single shared playback and export architecture. Include named song section markers in arrangement MIDI. Round displayed nominal total duration once after adding the actual section durations.
- Version the sketch engine independently at 7.0.0. Existing loop generation and variation remain at 6.0.0, with the displayed application version `1.0.007`.

## Alternatives considered

| Approach | Assessment |
| --- | --- |
| Independent loop generation with shared key and mood | Provides stylistic and harmonic context but weakens the relationship to the actual accepted musical identity. |
| Dedicated song score and render model | Creates additional event synchronization, editor and output responsibilities. |
| An unconstrained arrangement timeline | Adds creative decisions and interface complexity to the rapid idea development workflow. |

## Consequences

Song sketches remain usable through the existing canonical editing, playback and export adapters and can develop two- or four-bar ideas into several related sections without external services. Source fingerprints and section seeds provide traceable relationships, while the actual performed snapshots provide persistence. The matching source snapshot enables direct comparison and can itself be developed after explicit unkeeping. Local heuristics guide section energy and transitions, and subjective success requires listening. Longer arrangements require more browser storage and offline audio memory. The [Phase 07 report](../phases/phase-07-song-sketch-engine.md) records verification and limitations.
