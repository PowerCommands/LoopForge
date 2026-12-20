# LoopForge 2.0 roadmap

The roadmap expresses the approved strategic direction for LoopForge's evolution. The [product vision](PRODUCT_VISION.md) defines the intended creative experience. The [project status](PROJECT_STATUS.md) records current progress and verification.

Phases 00–08 are implemented. The project owner evaluated Phases 01, 02 and 04. Phase 08 concludes the planned modernization effort. See the [retrospective](MODERNIZATION_RETROSPECTIVE.md) for what changed and what still needs practical evaluation.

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

## Phase 08 – Experimental Composition

**Status:** Implemented for local evaluation. Final planned feature phase. See the [phase record](phases/phase-08-experimental-composition.md).

Explore surprising ideas within a recognizable musical identity. A single optional Studio mode selects mood-sensitive harmonic movement, responses, rhythmic groupings and silence through the existing generation, variation and sketch engines.

## Deferred work

The owner replaced Musical Input & AI Workflow with Experimental Composition and removed the separate Phase 09 plan. MIDI import, chord progression input, external AI integrations and service-specific workflows are deferred. Further development depends on practical musical use, project owner feedback and separate authorization.

## Roadmap governance

Each implementation phase requires a separately authorized development task. Record approved changes here, significant decisions in [ADRs](decisions/), completed work in [phase records](phases/), and the actual handover in [project status](PROJECT_STATUS.md). Follow [AGENTS.md](../AGENTS.md) for development and verification.
