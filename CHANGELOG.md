# Changelog

Development changes and their relevant verification are recorded here. See [project status](docs/PROJECT_STATUS.md) for the current handover and [phase records](docs/phases/) for durable implementation history.

## Unreleased – LoopForge 2.0 development cycle

### 2026-12-19 – Phase 00

- Established permanent development instructions and the product vision for musical idea development.
- Documented the current architecture, strategic decision, Phase 01–09 roadmap and persistent development continuity workflow.
- Added the initial phase record and historical assessment reference. The original assessment remains unavailable.
- Added navigation from the README while preserving the existing help and security documentation.
- Documentation-only change. The application version remains `0.1.0`.

See [Phase 00 record](docs/phases/phase-00-project-governance.md).

## Earlier development (version 0.1.0 baseline)

The following selected milestones are drawn from repository Git history and existing security reviews. They describe development history rather than a new application release.

- 2026-12-19 (`e68354e`, `3b7e09e`) – Node builder and Nginx runtime security maintenance. See [Node.js security update](NODE_SECURITY_UPDATE.md) and [Nginx security update](NGINX_SECURITY_UPDATE.md) for version decisions and verification.
- 2026-04-10 (`afb090a`) – WAV export fix.
- 2026-03-28 (`a02d0a5`, `88c4a28`, `1b414d4`) – Drum layer, separate layer randomization and piano playback.
- 2026-03-25–26 (`ef8133b`, `9105349`, `46fcea8`) – Piano-roll editing, MIDI transposition and data/backup/cloud-storage work.
