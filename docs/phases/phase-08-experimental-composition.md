# Phase 08 – Experimental Composition

- **Date** 20 December 2026
- **Baseline** `02a9913`, Phase 07 – Song Sketch Engine
- **Delivery** Version `1.0.008` in the local production build. Final planned feature phase of LoopForge 2.0. Listening and owner evaluation remain open.

## Listening guide

Open the existing local preview on port 4176. If it is stopped, use Node 22.24.0 and the [preview instructions](../../README.md#run-the-app). Keep the same hostname and port to access your browser's local ideas. Check the footer for **1.0.008**. If the browser already has a draft, save any ideas you want to keep before generating.

1. In Studio set **C Major, Balanced, Verse, 110 BPM, 4 bars**, with all four generation layers. Set pattern length to 16, density and variation to medium, style and groove to straight, evolution to static and register to mid. Existing browser preferences can differ.
2. With **Composition** on **Standard**, open **Replay a seed**, enter `14`, choose **Generate from seed** and play two passes. Switch to **Experimental**. Use **Generate from seed** again with the same number. Toggle Hear to isolate the bass and melody. Listen for the handoff in bar two, then bring the other layers back.
3. Use **Undo** and **Redo** to compare. Switching the selector alone leaves the current notes untouched. **Generate** always draws a fresh seed. Both generation actions start a new idea and clear layer Keep. Use **Vary** to work on the current phrase.

These are observed event patterns. The listening suggestions are for the owner. Subjective listening was unavailable during implementation.

| Seed | Change from the settings above | What to listen for in Experimental |
| --- | --- | --- |
| 14 | None | In bar two the bass plays F2–A2–F2. Two beats later, the melody answers D5–F5–D5 with the same spacing. Compare the room left between them. |
| 4 | None | The rising and falling E5–G5–E5 becomes C5–A4–C5, starting half a beat into bar two. Is the original gesture still recognizable? |
| 1 | None | Isolate Chords. G3 and B3 hold while D4 enters a beat later in bar two. Restore Drums and check the gap before the next downbeat. |
| 3 | None | Compare Csus2 – G9 – F – G9 with Csus2 – Fm/C – F/C – G9. Focus on the change from minor to major over the returning C bass. |
| 8 | None | The third chord changes from C to D7/F#. The bass leads into G7. Listen through the return to the opening C. |
| 9 | Calm, Eb Minor, 72 BPM | Ebmadd9 – Cb/Eb – Abm/Eb – Ebmadd9/Gb. Check whether the changing upper voices give the repeated bass enough movement. |
| 12 | Dark, A Minor, 100 BPM | Amadd9 – Fadd9 – Gb7 – Fadd9. Listen for the bass descending a semitone into the last chord. |
| 2 | Intense, A Minor, 150 BPM, syncopated style, triplet groove | In bar two, B2–D3–B2 and the hi-hat mark three evenly spaced attacks over four beats. Compare the kick and snare underneath. |
| 2 | Calm, C Major, 68 BPM, 2 bars, **only Melody** for Generate, 8 steps, low density, legato, swing | The five-note solo goes from C5–E5–C5 to a later A4–G4 reply. Listen for the space and the return to C5. |

For development, try a favorite **Standard** loop, edit a note and keep the melody. Select Experimental, compare Moderate and Strong from the same parent with Undo, then reroll an unlocked layer. Clear Keep where you want more room for development. Create a **Progressive** sketch, listen to Development and Reprise in sequence, then keep the preferred section and Develop a different one. Compare the full live arrangement with its WAV and inspect MIDI in your DAW. Add or save the actual versions you like. A seed replays initial generation with matching settings and engine. Edits, rerolls and song sections require their source snapshots and development inputs.

## Investigation and choices

Phase 07 already had functional progressions, modal colors, occasional pedals, full-phrase voicing, short passing tones, recurring hooks, ensemble timing and phrase answers. The main opportunity was how predictably those parts returned. The default static sequence prioritized matching attacks. Bass and melody could compete for the same space. Strong variation already compressed or stretched a call, and sketches deliberately retained a reference bar. More notes or independent rerolls would have worked against that identity.

The existing Tonal and browser-local architecture could handle the changes. A single optional selector and a separate seeded decision let us explore one foreground idea per loop. Mood, style, participating instruments and Keep affect eligibility. For example, Calm and Sparse favor space and stretched fragments, Dark favors bass-led material, and Intense or syncopated settings make cross-rhythms more likely.

| Choice | Musical and technical behavior |
| --- | --- |
| Pedal | Change the second harmony to a compatible triad from the key or parallel mode. Retain the opening bass as a chord tone and extend the anchor to a compatible third bar. Supporting bass attacks can still move. |
| Approach | Lead to an actual destination with an inverted dominant or tritone substitute. The intended bass moves up or down a semitone. Prefer interior and non-tonic destinations. Avoid relying on a repeat to close an outro. Fall back to a pedal if necessary. |
| Exchange | Derive the answering fragment from the other line's first half-bar. Move the answer into the second half and omit surplus competing attacks. When the caller is kept, a delay can avoid collisions. Protect chord changes and prepared resolutions. |
| Mirror | Invert a short call around a new anchor and delay the reply. Quiet moods also stretch the spacing. Project the requested motion into the player's register and the active harmony. The result can simplify an interval. |
| Cross-rhythm | Redistribute available response attacks into 3+3+2 eighths or three evenly spaced pulses in a triplet bar. Coordinate bass or a solo line with available hi-hats over the established meter. |
| Space | Introduce the upper chord voice in a melodic gap and reduce late percussion. A regression check protects the held lower notes. The original implementation misread a delayed voice as a repeated chord and shortened those notes. |

Fresh harmony enters [the progression planner](../../src/music/harmony.ts) before voicing and pitch choice. [Response development](../../src/music/experimental.ts) uses actual event slots, inherited calls, the existing groove mapping and shared register limits. New responses are clipped at changes and subsequent attacks. Chord rerolls retain intent. Moderate can reinterpret the last answer bar, Strong and generation can reinterpret both response bars. Subtle remains close to the source performance. Existing variation harmony checks continue to constrain unlocked accompaniment against kept pitches.

In [song sketches](../../src/music/songSketch.ts), the strongest two voices can alternate one- or two-bar phrases in one contrasting passage. Standard structure targets Bridge, Progressive targets Development and Minimal targets the second Verse. Pre-Chorus or Breakdown can substitute if the primary passage holds the original source. Solo parts can answer more sparsely. The initial source section stays exact and kept. Experimental sketch creation respects selected layer Keep throughout, including shaping, endings and transitions. Develop uses the current locks and leaves other sections alone. A fully locked sketch can repeat the source throughout.

## Persistence and scope

The [architecture](../ARCHITECTURE.md) and [ADR 0009](../decisions/0009-experimental-composition.md) describe the optional validated composition mode, sketch layer constraints, delayed articulation and engine 8.0.0. Standard loop and variation engines remain 6.0.0 and Standard sketches 7.0.0. Older snapshots keep their performed events and absent mode. New music remains editable schema 2 data. Live playback, MIDI and WAV consume the same canonical events. No new dependencies, assets, services, production configuration or deployment.

The investigation ruled out adding meter changes, unrestricted chromatic notes, independent regeneration of answers, a theory control panel and stacked transformations for this workflow. No models or external composition services were required. Musical Input & AI Workflow, including MIDI import, chord input and AI or Suno integration, is deferred. This phase replaces the former Phase 08 and concludes the planned initiative. See the [retrospective](../MODERNIZATION_RETROSPECTIVE.md).

## Objective musical diagnostics

The [paired test](../../tests/experimental.test.ts) generated 288 pairs with seeds 80000–80287 across all keys, both scales, six moods, five section profiles, 60–180 BPM, both lengths and pattern sizes, all grooves and varying density, style, register and evolution. Half the pairs used the full ensemble. Half used single layers. Within each pair, the seed and settings other than Composition matched.

- **281/288** pairs differed in nominal attack pattern, pitch or drum instrument, including **139/144** solo pairs. The opening melody's pitches and nominal onsets were identical in **134/144** ensemble pairs. Selected plans comprised 38 pedals, 37 approaches, 43 exchanges, 46 mirrors, 70 cross-rhythms and 54 space treatments. Eligibility and safeguards can yield the same result.
- At fixed default settings, seeds 0–63 produced changes from bar one to bar two in the combined melody, bass and hi-hat rhythm for **38/64** Experimental and **0/64** Standard ideas. Across seeds, those second bars had **61** distinct Experimental and **64** distinct Standard rhythms, measured to 1/96 beat. This supports greater contrast within phrases. The repeated groupings slightly reduced the distinct second-bar count.

| Full ensemble measure, 144 pairs | Standard | Experimental |
| --- | ---: | ---: |
| Performed events, counting each chord voice | 13,999 | 12,881 |
| Sum of melody and bass gates in beats | 1,162.24 | 1,066.85 |
| Melody attacks within 0.08 beat of bass | 1,249/2,559 (48.8%) | 992/2,283 (43.5%) |
| Chord spans using a pitch outside the selected major or natural minor scale | 32 | 49 |
| First bass attacks matching intended bass where present | 482/482 | 483/483 |
| Melodic non-chord notes followed by a chord tone within two semitones | 209/209 | 164/164 |

Events fell by about 8%. Gate sums describe activity and can include overlapping parts. Simultaneous attacks can be musically intentional. A chromatic span is a measure of harmonic color, and the resolution check includes common tones. These checks cannot establish inspiration, groove feel or listener preference.

The [sketch regressions](../../tests/experimentalSketch.test.ts) compared all three structures on six fixed sources. All 111 derived sections retained the reference bar's pitch or drum identity and nominal positions. Exactly one of the two focal voices attacked in 60/60 measured contrasting bars versus 0/60 for Standard. The full arrangement can contain additional supporting parts. A second matrix with 144 Experimental sources (85300–85443) and sketch seeds 85500–85643 checked **1,017 sections, 72,724 bounded events, 3,170/3,170 supported bass anchors and 706/706 locally resolved melodic tensions**.

## Regression and build

All Node checks used 22.24.0 from the existing local cache. The system default was Node 26.13.1. The commands below use the repository test runner and local TypeScript and Vite binaries.

| Check | Result |
| --- | --- |
| Before implementation | Phase 07 passed 70/70 tests, TypeScript, Vite, production Chrome including footer 1.0.007, and 15 live/WAV comparisons with 1,343 attacks. Recorded nine Standard document fingerprints before changes. |
| `npm test` equivalent | **84/84 passed**. Includes all prior regressions, exact Standard fingerprints, all layer Keep masks and strengths, rerolls, repeated variations, harmony, motifs, groove, sketches, editing, history, persistence, invalid backup protection and export. |
| `npm run build` equivalent | **Passed** `tsc -b` and Vite 5.4.21. JavaScript 483.72 kB, 154.63 kB gzip. Existing stale Browserslist data warning. Tracked [dist](../../dist/) refreshed. |
| [Production Chrome](../../tests/browser-song-sketch.mjs) | **Passed** in an isolated profile. Footer 1.0.008, paired seed replay, fresh generation, manual insertion, exact melody Keep, Vary and drum reroll during playback, loop and arrangement histories, all structures, section Keep and Develop, protected editing, preview and continuous completion, Library save/reopen, restore of downloaded JSON over changed data, real MIDI and WAV downloads and no alerts or console errors. |
| [Audio comparisons](../../tests/audio/verify.js) | **18/18 passed**, 1,716 matched attacks, waveform correlation rounded to 1.0000000 and zero measured lag. Added exchange, swing and Experimental Progressive. The latter matched 269 attacks across 816,000 frames. A separate 36-bar Standard render produced 5,232,000 frames in 13.47 seconds with 538 timer updates. Runtime depends on system load. |
| Docker | Client 29.10.2 present. Engine query and local runtime build denied at `npipe:////./pipe/docker_engine`, including outside the sandbox. Image build and runtime verification remain blocked. Permissions were unchanged. |

Chrome checks used isolated headless sessions on loopback outside the sandbox after the sandboxed sessions failed to start reliably. The production downloads were decoded and checked against the actual performed events, including MIDI pitch, timing, dynamics, layer allocation, section markers and endpoint. WAV files were checked for non-silent stereo 48 kHz 24-bit PCM and expected length. The separate audio suite compared live Web Audio capture with decoded WAV samples.

## Limitations and next step

The local heuristics support 4/4 and two- or four-bar phrases. Short or locked parts, edited spans and prepared resolutions can leave fewer alternatives. Multiple unlocked interpretations can drift. Preserve favorite versions in the Library. Session history, browser storage and memory, finite sample duration, audio scheduling and MIDI precision remain practical limits. Other browsers, physical output, subjective listening and DAW imports are unverified. Docker image verification and production deployment remain separate.

The next step is owner listening and use in real writing sessions. Record which ideas inspire further work, which answers feel forced and how well the material survives transfer to a DAW. Further development depends on practical feedback and separate authorization.
