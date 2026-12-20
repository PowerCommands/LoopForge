# Version 1.0.009 – Library export layers

**Date:** 20 December 2026. **Baseline:** `36a6d42` (Phase 08).

## Authorized change

Allow the owner to select Chords, Melody, Bass and Drums when exporting a saved arrangement from Library to WAV or MIDI. Apply those choices throughout the arrangement. The export dialog starts with all four layers selected, retains the selection when switching formats and requires at least one layer before download.

Both arrangement export adapters now accept an optional `LayerToggles` selection and reuse the existing performance projection. MIDI retains the original note data for selected layers, tempo map, section markers and nominal endpoint. WAV retains section timing and renders the selected performance and its releases through the shared sampler. The original snapshots remain intact. Studio exports continue to use all stored layers. The footer displays `1.0.009`.

## Verification

- **85/85 Node regression tests** passed on Node 22.24.0, including five MIDI selections across multiple sections with tempo changes and a silent ending. Selected note data, header metadata and source snapshots were preserved.
- TypeScript and the Vite production build passed. The existing preview at port 4176 served the new build, with the HTML, JavaScript, CSS, favicon and browser bridge matching the files in `dist`.
- The isolated production Chrome workflow passed. Library's six-section MIDI export contained 357 notes with all layers and 251 when drums were excluded. All 106 drum notes were omitted, and the remaining notes and metadata matched. Both WAV downloads contained 816,000 frames of 48 kHz stereo 24-bit PCM. The filtered audio differed in each section containing drums. The dialog defaults, selection across format changes, disabled empty selection, saved Library contents, Studio export and footer were verified. No alerts or console errors occurred.
- The separate Chrome audio suite passed five layer selections across variable-tempo sections, including a drum-only ending that became silent with drums excluded. Each WAV matched the frame length and decoded samples of an explicitly isolated reference within 0.000002 full-scale amplitude. All 18 existing live/WAV comparisons passed with 1,716 matched attacks and zero measured lag.

## Next step

Evaluate Library exports in the intended DAW or songwriting workflow. Subjective listening and DAW imports remain to be verified. Further changes require separate authorization.
