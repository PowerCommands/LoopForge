# LoopForge architecture

## Current implementation

Baseline inspected on 19 December 2026 at Git commit `3b7e09e` (Security updates), with an existing README research reference in the working tree. The application version is `0.1.0`. This section documents source and configuration findings. Runtime test results from earlier work are linked separately.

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
| [App.tsx](../src/App.tsx) | Owns studio settings, current and saved edit state, undo/redo, playback controls, arrangement draft, library, export and view selection. Uses React hooks and effects for state and persistence. |
| [components/](../src/components/) | Studio shell, sidebars, piano roll, loop summary, arrangement panel, library, lyrics, settings, help and reusable UI controls. |
| [music/](../src/music/) | Musical settings and types, generation, rhythmic sequences, editing conversions, arrangement and library handling. |
| [lib/generation/](../src/lib/generation/) | Drum generation. |
| [playback/](../src/playback/) and [lib/audio/](../src/lib/audio/) | Transport scheduling and live instrument samplers. |
| [midi/](../src/midi/) and [audio/](../src/audio/) | MIDI serialization and offline WAV rendering. |
| [lib/appStorage.ts](../src/lib/appStorage.ts), [lib/dropboxSync.ts](../src/lib/dropboxSync.ts) | Browser storage, backups and optional Dropbox integration. |

Source conventions include functional React components, hooks, typed domain interfaces and module-level functions, relative imports, and TypeScript strict checking. The studio, library, lyrics, settings and help views are selected in `App.tsx`. Present state is handled with React hooks and browser storage.

### Generation engine

[generator.ts](../src/music/generator.ts) builds a two- or four-bar loop in 4/4 time. [types.ts](../src/music/types.ts) and [constants.ts](../src/music/constants.ts) define twelve keys, major/minor scales, tempo (60–180 BPM), six moods, five section profiles, layer toggles and sequence controls. Tonal supplies scale notes and pitch operations. Application code selects a Roman-degree progression from mood-specific templates, constructs diatonic triads and applies section-specific chord rhythms (including split/repeated or anticipated chords).

Melody uses chord and scale relationships, a within-loop contour, register choices and accents. Bass uses root, octave, fifth, third and passing-note logic. [sequence.ts](../src/music/sequence.ts) constructs 8- or 16-step trigger/hold/rest patterns, varies later bars and applies evolution and style settings. The generator converts those patterns into beat-based events with groove, articulation and velocity shaping. [drumGenerator.ts](../src/lib/generation/drumGenerator.ts) independently generates kick, snare and hi-hat patterns with style, density, per-bar variation, timing offsets and velocities using the shared loop settings.

Generation uses `Math.random()` with time-based IDs. `rerollGeneratedLoopLayer` supports individual layer rerolls and reuses existing chord events when available for melody/bass generation. Harmony can be rerolled independently, leaving the other enabled layers as they were. Changing layer toggles through `App.tsx` regenerates the loop. Section profiles and rhythmic evolution operate locally within each loop.

### Musical representations and editing

The current system has two musical representations:

| Type | Contents and role |
| --- | --- |
| `GeneratedLoop` | ID, `LoopSettings`, `totalBeats` and arrays of `ChordEvent`, melody/bass `TimedNote` and `DrumEvent`. Used by generation, transport, export and persisted arrangements. |
| `EditableLoop` | ID, settings, `totalBeats`, `totalSteps`, flattened `EditableLoopNote` records and copied drum events. Used for piano-roll editing and current/saved edit state. |

`TimedNote` stores a note name, beat-based start and duration, and velocity. `ChordEvent` stores symbol, root, bar, note names and beat-based start/duration. Chord velocity has no field. `DrumEvent` stores instrument, beat-based start/duration and velocity. `EditableLoopNote` stores ID, layer, MIDI pitch, start step and duration in steps (four steps per beat), with no velocity or harmonic metadata.

```text
LoopSettings → generateLoop / rerollGeneratedLoopLayer → GeneratedLoop
                                                           |
                                        createEditableLoopFromGeneratedLoop
                                                           |
                                                    EditableLoop
                                      (current, saved, undo/redo snapshots)
                                                           |
                                        createGeneratedLoopFromEditableLoop
                                                           |
                            GeneratedLoop → playback / MIDI / WAV / saved data
```

The [editor](../src/music/editor.ts) performs both conversions and note clamping/transposition. [LoopVisualization.tsx](../src/components/LoopVisualization.tsx) renders a piano roll with a derived [visualization model](../src/lib/loopVisualization.ts). Chords, melody and bass support placement, movement, resizing and deletion of notes. Drums are carried through editing as events without a drum piano-roll editing layer. Transposition shifts the pitched layers and key, clamping notes to layer pitch limits. Undo, redo, reset and save use cloned edit snapshots held by `App.tsx`.

`App.tsx` derives current and saved `GeneratedLoop` values from editable snapshots with the current tempo override. Autoplay on generation/reroll can receive the original generated loop directly. Playback, export and the saved studio draft normally use the reconstructed loop. This is a material source of inconsistencies.

### Playback

[transport.ts](../src/playback/transport.ts) exports a shared playback engine around Tone.Transport and Tone.Part. It supports repeating the current loop, previewing a loop once, and playing an arrangement once. It schedules each layer and disposes scheduled parts/events on stop. Arrangement playback offsets events by cumulative beats and schedules tempo changes at loop boundaries. Playback uses a shared piano sampler for chord, melody and bass parts and a drum sampler for kick, snare and hi-hat, each with a volume output. Both load locally served assets from [public/samples/](../public/samples/).

Beat starts and durations are converted to Tone transport strings rounded to sixteenth notes. Chords play at a fixed velocity of 0.55 and melody, bass and drums use stored event velocities. Sample loading and browser audio activation are handled in the playback engine.

### MIDI export

[exportMidi.ts](../src/midi/exportMidi.ts) uses `@tonejs/midi` and Tonal note-to-MIDI conversion. It creates named tracks for present layers, sets 4/4 time, converts beats to ticks at the MIDI header's PPQ and writes the arrangement tempo map. Kick, snare and hi-hat use General MIDI pitches 36, 38 and 42 on channel index 9 (MIDI channel 10). Single-loop and arrangement exports download in the browser.

The exporter adds mood- and index-based velocity adjustments and clamps velocities to 0.35–0.95. It changes chord durations using `Math.max(1, chord.duration - 0.25)`. These export-specific decisions can change the audible performance compared with live playback. MIDI import is a future roadmap item.

### WAV export

[exportWav.ts](../src/audio/exportWav.ts) renders offline with `Tone.Offline`, schedules beat values in seconds using each loop's tempo, and encodes a 16-bit PCM RIFF/WAV download. Its offline rack uses triangle chord, sine melody and square bass synths. It schedules chords, melody and bass only. Each arrangement loop is rendered separately and concatenated, with a 0.35-second tail after the final segment. A single loop also receives a 0.35-second tail. The current offline path therefore produces different instrument sounds, omits drums and adds length beyond the nominal loop duration.

### Arrangements and library

[arrangement.ts](../src/music/arrangement.ts) normalizes and clones generated loops and creates `SavedLoop` records (ID, name, rounded seconds and loop). The arrangement is an ordered list of these snapshots. Users can add, rename, reorder, preview, edit or remove loops. Saving an edited loop updates its corresponding arrangement entry when one is selected. Individual loops can have different tempos. Display/filename durations sum rounded loop durations, while scheduling uses beats or precise seconds.

[arrangementLibrary.ts](../src/music/arrangementLibrary.ts) persists `StoredArrangement` records containing ID, name, URL, creation date, tempo, two lyric fields and ordered loop snapshots. Library arrangements can be reopened in Studio, edited, previewed, exported or deleted. Lyrics are stored with arrangements. The current arrangement model assembles selected loops manually. Cross-section motif identity and automatic development of song sections remain planned improvements.

### Persistence, backups and Dropbox

The application uses browser-local data scoped to the website origin. Relevant storage keys are centralized in [appStorage.ts](../src/lib/appStorage.ts). Some preferences, including autoplay and generation settings, are also written as cookies by `App.tsx`.

| Managed localStorage key | Purpose |
| --- | --- |
| `loop-forge-arrangement-library` | Saved arrangements and lyrics. |
| `loop-forge-studio-draft` | Current and saved loop snapshots, settings, arrangement draft and editing IDs. |
| `loop-forge-volume` | Master volume. |
| `loop-forge-theme` | UI theme. |

The [settings workspace](../src/components/SettingsWorkspace.tsx) offers storage inspection, deletion, JSON backup export and restore. Backups have `version` (`1.0.0`), `exportedAt` and a collection of managed key/value pairs. Restore replaces the managed keys after user confirmation. Normalization supplies defaults for older settings/loops, including absent drum arrays. Undo/redo stacks are in-memory. The current backup scope excludes cookies and Dropbox authentication/sync metadata.

Optional Dropbox backup upload and download use [dropboxSync.ts](../src/lib/dropboxSync.ts), the configured public client key in [appSettings.ts](../src/config/appSettings.ts), the browser bridge [public/js/app.js](../public/js/app.js) and its [callback page](../public/auth/dropbox/callback/index.html). OAuth authorization uses PKCE and a popup, with an origin/state-based response and refreshable access tokens. Authentication and sync metadata are stored separately in localStorage. The backup file is `/loop-forge-backup.json` in the app's Dropbox storage. Upload overwrites this file and download replaces managed local data after confirmation. This is manually initiated backup exchange, with no automatic merge or version reconciliation in the current code.

The cloud integration is optional. Its authorization requires network access, a configured redirect origin and browser crypto support. Protect stored tokens and private musical data. Retain the same application origin during deployment to preserve access to existing browser data.

### Build, deployment and operational history

- [README](../README.md#run-the-app) documents the Node version, `npm ci`, `npm run dev`, and `npm run build` (`tsc -b && vite build`). `npm run preview` is also available for previewing a production build. Development should stay on localhost.
- [Dockerfile](../Dockerfile) builds with `node:22.24.0-alpine`, then serves `dist/` statically from `nginx:1.30.9-alpine3.24-slim`. The runtime applies targeted Alpine upgrades for BusyBox packages and zlib. Node/npm remain in the builder. [nginx.conf](../nginx.conf) listens on port 80, supports document fallback to `index.html` and uses immutable caching for `/assets/`.
- Repository history includes tracked generated `dist/` assets and TypeScript build metadata. Use source and lockfiles to establish current behavior, and produce a fresh verified build for evaluation during implementation phases. Phase 00 leaves generated files and deployment configuration untouched.
- [README](../README.md#publish-docker-container-with-dockube) documents publication from the remote repository through Dockube following verification and deployment approval. The [Nginx security review](../NGINX_SECURITY_UPDATE.md) provides the current archived release review and deployment/rollback procedures, superseding the earlier runtime guidance in [NODE_SECURITY_UPDATE.md](../NODE_SECURITY_UPDATE.md). The reviews contain dated verification evidence, runtime findings and outstanding development-dependency findings. The live production state was not established by those reviews or Phase 00.
- [LICENSE](../LICENSE) contains GNU GPL version 3. Sample provenance is documented in the [piano](../public/samples/piano/README.md) and [drum](../public/samples/drums/README.md) READMEs. The piano README identifies the Salamander set hosted by Tone.js, and the drum README describes repository-generated one-shots. Verify asset-specific licensing and attribution before adding or redistributing material.

### Known architectural limitations

The following findings are from current source inspection. They identify work to validate with fixtures, application testing and listening in subsequent phases.

| Finding | Evidence and impact | Relevant phase |
| --- | --- | --- |
| Lossy editing conversion | `editor.ts` rounds note starts/durations to the quarter-beat grid, drops velocities and reconstructs melody/bass velocities as 0.76/0.84. Chords are regrouped by identical step start/duration, symbols become pitch-class lists, and the lowest note becomes the root. Enharmonic spelling and original harmonic identity can be lost. | 01 |
| Timing and boundary risk | Generator shapes swing, triplets and fractional durations. The editing conversion and `transport.ts` independently round timing. `renderSequenceWindows` uses a four-beat window per chord even for split two-beat chord events in chorus/bridge profiles, so related overlap and loop-boundary behavior need fixture checks. | 01, 02 |
| Reproducibility and preservation | Random generation has no explicit seed; generation and layer changes replace current and saved edit snapshots and clear undo/redo. Single-layer rerolls can retain other parts based on earlier harmony or length. Persistent candidate history and locks are still planned. | 01, 04 |
| Persistence integrity | Studio drafts are saved through the lossy generated/editable conversion. Loader normalization supports some legacy data but is limited; restore deletes and rewrites managed keys sequentially, with no atomic migration/rollback. Protect saved arrangements and legacy backups when changing the model. | 01 |
| Divergent playback/export | Live samplers, offline synths and MIDI velocity/duration transforms differ. WAV lacks drums and has a fixed tail, and separate segment rendering can affect boundaries. | 02 |
| Musical development | Progression templates use scale-derived triads, with no dedicated voice-leading model. Drums and pitched parts generate independently from shared settings. Motif contours are local to loop generation and arrangement assembly is manual. | 03, 05–07 |
| Verification infrastructure | `package.json` defines no automated test script and the repository contains no maintained test suite. Historical temporary regression checks and browser smoke tests are documented in the security reports. | 01 onward |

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

Phase 01 will establish the musical representation and integrity foundation. Phase 02 will align live and offline playback and export. Later phases will evaluate modern Tonal capabilities, non-destructive variation, groove intelligence, motif and song-sketch development, and musical input/interoperability. The specific data schema, timing resolution, migration mechanism and instrument implementation are open technical decisions for their authorized phases. See the [roadmap](ROADMAP.md).

Experimental composition possibilities include constrained Markov processes, candidate ranking, local machine-learning inference and preference-based generation. These are research candidates whose adoption depends on demonstrated creative benefits. The application currently generates music using rule-based and probabilistic code. AI integrations remain optional.
