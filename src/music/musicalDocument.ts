import { Note } from "tonal";
import { DEFAULT_SETTINGS, normalizeLoopSettings } from "./constants";
import {
  requireArray,
  requireBoolean,
  requireId,
  requireInteger,
  requireNumber,
  requireRecord,
  requireString,
  requireUniqueIds,
} from "./documentValidation";
import type { ChordEvent, DrumEvent, GeneratedLoop, LayerToggles, LoopLength, LoopSettings, TimedNote, VariationLineage, VariationStrength } from "./types";

const LAYERS = ["chords", "melody", "bass", "drums"] as const;
const MOODS = ["Balanced", "Dark", "Bright", "Sparse", "Intense", "Calm"];

export function parseLayerToggles(value: unknown): LayerToggles {
  const record = requireRecord(value, "Layer state");
  return {
    chords: requireBoolean(record.chords, "Chord layer"),
    melody: requireBoolean(record.melody, "Melody layer"),
    bass: requireBoolean(record.bass, "Bass layer"),
    drums: requireBoolean(record.drums, "Drum layer"),
  };
}

// Earlier versions had fewer settings. Default absent fields only, and refuse
// invalid values rather than changing the context of a saved idea silently.
export function parseLoopSettings(value: unknown, fallbackLength?: LoopLength, requireComplete = false): LoopSettings {
  const record = value === undefined ? {} : requireRecord(value, "Loop settings");
  const layers = record.layers === undefined ? {} : requireRecord(record.layers, "Layer settings");
  const sequence = record.sequence === undefined ? {} : requireRecord(record.sequence, "Sequence settings");
  const settings = normalizeLoopSettings({
    ...record,
    layers,
    sequence,
    length: record.length ?? fallbackLength ?? DEFAULT_SETTINGS.length,
  } as unknown as Partial<LoopSettings>);

  if (record.composition !== settings.composition) throw new Error("Invalid composition mode.");
  if (typeof settings.key !== "string" || !Note.pitchClass(settings.key) || Note.pitchClass(settings.key) !== settings.key || !MOODS.includes(settings.mood)) {
    throw new Error("Loop key or mood is invalid.");
  }
  for (const key of ["key", "scale", "tempo", "length", "mood", "section"] as const) {
    if ((requireComplete || record[key] !== undefined) && record[key] !== settings[key]) {
      throw new Error(`Invalid loop setting: ${key}.`);
    }
  }
  for (const layer of LAYERS) {
    if (requireComplete || layers[layer] !== undefined) {
      requireBoolean(layers[layer], `${layer} layer`);
    }
  }
  for (const key of Object.keys(settings.sequence) as (keyof LoopSettings["sequence"])[]) {
    if ((requireComplete || sequence[key] !== undefined) && sequence[key] !== settings.sequence[key]) {
      throw new Error(`Invalid sequence setting: ${key}.`);
    }
  }
  return settings;
}

function requirePitchClass(value: unknown, label: string): string {
  const name = requireString(value, label);
  if (!name || Note.pitchClass(name) !== name) {
    throw new Error(`${label} is not a valid pitch class.`);
  }
  return name;
}

function midiPitch(note: string, label: string): number {
  return requireInteger(Note.midi(note), label, 0, 127);
}

function parseTiming(record: Record<string, unknown>, label: string) {
  const time = requireNumber(record.time, `${label} onset`, 0);
  const duration = requireNumber(record.duration, `${label} duration`, Number.MIN_VALUE);
  if (!Number.isFinite(time + duration)) {
    throw new Error(`${label} end is outside its valid numeric range.`);
  }
  return { time, duration };
}

function parsePerformance(record: Record<string, unknown>, label: string) {
  return {
    ...parseTiming(record, label),
    velocity: requireNumber(record.velocity, `${label} velocity`, 0, 1),
    ...(record.nominalTime !== undefined && { nominalTime: requireNumber(record.nominalTime, `${label} nominal onset`, 0) }),
    ...(record.grooveOffset !== undefined && { grooveOffset: requireNumber(record.grooveOffset, `${label} groove offset`, -Infinity) }),
    ...(record.expressiveOffset !== undefined && { expressiveOffset: requireNumber(record.expressiveOffset, `${label} expressive offset`, -Infinity) }),
    ...(record.articulation !== undefined && { articulation: requireString(record.articulation, `${label} articulation`) }),
  };
}

function parseTimedNote(value: unknown, legacyId?: string): TimedNote {
  const record = requireRecord(value, "Note");
  const note = record.note === undefined ? undefined : requireString(record.note, "Note spelling");
  const pitch = legacyId
    ? midiPitch(requireString(note, "Legacy note pitch"), "Legacy note pitch")
    : requireInteger(record.pitch, "MIDI note pitch", 0, 127);
  if (note !== undefined && midiPitch(note, "Note spelling") !== pitch) {
    throw new Error("Note spelling and MIDI pitch disagree.");
  }
  return {
    id: legacyId ?? requireId(record.id, "Note identifier"),
    pitch,
    ...(note !== undefined && { note }),
    ...parsePerformance(record, "Note"),
  };
}

function parseDrum(value: unknown, legacyId?: string): DrumEvent {
  const record = requireRecord(value, "Drum event");
  const instrument = record.instrument;
  if (instrument !== "kick" && instrument !== "snare" && instrument !== "hihat") {
    throw new Error("Unknown drum instrument.");
  }
  return {
    id: legacyId ?? requireId(record.id, "Drum identifier"),
    instrument,
    ...parsePerformance(record, "Drum event"),
  };
}

function getLegacyQuality(root: string, tones: string[]): string {
  const rootPitch = Note.chroma(root) ?? 0;
  const intervals = [...new Set(tones.map((tone) => ((Note.chroma(tone) ?? 0) - rootPitch + 12) % 12))].sort((a, b) => a - b);
  switch (intervals.join(",")) {
    case "0,4,7": return "major";
    case "0,3,7": return "minor";
    case "0,3,6": return "diminished";
    case "0,4,8": return "augmented";
    default: return "unknown";
  }
}

function parseChord(value: unknown, legacyId?: string, legacyBassOctave = 2): ChordEvent {
  const record = requireRecord(value, "Chord");
  const id = legacyId ?? requireId(record.id, "Chord identifier");
  const symbol = requireString(record.symbol, "Chord symbol");
  const timing = parseTiming(record, "Chord");
  const bar = requireInteger(record.bar, "Chord bar", 0, Number.MAX_SAFE_INTEGER);
  const notes = requireArray(record.notes, "Chord notes");
  if (legacyId) {
    const storedRoot = requireString(record.root, "Legacy chord root");
    const root = requirePitchClass(Note.pitchClass(storedRoot), "Legacy chord root");
    // The old root's octave was a marker, and the editor often replaced it
    // with an upper chord pitch. Use the former bass register rule for the
    // missing intended bass target. Existing bass events stay untouched.
    const bassNote = midiPitch(`${root}${legacyBassOctave}`, "Legacy chord bass");
    // The old format stored a common gate and no chord velocity. Preserve
    // note spelling and timing; use the previous live playback velocity.
    const performedNotes = notes.map((note, index) =>
      parseTimedNote({ note, ...timing, velocity: 0.55 }, `${id}:note:${index}`),
    );
    const tones = [...new Set(performedNotes.map((note) => Note.pitchClass(note.note ?? Note.fromMidi(note.pitch))))];
    const harmonicFunction = symbol.match(/^([ivIV]+) \(/)?.[1];
    return {
      id,
      symbol,
      root,
      quality: getLegacyQuality(root, tones),
      ...(harmonicFunction && { harmonicFunction }),
      bassNote,
      tones,
      bar,
      ...timing,
      notes: performedNotes,
    };
  }
  return {
    id,
    symbol,
    root: requirePitchClass(record.root, "Chord root"),
    quality: requireId(record.quality, "Chord quality"),
    ...(record.harmonicFunction !== undefined && { harmonicFunction: requireString(record.harmonicFunction, "Harmonic function") }),
    bassNote: requireInteger(record.bassNote, "Intended chord bass", 0, 127),
    tones: requireArray(record.tones, "Chord tones").map((tone) => requirePitchClass(tone, "Chord tone")),
    bar,
    ...timing,
    notes: notes.map((note) => parseTimedNote(note)),
    ...(record.edited !== undefined && { edited: requireBoolean(record.edited, "Edited chord") }),
  };
}

function parseGeneration(value: unknown): NonNullable<GeneratedLoop["generation"]> {
  const record = requireRecord(value, "Generation metadata");
  const revisions = requireRecord(record.layerRevisions, "Layer revisions");
  const revision = (layer: keyof LayerToggles) => requireInteger(revisions[layer], `${layer} revision`, 0, Number.MAX_SAFE_INTEGER);
  return {
    seed: requireInteger(record.seed, "Generation seed", 0, 0xffffffff),
    engineVersion: requireId(record.engineVersion, "Generation engine version"),
    layerRevisions: {
      chords: revision("chords"),
      melody: revision("melody"),
      bass: revision("bass"),
      drums: revision("drums"),
    },
    ...(record.variation !== undefined && { variation: parseVariationLineage(record.variation) }),
  };
}

export function parseVariationStrength(value: unknown): VariationStrength {
  if (value === "subtle" || value === "moderate" || value === "strong") return value;
  throw new Error("Unknown variation strength.");
}

function parseVariationLineage(value: unknown): VariationLineage {
  const record = requireRecord(value, "Variation lineage");
  return {
    parentLoopId: requireId(record.parentLoopId, "Parent loop identifier"),
    parentRevisionId: requireId(record.parentRevisionId, "Parent revision identifier"),
    seed: requireInteger(record.seed, "Variation seed", 0, 0xffffffff),
    engineVersion: requireId(record.engineVersion, "Variation engine version"),
    strength: parseVariationStrength(record.strength),
    preservedLayers: parseLayerToggles(record.preservedLayers),
    motifId: requireId(record.motifId, "Motif identifier"),
  };
}

export function parseMusicalDocument(value: unknown): GeneratedLoop {
  const record = requireRecord(value, "Musical document");
  const legacy = record.schemaVersion === undefined || record.schemaVersion === 1;
  if (!legacy && record.schemaVersion !== 2) {
    throw new Error("Unsupported musical document version.");
  }
  const id = requireId(record.id, "Loop identifier");
  const totalBeats = requireNumber(record.totalBeats, "Loop duration", 1);
  if (totalBeats !== 8 && totalBeats !== 16) {
    throw new Error("Unsupported loop duration.");
  }
  const settings = parseLoopSettings(record.settings, totalBeats === 8 ? 2 : 4, !legacy);
  if (totalBeats !== settings.length * 4) {
    throw new Error("Loop duration and bar count disagree.");
  }
  if (!legacy) {
    const timeSignature = requireArray(record.timeSignature, "Time signature");
    if (timeSignature.length !== 2 || timeSignature[0] !== 4 || timeSignature[1] !== 4) {
      throw new Error("Unsupported time signature.");
    }
  }
  const legacyId = (layer: string, index: number) => legacy ? `${id}:legacy:${layer}:${index}` : undefined;
  const legacyBassOctave = settings.sequence.register === "high" ? 3 : 2;
  const chords = requireArray(record.chords, "Chords").map((chord, index) => parseChord(chord, legacyId("chord", index), legacyBassOctave));
  const melody = requireArray(record.melody, "Melody").map((note, index) => parseTimedNote(note, legacyId("melody", index)));
  const bass = requireArray(record.bass, "Bass").map((note, index) => parseTimedNote(note, legacyId("bass", index)));
  const drums = legacy && record.drums === undefined
    ? []
    : requireArray(record.drums, "Drums").map((drum, index) => parseDrum(drum, legacyId("drum", index)));
  if (legacy && record.drums === undefined) {
    settings.layers.drums = false;
  }

  // Legacy section generation can contain overlaps or boundary spill. Those
  // are still stored music. New generation constrains its timeline separately.
  requireUniqueIds([...chords, ...chords.flatMap((chord) => chord.notes), ...melody, ...bass, ...drums], "Musical document");
  return {
    schemaVersion: 2,
    id,
    settings,
    totalBeats,
    timeSignature: [4, 4],
    chords,
    melody,
    bass,
    drums,
    ...(record.generation !== undefined && { generation: parseGeneration(record.generation) }),
  };
}
