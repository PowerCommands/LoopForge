# LoopForge project status

**Last updated** 2026-12-19

| Item | Status |
| --- | --- |
| Application | `0.1.0` in package.json. LoopForge 2.0 is the strategic direction. |
| Current phase | [Phase 03 – Modern Tonal Integration](phases/phase-03-modern-tonal-integration.md) implemented in the working tree, ready for practical listening evaluation. |
| Baseline | `266b8f1`, [Phase 02](phases/phase-02-playback-and-export.md), tested and approved by the user through practical listening. |
| Ready for evaluation | Local production build in `dist/`. Use `npm run preview`. |
| Recommended next phase | Phase 04 – Keep & Vary after Phase 03 evaluation and separate authorization. |

## Current implementation

`GeneratedLoop` schema 2 remains the authoritative musical document. Generation engine 3.0.0 uses Tonal 6.20.0 for key and mode harmony, chord identity, functional analysis and full-voice path search. Mood-weighted progression generation, richer chord colors, selected modal borrowing, inversion and pedal intent, cyclic voice leading, melodic tension/resolution and bass approaches replace the older fixed-octave triad generation. Chord rerolls retain the progression and vary performed voicings and dynamics. Expressive timing, non-destructive editing, independent rerolls, undo/redo, persistence, legacy migration and backup restoration keep their established contracts.

Live playback and WAV use the same local piano and drum samples, tempo map, independent voices, envelopes and protected mix from Phase 02. The listening slider attenuates the mix. Full listening volume matches WAV level before device processing. Studio mute affects repeating playback only. MIDI and WAV keep every stored layer. Loop WAVs are exact-length repeating cycles and arrangement WAVs retain natural releases. Both use stereo 48 kHz 24-bit PCM. The application remains browser-local with optional Dropbox exchange.

See [Architecture](ARCHITECTURE.md), [ADR 0002](decisions/0002-musical-document-and-timing.md), [ADR 0003](decisions/0003-shared-audio-rendering.md) and [ADR 0004](decisions/0004-shared-harmony-and-voice-leading.md).

## Verification

- All 42 Node tests passed on Node 22.24.0, including the existing 37 regressions and five new harmonic tests. TypeScript and the production Vite build passed. Existing Browserslist data warning remains.
- The new 144-loop harmonic matrix observed average cyclic voice movement of 2.67 semitones against 3.43 for the same chords in a fixed octave. 497/497 melodic tensions resolved stepwise, and 524/524 new bass-span anchors matched the intended bass.
- `npm run test:audio` passed in isolated Chrome. Nine stereo comparisons covered 460 attacks with zero measured lag, waveform correlation rounded to 1.0000000, and no clipping or gaps. Layer balance, repeated WAVs at zero volume, retries, session checks and a 12-section render passed.
- A separate isolated Chrome production test confirmed generation, chord labels, editing context, independent rerolls, undo/redo, transposition, playback, Studio and Library MIDI/WAV exports, different arrangement tempos and reload persistence.
- Tonal-only dependency upgrade verified against current registry metadata. Production audit passed with zero known vulnerabilities. The full audit retains 10 development findings, including the Vite advisory.
- Docker daemon permission denied on the Windows engine pipe prevented image verification. No deployment took place.

## Limitations and next step

- Subjective listening was unavailable. The [Phase 03 report](phases/phase-03-modern-tonal-integration.md) includes practical listening scenarios for the user. Other browsers, audio devices and DAW import remain unverified.
- Major/minor selection, two-/four-bar generation and the existing Studio controls remain. Modal inflections occur internally. Persistent motif identity, groove interaction and automatic section development are later work.
- Sample length, extreme transposition, browser memory and real-time scheduling under heavy load remain practical limits. MIDI retains finite timing, velocity and channel precision.
- Previously lost legacy musical information cannot be reconstructed. Undo/redo remains session-local. Further composition and variation work belongs to the [roadmap](ROADMAP.md).
- The original [evolution assessment](assessments/evolution-assessment-2026-12-19.md) remains unavailable. Vite and Dropbox maintenance concerns and the historical [Nginx security review](../NGINX_SECURITY_UPDATE.md) remain separate. Production state is unverified.

Start subsequent work with [AGENTS.md](../AGENTS.md). Review the [vision](PRODUCT_VISION.md), [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md), [decisions](decisions/), [phase records](phases/) and [changelog](../CHANGELOG.md). Await separate authorization for further development.
