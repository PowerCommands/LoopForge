# Changelog

Development changes and their relevant verification are recorded here. See [project status](docs/PROJECT_STATUS.md) for the current handover and [phase records](docs/phases/) for durable implementation history.

## Unreleased – LoopForge 2.0 development cycle

### 2026-12-20 – Library export layers (1.0.009)

- Added selection of Chords, Melody, Bass and Drums across a complete saved Library arrangement for both MIDI and WAV export.
- Reused the shared performance projection, preserving section timing, tempo changes and saved snapshots. Updated the footer to `1.0.009`.
- Passed 85 Node regression tests, the production build, isolated production Chrome workflow, five selective WAV reference comparisons and all 18 existing live/WAV comparisons. See the [release record](docs/phases/release-1.0.009-library-export-layers.md).

### 2026-12-20 – Phase 08 (1.0.008)

- Added optional Experimental composition and one-time generation seed replay in Studio. Standard remains the default. Seeded harmonic approaches, changing upper harmony over repeated bass, mirrored fragments, instrumental replies, cross-rhythms and rests extend the existing engines.
- Integrated Experimental with rerolls, Keep & Vary, sketch creation and section development. Experimental sketches carry selected layers through every section and can trade phrases in a contrasting passage. Optional settings and sketch locks round-trip through draft, Library and backup validation. Schema 2, dependencies and rendering remain unchanged.
- Passed 84/84 regression tests, TypeScript, Vite, production Chrome including downloaded MIDI/WAV and JSON restoration, and 18 live/WAV comparisons with 1,716 matched attacks. Docker image verification remains blocked by local engine permissions. Subjective listening remains open.
- [Phase 08](docs/phases/phase-08-experimental-composition.md) closes the planned modernization initiative. Musical Input & AI Workflow is deferred. See the [retrospective](docs/MODERNIZATION_RETROSPECTIVE.md) and [listening guide](docs/phases/phase-08-experimental-composition.md#listening-guide).

### 2026-12-20 – Phase 07 (1.0.007)

- Added the source-based Song Sketch Engine, with Standard, Minimal and Progressive structures, exact source preservation, shared motif/variation/groove development, section energy and contextual transitions.
- Integrated Create Song Sketch, per-section Keep and Develop, arrangement undo/redo, protected editable copies, continuous and individual previews, Library and direct arrangement export into Studio.
- Added optional arrangement section provenance and Keep metadata with validated draft, Library and backup round trips. Added MIDI section markers and precise nominal duration summation. Musical document schema 2 and dependencies remain unchanged. Sketch engine version is 7.0.0 and the footer is `1.0.007`.
- Passed 70 Node regression tests, local production build, isolated production Chrome workflows and all 15 live/WAV comparisons (1,343 matched attacks). The [Phase 07 report](docs/phases/phase-07-song-sketch-engine.md) records cross-section diagnostics, actual musical examples, export and performance measurements, listening scenarios and Phase 08 recommendations.

### 2026-12-20 – Phase 06 (1.0.006)

- Added seeded melodic, bass and rhythmic hook planning with recurring gestures, phrase endings, harmony-aware interval targeting, characteristic accents and space for supporting layers.
- Extended derived musical identity with rhythmic relationships, articulation, silence, harmonic relationships, phrase recurrence and primary/supporting motif references. Generation, explicit rerolls and Keep & Vary develop using existing canonical events and shared groove intelligence.
- Preserved nominal structure and pitch through Subtle, including repeated development of authored and legacy ideas. Moderate develops alternative endings and response attacks. Strong projects related melodic and bass material and responds to preserved anchors.
- Updated generation and variation engines to 6.0.0 and the footer to `1.0.006` on the existing schema 2 document and dependency lockfile.
- Passed 63 Node regression tests, local production build, all 14 live/WAV comparisons (804 matched attacks) and isolated production-browser workflow checks. See the [Phase 06 report](docs/phases/phase-06-motif-and-hook-engine.md) for before-and-after diagnostics, verification and listening scenarios.

### 2026-12-20 – Phase 05 (1.0.005)

- Added derived groove identity and shared groove development for generation, layer rerolls and all Keep & Vary strengths. Selective bass/kick pairing, sustain, syncopated responses and rhythmic accompaniment develop within actual ensemble activity.
- Introduced mood-dependent pocket, bounded shared timing, dynamic accent hierarchy, phrase articulation and rhythmic space. Retained harmonic anchors, canonical event provenance, exact Keep and existing Studio controls.
- Updated the generation and variation engines to 5.0.0 and the footer to `1.0.005`. Musical document schema 2 and dependencies remain unchanged.
- Passed 57 Node regression tests, the local production build, all 14 live/WAV comparisons (841 matched attacks) and isolated production-browser workflow checks. See the [Phase 05 report](docs/phases/phase-05-groove-intelligence.md) for before-and-after diagnostics, verification and listening scenarios.

### 2026-12-20 – Development governance

- Established the phase-based footer version convention in [AGENTS.md](AGENTS.md), starting with `1.0.005` for Phase 05.

### 2026-12-19 – Phase 04

- Added Studio Keep selections for all four musical layers, Subtle, Moderate and Strong variations, and immediate undo/redo comparison with existing playback and Library workflows.
- Derived musical identity from canonical harmonic intent and performed motif, rhythm, register and accent characteristics. Developed responses and accompaniment with shared harmony, bounded rhythmic variation and compatibility checks for kept layers.
- Added deterministic variation lineage and optional draft preferences without changing musical document schema 2 or introducing dependencies.
- Passed 51 Node tests, the production build, isolated production-browser workflow checks and 12 live/WAV comparisons (712 matched attacks). Regression diagnostics cover exact locks, musical relationships, repeated variation, lineage, persistence and existing MIDI and audio output.

See the [Phase 04 report](docs/phases/phase-04-keep-and-vary.md) for measurements and practical listening scenarios.

### 2026-12-19 – Phase 03

- Upgraded Tonal from 6.4.3 to 6.20.0, adopting contextual key and mode harmony, chord construction and whole-phrase voice leading.
- Replaced the triad templates with mood-weighted harmonic motion, selected modal borrowing, chord colors, inversion and pedal choices. Chords display lead-sheet names.
- Improved harmonic relationships among melody, bass and chord voicings. Melody follows absolute-pitch contour and stepwise tension resolution. Bass follows intended anchors, support tones and approaches.
- Preserved schema 2 documents, deterministic generation and independent layer revisions. Chord rerolls retain harmonic intent and explore alternate voicings and dynamics.
- Passed 42 Node tests, the production build, isolated production-browser workflow checks and all nine live/WAV comparisons (460 matched attacks). Production dependency audit reported zero known vulnerabilities.

See the [Phase 03 report](docs/phases/phase-03-modern-tonal-integration.md) for measurements and practical listening scenarios.

### 2026-12-19 – Phase 02

- Unified playback and WAV around one Web Audio sampler, including drums, expressive timing, overlapping notes and arrangement tempo changes.
- Added exact-period loop WAVs with wrapped releases and continuous arrangement WAVs with natural endings. Both are stereo 48 kHz 24-bit PCM.
- Separated listening volume from the protected mix. Studio mute and listening volume leave exports intact. Added shared progress, failure feedback, retryable sample loads and audio-clock completion.
- Passed 37 Node tests, the production build and live browser comparisons against decoded WAV samples. Docker daemon access and subjective listening remained unavailable.

See the [Phase 02 report](docs/phases/phase-02-playback-and-export.md) for verification and remaining evaluation.

### 2026-12-19 – Phase 01

- Made the versioned musical document authoritative, with stable events, independent velocities and gates, precise beat positions and preserved harmonic intent.
- Corrected chorus/bridge boundaries, bass overlaps, swing/triplets, holds and rests. Added independently seeded generation and layer rerolls.
- Made audible layers non-destructive and kept future generation settings distinct from the current loop. Added undoable regeneration and explicit current-loop tempo changes, and fixed fresh-install volume.
- Updated live scheduling, MIDI serialization, WAV event integration, legacy migration and validated backup restoration.
- Added 30 passing musical and persistence regression tests, verified the production build on Node 22.24.0, and exercised creative workflows, storage and real audio output in Chrome.

See [Phase 01 record](docs/phases/phase-01-musical-foundation.md) for verification and remaining listening/export limitations.

### 2026-12-19 – Phase 00

- Established permanent development instructions and the product vision for musical idea development.
- Documented the current architecture, strategic decision, Phase 01–09 roadmap and persistent development continuity workflow.
- Added the initial phase record and historical assessment reference. The original assessment remains unavailable.
- Added navigation from the README while preserving the existing help and security documentation.
- Documentation-only change. The application version remains `0.1.0`.

See [Phase 00 record](docs/phases/phase-00-project-governance.md).

## Earlier development (version 0.1.0 baseline)

The following selected milestones are drawn from repository Git history and existing security reviews. They describe development history rather than a new application release.

- 2026-12-19 (`e68354e`, `3b7e09e`) – Node builder and Nginx runtime security maintenance. See [Node.js security update](NODE_SECURITY_UPDATE.md) and [Nginx security update](NGINX_SECURITY_UPDATE.md) for version decisions and verification.
- 2026-04-10 (`afb090a`) – WAV export fix.
- 2026-03-28 (`a02d0a5`, `88c4a28`, `1b414d4`) – Drum layer, separate layer randomization and piano playback.
- 2026-03-25–26 (`ef8133b`, `9105349`, `46fcea8`) – Piano-roll editing, MIDI transposition and data/backup/cloud-storage work.
