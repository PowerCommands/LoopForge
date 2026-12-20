# LoopForge project status

**Updated 20 December 2026** · Application `1.0.008` · [Phase 08 – Experimental Composition](phases/phase-08-experimental-composition.md) · Baseline `02a9913`

Phase 08 is implemented in the working tree for local evaluation. It concludes the planned LoopForge 2.0 feature phases. Musical Input & AI Workflow is deferred. Further work depends on practical use, owner feedback and separate authorization. See the [retrospective](MODERNIZATION_RETROSPECTIVE.md) and [roadmap](ROADMAP.md).

## Evaluate the build

At handover the existing local preview on port 4176 served the verified [production build](../dist/). The served JavaScript, CSS, favicon and browser bridge matched the files in the build. Use the same browser origin as before for access to local ideas. To restart the preview, use Node 22.24.0 and the [Windows instructions](../README.md#run-the-app). Studio defaults to Standard. Open **Replay a seed** and compare seed `14` under Standard and Experimental with the same four-bar Balanced C major settings. See the [listening guide](phases/phase-08-experimental-composition.md#listening-guide) for complete settings, eight other examples and checks for development and export.

Experimental uses seeded chord approaches, common bass notes, mirrored phrases, instrumental exchanges, displaced accents and space. It works through generation, rerolls, Keep & Vary, sketches and Develop. The original source and selected layer locks are protected during experimental sketch creation. Generate starts a fresh idea. Use Vary for the current loop.

The canonical musical document stays at schema 2. Optional composition and sketch Keep inputs are validated and saved. Standard engines stay at 6.0.0 for loops and variation and 7.0.0 for sketches. Experimental uses 8.0.0. The footer follows [AGENTS.md](../AGENTS.md). The npm package remains `0.1.0`. No dependencies, infrastructure or deployment settings changed. See [Architecture](ARCHITECTURE.md) and [ADR 0009](decisions/0009-experimental-composition.md).

## Verification

- Phase 07 baseline passed 70/70 tests, production build, Chrome and 15 live/WAV comparisons. Phase 08 passed **84/84 tests**, including exact Standard document fixtures. TypeScript and the Vite production build passed on Node 22.24.0.
- Experimental changed nominal pitch, instrument or attack patterns in 281/288 paired cases. Full ensembles used about 8% fewer events. The opening melody matched in 134/144 pairs. Across 1,017 Experimental sketch sections, 72,724 events were bounded, all 3,170 measured bass anchors had harmonic support and all 706 measured melodic tensions resolved locally.
- Isolated production Chrome verified footer `1.0.008`, both modes, seed replay, editing, reroll, layer and section Keep, variation and development, both histories, individual and continuous playback, all structures, Library, backup restoration and MIDI/WAV downloads. No alerts or console errors. **18/18** live/WAV comparisons passed with 1,716 matched attacks and zero measured lag.
- Docker engine access at `npipe:////./pipe/docker_engine` remained denied during a local runtime build outside the sandbox. Image verification is pending. No permissions changed and no deployment took place.

## Limitations and next step

Subjective listening, physical devices, other browsers and DAW imports remain unverified. Local phrase heuristics, session-only history, storage and offline render limits, finite samples, MIDI precision and legacy data loss remain. The existing Browserslist warning, development dependency findings, Dropbox maintenance concerns and [missing historical assessment](assessments/evolution-assessment-2026-12-19.md) remain separate. Live production state is unverified.

Next, listen to the paired examples and try a real idea through Keep, development and DAW handoff. Record what you would keep, change or discard. No further feature phase is scheduled. Start any separately authorized task with [AGENTS.md](../AGENTS.md).
