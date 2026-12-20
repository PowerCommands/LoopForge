# LoopForge architecture

## Current implementation

Updated for [Library export layers](phases/release-1.0.009-library-export-layers.md), 20 December 2026, from baseline `36a6d42`. The application footer displays `1.0.009` and the npm package manifest remains `0.1.0`. See the [Phase 08 record](phases/phase-08-experimental-composition.md) and [ADR 0009](decisions/0009-experimental-composition.md) for controlled experimental composition. See the [Phase 07 record](phases/phase-07-song-sketch-engine.md) and [ADR 0008](decisions/0008-source-based-song-sketches.md) for song section development. Previous musical foundations are described in [ADR 0007](decisions/0007-motif-and-hook-development.md) for motif and hook development, [ADR 0006](decisions/0006-shared-groove-intelligence.md) for groove intelligence, [ADR 0005](decisions/0005-musical-identity-and-variation.md) for variation, [ADR 0004](decisions/0004-shared-harmony-and-voice-leading.md) for harmony, [ADR 0002](decisions/0002-musical-document-and-timing.md) for the musical document and [ADR 0003](decisions/0003-shared-audio-rendering.md) for the shared sampler.

### Technology stack

LoopForge is a client-side React application. Vite builds static assets for a browser using native Web Audio. Musical generation and editing run in the browser, as do MIDI and WAV export and persistence. The repository has no application backend, database server or required AI service.

| Component | Declared range / configuration | Locked version |
| --- | --- | --- |
| React and React DOM | `^18.3.1` | 18.3.1 |
| TypeScript | `^5.7.2`, strict mode, ES2020 target | 5.9.3 |
| Vite | `^5.4.11` | 5.4.21 |
| Vite React plugin | `^4.3.4` | 4.7.0 |
| Tone.js (still locked, unused by the Phase 02 renderer) | `^15.1.22` | 15.1.22 |
| Tonal | `6.20.0` | 6.20.0 |
| `@tonejs/midi` | `^2.0.28` | 2.0.28 |
| Tailwind CSS | `^3.4.17` | 3.4.17 |
| PostCSS / Autoprefixer | `^8.5.8` / `^10.4.27` | 8.5.8 / 10.4.27 |
| Node.js (build and development) | `^22.24.0` in manifest, `22.24.0` in `.nvmrc` | Builder tag pins 22.24.0 |

See [package.json](../package.json), [package-lock.json](../package-lock.json), [TypeScript configuration](../tsconfig.app.json) and [Vite configuration](../vite.config.ts). UI styling also uses `class-variance-authority`, `clsx` and `tailwind-merge`. These versions are repository pins, with release currency and security subject to separate review when dependencies change.

### Application structure and state

| Module | Responsibility |
| --- | --- |
| [main.tsx](../src/main.tsx) | React root, strict mode, theme and confirmation-dialog providers. |
| [App.tsx](../src/App.tsx) | Owns future generation settings, canonical current and saved loop snapshots, independent audible-layer state, Keep selections and variation strength, playback controls, arrangement draft, library, export and view selection. Loop and arrangement history retain independent snapshots for undo and redo. |
| [components/](../src/components/) | Studio shell, sidebars, piano roll, loop summary, arrangement panel, library, lyrics, settings, help and reusable UI controls. |
| [music/](../src/music/) | Musical document types and validation, deterministic generation, rhythmic sequences, editor projection, performance events, musical history, arrangement and library handling. |
| [lib/generation/](../src/lib/generation/) | Drum generation. |
| [playback/](../src/playback/) | Live audio sessions, lookahead and monitoring. |
| [midi/](../src/midi/) and [audio/](../src/audio/) | MIDI serialization, the shared audio timeline, sample loading, voice scheduling and WAV rendering. |
| [lib/appStorage.ts](../src/lib/appStorage.ts), [lib/dropboxSync.ts](../src/lib/dropboxSync.ts) | Browser storage, backups and optional Dropbox integration. |

Source conventions include functional React components, hooks, typed domain interfaces and module-level functions, relative imports, and TypeScript strict checking. The studio, library, lyrics, settings and help views are selected in `App.tsx`. Present state is handled with React hooks and browser storage.

### Generation engine

[generator.ts](../src/music/generator.ts) builds a two- or four-bar loop in 4/4 time. [types.ts](../src/music/types.ts) and [constants.ts](../src/music/constants.ts) define twelve keys, major/minor scales, tempo (60–180 BPM), six moods, five section profiles, generation layer selection and sequence controls.

[harmony.ts](../src/music/harmony.ts) derives a shared, temporary harmonic context from Tonal key and mode data. Mood profiles weight opening degrees, functional transitions, repetition, tonal closure, chord colors, borrowing, inversions and compatible pedals. Tonal constructs chord identities and notes, with selected modal inflections and harmonic minor dominants supplementing the major/minor vocabulary. Chord generation includes simple triads, suspensions, added tones, sevenths and ninths. The chosen harmony is written to the canonical chord spans. A conventional lead-sheet symbol describes the intended root, color and slash bass. Roman degree remains in the historical harmonicFunction field. Bass intent and performed upper-voice inversions are explicit. Chorus attacks share one span and bridge anticipations use two-beat spans.

Chord voicing candidates contain the intended pitch classes and use ascending pitches, register boundaries, bass clearance and spacing costs. Tonal VoiceLeading.path minimizes whole-phrase movement, including the return to the opening chord. Candidate preferences and seeded variation balance common tones, movement and chord spacing.

[partHarmony.ts](../src/music/partHarmony.ts) chooses melody and bass in absolute MIDI pitch from the shared harmonic spans. The generator plans each part's rhythmic triggers in advance so pitch choice can respond to actual upcoming attacks and chord changes. Melody uses phrase contour, local scale inflections, structural chord tones, brief passing tones, anticipations and prepared suspensions with stepwise resolution. Bass anchors the intended bass, uses interval-based supports and approach motion, and respects inversions and pedals. Register and voicing costs give bass, chords and melody room to coexist. Incompatible notes held across a harmonic change release at the boundary.

[sequence.ts](../src/music/sequence.ts) constructs trigger, hold and rest patterns on 8/16-step straight grids or 12/24-step triplet grids. Holds extend the available note gate, and rests stay silent. Later bars vary by evolution and style. [groove.ts](../src/music/groove.ts) defines the common straight, 2:1 eighth-note swing and triplet interpretation used by pitched notes and [drums](../src/lib/generation/drumGenerator.ts). Generator articulation and section offsets are constrained to the actual rhythmic window and section boundaries. Bass generation is monophonic.

[random.ts](../src/music/random.ts) uses a small deterministic integer PRNG with separate layer/revision streams. Generate gets a fresh seed using browser crypto. Studio also accepts a one-time unsigned 32-bit seed through Replay a seed. Explicit seeds reproduce musical events given the same settings and engine version. Each reroll uses the current composition's harmonic, motivic and rhythmic context, stored seed and that layer's next revision. The other layers' events keep their IDs and data. Chord rerolls retain the progression and vary the voicing, articulation and dynamics so the remaining parts still fit. Earlier seed/revision records survive a layer's transition to engine 6.0.0. Legacy documents without a seed receive a stable ID-derived seed when rerolled. Saved performed events remain authoritative. The current ensemble influences the performance of a regenerated layer, so reroll order can affect the result.

### Motif and hook generation

[hook.ts](../src/music/hook.ts) provides a temporary seeded hook plan for the existing generator. It weights melodic, bass and rhythmic focus using mood and sequence style. Short directional or repetitive gestures, recurring rhythmic triggers and contrasting phrase endings develop within two or four bars. Supporting parts use selective omissions to leave room for characteristic gestures. The pitch chooser adapts recurring pitch targets to the available harmony, register and actual neighboring notes. The shared groove stage then realizes the ensemble timing and dynamics.

### Shared groove identity and performance

[grooveIdentity.ts](../src/music/grooveIdentity.ts) derives a temporary description from the canonical loop. Per-bar relationships include primary anchors and accents, bass and drum rhythms, subdivisions and offbeat activity, layer density, and actual bass/kick pairing, anticipation and sustain. Chord voices at the same onset count as a single rhythmic gesture. Groove identity complements the existing motif description.

[groovePerformance.ts](../src/music/groovePerformance.ts) develops the performed events after planning pitches and rhythmic triggers. Drums establish a repeated pulse with selected bass-related responses, conventional or spacious half-time backbeats, and instrument-specific accent shapes. Bass gives selected kicks rhythmic support, leaves complementary gaps and emphasizes sustained and anticipatory notes. Melody phrasing and chord responses consider the actual ensemble's attacks and activity. Six internal performance profiles use mood and context to shape the pocket, articulation and dynamics. The existing controls provide the musical direction.

Shared beat-level deviations and part-specific timing targets are expressed in milliseconds and converted to beats at the current tempo, bounded by the local subdivision. Intentional phrase positions and the straight/swing/triplet mapping remain explicit. Small expressive timing is recalculated from existing nominal positions and offsets to avoid cumulative displacement. The canonical event retains the final onset, duration, velocity and timing provenance. Playback and export use these stored values directly.

Original generation, layer rerolls and all three variation strengths share this stage. Kept or otherwise retained layers supply their actual notes and drum attacks as constraints and are returned in full. An unlocked candidate can preserve material whose timing or structure is irregular. The groove description is derived when needed and requires no new persistent data model or migration.

### Keep and Vary

[motif.ts](../src/music/motif.ts) derives a temporary identity description from the accepted document. Ordered pitched and accompaniment phrases describe relative intervals, contour, nominal and performed rhythmic positions, gate lengths, relative accents, rests, articulation, register, syncopation and harmonic relationships. Harmony describes relative scale-degree motion, function, bass interval and span timing. Drum attacks and the shared groove description characterize rhythmic identity. Phrase recurrence and contextual scoring identify primary and supporting motif references. A deterministic content fingerprint identifies the actual revision, including manual changes, and a relative motif signature identifies its focal material. The description is computed from stored events whenever needed.

[variation.ts](../src/music/variation.ts) develops the current document using shared harmony, motif transformations and groove development. Keep applies to complete layer records, including the intended chord spans and individual performed pitches, durations, velocities and timing metadata. Compatibility decisions treat preserved notes as constraints. Subtle retains nominal structure and pitches while allowing shared pocket interpretation, rank-preserving bounded layer dynamics and safe gate changes. Moderate develops response attacks and endings. Strong derives melodic responses from retained calls, projects bass response pitches from the original riff and uses contrasting accompaniment and rhythm. Kept bass and salient percussion accents guide the placement and spacing of unlocked melodic answers. Variation can retain material where a musical alternative would conflict. Empty layers remain empty. The output is another schema 2 document, with optional variation provenance in `generation`.

Each variation records its parent's loop ID and actual revision fingerprint, the variation seed and engine version, selected strength, kept layers and motif ID. Original generation seed and layer-revision streams continue to support independent rerolls. Parent content and variation input are needed to reproduce an earlier interpretation, since an identifier or seed alone cannot reconstruct manual edits. The complete performed document is always stored. New provenance is optional for older loops and is validated by the existing draft, Library and backup codecs.

### Experimental composition

[experimental.ts](../src/music/experimental.ts) chooses one eligible treatment using a separate seeded stream, mood, style, participating layers and Keep. Initial generation may pass a pedal or dominant approach into the existing harmonic plan before Tonal's cyclic voicing search and part generation. Other treatments use actual candidate phrases and preserved layers. Rerolls and variations use their own revision seeds and actual layer content. Subtle keeps its established performance-only behavior. Moderate targets the last answer bar, Strong and generation can target both answer bars.

The shared groove stage receives the candidate after restoring any kept layers. Eligible response gestures reuse available events, relative pitches, rhythms and gates from the same or another instrument. Transformed pitches use the player's register and the active chord. Expressive offsets follow the common groove mapping. A delayed upper voice uses the existing articulation field so subsequent comping and recoloring recognize a single voicing. Irregular material can constrain or prevent a transformation. No treatment runs during loading, editing, playback or export.

The optional `LoopSettings.composition` in drafts and schema 2 loops accepts `standard` or `experimental`. Absence means Standard and stays absent on older documents. Changing the selector affects the next action and leaves the current snapshot intact. Standard generation and variation use engine 6.0.0 and sketches use 7.0.0. Experimental operations use 8.0.0. The mode on an output records its generation context. It does not imply every retained part was generated in that mode. Actual performed notes and the source revision remain authoritative.

An Experimental sketch applies the selected layer constraints to variation, shaping, cadences and transitions. One contrasting passage can trade one- or two-bar phrases between the strongest voices, reserving the reference bar and the exact source section. The optional `SongSectionMetadata.preservedLayers` contains four validated booleans recording the sketch creation inputs. A later Develop operation uses the current Keep selection and stores it in the loop's variation lineage. Replaying a seed in Studio only reproduces initial generation with matching settings and engine. Section interpretation requires the actual parent, neighbors, strength, Keep state and seed.

### Musical document and editing

`GeneratedLoop` schema version 2 is the authoritative document. It stores the loop identifier, generation metadata when available, musical settings, loop length in quarter-note beats, 4/4 time signature, harmonic spans and performed events.

| Type | Contents and role |
| --- | --- |
| `TimedNote` | Stable ID, absolute MIDI pitch, optional enharmonic spelling, final onset, gate duration and individual velocity. Optional nominal onset, groove and expressive offsets, and articulation preserve generation intent. |
| `ChordEvent` | Stable harmonic span ID, root pitch class, quality, Roman degree where known, lead-sheet symbol (or legacy label), intended bass MIDI pitch, intended chord tones, time, duration and independent performed `TimedNote` records. Actual upper voicing follows performed pitches, while slash bass indicates the intended bass. |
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

[loopHistory.ts](../src/music/loopHistory.ts) tracks current, saved, undo and redo snapshots of immutable musical documents. Explicit generation, variation, tempo changes, and edits/rerolls are undoable. Opening a saved loop restores its musical settings. Generation settings apply to the next full generation. Composition also directs Vary, explicit rerolls, Create Song Sketch and Develop. Current tempo changes the existing loop and audible toggles change monitoring only. Keep constrains Vary and Develop. In Experimental it also constrains sketch creation and disables reroll on those layers. Either Generate action starts fresh and clears Keep. Variation is an edit in the current history context and preserves the saved checkpoint until an explicit save. Saved loops retain their full performed content. Editing context identifiers keep history associated with the correct arrangement entry even when two entries contain the same underlying idea. History is session-local.

### Shared audio rendering

[performance.ts](../src/music/performance.ts) projects individual performed pitches, onsets, durations and velocities. [render.ts](../src/audio/render.ts) converts their absolute beat positions and ends through the section tempo map to the nearest 48 kHz frame. Positive gates get at least one frame. This applies groove once and handles legacy sustains across tempo changes. The resulting audio plan exists for a render or playback session only.

[samples.ts](../src/audio/samples.ts) caches pending and completed local sample loads by URL. An offline decoder allows preload before the first user gesture. Failed loads can be retried independently. A session requires only the samples for its positive-velocity events. The nearest of 17 piano samples from A1 to A5 plays at the equal-tempered semitone ratio for each performed pitch. Kick, snare and hi-hat use the same pitch mapping as MIDI and their own one-shots.

Both audio contexts use the same graph. Each attack gets a dedicated buffer source and velocity envelope, so repeated pitches can overlap independently. Release starts at the performed note end and tapers exponentially then linearly to zero over one second for piano or 0.2 seconds for drums. Sample exhaustion can end a voice earlier. The shared mix applies gain 0.3 and a soft ceiling that stays linear through 0.8 and approaches 0.89 full scale. No per-file normalization changes relative levels.

### Playback

[transport.ts](../src/playback/transport.ts) starts one real-time Web Audio session after a user gesture and sample preparation. An audio-clock marker queues the next loop a second early or advances a four-second scheduling window for one-shot previews and arrangements. The final marker completes the UI after the last release or nominal endpoint, whichever is later. Stop invalidates pending requests and fades a running session over 5 ms before disconnecting its voices. Unmount closes the context.

Studio audible-layer changes restart the current loop with a filtered projection. One-shot previews and arrangements use their complete snapshots. A separate listening gain follows the shared mix. Stored zero remains silent, missing volume defaults to 0.3 and full volume matches the exported signal before device processing.

### MIDI export

[exportMidi.ts](../src/midi/exportMidi.ts) uses `@tonejs/midi` and the performed events directly. It writes named tracks and separate layer channels, General MIDI drums on channel 10 (index 9), the 4/4 time signature and tempo map. Extra voice tracks and available channels preserve gates when identical pitches overlap. MIDI uses a 9600 PPQ timeline; onsets and note ends round once to the nearest MIDI tick, and positive short gates receive at least one tick. Dynamics are encoded at MIDI's seven-bit resolution. A phrase-end marker preserves the nominal arrangement endpoint even when the last note ends earlier. MIDI export includes all stored events by default, independently of monitoring mute. MIDI import is deferred.

### WAV export

[exportWav.ts](../src/audio/exportWav.ts) renders stored layers through the same rack in a dedicated `OfflineAudioContext`. A single loop exports exactly the nearest whole-frame period. Earlier-cycle voices that extend into the exported pass are scheduled as pre-roll and only the final cycle is copied out. A complete arrangement uses one continuous graph, with no cuts between sections, and ends after both the nominal duration and all included releases.

Library passes one optional `LayerToggles` selection to both arrangement export adapters. The existing performance projection applies this selection throughout the arrangement before MIDI track creation or WAV sample scheduling. Section boundaries, tempo changes and saved snapshots are preserved. Studio exports use the complete stored performance.

The encoder writes little-endian interleaved stereo 24-bit PCM at 48 kHz. Scheduling and encoding yield in batches and native rendering runs asynchronously. Studio and Library share export progress, failure reporting and a single active WAV operation. The entire offline float buffer and encoded file need browser memory. Standard RIFF lengths are checked before allocation.

### Arrangements and library

[arrangement.ts](../src/music/arrangement.ts) normalizes and clones generated loops and creates `SavedLoop` records (ID, name, rounded seconds and loop, optional song-section provenance). The arrangement is an ordered list of these snapshots. Users can add, rename, reorder, preview, edit or remove loops. Saving an edited loop updates its corresponding arrangement entry when one is selected. Individual loops can have different tempos. The arrangement duration in the display and export filename rounds the sum of precise nominal section durations once, while playback and export retain their precise boundary positions and final release.

[songSketch.ts](../src/music/songSketch.ts) develops a source document into Standard, Minimal or Progressive song structures. The existing derived musical identity selects the focal motif and the existing variation machinery develops actual source events under harmonic and groove constraints. Section roles guide musical energy, participation, density, register, articulation and phrase endings. Neighboring harmonic and melodic context guides eligible transition edits. A matching section retains the original performed source exactly and is initially kept. New arrangement roles such as pre-chorus or breakdown map to the existing five generation section profiles. Role names and repeated occurrences live in arrangement metadata.

Each sketch entry stores its canonical loop alongside optional `SongSectionMetadata` containing structure, role, occurrence, source loop ID, source fingerprint and motif signature, the original sketch seed, the current section's interpretation seed, sketch engine version and section Keep state. This uses the existing musical document schema. A seed and fingerprint identify development context. Exact reproduction also requires the parent material. Individual section development uses the established variation strength and kept-layer choices and consults adjacent sections. Kept entries and all unrelated entries are retained exactly. The original source remains available in the sketch, and the Studio current loop is preserved when a sketch is created. The user can explicitly edit sections through the existing piano roll. Kept entries open as detached editable copies, or the user can unkeep and reopen a section to change its saved entry. Arrangement-level history supports undo and redo independently of the current loop.

[arrangementLibrary.ts](../src/music/arrangementLibrary.ts) persists `StoredArrangement` records containing ID, name, URL, creation date, tempo, two lyric fields and ordered loop snapshots including song-section metadata. Library arrangements can be reopened in Studio, edited, previewed, exported or deleted. Lyrics are stored with arrangements. Creating a sketch from an existing Library entry starts a new arrangement draft. Draft, Library and backup validation preserve the optional metadata and remain compatible with manual and historical arrangements. Whole-sketch playback and WAV rendering use the existing shared audio graph. MIDI adds named section markers at canonical arrangement offsets for sketch entries.

### Persistence, backups and Dropbox

The application uses browser-local data scoped to the website origin. Relevant storage keys are centralized in [storageKeys.ts](../src/lib/storageKeys.ts), and storage codecs are in [appStorage.ts](../src/lib/appStorage.ts). Some preferences, including autoplay and generation settings, are also written as cookies by `App.tsx`.

| Managed localStorage key | Purpose |
| --- | --- |
| `loop-forge-arrangement-library` | Saved arrangements and lyrics. |
| `loop-forge-studio-draft` | Canonical current and saved loop snapshots, future settings, audible layers, Keep selections, variation strength, arrangement draft and editing IDs. |
| `loop-forge-volume` | Master volume. |
| `loop-forge-theme` | UI theme. |

The [settings workspace](../src/components/SettingsWorkspace.tsx) offers storage inspection, deletion, JSON backup export and restore. Backups have version `2.0.0`, `exportedAt` and a collection of managed key/value pairs. The reader accepts version 1.0.0. [musicalDocument.ts](../src/music/musicalDocument.ts) validates version 2 documents and migrates legacy event records without quantizing their original stored pitches, positions, durations or velocities. Legacy chord velocity defaults to the old live value 0.55 and missing bass intent derives from the stored root and register. Missing drum arrays become empty. Already-lost expressive data and incorrect legacy roots cannot be reconstructed reliably. Legacy boundary spill is retained as stored music. Invalid records prevent automatic replacement of existing saved data and surface a storage error. Restore validates all incoming documents before replacement, rolls back partial failures and provides a recovery backup if rollback itself fails. The backup scope excludes cookies and Dropbox authentication/sync metadata.

Optional Dropbox backup upload and download use [dropboxSync.ts](../src/lib/dropboxSync.ts), the configured public client key in [appSettings.ts](../src/config/appSettings.ts), the browser bridge [public/js/app.js](../public/js/app.js) and its [callback page](../public/auth/dropbox/callback/index.html). OAuth authorization uses PKCE and a popup, with an origin/state-based response and refreshable access tokens. Authentication and sync metadata are stored separately in localStorage. The backup file is `/loop-forge-backup.json` in the app's Dropbox storage. Upload validates the backup before overwriting this file, and download validates before confirmed replacement of managed local data. This is manually initiated backup exchange, with no automatic merge or version reconciliation in the current code.

The cloud integration is optional. Its authorization requires network access, a configured redirect origin and browser crypto support. Protect stored tokens and private musical data. Retain the same application origin during deployment to preserve access to existing browser data.

### Build, deployment and operational history

- [README](../README.md#run-the-app) documents the Node version, `npm ci`, `npm run dev`, and `npm run build` (`tsc -b && vite build`). `npm run preview` is also available for previewing a production build. Development should stay on localhost.
- [Dockerfile](../Dockerfile) builds with `node:22.24.0-alpine`, then serves `dist/` statically from `nginx:1.30.9-alpine3.24-slim`. The runtime applies targeted Alpine upgrades for BusyBox packages and zlib. Node/npm remain in the builder. [nginx.conf](../nginx.conf) listens on port 80, supports document fallback to `index.html` and uses immutable caching for `/assets/`.
- Repository history includes tracked generated `dist/` assets and TypeScript build metadata. Use source and lockfiles to establish current behavior, and produce a fresh verified build for evaluation during implementation phases. Deployment configuration is retained.
- [README](../README.md#publish-docker-container-with-dockube) documents publication from the remote repository through Dockube following verification and deployment approval. The [Nginx security review](../NGINX_SECURITY_UPDATE.md) provides the current archived release review and deployment/rollback procedures, superseding the earlier runtime guidance in [NODE_SECURITY_UPDATE.md](../NODE_SECURITY_UPDATE.md). The reviews contain dated verification evidence, runtime findings and outstanding development-dependency findings. The live production state was not established by those reviews or Phase 00.
- [LICENSE](../LICENSE) contains GNU GPL version 3. Sample provenance is documented in the [piano](../public/samples/piano/README.md) and [drum](../public/samples/drums/README.md) READMEs. The piano README identifies the Salamander set hosted by Tone.js, and the drum README describes repository-generated one-shots. Verify asset-specific licensing and attribution before adding or redistributing material.

### Known architectural limitations

| Finding | Impact and relevant phase |
| --- | --- |
| Legacy musical loss | Older documents may already have flattened dynamics, changed roots, or out-of-bound events. Migration preserves stored evidence; missing original performance cannot be recovered. |
| Audio boundaries and resources | A loop file matches steady repetition. Live playback starts without previous tails. One-shots have finite length and extreme pitches need substantial transposition. Browser memory, audio scheduling under heavy load and output-device processing can affect results. |
| Output format limits | MIDI has finite timing and velocity resolution. Overlapping identical pitches have distinct voice tracks, with channel sharing when necessary for General MIDI drums or when spare channels are exhausted. The canonical document retains original event precision. |
| Musical development | Song sketches and optional experimental responses develop shared hook and groove profiles. Musical roles and transformations use local heuristics, and meter, major/minor controls and two-/four-bar sections remain the current limits. |
| Creative workflow | Loop and arrangement undo/redo history are session-local. Variations and sketch sections carry lightweight lineage. Saving promising interpretations to the arrangement and Library preserves their canonical snapshots across sessions. |
| Verification | `npm test` uses the supported Node built-in test runner with a small local module-resolution hook. `npm run test:audio` compares a real-time Chrome AudioWorklet capture against decoded WAV output. Human listening and DAW evaluation remain essential. |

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

## Modernization scope

Phase 01 established the musical document, Phase 02 aligned playback and audio export, Phase 03 developed harmonic generation using modern Tonal capabilities, Phase 04 added non-destructive related variation, Phase 05 developed shared groove intelligence, Phase 06 developed motif identity and hooks, Phase 07 developed related song structures and Phase 08 added optional Experimental composition. This concludes planned feature development for the current modernization initiative.

Musical Input & AI Workflow is deferred. Practical use and owner feedback will guide any separately authorized changes. See the [roadmap](ROADMAP.md) and [retrospective](MODERNIZATION_RETROSPECTIVE.md).
