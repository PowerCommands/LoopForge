# LoopForge project status

**Last updated** 2026-12-19

| Item | Status |
| --- | --- |
| Application | `0.1.0` in package.json. LoopForge 2.0 is the strategic direction. |
| Current phase | [Phase 02 – Playback & Export](phases/phase-02-playback-and-export.md) implemented and technically verified in the working tree. |
| Baseline | `b8b1d6e`, [Phase 01](phases/phase-01-musical-foundation.md), evaluated by the user. |
| Ready for evaluation | Local production build in `dist/`. Use `npm run preview`. |
| Recommended next phase | Phase 03 – Modern Tonal Integration after listening and DAW evaluation and separate authorization. |

## Current implementation

`GeneratedLoop` schema 2 remains the authoritative musical document. Generation, expressive timing, non-destructive editing, layer rerolls, undo/redo, persistence, legacy migration and backup restoration retain their Phase 01 contracts.

Live playback and WAV now use the same local piano and drum samples, tempo map, independent voices, envelopes and protected mix. The listening slider attenuates the mix. Full listening volume matches WAV level before device processing. Studio mute affects repeating playback only. MIDI and WAV keep every stored layer. Loop WAVs are exact-length repeating cycles and arrangement WAVs retain natural releases. Both use stereo 48 kHz 24-bit PCM. The application remains browser-local, with unchanged dependencies and optional Dropbox exchange.

See [Architecture](ARCHITECTURE.md), [ADR 0002](decisions/0002-musical-document-and-timing.md) and [ADR 0003](decisions/0003-shared-audio-rendering.md).

## Verification

- All 37 Node tests passed on Node 22.24.0, including the 30 existing Phase 01 regressions. TypeScript and the production Vite build passed. Existing Browserslist data warning remains.
- `npm run test:audio` passed in isolated Chrome. Nine stereo comparisons covered 449 attacks with zero measured transient lag, correlation above 0.999 and no clipping or unexpected gaps. Repeated export at zero listening volume, load failure and retry, cancellation, restarts, mute, completion and a 12-section render passed.
- A separate Chrome production preview confirmed Studio and Library export, tempo changes, progress, failure feedback and recovery. See the [Phase 02 report](phases/phase-02-playback-and-export.md) for measurements and test boundaries.
- Docker daemon permission denied on the Windows engine pipe prevented image verification. No deployment took place.

## Limitations and next step

- Subjective listening was unavailable. The user should compare a repeating WAV with the second Studio pass and check an arrangement in a DAW. Other browsers, audio devices and DAW import remain unverified. The same volume slider position now plays more quietly than Phase 01.
- Sample length, extreme transposition, browser memory and real-time scheduling under heavy load remain practical limits. MIDI retains finite timing, velocity and channel precision.
- Previously lost legacy musical information cannot be reconstructed. Undo/redo remains session-local. Further composition and variation work belongs to the [roadmap](ROADMAP.md).
- The original [evolution assessment](assessments/evolution-assessment-2026-12-19.md) remains unavailable. Vite and Dropbox maintenance concerns and the historical [Nginx security review](../NGINX_SECURITY_UPDATE.md) remain separate. Production state is unverified.

Start subsequent work with [AGENTS.md](../AGENTS.md). Review the [vision](PRODUCT_VISION.md), [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md), [decisions](decisions/), [phase records](phases/) and [changelog](../CHANGELOG.md). Await separate authorization for further development.
