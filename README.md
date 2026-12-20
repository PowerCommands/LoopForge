# LoopForge
Generate an editable musical idea, keep the parts you like and develop a song sketch.

## Project documentation

LoopForge 2.0 develops the existing application toward musical idea development and song sketches. Start with the documentation below for the current implementation and development direction.

- [Development instructions](AGENTS.md) – permanent project principles and continuity workflow.
- [Project status](docs/PROJECT_STATUS.md) – current version, phase, verification and recommended next task.
- [Product vision](docs/PRODUCT_VISION.md) – intended creative experience and product direction.
- [Architecture](docs/ARCHITECTURE.md) – current implementation and long-term musical architecture.
- [Roadmap](docs/ROADMAP.md) and [modernization retrospective](docs/MODERNIZATION_RETROSPECTIVE.md) – completed phases and remaining limitations.
- [Phase 08 listening guide](docs/phases/phase-08-experimental-composition.md#listening-guide) – compare the same seeds in Studio.
- [Architectural decisions](docs/decisions/) and [phase records](docs/phases/) – key decisions and completed development work.
- [Historical assessments](docs/assessments/) and [changelog](CHANGELOG.md) – source references and development history.

## Run the app

1. Use Node.js 22.24.0 and install the locked dependencies. With nvm, run

```bash
nvm install
nvm use
npm ci
```

2. Start the development server on localhost.

```bash
npm run dev
```

3. Run musical regression tests and build for production.

```bash
npm test
npm run build
```

On Windows

```
npm.cmd run preview -- --port 4176
```

Preview the verified static build locally with `npm run preview`.

Run `npm run test:audio` separately with Chrome installed. Set `CHROME_BIN` to the browser executable if needed. The test starts an isolated headless browser on localhost, captures live playback inside Web Audio and compares it with decoded WAV files, including a complete generated song sketch. Allow two to three minutes. See the [Phase 02 verification report](docs/phases/phase-02-playback-and-export.md) for measurements and tolerances. After `npm run build`, run `node tests/browser-song-sketch.mjs` to verify the production Studio and Library workflow, persistence and actual MIDI/WAV downloads in isolated Chrome.

## Docker

The `build` stage uses `node:22.24.0-alpine` to compile the Vite app.
The `runtime` stage serves the generated files with `nginx:1.30.9-alpine3.24-slim`.
It applies Alpine security updates to the BusyBox packages and zlib.
Node.js and npm stay in the builder. Keep the Dockerfile and `.nvmrc`
versions aligned with the Node.js minimum in `package.json` and its lockfile.

To refresh the base images, verify the builder version and rebuild the runtime, run

```bash
docker build --pull --no-cache --target build -t loop-forge:builder .
docker run --rm loop-forge:builder node --version
docker build --pull --no-cache --target runtime -t loop-forge:local .
docker run --rm loop-forge:local nginx -v
docker run --rm loop-forge:local nginx -t
```

With Trivy installed, scan the final image with `trivy image --scanners vuln loop-forge:local`.
See the [Nginx security review and Ubuntu deployment and rollback instructions](NGINX_SECURITY_UPDATE.md)
for the verified release archive. Deployment requires separate approval.

Run the container locally on port 8080.

```bash
docker run --rm -p 127.0.0.1:8080:80 loop-forge:local
```

Then open `http://localhost:8080`.

## Publish Docker container with Dockube

This command builds from the remote repository. Publish only after verification
and deployment approval. Record the current production image digest for rollback.

```bash
build https://github.com/PowerCommands/LoopForge.git "loop-forge" --publish --platform=linux/amd64
```

## Help

Loop Forge is built to help you sketch loops quickly, shape them into usable ideas, and assemble those ideas into a simple arrangement without leaving the app.

### Studio

Studio is where you generate one loop at a time. Use the left sidebar to choose key, scale, tempo, loop length, mood, generation layers and sequence settings for the next new idea. Mood influences the harmonic vocabulary and expressive character. Current tempo changes the existing loop. Audible layers control monitoring. Reroll uses the current loop's musical context. Chord reroll varies the voicings and dynamics of the current progression, allowing the retained melody and bass to continue fitting it. Undo can recover the previous idea after Generate or Reroll.

### Experimental composition

Studio defaults to **Standard**. Choose **Experimental** under Generator Settings to explore a different chord, an answer from another instrument or a break in the rhythm. Changing the selector leaves the current idea intact. Generate starts a fresh loop and clears Keep.

Try a Balanced C major verse at 110 BPM with four bars and the default sequence. Open **Replay a seed**, enter `14` and click **Generate from seed**. Switch Composition and repeat with the same seed. Listen for the melody taking over from the bass halfway through bar two. Try `8` for a harmonic turn or `4` for a mirrored melody. Match all settings when replaying. Save edited and developed ideas to the Library to retain the actual performance.

To develop an existing loop, keep a part and try Moderate or Strong **Vary**. Subtle stays close. In Experimental, kept layers also stay intact throughout newly created sketches and their reroll buttons are disabled until you clear Keep. The song structure selector is independent of the composition mode. See the [listening guide](docs/phases/phase-08-experimental-composition.md#listening-guide) for more examples.

### Piano Roll

The Piano Roll shows the current loop as editable notes for chords, melody, and bass. You can move notes, resize them, delete them, transpose the whole loop, and switch the active edit layer without changing the basic timing grid.

### Save And Add

Save stores the current edited loop state so the Current Loop summary follows your latest approved version. Add creates a new named loop in the arrangement from the current Piano Roll so you can build a song structure with several loop ideas.

### Arrangement

The Arrangement panel on the right is where you collect loops into a draft song structure. You can rename loops, drag to reorder them, preview them, reopen a loop for editing, remove loops, and save the arrangement to the library.

### Song Sketch

Generate a promising loop or reopen a saved idea in Studio. In the Arrangement panel, choose Standard, Minimal or Progressive and select **Create Song Sketch**. The sketch develops the current loop into related sections, preserves the source as a kept section and leaves the current loop available for editing. A new sketch starts a new arrangement draft. Replacing an existing draft requires confirmation.

Play the complete arrangement or preview individual sections. Use the section's Keep control to protect a promising version and Develop to explore alternatives for a single section. Develop uses the Studio Keep layer selections and the selected Subtle, Moderate or Strong interpretation. Arrangement Undo and Redo let you compare versions. Open a section in the Piano Roll for manual edits. Kept sections open as separate editable copies. Unkeep and reopen a section to change its saved entry, or use Add to keep an alternative separately. Then save the complete sketch to the Library or export the arrangement.

### Library

Library shows saved arrangements. From there you can reopen an arrangement in Studio, preview its loops, export it, or remove it from local storage.

### Playback and export

Studio exports the current loop or the complete arrangement with every stored layer. In Library, select the layers to include across the entire saved arrangement in either MIDI or WAV format. All four layers are selected when the export dialog opens. Song sketch MIDI includes named section markers. Muting a layer only changes Studio playback. Listening volume affects all previews and leaves downloads unchanged, even at zero. At 100% the app sends the WAV mix level to the audio device.

WAV uses the same local piano and drum samples as playback, in 48 kHz stereo with 24-bit PCM. The loop file fits the bars exactly and includes any release still ringing from the preceding pass. Arrangements play continuously across tempo changes and keep the final release. Choose MIDI for editable notes, dynamics and tempo changes using your own sounds.

### Lyrics

Lyrics lets you attach text to saved arrangements. Choose an arrangement, work on the left and right lyric panes, and keep your words connected to the musical structure you already saved.

### Settings

Settings focuses on storage and maintenance. It is where you inspect app data, backup behavior, Dropbox sync, and the saved arrangement library model.

### Typical Workflow

A common flow is: generate a loop in Studio, refine it in the Piano Roll, Save when the edit is approved, Add it to the Arrangement, repeat for more sections, then save the full arrangement to Library and continue with lyrics or export.

### Future work
GPT-6.3 did a research work on how to improve the application, the analyse is stored in analyse-loop-forge2.txt.

See the [evolution assessment reference](docs/assessments/evolution-assessment-2026-12-19.md) for its preservation status and the [LoopForge 2.0 roadmap](docs/ROADMAP.md) for the approved strategic direction.
