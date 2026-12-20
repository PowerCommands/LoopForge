# Phase 04 – Keep & Vary

- **Date** 2026-12-19
- **Baseline** `c2f7821`, Phase 03 – Modern Tonal Integration
- **Status** Implemented for local evaluation. Variation engine 4.0.0, original generation engine 3.0.0, musical document schema 2.

## Objective and implementation

Develop a promising idea through controlled variation, with explicit preservation of accepted musical performances. The existing Studio, musical document, generator, harmonic context, history, Library and renderers are the foundation. No additional application dependencies were required. See [ADR 0005](../decisions/0005-musical-identity-and-variation.md) and [Architecture](../ARCHITECTURE.md).

### Studio workflow

Generate a loop, listen, and select Keep beside any combination of chords, melody, bass and drums in the Layers card. Hear controls monitoring independently. Choose Subtle, Moderate or Strong and press Vary. The action develops the current loop, uses the current tempo and musical settings, and respects the listening selection. While a Studio loop is playing, variation and same-context undo/redo restart it for rapid comparison. Existing autoplay controls also apply.

Each accepted variation enters the same immutable history as editing and layer regeneration. Undo and redo return to their exact snapshots; saving or adding the current loop uses the existing arrangement and Library workflow. Newly generated or opened ideas start with fresh Keep selections. The strength and Keep choices in the current Studio draft survive reload and backup. Vary is disabled when every populated layer is kept, and a no-change outcome provides feedback. Generate and explicit layer rerolls keep their separate behavior.

### Musical identity and lineage

[motif.ts](../../src/music/motif.ts) derives a temporary identity description from the accepted canonical notes. It records relative melodic and bass intervals, contour, nominal and performed onsets, gate lengths, accents and register for each bar. Harmonic identity includes relative root, quality, intervals, function, bass intent and timing. Drum events describe instrument, timing and accents. The motif signature describes relative pitch and timing of opening material, with bass or harmony and drums as alternatives if melody is absent. A stable 64-bit content fingerprint includes the actual musical document and revision context, including edits, so it remains stable across serialization and changes with the musical content.

Variation adds optional generation provenance containing parent loop ID, parent revision fingerprint, variation seed, strength, preserved layers, motif ID and variation engine version. The deterministic child ID depends on the parent and requested variation. Identical parent content, seed, strength and Keep selections reproduce the same document. New generation still uses the established engine and seed. Independent rerolls retain earlier variation provenance while advancing their existing layer revisions. The motif signature may evolve as the accepted opening material changes. Full historical traversal requires the saved parent snapshots. The schema 2 document, draft, Library and backups remain compatible with existing records and preserve the performed events directly.

### Variation algorithms

| Layer | Subtle | Moderate | Strong |
| --- | --- | --- | --- |
| Chords | Seeded alternative cyclic voicing and touch of individual voices, with existing harmonic intent | Selected changes of harmonic color and response articulation, with limited functional alternatives | Common-tone functional substitutions within the phrase, varied voicings and more active accompaniment attacks |
| Melody | Keep call and rhythmic identity, vary response touch and note gates | Develop alternative response endings, displace selected weak attacks with room in the existing rhythmic windows | Derive responses from calls using transposition, interval adaptation, rhythmic augmentation or diminution, and local harmonic resolution |
| Bass | Retain rhythmic anchors, adapt to intended bass and vary touch | Answer with a different support-tone pattern and align selected weak attacks with kicks | Leave rhythmic space in response bars and use wider support and octave movement, while retaining structural anchors |
| Drums | Preserve groove and vary accents, optionally add a quiet ghost hit | Modify final-bar articulation and selected bass-related kick support | Retain kick/snare foundation, vary hi-hat activity between call and response, and add bounded bass-related support and phrase-ending hits |

[variation.ts](../../src/music/variation.ts) shares Phase 03 Tonal-based harmony and voicing. Harmonic alternatives retain the opening root and functional relationships. Candidate chord colors and substitutions are tested against actual kept notes across their gates, including prior attacks sustaining into a span. Previously consonant kept pitches remain chord tones and a retained passing note requires compatible stepwise resolution. When bass is kept, compatible alternatives use its actual span anchor as bass intent. Joint candidates are rechecked after voicing and fallback. Melody follows actual chord tones from edited spans where sufficient performed pitches define the harmony, and otherwise uses stored intent. Bass and melody register costs and voicing safeguards retain clearance. Held notes release before an incompatible change in a newly developed regular phrase. Preserved layer records are passed through in full, including intentional legacy spill and unusual manually authored timing. Edited or irregular material can receive limited performance changes or retain its prior material when structural changes are inappropriate.

Repeated Strong responses derive from the retained call, and density changes use fixed subdivisions and bounded kick additions. This limits progressive thinning, compounding displacement and repeated rhythmic compression. Dynamics and articulation are bounded. Variation's local rules infer phrase roles from the two- or four-bar loop and use the accepted events as their immediate source.

## Verification

All 42 existing regressions passed on the pinned Node 22.24.0 runtime before implementation. The complete [test suite](../../tests/) now passes **51/51**, including new [variation diagnostics](../../tests/variation.test.ts) and draft, Library and backup round-trip tests. The Phase 03 deterministic fixture, voice-leading, harmonic generation, independent rerolls and prior playback, editing, export, persistence and recovery regressions remain active.

- Exact preservation and deterministic results were checked across all 16 Keep combinations, all three strengths and two representative loops (96 cases). Keeping every populated layer returns the original document.
- The main 144-loop matrix covers all keys, both scales, six moods, both lengths, tempos 60, 110 and 180 BPM, the three grooves and densities, all registers, sequence styles and section profiles. Each loop received each strength (432 variations). Boundary, gate, pitch, velocity, timing provenance, monophonic bass and serialization checks passed.
- A separate 108-case matrix kept melody, bass or melody/bass/drums together. It observed 149 changed harmonic spans with 907 retained consonant notes and 100 retained bass anchors. In an additional 144-loop matrix with melody, bass and drums kept together, all 432 variations preserved the three layers exactly and retained consonant notes, register clearance and harmonic pitch-class agreement.
- Twelve loops went through twelve mixed-strength variations with multiple locks; another twelve went through sixteen consecutive Strong variations keeping chords. Tests checked event validity, retained calls and bounded density. Separate motif diagnostics covered 144 loops with 30 successive Strong developments (4,320 operations) and observed no invalid gates, overlapping melody notes or boundary errors.
- Parent fingerprints change after manual edits. Undo/redo, saved checkpoint, optional lineage, legacy data, silent layers, existing layer rerolls, backup restoration and MIDI timing/velocity serialization were exercised directly.

### Musical measurements

The following counters compare each variation to its source. Relative contour compares the direction of adjacent intervals among retained notes. Interval similarity allows a difference of up to two semitones, and inter-onset similarity allows 1/12 beat. Strong measures retained calls separately from developed responses. These metrics support engineering evaluation of continuity and do not establish creative preference.

| Measure | Subtle | Moderate | Strong |
| --- | ---: | ---: | ---: |
| Changed loops | 144/144 | 144/144 | 144/144 |
| Retained melody note IDs | 2550/2550 | 2550/2550 | 1298/2550 |
| Exact retained melody events | 1293/2550 | 1276/2550 | 1247/2550 |
| Relative contour | 2406/2406 | 2143/2406 | 1055/1083 |
| Interval similarity | 2406/2406 | 2200/2406 | 1077/1083 |
| Rhythmic interval similarity | 2406/2406 | 2200/2406 | 1083/1083 |
| Retained harmonic roots | 491/491 | 490/491 | 364/491 |
| Structural melody chord tones | 627/640 | 630/640 | 459/475 |
| Stepwise melodic tension resolutions | 215/215 | 204/204 | 240/240 |
| Bass anchors match intended pitch class | 489/489 | 489/489 | 489/489 |
| Melody above chord voices | 2536/2550 | 2535/2550 | 2505/2588 |
| Bass below chord voices | 2166/2166 | 2166/2166 | 1852/1852 |

Moderate displaced 138 original melodic onsets, compared with zero for Subtle. Strong developed 213 answering phrases. Their scaled rhythmic intervals matched the call in 1077/1077 comparisons and relative contour in 860/1077. In the additional three-lock matrix, Subtle changed voicings in 381/489 spans, Moderate changed harmonic symbols in 121/489 spans, and Strong changed symbols in 182/489 spans including 22 root changes. No previously consonant overlapping kept note became dissonant in that matrix.

### Build and browser verification

The production build passed TypeScript and Vite 5.4.21 using Node 22.24.0. The output JavaScript bundle is 427.95 kB. The existing Browserslist data warning remains. The [local production build](../../dist/index.html) is available through `npm run preview`.

An isolated headless Chrome production smoke test exercised all three variation strengths, Keep and Hear, fully locked and single-layer cases, undo/redo during playback, explicit save/add, independent reroll, transpose and fresh Generate. It inspected the persisted musical documents and confirmed exact kept melody and drums, the original arrangement checkpoint, updated lineage, preserved listening selection, and persistence of Keep selections and strength. Two related ideas survived Library save and reload. The Studio MIDI download contained 142 notes (1,513 bytes) at 96 BPM and its WAV contained exactly 480,000 stereo 48 kHz 24-bit frames (2,880,044 bytes). The Library arrangement MIDI contained 284 notes (2,869 bytes) and its WAV contained 1,007,100 frames including release (6,042,644 bytes). No uncaught exceptions, console errors or visible alerts remained.

### Shared audio regression

`npm run test:audio` passed in isolated Chrome on the final source, extending the nine Phase 03 comparisons with three representative variations. The suite matched all 712 played attacks to expected frame positions and confirmed exact WAV lengths. Waveform correlation rounded to 1.0000000 in both channels for every case, with zero measured lag, no clipping and no unexpected gaps. The maximum measured level difference was 0.0000384 dB, maximum band difference 0.0000003 dB and maximum normalized envelope error 0.000001. The pre-existing layer balance, monitoring, failed-sample retry, cancellation, restart and natural completion checks passed.

| Variation case | Events | WAV frames | Peak | Render ms |
| --- | ---: | ---: | ---: | ---: |
| Subtle, melody/drums kept | 57 | 139636 | 0.46448 | 53 |
| Moderate from Subtle, melody/drums kept | 58 | 139636 | 0.48038 | 56 |
| Strong, four-bar triplets | 137 | 264828 | 0.50559 | 197 |

The two zero-monitor repeated WAVs differed by at most 0.000000477 full scale (four 24-bit steps). A 12-section export with 1,158 events produced 3,302,508 frames in 6.01 seconds, with a 25 ms timer running 239 times. See [Phase 02](phase-02-playback-and-export.md) for the comparison methodology. The Chrome runs required execution outside the sandbox with isolated temporary profiles.

Docker client access was available, but a local image build failed on Docker configuration access in the sandbox. An escalated local build attempt failed with permission denied on `npipe:////./pipe/docker_engine`. Docker image verification remains pending.

## Remaining evaluation and handover

Subjective listening capability was unavailable. The audio and musical diagnostics establish event, timing and signal consistency. Listen to the following examples to assess inspiration, musical identity and suitability for production.

- Generate a four-bar Balanced C-major idea around 110 BPM. Compare Subtle, Moderate and Strong from the same original using Undo between attempts. Listen for the stable hook, progressively different responses, changed accompaniment and natural loop seam.
- Generate Eb minor Dark with swing, keep Melody and Drums, and try Moderate and Strong. Listen for alternative harmonic colors and bass movement interacting with the unchanged hook and groove. Add the original and a favorite variation to the arrangement.
- Generate Bright G major, keep Chords and Bass, and try Strong. Compare call and response, rhythmic phrasing and changed drum articulation against the original harmony.
- Keep Melody, Bass and Drums simultaneously in a Calm or Sparse loop. Explore chord interpretations and observe that heavily constrained ideas may find fewer suitable alternatives. Keep all layers and confirm Vary is disabled.
- Generate Intense with triplet groove, high density, a bridge profile and four bars. Repeat Strong several times, then use Undo and Redo during playback. Listen to changes in rhythmic energy and to the sustained seam. Save promising versions, reload the Library, and compare live playback with looping WAV and editable MIDI.

Limitations remain in exact counterpoint, broader groove intelligence, multi-bar motif inference beyond the current phrase heuristics, unusual edited or legacy harmony, long-term creative drift across many unlocked changes and cross-section musical development. Human listening, audio devices, other browsers and DAW imports require further evaluation. History is session-local, and saved snapshots provide persistent comparison material. The existing Vite development-advisory and Dropbox maintenance concerns remain separate. No production deployment took place.

After practical evaluation of Phase 04, the recommended next development task is Phase 05 – Groove Intelligence, subject to separate authorization. It can extend rhythmic coordination and expressive character while building on motif identity and layer preservation.

## User evaluation – 2026-12-20

The project owner confirmed Phase 04 was evaluated and approved before authorizing [Phase 05 – Groove Intelligence](phase-05-groove-intelligence.md).
