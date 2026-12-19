# Phase 03 – Modern Tonal Integration

- **Date** 2026-12-19
- **Baseline** `266b8f1`, Phase 02, approved by the user after practical playback and WAV listening.
- **Status** Implemented for local evaluation. Generation engine 3.0.0, musical document schema 2.

## Scope and implementation

Phase 03 deepens harmonic generation within the existing Studio workflow. The [product vision](../PRODUCT_VISION.md), [architecture](../ARCHITECTURE.md) and [ADR 0004](../decisions/0004-shared-harmony-and-voice-leading.md) describe the architectural decisions. The original evolution assessment remains unavailable and its absence is recorded in the [historical reference](../assessments/evolution-assessment-2026-12-19.md).

### Dependency review

The previous manifest requested Tonal ^6.4.2 and the lockfile resolved 6.4.3. On 19 December 2026, the npm registry reported **6.20.0** as the latest stable release, published on 18 December. The release includes whole-voice distance and path search, key-aware chord analysis, chord classification and expanded voicing utilities. These capabilities support the authorized harmonic improvements. The updated manifest pins 6.20.0 and the lockfile changes only the Tonal family.

The project is maintained upstream with MIT licensing. The updated graph contains 32 Tonal packages, including the umbrella package, up from 29. All are MIT licensed and the newly added direct modules are Tonal chart, pattern and time. The release has TypeScript declarations, CommonJS, ESM and browser entry points. Production dependency audit returned zero known vulnerabilities across 49 packages, compared with zero across 46 before the upgrade. The full audit still reports 10 development dependency findings, including the existing [critical Vite advisory](https://github.com/advisories/GHSA-p4f5-76q4-ffq7). Vite remediation remains separate maintenance work and local development stays on loopback.

Sources for the review include the [npm release metadata](https://registry.npmjs.org/tonal/6.20.0), [upstream changelog](https://github.com/tonaljs/tonal/blob/main/packages/tonal/CHANGELOG.md), [key documentation](https://tonaljs.github.io/tonal/docs/harmony/keys/), [mode documentation](https://tonaljs.github.io/tonal/docs/harmony/modes/), [chord documentation](https://tonaljs.github.io/tonal/docs/groups/chords/) and [voice-leading documentation](https://tonaljs.github.io/tonal/docs/voicings/leading/).

| Capability | Adoption |
| --- | --- |
| Chord identity, extensions, inversions and pitch classes | `Chord.get`, `Chord.transpose`, `Note` and `Interval` supply chord formulas, names, precise pitches and intervals. |
| Major/minor harmony, modes and Roman numerals | `Key.majorKey`, `Key.minorKey`, and `Mode.triads`, `Mode.seventhChords`, `Mode.notes` supply diatonic degrees and parallel-mode chords. `Key.analyzeChord` supplies contextual function for bass decisions. LoopForge selects the musically appropriate sequence. |
| Voice leading | `VoiceLeading.path` searches complete voiced candidates with costs and leap preferences, accounting for three-, four- and five-tone harmonies and the loop seam. LoopForge constructs complete candidates with musical spacing and register costs. |
| Tension and resolution | Tonal's chord-scale and classification capabilities were evaluated. LoopForge uses the canonical intended tones, local altered scale and actual rhythmic windows to choose and resolve short melodic tensions and bass approaches. |
| Key detection and broader substitution | Tonal provides key detection and substitution tools. The selected key already supplies the tonal center. Specific substitutions are admitted by the progression's context and mood. |

Production build verification below demonstrates browser integration. The JavaScript bundle is 406.45 kB compared with 370.60 kB in Phase 02, an increase of 35.85 kB. The build remains local and browser-based.

### Musical behavior

- **Progression** – [harmony.ts](../../src/music/harmony.ts) derives a shared tonal context and selects weighted degree motion, repetition and phrase endings. Major and minor have different transition weights. Modal interchange can add the minor subdominant, flat VII or VI in major, and Dorian IV, Phrygian flat II or harmonic-minor dominant in minor. Lydian II is available as a bright inflection. Eligible major/minor chords may receive added ninths, suspensions, sixths, sevenths or selected ninths. Color is limited within a phrase and repeated chord identities remain recognizable.
- **Voicing and bass intent** – Intended bass notes are selected in the bass register, with occasional inversions and compatible tonic pedals. Candidate chord voices contain the intended pitch classes, ordered from low to high, with spacing and clearance costs. Tonal's weighted path search considers successive chords and the return to the opening voicing. Seeded variation balances natural movement with register, spacing and chord character. Individual chord voices receive small velocity differences. Chorus retriggers and bridge anticipations keep their explicit spans and timing.
- **Melody** – [partHarmony.ts](../../src/music/partHarmony.ts) chooses absolute MIDI pitches against the current chord and local scale. Strong beats and first attacks favor chord tones. Short non-chord notes are admitted with an available stepwise resolution, including passing/neighbor tones, selected anticipations and prepared suspensions. Motif contour, sequence style, evolution and register guide pitch selection. Contour turns back toward a comfortable range rather than repeatedly driving the part into its extremes.
- **Bass** – Intended bass anchors the first attack in a span or bar. Rhythmically recurring support patterns select root, third, fifth, intended inversion and octave, with smooth movement and approaches toward the next bass. Intense can use a short chromatic approach. Pedals and softer moods favor repetition. Register and spacing help avoid collision with the chord voices.
- **Layer relationships** – [generator.ts](../../src/music/generator.ts) plans rhythmic trigger windows before pitch selection, so each melody and bass choice can see the next attack and harmonic change. Common tones can sustain through changes, and incompatible holds release at the new span. Register, chord tones, local scale and bass intent connect the layers. Drum generation and playback/export use the established Phase 01–02 paths.

### Mood decisions

| Mood | Harmonic and performance preferences |
| --- | --- |
| Balanced | Varied functional motion, moderate color and melodic tension. |
| Dark | Minor-centered openings or darker parallel colors, more borrowed harmony and lower melodic center. |
| Bright | Tonic or relative-major emphasis, more suspended/added-tone colors, brighter register and articulation. |
| Sparse | Higher repeated-degree probability, simpler chord colors, restrained dynamics and more repeated bass anchors. |
| Intense | Stronger dominant motion and cadential emphasis, higher dynamics, broader contour and occasional chromatic bass approaches. |
| Calm | Gentle motion, frequent stable added tones and sevenths, smooth inversion choices and quieter dynamics. |

The UI continues to present Major and Minor with the six existing moods. Modal colors are part of the internal phrase decisions. Chord summaries now display conventional lead-sheet names, including slash bass where applicable.

### Identity and compatibility

The same schema 2 document stores the intended harmony and independent performed notes. Existing saved events, edits, timing, dynamics, backups and arrangement records remain valid. Transposition also transposes modern lead-sheet symbols. Layer rerolls preserve other layers and the currently accepted tonal context. Chord reroll changes voicing and dynamics within the existing harmonic plan, avoiding an unexpected substitution that conflicts with a retained melody or bass. Melody and bass rerolls follow stored intended chord tones and bass metadata. Older seed and revision records survive new layer regeneration, and legacy loops without metadata receive a stable seed from the loop ID. New generation uses engine 3.0.0.

## Verification

`npm test` passed **42/42 tests** on the repository-supported Node 22.24.0 runtime. The 37 previous regressions remain, including the exact timing, velocity and drum checks in the versioned G-major swing fixture. Its expected pitches and chord identity now describe generation engine 3. New tests cover full chord identity, spacing, cyclic voice leading, melody tension/resolution, bass intent, mood diversity, chord reroll, legacy revision metadata, lead-sheet transposition and serialization. Existing editor, history, persistence, library, backup, MIDI and audio unit tests passed.

The [harmonic regression matrix](../../tests/harmony.test.ts) generated 144 loops covering all 12 keys, both scales, all moods, both lengths, three tempos (60, 110 and 180 BPM), three densities, four registers, section profiles and all grooves. A second 144-loop test compared mood diversity using common seeds. The earlier 210-configuration rhythm and boundary regression continues to exercise all sections, styles and groove choices.

| Measure | Observed |
| --- | --- |
| Chord identity | All intended pitch-class sets matched the lead-sheet chord and performed notes. All tested voicings ordered ascending pitches above their intended bass. |
| Whole-phrase voice leading | 528 cyclic transitions averaged 2.67 semitones of total movement against 3.43 for the same chord colors placed in a fixed octave. 986 of 995 common tones retained the same MIDI pitch. |
| Melody | 685/697 structurally accented notes were chord tones. All 497 measured non-chord transitions resolved within two semitones to a chord tone at the next attack. 3,729/3,730 melodic moves were at most a fifth. 3,823/3,874 melody notes were above the chord voices. |
| Bass | 524/524 first attacks in harmonic spans matched intended bass, 1,389/3,057 notes were non-root, and 3,054/3,057 lay below the chord voices. |
| Vocabulary | 576 spans across 144 mood/seed fixtures included 179 extended and 397 three-tone chords, 98 bass inversions, 66 shared-bass transitions across different roots and 38 altered-scale chords. |
| Mood variety | Each mood generated 19–23 different root sequences in 24 seeds. Sparse generated 5 extensions across 96 spans and Calm generated 47. |

Separate deterministic diagnostics examined 1,152 harmony loops across keys, moods, lengths, registers and sections. They observed 3,916 cyclic transitions, averaging 3.015 semitones against 3.698 in the fixed-octave reference. Common pitch retention was 98.90%, and all 288 sampled chord rerolls changed voicings. The harmony-only diagnostic took about 1.4 ms per loop on this machine. A 576-loop melody/bass diagnostic found 2,676/2,738 structural melody chord tones, 1,587/1,587 short tensions resolved stepwise, and 1,949/1,949 first bass anchors matched the intended pitch. These are engineering measurements and do not establish creative preference.

**Production build** passed on Node 22.24.0 with TypeScript and Vite 5.4.21. The existing Browserslist data warning remains. The [production build](../../dist/index.html) is available through `npm run preview`.

**Built application** passed an isolated headless Chrome smoke test. An Eb minor Dark two-bar loop at 160 BPM generated recognizable chord names and editable notes. Melody, chord and bass rerolls retained the other parts. Undo, redo, transpose, save, add, playback, restart and stop worked. The actual Studio MIDI download contained 42 notes on four tracks at 160 BPM (560 bytes). Its WAV contained 144,000 stereo PCM frames (864,044 bytes). Muting drums and setting listening volume to zero left WAV samples within four 24-bit steps of the initial render. A Bright G-major four-bar section at 96 BPM joined the first in Studio and Library. Arrangement playback worked and the MIDI download contained 214 notes on four tracks with both tempos (2,236 bytes). The arrangement WAV contained 672,000 frames (4,032,044 bytes). A reload preserved the complete draft and Library. No uncaught exceptions, console errors or visible alerts remained.

### Shared audio regression

The existing `npm run test:audio` Chrome comparison suite passed with the new generated events. Nine real-time captures compared against decoded 48 kHz WAV files covered all individual layers, combined straight/swing/triplet loops, overlapping unisons, a two-tempo arrangement and peak protection. All 460 attacks matched expected frames and all exported lengths were correct. Waveform correlation rounded to 1.0000000 in both channels for every case. The largest level error was 0.0000384 dB, frequency-band error 0.0000004 dB, normalized envelope error 0.0000023, with zero measured lag and no clipped peaks or unexpected gaps. Separate layer renders summed to the combined mix within the existing tolerance.

| Case | Events | WAV frames | Peak | Render ms |
| --- | ---: | ---: | ---: | ---: |
| Drums only | 30 | 139636 | 0.45750 | 16 |
| Chords only | 7 | 139636 | 0.13656 | 17 |
| Melody only | 10 | 139636 | 0.08659 | 17 |
| Bass only | 10 | 139636 | 0.10785 | 22 |
| All, straight | 57 | 139636 | 0.47967 | 52 |
| Swing with overlapping notes | 59 | 168175 | 0.46863 | 68 |
| Four-bar triplets | 135 | 264828 | 0.54547 | 200 |
| Arrangement, 165 to 83 BPM | 115 | 465227 | 0.47967 | 104 |
| Peak protection stress | 37 | 128000 | 0.89 | 39 |

Two repeated WAV exports at zero monitor volume differed by at most 0.000000477 full scale (four 24-bit steps). A 12-section export with 1,158 events produced 3,302,508 frames in 6.18 seconds while a 25 ms timer ran 247 times. Monitoring silence, injected sample failure and retry, pending cancellation, restarts and natural completion all passed. See the [Phase 02 report](phase-02-playback-and-export.md) for the comparison methodology and limits.

**Docker** client was available. Both the daemon query and an attempted local runtime build failed with permission denied on `npipe:////./pipe/docker_engine`, including the escalated build attempt. Docker image verification remains pending.

## Remaining evaluation

Subjective listening capability was unavailable in this environment. The automated observations test coherence and performed signal integrity. Human listening and DAW evaluation are still required to assess musical inspiration, phrasing, sound balance and how easily a promising idea can be developed. Melody and bass share harmonic intent and register roles. Exact concurrent counterpoint rules, long-term motif identity and cross-section musical development remain future work.

Recommended practical listening scenarios in Studio:

- Generate several four-bar Balanced major ideas at medium density. Listen through the loop seam, then isolate chords and check how individual voices move. Try chord reroll and listen again with the original melody and bass.
- Compare Dark minor and Bright major at the same tempo and density, for example Eb minor and G major at 100 BPM. Listen for contrasting harmonic colors, melody register and cadence.
- Try Calm or Sparse at 60–80 BPM with low density and legato or flowing style. Listen for breathing room, suspended/added tones, repeated bass intent and melodic passing notes.
- Try Intense at 150–175 BPM with high density, syncopated style, a two-bar phrase and a bridge. Check harmonic anticipation, short approaches and how the layers interact. Compare four-bar and two-bar interpretations.
- Keep a promising loop, reroll melody and bass independently, undo and redo, transpose, and compare combined live playback with looping WAV and editable MIDI. Assemble two ideas with different tempos and export the Library arrangement.

The next recommended development phase is Phase 04 – Keep & Vary after the user's evaluation and separate authorization. No production deployment took place.
