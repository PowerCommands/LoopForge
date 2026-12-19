# ADR 0001 – LoopForge 2.0 strategic direction

- **Date:** 2026-12-19
- **Status:** Accepted

## Context

LoopForge already generates short musical loops, supports piano-roll editing, live playback, MIDI and WAV export, arrangement assembly, lyrics and browser-local storage with optional Dropbox backup. The LoopForge 2.0 development brief calls for an evolution toward musical idea development and song sketches. Current source inspection also shows loss of expressive and harmonic data during editing conversion and divergent playback/export paths.

The [historical evolution assessment reference](../assessments/evolution-assessment-2026-12-19.md) identifies the assessment that motivated this development cycle. The approved direction below comes from the Phase 00 brief and current repository findings.

## Decision

- Evolve the existing application incrementally, retaining React, TypeScript, Vite, Tone.js, Tonal, MIDI processing and Docker deployment as the architectural foundation.
- Preserve browser-based execution and the ability to use the core creative workflows without external AI accounts or services.
- Make musical idea development the primary product direction, preserving LoopForge's identity as a lightweight inspiration and song-sketch tool. Professional DAWs are intended destinations for editable musical material.
- Establish a single shared authoritative musical representation as an architectural objective. Preserve musical events losslessly, distinguish structure from expressive performance, and keep generation, editing, playback and export consistent.
- Introduce non-destructive creative workflows that preserve accepted musical material and identity while exploring variations.
- Keep AI integration optional and evaluate it by demonstrated musical quality, creative usefulness or discovery speed.

## Alternatives considered

| Alternative | Reason for choosing the approved direction |
| --- | --- |
| Rewrite the application on a new stack | The existing browser foundation supports the product. A rewrite increases migration, regression and delivery costs before demonstrating musical value. |
| Expand toward a full DAW | Full production tools involve substantially broader engineering and user complexity. LoopForge's opportunity is rapid discovery and development of ideas that can be exported to those tools. |
| Continue growing independent generation, editing and export representations | Existing conversions already lose event data. Independent authoritative models increase the risk of divergent performance and saved ideas. |
| Require remote generative AI | Rule-based and probabilistic generation already support a focused workflow. Mandatory remote inference would introduce account, cost, connectivity and privacy dependencies. |

## Rationale

Incremental development preserves the usable application and enables verification at each stage. A shared musical foundation allows the same musical intent and performance to survive creative editing, playback, export and persistence. Non-destructive workflows support rapid exploration and give musicians control over material they value. A browser-local core keeps operational complexity low and supports optional integration with existing production tools.

## Consequences

- Musical representation and safe preservation come first in Phase 01, followed by playback and export consistency in Phase 02.
- Model and persistence changes must account for already saved arrangements and backups. Verify musical event fidelity and migrations before relying on new representations.
- Evaluate later musical features through deterministic regression tests, application workflows and listening. Any dependency or experimental technology needs demonstrated value and security/licensing review.
- Design specific schemas, timing resolution, migration and instrument implementations in their authorized phases. This decision establishes architectural direction and authorizes no application changes by itself.
- Record future significant decisions with this format (title, date, status, context, decision, alternatives, rationale and consequences). Use a new ADR when a material decision supersedes this one, and link the records so historical reasoning remains accessible.

See [product vision](../PRODUCT_VISION.md), [architecture](../ARCHITECTURE.md) and [roadmap](../ROADMAP.md).
