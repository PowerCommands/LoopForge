# Phase 07 – Song Sketch Engine

- **Date** 2026-12-20
- **Baseline** `d4a1392`, Phase 06 – Motif & Hook Engine.
- **Application** Footer `1.0.007`, song sketch engine 7.0.0, existing loop generation and variation engines 6.0.0, musical document schema 2.

## Objective and authorized scope

Develop a promising two- or four-bar loop into a related, coherent sequence of song sections. The project owner authorized this phase before completing subjective evaluation of Phase 06. Technical baseline verification preceded implementation. The new workflow builds on the canonical document, shared harmony, groove and motif identity, Keep & Vary, existing arrangement and Library, and continuous playback and export.

See [ADR 0008](../decisions/0008-source-based-song-sketches.md), [Architecture](../ARCHITECTURE.md) and the [Phase 06 record](phase-06-motif-and-hook-engine.md).

## Implemented functionality

### Song structures and workflow

| Template | Sections |
| --- | --- |
| Standard | Intro, Verse, Pre-Chorus, Chorus, Verse 2, Chorus 2, Bridge, Final Chorus, Outro |
| Minimal | Intro, Verse, Chorus, Verse 2, Final Chorus, Outro |
| Progressive | Intro, Main Theme, Development, Breakdown, Reprise, Outro |

Minimal includes a Bridge before the Final Chorus when the source is a bridge. Progressive maps a verse or chorus source to Main Theme and a bridge source to Development. Intro and Outro retain their own roles. The matching section holds the exact original loop and is initially kept. Other roles use the existing five generation-section profiles under the fuller arrangement role metadata. Each section retains the source's bar count, key, scale, tempo, mood and groove.

Studio's Arrangement panel offers the template selector and Create Song Sketch action for the current loop, including a loop opened from the Library or a manually edited idea. It retains the current loop. Creating a new sketch over an existing draft requires confirmation, and arrangement Undo restores the previous draft. Creating from a Library arrangement starts a separate draft, preserving the original Library record. Existing manual Add, reorder, rename, delete, preview and save controls remain available.

Section Keep protects the complete saved document. Develop applies the Studio's selected Subtle, Moderate or Strong interpretation and layer Keep selections to the chosen section. The remaining entries retain their exact snapshots and metadata. Opening a kept section provides an editable separate current-loop copy. Unkeep and reopen to update its stored section, or Add to preserve another version. Arrangement Undo and Redo compare section developments and draft operations, independently of existing current-loop history. Both histories are session-local. Saving commits the current section snapshots to the Library.

The arrangement can be played continuously or previewed section by section. Studio and Library can export complete arrangements directly as MIDI or WAV, using the established performed-event adapters. MIDI includes named song section markers at their exact beat positions. Displayed and filename duration rounds the total precise section duration once. The existing final-release behavior remains.

### Source identity and musical development

[songSketch.ts](../../src/music/songSketch.ts) derives a primary and supporting motif from the actual source using [motif.ts](../../src/music/motif.ts). The description includes harmony, melodic contour and register, actual rhythmic and accent relationships, gates, rests, articulation, bass figures, tension and resolution. A source-focused layer constrains the established [variation.ts](../../src/music/variation.ts) harmonic, motivic and groove development. The reference bar of its primary motif stays recognizable. Verses, choruses, theme and reprise preserve more of the complete focal gesture. Intro, breakdown, bridge and outro develop its context through space, supporting phrases and selective retention of surrounding attacks.

Energy profiles guide each section's relative instrumental participation, rhythmic activity, space, accent and articulation. Reduction ranks actual attacks by velocity and structural position, prioritizes bass and chord anchors, keeps selected drum pulses and groups chord voices into meaningful attacks. The intro brings supporting parts in, verses reduce competing activity, pre-choruses prepare statement sections, and breakdowns can expose only the primary and supporting motifs. Solo breakdowns can leave a whole bar of silence. The ending can recast the final harmonic span to the tonic when compatible with the motif and authored material. Strong bridge and development interpretations explore harmonic colors, related response gestures and register changes where available. Non-Calm, non-Sparse medium/high-density statements can rearticulate a suitable existing chord voicing, and final choruses/reprises develop their support using Moderate. Other repeated roles use a subtle interpretation of their earlier statement. Mood and harmonic identity come from the source throughout.

Transitions use the preceding section's final pitch and the following section's opening pitches where musically appropriate. The engine can reduce an excessive register leap at an exposed entrance, choose a nearby harmonically supported ending, or leave a short breath before a new section. The outro has a conditional tonic cadence and final release. These decisions are bounded by the current section's event gates and harmonic spans. Explicitly retained material and authored constraints govern eligible changes. The engine preserves the exact source even for legacy gate spill. Newly derived, unlocked events are fitted within their section boundaries.

### Persistence and architecture

Generated sections remain ordinary authoritative schema 2 `GeneratedLoop` documents. Each `SavedLoop` entry may carry `SongSectionMetadata` identifying its role, occurrence, structure, original sketch seed, interpretation seed, source loop ID, actual source fingerprint, source motif signature, engine version and Keep state. Deterministic generation uses the original source plus structure and seed. Individual development uses the actual section, adjacent material, selected strength, kept layers and interpretation seed. Seeded future layer rerolls use the derived section's own generation metadata. These inputs permit reproducibility in the corresponding engine, while stored performed snapshots remain authoritative. If the user unkeeps and replaces the source section, retain a saved copy of the original to reproduce the original sketch.

The existing draft, Library and backup validators preserve the optional metadata and reject malformed fields before replacing recoverable local data. Earlier saved arrangements retain their existing events and require no new schema version. No dependencies, renderer, external services or infrastructure changes were added. The existing browser-local execution model is sufficient.

## Representative generated examples

These are actual results from deterministic fixtures, with nominal beat positions inside the reference bar and performed MIDI pitch names. Settings other than those specified use the defaults. The counts below include each performed chord voice as a note. They describe the material's structure and can be recreated through the seeded generation and sketch APIs.

### Bright melodic statement – Standard

G major, 120 BPM, four-bar chorus, eight-step medium flowing straight, Subtle variation evolution, generation seed 32 and sketch seed 70732. The 36-bar, 72-second sketch retains the source chorus. The opening seven melody notes recur in every section at beats 0, 0.5, 1, 1.5, 2, 2.5 and 3.5 as F#5, F#5, F#5, G5, F#5, E5, F#5 (F# is stored enharmonically as Gb).

| Section | Harmony | Chord voices / melody / bass / drums |
| --- | --- | --- |
| Intro | D – G/D – D – G | 6 / 23 / 9 / 8 |
| Verse | D – G/D – D6 – G | 26 / 29 / 13 / 44 |
| Pre-Chorus | D – G/D – D6 – G | 26 / 26 / 17 / 53 |
| Chorus (source) | D – G/D – D – G | 24 / 29 / 17 / 56 |
| Bridge | D – Em – D – Em/G | 24 / 25 / 10 / 32 |
| Final Chorus | D – G/D – D – Gmaj7 | 26 / 29 / 17 / 57 |
| Outro | D – G/D – D – G | 12 / 23 / 9 / 15 |

The bridge changes the surrounding harmonic color, retaining the actual hook. The final chorus returns to the source motion with new accompaniment color and support. The outro ends on G harmony and bass G2, with reduced percussion.

### Dark bass-driven statement – Progressive

Eb minor, 95 BPM, four-bar verse, eight-step medium syncopated swing, Call & response, generation seed 25 and sketch seed 70725. The 24-bar sketch lasts approximately 60.63 seconds. Every section retains the opening bass figure Eb2, Gb2, Bb2, Eb2, Eb2 at beats 0, 0.5, 1.5, 2 and 2.5.

| Section | Harmony | Chord voices / melody / bass / drums |
| --- | --- | --- |
| Intro | Ebm7 – Db – Ebm7 – Gb | 7 / 8 / 16 / 8 |
| Main Theme (source) | Ebm7 – Db – Ebm7 – Gb | 14 / 14 / 19 / 54 |
| Development | Ebm7 – Dbadd9 – Ebm7 – Gb | 27 / 16 / 16 / 43 |
| Breakdown | Ebm7 – Db – Ebm7 – Gb | 0 / 6 / 13 / 0 |
| Reprise | Ebm7 – Db7 – Ebm7 – Gb | 18 / 14 / 19 / 55 |
| Outro | Ebm7 – Db – Ebm7 – Ebm | 14 / 8 / 16 / 15 |

The breakdown exposes the bass and a few melodic events. Reprise reintroduces the full bass figure and percussion, with compatible Db7 color. The outro changes the last harmonic span to Ebm and its final bass note to Eb2. This example retains the dark swing character throughout.

### Rhythmic statement – Minimal

A minor, 145 BPM, four-bar Intense verse, 16-step medium syncopated straight groove, Developing evolution, generation seed 106 and sketch seed 70706. Across its approximately 39.72 seconds, every reference bar retains kicks at 0, 0.75, 1, 2, 3 and 3.25 and snares at 1, 1.75 and 3. The intro has 86 performed events compared with the source verse's 148. The first chorus has Am – Em – Am7 – Em, and the final chorus adds Amadd9 at the opening with 24 chord-voice attacks compared with 19 in the first chorus. The outro reduces to 100 events, changes its final harmony from Em to Am and ends on A2.

### Sparse single-layer development

Calm C minor, 60 BPM, two-bar bass-only outro, low-density triplet legato, generation seed 74400 and sketch seed 74401, Progressive. The source reference figure uses C2, G2, C3, G2, G2, G2 at beats 0, 0.5, 1, 2⅔, 3 and 3⅔. The breakdown contains just these six bass attacks and leaves the other bar silent. Main Theme and Reprise have 12 bass attacks each. The kept outro retains the exact 12-note source over Cmadd9 – Gm. The full sketch lasts 48 seconds, with bass as its sole performed layer.

## Technical baseline and musical diagnostics

Before implementation the Phase 06 suite passed 63/63 tests on the available default Node 26.13.1 runtime. The baseline production build and Chrome verification covered generation, editing, variation, storage, Library and actual MIDI/WAV exports. Its 14 live/WAV comparisons matched 804 attacks with correlation rounded to 1.0000000 and zero lag. The supported Node 22.24.0 runtime was used for final Phase 07 verification. Phase 06 subjective listening evaluation remains pending.

The [song sketch tests](../../tests/songSketch.test.ts) exercise 72 seeded sources spanning twelve keys, both scales, six moods, both lengths, all five source section types, all templates, three tempos and groove settings, density levels, pattern grids and styles. Their 508 sections create 436 transitions. Independent comparison sections use the corresponding loop settings and independent generation seeds.

The primary motif metric measures the best-matching bar of each related section using Jaccard overlap of nominal onsets and pitch intervals relative to the first note (drums use instrument identity). The reference source bar comes from Phase 06 motif ranking. The separate rhythm measure uses nominal onsets only. Whole-section overlap uses layer, absolute pitch or percussion instrument, and nominal attack position across the entire section. Contrast is one minus that structural overlap. The metrics describe actual event relationships and intentionally omit velocity and duration from motif comparison. Source-kept sections are excluded from the comparison with independent generation.

| Measure | Result |
| --- | ---: |
| Source primary gesture in developed sections | 1.000 |
| Same measure in independently generated loops | 0.261 |
| Source nominal rhythm in developed sections | 1.000 |
| Same rhythm in independently generated loops | 0.404 |
| Repeated-role primary gesture | 1.000 |
| Whole-section overlap across repeated roles (120 comparisons) | 0.930 |
| Intro vs theme/chorus contrast | 0.547 |
| Bridge/breakdown vs theme/chorus contrast | 0.558 |
| Compatible bass anchors | 1,696/1,696 |
| Melodic structural chord-tone anchors | 2,158/2,203 |
| Stepwise resolution of measured melodic tensions | 535/535 |
| Mean cross-section bass pitch movement | 4.523 semitones |
| Distinct structural variants for eight seeds from a fixed Bright source | 8/8 per template |

The best-bar measure is intentionally high because the reference gesture is retained. The whole-section measures show changes outside that reference bar. The independently generated loops offer much weaker actual continuity despite their shared settings. The selected harmony, rhythm and density changes and recurrent hook provide evidence of section relationships. Musical usefulness, contrast, groove quality and subjective memorability remain listening questions.

Energy is a derived score combining participating layer count, performed attack density, space and a smaller dynamic term. Groove identity counts chord attacks as gestures. For comparison, the following independent count includes individual chord voices and all other performed notes per beat. Results aggregate all 508 sections including their kept sources.

| Role | Count | Notes per beat | Mean energy score |
| --- | ---: | ---: | ---: |
| Intro | 72 | 4.070 | 6.144 |
| Verse | 96 | 6.906 | 8.655 |
| Pre-Chorus | 24 | 7.497 | 9.237 |
| Chorus | 120 | 7.995 | 9.705 |
| Bridge | 28 | 6.685 | 8.164 |
| Outro | 72 | 4.497 | 6.409 |
| Main Theme | 24 | 8.133 | 9.940 |
| Development | 24 | 7.542 | 9.096 |
| Breakdown | 24 | 1.893 | 3.166 |
| Reprise | 24 | 8.385 | 10.058 |

Across the sample, section roles vary energy through participation and activity as well as touch. A kept source can have an atypical energy for its role because exact preservation takes precedence. An additional stress run across all 15 nonempty layer combinations and 12 source configurations produced 180 sketches and 1,272 sections. All passed document serialization, event bounds, exact source retention and isolated regeneration with a kept layer. The largest observed sketch JSON in that run was 210,782 bytes, and the slowest generation took 24 ms on the local Node 22.24.0 runtime. These are local measurements with no browser performance guarantee.

## Regression and production build verification

- The complete final musical, editor, persistence, variation, MIDI and audio-unit regression suite passed **70/70 tests** on Node 22.24.0. Seven tests added in Phase 07 cover the diagnostic matrix, deterministic alternatives, all 16 layer Keep combinations with all three strengths, exact preservation of source and unrelated entries, repeated-role development, diverse seeds, sparse and single-layer inputs, authored events and legacy spill, named MIDI markers and every quantized MIDI event, and actual draft, Library and backup round trips and validation.
- TypeScript compilation and the Vite production build passed on Node 22.24.0, with 163 modules transformed. The existing outdated Browserslist data warning persists. No dependency or deployment changes were made.

### Production browser workflow

The repeatable [production browser test](../../tests/browser-song-sketch.mjs) ran against the final `dist/` build in isolated Chrome 159.0.8154.108. It confirmed the footer `1.0.007`, created all three templates from an existing idea, cancelled and confirmed draft replacement, restored the original draft with Undo and Redo, protected the source and kept section, developed an individual section with bass kept, and verified every unrelated entry. It opened a kept section as a detached current-loop copy, transposed it and saved the copy without altering the kept section. It waited for individual preview and full 16-second arrangement playback completion, then exercised actual Studio and Library exports, save, reload and reopen. The original source and existing Library record survived. The workflow recorded no visible alerts or console errors. The isolated browser profile left the project owner's stored material untouched.

| Actual download | Studio arrangement | Library arrangement |
| --- | ---: | ---: |
| MIDI notes | 333 | 333 |
| MIDI file bytes | 3,503 | 3,503 |
| WAV frames at 48 kHz | 816,000 | 816,000 |
| WAV file bytes | 4,896,044 | 4,896,044 |

Parsed MIDI matched the stored layer, pitch, onset, duration, seven-bit velocity and named section/end markers. Both WAV downloads had the expected length and nonzero stereo 48 kHz, 24-bit PCM signal. The final Phase 06 Studio regression workflow also passed against footer `1.0.007`, including Keep & Vary, editing, undo and redo, real playback, storage and actual Studio and Library exports (131 and 259 MIDI events, 480,000 and 1,008,000 WAV frames respectively in that run).

### Playback and WAV comparison

The existing audio verification now includes real-time capture of a generated six-section sketch and a long Standard sketch export. Chrome captured the shared live renderer through Web Audio and compared it with decoded WAV output. All **15 live/WAV comparisons** passed, with 1,343 matched attacks, waveform correlation rounded to 1.0000000 across all fixtures and zero measured lag in frames. Existing monitoring, sample retry and session completion checks passed. Repeated WAV downloads at zero listening volume differed by at most 0.000000477 full scale. Both new deterministic audio fixtures were checked for byte-identical canonical documents and performed events following the final cadence guard correction.

| New test | Result |
| --- | ---: |
| Six-section Minimal sketch, two-bar Intense triplet chorus at 180 BPM | 539 matched attacks |
| Rendered frames | 816,000 (17.0 s including final release) |
| Render/encode wall time | 801 ms |
| Peak / RMS | 0.4855847 / 0.0782993 |
| Envelope error | 0.0000004 |
| Level difference | 0.0000043 dB |

The long Dark Eb-minor, 80 BPM, four-bar verse Standard sketch contains nine sections (36 bars). WAV export processed 859 attacks and 5,232,000 frames (109 seconds including the final release), producing 31,392,044 bytes in 7.696 seconds. A 25 ms timer continued running 307 times during export. Its stereo float audio buffer requires approximately 41.9 MB and the encoded PCM requires approximately 31.4 MB, before audio graph and encoding overhead. The existing twelve-section fixture processed 1,080 attacks and 3,302,508 frames in 5.719 seconds, with 228 timer updates. The render results describe the tested local browser and hardware. Offline rendering still requires memory for the entire arrangement and WAV data.

Docker client 29.10.2 was available, but `docker version` was denied access to `npipe:////./pipe/docker_engine`, including a check outside the sandbox. Image build verification remains blocked. No system permissions or security configuration were modified. No production deployment took place.

## Recommended listening scenarios

Subjective music listening capability was unavailable during implementation. The technical live audio captures were evaluated numerically. These scenarios are intended for the project owner's listening assessment using the evaluation build.

1. **Recognizable melody, developing chorus.** Generate a four-bar Bright G-major chorus at 120 BPM with medium density and flowing straight groove. Keep a promising opening melody. Create Standard, play the whole sketch and compare its Intro, Chorus, Bridge and Final Chorus. Evaluate the opening identity, the pre-chorus lead-in, the relative energy and the return after contrast.
2. **Bass-driven continuity and space.** Generate Dark Eb minor, four-bar verse around 95 BPM, medium syncopated swing and Call & response. Choose Progressive. Listen to Main Theme, Development, exposed Breakdown, Reprise and Outro. Assess whether the bass remains memorable, the supporting parts leave space and the final harmony resolves naturally. Keep bass and develop an unlocked section using Strong. Compare the alternatives through arrangement Undo/Redo.
3. **Rhythm and transition.** Generate Intense A minor at 145–180 BPM, four bars, syncopated straight or triplet groove. Create Minimal and listen for the retained rhythmic figure and the final chorus lift. Compare the source and outro, and listen for breaths and naturally sustained releases instead of an indiscriminate fill at each seam.
4. **Calm and sparse source.** Create Progressive from a two-bar bass-only or melody-only idea at 60–80 BPM with low density. Hear the primary gesture, the spaces in the breakdown, and the reprise. Confirm whether the gentle source character persists as energy changes. Try a short manually edited phrase as the source and save the favored sketch to the Library.
5. **Production handoff.** Open a kept section as a copy, adjust the copy and Add it if useful. Keep an unmodified section, Develop another, save and reopen the arrangement. Export both formats and import MIDI into the preferred DAW to inspect layer separation, section markers, timing and editability. Compare WAV to continuous browser playback.

## Limitations and next step

The source-based engine uses local heuristics for motif ranking, harmonic color, energy, transitions and phrase transformation. The reference-bar retention is deliberate and can produce sections that sound too similar to a listener. Length remains two or four bars per entry and meter remains 4/4. The templates preserve the original source's role and length even when its energy is unusual for that role. A sparse or rhythm-only source can constrain the scope of harmonic development. Exact kept and original legacy material may contain deliberate dissonance or older boundary spill, which is preserved. Manual section rearrangement and edits can change the relationships created by the original template. A developed section uses its current neighboring material.

Reproducing a sketch requires its actual source canonical document and the matching engine inputs, including the structure and seed. Undo/redo remains session-local. Saving commits the selected versions. Local storage quotas and offline WAV memory constrain very long sketches and large libraries. Other browsers, audio devices and DAW imports remain unverified. Phase 06 and Phase 07 subjective listening remain unresolved. Prior legacy losses cannot be recovered. The earlier dependency findings, Dropbox maintenance concerns and missing original assessment remain separate, and Docker image verification and live production state remain unverified.

The recommended next step is practical evaluation of both the Phase 06 hook behavior and Phase 07 multi-section development. Use the resulting listening feedback to identify changes to energy, variation strength, section length or transitions. Subject to separate authorization, Phase 08 – Musical Input & AI Workflow should prioritize lossless MIDI import and chord progression input into the established canonical representation, carrying imported motifs, expressive timing, source provenance and section boundaries through the same Keep, Vary and Develop workflow. Evaluate imported and exported MIDI in actual DAWs and assess optional AI-oriented handoffs while retaining browser-local musical generation and editing.
