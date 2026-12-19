import { Chord, Note } from "tonal";
import { KEY_OPTIONS } from "./constants";
import type { ChordEvent, GeneratedLoop, NoteLayerName, TimedNote } from "./types";

export const PIANO_ROLL_STEPS_PER_BEAT = 4;
const DEFAULT_VELOCITY: Record<NoteLayerName, number> = {
  chords: 0.55,
  melody: 0.76,
  bass: 0.84,
};

export interface EditableLoopNote {
  id: string;
  layer: NoteLayerName;
  pitch: number;
  startStep: number;
  durationSteps: number;
}

// The editor projects canonical performance notes into fractional grid coordinates.
export interface EditableLoop {
  id: string;
  totalBeats: number;
  totalSteps: number;
  notes: EditableLoopNote[];
}

function createEditableNoteId(layer: NoteLayerName): string {
  const random = Array.from(crypto.getRandomValues(new Uint32Array(2)), (value) => value.toString(36)).join("-");
  return `${layer}-edit-${Date.now()}-${random}`;
}

function getPitchName(midi: number): string {
  return Note.fromMidi(midi);
}

function transposePitchClass(pitchClass: string, semitones: number): string {
  const chroma = Note.chroma(pitchClass);

  if (chroma === null) {
    return pitchClass;
  }

  return KEY_OPTIONS[((chroma + semitones) % 12 + 12) % 12];
}

function noteToEditable(layer: NoteLayerName, note: TimedNote): EditableLoopNote {
  return {
    id: note.id,
    layer,
    pitch: note.pitch,
    startStep: note.time * PIANO_ROLL_STEPS_PER_BEAT,
    durationSteps: note.duration * PIANO_ROLL_STEPS_PER_BEAT,
  };
}

function editableToTimedNote(note: EditableLoopNote, original?: TimedNote): TimedNote {
  const time = note.startStep / PIANO_ROLL_STEPS_PER_BEAT;
  const duration = note.durationSteps / PIANO_ROLL_STEPS_PER_BEAT;

  if (!original) {
    return {
      id: note.id,
      pitch: note.pitch,
      note: getPitchName(note.pitch),
      time,
      duration,
      velocity: DEFAULT_VELOCITY[note.layer],
      nominalTime: time,
      grooveOffset: 0,
      expressiveOffset: 0,
    };
  }

  if (note.pitch === original.pitch && time === original.time && duration === original.duration) {
    return original;
  }

  return {
    ...original,
    pitch: note.pitch,
    ...(note.pitch !== original.pitch ? { note: getPitchName(note.pitch) } : {}),
    time,
    duration,
    // Grid movement adopts the new position. Pitch and gate edits retain timing detail.
    ...(time !== original.time ? { nominalTime: time, grooveOffset: 0, expressiveOffset: 0 } : {}),
  };
}

export function createEditableLoopFromGeneratedLoop(loop: GeneratedLoop): EditableLoop {
  return {
    id: loop.id,
    totalBeats: loop.totalBeats,
    totalSteps: loop.totalBeats * PIANO_ROLL_STEPS_PER_BEAT,
    notes: [
      ...loop.chords.flatMap((chord) => chord.notes.map((note) => noteToEditable("chords", note))),
      ...loop.melody.map((note) => noteToEditable("melody", note)),
      ...loop.bass.map((note) => noteToEditable("bass", note)),
    ],
  };
}

function applyNoteLayerChanges(original: TimedNote[], edited: EditableLoopNote[]): TimedNote[] {
  const byId = new Map(edited.map((note) => [note.id, note]));
  const retained = original.flatMap((note) => {
    const replacement = byId.get(note.id);
    byId.delete(note.id);

    return replacement ? [editableToTimedNote(replacement, note)] : [];
  });

  if (byId.size === 0 && retained.length === original.length && retained.every((note, index) => note === original[index])) {
    return original;
  }

  return [...retained, ...Array.from(byId.values(), (note) => editableToTimedNote(note))];
}

function containsOnset(chord: ChordEvent, time: number): boolean {
  return time >= chord.time && time < chord.time + chord.duration;
}

function applyChordChanges(loop: GeneratedLoop, edited: EditableLoopNote[]): ChordEvent[] {
  const byId = new Map(edited.map((note) => [note.id, note]));
  const moved: TimedNote[] = [];
  const chords = loop.chords.map((chord) => {
    const notes = chord.notes.flatMap((note) => {
      const replacement = byId.get(note.id);
      byId.delete(note.id);

      if (!replacement) {
        return [];
      }

      const changed = editableToTimedNote(replacement, note);
      if (changed.time !== note.time && !containsOnset(chord, changed.time)) {
        moved.push(changed);
        return [];
      }

      return [changed];
    });

    return notes.length === chord.notes.length && notes.every((note, index) => note === chord.notes[index])
      ? chord
      : { ...chord, notes, edited: true };
  });

  const added = Array.from(byId.values(), (note) => editableToTimedNote(note));
  for (const note of [...moved, ...added]) {
    const targetIndex = chords.findIndex((chord) => containsOnset(chord, note.time));

    if (targetIndex >= 0) {
      const chord = chords[targetIndex];
      chords[targetIndex] = { ...chord, notes: [...chord.notes, note], edited: true };
      continue;
    }

    // Legacy loops may have no harmony for this position. The first intentionally
    // inserted pitch supplies a provisional root, whose quality is unknown.
    const beatsPerBar = loop.timeSignature[0] * 4 / loop.timeSignature[1];
    const bar = Math.floor(note.time / beatsPerBar);
    const time = Math.max(
      bar * beatsPerBar,
      ...chords.map((chord) => chord.time + chord.duration).filter((end) => end <= note.time),
    );
    const end = Math.min(
      (bar + 1) * beatsPerBar,
      loop.totalBeats,
      ...chords.map((chord) => chord.time).filter((start) => start > note.time),
    );
    const root = Note.pitchClass(getPitchName(note.pitch));
    const bassOctave = loop.settings.sequence.register === "high" ? 3 : 2;
    const provisionalChord: ChordEvent = {
      id: createEditableNoteId("chords"),
      symbol: root,
      root,
      quality: "unknown",
      tones: [root],
      bassNote: (bassOctave + 1) * 12 + note.pitch % 12,
      bar,
      time,
      duration: end - time,
      notes: [note],
      edited: true,
    };
    const nextIndex = chords.findIndex((chord) => chord.time > time);
    chords.splice(nextIndex < 0 ? chords.length : nextIndex, 0, provisionalChord);
  }

  if (chords.length === loop.chords.length && chords.every((chord, index) => chord === loop.chords[index])) {
    return loop.chords;
  }

  return chords;
}

// Opening the piano roll is a pure projection. Only changed view fields patch the
// authoritative document; all harmonic metadata and unaffected events keep their identity.
export function applyEditableLoopChanges(loop: GeneratedLoop, view: EditableLoop): GeneratedLoop {
  if (view.id !== loop.id) {
    return loop;
  }

  const chords = applyChordChanges(loop, view.notes.filter((note) => note.layer === "chords"));
  const melody = applyNoteLayerChanges(loop.melody, view.notes.filter((note) => note.layer === "melody"));
  const bass = applyNoteLayerChanges(loop.bass, view.notes.filter((note) => note.layer === "bass"));

  if (chords === loop.chords && melody === loop.melody && bass === loop.bass) {
    return loop;
  }

  return { ...loop, chords, melody, bass };
}

export function clampEditableNoteToLoop(note: EditableLoopNote, totalSteps: number): EditableLoopNote {
  const durationSteps = Math.min(note.durationSteps > 0 ? note.durationSteps : 1, totalSteps);
  const maxStartStep = Math.max(0, totalSteps - durationSteps);

  return {
    ...note,
    pitch: Math.max(0, Math.min(127, Math.round(note.pitch))),
    startStep: Math.max(0, Math.min(maxStartStep, note.startStep)),
    durationSteps,
  };
}

export function createNewEditableNote(layer: NoteLayerName, pitch: number, startStep: number, totalSteps: number): EditableLoopNote {
  return clampEditableNoteToLoop(
    {
      id: createEditableNoteId(layer),
      layer,
      pitch,
      startStep,
      durationSteps: 1,
    },
    totalSteps,
  );
}

export function transposeGeneratedLoop(loop: GeneratedLoop, semitones: number): GeneratedLoop {
  if (!semitones) {
    return loop;
  }

  const pitches = [
    ...loop.chords.flatMap((chord) => [chord.bassNote, ...chord.notes.map((note) => note.pitch)]),
    ...loop.melody.map((note) => note.pitch),
    ...loop.bass.map((note) => note.pitch),
  ];

  // A global transposition maintains intervals, even when approaching the MIDI limits.
  if (!pitches.every((pitch) => pitch + semitones >= 0 && pitch + semitones <= 127)) {
    return loop;
  }

  const transposeNote = (note: TimedNote): TimedNote => ({
    ...note,
    pitch: note.pitch + semitones,
    note: getPitchName(note.pitch + semitones),
  });
  const chords = loop.chords.map((chord) => {
    const root = transposePitchClass(chord.root, semitones);
    const tones = chord.tones.map((tone) => transposePitchClass(tone, semitones));
    const symbol = Chord.get(chord.symbol).empty
      ? `${chord.harmonicFunction ?? root} (${tones.join("-")})`
      : Chord.transpose(chord.symbol, Note.distance(chord.root, root));

    return {
      ...chord,
      root,
      tones,
      bassNote: chord.bassNote + semitones,
      symbol,
      notes: chord.notes.map(transposeNote),
    };
  });

  return {
    ...loop,
    settings: { ...loop.settings, key: transposePitchClass(loop.settings.key, semitones) },
    chords,
    melody: loop.melody.map(transposeNote),
    bass: loop.bass.map(transposeNote),
  };
}
