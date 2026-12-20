# LoopForge 2.0 retrospective

**20 December 2026 · Phases 00–08 · Evaluation build 1.0.008**

LoopForge can now take a short musical idea from discovery through selective variation to an editable song sketch. The central change is continuity. An idea can survive editing, new interpretations, a longer arrangement and export with its actual notes, harmonic intent and performance intact.

## What changed

| Work | Effect on the musician |
| --- | --- |
| [Project continuity](phases/phase-00-project-governance.md) and [musical foundation](phases/phase-01-musical-foundation.md) | The repository records decisions and verification. A canonical event document, seeded generation, stable note identities, undoable edits and validated storage protect accepted musical ideas. |
| [Playback and export](phases/phase-02-playback-and-export.md) | Live and WAV use one sample graph, including drums. Repeating WAV files fit the loop. Continuous arrangements retain releases. MIDI preserves editable parts, performance timing and tempo changes. |
| [Harmony](phases/phase-03-modern-tonal-integration.md) and [Keep & Vary](phases/phase-04-keep-and-vary.md) | Tonal supports chord colors, bass intent, smoother voicing and controlled tension. A musician can keep a performance and compare related interpretations. |
| [Groove](phases/phase-05-groove-intelligence.md) and [motifs](phases/phase-06-motif-and-hook-engine.md) | Bass, drums, chords and melody respond to shared accents and rests. Short recurring gestures give later phrases an identity. |
| [Song sketches](phases/phase-07-song-sketch-engine.md) and [experimental composition](phases/phase-08-experimental-composition.md) | Three structures develop a source across sections. The musician can preserve or develop individual passages, explore harmonic and rhythmic departures, and compare the same starting seed. |

The browser remains the creative environment. One schema 2 document supplies editing, history, Library, backup, playback and export. Harmony, groove and motif descriptions are derived when needed. No inference service or account is required for composition. The [architecture](ARCHITECTURE.md) and [decisions](decisions/) describe the tradeoffs.

## What the evidence supports

The owner evaluated Phases 01, 02 and 04. The difference between earlier live and WAV sound led directly to the shared renderer. The final Node 22.24.0 suite passed 84/84 tests and the production build passed TypeScript and Vite. Production Chrome exercised the working Studio and Library, including JSON restore and downloaded MIDI and WAV files. All 18 live/WAV comparisons passed with 1,716 matched attacks and zero measured lag.

The [paired diagnostics](phases/phase-08-experimental-composition.md#objective-musical-diagnostics) show greater within-phrase rhythmic contrast, more harmonic departures and lower aggregate event density. Some recurring rhythms were shared across seeds. Counts do not establish which hooks are memorable or whether a sketch makes a musician want to continue. Those judgments still need owner listening.

## Limits and technical debt

- The engine interprets two- and four-bar phrases in 4/4. Local rules can produce familiar answers or limited development when many parts are locked. Repeated changes can drift. Complete Library snapshots are the durable record. Undo histories last for the session.
- Historical losses cannot be reconstructed. Browser storage quotas, long offline renders, finite sample duration, live scheduling under load and MIDI resolution remain practical limits. Other browsers, devices and DAW imports need real use.
- Docker engine permission prevented image verification. The live production state was not checked. The existing Browserslist warning, development dependency findings in the [security review](../NGINX_SECURITY_UPDATE.md), optional Dropbox maintenance and tracked build outputs remain maintenance concerns. The [original assessment](assessments/evolution-assessment-2026-12-19.md) remains unavailable.
- Musical Input & AI Workflow, including MIDI import, chord input and external AI or Suno integration, was deferred. Phase 08 closes the planned modernization effort. Practical use and owner feedback should drive any separately authorized changes.

## Practical evaluation

Use the [listening guide](phases/phase-08-experimental-composition.md#listening-guide) to compare seed 14 for instrumental dialogue, seed 8 for harmonic surprise and the two seed 2 examples for sparse and driving material. Keep a hook, edit one note, compare related versions and develop a Progressive sketch. Save, reopen and transfer it to a DAW. Note how quickly an idea felt worth keeping, where the sketch lost or gained momentum and what needed repair before production.
