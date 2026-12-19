# ADR 0004 – Shared functional harmony and voice leading

- **Date** 2026-12-19
- **Status** Accepted

## Context

Phase 01 established the canonical musical document and Phase 02 made its live and offline performances consistent. The existing generator used major/minor triad templates, fixed chord octaves and independent pitch-class and octave choices for melody and bass. Phase 03 requires more coherent ideas, harmonic variety, smoother transitions and stronger relationships among parts within the existing Studio controls.

## Decision

- Pin Tonal 6.20.0. Use its key, scale, mode, chord and pitch operations for theory, and its full-voice path search for harmonic voicings. The dependency review and adopted APIs are recorded in the [Phase 03 report](../phases/phase-03-modern-tonal-integration.md).
- Derive a transient harmonic context from the chosen key and major/minor setting. Select a weighted phrase of scale degrees with mood-dependent opening, transition, repetition and closing probabilities. Choose limited modal interchange and chord colors where they fit the local scale and surrounding harmony.
- Preserve the authoritative `GeneratedLoop` schema 2 document. Each chosen harmonic span already stores root, chord quality, Roman degree, intended pitch classes, bass, conventional lead-sheet symbol, timing and performed notes. A slash indicates the intended bass pitch class. Upper voices and actual bass performance can differ from root position. No migration of existing events is necessary.
- Consider bass intent and chord voicings together. Generate sorted, complete voicings within a bounded register, score spacing and bass clearance, and include the return to the opening chord in Tonal's voice-leading path. Seeded preferences permit different musical outcomes.
- Retain the rhythm and articulation system. Plan upcoming rhythmic triggers before choosing absolute MIDI melody and bass pitches, and use the active chord plus the next harmonic target. Select melodic anchors and controlled tensions, resolve brief non-chord notes stepwise, and use the intended bass at structural attacks. Clip incompatible holds at a new harmonic boundary.
- Keep layer rerolls scoped to the current musical document. A chord reroll varies realization of the current harmonic plan so retained melody and bass remain suitable. Melody and bass rerolls follow the stored intent, including legacy and manually edited spans. The generation engine version advances to 3.0.0. Reuse an existing seed and revisions when upgrading one layer. Seed a legacy document without generation metadata from its stable ID. Stored performed events remain authoritative across engine versions.

## Alternatives considered

| Approach | Assessment |
| --- | --- |
| Add separate harmony, chord and performance documents | Existing harmonic span fields preserve the required intent and performance. A duplicate persistent representation would introduce migration and editing synchronization costs. |
| Extend only the progression template library | Templates can be recognizable, but weighted transitions and local modal choices give productive variety without requiring a much larger list of phrases. |
| Choose voicings by nearest root or independently in each bar | Both can miss common tones or large movements later in the loop. Tonal's full-voice search considers consecutive chords and the loop seam with application-owned preferences. |
| Add advanced harmony and mode controls | The existing settings provide sufficient creative direction for Phase 03. Internal modal colors and the existing key/mood choices require fewer decisions from the musician. |

## Consequences

The application can preserve precise harmonic voicings along with the intended plan. Generated chord names expose extensions and bass inversion in the existing summary. Transposition preserves lead-sheet symbols as well as MIDI pitch. Earlier Roman-labelled spans remain readable and editable. Phase 03 creates a foundation for the later variation and section-development phases, which require separate authorization.

The engine uses musical heuristics and deterministic randomness. Harmonic analyses, movement scores and generated event tests support engineering evaluation. Subjective listening remains necessary to determine whether the ideas are inspiring and suitable for production.
