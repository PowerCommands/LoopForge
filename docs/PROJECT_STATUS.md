# LoopForge project status

**Updated 20 December 2026** · Application `1.0.009` · [Library export layers](phases/release-1.0.009-library-export-layers.md) · Baseline `36a6d42`

Version 1.0.009 implements the owner's requested Library export layer selection for both MIDI and WAV. [Phase 08](phases/phase-08-experimental-composition.md) concluded the planned LoopForge 2.0 feature phases. Musical Input & AI Workflow is deferred. Further work depends on practical use, owner feedback and separate authorization. See the [retrospective](MODERNIZATION_RETROSPECTIVE.md) and [roadmap](ROADMAP.md).

## Evaluate the build

At handover the existing local preview on port 4176 served the verified [production build](../dist/). The served HTML, JavaScript, CSS, favicon and browser bridge matched the files in the build. Use the same browser origin as before for access to local ideas. To restart the preview, use Node 22.24.0 and the [Windows instructions](../README.md#run-the-app).

Open Library, select an arrangement's export action and choose MIDI or WAV. Chords, Melody, Bass and Drums are selected by default. Clear any unwanted layers and download. The selection applies to every section of the arrangement and the saved idea is preserved. The [Phase 08 listening guide](phases/phase-08-experimental-composition.md#listening-guide) remains available for composition evaluation.

The canonical musical document stays at schema 2. Optional composition and sketch Keep inputs are validated and saved. Standard engines stay at 6.0.0 for loops and variation and 7.0.0 for sketches. Experimental uses 8.0.0. The footer follows [AGENTS.md](../AGENTS.md). The npm package remains `0.1.0`. No dependencies, infrastructure or deployment settings changed. See [Architecture](ARCHITECTURE.md) and [ADR 0009](decisions/0009-experimental-composition.md).

## Verification

- **85/85 Node regression tests** passed, including the Phase 08 baseline and new selective arrangement MIDI verification across tempo changes and a silent ending. TypeScript and the Vite production build passed on Node 22.24.0.
- Isolated production Chrome passed the full Studio and Library workflow and verified footer `1.0.009`, selection defaults and format changes, disabled empty selection, preserved Library contents and actual MIDI/WAV downloads. All 106 drum notes were excluded from a six-section export and the remaining MIDI events and metadata matched. Both WAV downloads preserved section timing, with a changed signal in every section containing drums. No alerts or console errors.
- The separate audio suite passed five selective WAV comparisons against isolated reference performances with matching lengths and sample differences below 0.000002 full scale. All 18 existing live/WAV comparisons passed with 1,716 matched attacks and zero measured lag.
- Docker image verification remains pending from Phase 08 due to local engine access restrictions. No deployment took place.

## Limitations and next step

Subjective listening, physical devices, other browsers and DAW imports remain unverified. Local phrase heuristics, session-only history, storage and offline render limits, finite samples, MIDI precision and legacy data loss remain. The existing Browserslist warning, development dependency findings, Dropbox maintenance concerns and [missing historical assessment](assessments/evolution-assessment-2026-12-19.md) remain separate. Live production state is unverified.

Next, evaluate the selective Library exports in the intended DAW or songwriting workflow. Continue listening to the Phase 08 paired examples and developing ideas as described in its phase record. No further feature phase is scheduled. Start any separately authorized task with [AGENTS.md](../AGENTS.md).
