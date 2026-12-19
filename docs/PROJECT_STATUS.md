# LoopForge project status

**Last updated:** 2026-12-19

| Item | Status |
| --- | --- |
| Application version | `0.1.0` (`package.json`). LoopForge 2.0 is the strategic direction. |
| Current development phase | Phase 01 - Musical Foundation, implemented and technically verified. |
| Most recently completed implementation | [Phase 01](phases/phase-01-musical-foundation.md). |
| Application baseline | `3b7e09e` (Security updates), with governance commit `bebfb9d`, plus Phase 01 changes in this working tree. |
| Recommended next phase | Phase 02 - Playback & Export after user evaluation and separate authorization. |

## Implementation state

LoopForge now uses `GeneratedLoop` schema 2 as its canonical musical document for the editor, playback, persistence and export. Stable MIDI note and drum identities, individual velocities, precise beat positions, duration and expressive metadata survive editing and saving. Harmony spans distinguish root, quality, intended bass and voicing. Melody/bass generation follows actual phrase boundaries; shared groove timing supports straight, swing and triplet rhythms. The app supports non-destructive audible-layer changes, deterministic layer rerolls, undo/redo across creative operations, an explicit current tempo control and separate generator settings. Versioned storage validates and migrates legacy documents, protects malformed stored data and rolls back failed backup restoration.

Core workflows for two-/four-bar loops, piano roll, playback, MIDI/WAV exports, manual arrangements, library, lyrics, JSON backups and optional Dropbox backup exchange remain available. No dependencies were added or upgraded. See [Architecture](ARCHITECTURE.md) and [ADR 0002](decisions/0002-musical-document-and-timing.md).

## Verification status

- 30 maintained regression tests passed on Node 22.24.0, with 210 representative seeded settings combinations and a separate 10,000-configuration generation diagnostic.
- TypeScript compilation and production Vite build passed on Node 22.24.0. `dist/` contains the verified local static application. Existing build-size and Browserslist warnings remain.
- Isolated Chrome testing confirmed the creative workflows, legacy data migration and protection, nonzero live sampler signal, accurate fractional scheduling and arrangement tempo changes, silence after mute/stop, and valid MIDI/WAV downloads. Subjective listening could not be completed because the assistant audio-input capability is unavailable. Human musical evaluation is pending.
- Docker daemon access was unavailable for an additional image rehearsal. No deployment was performed. See the [Phase 01 report](phases/phase-01-musical-foundation.md) for baseline results and full verification evidence.

## Known limitations and open questions

- Prior discarded velocities, timings and incorrect harmonic roots cannot be reconstructed. Legacy stored notes and overflow are retained; new generation respects section boundaries.
- WAV still uses separate synths, omits drums and adds a fixed tail. Phase 02 will address renderer parity, exact lengths, sample palette and export/gain management. MIDI retains inherent format precision and channel limits.
- Undo/redo is session-local. Persistent candidate browsing, locks and advanced variations remain Phase 04 work. Composition remains triad/template-based, with future harmonic, rhythmic and song-development improvements in the roadmap.
- The original [evolution assessment](assessments/evolution-assessment-2026-12-19.md) remains unavailable. Phase 01 reproduced the concrete defects described in its brief from the application baseline.
- Existing Vite and Dropbox maintenance concerns and the historical [Nginx security review](../NGINX_SECURITY_UPDATE.md) remain separate tasks. Production deployment state is unverified.

## Handover

Start future tasks with [AGENTS.md](../AGENTS.md). Review the [product vision](PRODUCT_VISION.md), [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md), [decisions](decisions/) and [phase records](phases/). See [CHANGELOG.md](../CHANGELOG.md) for development changes.

Phase 01 awaits the user's practical evaluation of the verified application. Phase 02 - Playback & Export is the recommended next phase and requires separate authorization.
