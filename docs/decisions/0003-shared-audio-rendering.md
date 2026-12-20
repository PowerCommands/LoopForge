# ADR 0003 – One sampler for playback and WAV

- **Date** 2026-12-19
- **Status** Accepted

Version 1.0.009 extends the original export policy with an optional Library layer selection. See the [Library export release record](../phases/release-1.0.009-library-export-layers.md). The shared rendering decision continues to apply.

## Context

User evaluation confirmed the [Phase 01 finding](../phases/phase-01-musical-foundation.md). Browser playback used local samples and WAV export substituted three synthesizers, omitted percussion and concatenated isolated renders. Both consumed performed notes but disagreed about how to sound them. The canonical document, manual arrangement workflow and MIDI contract from [ADR 0002](0002-musical-document-and-timing.md) remain authoritative.

## Decision

Use native Web Audio for both rendering modes. Pass an explicit context and destination into a single sample rack. Share decoded samples, pitch mapping, timing, voice allocation, envelopes, mix gain and peak protection. Keep the existing dependencies locked. The playback bundle no longer imports Tone.js. MIDI continues to use `@tonejs/midi`.

- Convert absolute beat onsets and ends through the section tempo map. Round at the 48 kHz frame boundary. Give each positive-velocity attack its own sample source and envelope. Overlapping unisons have independent releases.
- Schedule ahead in a live `AudioContext`. Use a separate `OfflineAudioContext` per WAV. An export can run during live playback without taking ownership of its clock, volume or nodes.
- Keep a common linear mix gain of 0.3 with a soft ceiling above 0.8. The live volume slider attenuates this result. Studio layer selection filters only repeating playback. Save, MIDI and WAV always include all musical content. There is no additional mixer or export mode.
- Export stereo 48 kHz 24-bit integer PCM. This keeps fine dynamics, avoids an extra sample-rate conversion inside the application and gives a conventional interleaved DAW file. Sample quality remains limited by the source recordings.
- Export a loop as one exact period, including previous releases that cross the boundary. Export an arrangement as a continuous performance with the full final release and any intended trailing silence.

## Alternatives considered

| Approach | Assessment |
| --- | --- |
| Share Tone samplers using `Tone.Offline` | Feasible. Inspection of locked Tone.js 15.1.22 in `Tone/core/context/Offline.ts` showed that the helper temporarily replaces the global context during scheduling. `OfflineContext.ts` advances a separate clock before rendering. Overlapping exports, live control and recovery from scheduling failures would need extra coordination. |
| Explicit Tone contexts on both paths | Avoids the global switch. Tone transport and instrument wrappers still add clock and note management around already-timed sample sources. The present score only needs one-shot playback, rate, gain automation and a static peak curve. |
| Explicit native contexts | Selected. Both support the same buffer sources and automation. Absolute frame lengths and independent voice lifetimes are directly available. No additional library or service is required. |
| Record the live output or concatenate rendered sections | Recording takes real time and risks capturing temporary monitor settings. Separate renders lose cross-section tails or insert delays. A shared offline graph avoids both problems. |

## Consequences

The application owns the sample cache, release curves, live scheduling and cleanup. The browser test captures the real monitoring bus and checks it against final WAV samples. Changes to instruments must go through the shared rack and retain those comparisons. See the [verification report](../phases/phase-02-playback-and-export.md).

The listening gain now follows the mix, so the same slider setting is quieter than in Phase 01. At full volume the signal matches WAV before device processing. Live playback begins from silence. A loop file starts in the repeating state. Long offline renders require memory for the graph, float audio and WAV data. The implementation targets short ideas and song sketches.
