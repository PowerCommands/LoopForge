# LoopForge project status

**Last updated:** 2026-12-19

| Item | Status |
| --- | --- |
| Application version | `0.1.0` (`package.json`). LoopForge 2.0 is the strategic direction. |
| Current development phase | Phase 00 – Project Governance & Documentation, complete. |
| Most recently completed phase | [Phase 00](phases/phase-00-project-governance.md). |
| Latest application baseline | `3b7e09e` (Security updates, 2026-12-19). |
| Recommended next phase | Phase 01 – Musical Foundation. Ready to begin upon separate authorization. |

## Implementation state

LoopForge currently generates two- or four-bar major/minor loops with chords, melody, bass and drums, supports piano-roll editing and per-layer rerolls, live playback, MIDI/WAV exports, manual arrangement assembly, a saved-arrangement library, lyrics, JSON backups and optional Dropbox backup exchange. It uses React, TypeScript, Vite, Tone.js, Tonal and a browser-local data model. See [Architecture](ARCHITECTURE.md) for precise implementation details and limitations.

## Recent decisions and work

- Phase 00 established the [permanent agent guidance](../AGENTS.md), [product vision](PRODUCT_VISION.md), [roadmap](ROADMAP.md), [architecture](ARCHITECTURE.md), ADR and phase-record structure, and this handover. Application behavior, dependencies and deployment files are unchanged.
- [ADR 0001](decisions/0001-loopforge-2-strategic-direction.md) approves incremental browser-based evolution, musical idea development, a shared lossless representation as an objective, non-destructive workflows and optional AI integration.
- The December security work updated the Node builder to 22.24.0 and the Nginx runtime to 1.30.9 Alpine Slim with targeted OS package updates. See the [Node.js](../NODE_SECURITY_UPDATE.md) and [Nginx](../NGINX_SECURITY_UPDATE.md) historical reports for the rationale and verification.

## Known issues and open questions

- The editor conversion quantizes pitched notes, loses original dynamics and reconstructs chord identity. Live playback also rounds timing. Current generation uses unseeded randomness. Establish a lossless, reproducible foundation and verify musical timing/harmonic integrity.
- Existing library and backup data need safe migration and restoration when the musical representation changes. The canonical schema, timing resolution, harmonic metadata and migration strategy require Phase 01 investigation.
- WAV renders with separate synths, omits drums and adds a tail. MIDI changes velocities and chord durations. Align outputs with the agreed performance representation in Phase 02.
- Musical regression tests, listening fixtures and dedicated maintained test scripts are absent from the repository. Earlier verification used temporary tests and browser checks.
- The [original evolution assessment](assessments/evolution-assessment-2026-12-19.md) was unavailable. Recover and preserve it when supplied. The Phase 00 brief and actual repository inspection are sufficient to establish the current roadmap and begin Phase 01.
- The security review records outstanding development-dependency findings. Their current status, future upgrades and sample-specific licensing remain separate review items. Production deployment state is unverified.

## Verification status

Phase 00 inspected the source, lockfile, build and deployment configuration, documentation and Git history, checked new documentation links and consistency, and reviewed the changed-file set for documentation-only changes. No build, application runtime tests, listening tests, dependency scans or production deployment were required for this documentation phase.

The [previous security reviews](../NGINX_SECURITY_UPDATE.md) record successful build, image scan, local deployment rehearsal and browser verification in December 2026, with limitations described there and in the preceding [Node.js review](../NODE_SECURITY_UPDATE.md). They are historical evidence for the application baseline. Phase 01 should establish fresh reproducible musical verification, including legacy data fixtures and actual listening as feasible.

## Handover

Start future tasks with [AGENTS.md](../AGENTS.md). Review the [product vision](PRODUCT_VISION.md), [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md), relevant [decisions](decisions/) and [phase records](phases/). See [CHANGELOG.md](../CHANGELOG.md) for development changes.

Next recommended task is Phase 01 – Musical Foundation, subject to separate user authorization. There are no identified governance blockers. The missing historical assessment and technical open questions are recorded above for follow-up.
