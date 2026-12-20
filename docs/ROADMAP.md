# LoopForge 2.0 roadmap

The roadmap expresses the approved strategic direction for LoopForge's evolution. The [product vision](PRODUCT_VISION.md) defines the intended creative experience. The [project status](PROJECT_STATUS.md) records current progress and verification.

Phases 00–07 are implemented, with practical user evaluation of Phases 01, 02 and 04. The project owner authorized Phase 07 before completing Phase 06 listening evaluation. Phases 06 and 07 are available for local evaluation. Phases 08–09 remain planned and require separate authorization.

## Phase 00 – Project Governance & Documentation

**Status:** Complete.

Establish permanent project instructions, product vision, architecture, development roadmap, architectural decisions, historical assessment references and persistent project continuity. See the [phase record](phases/phase-00-project-governance.md).

## Phase 01 – Musical Foundation

**Status:** Implemented, technically verified and evaluated by the user. See the [phase record](phases/phase-01-musical-foundation.md).

Establish a reliable and lossless musical foundation.

- Canonical musical representation.
- Preservation of expressive musical information, correct harmonic identity and consistent timing.
- Non-destructive state management and safe preservation of existing musical ideas.
- Deterministic generation and musical regression testing.

## Phase 02 – Playback & Export

**Status:** Implemented, technically verified and approved through practical user listening. See the [phase record](phases/phase-02-playback-and-export.md).

Improve audio playback and interoperability.

- Shared live and offline instrument architecture and improved instrument sounds.
- WAV rendering consistency, drum inclusion and exact-length loop exports.
- MIDI interoperability and export reliability.

## Phase 03 – Modern Tonal Integration

**Status:** Implemented for local evaluation. See the [phase record](phases/phase-03-modern-tonal-integration.md).

Evaluate and adopt modern Tonal capabilities.

- Controlled dependency upgrade based on the actual locked version and demonstrated benefits.
- Voice leading, improved chord voicings and richer harmonic vocabulary.
- Harmonic substitutions, improved melodic continuity and intentional progression endings.

## Phase 04 – Keep & Vary

**Status:** Implemented, technically verified and approved through practical user evaluation. See the [phase record](phases/phase-04-keep-and-vary.md).

Introduce non-destructive creative exploration.

- Musical locks and alternative musical candidates.
- Idea history, meaningful musical transformations and rapid comparison.
- Preservation of accepted musical material.

## Phase 05 – Groove Intelligence

**Status:** Implemented for local evaluation. See the [phase record](phases/phase-05-groove-intelligence.md).

Improve rhythmic relationships and expressive performance.

- Shared groove intelligence, bass and drum coordination, and instrumental rhythmic interaction.
- Musically motivated performance profiles and distinct rhythmic personalities.
- Intentional humanization.

## Phase 06 – Motif & Hook Engine

**Status:** Implemented for local evaluation. See the [phase record](phases/phase-06-motif-and-hook-engine.md).

Develop persistent musical identity further, building on Phase 04's motif descriptions, transformations and lineage.

- Recognizable motifs and memorable hooks.
- Phrase development, repetition and variation.
- Motif transformations and musical question and answer.

## Phase 07 – Song Sketch Engine

**Status:** Implemented for local evaluation. See the [phase record](phases/phase-07-song-sketch-engine.md).

Develop short musical ideas into coherent song sketches.

- Related verses and choruses, intros and outros.
- Bridges and contrasting sections, energy progression and musical transitions.
- Arrangement alternatives.

## Phase 08 – Musical Input & AI Workflow

Improve interoperability and development of externally supplied musical ideas.

- MIDI import, chord progression input and development of existing musical fragments.
- DAW interoperability and AI-ready musical exports.
- Suno-oriented workflows where appropriate, with optional external integrations.

## Phase 09 – Experimental Composition

Evaluate emerging composition technologies.

- Constrained Markov generation and intelligent candidate ranking.
- Local machine-learning inference and preference-based musical generation.
- Alternative symbolic composition approaches.

Experimental features may enter the production application when they demonstrate meaningful creative benefits.

## Roadmap governance

The sequence may be refined, reordered, divided or reduced based on implementation findings, user feedback, musical evaluation, technological opportunities, architectural dependencies, security and maintenance considerations. The roadmap guides strategy and leaves implementation commitments to separately authorized tasks.

Each implementation phase requires a separately authorized development task. Record approved changes here, significant decisions in [ADRs](decisions/), completed work in [phase records](phases/), and the actual handover in [project status](PROJECT_STATUS.md). Follow [AGENTS.md](../AGENTS.md) for development and verification.
