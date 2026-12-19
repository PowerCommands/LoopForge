# Phase 01 – Musical Foundation

- **Date:** 2026-12-19
- **Status:** Implemented and technically verified; ready for user musical evaluation
- **Application baseline:** `3b7e09e` with Phase 00 governance at `bebfb9d`; version `0.1.0`

## Objective and authorized scope

Preserve musical identity and individual performance events across generation, editing, playback, persistence and export. Establish correct harmony and tempo, rhythmic and section boundaries, deterministic generation, safe non-destructive creative operations and regression testing. The existing browser stack and manual arrangement workflow remain. Renderer parity and broader musical development are subsequent phases.

## Baseline findings and discrepancies

The original historical assessment is still unavailable at the [assessment reference](../assessments/evolution-assessment-2026-12-19.md). The Phase 01 brief and Phase 00 source findings were checked independently against the clean application baseline. Git history showed documentation-only Phase 00 changes after `3b7e09e`. Tests used an archived copy of `bebfb9d` running from localhost and reproducible injected random sources.

| Before Phase 01 | Observed baseline evidence |
| --- | --- |
| Destructive editor | C major, two-bar verse, swing, deterministic diagnostic seed 42023: original A4 duration 0.5248 beats and velocity 0.83 became 0.5 beats and 0.76 in the edited representation. Harmonic roots A2/C2 became C4/C4. |
| Section boundary and bass overlap | Same diagnostic stream: two-bar chorus produced 11 pitched events extending beyond its eight beats and eight adjacent overlapping bass events; bridge produced seven bass overlaps. An independent triplet/legato seed reproduced spill and overlap in two- and four-bar chorus/bridge. |
| Groove and rest handling | Sequence windows were based on the interval to the next trigger. Pitched playback rounded onsets/gates to sixteenths, and drum offsets used a different interpretation of swing/triplets. Drum gates of 0.10 beats could become zero. |
| Destructive layer state and volume | Fresh Chrome profile displayed zero volume and toggling Chords regenerated the loop ID and melody. The same browser test exposed runtime playback exceptions in development mode. |
| MIDI performance | The baseline exporter was run and parsed as MIDI. For the verse fixture, stored melody velocity 0.76 became 0.819 (seven-bit decoded), while the stored four-beat chord gate became 3.75 beats with velocity 0.646. The original exporter used 480 PPQ and extra dynamics adjustments. |
| Persistence safety | Source inspection confirmed lenient loading could return empty or partial data, followed by automatic replacement. Restore deleted keys before validating all incoming records. |

These observations support the Phase 01 findings. No original assessment text was available for line-by-line comparison.

## Implementation and architectural decisions

See [ADR 0002](../decisions/0002-musical-document-and-timing.md) and [Architecture](../ARCHITECTURE.md).

| Area | Implemented outcome |
| --- | --- |
| Canonical document | Schema 2 `GeneratedLoop`, stable MIDI note and drum event IDs, individual velocities, final absolute quarter-note onset, duration, optional spelling, articulation and timing provenance. Harmonic spans store independent root, quality, intended tones, bass and function where known. |
| Editor | Fractional piano-roll projection and targeted patches; unedited notes retain exact original values. Chord editing preserves harmonic intent and marks edited spans. Transposition changes pitches and harmonic metadata together. |
| Generation | One phrase window per bar; chorus accompaniment attacks stay within the harmonic span; bridge anticipations use their actual harmonic spans. Trigger/hold/rest semantics, bounded monophonic bass, common 2:1 swing and real triplet subdivisions. |
| Creative safety | React reducer stores canonical history and distinct editing contexts. New generation and layer rerolls are undoable. Future generator settings and audible monitor toggles are independent. Current tempo provides an explicit undoable tempo operation. Drums-only generation is supported. |
| Determinism | Dependency-free xorshift32 PRNG; fresh Web Crypto seeds, independently derived layer/revision streams, versioned engine metadata and deterministic event IDs. Saved music uses performed events rather than seed reconstruction. |
| Playback and MIDI | Shared chronological performed-event projection, fractional Tone.Transport scheduling, exact gates/velocities, arrangement tempo boundaries and cached decoded samples. Stop and mute restarts disconnect prior playback nodes. MIDI uses 9600 PPQ, seven-bit velocities, separate channels and extra voice tracks for overlapping identical pitches. |
| WAV | Canonical pitched events, overlapping-note support and independent export gain of 0.3. Existing offline sound palette and export length behavior retained. |
| Storage | Versioned studio draft, musical documents and backup envelope. Validated legacy migration, safe write guards, backup prevalidation, rollback and downloadable recovery data if rollback fails. Existing origin and optional Dropbox workflow retained. |

No application or development dependencies were added or upgraded. The existing React, TypeScript, Vite, Tone.js, Tonal and MIDI versions remain locked. The native Node test runner and a local module-resolution hook support the TypeScript/Vite source. A small explicit random source satisfies present generation needs without an additional dependency.

## Verification

| Check | Result |
| --- | --- |
| Maintained automated regression suite | **30 passed, 0 failed** with Node **22.24.0**. Covers deterministic performance fixtures, 210 representative seeded configurations, musical identity and editing, inversion/bass intent, timing/rest/groove, persistence and rollback, volume, history, layer independence and serialized MIDI. |
| Additional generation diagnostic | 10,000 seeded configurations with varied keys, moods, lengths, sections and sequence settings checked for finite positive gates, valid pitch/quality, non-overlapping bass/melody and section bounds. Passed. |
| TypeScript and production build | `tsc -b` and Vite 5.4.21 build passed with Node 22.24.0. Production output is in `dist/`, including local audio assets. Vite reports an existing large bundle and outdated Browserslist data; neither blocks the build. |
| Actual browser application | Isolated Chrome session against localhost development and final production preview. Verified default 30% volume, local sample loading, generation, replay, mute/unmute without event changes, bass/drum reroll preserving other layers, undo/redo, straight/swing/triplet chorus/bridge, one-note drag/resize, tempo edit and undo, save/reload, saved-loop reopen with musical context, two-loop arrangement playback and library save, drums-only generation and playback. Final production run had no uncaught exceptions or application alerts. |
| Live scheduling | Captured eight actual sampler callbacks including fractional positions, triplet timing, a 0.002-beat gate and a 180-to-60 BPM arrangement transition. Onsets/gates matched within 50 microseconds and velocities exactly. Muting all layers and Stop produced zero signal; unmuting restored nonzero signal. Restarts reused the same 20 loaded sample resources. Blocked sample loading produced a visible error; unblocking recovered. |
| Persistence in Chrome | Original-format inverted G chord, fractional melody with velocity, high-register bass intent, missing drum data, lyrics and explicit zero volume migrated and reloaded correctly. Malformed draft and mixed-validity library retained their entire original raw strings and displayed errors. |
| MIDI and WAV outputs | Browser MIDI download had a valid SMF header, four layer tracks plus metadata track and 9600 PPQ. Regression tests decoded exported MIDI and checked pitches, gates, timing/velocity and section tempo maps within format precision. Actual WAV download at monitoring volume zero was 831,528 bytes with RIFF signature and nonzero PCM (peak 24,727/32,767); a separate simultaneous/unsorted edited-note fixture rendered successfully. |
| Audio signal and listening | Actual Web Audio playback produced nonzero signals in Studio, arrangement and drums-only workflows. A triplet bridge was captured as 4.44 seconds of live sampler audio (peak 0.472, RMS 0.068). This environment's assistant audio input is unavailable, so subjective listening and musical preference evaluation remain for the user. |

Tests were run on the repository-pinned Node runtime obtained in a temporary tool cache. No production deployment took place. Docker daemon access was unavailable for an additional image rehearsal; the verified static production build was served and tested directly.

## Migration and remaining limitations

- Legacy note pitches, spellings, onsets, durations and velocities that were stored remain intact. Missing event IDs are deterministically assigned. Legacy chord velocity defaults to the old live velocity 0.55, and missing bass intent derives from the stored root and configured register. A root already corrupted by the old editor remains as stored. Lost information cannot be reliably recovered.
- Historical overflow, overlap and sustained notes remain preserved in migrated documents. New generation enforces section boundaries. The application still supports 4/4 and two-/four-bar generation.
- Malformed stored content remains available for recovery, and automatic writes are blocked for the affected storage key. Browser localStorage offers no cross-key atomic transaction or multi-tab merge. The backup restore path handles recoverable write failures with rollback.
- Mute filters Studio monitoring; switching audible layers restarts the running loop to avoid old scheduled note tails. Saved and exported music keeps the complete event content. Undo/redo remains in-memory, and explicit seed reproduction is available through the generator API and stored metadata.
- MIDI finite timing/velocity encoding and channel limits apply; the canonical document retains original performance detail. Playback and WAV still use different instruments and WAV omits drums and adds the 0.35-second tail. The current offline renderer retains bounded voice counts. Those improvements belong to Phase 02.
- Listening-based assessment of inspiration, expressiveness and sound quality requires a human listening evaluation. No production deployment, broader Tonal migration, Vite maintenance or authentication modernization was performed.

## Handover

Phase 01 has a working, tested local production build and is ready for the user's practical musical evaluation. The recommended next development task is Phase 02 – Playback & Export once the user has evaluated the application and separately authorized that phase.
