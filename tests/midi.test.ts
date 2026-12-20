import { test } from "node:test";
import assert from "node:assert/strict";
import { Midi } from "@tonejs/midi";
import { createArrangementMidi, createLoopMidi } from "../src/midi/exportMidi";
import { createSavedLoop } from "../src/music/arrangement";
import { DEFAULT_SETTINGS } from "../src/music/constants";
import { generateLoop } from "../src/music/generator";
import { createSongSketch } from "../src/music/songSketch";
import type { GeneratedLoop, LayerName, LoopLength } from "../src/music/types";

function emptyLoop(id: string, tempo: number, length: LoopLength): GeneratedLoop {
  return {
    schemaVersion: 2,
    id,
    settings: { ...DEFAULT_SETTINGS, tempo, length },
    totalBeats: length * 4,
    timeSignature: [4, 4],
    chords: [],
    melody: [],
    bass: [],
    drums: [],
  };
}

test("serialized drums preserve GM mapping, triplet timing and overlapping snare gates on channel 10", () => {
  const loop = emptyLoop("drums", 119, 2);
  loop.drums = [
    { id: "snare-2", instrument: "snare", time: 2 / 3, duration: 1 / 12, velocity: 0.41 },
    { id: "kick", instrument: "kick", time: 0, duration: 0.1, velocity: 1 },
    { id: "snare-1", instrument: "snare", time: 1 / 3, duration: 2 / 3, velocity: 0.82 },
    { id: "hat", instrument: "hihat", time: 1, duration: 0.025, velocity: 0.28 },
  ];

  const midi = new Midi(createLoopMidi(loop).toArray());
  assert.deepEqual(midi.tracks.map((track) => track.channel), [9, 9]);
  const notes = midi.tracks.flatMap((track) => track.notes).sort((a, b) => a.ticks - b.ticks);
  assert.deepEqual(notes.map((note) => [note.midi, note.ticks, note.durationTicks]), [
    [36, 0, 960],
    [38, 3200, 6400],
    [38, 6400, 800],
    [42, 9600, 240],
  ]);
  [1, 0.82, 0.41, 0.28].forEach((velocity, index) => {
    assert.ok(Math.abs(notes[index].velocity - velocity) <= 1 / 127);
  });
});

test("arrangement MIDI preserves cross-tempo sustains, independent unisons and a silent last section", () => {
  const fast = emptyLoop("fast", 180, 2);
  const slow = emptyLoop("slow", 60, 4);
  const rest = emptyLoop("rest", 180, 2);
  // A legacy sustain crosses the section boundary. The next section starts
  // the same pitch on both the melody and bass while that note remains held.
  fast.melody = [{ id: "hold", pitch: 60, time: 7.5, duration: 1, velocity: 0.53 }];
  slow.melody = [{ id: "repeat", pitch: 60, time: 0, duration: 0.25, velocity: 0.92 }];
  slow.bass = [{ id: "double", pitch: 60, time: 0, duration: 1.5, velocity: 0.62 }];
  const arrangement = [fast, slow, fast, rest].map((loop, i) => createSavedLoop(loop, String(i)));
  const bytes = createArrangementMidi(arrangement).toArray();
  assert.deepEqual(createArrangementMidi(arrangement).toArray(), bytes);
  const midi = new Midi(bytes);
  const ppq = midi.header.ppq;
  assert.deepEqual(midi.header.tempos.map(({ ticks, bpm }) => [ticks / ppq, Math.round(bpm)]), [
    [0, 180], [8, 60], [24, 180],
  ]);
  assert.equal(midi.header.meta.find((meta) => meta.text === "LoopForge end")?.ticks, 40 * ppq);
  assert.deepEqual(midi.tracks.map((track) => track.name), ["Melody", "Melody voice 2", "Bass"]);
  assert.equal(new Set(midi.tracks.map((track) => track.channel)).size, 3);
  const notes = midi.tracks.flatMap((track) => track.notes);
  assert.deepEqual(notes.map((note) => [note.midi, note.ticks / ppq, note.durationTicks / ppq]), [
    [60, 7.5, 1], [60, 31.5, 1], [60, 8, 0.25], [60, 8, 1.5],
  ]);
  // MIDI stores integral microseconds per beat. Allow one microsecond
  // per elapsed beat when checking decoded wall-clock times.
  assert.ok(Math.abs(notes[0].duration - (0.5 / 3 + 0.5)) <= 1e-6);
  assert.ok(Math.abs(notes[1].time - (8 / 3 + 16 + 7.5 / 3)) <= 32e-6);
  assert.ok(Math.abs(notes[2].time - 8 / 3) <= 8e-6);
});

test("arrangement MIDI exports selected layers across all sections and preserves the timeline", () => {
  const source = generateLoop({ ...DEFAULT_SETTINGS, length: 2, tempo: 150 }, 42023);
  const arrangement = createSongSketch(source, "minimal", 707);
  arrangement[1].loop.settings.tempo = 75;
  arrangement.push(createSavedLoop(emptyLoop("silent ending", 120, 2), "Silent ending"));
  const before = structuredClone(arrangement);
  const bytes = createArrangementMidi(arrangement).toArray();
  const full = new Midi(bytes);
  const allLayers = { chords: true, melody: true, bass: true, drums: true };
  assert.deepEqual(createArrangementMidi(arrangement, allLayers).toArray(), bytes);

  const trackLayer = (track: Midi["tracks"][number]) => track.name.split(" ")[0].toLowerCase() as LayerName;
  const noteData = (tracks: Midi["tracks"]) => tracks.map((track) => ({
    name: track.name,
    notes: track.notes.map(({ midi, ticks, durationTicks, velocity }) => ({ midi, ticks, durationTicks, velocity })),
  }));
  assert.ok(arrangement.filter(({ loop }) => loop.drums.length).length > 1);
  for (const layer of Object.keys(allLayers) as LayerName[]) {
    assert.ok(full.tracks.some((track) => trackLayer(track) === layer));
  }
  const selections = [
    { ...allLayers, chords: false },
    { ...allLayers, melody: false },
    { ...allLayers, bass: false },
    { ...allLayers, drums: false },
    { chords: false, melody: false, bass: false, drums: true },
  ];
  for (const selection of selections) {
    const filtered = new Midi(createArrangementMidi(arrangement, selection).toArray());
    const expected = full.tracks.filter((track) => selection[trackLayer(track)]);
    assert.deepEqual(noteData(filtered.tracks), noteData(expected));
    assert.deepEqual(filtered.header.toJSON(), full.header.toJSON());
  }
  assert.deepEqual(arrangement, before);
});
