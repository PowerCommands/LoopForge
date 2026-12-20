# LoopForge project status

**Last updated** 2026-12-20

| Item | Status |
| --- | --- |
| Application | `1.0.007` in the footer, following the phase-number convention in [AGENTS.md](../AGENTS.md). The npm package manifest is `0.1.0`. |
| Current phase | [Phase 07 – Song Sketch Engine](phases/phase-07-song-sketch-engine.md) implemented in the working tree for practical evaluation. |
| Baseline | `d4a1392`, [Phase 06](phases/phase-06-motif-and-hook-engine.md). The owner authorized Phase 07 before Phase 06 subjective listening evaluation was completed. |
| Ready for evaluation | Verified local production build in `dist/`. Use `npm run preview`. |
| Recommended next phase | Phase 08 – Musical Input & AI Workflow, subject to listening feedback and separate authorization. |

## Current implementation

Standard, Minimal and Progressive song structures develop a selected source loop using the Phase 06 derived primary and supporting motifs, harmonic and groove context and existing variation engine. Section profiles guide activity, silence, participation, phrase development, harmonic color and register. Repeated roles return to earlier material. Conditional transitions consider adjacent melodic and harmonic context. The exact source is an initially kept section. Studio can create and preview a sketch, keep or develop individual sections with the existing layer Keep and strength selections, compare arrangement history, save to Library and export complete MIDI/WAV. Kept entries are protected during development and open as editable copies. The original source and unrelated entries remain intact.

The authoritative `GeneratedLoop` schema 2 document continues to store each performed event. Optional arrangement entry metadata records role, occurrence, structure, source fingerprint and motif signature, sketch and interpretation seeds, engine version and Keep state. Song sketch engine version is 7.0.0, with loop generation and variation engines at 6.0.0. Draft, Library and backup validation preserve the metadata alongside the canonical snapshots. Playback and WAV use the shared audio graph. MIDI includes named section markers and the existing nominal endpoint. No dependencies or deployment configuration changed.

See [Architecture](ARCHITECTURE.md), [ADR 0008](decisions/0008-source-based-song-sketches.md) and earlier [decisions](decisions/).

## Verification

- Phase 06 baseline passed 63/63 tests, production Chrome workflow and all 14 live/WAV comparisons. Phase 07 final suite passed 70/70 tests on Node 22.24.0, TypeScript compilation and the Vite production build. The existing Browserslist data warning persists.
- Across 72 source ideas, 508 sections and 436 transitions, derived sections retained the reference gesture (1.000 best-bar relative pitch/rhythm overlap, compared with 0.261 for independent loops). Whole-section intro/theme contrast reached 0.547, bridge/breakdown contrast 0.558 and repeated-role overlap 0.930. All 1,696 measured bass anchors were harmonically compatible and all 535 measured melodic tensions resolved stepwise. All three structures had eight distinct structural arrangements from eight seeds for a fixed source.
- The final isolated production Chrome workflow verified footer `1.0.007`, all structures, exact source and section Keep, independent section development, arrangement undo/redo, editing, continuous and individual playback completion, save/reopen, real MIDI and WAV downloads and no visible alerts/console errors. Existing Phase 06 browser workflow also passed against the final build. The full audio suite passed 15 live/WAV comparisons, 1,343 matched attacks, waveform correlation rounded to 1.0000000 and zero measured lag. A 36-bar Standard sketch produced 5,232,000 WAV frames (109 seconds) in 7.696 seconds. See the [Phase 07 report](phases/phase-07-song-sketch-engine.md) for measurements and examples.
- The local Docker engine pipe still denies access, including a check outside the sandbox. Image verification is pending. No production deployment took place.

## Limitations and next step

- Subjective listening was unavailable. The [Phase 07 report](phases/phase-07-song-sketch-engine.md) and [Phase 06 report](phases/phase-06-motif-and-hook-engine.md) include focused listening scenarios. Other browsers, audio devices and DAW imports remain unverified.
- Section development uses local heuristics on source-based two- and four-bar phrases. Exact source or kept content can constrain contrast, energy and transitions. Stored legacy spill and authored dissonance are preserved. Arrangement and loop undo/redo are session-local. Reproducing a sketch requires its actual source and matching engine inputs.
- Prior legacy losses cannot be reconstructed. Browser storage and offline audio memory, finite sample length, scheduling under load and MIDI precision remain practical limits. The existing development-dependency findings and Dropbox maintenance concerns remain separate. The original [evolution assessment](assessments/evolution-assessment-2026-12-19.md) remains unavailable and the live production state is unverified.
- Next, evaluate the working source-to-sketch workflow by listening. Phase 08 should prioritize MIDI and chord input, preservation of imported musical material, DAW interoperability and usable exports for optional AI-oriented workflows.

Start subsequent work with [AGENTS.md](../AGENTS.md). Review the [vision](PRODUCT_VISION.md), [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md), [decisions](decisions/), [phase records](phases/) and [changelog](../CHANGELOG.md). Await separate authorization for further development.
