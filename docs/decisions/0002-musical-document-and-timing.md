# ADR 0002 – Authoritative musical documents and timing

- **Date:** 2026-12-19
- **Status:** Accepted

## Context

Phase 01 must preserve expressive musical events across editing, playback, export and storage. The former grid-based edit snapshots lost fractional timing and velocity, and reconstructed harmonic roots from the lowest performed pitch. Repeated chord attacks also became additional full-bar phrases. See the [Phase 01 record](../phases/phase-01-musical-foundation.md).

## Decision

- Evolve `GeneratedLoop` into schema version 2. Store absolute MIDI notes with stable event IDs, individual velocity, final onset, gate and optional expressive provenance. Store the intended harmonic span, chord quality, root, function, bass and chord tones separately from individual performed notes inside the span. Chord repetitions are performed attacks within a span.
- Use double-precision absolute quarter-note beats in musical documents. Compute positions from musical windows rather than repeatedly accumulating or quantizing durations. Apply a shared groove interpretation during generation. The final onset is authoritative for all outputs; the nominal onset, groove and expressive offsets describe its provenance when available.
- Project the piano roll from canonical events. Apply explicit edits by stable ID and keep untouched events intact. Preserve harmonic intent during manual edits and mark affected spans as edited. The original intent guides later bass generation. A newly inserted chord in a gap with no span creates provisional harmonic intent.
- Keep current content, saved content, future generation settings and audible-layer selection distinct. Use a React reducer with immutable musical snapshots for undo and redo, including new ideas and rerolls. Maintain separate editing contexts for distinct arrangement entries.
- Use a small application-owned seeded PRNG with separate layer/revision streams. Record seed, engine version and revisions. The seed supports reproducible generation while persisted events preserve musical content across engine versions and edits.
- Validate the versioned document at persistence boundaries, migrate legacy stored events with deterministic IDs and documented defaults, and retain malformed raw documents for recovery. Validate backup payloads before replacement and roll back partial restore failures.

## Alternatives considered

| Alternative | Assessment |
| --- | --- |
| Integer ticks as document time | Fixed PPQ gives exact rational subdivisions that divide the resolution. Legacy fractional timings and arbitrary expressive offsets would quantize at migration. Absolute beat doubles preserve existing JSON numbers and are adequate for short loops. MIDI conversion uses 9600 PPQ at export. |
| Store the editor grid as canonical events | Grid-only fields cannot describe independent velocities, arbitrary gates or harmonic intent without rebuilding the complete model. A derived view supports the existing interface while retaining event detail. |
| Add a PRNG or state-management dependency | A compact explicitly passed random source and React reducer satisfy current reproducibility and editing needs. No package maintenance or runtime service is added. A library such as pure-rand could be reconsidered if future generation requires distributions beyond the simple existing choices. |
| Store only seeds for saved ideas | Generator changes and intentional edits would make previously accepted performances unreliable. Preserve the actual events alongside generation provenance. |

## Consequences

- Manual pitch edits can depart from the intended chord. The edited flag records that distinction and leaves the original root and intended bass available for intentional future transformations.
- Standard MIDI timing and velocity are finite-resolution encodings. Live scheduling uses fractional transport positions and exact gate seconds. The canonical document retains original beat values.
- Legacy timing, stored velocity and note spelling survive migration. Missing original expressive detail, damaged historical roots and chord velocities cannot be recovered. The old live chord velocity is the migration default.
- The current 4/4 and two-/four-bar product limits remain. Playback/WAV instrument parity, drum WAV rendering, exact-length audio exports and richer MIDI interoperability remain Phase 02 work.
