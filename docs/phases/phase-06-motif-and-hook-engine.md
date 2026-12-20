# Phase 06 – Motif & Hook Engine

- **Date** 2026-12-20
- **Baseline** `4d80bce`, Phase 05 – Groove Intelligence.
- **Application** Footer `1.0.006`, generation and variation engines 6.0.0, musical document schema 2.

## Objective and authorized scope

Develop recognizable musical gestures that can recur across bars, respond to harmony and groove, and remain related during creative variation. Melody, bass and rhythmic interaction can each establish a hook. The existing two- and four-bar Studio workflows provide the controls. The engine is browser-local and retains the established canonical musical document.

See [ADR 0007](../decisions/0007-motif-and-hook-development.md), [Architecture](../ARCHITECTURE.md) and the [Phase 05 record](phase-05-groove-intelligence.md).

## Musical implementation

- **Hook planning and phrase development.** [hook.ts](../../src/music/hook.ts) uses a separate seeded stream to choose a focal role, a short melodic contour cell, a bass interval figure and a characteristic accent. The existing sequence generator provides triggers, holds and rests. The hook plan retains opening material in subsequent bars, allowing different endings according to the selected evolution. A four-bar idea can return to its opening statement in bar three. Static favors recurrence, Subtle variation admits a small ending, Developing develops the latter part of the phrase, and Call & response retains a recognizable opening before contrasting material.
- **Harmonic adaptation.** [generator.ts](../../src/music/generator.ts) uses the actual opening notes to target recurring intervals around a new harmonic anchor. [partHarmony.ts](../../src/music/partHarmony.ts) scores those targets within its eligible chord or passing tones, preserves intended first bass attacks and considers register, voice spacing and tension resolution. The result can transpose or reshape a gesture as harmony changes. Bass-driven ideas favor a short repeating interval figure.
- **Musical roles and space.** Selected supporting gestures are omitted or shortened when they compete with an anchor. Low density retains its trigger patterns. A supporting line can lighten its accent and release against an actual retained bass or percussion gesture. A seeded plan keeps the underlying bass stream independent of the layer selection. Performance focus can follow the available audible parts, including single-layer generation. Explicit chord and percussion rerolls also use the retained musical context through shared groove development. All unrelated layers remain exact.
- **Shared identity.** [motif.ts](../../src/music/motif.ts) derives a transient per-bar description from the canonical events. Relative intervals, contour, nominal rhythmic relationships, performed positions, register, gates, rests, articulation, relative accents, syncopation, root intervals and tension/resolution relationships characterize pitched material and chord gestures. The shared groove description supplies the percussion foundation and bass/kick relationships. Contextual recurrence and gesture characteristics rank primary and supporting motif references. A structural motif signature is independent of absolute transposition and expressive touch, and a separate fingerprint identifies the actual revision.
- **Groove intelligence.** [groovePerformance.ts](../../src/music/groovePerformance.ts) retains the Phase 05 timing, accent and inter-layer coordination stage. The new planned focal gesture contributes to its expressive emphasis, and chord responses account for a bass-driven focus when selecting available space. Actual performed timing, dynamics, duration and pitch stay in the canonical events. Groove mapping and performance offsets remain explicit.

Mood supplies compositional weights, along with the existing sequence and section settings. Bright favors melodic focus, Dark bass figures, Intense rhythmic energy, Balanced a broad mix, Sparse space and concise gestures, and Calm gentle melodic repetition. All six can generate a variety of focal roles.

### Keep & Vary

| Strength | Musical development |
| --- | --- |
| Subtle | Retains the accepted pitched events, harmonic plan and nominal attacks. Shared pocket interpretation, bounded rank-preserving dynamic scaling and small safe gate changes develop the touch. Accent hierarchy and deliberate gaps are maintained across repeated interpretations. |
| Moderate | Develops weak response attacks and phrase endings with the existing constrained harmonic-color changes. Bass remains close to its original figure, with local ending development. |
| Strong | Builds melodic responses from retained calls, changes the position or rhythmic scale of answering material, projects bass response pitches from actual riff intervals and adapts them to the new harmony. Strategic omissions and accompaniment/drum changes create contrasting energy within the source phrase framework. |

Explicitly kept layers are returned unchanged in all three strengths. Preserved bass and salient rhythmic anchors can guide unlocked responses toward available musical gaps. Harmonic changes must remain compatible with kept notes. Where an authored or legacy phrase has irregular timing, polyphony or boundary spill, the engine uses conservative development. Variation records the actual parent fingerprint, seed, strength, kept layers, engine version and motif signature. Existing history, draft, Library, backup, editing, playback and output paths continue to use full canonical documents.

### Examples from deterministic generation

The following are actual nominal beat positions and pitches from generated fixtures. All use default settings except those specified. The examples describe musical structure and can be recreated through the seeded generation API.

| Setting and seed | Opening and development |
| --- | --- |
| Bright, G major, 120 BPM, four-bar chorus, 8-step medium flowing straight, Subtle variation, seed 32 | Melody focus over D – G/D – D – G. Bars 1 and 3 repeat F#5, F#5, F#5, G5, F#5, E5, F#5 at beats 0, 0.5, 1, 1.5, 2, 2.5, 3.5. Bar 2 projects the rhythm onto B5/G5, while bar 4 adds a pickup at beat 3 and ends on B5. Melody has 29 attacks, bass 17. |
| Dark, Eb minor, 95 BPM, four-bar verse, 8-step medium syncopated swing, Call & response, seed 25 | Bass focus over Ebm7 – Db – Ebm7 – Gb. Bars 1 and 3 use Eb2, Gb2, Bb2, Eb2, Eb2 at beats 0, 0.5, 1.5, 2, 2.5. Bar 2 answers with Db2, F2, Ab2, Db2 and omits the final attack. Bar 4 reinterprets the figure over Gb. Bass has 19 attacks, melody 14. |
| Intense, A minor, 145 BPM, four-bar verse, 16-step medium syncopated straight, Developing, seed 106 | Rhythmic focus over Am – Em – Am – Em. Kick attacks recur at 0, 0.75, 1, 2 and 3, with the final kick varying among 3.25, 3.5 and 3.75. Snare retains beats 1 and 3 with a quieter ghost at 1.75. Five of seven opening bass attacks share a nominal kick position. |

A transformation fixture uses Dark A minor at 100 BPM, four-bar verse, default sequence with pulsing style and Developing evolution, generation seed 62009 and variation seed 69260 with chords and drums kept. Its opening bass gesture is A2, E3, A2, A2, G2 at beats 0, 0.25, 0.5, 2.5, 3.5. Bar 2 projects the gesture onto F2, C3, F2, F2, F2. Moderate retains the rhythmic positions and changes the bar 2 ending to G2. Strong develops the opening melodic call C5, C5, D5, C5, C5, C5 into G4, G4, A4, G4, G4, G4. The response retains the characteristic repeated-note and stepwise relationships with a rhythmic scale close to 1.003.

For further sparse checks, 648 low-density ensemble loops generated across moods, grooves, two/four bars, pattern grids, styles, evolution and sections all had at least one note per pitched part per bar. One Calm C-minor two-bar outro used single C5 and C2 attacks per bar. All 432 solo generation cases contained valid nonempty pitched material, and the 216 solo bass cases retained the full ensemble's underlying pitch/nominal position/ID sequence exactly.

## Baseline and musical diagnostics

The Phase 05 suite passed 57/57 before implementation on Node 22.24.0. The isolated production Chrome workflow also passed against footer `1.0.005`, including real playback, editing, stored arrangements and MIDI/WAV exports. This provided a verified starting point for the new engine.

The [motif diagnostics](../../tests/motif.test.ts) capture a representative matrix of 144 seeded ideas spanning all keys, both scales, six moods, both lengths, three tempo points, straight/swing/triplet, all density levels, sequence styles, both pattern lengths, evolution modes, registers and sections. Each idea receives three independently seeded variations. A separate set follows 24 representative ideas across 12 successive Subtle revisions. The same source settings and seeds were measured on the Phase 05 implementation before source changes.

Opening gestures compare up to four notes with subsequent bars using nominal inter-onset intervals (within 1/12 beat), pitch interval distance (within two semitones), contour direction and the direction of accent changes. The joint measure requires both pitch and rhythm to match. A recurring gesture has at least two-thirds joint interval similarity in a later bar. Counts exclude ideas with fewer than two opening notes. The measurements describe structural recurrence, allowing absolute register and expressive performance to change.

| Generation measure | Phase 05 | Phase 06 |
| --- | ---: | ---: |
| Melody interval similarity | 58.4% | 85.5% |
| Melody contour direction | 42.1% | 69.6% |
| Melody rhythmic relationship | 69.6% | 93.0% |
| Melody joint pitch/rhythm | 40.5% | 82.2% |
| Melody accent direction | 79.8% | 93.9% |
| Bass interval similarity | 34.3% | 76.5% |
| Bass contour direction | 37.2% | 79.0% |
| Bass rhythmic relationship | 67.9% | 95.8% |
| Bass joint pitch/rhythm | 23.6% | 75.7% |
| Bass accent direction | 79.8% | 93.9% |
| Recurring melody gestures | 67/141 | 125/141 |
| Recurring bass gestures | 34/140 | 112/140 |
| Recurring melody with contrasting final signature | 67 | 118 |
| Recurring bass with contrasting final signature | 29 | 91 |
| Drum nominal onset similarity | 93.8% | 94.8% |
| Chord nominal onset similarity | 83.4% | 83.5% |
| Unique combined opening signatures per mood | 24/24 | 24/24 |
| Unique opening signatures among 12 seeds with identical settings per mood | 12/12 | 12/12 |

The generated gestures show stronger recurrence. The actual performed material was ranked as melody-led in 65 ideas, bass-led in 52, drum-led in 25 and chord-led in two. The count represents the derived identity's heuristic ranking. Distinct opening signatures and contrasting endings demonstrate continued diversity within the measured configurations.

| Ensemble measure | Phase 05 | Phase 06 |
| --- | ---: | ---: |
| Bass attacks paired with kick (within 25 ms) | 42.0% | 44.2% |
| Melody attacks sharing a nominal onset with bass | 52.2% | 49.1% |
| Average melody attacks per bar | 6.52 | 6.05 |
| Average bass attacks per bar | 5.50 | 5.26 |
| Intended bass anchors | 485/485 | 485/485 |
| Stepwise melodic tension resolutions | 283/283 | 265/265 |

Musical space increased slightly while selected bass/kick reinforcement improved. The measured intervals, accents and recurrence provide evidence of the engine's behavior. Subjective memorability, expression and musical usefulness require listening evaluation.

### Variation diagnostics

Structural distance is the mean of the fractions of source note IDs without an exact matching pitch and without an exact matching nominal position. Regenerated response events contribute to distance even if their relationships are recognizable. Contour, interval and rhythm similarity among retained neighboring IDs measure a different characteristic.

| Structural distance | Phase 05 melody / bass | Phase 06 melody / bass |
| --- | ---: | ---: |
| Subtle | 0.000 / 0.006 | 0.000 / 0.000 |
| Moderate | 0.076 / 0.121 | 0.080 / 0.042 |
| Strong | 0.504 / 0.255 | 0.517 / 0.197 |

| Phase 06 identity measure | Subtle (melody / bass) | Moderate (melody / bass) | Strong (melody / bass) |
| --- | ---: | ---: | ---: |
| Source note retention | 100 / 100% | 100 / 100% | 49.2 / 89.8% |
| Exact pitch retention | 100 / 100% | 91.5 / 92.1% | 47.3 / 71.6% |
| Nominal position retention | 100 / 100% | 92.6 / 99.5% | 49.2 / 89.1% |
| Relative contour among retained pairs | 100 / 100% | 90.6 / 93.5% | 97.4 / 88.0% |
| Rhythmic identity among retained pairs | 100 / 100% | 84.3 / 99.0% | 100 / 98.8% |
| Accent direction among retained pairs | 100 / 100% | 90.8 / 90.5% | 99.6 / 89.0% |

Across all 24 ideas and 12 successive Subtle revisions, both pitched layers retained 100% of source note IDs, pitches, nominal positions, interval relationships, contour, rhythmic identity and accent direction. The Phase 05 repeated sample had 99.8% exact melody pitch, 98.2% exact bass pitch and accent direction retention of 91.5% and 90.4%. Every Subtle revision in the new matrix also retained its structural motif signature. A separate edited and legacy fixture preserves authored dissonance, spaces, overlap and spill during repeated Subtle development.

The motif matrix preserved 485/485 intended bass anchors for each strength. All measured melodic tensions resolved stepwise (265/265 Subtle, 239/239 Moderate, 243/243 Strong). An independent regression matrix measured 214 Strong transformed response phrases, with 772/966 contour comparisons and 966/966 scaled rhythmic intervals matching their calls. The Phase 05 groove matrix retains all 2,122 integer kick/snare attacks for each strength. Its nominal rhythmic foundation changed in 0/144 Subtle, 142/144 Moderate and 144/144 Strong variations. Exact Keep, deterministic rerolls and actual complementary response to kept bass and percussion are exercised by the regression suite.

The separate groove matrix measured an increase in paired bass attacks from 979/2,394 to 984/2,305, and an increase in slots with neither bass nor melody sounding from 9,942/20,736 to 10,315/20,736. Kick attacks under a sustained bass note decreased from 91 to 75, with the same 1,895 kicks. Mean drum accent range remained 0.194 and the maximum small drum expressive offset remained 28 ms. These changes illustrate the new balance of attack pairing, sustain and space.

## Regression and production build verification

- The complete final suite passed **63/63 tests** on the supported Node 22.24.0 runtime. The six [motif tests](../../tests/motif.test.ts) add measured recurrence, diversity, actual focal roles, transformations, transposition and expressive invariance, repeated Subtle identity, complementary kept-layer responses and legacy/edited event checks. The versioned G-major swing fixture now records engine 6.0.0 pitch, timing, dynamics, gate and bar-recurrence expectations. Prior harmonic, groove, exact Keep, reroll, editing, history, Library, serialization, backup, MIDI and audio assertions continue to pass.
- An additional 240-seed stress run generated 240 ideas, 720 variations using different Keep combinations and 240 explicit rerolls. All 1,200 canonical documents (133,363 events) passed bounds, positive gate, MIDI range, unique identity, timing provenance, monophonic overlap, exact unchanged layer and JSON document round-trip checks. The original generation subset retained 907/907 intended bass anchors and resolved 440/440 melodic tensions.
- TypeScript and the final Vite 5.4.21 production build passed on Node 22.24.0. The bundle is 451.54 kB (144.14 kB gzip). The existing Browserslist data warning remains. The fresh output is in [dist](../../dist/) for `npm run preview`.
- Docker client 29.10.2 is available. `docker version` was attempted in the normal and escalated environments. Both reported permission denied on `npipe:////./pipe/docker_engine`. A local image build remains blocked by engine access. No system permissions or security configuration changed.

### Shared live audio and WAV verification

The final [Chrome audio regression](../../tests/audio/verify.js) passed all 14 live/WAV comparisons with 804 matched scheduled attacks, waveform correlation rounded to 1.0000000 and zero measured lag in every case. The tests compared each layer from the same ensemble and their combined rendered output, including the variations below. The maximum measured level difference was 0.000005 dB, maximum band difference was 0.0000005 dB and maximum normalized envelope error was 0.0000017. Loop lengths, peak protection, overlapping notes, monitoring and layer selection, sample retry, cancellation, restart and natural completion checks passed.

| Audio case | Attacks | WAV frames at 48 kHz | Peak |
| --- | ---: | ---: | ---: |
| Subtle, melody/drums kept | 53 | 139,636 | 0.37943 |
| Moderate from Subtle, melody/drums kept | 54 | 139,636 | 0.37980 |
| Strong, four-bar triplets | 129 | 264,828 | 0.41036 |
| Relaxed swing, 60 BPM | 37 | 384,000 | 0.34562 |
| Driving triplets, 180 BPM, bass kept | 102 | 128,000 | 0.47440 |

Repeated WAV exports at zero monitoring volume differed by at most 0.000000477 full scale (four 24-bit steps). A twelve-section render with 1,080 events produced 3,302,508 frames in 6.29 seconds, with a 25 ms timer running 251 times during export.

### Production browser workflow

An isolated Chrome 159.0.8154.108 profile verified the footer `1.0.006` directly in the production build. It generated a new idea, performed four successive Subtle variations with exact nominal melodic structure and kept bass/drums, then returned to the original using Undo. It exercised all three variation strengths during playback, Hear, all-kept Vary, independent drum reroll with exact unrelated layers, transpose, actual piano-roll note insertion and undo, save/add, Library, actual MIDI/WAV exports, reload, reopening the original idea and fresh Intense triplet and bass-only generation. The original saved idea and Library records survived the workflow. No visible alerts, uncaught exceptions or console errors occurred.

| Download | Studio | Library arrangement |
| --- | ---: | ---: |
| MIDI notes | 143 | 287 |
| MIDI bytes | 1,541 | 2,932 |
| WAV frames at 48 kHz | 480,000 | 1,008,000 |
| WAV bytes | 2,880,044 | 6,048,044 |

Parsed MIDI events matched the stored pitches, onsets, gates and seven-bit velocities. Both WAV downloads had the expected length and nonzero signal in stereo 48 kHz 24-bit PCM. The isolated browser profile left the project owner's stored material untouched.

## Listening scenarios for project owner evaluation

Subjective listening capability was unavailable during implementation. The following settings emphasize observable differences through the existing Studio controls.

1. **Melodic hook and natural phrase ending.** Generate Bright G major, four bars, chorus, around 120 BPM with medium density, flowing style and Subtle variation evolution. Listen for an opening gesture that returns in bar three and an answer or ending in bars two and four. Try a few Generate operations and keep a promising melody. Compare Moderate and Strong from the same source using Undo. Listen for enough recognizable material to preserve the original identity as the bass and accompaniment shift.
2. **Bass-driven hook and complementary response.** Generate four-bar Dark Eb minor, around 95 BPM, medium density, syncopated swing and Call & response. Hear bass and drums first, then include the other parts. Keep bass and vary melody and chords, or explicitly reroll melody. Listen for a complementary response and compare the preserved riff against the altered accompaniment. Save a favored interpretation to the arrangement.
3. **Rhythmic hook and space.** Try Intense A minor at 145–180 BPM, medium density, syncopated straight or triplet groove, Developing evolution. Compare Strong and Moderate and listen to the interplay between bass and kicks and the changing ending. Then try Sparse or Calm at 60–80 BPM, low density, two bars, flowing or legato. Listen for memorable short gestures and silence. Apply Subtle several times to a good opening idea and assess whether the touch remains recognizable.
4. **Related sketches.** Keep a defining layer, save the original and a stronger related interpretation to the arrangement, preview the transition, then export MIDI and WAV. Evaluate whether the two ideas offer useful material for developing different song sections.

## Limitations and next step

The hook planner and derived motif ranking use local musical heuristics. The strongest recurring gesture may be simple, and a high recurrence score alone cannot establish subjective memorability. Harmonic and register constraints can limit radical transformations. Sparse and single-layer ideas may consist of only one note per bar, and authored polyphony or irregular legacy material can reduce the available development options. Automatic multi-section development and longer arrangements with shared motifs remain Phase 07. The identity description is derived per loop, while selected ideas persist as their complete performed documents. Undo/redo remains session-local.

Other browsers, hardware audio devices, DAW imports and subjective quality remain to be evaluated. Prior legacy losses cannot be reconstructed, and the practical audio memory, sample, scheduling and MIDI precision limitations remain. The earlier development-dependency findings and Dropbox maintenance concerns remain separate. Docker image verification is blocked by local engine permission. No production deployment took place.

After the owner's practical evaluation, the recommended next development task is Phase 07 – Song Sketch Engine, subject to separate authorization. Carry a chosen motif and its groove into related song sections with deliberate energy, contrast and transitions, preserving the existing selected versions and the rapid exploratory workflow.
