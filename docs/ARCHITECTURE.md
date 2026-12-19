# LoopForge architecture

## Current implementation

Updated for Phase 01, 19 December 2026, from application baseline `3b7e09e` and governance commit `bebfb9d`. The application version remains `0.1.0`. See the [Phase 01 record](phases/phase-01-musical-foundation.md) for runtime verification and [ADR 0002](decisions/0002-musical-document-and-timing.md) for the musical document decisions.

### Technology stack

LoopForge is a client-side React application. Vite builds static assets for a browser using Web Audio through Tone.js. Musical generation and editing run in the browser, as do MIDI and WAV export and persistence. The repository has no application backend, database server or required AI service.

| Component | Declared range / configuration | Locked version |
| --- | --- | --- |
| React and React DOM | `^18.3.1` | 18.3.1 |
| TypeScript | `^5.7.2`, strict mode, ES2020 target | 5.9.3 |
| Vite | `^5.4.11` | 5.4.21 |
| Vite React plugin | `^4.3.4` | 4.7.0 |
| Tone.js | `^15.1.22` | 15.1.22 |
| Tonal | `^6.4.2` | 6.4.3 |
| `@tonejs/midi` | `^2.0.28` | 2.0.28 |
| Tailwind CSS | `^3.4.17` | 3.4.17 |
| PostCSS / Autoprefixer | `^8.5.8` / `^10.4.27` | 8.5.8 / 10.4.27 |
| Node.js (build and development) | `^22.24.0` in manifest, `22.24.0` in `.nvmrc` | Builder tag pins 22.24.0 |

See [package.json](../package.json), [package-lock.json](../package-lock.json), [TypeScript configuration](../tsconfig.app.json) and [Vite configuration](../vite.config.ts). UI styling also uses `class-variance-authority`, `clsx` and `tailwind-merge`. These versions are repository pins, with release currency and security subject to separate review when dependencies change.

### Application structure and state

| Module | Responsibility |
| --- | --- |
| [main.tsx](../src/main.tsx) | React root, strict mode, theme and confirmation-dialog providers. |
| [App.tsx](../src/App.tsx) | Owns future generation settings, canonical current and saved loop snapshots, independent audible-layer state, playback controls, arrangement draft, library, export and view selection. A small React reducer manages musical history. |
| [components/](../src/components/) | Studio shell, sidebars, piano roll, loop summary, arrangement panel, library, lyrics, settings, help and reusable UI controls. |
| [music/](../src/music/) | Musical document types and validation, deterministic generation, rhythmic sequences, editor projection, performance events, musical history, arrangement and library handling. |
| [lib/generation/](../src/lib/generation/) | Drum generation. |
| [playback/](../src/playback/) and [lib/audio/](../src/lib/audio/) | Transport scheduling and live instrument samplers. |
| [midi/](../src/midi/) and [audio/](../src/audio/) | MIDI serialization and offline WAV rendering. |
| [lib/appStorage.ts](../src/lib/appStorage.ts), [lib/dropboxSync.ts](../src/lib/dropboxSync.ts) | Browser storage, backups and optional Dropbox integration. |

Source conventions include functional React components, hooks, typed domain interfaces and module-level functions, relative imports, and TypeScript strict checking. The studio, library, lyrics, settings and help views are selected in `App.tsx`. Present state is handled with React hooks and browser storage.

### Generation engine

[generator.ts](../src/music/generator.ts) builds a two- or four-bar loop in 4/4 time. [types.ts](../src/music/types.ts) and [constants.ts](../src/music/constants.ts) define twelve keys, major/minor scales, tempo (60–180 BPM), six moods, five section profiles, generation layer selection and sequence controls. Tonal supplies scale notes and pitch operations. Application code selects a Roman-degree progression from mood-specific templates and constructs diatonic triads. Chorus repeated attacks share a harmonic span; bridge anticipations have actual two-beat harmonic spans. Melody and bass use one phrase window per bar and look up the active harmony at each onset.

[sequence.ts](../src/music/sequence.ts) constructs trigger, hold and rest patterns on 8/16-step straight grids or 12/24-step triplet grids. Holds extend the available note gate, and rests stay silent. Later bars vary by evolution and style. [groove.ts](../src/music/groove.ts) defines the common straight, 2:1 eighth-note swing and triplet interpretation used by pitched notes and [drums](../src/lib/generation/drumGenerator.ts). Generator articulation and section offsets are constrained to the actual rhythmic window and section boundaries. Bass generation is monophonic.

[random.ts](../src/music/random.ts) uses a small deterministic integer PRNG with separate layer/revision streams. A new generation gets a fresh seed using browser crypto. Explicit seeds reproduce musical events given the same settings and engine version. Each reroll uses the current composition's harmonic context, stored seed and that layer's next revision; the other layers' events keep their IDs and data. A seed is generation provenance. Saved performed events remain authoritative.

### Musical document and editing

`GeneratedLoop` schema version 2 is the authoritative document. It stores the loop identifier, generation metadata when available, musical settings, loop length in quarter-note beats, 4/4 time signature, harmonic spans and performed events.

| Type | Contents and role |
| --- | --- |
| `TimedNote` | Stable ID, absolute MIDI pitch, optional enharmonic spelling, final onset, gate duration and individual velocity. Optional nominal onset, groove and expressive offsets, and articulation preserve generation intent. |
| `ChordEvent` | Stable harmonic span ID, root pitch class, quality, Roman function where known, symbol, intended bass MIDI pitch, intended chord tones, time, duration and independent performed `TimedNote` records. Actual voicing and inversion follow performed pitches. |
| `DrumEvent` | Stable ID, instrument (fixed MIDI mapping), onset, duration, velocity and timing metadata. |
| `EditableLoop` | Derived piano-roll projection with stable event IDs, MIDI pitch and fractional grid coordinates. It exists for editing and display. |

The timing unit is a double-precision absolute quarter-note beat. No integer-grid conversion is needed in storage or edit history; the editor's step coordinates are an exact power-of-two scale of this unit. The generator records final performed onset after applying groove once. Output adapters consume this onset. Integer ticks are used at MIDI serialization, where the format requires them. See [ADR 0002](decisions/0002-musical-document-and-timing.md).

```text
Generation / validated saved documents
                |
         GeneratedLoop (schema 2)
                |
         +------+--------------------------+
         |                                 |
   derived editable view            performed event projection
         |                                 |
   patch changed notes              playback / MIDI / WAV
         |
   canonical reducer history / persistence
```

[editor.ts](../src/music/editor.ts) projects note events and applies changes by stable identity. Opening the piano roll performs no mutation. A move, resize, insertion or deletion changes only affected notes. Explicit movement adopts the resulting onset and resets timing offset provenance for that event. Chord editing preserves the intended harmonic plan and marks affected spans edited; a moved note joins the target span where applicable. When no span exists, an inserted pitch creates a provisional unknown-quality span. Bass regeneration uses explicit intended root/bass information. Transposition shifts all pitched events and harmonic metadata together within valid MIDI limits. Drums remain part of the canonical document throughout editing.

[loopHistory.ts](../src/music/loopHistory.ts) tracks current, saved, undo and redo snapshots of immutable musical documents. Explicit generation, tempo changes, and edits/rerolls are undoable. Opening a saved loop restores its musical settings. Generation settings apply to the next full generation; the Current tempo control changes the existing loop, and audible toggles change monitoring only. Saved loops retain their full performed content. Editing context identifiers keep history associated with the correct arrangement entry even when two entries contain the same underlying idea. History is session-local.

### Playback

[performance.ts](../src/music/performance.ts) projects the actual performed pitches, onset, duration and velocity for output adapters. [transport.ts](../src/playback/transport.ts) schedules fractional progression times directly on Tone.Transport and provides exact gates in seconds at the event tempo. The transport applies no additional swing. The same canonical events drive repeating Studio playback, one-shot loop previews and arrangements. Arrangement scheduling uses cumulative musical beats and tempo changes at section boundaries. Monitoring mute filters the live event projection without modifying the document. [sampleRack.ts](../src/lib/audio/sampleRack.ts) caches decoded local piano and drum samples; each playback run owns its sampler and output nodes so stopping or restarting with different audible layers cuts previously scheduled notes. Audio initialization failures are surfaced in Studio. Missing stored monitoring volume defaults to 0.3; explicit zero mutes the output.

### MIDI export

[exportMidi.ts](../src/midi/exportMidi.ts) uses `@tonejs/midi` and the performed events directly. It writes named tracks and separate layer channels, General MIDI drums on channel 10 (index 9), the 4/4 time signature and tempo map. Extra voice tracks and available channels preserve gates when identical pitches overlap. MIDI uses a 9600 PPQ timeline; onsets and note ends round once to the nearest MIDI tick, and positive short gates receive at least one tick. Dynamics are encoded at MIDI's seven-bit resolution. A phrase-end marker preserves the nominal arrangement endpoint even when the last note ends earlier. MIDI export includes all stored events independently of monitoring mute. MIDI import and richer interoperability remain future phases.

### WAV export

[exportWav.ts](../src/audio/exportWav.ts) renders offline with `Tone.Offline`, schedules the same pitched events in seconds using each loop's tempo and encodes a 16-bit PCM RIFF/WAV download. Export gain is independent of monitoring volume (fixed 0.3 in Phase 01). The current rack uses triangle chord, sine melody and square bass synths, with polyphonic voices for overlapping edited notes. Drums are still absent from WAV export. Arrangement loops render separately and concatenate, with a 0.35-second tail after the last segment; single-loop exports also have the tail. Sound parity, drums, exact-length WAV modes and gain management remain Phase 02 work.

### Arrangements and library

[arrangement.ts](../src/music/arrangement.ts) normalizes and clones generated loops and creates `SavedLoop` records (ID, name, rounded seconds and loop). The arrangement is an ordered list of these snapshots. Users can add, rename, reorder, preview, edit or remove loops. Saving an edited loop updates its corresponding arrangement entry when one is selected. Individual loops can have different tempos. Display/filename durations sum rounded loop durations, while scheduling uses beats or precise seconds.

[arrangementLibrary.ts](../src/music/arrangementLibrary.ts) persists `StoredArrangement` records containing ID, name, URL, creation date, tempo, two lyric fields and ordered loop snapshots. Library arrangements can be reopened in Studio, edited, previewed, exported or deleted. Lyrics are stored with arrangements. The current arrangement model assembles selected loops manually. Cross-section motif identity and automatic development of song sections remain planned improvements.

### Persistence, backups and Dropbox

The application uses browser-local data scoped to the website origin. Relevant storage keys are centralized in [storageKeys.ts](../src/lib/storageKeys.ts), and storage codecs are in [appStorage.ts](../src/lib/appStorage.ts). Some preferences, including autoplay and generation settings, are also written as cookies by `App.tsx`.

| Managed localStorage key | Purpose |
| --- | --- |
| `loop-forge-arrangement-library` | Saved arrangements and lyrics. |
| `loop-forge-studio-draft` | Canonical current and saved loop snapshots, future settings, audible layers, arrangement draft and editing IDs. |
| `loop-forge-volume` | Master volume. |
| `loop-forge-theme` | UI theme. |

The [settings workspace](../src/components/SettingsWorkspace.tsx) offers storage inspection, deletion, JSON backup export and restore. Backups have version `2.0.0`, `exportedAt` and a collection of managed key/value pairs. The reader accepts version 1.0.0. [musicalDocument.ts](../src/music/musicalDocument.ts) validates version 2 documents and migrates legacy event records without quantizing their original stored pitches, positions, durations or velocities. Legacy chord velocity defaults to the old live value 0.55 and missing bass intent derives from the stored root and register. Missing drum arrays become empty. Already-lost expressive data and incorrect legacy roots cannot be reconstructed reliably. Legacy boundary spill is retained as stored music. Invalid records prevent automatic replacement of existing saved data and surface a storage error. Restore validates all incoming documents before replacement, rolls back partial failures and provides a recovery backup if rollback itself fails. The backup scope excludes cookies and Dropbox authentication/sync metadata.

Optional Dropbox backup upload and download use [dropboxSync.ts](../src/lib/dropboxSync.ts), the configured public client key in [appSettings.ts](../src/config/appSettings.ts), the browser bridge [public/js/app.js](../public/js/app.js) and its [callback page](../public/auth/dropbox/callback/index.html). OAuth authorization uses PKCE and a popup, with an origin/state-based response and refreshable access tokens. Authentication and sync metadata are stored separately in localStorage. The backup file is `/loop-forge-backup.json` in the app's Dropbox storage. Upload validates the backup before overwriting this file, and download validates before confirmed replacement of managed local data. This is manually initiated backup exchange, with no automatic merge or version reconciliation in the current code.

The cloud integration is optional. Its authorization requires network access, a configured redirect origin and browser crypto support. Protect stored tokens and private musical data. Retain the same application origin during deployment to preserve access to existing browser data.

### Build, deployment and operational history

- [README](../README.md#run-the-app) documents the Node version, `npm ci`, `npm run dev`, and `npm run build` (`tsc -b && vite build`). `npm run preview` is also available for previewing a production build. Development should stay on localhost.
- [Dockerfile](../Dockerfile) builds with `node:22.24.0-alpine`, then serves `dist/` statically from `nginx:1.30.9-alpine3.24-slim`. The runtime applies targeted Alpine upgrades for BusyBox packages and zlib. Node/npm remain in the builder. [nginx.conf](../nginx.conf) listens on port 80, supports document fallback to `index.html` and uses immutable caching for `/assets/`.
- Repository history includes tracked generated `dist/` assets and TypeScript build metadata. Use source and lockfiles to establish current behavior, and produce a fresh verified build for evaluation during implementation phases. Phase 01 produces a fresh local production build for evaluation. Deployment configuration is retained.
- [README](../README.md#publish-docker-container-with-dockube) documents publication from the remote repository through Dockube following verification and deployment approval. The [Nginx security review](../NGINX_SECURITY_UPDATE.md) provides the current archived release review and deployment/rollback procedures, superseding the earlier runtime guidance in [NODE_SECURITY_UPDATE.md](../NODE_SECURITY_UPDATE.md). The reviews contain dated verification evidence, runtime findings and outstanding development-dependency findings. The live production state was not established by those reviews or Phase 00.
- [LICENSE](../LICENSE) contains GNU GPL version 3. Sample provenance is documented in the [piano](../public/samples/piano/README.md) and [drum](../public/samples/drums/README.md) READMEs. The piano README identifies the Salamander set hosted by Tone.js, and the drum README describes repository-generated one-shots. Verify asset-specific licensing and attribution before adding or redistributing material.

### Known architectural limitations

| Finding | Impact and relevant phase |
| --- | --- |
| Legacy musical loss | Older documents may already have flattened dynamics, changed roots, or out-of-bound events. Migration preserves stored evidence; missing original performance cannot be recovered. |
| Live playback and WAV differences | Existing sampler release/tails and offline synths differ, WAV omits drums and adds a tail. Shared live and offline rack, exact-length rendering and gain management belong to Phase 02. |
| Output format limits | MIDI has finite timing and velocity resolution. Overlapping identical pitches have distinct voice tracks, with channel sharing when necessary for General MIDI drums or when spare channels are exhausted. The canonical document retains original event precision. |
| Musical development | Existing progression templates remain triad-based. Dedicated voice leading, real instrumental interaction, persistent motifs and song development remain Phases 03, 05–07. |
| Creative workflow | Undo/redo history is session-local. Persistent candidate browsing, comparison, locks and advanced variations remain Phase 04. |
| Verification | `npm test` uses the supported Node built-in test runner with a small local module-resolution hook. Numerical tests and browser checks complement future human listening and creative evaluation. |

## Approved architectural direction

The following are architectural objectives approved in [ADR 0001](decisions/0001-loopforge-2-strategic-direction.md). They guide incremental development while retaining the browser stack.

```text
Musical idea
    |
Harmony and motif plan
    |
Phrase and section plan
    |
Instrumental parts
    |
Expressive performance
    |
Canonical musical events
    |
    +-- Playback
    +-- MIDI export
    +-- WAV export
```

- Establish one authoritative musical representation, preserving pitch, timing, duration, dynamics and harmonic identity losslessly. Distinguish shared musical structure from expressive performance.
- Derive editing views and output adapters from canonical events. Make intentional quantization and expressive decisions explicit, with undoable edits and shared performance semantics.
- Preserve existing saved ideas and backup compatibility through safe, verified migrations. Enable reproducible generation using deterministic inputs where appropriate.
- Preserve musical identity when exploring variations, planning motifs and developing related sections. Incrementally evolve the current generation, editor, playback and export code.

## Planned improvements and experimental possibilities

Phase 01 establishes the musical representation and integrity foundation. Phase 02 will align live and offline playback and export. Later phases will evaluate modern Tonal capabilities, non-destructive variation, groove intelligence, motif and song-sketch development, and musical input/interoperability. The specific data schema, timing resolution, migration mechanism and instrument implementation are open technical decisions for their authorized phases. See the [roadmap](ROADMAP.md).

Experimental composition possibilities include constrained Markov processes, candidate ranking, local machine-learning inference and preference-based generation. These are research candidates whose adoption depends on demonstrated creative benefits. The application currently generates music using rule-based and probabilistic code. AI integrations remain optional.
