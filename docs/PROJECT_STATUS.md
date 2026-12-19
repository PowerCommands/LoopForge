# LoopForge project status

**Last updated** 2026-12-19

| Item | Status |
| --- | --- |
| Application | `0.1.0` in package.json. LoopForge 2.0 is the strategic direction. |
| Current phase | [Phase 04 – Keep & Vary](phases/phase-04-keep-and-vary.md) implemented in the working tree for practical listening evaluation. |
| Baseline | `c2f7821`, [Phase 03](phases/phase-03-modern-tonal-integration.md), with Phase 01–02 user-evaluated improvements. |
| Ready for evaluation | Local production build in `dist/`. Use `npm run preview`. |
| Recommended next phase | Phase 05 – Groove Intelligence after Phase 04 evaluation and separate authorization. |

## Current implementation

Studio supports Keep selections for chords, melody, bass and drums, with three variation strengths. A variation develops an accepted loop in the existing editing and history context. Kept layer records remain exact, including timing, pitch, gates, velocity and intended chord identity. Shared harmonic context, motif transformations, voice leading, phrase roles, register and rhythmic coordination provide related alternatives. Generate and independent layer rerolls remain available. Undo and redo compare versions, and the current draft and Library store canonical snapshots. The draft persists Keep choices and variation strength.

The authoritative `GeneratedLoop` schema 2 document now supports optional variation lineage, including parent content fingerprint, variation seed, strength, kept layers, motif ID and engine version. Phase 04 variation engine 4.0.0 uses the existing Phase 03 generation engine 3.0.0, Tonal 6.20.0 and deterministic layer streams. No dependencies changed. Phase 01 editing/migration and Phase 02 shared live and offline audio rendering remain the established paths. MIDI and WAV retain stored layers independently of listening selections. Browser-local persistence, validated backups and optional Dropbox exchange continue to use full performed documents.

See [Architecture](ARCHITECTURE.md), [ADR 0005](decisions/0005-musical-identity-and-variation.md), and earlier [decisions](decisions/).

## Verification

- All 42 baseline tests passed before development. The complete final suite passed 51/51 tests on Node 22.24.0, including deterministic fixtures, Keep across all combinations, musical diagnostics, repeated variation, undo/redo, persistence, Library, backup round-trips and MIDI. TypeScript and the production Vite build passed. Existing Browserslist data warning remains.
- A 144-loop matrix evaluated 432 variations across keys, scales, moods, lengths, tempos, grooves, density, section profiles and registers. Subtle retained all 2,550 melody IDs, Strong developed 213 call-derived responses, and all 1,467 bass anchors matched intended pitch class. All 659 measured melodic tensions resolved stepwise. Additional multi-lock and repeated-variation diagnostics passed.
- The Chrome audio suite passed all 12 live/WAV comparisons, including three variation cases. All 712 attacks matched expected frames, with zero measured lag and waveform correlation rounded to 1.0000000. Earlier level, monitoring, retry and session checks passed.
- Isolated production Chrome smoke testing passed Keep and Vary, undo/redo during playback, save/add, Library, existing editing and reroll controls, actual MIDI/WAV exports and reload. See the [Phase 04 report](phases/phase-04-keep-and-vary.md) for measurements.
- Docker image verification was blocked by permission denied on the Windows Docker engine pipe, including an escalated build attempt. No production deployment took place.

## Limitations and next step

- Subjective listening was unavailable. The [Phase 04 report](phases/phase-04-keep-and-vary.md) includes listening scenarios. Other browsers, audio devices and DAW imports remain unverified.
- Strong development uses local two-/four-bar call and response heuristics. Edited or highly constrained material can limit transformations. Broader groove intelligence, extended motif development and automatic section development remain future work.
- Undo/redo remains session-local. Persistent selected versions are saved as full Library snapshots. Original parent content is required to reproduce an earlier variation.
- Prior legacy losses cannot be reconstructed. Browser memory, finite sample length, extreme transposition, scheduling under load and MIDI precision remain practical limits. The existing development-dependency findings and Dropbox maintenance concerns remain separate. The original [evolution assessment](assessments/evolution-assessment-2026-12-19.md) remains unavailable and the live production state is unverified.

Start subsequent work with [AGENTS.md](../AGENTS.md). Review the [vision](PRODUCT_VISION.md), [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md), [decisions](decisions/), [phase records](phases/) and [changelog](../CHANGELOG.md). Await separate authorization for further development.
