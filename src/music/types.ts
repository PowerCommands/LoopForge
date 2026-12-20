export type ScaleType = "Major" | "Minor";
export type Mood = "Balanced" | "Dark" | "Bright" | "Sparse" | "Intense" | "Calm";
export type LoopLength = 2 | 4;
export type Section = "intro" | "verse" | "chorus" | "bridge" | "outro";
export type SongStructure = "standard" | "minimal" | "progressive";
export type SongSectionRole = Section | "pre-chorus" | "breakdown" | "development" | "reprise" | "main-theme";
export type LayerName = "chords" | "melody" | "bass" | "drums";
export type VariationStrength = "subtle" | "moderate" | "strong";
export type CompositionMode = "standard" | "experimental";
export type NoteLayerName = "chords" | "melody" | "bass";
export type SequencePatternLength = 8 | 16;
export type SequenceDensity = "low" | "medium" | "high";
export type SequenceVariation = "low" | "medium" | "high";
export type SequenceEvolution = "static" | "subtle variation" | "developing" | "call & response";
export type SequenceStyle = "straight" | "syncopated" | "flowing" | "arp-like" | "staccato" | "legato" | "pulsing";
export type SequenceGroove = "straight" | "swing" | "triplet";
export type SequenceRegister = "low" | "mid" | "high" | "wide";
export type SequenceStepState = "trigger" | "rest" | "hold";
export type DrumInstrument = "kick" | "snare" | "hihat";

export interface LayerToggles {
  chords: boolean;
  melody: boolean;
  bass: boolean;
  drums: boolean;
}

export interface SequenceSettings {
  patternLength: SequencePatternLength;
  density: SequenceDensity;
  variation: SequenceVariation;
  evolution: SequenceEvolution;
  style: SequenceStyle;
  groove: SequenceGroove;
  register: SequenceRegister;
}

export interface SequencePattern {
  length: SequencePatternLength | 12 | 24;
  steps: SequenceStepState[];
}

export interface LoopSettings {
  /** Absent in earlier documents and equivalent to Standard. */
  composition?: CompositionMode;
  key: string;
  scale: ScaleType;
  tempo: number;
  length: LoopLength;
  mood: Mood;
  section: Section;
  layers: LayerToggles;
  sequence: SequenceSettings;
}

/** Absolute quarter-note positions. Playback and export use time directly. */
export interface MusicalEvent {
  id: string;
  time: number;
  duration: number;
  velocity: number;
  nominalTime?: number;
  grooveOffset?: number;
  expressiveOffset?: number;
  articulation?: string;
}

export interface TimedNote extends MusicalEvent {
  pitch: number;
  /** Optional enharmonic spelling of the MIDI pitch. */
  note?: string;
}

/** Harmonic span with independent performed notes (including repeated attacks). */
export interface ChordEvent {
  id: string;
  symbol: string;
  root: string;
  quality: string;
  harmonicFunction?: string;
  bassNote: number;
  tones: string[];
  bar: number;
  time: number;
  duration: number;
  notes: TimedNote[];
  edited?: boolean;
}

export interface DrumEvent extends MusicalEvent {
  instrument: DrumInstrument;
}

export interface GenerationMetadata {
  seed: number;
  engineVersion: string;
  layerRevisions: Record<LayerName, number>;
  variation?: VariationLineage;
}

/** Provenance of a variation from a specific performed version of its parent. */
export interface VariationLineage {
  parentLoopId: string;
  parentRevisionId: string;
  seed: number;
  engineVersion: string;
  strength: VariationStrength;
  preservedLayers: LayerToggles;
  motifId: string;
}

export interface GeneratedLoop {
  schemaVersion: 2;
  id: string;
  settings: LoopSettings;
  totalBeats: number;
  timeSignature: [4, 4];
  generation?: GenerationMetadata;
  chords: ChordEvent[];
  melody: TimedNote[];
  bass: TimedNote[];
  drums: DrumEvent[];
}

export interface SavedLoop {
  id: string;
  name: string;
  seconds: number;
  loop: GeneratedLoop;
  songSection?: SongSectionMetadata;
}

/** Arrangement-level provenance and creative preservation for a developed song section. */
export interface SongSectionMetadata {
  /** Layer constraints used to create an experimental sketch. */
  preservedLayers?: LayerToggles;
  structure: SongStructure;
  role: SongSectionRole;
  occurrence: number;
  sourceLoopId: string;
  sourceRevisionId: string;
  sourceMotifId: string;
  sketchSeed: number;
  seed: number;
  engineVersion: string;
  kept: boolean;
}
