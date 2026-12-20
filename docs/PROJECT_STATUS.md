# LoopForge project status

**Last updated** 2026-12-20

| Item | Status |
| --- | --- |
| Application | `1.0.005` in the footer, following the phase-number convention in [AGENTS.md](../AGENTS.md). The npm package manifest is `0.1.0`. |
| Current phase | [Phase 05 – Groove Intelligence](phases/phase-05-groove-intelligence.md) implemented in the working tree for practical listening evaluation. |
| Baseline | `382db8d`, [Phase 04](phases/phase-04-keep-and-vary.md), approved by the project owner after practical evaluation. |
| Ready for evaluation | Local production build in `dist/`. Use `npm run preview`. |
| Recommended next phase | Phase 06 – Motif & Hook Engine after Phase 05 evaluation and separate authorization. |

## Current implementation

Shared groove identity describes the actual rhythmic anchors, subdivision, accents, bass/drum relationships, articulation, timing and space of a loop. A shared performance stage uses existing mood, density, style, groove and section parameters to develop selective bass/kick coordination, complementary sustain, expressive pocket, accents and accompaniment responses. Original generation, single-layer rerolls and all Keep & Vary strengths use this stage. No additional Studio controls were required.

The authoritative `GeneratedLoop` schema 2 document stores individual timing, pitch, gate, velocity, articulation and optional variation lineage. Generation and variation engines are version 5.0.0, using Tonal 6.20.0 and deterministic streams. Kept layers and unrelated layers during a reroll retain their exact records. Undo and redo compare canonical snapshots. The current draft and Library preserve complete ideas and the draft retains Keep choices and strength. No dependencies changed. The established editing, migration, audio rendering, MIDI/WAV export, Library and backup adapters consume the same canonical events.

See [Architecture](ARCHITECTURE.md), [ADR 0006](decisions/0006-shared-groove-intelligence.md), and earlier [decisions](decisions/).

## Verification

- All 51 baseline tests passed before implementation and the Phase 05 suite passed 57/57 on Node 22.24.0. TypeScript and the local Vite production build passed. Existing Browserslist data warning remains.
- The 144-loop generation/432-variation matrix recorded stronger selected bass/kick coordination, increased sustained bass under kicks, greater drum accent contrast and slightly more pitched space. Each strength retained 2,122/2,122 integer kick/snare attacks. All 673 measured melodic tensions resolved stepwise and all 1,467 variation bass anchors matched intended pitch class. Repeated variation, actual kept pocket adaptation and legacy timing checks passed.
- The Chrome audio suite passed 14 live/WAV comparisons with 841 matched attacks, waveform correlation rounded to 1.0000000 and zero measured lag. Baseline comparisons, monitoring, retry and session checks passed. The isolated production Chrome workflow passed Keep/Vary, playback, editing, rerolls, undo/redo, save/add, Library, actual MIDI/WAV exports, reload and footer `1.0.005`. See the [Phase 05 report](phases/phase-05-groove-intelligence.md).
- An escalated local Docker image build was blocked by permission denied on the Windows Docker engine pipe. No production deployment took place.

## Limitations and next step

- Subjective listening was unavailable. The [Phase 05 report](phases/phase-05-groove-intelligence.md) includes focused listening scenarios. Other browsers, audio devices and DAW imports remain unverified.
- Groove development and Strong call/response use local two-/four-bar heuristics. Edited or highly constrained material can limit transformations. Extended motif development and automatic section development remain future work.
- Undo/redo remains session-local. Persistent selected versions are saved as full Library snapshots. Original parent content is required to reproduce an earlier variation.
- Prior legacy losses cannot be reconstructed. Browser memory, finite sample length, extreme transposition, scheduling under load and MIDI precision remain practical limits. The existing development-dependency findings and Dropbox maintenance concerns remain separate. The original [evolution assessment](assessments/evolution-assessment-2026-12-19.md) remains unavailable and the live production state is unverified.

Start subsequent work with [AGENTS.md](../AGENTS.md). Review the [vision](PRODUCT_VISION.md), [architecture](ARCHITECTURE.md), [roadmap](ROADMAP.md), [decisions](decisions/), [phase records](phases/) and [changelog](../CHANGELOG.md). Await separate authorization for further development.
