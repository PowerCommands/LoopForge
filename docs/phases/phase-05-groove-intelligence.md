# Phase 05 – Groove Intelligence

- **Date** 2026-12-20
- **Baseline** `382db8d`, Phase 04 – Keep & Vary, approved by the project owner after practical evaluation.
- **Application** Footer `1.0.005`, generation engine 5.0.0, variation engine 5.0.0 and musical document schema 2.

## Objective and authorized scope

Develop rhythmic interaction, expressive pocket, accent hierarchy, articulation and musical space across the existing four layers. The shared groove intelligence works through Generate, explicit layer rerolls and Keep & Vary. The Studio controls remain familiar. The application uses the existing browser-local architecture and dependency lockfile. See [ADR 0006](../decisions/0006-shared-groove-intelligence.md) and [Architecture](../ARCHITECTURE.md).

## Baseline

The Phase 04 regression suite passed 51/51 tests on the supported Node 22.24.0 runtime. Before implementation, the existing Chrome audio suite also passed all 12 live/WAV comparisons with 712 matched attacks, waveform correlation rounded to 1.0000000, zero measured lag, and successful monitoring, retry, cancellation and natural completion checks. The baseline audio run used the default installed Node 26.13.1. A separate deterministic 144-loop matrix captured generation and variation metrics before source changes.

The baseline already had coherent harmony, deterministic layer streams, nominal rhythmic windows, swing/triplet mapping, strong motif transformations and basic bass/kick decisions during variation. Original generation treated the rhythmic layers independently, accent differences were narrow and percussion was aligned to the nominal groove. New work builds on those strengths.

## Implementation and architectural decisions

- **Groove identity** – [grooveIdentity.ts](../../src/music/grooveIdentity.ts) derives a per-bar description from the actual canonical events. It includes primary anchors, accent levels, subdivisions, kick/snare and pitched motifs, bass gates and articulation, attack density, union-measured silence, offbeat activity, bass/kick pairing, anticipation and sustain, paired timing offsets and signed average placement by layer. Chord attacks count as one rhythmic gesture regardless of the number of simultaneous voices. The description complements the Phase 04 motif description and is never persisted as another musical score.
- **Rhythmic foundation** – [drumGenerator.ts](../../src/lib/generation/drumGenerator.ts) chooses a repeated kick motif with strong beats and mood-, density- and section-dependent secondary attacks. The snare uses backbeats on beats two and four or an occasional spacious half-time pulse. Sequence evolution can vary weak hits and phrase-ending activity while keeping the main pulse. Hats provide subdivision and contrasting accents.
- **Shared pocket** – [groovePerformance.ts](../../src/music/groovePerformance.ts) first considers the drum and bass relationships, then the melody and accompaniment. In suitable density settings, a weak offbeat kick can be moved or added once per bar to reinforce a selected bass attack or sound against a sustained bass note. Integer kick attacks remain anchors. The engine considers existing alignment before adding another kick, leaving room for independent bass responses. Bass emphasizes important harmonic attacks, paired kicks, anticipations and sustains. Weak attacks can leave additional space in crowded phrases.
- **Expressive timing** – The planning stage determines nominal rhythmic positions and maps straight, 2:1 swing or triplet subdivisions. Intentional section and call/response displacement remains available. A shared, seeded timing gesture of up to ±2.5 ms per quarter beat is combined with part-specific pocket characteristics. Typical profile targets range from an 8 ms forward melody in Intense to an 18 ms delayed melody in Calm, with the snare and bass occupying related positions. Small performance offsets are limited to the lesser of 28 ms or 18% of the nominal subdivision. Onsets remain in their intended bar and harmony. New generation preserves release windows when delaying an attack. Small variation offsets are derived from the nominal groove again, and larger intentional offsets survive. Stored `time`, `duration`, `velocity`, `nominalTime`, `grooveOffset` and `expressiveOffset` describe the actual performed material.
- **Accent, articulation and space** – The performance stage shapes primary/secondary drum hits, offbeat hats, quiet snare ghosts and pitch-layer accents toward contextual targets. Shared per-phrase dynamics, section energy, mood, sustained bass and paired attacks influence these targets. Weak foreground collisions and busy melodic passages can shorten secondary gates. Chords retain a complete primary harmonic attack and can add or move one secondary accompaniment response to an available offbeat or phrase gap. Sparse settings favor sustained or restrained accompaniment.
- **Integration** – [generator.ts](../../src/music/generator.ts) and [variation.ts](../../src/music/variation.ts) use the same groove development stage after harmonic and melodic planning. Independent deterministic layer streams and versioned provenance remain. A layer reroll responds to the actual retained ensemble and leaves all other layers exact. Generation with a different layer selection can change the remaining parts' performance. Reroll order can affect rhythmic relationships. Older canonical events and backups remain directly usable. Playback, MIDI and WAV consume the final performed events through the established adapters.

### Musical profiles

| Mood | Timing and rhythmic preference |
| --- | --- |
| Balanced | Moderately centered pulse, slightly relaxed upper parts and varied secondary kick support. |
| Dark | Restrained, slightly delayed melody and backbeat, with room for sustained bass. |
| Bright | Forward upper-part articulation and lively syncopated responses. |
| Sparse | Reduced secondary kick activity, longer space between foreground gestures and relaxed timing. |
| Intense | Driving pulses, forward melodic attacks, stronger accents and active responses. |
| Calm | Delayed melodic and snare placement, restrained dynamics and spacious half-time possibilities. |

Density, section, sequence style, groove and evolution can change these preferences for an individual idea. The profiles are musical heuristics, without a recorded human-performance corpus.

### Keep & Vary

| Strength | Groove development |
| --- | --- |
| Subtle | Retain nominal bass, melody and primary drum positions. Reinterpret the touch and small offsets, with occasional quiet snare ghosts. |
| Moderate | Develop weak bass responses by up to one subdivision move per response bar within the same nominal beat, complementary kick attacks, chord responses and phrase touch. |
| Strong | Build on the call-derived melodic answers, contrasting bass support, accompaniment and hat patterns. Keep the integer drum anchors and constrain rhythm and density. Resolve the last call tension within the call, so future regenerated answers can leave an accepted call stable. |

Each preserved layer is returned as its complete existing record, including legacy spill, irregular timing, empty layers and original event identities. Unlocked bass uses actual drum timings as possible partners. Unlocked drums can respond to the performed bass attack or gate, including manually displaced events. Unlocked accompaniment and melody respond to actual activity elsewhere in the loop. The harmony checks from Phase 04 remain active. Authored polyphony, incomplete timing provenance and boundary spill limit the scope of automatic retiming where a regular generated phrase cannot be assumed.

## Musical diagnostics

The [groove tests](../../tests/groove.test.ts) exercise 144 seeded loops across all twelve keys, both scales, the six moods, two- and four-bar lengths, tempos 60, 110 and 180 BPM, the three grooves and densities, both pattern lengths, and all section, register and sequence style choices. Each source receives three variations, for 432 developed loops. A paired bass/kick attack is within 25 ms. Anticipation counts a distinct bass onset within half a beat before a kick. Sustained bass counts kicks within sounding bass gates beyond the attack tolerance. Nominal attack slots and sounding pitched space use 1/12-beat cells. These counters describe measurable musical relationships.

| Generation measure | Phase 04 baseline | Phase 05 |
| --- | ---: | ---: |
| Bass attacks paired with kick | 915/2,394 (38.2%) | 979/2,394 (40.9%) |
| Kick attacks paired with bass | 915/2,082 (43.9%) | 979/1,895 (51.7%) |
| Bass anticipations | 861/2,394 | 694/2,394 |
| Kick attacks over sustained bass | 70/2,082 (3.4%) | 91/1,895 (4.8%) |
| All four layers attack in the same occupied nominal slot | 463/5,240 (8.8%) | 439/5,252 (8.4%) |
| Empty nominal attack slots | 15,496/20,736 | 15,484/20,736 |
| Neither bass nor melody sounding at slot midpoint | 9,728/20,736 (46.9%) | 9,942/20,736 (47.9%) |
| Mean drum velocity range | 0.052 | 0.194 |
| Mean onbeat/offbeat hi-hat velocity difference | 0.059 | 0.144 |
| Mean absolute drum expressive timing | 0 ms | 4.24 ms |
| Maximum absolute drum expressive timing | 0 ms | 28 ms |
| Unique first-bar rhythmic signatures per mood | 24/24 | 24/24 |

The final generation matrix had fewer kick events, more selected bass reinforcement and more separate kicks under sustained bass. The anticipation count decreased as the kick foundation and pairing changed. Independent bass onsets and silence remain present. Empty attack slots changed little, while the actual bass/melody gate space increased. Accent contrast is considerably more pronounced. Of 7,196 drum events, 6,157 have an expressive displacement greater than 0.1 ms. The full-event timing distributions also include the intentional pre-existing phrase delays of up to 250 ms, so the drum measurements isolate the new small pocket offsets.

| Variation measure | Subtle | Moderate | Strong |
| --- | ---: | ---: | ---: |
| Integer kick/snare attacks retained | 2,122/2,122 | 2,122/2,122 | 2,122/2,122 |
| Changed nominal rhythmic foundation signatures | 46/144 | 140/144 | 144/144 |
| Bass attacks paired with kick | 979/2,394 | 1,010/2,394 | 971/2,009 |
| Kick over sustained bass | 90/1,895 | 88/1,901 | 68/1,907 |
| Four-layer nominal attack slots | 439/5,255 | 438/5,426 | 339/5,231 |
| Bass and melody space | 9,922/20,736 | 9,923/20,736 | 10,106/20,736 |
| Mean drum velocity range | 0.255 | 0.347 | 0.338 |
| Mean absolute drum expressive timing | 4.30 ms | 4.36 ms | 4.28 ms |

The same Strong diagnostic at baseline measured 408/5,067 four-layer slots and 9,746/20,736 pitched-space slots. Strong changes the rhythmic foundation and develops more space while protecting the integer pulse. Subtle foundation signatures can differ through ghost hits while the established bass notes and drum anchors survive intact.

The separate harmonic regression retained all 524 generation bass anchors and all 497 measured melodic tension resolutions. The variation matrix retained all 2,550 Subtle melody IDs, developed 213 Strong call-derived responses, preserved all 1,467 measured bass-anchor pitch classes and resolved all 673 measured melodic tensions stepwise. Relative melodic rhythm in Subtle matched in all 2,406 interval comparisons within 1/12 beat. All 1,077 scaled call/response intervals in Strong matched. The diagnostics establish event relationships and correctness. Subjective listening is necessary to evaluate the musical pocket, expressiveness and creative appeal.

## Automated regression and build

- The six new groove tests exercise the matrix above, event bounds, monophonic melody/bass, deterministic reproduction, serialization, phrase identity, exact Keep and actual preserved timing coordination in both directions, profile distinctions and legacy performance. Repeated Subtle development runs 20 revisions for each groove at both tempo extremes (120 operations), checking original bass/drum IDs, nominal positions, drum gates, bounded offsets and bass gate space within 10% of the original.
- Existing 51 tests remain active. The exact versioned G-major swing fixture now records engine 5.0.0's performed timing, dynamics, pitches and gates. Independent stream tests verify pitch motifs, foundational drum attacks and order-specific reroll reproducibility. The groove and chorus checks verify nominal subdivision, performed provenance, positive bounded gates and preserved harmonic boundaries. Subtle preserves nominal melodic positions and permits expressive timing. The original harmony, layer preservation, stable call, density, legacy recovery, history, Library, backup, MIDI and audio assertions continue to pass.
- The complete final suite passed **57/57 tests** on Node 22.24.0. TypeScript and the Vite 5.4.21 production build passed. The application JavaScript bundle is 441.02 kB. The existing Browserslist data warning remains. The output is available in [dist](../../dist/) for `npm run preview`. Docker client access was available, but an escalated local image build attempt failed with permission denied on the Docker engine pipe `npipe:////./pipe/docker_engine`. Image verification remains pending.

## Shared audio and production browser verification

The [Chrome audio regression](../../tests/audio/verify.js) passed all 14 live/WAV comparisons on Node 22.24.0, including relaxed 60 BPM swing and a driving 180 BPM triplet variation with an exactly preserved bass. Stems were projected from the same canonical ensemble to verify layer summation with the new context-dependent generation. All 841 played attacks matched the expected frames. Each case had the expected WAV length, zero measured lag, waveform correlation rounded to 1.0000000, and valid peak and gap checks. Maximum level difference was 0.0000007 dB, maximum band difference was 0.0000006 dB, and maximum normalized envelope error was 0.0000008. Monitoring and layer selection, sample retry, cancellation, restart and natural completion checks passed.

| Audio case | Attacks | WAV frames at 48 kHz | Peak |
| --- | ---: | ---: | ---: |
| Subtle, melody/drums kept | 55 | 139,636 | 0.42016 |
| Moderate from Subtle, melody/drums kept | 56 | 139,636 | 0.38509 |
| Strong, four-bar triplets | 140 | 264,828 | 0.39680 |
| Relaxed swing, 60 BPM | 37 | 384,000 | 0.34562 |
| Driving triplets, 180 BPM, bass kept | 107 | 128,000 | 0.45991 |

The repeated exports with zero monitoring volume differed by at most 0.000000477 full scale (four 24-bit steps). A twelve-section render with 1,122 events produced 3,302,508 frames in 5.83 seconds, with a 25 ms timer running 232 times during the export.

An isolated production Chrome workflow test exercised all three variation strengths during playback, exact kept bass and drums, Hear, undo/redo, all-locked Vary, independent drum reroll with other layers exact, transpose, piano-roll note insertion and exact undo, save/add, Library, reload, reopening the original idea, fresh Intense 180 BPM triplet generation and bass-only generation. The rendered footer was verified as `1.0.005`. The Studio and two-loop Library arrangement downloads passed parsed MIDI event and WAV format, length and signal checks.

| Download | Studio | Library arrangement |
| --- | ---: | ---: |
| MIDI notes | 141 | 273 |
| MIDI bytes | 1,523 | 2,811 |
| WAV frames | 480,000 | 1,007,623 |
| WAV bytes | 2,880,044 | 6,045,782 |

Both WAVs were stereo 48 kHz 24-bit PCM. The browser test reported no visible alerts, uncaught exceptions or console errors. The final build was verified in the isolated browser profile without altering the user's stored musical ideas.

## Remaining evaluation and handover

Subjective listening capability was unavailable during implementation. The user can evaluate the audible differences with the following focused scenarios.

1. **Shared pocket** – Generate a four-bar Balanced C-major verse around 110 BPM at medium density. Listen first to bass and drums, then include melody and chords. Compare the selected kick reinforcement, independent bass attacks, weaker subdivision accents and breathing room. Keep Drums and compare Subtle and Moderate from the same original using Undo.
2. **Relaxed groove** – Generate Eb minor Dark with swing, or Calm at 60–80 BPM, low or medium density and a flowing or legato sequence. Listen for the delayed upper parts, backbeat, sustained bass and space. Keep Bass and vary the drums, then keep both rhythm layers while developing the accompaniment.
3. **Driving groove** – Generate Bright or Intense at 150–180 BPM, high density, a four-bar chorus or bridge and triplet subdivisions. Compare Moderate and Strong from the same original. Listen for groove energy, secondary chord responses, strong ensemble accents, ghost hits and the loop seam. Use Undo/Redo during playback and save favorite versions to the arrangement and Library for export.

The new timing and relationship rules remain local two-/four-bar heuristics. Edited or highly constrained ideas can limit available responses. Pitched silence measurements and drum dynamics cannot establish subjective quality. Other audio devices, browsers and DAW imports remain to be evaluated. Browser memory, finite sample length, scheduling under load and MIDI precision remain practical limits. The existing development-dependency findings and Dropbox maintenance concerns remain separate. No production deployment took place.

After the owner's practical evaluation, the recommended next development task is Phase 06 – Motif & Hook Engine, subject to separate authorization. Extend the existing relative motif and phrase identity together with derived rhythmic identity so recognizable pitch and rhythm gestures can develop across progressively longer musical phrases.
