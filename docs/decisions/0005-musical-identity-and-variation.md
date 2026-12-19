# ADR 0005 – Musical identity and controlled variation

- **Date** 2026-12-19
- **Status** Accepted

## Context

Phase 03 provides shared harmonic intent and coherent original generation. Musicians now need to protect accepted performances while exploring related musical alternatives and retaining a route back to the original. Existing layer rerolls and session history already establish independent regeneration and safe editing.

## Decision

- Derive a transient musical identity from canonical events. Describe relative motif intervals, contour, rhythm, register, articulation and accents along with harmonic function, bass motion and drum rhythm. Keep the full schema 2 document as the authoritative performed material.
- Develop that document with deterministic variation streams. Use phrase roles to distinguish an accepted call from a developed response. Subtle interpretation emphasizes articulation, dynamics and voicing. Moderate adds response endings, rhythmic displacement and harmonic color. Strong derives new responses from calls and alters accompaniment, bass and groove while retaining functional and motivic relationships.
- Keep preserves complete layer records, including edited, legacy and empty material. Harmony must accommodate preserved melodies and bass lines. Retained chord tones remain consonant and passing tones require a compatible resolution for substitutions. Use shared harmonic context and cyclic voice-leading, with a conservative fallback to existing material in uncertain cases.
- Save optional variation lineage with the actual parent revision fingerprint, parent loop ID, strength, preservation selections, variation seed, engine version and motif ID. Store a complete child document. A later edit can change the fingerprint even when the loop ID is unchanged. The Phase 03 generator remains version 3.0.0 and Phase 04 variation uses version 4.0.0. Retain the original generation seed and independent per-layer revisions.
- Integrate Keep and Vary as an undoable edit in the current Studio history context. Keep selections and strength persist in the Studio draft. Generate and explicit layer rerolls retain their existing purpose. Save or add a promising interpretation through the existing arrangement and Library workflow.

## Alternatives considered

| Approach | Assessment |
| --- | --- |
| Generate a fresh loop with the same settings or seed and copy locked layers | Shared harmony and preserved actual musical events would be insufficiently constrained. The accepted motif and rhythmic relationships would often be lost. |
| Store an independent mutable motif and performance model | An additional persistent model would require synchronization and migration across editing, undo, playback and export. Derived motif descriptions allow targeted development from actual accepted notes. |
| Persistent visual revision tree | Existing session history and complete saved loop snapshots support immediate comparison and preservation. Lightweight lineage provides a basis for future section development without adding a revision editor. |

## Consequences

Saved versions retain their complete performed material and can use existing playback and export paths directly. Deterministic reconstruction requires the actual parent snapshot and matching variation engine, alongside the recorded variation inputs. The parent fingerprint and motif signature support recognition and future development. History remains session-local, and the Library stores selected complete musical versions. The current model handles short loops and should be extended as cross-section motif and groove development prove musically useful.
