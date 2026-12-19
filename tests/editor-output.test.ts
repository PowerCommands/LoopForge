import { test } from "node:test";
import assert from "node:assert/strict";
import { Midi } from "@tonejs/midi";
import { DEFAULT_SETTINGS } from "../src/music/constants";
import type { GeneratedLoop, TimedNote } from "../src/music/types";
import {
  applyEditableLoopChanges,
  clampEditableNoteToLoop,
  createEditableLoopFromGeneratedLoop,
  createNewEditableNote,
  transposeGeneratedLoop,
} from "../src/music/editor";
import { getPerformanceEvents } from "../src/music/performance";
import { createArrangementMidi, createLoopMidi, MIDI_TICKS_PER_BEAT } from "../src/midi/exportMidi";

function event(id: string, pitch: number, time: number, duration: number, velocity: number): TimedNote {
  return { id, pitch, time, duration, velocity };
}

function fixture(): GeneratedLoop {
  return {
    schemaVersion: 2,
    id: "expression-fixture",
    settings: { ...DEFAULT_SETTINGS, key: "G", length: 2, tempo: 100 },
    timeSignature: [4, 4],
    totalBeats: 8,
    chords: [
      {
        id: "g-major",
        root: "G",
        quality: "major",
        harmonicFunction: "I",
        symbol: "I (G-B-D)",
        bassNote: 43,
        tones: ["G", "B", "D"],
        time: 0,
        duration: 4,
        bar: 0,
        notes: [
          { ...event("D", 50, 0, 3.8, 0.53), note: "D3" },
          event("G", 67, 0.015, 3.53, 0.45),
          event("B", 71, 0.035, 3.65, 0.61),
        ],
      },
    ],
    melody: [
      {
        ...event("phrase-1", 74, 2 / 3 + 0.012, 0.075, 0.43),
        nominalTime: 0.5,
        grooveOffset: 2 / 3 - 0.5,
        expressiveOffset: 0.012,
        articulation: "staccato",
      },
      { ...event("phrase-2", 73, 1.287, 0.564, 0.94), note: "C#5", articulation: "legato" },
    ],
    bass: [event("bass-1", 43, 0.004, 2 / 3, 0.79), event("bass-2", 43, 4.013, 0.43, 0.59)],
    drums: [
      { id: "kick-1", instrument: "kick", time: 0, duration: 0.02, velocity: 0.83 },
      { id: "hat-1", instrument: "hihat", time: 2 / 3, duration: 0.055, velocity: 0.26 },
    ],
  };
}

test("unmodified piano roll projection retains every note and harmonic root losslessly", () => {
  const loop = fixture();
  const snapshot = structuredClone(loop);
  const view = createEditableLoopFromGeneratedLoop(loop);
  const melody = view.notes.find((note) => note.id === "phrase-1")!;
  assert.equal(melody.startStep / 4, loop.melody[0].time);
  assert.equal(melody.durationSteps / 4, loop.melody[0].duration);
  assert.equal(view.notes.find((note) => note.id === "D")?.pitch, 50);
  assert.strictEqual(applyEditableLoopChanges(loop, view), loop);
  assert.deepEqual(loop, snapshot);
  assert.deepEqual(createEditableLoopFromGeneratedLoop(loop), view);
});

test("pitch, time and gate editing touches only the changed event", () => {
  const loop = fixture();
  const view = createEditableLoopFromGeneratedLoop(loop);
  const selected = view.notes.find((note) => note.id === "phrase-1")!;
  const moved = clampEditableNoteToLoop({ ...selected, pitch: 75, startStep: selected.startStep + 1 }, view.totalSteps);
  const edited = applyEditableLoopChanges(loop, {
    ...view,
    notes: view.notes.map((note) => note.id === selected.id ? moved : note),
  });
  assert.equal(edited.melody[0].id, selected.id);
  assert.equal(edited.melody[0].pitch, 75);
  assert.equal(edited.melody[0].time, loop.melody[0].time + 0.25);
  assert.equal(edited.melody[0].duration, loop.melody[0].duration);
  assert.equal(edited.melody[0].velocity, loop.melody[0].velocity);
  assert.equal(edited.melody[0].articulation, loop.melody[0].articulation);
  assert.strictEqual(edited.melody[1], loop.melody[1]);
  assert.strictEqual(edited.chords, loop.chords);
  assert.strictEqual(edited.bass, loop.bass);
  assert.strictEqual(edited.drums, loop.drums);

  const resizeView = createEditableLoopFromGeneratedLoop(edited);
  const resized = applyEditableLoopChanges(edited, {
    ...resizeView,
    notes: resizeView.notes.map((note) => note.id === selected.id ? { ...note, durationSteps: 3 } : note),
  });
  assert.equal(resized.melody[0].duration, 0.75);
  assert.equal(resized.melody[0].time, edited.melody[0].time);
  assert.strictEqual(resized.melody[1], loop.melody[1]);
});

test("an edited inversion keeps the intended G harmony and bass independently of voicing", () => {
  const loop = fixture();
  const view = createEditableLoopFromGeneratedLoop(loop);
  const edited = applyEditableLoopChanges(loop, {
    ...view,
    notes: view.notes.map((note) => note.id === "D" ? { ...note, pitch: 48 } : note),
  });
  const chord = edited.chords[0];
  assert.equal(chord.root, "G");
  assert.equal(chord.quality, "major");
  assert.equal(chord.bassNote, 43);
  assert.equal(chord.symbol, loop.chords[0].symbol);
  assert.equal(chord.edited, true);
  assert.strictEqual(chord.notes[1], loop.chords[0].notes[1]);
  assert.equal(chord.notes[0].pitch, 48);

  const transposed = transposeGeneratedLoop(edited, 2);
  assert.equal(transposed.settings.key, "A");
  assert.equal(transposed.chords[0].root, "A");
  assert.equal(transposed.chords[0].bassNote, 45);
  assert.equal(transposed.chords[0].notes[0].pitch, 50);
  assert.equal(transposed.chords[0].notes[0].duration, chord.notes[0].duration);
  assert.strictEqual(transposed.drums, loop.drums);
});

test("manual note addition and deletion keep unrelated notes and valid harmony", () => {
  const loop = fixture();
  const view = createEditableLoopFromGeneratedLoop(loop);
  const newNote = createNewEditableNote("chords", 69, 3, view.totalSteps);
  const next = applyEditableLoopChanges(loop, {
    ...view,
    notes: [...view.notes.filter((note) => note.id !== "B"), newNote],
  });
  assert.equal(next.chords[0].root, "G");
  assert.equal(next.chords[0].notes.length, 3);
  assert.equal(next.chords[0].notes.at(-1)?.id, newNote.id);
  assert.strictEqual(next.chords[0].notes[0], loop.chords[0].notes[0]);
  assert.strictEqual(next.melody, loop.melody);
});

test("the first added chord pitch in a gap creates provisional harmony without guessing a triad", () => {
  const loop = fixture();
  const view = createEditableLoopFromGeneratedLoop(loop);
  const newNote = createNewEditableNote("chords", 83, 18, view.totalSteps);
  const next = applyEditableLoopChanges(loop, { ...view, notes: [...view.notes, newNote] });
  assert.strictEqual(next.chords[0], loop.chords[0]);
  assert.equal(next.chords[1].root, "B");
  assert.equal(next.chords[1].quality, "unknown");
  assert.equal(next.chords[1].bassNote, 47);
  assert.equal(next.chords[1].time, 4);
  assert.equal(next.chords[1].duration, 4);
  assert.equal(next.chords[1].notes[0].pitch, 83);
});

test("playback performance events retain fractional gates and mute only the chosen performance layer", () => {
  const loop = fixture();
  const before = structuredClone(loop);
  const events = getPerformanceEvents(loop, 8);
  const kick = events.find((note) => note.id === "kick-1")!;
  const melody = events.find((note) => note.id === "phrase-1")!;
  assert.equal(kick.pitch, 36);
  assert.equal(kick.duration, 0.02);
  assert.equal(melody.time, 8 + loop.melody[0].time);
  assert.equal(melody.duration, loop.melody[0].duration);
  assert.equal(melody.velocity, loop.melody[0].velocity);

  const audible = getPerformanceEvents(loop, 8, { chords: false, melody: true, bass: true, drums: true });
  assert.deepEqual(audible, events.filter((event) => event.layer !== "chords"));
  assert.deepEqual(loop, before);
});

test("performed notes schedule chronologically even when an edit leaves stored order unchanged", () => {
  const loop = fixture();
  const view = createEditableLoopFromGeneratedLoop(loop);
  const edited = applyEditableLoopChanges(loop, {
    ...view,
    notes: view.notes.map((note) => note.id === "phrase-1" ? { ...note, startStep: 12 } : note),
  });
  assert.equal(edited.melody[0].id, "phrase-1");
  assert.equal(edited.melody[1].id, "phrase-2");
  const scheduledMelody = getPerformanceEvents(edited).filter((note) => note.layer === "melody");
  assert.deepEqual(scheduledMelody.map((note) => note.id), ["phrase-2", "phrase-1"]);
  assert.strictEqual(edited.melody[1], loop.melody[1]);
});

test("serialized MIDI preserves individual pitches, timing, velocity and short events within MIDI precision", () => {
  const loop = fixture();
  const midi = new Midi(createLoopMidi(loop).toArray());
  assert.equal(midi.header.ppq, MIDI_TICKS_PER_BEAT);
  assert.equal(midi.header.tempos[0].bpm, loop.settings.tempo);
  assert.deepEqual(midi.header.timeSignatures[0].timeSignature, [4, 4]);
  assert.equal(midi.header.meta.find((meta) => meta.text === "LoopForge end")?.ticks, loop.totalBeats * MIDI_TICKS_PER_BEAT);

  const events = getPerformanceEvents(loop);
  for (const layer of ["chords", "melody", "bass", "drums"] as const) {
    const track = midi.tracks.find((entry) => entry.name.toLowerCase() === layer)!;
    const expected = events.filter((note) => note.layer === layer).sort((a, b) => a.time - b.time);
    assert.equal(track.notes.length, expected.length);
    expected.forEach((event, index) => {
      const note = track.notes[index];
      assert.equal(note.midi, event.pitch);
      assert.ok(Math.abs(note.ticks / midi.header.ppq - event.time) <= 0.5 / midi.header.ppq);
      assert.ok(Math.abs(note.durationTicks / midi.header.ppq - event.duration) <= 1 / midi.header.ppq);
      assert.ok(Math.abs(note.velocity - event.velocity) <= 1 / 127);
      assert.ok(note.durationTicks > 0);
    });
  }
  assert.equal(midi.tracks.find((track) => track.name === "Drums")?.channel, 9);
  assert.equal(new Set(midi.tracks.map((track) => track.channel)).size, 4);
});

test("arrangement MIDI offsets each phrase and writes tempo changes at section boundaries", () => {
  const first = fixture();
  const second = { ...fixture(), settings: { ...first.settings, tempo: 120 } };
  const midi = new Midi(createArrangementMidi([
    { id: "first", name: "First", seconds: 5, loop: first },
    { id: "second", name: "Second", seconds: 4, loop: second },
  ]).toArray());

  assert.equal(midi.header.tempos[1].ticks, 8 * midi.header.ppq);
  assert.equal(midi.header.tempos[1].bpm, 120);
  const track = midi.tracks.find((entry) => entry.name === "Melody")!;
  assert.equal(track.notes.length, 4);
  assert.equal(track.notes[2].ticks, track.notes[0].ticks + 8 * midi.header.ppq);
  assert.equal(track.notes[2].durationTicks, track.notes[0].durationTicks);
  assert.equal(midi.header.meta.find((meta) => meta.text === "LoopForge end")?.ticks, 16 * midi.header.ppq);
});

test("independent MIDI voices retain overlapping notes of identical pitch and unequal gates", () => {
  const loop = fixture();
  loop.melody = [
    event("sustain", 60, 0, 3, 0.41),
    event("repeated-pitch", 60, 1, 0.125, 0.78),
    event("barely-audible", 60, 3.5, 0.00005, 0.002),
    event("silence", 61, 4, 1, 0),
  ];
  const midi = new Midi(createLoopMidi(loop).toArray());
  const melodyTracks = midi.tracks.filter((track) => track.name.startsWith("Melody"));
  const notes = melodyTracks.flatMap((track) => track.notes).sort((a, b) => a.ticks - b.ticks);
  assert.equal(melodyTracks.length, 2);
  assert.notEqual(melodyTracks[0].channel, melodyTracks[1].channel);
  assert.equal(notes.length, 3);
  assert.equal(notes[0].durationTicks, 3 * midi.header.ppq);
  assert.equal(notes[1].ticks, midi.header.ppq);
  assert.equal(notes[1].durationTicks, 0.125 * midi.header.ppq);
  assert.equal(notes[2].durationTicks, 1);
  assert.equal(notes[2].velocity, 1 / 127);
});
