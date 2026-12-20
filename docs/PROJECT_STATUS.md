# LoopForge project status

**Last updated** 2026-12-20

| Item | Status |
| --- | --- |
| Application | `1.0.006` in the footer, following the phase-number convention in [AGENTS.md](../AGENTS.md). The npm package manifest is `0.1.0`. |
| Current phase | [Phase 06 – Motif & Hook Engine](phases/phase-06-motif-and-hook-engine.md) implemented in the working tree for practical listening evaluation. |
| Baseline | `4d80bce`, [Phase 05](phases/phase-05-groove-intelligence.md). |
| Ready for evaluation | Local production build in `dist/`. Use `npm run preview`. |
| Recommended next phase | Phase 07 – Song Sketch Engine after Phase 06 evaluation and separate authorization. |

## Current implementation

Seeded hook planning chooses melodic, bass or rhythmic focus with recurring rhythmic and pitch relationships, phrase endings and complementary support. Derived musical identity describes the actual canonical gestures, including interval and contour, rhythmic relationships, dynamics, articulation, silence and harmonic identity, and ranks primary and supporting motifs. Subtle preserves nominal pitched and rhythmic structure and develops expressive touch. Moderate adds response development and Strong creates related answers, riff transformations and contrasting accompaniment. Retained material influences unlocked responses. The shared groove stage preserves timing, accent and instrumental coordination. The same Studio controls provide musical direction.

The authoritative `GeneratedLoop` schema 2 document stores individual timing, pitch, gate, velocity, articulation and optional variation lineage. Generation and variation engines are version 6.0.0, using the existing dependency lockfile, Tonal 6.20.0 and deterministic streams. Kept layers and unrelated layers during a reroll retain their exact records. Undo and redo compare canonical snapshots. The current draft and Library preserve complete ideas and the draft retains Keep choices and strength. The established editing, migration, audio rendering, MIDI/WAV export, Library and backup adapters consume the same canonical events.

See [Architecture](ARCHITECTURE.md), [ADR 0007](decisions/0007-motif-and-hook-development.md), and earlier [decisions](decisions/).

## Verification

- All 57 baseline tests passed before implementation and the final Phase 06 suite passed 63/63 on Node 22.24.0. TypeScript and the local Vite production build passed. Existing Browserslist data warning remains.
- In the 144-loop generation/432-variation matrix, joint relative pitch and nominal rhythm recurrence rose from 40.5% to 82.2% for melody and 23.6% to 75.7% for bass. Twelve successive Subtle variations on 24 ideas retained every pitched ID, pitch, nominal onset, interval, contour and accent-direction relationship. All three strengths retained 485/485 intended bass anchors, resolved every measured melodic tension and kept the 2,122 integer drum anchors in the groove matrix. A separate 1,200-document stress run passed event validity, serialization and exact layer preservation checks.
- The final Chrome audio suite passed all 14 live/WAV comparisons with 804 matched attacks, waveform correlation rounded to 1.0000000 and zero measured lag. Monitoring, retry and session checks passed. The isolated production Chrome workflow passed four successive Subtle interpretations, all variation strengths, playback, editing, rerolls, undo/redo, save/add, Library, parsed MIDI and actual WAV exports, reload and footer `1.0.006`. See the [Phase 06 report](phases/phase-06-motif-and-hook-engine.md).
- The local Docker engine pipe still denies access, including an escalated `docker version` check. Image verification is pending. No production deployment took place.

## Limitations and next step

- Subjective listening was unavailable. The [Phase 06 report](phases/phase-06-motif-and-hook-engine.md) includes focused listening scenarios. Other browsers, audio devices and DAW imports remain unverified.
- Hook focus, motif recurrence and development use local two-/four-bar heuristics. Edited or highly constrained material can limit transformations. Automatic section development remains Phase 07.
- Undo/redo remains session-local. Persistent selected versions are saved as full Library snapshots. Original parent content is required to reproduce an earlier variation.
- Prior legacy losses cannot be reconstructed. Browser memory, finite sample length, extreme transposition, scheduling under load and MIDI precision remain practical limits. The existing development-dependency findings and Dropbox maintenance concerns remain separate. The original [evolution assessment](assessments/evolution-assessment-2026-12-19.md) remains unavailable and the live production state is unverified.

Start subsequent work with [AGENTS.md](../AGENTS.md). Review the [vision](PRODUCT_VISION.md), [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md), [decisions](decisions/), [phase records](phases/) and [changelog](../CHANGELOG.md). Await separate authorization for further development.
