# Phase 02 – Playback & Export

- **Date** 2026-12-19
- **Baseline** `b8b1d6e` (Phase 01), application version `0.1.0`
- **Status** Implemented and technically verified. Listening and DAW evaluation remain with the user.

## What changed

The user evaluated Phase 01 and confirmed a significant sound difference. Live playback used the bundled Salamander piano and three drum samples. WAV used triangle, sine and square-based synths and explicitly skipped drums. It cut the sound at arrangement joins and appended 350 ms at the end, even for a repeating loop.

Both modes now share [sample loading](../../src/audio/samples.ts), [the timeline and voice graph](../../src/audio/render.ts) and the existing [performed events](../../src/music/performance.ts). Each pitch has its own sample source, velocity envelope and independent gate, even for overlapping identical pitches. Gate ends follow the tempo map through section boundaries. The mix keeps the old sampler palette and exponential release character. A shared soft ceiling protects dense peaks. No musical document, generator, edit history, persistence, backup or MIDI format changed.

[ADR 0003](../decisions/0003-shared-audio-rendering.md) records the choice of explicit native Web Audio contexts after reviewing Tone's offline clock and global context handling. The former Tone transport, live-only racks, separate synth rack, per-section concatenation, fixed tail and 16-bit encoder were removed. The existing Tone.js package remains locked. No dependencies or audio assets were added or upgraded.

| Workflow | Result |
| --- | --- |
| Studio | Playback starts cleanly, then lets releases cross the loop boundary. Changing audible layers restarts with a filtered projection. Stop invalidates pending requests and fades running audio over 5 ms. |
| Saved previews and arrangements | Play all saved layers. The audio clock advances scheduling and signals completion. Notes ring across section boundaries and the last release can finish. |
| Loop WAV | All layers, stereo 48 kHz 24-bit PCM. The file is exactly one period rounded to the closest frame. Pre-roll carries earlier releases into the beginning so repeating the file matches continuous playback. |
| Arrangement WAV | One continuous render includes all layers, tempo changes, intended rests and the final natural release. Display and filename seconds remain rounded musical duration estimates. |
| Monitoring and feedback | Volume follows the common mix and never changes export. The same slider position is about 10.5 dB quieter than Phase 01 in the linear range. At 100% the app sends the WAV level to the audio device. Studio and Library explain layer inclusion, share WAV progress and prevent concurrent UI renders. Failed samples can be retried. |

## Automated audio comparison

Run `npm run test:audio` on Node 22.24.0 with Chrome available. The [runner](../../tests/audio/run.mjs) starts a loopback Vite server and an isolated browser. [Scenarios](../../tests/audio/verify.js) use identical canonical documents based on seed 42023, including edited sustains and retriggers. The page observes live source starts and intercepts the final live connection into a stereo [AudioWorklet](../../tests/audio/capture.js). Its output stays silent. The diagnostic sends only measurements to the runner.

Both contexts ran at 48 kHz. A separate timing pulse anchors the recording without entering the mix. Counting frames from that pulse resolved repeated `currentFrame` observations that initially misaligned captured blocks. The comparison removes the measured session start offset and divides out the known 0.37 listening gain. It takes the second live pass for loops and the entire live performance for arrangements. WAV bytes are [decoded independently](../../tests/audio/measure.js). There is no fitted level, time stretching or post-hoc per-note alignment.

Because both paths share deterministic samples in one browser, the checks can be tight. They allow small differences in floating-point summation, frame rounding and PCM encoding. They are engineering regression limits, without claiming thresholds of human hearing.

| Check | Required | Observed in final run |
| --- | --- | --- |
| Musical events | Exact live attack count and expected frame for every positive-velocity event | All 449 attacks matched across nine comparisons |
| Timing and length | Exact WAV frame count, best attack alignment within one frame across a ±1 ms search in each 40 ms onset window | Zero frames of measured lag, all lengths correct |
| Waveform | Normalized dot product above 0.999 in each channel | 1.0000000 rounded to seven decimals in every case |
| Level and clipping | Peak and RMS differences below 0.1 dB, non-silent, peaks below full scale | Largest difference 0.0000194 dB, maximum peak 0.89 under stress |
| Frequency distribution | Low, middle and high band levels within 0.2 dB using first-order filters at 250 Hz and 2.5 kHz | Largest difference 0.0000011 dB |
| Envelope and gaps | Each 10 ms RMS difference below 2% of full-channel RMS. No window above 0.0001 paired with silence below 0.000001 | Maximum normalized error 0.0000018, no gaps |
| Layer balance | Sum of four separate WAVs within 0.000002 full scale of the normal combined render | Passed for every sample of both channels |
| Repeated WAV at zero volume | Same length and peak absolute sample difference below 0.000001 | Two exports differed by at most 0.000000477, four 24-bit steps |

### Final measurements

Chrome 159.0.8154.108 on Windows, with cached samples. Peak and RMS are the larger of the two WAV channel values, relative to full scale. Times include offline rendering and PCM encoding while live playback was running.

| Case | BPM | Events | Frames | Peak | RMS | Render ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Chords only | 165 | 6 | 139636 | 0.13185 | 0.01697 | 16 |
| Melody only | 165 | 12 | 139636 | 0.09288 | 0.02015 | 22 |
| Bass only | 165 | 8 | 139636 | 0.11517 | 0.02144 | 14 |
| Drums only | 165 | 30 | 139636 | 0.45750 | 0.07710 | 15 |
| All, straight, two bars | 165 | 56 | 139636 | 0.46589 | 0.08469 | 53 |
| Swing, two bars, overlapping unisons | 137 | 58 | 168175 | 0.46459 | 0.07989 | 80 |
| Triplets, four bars | 174 | 130 | 264828 | 0.53694 | 0.08731 | 197 |
| Two sections with a held last note | 165 → 83 | 113 | 465227 | 0.46591 | 0.06932 | 116 |
| Ten coincident full-velocity kicks with pitched layers | 180 | 36 | 128000 | 0.89000 | 0.14355 | 42 |

A separate 12-section export with 1,122 events produced 3,302,508 frames (68.80 seconds) in 6.55 seconds. A 25 ms browser timer ran 261 times during that operation. This confirms asynchronous progress on this machine. Cost increases with graph size and duration. The browser needs the offline float buffer and encoded WAV in memory. Long projects may exhaust browser resources before the standard RIFF size limit.

## Other verification

- **Regression suite** – All 37 Node tests passed, including all 30 Phase 01 tests. Added [five audio and WAV tests](../../tests/audio.test.ts) and [two MIDI tests](../../tests/midi.test.ts). Serialized MIDI retained pitch, velocity, drum mapping, overlapping unisons, track separation, tempo maps, sustains across tempo changes and a silent final section. Existing deterministic generation, harmonic identity, editing, reroll, history, persistence and backup checks passed.
- **Reliability** – Chrome recovered from an injected HTTP 503 for the kick. Concurrent preload and repeated operations required 20 distinct sample URLs and one retry. A stopped pending request stayed stopped. An interrupted preview never completed, natural completion worked and restart restored audio. Muting all layers, zero listening gain and Stop each produced silence.
- **Production** – `npm run build` passed on Node 22.24.0 with TypeScript and Vite 5.4.21. The tracked [build](../../dist/index.html) is ready for `npm run preview`. The JavaScript bundle is 370.60 kB. The existing Browserslist data warning remains.
- **Built application** – A separate isolated Chrome production preview exercised Generate, Play, Restart, Stop, muting, volume zero, tempo editing, adding loops, arrangement playback, saving to Library and both download formats. The check inspected download blobs at the browser link. A two-bar 160 BPM WAV was 864,044 bytes with matching PCM after muting drums and setting volume to zero. A 160 → 96 BPM arrangement was 2,592,044 bytes including its release. MIDI blobs had valid SMF signatures. Deliberately blocked kick requests produced visible load and WAV errors. Retrying recovered, with no remaining alerts or uncaught errors.
- **Docker** – The client was present. Daemon queries and the requested local runtime build failed with permission denied on `npipe:////./pipe/docker_engine`, including outside the sandbox. Image verification remains pending. No production deployment took place.

## Remaining evaluation and handover

This environment provided signal analysis but no subjective listening capability. No listening or external DAW import is claimed. Device resampling, other browsers, source MP3 quality, extreme sample transposition and the musical balance of drums against piano need practical evaluation. Finite samples can decay before very long gates. A stalled browser main thread can miss live lookahead. Offline timing is independent of that scheduling window.

For evaluation, play a Studio idea through a second pass with every layer audible, then repeat its WAV at the same tempo. Compare at matched listening levels. Check the join, drums and overlapping notes. Also import a Library WAV with different section tempos and compare the final release with the live arrangement. MIDI carries the performance and uses the receiving instruments.

After user evaluation, the recommended next development task is Phase 03 – Modern Tonal Integration, subject to separate authorization. No later phase has begun.
