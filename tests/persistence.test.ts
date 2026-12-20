import assert from "node:assert/strict";
import test from "node:test";
import {
  APP_STORAGE_KEYS,
  BackupRestoreError,
  createAppBackupPayload,
  loadStudioDraft,
  parseAppBackup,
  readStoredVolume,
  restoreAppBackup,
  saveStudioDraft,
  serializeAppBackup,
  type StudioDraftPayload,
} from "../src/lib/appStorage";
import { cloneGeneratedLoop, normalizeGeneratedLoop, normalizeSavedLoop } from "../src/music/arrangement";
import { createStoredArrangement, loadStoredArrangements, saveStoredArrangements } from "../src/music/arrangementLibrary";
import { DEFAULT_SETTINGS } from "../src/music/constants";
import { applyEditableLoopChanges, createEditableLoopFromGeneratedLoop } from "../src/music/editor";
import { generateLoop, rerollGeneratedLoopLayer } from "../src/music/generator";
import { varyLoop } from "../src/music/variation";
import { createSongSketch, developSongSection } from "../src/music/songSketch";
import type { GeneratedLoop } from "../src/music/types";

class MemoryStorage implements Storage {
  private readonly data = new Map<string, string>();
  failOnceOnKey: string | null = null;
  failEveryWrite = false;

  get length() { return this.data.size; }
  key(index: number) { return [...this.data.keys()][index] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) {
    if (this.failEveryWrite || this.failOnceOnKey === key) {
      this.failOnceOnKey = null;
      throw new Error("Simulated storage write failure");
    }
    this.data.set(key, value);
  }
  removeItem(key: string) { this.data.delete(key); }
  clear() { this.data.clear(); }
}

function canonicalLoop(): GeneratedLoop {
  return {
    schemaVersion: 2,
    id: "inverted-swing",
    settings: {
      ...structuredClone(DEFAULT_SETTINGS),
      key: "G",
      length: 2,
      section: "chorus",
      sequence: { ...DEFAULT_SETTINGS.sequence, groove: "swing" },
    },
    totalBeats: 8,
    timeSignature: [4, 4],
    generation: {
      seed: 230,
      engineVersion: "1",
      layerRevisions: { chords: 0, melody: 1, bass: 0, drums: 3 },
    },
    chords: [
      {
        id: "harmony-0",
        symbol: "I (G-B-D)",
        root: "G",
        quality: "major",
        harmonicFunction: "I",
        tones: ["G", "B", "D"],
        bassNote: 43,
        bar: 0,
        time: 0,
        duration: 4,
        notes: [
          { id: "chord-note-0", pitch: 50, note: "D3", time: 0, duration: 3.75, velocity: 0.63 },
          { id: "chord-note-1", pitch: 55, note: "G3", time: 0.028, duration: 1.25, velocity: 0.52, expressiveOffset: 0.028 },
          { id: "chord-note-2", pitch: 59, note: "B3", time: 0.04, duration: 2.7, velocity: 0.71 },
        ],
        edited: true,
      },
    ],
    melody: [
      { id: "melody-0", pitch: 67, note: "G4", time: 2 / 3 + 0.01, duration: 0.157, velocity: 0.84, nominalTime: 0.5, grooveOffset: 1 / 6, expressiveOffset: 0.01, articulation: "staccato" },
    ],
    bass: [{ id: "bass-0", pitch: 43, note: "G2", time: 1.125, duration: 0.62, velocity: 0.72 }],
    drums: [{ id: "drum-0", instrument: "hihat", time: 3.666, duration: 0.04, velocity: 0.41 }],
  };
}

function draft(loop = canonicalLoop()): StudioDraftPayload {
  return {
    schemaVersion: 2,
    settings: { ...loop.settings, key: "D", mood: "Dark" },
    loop,
    savedLoop: cloneGeneratedLoop(loop),
    savedLoops: [{ id: "kept", name: "Chorus", seconds: 4, loop }],
    arrangementName: "Sketch",
    arrangementUrl: "reference",
    editingArrangementId: null,
    editingSavedLoopId: "kept",
    audibleLayers: { chords: true, melody: false, bass: true, drums: true },
  };
}

function legacyLoop() {
  return {
    id: "legacy",
    totalBeats: 8,
    settings: {
      key: "G",
      scale: "Major",
      tempo: 120,
      length: 2,
      mood: "Balanced",
      layers: { chords: true, melody: true, bass: true },
      sequence: { patternLength: 8, density: "medium", variation: "high", style: "flowing" },
    },
    chords: [
      { symbol: "I (G-B-D)", root: "G2", notes: ["D4", "G4", "B4"], bar: 0, time: 0, duration: 4 },
    ],
    melody: [{ note: "F#4", time: 2 / 3, duration: 0.172, velocity: 0.72 }],
    // Historical section-generation overflow is still recoverable musical data.
    bass: [{ note: "G2", time: 7.9, duration: 0.9, velocity: 0.81 }],
  };
}

test("studio and arrangement round trips preserve events, harmony and musical context", () => {
  const storage = new MemoryStorage();
  const payload = draft();
  saveStudioDraft(payload, storage);
  assert.deepEqual(loadStudioDraft(storage), payload);
  const arrangement = createStoredArrangement("Sketch", "", payload.savedLoops);
  arrangement.text1 = "Original lyric";
  arrangement.text2 = "Second lyric";
  saveStoredArrangements([arrangement], storage);
  assert.deepEqual(loadStoredArrangements(storage), [arrangement]);
  // Snapshots are independent and retain their original expression.
  const edited = cloneGeneratedLoop(payload.loop!);
  edited.melody[0].velocity = 0.99;
  assert.equal(loadStudioDraft(storage)?.loop?.melody[0].velocity, 0.84);
});

test("song sketch draft, Library and backup retain provenance, kept sections and developed performances", () => {
  const source = generateLoop({ ...DEFAULT_SETTINGS, mood: "Dark", section: "chorus" }, 7021);
  const sketch = createSongSketch(source, "standard", 7030);
  const index = sketch.findIndex((entry) => !entry.songSection?.kept);
  assert.ok(index >= 0);
  const developed = developSongSection(sketch, index, "moderate", { chords: false, melody: true, bass: false, drums: false }, 7031);
  const storage = new MemoryStorage();
  const payload = { ...draft(source), savedLoops: developed, editingSavedLoopId: null };
  saveStudioDraft(payload, storage);
  assert.deepEqual(loadStudioDraft(storage), payload);
  const arrangement = createStoredArrangement("Song Sketch", "", developed);
  saveStoredArrangements([arrangement], storage);
  assert.deepEqual(loadStoredArrangements(storage), [arrangement]);
  const restored = new MemoryStorage();
  restoreAppBackup(parseAppBackup(serializeAppBackup(createAppBackupPayload(storage))), restored);
  assert.deepEqual(loadStoredArrangements(restored), [arrangement]);
  assert.deepEqual(loadStudioDraft(restored), payload);
  arrangement.loops[index].songSection!.kept = true;
  assert.equal(developed[index].songSection!.kept, false);

  const malformed = structuredClone(developed[index]);
  const rawLibrary = storage.getItem(APP_STORAGE_KEYS.arrangements);
  (malformed.songSection as unknown as { role: string }).role = "unknown";
  assert.throws(() => normalizeSavedLoop(malformed), /structure or role/);
  assert.throws(() => saveStoredArrangements([{ ...arrangement, loops: [malformed] }], storage), /structure or role/);
  assert.equal(storage.getItem(APP_STORAGE_KEYS.arrangements), rawLibrary);
});

test("experimental settings and sketch locks survive backup alongside older ideas and reject malformed changes", () => {
  const storage = new MemoryStorage();
  const old = generateLoop(DEFAULT_SETTINGS, 12);
  const sketch = createSongSketch(old, "progressive", 81, "experimental", { ...DEFAULT_SETTINGS.layers, drums: false });
  const mixed = { ...draft(old), settings: { ...old.settings, composition: "experimental" as const }, savedLoops: sketch,
    editingSavedLoopId: null };
  saveStudioDraft(mixed, storage);
  const arrangement = createStoredArrangement("Paired ideas", "", sketch);
  saveStoredArrangements([arrangement], storage);
  const backup = serializeAppBackup(createAppBackupPayload(storage));
  const restored = new MemoryStorage();
  restoreAppBackup(parseAppBackup(backup), restored);
  assert.deepEqual(loadStudioDraft(restored), mixed);
  assert.deepEqual(loadStoredArrangements(restored), [arrangement]);
  const invalid = createAppBackupPayload(storage);
  const file = invalid.files.find(({ key }) => key === APP_STORAGE_KEYS.studioDraft)!;
  const malformed = JSON.parse(file.value);
  malformed.settings.composition = "unknown";
  file.value = JSON.stringify(malformed);
  assert.throws(() => restoreAppBackup(invalid, restored), /composition/);
  assert.deepEqual(loadStudioDraft(restored), mixed);
  assert.deepEqual(loadStoredArrangements(restored), [arrangement]);
});

test("generated, edited and rerolled loops survive the actual draft and library codecs", () => {
  const storage = new MemoryStorage();
  const fixtures = [
    { key: "C#", scale: "Minor", mood: "Dark", section: "chorus", length: 2, groove: "triplet" },
    { key: "Eb", scale: "Major", mood: "Intense", section: "bridge", length: 4, groove: "swing" },
    { key: "B", scale: "Major", mood: "Calm", section: "intro", length: 2, groove: "straight" },
  ] as const;
  for (const [index, fixture] of fixtures.entries()) {
    const { groove, ...settings } = fixture;
    const loop = generateLoop({
      ...structuredClone(DEFAULT_SETTINGS),
      ...settings,
      sequence: { ...DEFAULT_SETTINGS.sequence, groove },
    }, 501 + index);
    const editedView = createEditableLoopFromGeneratedLoop(loop);
    const editedNote = editedView.notes.find((note) => note.layer === "melody")!;
    editedNote.pitch += editedNote.pitch < 127 ? 1 : -1;
    const edited = applyEditableLoopChanges(loop, editedView);
    const rerolled = rerollGeneratedLoopLayer(edited, edited.settings, "drums");
    const data = draft(rerolled);
    saveStudioDraft(data, storage);
    assert.deepEqual(loadStudioDraft(storage), data);
    const arrangement = createStoredArrangement("Fixture", "", data.savedLoops);
    saveStoredArrangements([arrangement], storage);
    assert.deepEqual(loadStoredArrangements(storage), [arrangement]);
  }
});

test("Keep and Vary drafts, library arrangements and backups preserve lineage and the original idea", () => {
  const storage = new MemoryStorage();
  const original = generateLoop({ ...DEFAULT_SETTINGS, key: "Eb", scale: "Minor" }, 701);
  const kept = { chords: false, melody: true, bass: false, drums: true };
  const varied = varyLoop(original, "strong", kept, 702);
  const payload: StudioDraftPayload = {
    ...draft(varied),
    savedLoop: original,
    savedLoops: [
      { id: "parent", name: "Original", seconds: 9, loop: original },
      { id: "child", name: "Variation", seconds: 9, loop: varied },
    ],
    preservedLayers: kept,
    variationStrength: "strong",
  };
  saveStudioDraft(payload, storage);
  assert.deepEqual(loadStudioDraft(storage), payload);
  const arrangement = createStoredArrangement("Related ideas", "", payload.savedLoops);
  saveStoredArrangements([arrangement], storage);
  const backup = serializeAppBackup(createAppBackupPayload(storage));
  const restored = new MemoryStorage();
  restoreAppBackup(parseAppBackup(backup), restored);
  assert.deepEqual(loadStudioDraft(restored), payload);
  assert.deepEqual(loadStoredArrangements(restored), [arrangement]);
  assert.deepEqual(varied.melody, original.melody);
  assert.deepEqual(varied.drums, original.drums);
  const invalid = structuredClone(varied);
  invalid.generation!.variation!.seed = -1;
  assert.throws(() => normalizeGeneratedLoop(invalid), /Variation seed/);
});

test("legacy loops migrate without quantization, preserving explicit root and existing boundary spill", () => {
  const original = legacyLoop();
  const migrated = normalizeGeneratedLoop(original);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.chords[0].root, "G");
  assert.equal(migrated.chords[0].quality, "major");
  assert.equal(migrated.chords[0].bassNote, 43);
  assert.equal(migrated.chords[0].harmonicFunction, "I");
  assert.deepEqual(migrated.chords[0].notes.map((note) => note.pitch), [62, 67, 71]);
  assert.ok(migrated.chords[0].notes.every((note) => note.velocity === 0.55));
  assert.deepEqual(
    { time: migrated.melody[0].time, duration: migrated.melody[0].duration, velocity: migrated.melody[0].velocity },
    { time: 2 / 3, duration: 0.172, velocity: 0.72 },
  );
  assert.equal(migrated.melody[0].expressiveOffset, undefined);
  assert.equal(migrated.bass[0].time + migrated.bass[0].duration, original.bass[0].time + original.bass[0].duration);
  assert.deepEqual(migrated.drums, []);
  assert.equal(migrated.settings.layers.drums, false);
  assert.deepEqual(normalizeGeneratedLoop(original), migrated, "migration identifiers are stable");
  assert.deepEqual(normalizeGeneratedLoop(migrated), migrated, "canonical reload is lossless");
  assert.equal(normalizeSavedLoop({ id: "old-saved", name: "Legacy", loop: original }).seconds, 4);
});

test("malformed musical documents are rejected and blocked from replacing recoverable local data", () => {
  const wrongPitch = canonicalLoop();
  wrongPitch.melody[0].pitch = 128;
  assert.throws(() => normalizeGeneratedLoop(wrongPitch), /pitch/);
  const duplicate = canonicalLoop();
  duplicate.bass[0].id = duplicate.melody[0].id;
  assert.throws(() => normalizeGeneratedLoop(duplicate), /duplicate/);
  const invalidDuration = canonicalLoop();
  invalidDuration.drums[0].duration = 0;
  assert.throws(() => normalizeGeneratedLoop(invalidDuration), /duration/);
  assert.throws(() => normalizeGeneratedLoop({ ...canonicalLoop(), schemaVersion: 99 }), /version/);
  assert.throws(() => normalizeGeneratedLoop({ ...canonicalLoop(), melody: null }), /array/);

  const storage = new MemoryStorage();
  const brokenDraft = JSON.stringify({ ...draft(), loop: wrongPitch });
  storage.setItem(APP_STORAGE_KEYS.studioDraft, brokenDraft);
  assert.throws(() => loadStudioDraft(storage));
  assert.throws(() => saveStudioDraft(draft(), storage));
  assert.equal(storage.getItem(APP_STORAGE_KEYS.studioDraft), brokenDraft);

  const valid = createStoredArrangement("Kept", "", draft().savedLoops);
  const rawLibrary = JSON.stringify([valid, { id: "broken", name: "Incomplete" }]);
  storage.setItem(APP_STORAGE_KEYS.arrangements, rawLibrary);
  assert.throws(() => loadStoredArrangements(storage));
  assert.throws(() => saveStoredArrangements([valid], storage));
  assert.equal(storage.getItem(APP_STORAGE_KEYS.arrangements), rawLibrary);
});

test("legacy backup restore validates the entire payload before changing local data", () => {
  const storage = new MemoryStorage();
  saveStudioDraft(draft(), storage);
  storage.setItem(APP_STORAGE_KEYS.theme, "dark");
  storage.setItem(APP_STORAGE_KEYS.dropboxAuth, "private-auth");
  const previous = storage.getItem(APP_STORAGE_KEYS.studioDraft);
  const backup = {
    version: "1.0.0",
    exportedAt: "2026-12-19T00:00:00Z",
    files: [
      { key: APP_STORAGE_KEYS.theme, value: "light" },
      { key: APP_STORAGE_KEYS.studioDraft, value: JSON.stringify({ loop: { ...legacyLoop(), melody: null } }) },
    ],
  };
  assert.throws(() => parseAppBackup(JSON.stringify(backup)));
  assert.throws(() => restoreAppBackup(backup, storage));
  assert.throws(() => parseAppBackup(JSON.stringify({ files: [] })), /version/);
  assert.throws(() => parseAppBackup(JSON.stringify({ ...backup, files: [backup.files[0], backup.files[0]] })), /duplicate/);
  assert.throws(() => parseAppBackup(JSON.stringify({ ...backup, files: [{ key: APP_STORAGE_KEYS.dropboxAuth, value: "private" }] })), /unsupported/);
  assert.equal(storage.getItem(APP_STORAGE_KEYS.theme), "dark");
  assert.equal(storage.getItem(APP_STORAGE_KEYS.studioDraft), previous);

  backup.files[1].value = JSON.stringify({ loop: legacyLoop() });
  restoreAppBackup(parseAppBackup(JSON.stringify(backup)), storage);
  assert.equal(loadStudioDraft(storage)?.loop?.melody[0].time, 2 / 3);
  assert.equal(storage.getItem(APP_STORAGE_KEYS.theme), "light");
  assert.equal(storage.getItem(APP_STORAGE_KEYS.dropboxAuth), "private-auth");
  assert.equal(parseAppBackup(serializeAppBackup(createAppBackupPayload(storage))).version, "2.0.0");
});

test("partial restore failure rolls back every previously changed value", () => {
  const storage = new MemoryStorage();
  saveStudioDraft(draft(), storage);
  storage.setItem(APP_STORAGE_KEYS.theme, "dark");
  storage.setItem(APP_STORAGE_KEYS.volume, "0.5");
  const previous = createAppBackupPayload(storage);
  const incoming = {
    version: "2.0.0",
    exportedAt: previous.exportedAt,
    files: [
      { key: APP_STORAGE_KEYS.studioDraft, value: JSON.stringify(draft({ ...canonicalLoop(), id: "other" })) },
      { key: APP_STORAGE_KEYS.theme, value: "light" },
    ],
  };
  storage.failOnceOnKey = APP_STORAGE_KEYS.theme;
  assert.throws(() => restoreAppBackup(incoming, storage), /Previous local data was restored/);
  assert.deepEqual(createAppBackupPayload(storage).files, previous.files);

  storage.failEveryWrite = true;
  assert.throws(() => restoreAppBackup(incoming, storage), (error) => {
    assert.ok(error instanceof BackupRestoreError);
    assert.deepEqual(error.recoveryBackup.files, previous.files);
    return true;
  });
});

test("fresh volume uses an audible default and deliberate zero is retained", () => {
  const storage = new MemoryStorage();
  assert.equal(readStoredVolume(storage), 0.3);
  storage.setItem(APP_STORAGE_KEYS.volume, "0");
  assert.equal(readStoredVolume(storage), 0);
  storage.setItem(APP_STORAGE_KEYS.volume, "0.82");
  assert.equal(readStoredVolume(storage), 0.82);
  storage.setItem(APP_STORAGE_KEYS.volume, "invalid");
  assert.equal(readStoredVolume(storage), 0.3);
});
