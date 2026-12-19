import { Note, Scale } from "tonal";
import { generateDrumPattern } from "../lib/generation/drumGenerator";
import { applyGrooveToBeat, getRhythmicStepCount } from "./groove";
import { createGenerationSeed, createRandomStream, GENERATION_ENGINE_VERSION, type RandomSource } from "./random";
import { createBaseSequencePattern, createPatternForBar, getPatternStepDuration, getSequenceWindows, type SequenceWindow } from "./sequence";
import type {
  ChordEvent,
  GeneratedLoop,
  LayerName,
  LayerToggles,
  LoopSettings,
  Mood,
  ScaleType,
  Section,
  SequenceEvolution,
  TimedNote,
} from "./types";

type RomanDegree =
  | "I"
  | "ii"
  | "iii"
  | "IV"
  | "V"
  | "vi"
  | "vii"
  | "i"
  | "III"
  | "iv"
  | "v"
  | "VI"
  | "VII";

interface DegreeChord {
  roman: RomanDegree;
  root: string;
  triad: string[];
}

interface ProgressionTemplate {
  name: string;
  degrees: RomanDegree[];
}

interface MoodProfile {
  chordFamily: "standard" | "dark" | "bright" | "sparse" | "intense" | "calm";
  melodyStepwiseChance: number;
  melodyVelocity: number;
  melodyOctaves: number[];
  bassVelocity: number;
}

interface BassTarget {
  note: string;
  octave: number;
}

interface SequenceRenderWindow extends SequenceWindow {
  time: number;
  duration: number;
  nominalTime: number;
  grooveOffset: number;
  endTime: number;
}

interface EvolutionBarContext {
  barIndex: number;
  totalBars: number;
  evolution: SequenceEvolution;
}

interface SectionProfile {
  melodyDensityMultiplier: number;
  bassDensityMultiplier: number;
  chordDensityMultiplier: number;
  contourChangeMultiplier: number;
  contourMotionLimit: number;
  rhythmOffsetBeats: number;
  melodyDurationMultiplier: number;
  bassDurationMultiplier: number;
  melodyVelocityOffset: number;
  bassVelocityOffset: number;
  repetitionChance: number;
  melodicHoldChance: number;
  repeatPitchChance: number;
  wideRangeChance: number;
  bassPassingChanceMultiplier: number;
  chordStyle: "baseline" | "held" | "driving" | "anticipation";
}

const MAJOR_DEGREE_ORDER: RomanDegree[] = ["I", "ii", "iii", "IV", "V", "vi", "vii"];
const MINOR_DEGREE_ORDER: RomanDegree[] = ["i", "ii", "III", "iv", "v", "VI", "VII"];

const MAJOR_TEMPLATES: Record<"standard" | "dark" | "bright" | "sparse" | "intense" | "calm", ProgressionTemplate[]> = {
  standard: [
    { name: "I-V-vi-IV", degrees: ["I", "V", "vi", "IV"] },
    { name: "I-IV-V-I", degrees: ["I", "IV", "V", "I"] },
    { name: "vi-IV-I-V", degrees: ["vi", "IV", "I", "V"] },
    { name: "I-vi-IV-V", degrees: ["I", "vi", "IV", "V"] },
  ],
  dark: [
    { name: "vi-IV-I-V", degrees: ["vi", "IV", "I", "V"] },
    { name: "vi-ii-IV-V", degrees: ["vi", "ii", "IV", "V"] },
    { name: "I-vi-IV-V", degrees: ["I", "vi", "IV", "V"] },
  ],
  bright: [
    { name: "I-IV-V-I", degrees: ["I", "IV", "V", "I"] },
    { name: "I-V-vi-IV", degrees: ["I", "V", "vi", "IV"] },
    { name: "I-V-IV-I", degrees: ["I", "V", "IV", "I"] },
  ],
  sparse: [
    { name: "I-I-IV-IV", degrees: ["I", "I", "IV", "IV"] },
    { name: "I-V-I-V", degrees: ["I", "V", "I", "V"] },
    { name: "I-IV-I-IV", degrees: ["I", "IV", "I", "IV"] },
  ],
  intense: [
    { name: "I-V-vi-IV", degrees: ["I", "V", "vi", "IV"] },
    { name: "I-V-IV-I", degrees: ["I", "V", "IV", "I"] },
    { name: "I-IV-V-I", degrees: ["I", "IV", "V", "I"] },
  ],
  calm: [
    { name: "I-I-IV-IV", degrees: ["I", "I", "IV", "IV"] },
    { name: "I-vi-IV-I", degrees: ["I", "vi", "IV", "I"] },
    { name: "I-IV-I-I", degrees: ["I", "IV", "I", "I"] },
  ],
};

const MINOR_TEMPLATES: Record<"standard" | "dark" | "bright" | "sparse" | "intense" | "calm", ProgressionTemplate[]> = {
  standard: [
    { name: "i-VI-III-VII", degrees: ["i", "VI", "III", "VII"] },
    { name: "i-iv-v-i", degrees: ["i", "iv", "v", "i"] },
    { name: "i-VII-VI-VII", degrees: ["i", "VII", "VI", "VII"] },
    { name: "i-VI-VII-i", degrees: ["i", "VI", "VII", "i"] },
  ],
  dark: [
    { name: "i-VI-III-VII", degrees: ["i", "VI", "III", "VII"] },
    { name: "i-VII-VI-VII", degrees: ["i", "VII", "VI", "VII"] },
    { name: "i-iv-v-i", degrees: ["i", "iv", "v", "i"] },
  ],
  bright: [
    { name: "i-iv-v-i", degrees: ["i", "iv", "v", "i"] },
    { name: "i-VI-VII-i", degrees: ["i", "VI", "VII", "i"] },
    { name: "i-VII-VI-VII", degrees: ["i", "VII", "VI", "VII"] },
  ],
  sparse: [
    { name: "i-i-VII-VII", degrees: ["i", "i", "VII", "VII"] },
    { name: "i-VI-i-VI", degrees: ["i", "VI", "i", "VI"] },
    { name: "i-v-i-v", degrees: ["i", "v", "i", "v"] },
  ],
  intense: [
    { name: "i-iv-v-i", degrees: ["i", "iv", "v", "i"] },
    { name: "i-VI-VII-i", degrees: ["i", "VI", "VII", "i"] },
    { name: "i-VII-VI-VII", degrees: ["i", "VII", "VI", "VII"] },
  ],
  calm: [
    { name: "i-i-VI-VI", degrees: ["i", "i", "VI", "VI"] },
    { name: "i-VI-i-i", degrees: ["i", "VI", "i", "i"] },
    { name: "i-VII-i-VII", degrees: ["i", "VII", "i", "VII"] },
  ],
};

const MOOD_PROFILES: Record<Mood, MoodProfile> = {
  Balanced: {
    chordFamily: "standard",
    melodyStepwiseChance: 0.65,
    melodyVelocity: 0.76,
    melodyOctaves: [4, 4, 5, 5],
    bassVelocity: 0.86,
  },
  Dark: {
    chordFamily: "dark",
    melodyStepwiseChance: 0.82,
    melodyVelocity: 0.7,
    melodyOctaves: [4, 4, 4, 5],
    bassVelocity: 0.8,
  },
  Bright: {
    chordFamily: "bright",
    melodyStepwiseChance: 0.42,
    melodyVelocity: 0.82,
    melodyOctaves: [4, 5, 5, 5],
    bassVelocity: 0.88,
  },
  Sparse: {
    chordFamily: "sparse",
    melodyStepwiseChance: 0.85,
    melodyVelocity: 0.62,
    melodyOctaves: [4, 4, 5],
    bassVelocity: 0.72,
  },
  Intense: {
    chordFamily: "intense",
    melodyStepwiseChance: 0.35,
    melodyVelocity: 0.84,
    melodyOctaves: [4, 5, 5, 5],
    bassVelocity: 0.9,
  },
  Calm: {
    chordFamily: "calm",
    melodyStepwiseChance: 0.9,
    melodyVelocity: 0.6,
    melodyOctaves: [4, 4, 4, 5],
    bassVelocity: 0.7,
  },
};

const MELODY_CONTOUR_POOLS = {
  straight: [0, 1, -1, 1, -1, 2, -2],
  syncopated: [0, 2, -2, 1, -1, 3, -3],
  flowing: [0, 1, 1, -1, 2, -2],
  "arp-like": [0, 2, 2, -1, -2, 1],
  staccato: [0, 1, -1, 0, 2, -2],
  legato: [0, 1, 1, -1, 2, -2, 3, -3],
  pulsing: [0, 0, 1, -1, 0, 2, -2],
} as const;

const VARIATION_CHANGE_CHANCE = {
  low: 0.16,
  medium: 0.32,
  high: 0.5,
} as const;

const SECTION_PROFILES: Record<Section, SectionProfile> = {
  intro: {
    melodyDensityMultiplier: 0.72,
    bassDensityMultiplier: 0.8,
    chordDensityMultiplier: 0.8,
    contourChangeMultiplier: 0.7,
    contourMotionLimit: 2,
    rhythmOffsetBeats: 0,
    melodyDurationMultiplier: 1.15,
    bassDurationMultiplier: 1.1,
    melodyVelocityOffset: -0.04,
    bassVelocityOffset: -0.03,
    repetitionChance: 0.32,
    melodicHoldChance: 0.18,
    repeatPitchChance: 0.12,
    wideRangeChance: 0.08,
    bassPassingChanceMultiplier: 0.65,
    chordStyle: "held",
  },
  verse: {
    melodyDensityMultiplier: 1,
    bassDensityMultiplier: 1,
    chordDensityMultiplier: 1,
    contourChangeMultiplier: 1,
    contourMotionLimit: 4,
    rhythmOffsetBeats: 0,
    melodyDurationMultiplier: 1,
    bassDurationMultiplier: 1,
    melodyVelocityOffset: 0,
    bassVelocityOffset: 0,
    repetitionChance: 0,
    melodicHoldChance: 0,
    repeatPitchChance: 0,
    wideRangeChance: 0,
    bassPassingChanceMultiplier: 1,
    chordStyle: "baseline",
  },
  chorus: {
    melodyDensityMultiplier: 1.2,
    bassDensityMultiplier: 1.12,
    chordDensityMultiplier: 1.18,
    contourChangeMultiplier: 1.08,
    contourMotionLimit: 5,
    rhythmOffsetBeats: 0.125,
    melodyDurationMultiplier: 0.92,
    bassDurationMultiplier: 0.94,
    melodyVelocityOffset: 0.04,
    bassVelocityOffset: 0.03,
    repetitionChance: 0.22,
    melodicHoldChance: 0,
    repeatPitchChance: 0.18,
    wideRangeChance: 0.3,
    bassPassingChanceMultiplier: 1.15,
    chordStyle: "driving",
  },
  bridge: {
    melodyDensityMultiplier: 1.08,
    bassDensityMultiplier: 1.02,
    chordDensityMultiplier: 1.08,
    contourChangeMultiplier: 1.28,
    contourMotionLimit: 5,
    rhythmOffsetBeats: 0.25,
    melodyDurationMultiplier: 0.9,
    bassDurationMultiplier: 0.95,
    melodyVelocityOffset: 0.01,
    bassVelocityOffset: 0.01,
    repetitionChance: 0.08,
    melodicHoldChance: 0,
    repeatPitchChance: 0.06,
    wideRangeChance: 0.35,
    bassPassingChanceMultiplier: 1.2,
    chordStyle: "anticipation",
  },
  outro: {
    melodyDensityMultiplier: 0.68,
    bassDensityMultiplier: 0.72,
    chordDensityMultiplier: 0.78,
    contourChangeMultiplier: 0.65,
    contourMotionLimit: 2,
    rhythmOffsetBeats: 0,
    melodyDurationMultiplier: 1.25,
    bassDurationMultiplier: 1.2,
    melodyVelocityOffset: -0.05,
    bassVelocityOffset: -0.04,
    repetitionChance: 0.26,
    melodicHoldChance: 0.24,
    repeatPitchChance: 0.1,
    wideRangeChance: 0.06,
    bassPassingChanceMultiplier: 0.6,
    chordStyle: "held",
  },
};

function createGenerationMetadata(seed: number) {
  return {
    seed: seed >>> 0,
    engineVersion: GENERATION_ENGINE_VERSION,
    layerRevisions: { chords: 0, melody: 0, bass: 0, drums: 0 },
  };
}

function getEventPrefix(loopId: string, layer: LayerName, revision: number): string {
  return `${loopId}-${layer}-${revision}`;
}

export function generateLoop(settings: LoopSettings, seed = createGenerationSeed()): GeneratedLoop {
  const generation = createGenerationMetadata(seed);
  const id = `loop-${generation.seed}`;
  const profile = MOOD_PROFILES[settings.mood];
  const sectionProfile = getSectionProfile(settings.section);
  const scaleNotes = getScaleNotes(settings.key, settings.scale);
  const degreeChords = getDegreeChords(scaleNotes, settings.scale);
  const progression = buildProgression(degreeChords, settings, createRandomStream(seed, "chords"), getEventPrefix(id, "chords", 0));

  return {
    schemaVersion: 2,
    id,
    settings: { ...settings, layers: { ...settings.layers }, sequence: { ...settings.sequence } },
    totalBeats: settings.length * 4,
    timeSignature: [4, 4],
    generation,
    chords: settings.layers.chords ? progression : progression.map((chord) => ({ ...chord, notes: [] })),
    melody: settings.layers.melody
      ? buildMelody(progression, scaleNotes, settings, profile, sectionProfile, createRandomStream(seed, "melody"), getEventPrefix(id, "melody", 0))
      : [],
    bass: settings.layers.bass
      ? buildBass(progression, scaleNotes, settings, profile, sectionProfile, createRandomStream(seed, "bass"), getEventPrefix(id, "bass", 0))
      : [],
    drums: settings.layers.drums
      ? generateDrumPattern(settings, createRandomStream(seed, "drums"), getEventPrefix(id, "drums", 0))
      : [],
  };
}

export function rerollGeneratedLoopLayer(existingLoop: GeneratedLoop, _settings: LoopSettings, layer: LayerName): GeneratedLoop {
  // Regenerate within the existing idea's musical context. The Studio controls
  // can hold different settings for the next full generation operation.
  const settings = { ...existingLoop.settings, layers: { ...existingLoop.settings.layers, [layer]: true } };
  const previousGeneration = existingLoop.generation?.engineVersion === GENERATION_ENGINE_VERSION
    ? existingLoop.generation
    : createGenerationMetadata(createGenerationSeed());
  const generation = {
    ...previousGeneration,
    layerRevisions: {
      ...previousGeneration.layerRevisions,
      [layer]: previousGeneration.layerRevisions[layer] + 1,
    },
  };
  const revision = generation.layerRevisions[layer];
  const random = createRandomStream(generation.seed, layer, revision);
  const prefix = getEventPrefix(existingLoop.id, layer, revision);
  const result = { ...existingLoop, settings, generation };

  if (layer === "drums") {
    return { ...result, drums: generateDrumPattern(settings, random, prefix) };
  }

  const profile = MOOD_PROFILES[settings.mood];
  const sectionProfile = getSectionProfile(settings.section);
  const scaleNotes = getScaleNotes(settings.key, settings.scale);
  const degreeChords = getDegreeChords(scaleNotes, settings.scale);

  if (layer === "chords") {
    return { ...result, chords: buildProgression(degreeChords, settings, random, prefix) };
  }

  // Old saved ideas may have no harmonic spans. Derive a plan reproducibly for
  // the new layer without changing any saved performed chord notes.
  const progression = existingLoop.chords.length > 0
    ? existingLoop.chords
    : buildProgression(degreeChords, settings, createRandomStream(generation.seed, "chords"), getEventPrefix(existingLoop.id, "chords", 0));

  return layer === "melody"
    ? { ...result, melody: buildMelody(progression, scaleNotes, settings, profile, sectionProfile, random, prefix) }
    : { ...result, bass: buildBass(progression, scaleNotes, settings, profile, sectionProfile, random, prefix) };
}

function getSectionProfile(section: Section): SectionProfile {
  return SECTION_PROFILES[section];
}

function reshapeWindowsByDensity(windows: SequenceWindow[], densityMultiplier: number): SequenceWindow[] {
  if (windows.length <= 1 || Math.abs(densityMultiplier - 1) < 0.01) {
    return windows;
  }

  const targetCount = Math.max(1, Math.round(windows.length * densityMultiplier));

  if (targetCount < windows.length) {
    // Removing a trigger creates a deliberate gap. It never extends a previous hold.
    return windows
      .map((window, index) => ({
        window,
        score: (isStrongAccent(window.startBeat) ? 3 : 0) + window.durationBeats + (index === 0 ? 1.5 : 0),
      }))
      .sort((left, right) => right.score - left.score)
      .slice(0, targetCount)
      .map(({ window }) => window)
      .sort((left, right) => left.startBeat - right.startBeat);
  }

  const expanded = [...windows];
  let splitsRemaining = targetCount - windows.length;

  for (const window of [...windows].sort((left, right) => right.stepCount - left.stepCount)) {
    if (splitsRemaining <= 0 || window.stepCount < 2) {
      continue;
    }

    const firstStepCount = Math.floor(window.stepCount / 2);
    const stepDuration = window.durationBeats / window.stepCount;
    const firstDuration = firstStepCount * stepDuration;
    const position = expanded.indexOf(window);
    expanded[position] = { ...window, durationBeats: firstDuration, stepCount: firstStepCount };
    expanded.push({
      ...window,
      startBeat: (window.stepIndex + firstStepCount) * stepDuration,
      durationBeats: (window.stepCount - firstStepCount) * stepDuration,
      stepIndex: window.stepIndex + firstStepCount,
      stepCount: window.stepCount - firstStepCount,
    });
    splitsRemaining -= 1;
  }

  return expanded.sort((left, right) => left.startBeat - right.startBeat);
}

function getScaleNotes(key: string, scale: ScaleType): string[] {
  const scaleName = `${key} ${scale.toLowerCase()}`;
  const notes = Scale.get(scaleName).notes;

  if (notes.length !== 7) {
    return Scale.get("C major").notes;
  }

  return notes;
}

function getChordQuality(chord: DegreeChord): string {
  const root = Note.chroma(chord.root) ?? 0;
  const third = ((Note.chroma(chord.triad[1]) ?? root) - root + 12) % 12;
  const fifth = ((Note.chroma(chord.triad[2]) ?? root) - root + 12) % 12;
  if (fifth === 6 && third === 3) return "diminished";
  if (fifth === 7 && third === 3) return "minor";
  if (fifth === 7 && third === 4) return "major";
  return "unknown";
}

function buildProgression(
  degreeChords: DegreeChord[],
  settings: LoopSettings,
  random: RandomSource,
  eventPrefix: string,
): ChordEvent[] {
  const template = pickTemplate(settings.scale, settings.mood, random);
  const degreeSequence = settings.length === 2 ? compressTemplate(template.degrees) : template.degrees;
  const chords = degreeSequence.map((roman) => degreeChords.find((entry) => entry.roman === roman) ?? degreeChords[0]);
  const chordStyle = getSectionProfile(settings.section).chordStyle;

  function createSpan(chord: DegreeChord, bar: number, time: number, duration: number): ChordEvent {
    const id = `${eventPrefix}-span-${bar}-${time}`;
    const bassTarget = createBassTarget(chord.root, "root", settings.sequence.register);
    const attackDuration = chordStyle === "driving" ? 2 : duration;
    const attackTimes = chordStyle === "driving" ? [time, time + 2] : [time];

    return {
      id,
      symbol: `${chord.roman} (${chord.triad.join("-")})`,
      root: chord.root,
      quality: getChordQuality(chord),
      harmonicFunction: chord.roman,
      bassNote: Note.midi(`${bassTarget.note}${bassTarget.octave}`) ?? 36,
      tones: [...chord.triad],
      bar,
      time,
      duration,
      notes: attackTimes.flatMap((attackTime, attackIndex) => chord.triad.map((tone, noteIndex) => ({
        id: `${id}-${attackIndex}-${noteIndex}`,
        pitch: Note.midi(`${tone}4`) ?? 60,
        note: `${tone}4`,
        time: attackTime,
        duration: attackDuration,
        velocity: 0.55,
        nominalTime: attackTime,
        grooveOffset: 0,
        expressiveOffset: 0,
        articulation: "sustain",
      }))),
    };
  }

  return chords.flatMap((chord, bar) => {
    const time = bar * 4;
    const nextChord = chords[bar + 1];
    return chordStyle === "anticipation" && nextChord
      ? [createSpan(chord, bar, time, 2), createSpan(nextChord, bar, time + 2, 2)]
      : [createSpan(chord, bar, time, 4)];
  });
}

function getDegreeChords(scaleNotes: string[], scale: ScaleType): DegreeChord[] {
  const degreeOrder = scale === "Major" ? MAJOR_DEGREE_ORDER : MINOR_DEGREE_ORDER;

  return degreeOrder.map((roman, index) => ({
    roman,
    root: scaleNotes[index],
    triad: [
      scaleNotes[index],
      scaleNotes[(index + 2) % scaleNotes.length],
      scaleNotes[(index + 4) % scaleNotes.length],
    ],
  }));
}

function pickTemplate(scale: ScaleType, mood: Mood, random: RandomSource): ProgressionTemplate {
  const templates = scale === "Major" ? MAJOR_TEMPLATES : MINOR_TEMPLATES;
  const profile = MOOD_PROFILES[mood];

  return pickRandom(templates[profile.chordFamily], random);
}

function compressTemplate(degrees: RomanDegree[]): RomanDegree[] {
  const uniqueMotion = degrees[0] === degrees[2] && degrees[1] === degrees[3];

  if (uniqueMotion) {
    return [degrees[0], degrees[1]];
  }

  return [degrees[0], degrees[2]];
}

function getHarmonyAtTime(progression: ChordEvent[], time: number): ChordEvent {
  // Legacy documents can contain overlapping chord attacks and empty spaces.
  // For a new phrase, the most recent harmonic entry supplies the context.
  for (let index = progression.length - 1; index >= 0; index -= 1) {
    if (progression[index].time <= time) return progression[index];
  }

  return progression[0];
}

function createPerformedNote(
  id: string,
  note: string,
  window: SequenceRenderWindow,
  durationMultiplier: number,
  velocity: number,
  articulation: string,
): TimedNote {
  return {
    id,
    note,
    pitch: Note.midi(note) ?? 60,
    time: window.time,
    duration: Math.min(window.duration * durationMultiplier, window.endTime - window.time),
    velocity,
    nominalTime: window.nominalTime,
    grooveOffset: window.grooveOffset,
    expressiveOffset: window.time - window.nominalTime - window.grooveOffset,
    articulation,
  };
}

function buildMelody(
  progression: ChordEvent[],
  scaleNotes: string[],
  settings: LoopSettings,
  profile: MoodProfile,
  sectionProfile: SectionProfile,
  random: RandomSource,
  eventPrefix: string,
): TimedNote[] {
  const melody: TimedNote[] = [];
  const basePattern = createBaseSequencePattern("melody", settings.sequence, random);
  const totalBars = settings.length;
  const baseWindowCount = getBaseWindowCount(basePattern);
  const motifContour = createMelodyContour(Math.max(1, baseWindowCount), settings, profile, sectionProfile, random);
  const harmony = [...progression].sort((left, right) => left.time - right.time);
  let previousPitchClass: string | null = null;

  for (let barIndex = 0; barIndex < totalBars; barIndex += 1) {
    const evolutionContext: EvolutionBarContext = { barIndex, totalBars, evolution: settings.sequence.evolution };
    const pattern = createPatternForBar(basePattern, "melody", settings.sequence, barIndex, totalBars, random);
    const rhythmicWindows = reshapeWindowsByDensity(getSequenceWindows(pattern), sectionProfile.melodyDensityMultiplier);
    const windows = evolveMelodyWindows(
      renderSequenceWindows(rhythmicWindows, barIndex, "melody", settings),
      settings,
      evolutionContext,
      sectionProfile,
    );
    const contour = evolveMelodyContour(motifContour, windows.length, settings, evolutionContext, sectionProfile, random);

    windows.forEach((window, noteIndex) => {
      const chord = getHarmonyAtTime(harmony, window.time);
      const beatInBar = window.time - barIndex * 4;
      const note = chooseMelodyNote(
        chord,
        scaleNotes,
        previousPitchClass,
        contour[noteIndex] ?? 0,
        noteIndex,
        windows.length,
        isStrongAccent(beatInBar),
        settings,
        profile,
        evolutionContext,
        sectionProfile,
        random,
      );
      previousPitchClass = Note.pitchClass(note);
      melody.push(createPerformedNote(
        `${eventPrefix}-${barIndex}-${noteIndex}`, note, window,
        sectionProfile.melodyDurationMultiplier,
        chooseMelodyVelocity(beatInBar, noteIndex, settings, profile, evolutionContext, sectionProfile),
        settings.sequence.style,
      ));
    });
  }

  return melody;
}

function buildBass(
  progression: ChordEvent[],
  scaleNotes: string[],
  settings: LoopSettings,
  profile: MoodProfile,
  sectionProfile: SectionProfile,
  random: RandomSource,
  eventPrefix: string,
): TimedNote[] {
  const bass: TimedNote[] = [];
  const basePattern = createBaseSequencePattern("bass", settings.sequence, random);
  const totalBars = settings.length;
  const harmony = [...progression].sort((left, right) => left.time - right.time);

  for (let barIndex = 0; barIndex < totalBars; barIndex += 1) {
    const evolutionContext: EvolutionBarContext = { barIndex, totalBars, evolution: settings.sequence.evolution };
    const pattern = createPatternForBar(basePattern, "bass", settings.sequence, barIndex, totalBars, random);
    const rhythmicWindows = reshapeWindowsByDensity(getSequenceWindows(pattern), sectionProfile.bassDensityMultiplier);
    const windows = evolveBassWindows(
      renderSequenceWindows(rhythmicWindows, barIndex, "bass", settings),
      settings,
      evolutionContext,
      sectionProfile,
    );
    const windowHarmonies = windows.map((window) => getHarmonyAtTime(harmony, window.time));

    windows.forEach((window, noteIndex) => {
      const chord = windowHarmonies[noteIndex];
      const nextChord = harmony[(harmony.indexOf(chord) + 1) % harmony.length] ?? chord;
      const isFirstInHarmony = noteIndex === 0 || windowHarmonies[noteIndex - 1] !== chord;
      const isLastInHarmony = noteIndex === windows.length - 1 || windowHarmonies[noteIndex + 1] !== chord;
      const beatInBar = window.time - barIndex * 4;
      const target = chooseBassTarget(
        chord,
        nextChord,
        scaleNotes,
        noteIndex,
        windows.length,
        beatInBar,
        settings,
        evolutionContext,
        sectionProfile,
        isFirstInHarmony,
        isLastInHarmony,
        random,
      );
      bass.push(createPerformedNote(
        `${eventPrefix}-${barIndex}-${noteIndex}`, `${target.note}${target.octave}`, window,
        sectionProfile.bassDurationMultiplier,
        chooseBassVelocity(beatInBar, noteIndex, profile, settings, evolutionContext, sectionProfile),
        settings.sequence.style,
      ));
    });
  }

  return bass;
}

function createMelodyContour(
  noteCount: number,
  settings: LoopSettings,
  profile: MoodProfile,
  sectionProfile: SectionProfile,
  random: RandomSource,
): number[] {
  const pool = MELODY_CONTOUR_POOLS[settings.sequence.style];
  const contour: number[] = [];

  for (let index = 0; index < noteCount; index += 1) {
    if (index === 0) {
      contour.push(0);
      continue;
    }

    const previousValue = contour[index - 1] ?? 0;

    if (random() < sectionProfile.repetitionChance) {
      contour.push(previousValue);
      continue;
    }

    if (random() < sectionProfile.melodicHoldChance) {
      contour.push(0);
      continue;
    }

    if (random() < profile.melodyStepwiseChance) {
      contour.push(clampContourMotion(pickRandom([0, 1, -1, 1, -1, 2, -2], random), sectionProfile.contourMotionLimit));
      continue;
    }

    contour.push(clampContourMotion(pickRandom([...pool], random), sectionProfile.contourMotionLimit));
  }

  return contour;
}

function getBaseWindowCount(basePattern: ReturnType<typeof createBaseSequencePattern>): number {
  return getSequenceWindows(basePattern).length;
}

function evolveMelodyContour(
  baseContour: number[],
  noteCount: number,
  settings: LoopSettings,
  context: EvolutionBarContext,
  sectionProfile: SectionProfile,
  random: RandomSource,
): number[] {
  if (context.barIndex === 0) {
    return Array.from({ length: noteCount }, (_, index) => baseContour[index % baseContour.length] ?? 0);
  }

  const seededContour = varyMelodyContour(
    baseContour,
    noteCount,
    settings,
    getContourChangeChance(settings, context, sectionProfile),
    sectionProfile,
    random,
  );
  const progress = getEvolutionProgress(context);

  switch (context.evolution) {
    case "subtle variation":
      if (context.barIndex === context.totalBars - 1 && seededContour.length > 0) {
        seededContour[seededContour.length - 1] = clampContourMotion(
          (seededContour[seededContour.length - 1] ?? 0) + 1,
          sectionProfile.contourMotionLimit,
        );
      }
      return seededContour;
    case "developing":
      return seededContour.map((value, index) => {
        if (index === 0) {
          return 0;
        }

        const growth = index >= Math.floor(seededContour.length / 2) ? Math.round(progress * 2) : 0;
        return clampContourMotion(value + growth, sectionProfile.contourMotionLimit);
      });
    case "call & response":
      return createCallResponseContour(seededContour, context, sectionProfile.contourMotionLimit);
    case "static":
    default:
      return seededContour;
  }
}

function varyMelodyContour(
  baseContour: number[],
  noteCount: number,
  settings: LoopSettings,
  changeChance: number,
  sectionProfile: SectionProfile,
  random: RandomSource,
): number[] {
  const pool = MELODY_CONTOUR_POOLS[settings.sequence.style];

  return Array.from({ length: noteCount }, (_, index) => {
    const baseValue = baseContour[index % baseContour.length] ?? 0;

    if (index === 0) {
      return 0;
    }

    if (index > 0 && random() < sectionProfile.repetitionChance) {
      return baseContour[(index - 1) % baseContour.length] ?? 0;
    }

    if (random() < changeChance) {
      return clampContourMotion(pickRandom([...pool], random), sectionProfile.contourMotionLimit);
    }

    return clampContourMotion(baseValue, sectionProfile.contourMotionLimit);
  });
}

function getContourChangeChance(
  settings: LoopSettings,
  context: EvolutionBarContext,
  sectionProfile: SectionProfile,
): number {
  const baseChance = VARIATION_CHANGE_CHANCE[settings.sequence.variation];
  const progress = getEvolutionProgress(context);

  switch (context.evolution) {
    case "subtle variation":
      return clampProbability((baseChance * 0.75 + progress * 0.08) * sectionProfile.contourChangeMultiplier);
    case "developing":
      return clampProbability((baseChance + 0.12 + progress * 0.18) * sectionProfile.contourChangeMultiplier);
    case "call & response":
      return clampProbability((baseChance + (context.barIndex % 2 === 1 ? 0.12 : 0.04)) * sectionProfile.contourChangeMultiplier);
    case "static":
    default:
      return clampProbability(baseChance * sectionProfile.contourChangeMultiplier);
  }
}

function delayWithinWindow(window: SequenceRenderWindow, delay: number): number {
  // Expressive displacement may consume part of a gate, but never move the
  // trigger into a deliberate rest or across the next scheduled trigger.
  return window.time + Math.min(delay, (window.endTime - window.time) / 2);
}

function evolveMelodyWindows(
  windows: SequenceRenderWindow[],
  settings: LoopSettings,
  context: EvolutionBarContext,
  sectionProfile: SectionProfile,
): SequenceRenderWindow[] {
  const progress = getEvolutionProgress(context);
  return windows.map((window, index) => {
    let delay = 0;
    let duration = window.duration;

    if (context.evolution === "subtle variation" && context.barIndex === context.totalBars - 1 && index === windows.length - 1) {
      duration *= 0.72;
    }

    if (context.evolution === "developing" && index >= Math.floor(windows.length / 2)) {
      duration *= 0.94 - progress * 0.18;
    }

    if (context.evolution === "call & response" && context.barIndex % 2 === 1) {
      delay += index === 0 ? getPatternStepDuration(getRhythmicStepCount(settings.sequence)) * 0.5 : 0;
      duration *= 0.82;
    }

    if (sectionProfile.rhythmOffsetBeats > 0 && index > 0 && !isStrongAccent(window.nominalTime - context.barIndex * 4)) {
      delay += context.barIndex % 2 === 1 ? sectionProfile.rhythmOffsetBeats : sectionProfile.rhythmOffsetBeats * 0.5;
    }

    return { ...window, time: delayWithinWindow(window, delay), duration };
  });
}

function evolveBassWindows(
  windows: SequenceRenderWindow[],
  settings: LoopSettings,
  context: EvolutionBarContext,
  sectionProfile: SectionProfile,
): SequenceRenderWindow[] {
  return windows.map((window, index) => {
    let delay = 0;
    let duration = window.duration;

    if (context.evolution === "subtle variation" && context.barIndex === context.totalBars - 1 && index === windows.length - 1) {
      duration *= 0.76;
    } else if (context.evolution === "developing" && context.barIndex > 0 && index === windows.length - 1) {
      duration *= 0.68;
    } else if (context.evolution === "call & response" && context.barIndex % 2 === 1 && index === 0) {
      delay = getPatternStepDuration(getRhythmicStepCount(settings.sequence)) * 0.5;
      duration *= 0.88;
    } else if (sectionProfile.rhythmOffsetBeats > 0 && index > 0 && !isStrongAccent(window.nominalTime - context.barIndex * 4)) {
      delay = sectionProfile.rhythmOffsetBeats * 0.5;
    }

    return { ...window, time: delayWithinWindow(window, delay), duration };
  });
}

function createCallResponseContour(contour: number[], context: EvolutionBarContext, contourMotionLimit: number): number[] {
  const isResponseBar = context.barIndex % 2 === 1;

  if (!isResponseBar) {
    if (context.barIndex >= 2) {
      return contour.map((value, index) =>
        index === contour.length - 1 ? clampContourMotion(value + 1, contourMotionLimit) : value,
      );
    }

    return contour;
  }

  return contour.map((value, index) => {
    if (index === 0) {
      return 0;
    }

    const inverted = clampContourMotion(-value || -1, contourMotionLimit);
    return index === contour.length - 1 ? clampContourMotion(inverted - 1, contourMotionLimit) : inverted;
  });
}

function getEvolutionProgress(context: EvolutionBarContext): number {
  return context.totalBars > 1 ? context.barIndex / (context.totalBars - 1) : 0;
}

function clampContourMotion(value: number, limit = 4): number {
  return Math.max(-limit, Math.min(limit, value));
}

function chooseMelodyNote(
  chord: ChordEvent,
  scaleNotes: string[],
  previousPitchClass: string | null,
  contourMotion: number,
  noteIndex: number,
  windowCount: number,
  isStrongAccent: boolean,
  settings: LoopSettings,
  profile: MoodProfile,
  context: EvolutionBarContext,
  sectionProfile: SectionProfile,
  random: RandomSource,
): string {
  const chordTones = chord.tones;

  if (settings.sequence.style === "arp-like") {
    const arpTone = chordTones[noteIndex % chordTones.length] ?? chordTones[0] ?? scaleNotes[0];
    const resolvedArpTone = isStrongAccent ? arpTone : keepScaleTone(arpTone, scaleNotes);
    return `${resolvedArpTone}${chooseMelodyOctave(noteIndex, chord.bar, contourMotion, settings, profile, sectionProfile, random)}`;
  }

  if (
    previousPitchClass &&
    ((settings.sequence.style === "pulsing" && noteIndex % 2 === 1 && random() < 0.7) ||
      random() < sectionProfile.repeatPitchChance)
  ) {
    const repeatedPitchClass = isStrongAccent
      ? resolveChordToneTarget(previousPitchClass, chordTones, scaleNotes)
      : previousPitchClass;
    return `${repeatedPitchClass}${chooseMelodyOctave(noteIndex, chord.bar, 0, settings, profile, sectionProfile, random)}`;
  }

  const previousIndex = previousPitchClass ? scaleNotes.indexOf(previousPitchClass) : -1;
  const seedIndex = previousIndex >= 0 ? previousIndex : scaleNotes.indexOf(chordTones[0] ?? scaleNotes[0]);
  let adjustedMotion =
    settings.sequence.style === "pulsing" && noteIndex > 0 && noteIndex < windowCount - 1 ? 0 : contourMotion;
  if (context.evolution === "developing" && noteIndex === windowCount - 1) {
    adjustedMotion += 1;
  } else if (context.evolution === "call & response" && context.barIndex % 2 === 1) {
    adjustedMotion = adjustedMotion > 0 ? -adjustedMotion : adjustedMotion - 1;
  }
  adjustedMotion = clampContourMotion(adjustedMotion, sectionProfile.contourMotionLimit);
  const nextPitchClass = scaleNotes[wrapScaleIndex(seedIndex + adjustedMotion, scaleNotes.length)] ?? scaleNotes[0];
  const resolvedPitchClass = isStrongAccent
    ? resolveChordToneTarget(nextPitchClass, chordTones, scaleNotes)
    : keepScaleTone(nextPitchClass, scaleNotes);

  return `${resolvedPitchClass}${chooseMelodyOctave(noteIndex, chord.bar, adjustedMotion, settings, profile, sectionProfile, random)}`;
}

function chooseMelodyOctave(
  noteIndex: number,
  barIndex: number,
  contourMotion: number,
  settings: LoopSettings,
  profile: MoodProfile,
  sectionProfile: SectionProfile,
  random: RandomSource,
): number {
  if (settings.sequence.style === "arp-like") {
    if (settings.sequence.register === "low") {
      return noteIndex % 3 === 2 ? 4 : 3;
    }

    if (settings.sequence.register === "high") {
      return 5;
    }

    return noteIndex % 3 === 2 ? 5 : 4;
  }

  if (settings.sequence.register === "low") {
    return 4;
  }

  if (settings.sequence.register === "high") {
    return 5;
  }

  if (settings.sequence.register === "wide") {
    const widePool = sectionProfile.wideRangeChance > 0.2 ? [3, 4, 5, 4, 5] : [4, 4, 5, 4];
    return widePool[(noteIndex + barIndex + Math.abs(contourMotion)) % widePool.length] ?? 4;
  }

  if (sectionProfile.wideRangeChance > 0 && settings.sequence.register === "mid" && random() < sectionProfile.wideRangeChance) {
    return contourMotion >= 0 ? 5 : 4;
  }

  return profile.melodyOctaves[(noteIndex + barIndex) % profile.melodyOctaves.length];
}

function chooseMelodyVelocity(
  beat: number,
  noteIndex: number,
  settings: LoopSettings,
  profile: MoodProfile,
  context: EvolutionBarContext,
  sectionProfile: SectionProfile,
): number {
  const accent = isStrongAccent(beat) ? 0.05 : -0.03;
  const styleBoost = settings.sequence.style === "syncopated" && beat % 1 !== 0 ? 0.03 : 0;
  const motifBoost = noteIndex % 4 === 0 || settings.sequence.style === "pulsing" ? 0.02 : 0;
  const evolutionBoost =
    context.evolution === "developing"
      ? getEvolutionProgress(context) * 0.05
      : context.evolution === "call & response" && context.barIndex % 2 === 1
        ? -0.03
        : 0;
  return clampVelocity(profile.melodyVelocity + accent + styleBoost + motifBoost + evolutionBoost + sectionProfile.melodyVelocityOffset);
}

function chooseBassTarget(
  chord: ChordEvent,
  nextChord: ChordEvent,
  scaleNotes: string[],
  noteIndex: number,
  windowCount: number,
  beat: number,
  settings: LoopSettings,
  context: EvolutionBarContext,
  sectionProfile: SectionProfile,
  isFirstInHarmony: boolean,
  isLastWindow: boolean,
  random: RandomSource,
): BassTarget {
  const root = chord.root;
  const nextRoot = nextChord.root;
  const rootIndex = scaleNotes.indexOf(root);
  const chordTones = chord.tones;
  const rootPitchClass = Note.chroma(root) ?? 0;
  const semitonesAboveRoot = (tone: string) => ((Note.chroma(tone) ?? rootPitchClass) - rootPitchClass + 12) % 12;
  // The intended tones can arrive in voicing order in migrated documents.
  // Derive harmonic intervals from the root, never from their array position.
  const fifth = chordTones.find((tone) => [6, 7, 8].includes(semitonesAboveRoot(tone)))
    ?? (rootIndex >= 0 ? scaleNotes[(rootIndex + 4) % scaleNotes.length] : root);
  const third = chordTones.find((tone) => [3, 4].includes(semitonesAboveRoot(tone))) ?? root;
  const octaveRoot = createBassTarget(root, "octave", settings.sequence.register);
  const intendedBass = Note.fromMidi(chord.bassNote);
  const lowRoot = {
    note: Note.pitchClass(intendedBass),
    octave: Note.octave(intendedBass) ?? 2,
  };
  const fifthTarget = createBassTarget(fifth, "fifth", settings.sequence.register);
  const passingTarget = createBassTarget(choosePassingNote(root, nextRoot, scaleNotes), "passing", settings.sequence.register);
  const thirdTarget = createBassTarget(third, "third", settings.sequence.register);
  const strongAccent = isStrongAccent(beat);
  if (isFirstInHarmony) {
    return lowRoot;
  }

  if (context.evolution === "call & response" && context.barIndex % 2 === 1) {
    if (isLastWindow && root !== nextRoot && rollWithMultiplier(0.35, sectionProfile.bassPassingChanceMultiplier, random)) {
      return passingTarget;
    }

    return strongAccent ? lowRoot : pickRandom([lowRoot, fifthTarget], random);
  }

  if (settings.sequence.style === "pulsing") {
    return noteIndex % 2 === 0 ? lowRoot : pickRandom([lowRoot, fifthTarget, octaveRoot], random);
  }

  switch (settings.sequence.style) {
    case "arp-like":
      return [lowRoot, thirdTarget, fifthTarget, octaveRoot][noteIndex % 4] ?? lowRoot;
    case "staccato":
      if (isLastWindow && root !== nextRoot && rollWithMultiplier(0.45, sectionProfile.bassPassingChanceMultiplier, random)) {
        return passingTarget;
      }

      return strongAccent ? lowRoot : pickRandom([lowRoot, fifthTarget], random);
    case "legato":
      if (strongAccent) {
        return random() < 0.78 ? lowRoot : fifthTarget;
      }

      return pickRandom([lowRoot, fifthTarget, octaveRoot], random);
    case "syncopated":
      if (isLastWindow && root !== nextRoot && rollWithMultiplier(0.55, sectionProfile.bassPassingChanceMultiplier, random)) {
        return passingTarget;
      }

      return strongAccent ? lowRoot : pickRandom([lowRoot, fifthTarget, passingTarget], random);
    case "flowing":
      if (strongAccent && random() < 0.7) {
        return lowRoot;
      }

      if (context.evolution === "developing" && noteIndex >= Math.max(1, windowCount - 2)) {
        return pickRandom([fifthTarget, octaveRoot, passingTarget], random);
      }

      return pickRandom([lowRoot, fifthTarget, octaveRoot], random);
    case "straight":
    default:
      if (strongAccent) {
        return random() < 0.75 ? lowRoot : fifthTarget;
      }

      if (isLastWindow && root !== nextRoot && rollWithMultiplier(0.35, sectionProfile.bassPassingChanceMultiplier, random)) {
        return passingTarget;
      }

      if (context.evolution === "developing" && noteIndex >= Math.max(1, windowCount - 2) && random() < 0.35) {
        return pickRandom([passingTarget, octaveRoot], random);
      }

      return pickRandom([lowRoot, fifthTarget, octaveRoot], random);
  }
}

function chooseBassVelocity(
  beat: number,
  noteIndex: number,
  profile: MoodProfile,
  settings: LoopSettings,
  context: EvolutionBarContext,
  sectionProfile: SectionProfile,
): number {
  const accent = isStrongAccent(beat) ? 0.05 : -0.04;
  const styleBoost =
    settings.sequence.style === "arp-like" && noteIndex % 2 === 1
      ? 0.02
      : settings.sequence.style === "pulsing"
        ? 0.03
        : 0;
  const evolutionBoost =
    context.evolution === "developing"
      ? getEvolutionProgress(context) * 0.04
      : context.evolution === "call & response" && context.barIndex % 2 === 1
        ? -0.02
        : 0;
  return clampVelocity(profile.bassVelocity + accent + styleBoost + evolutionBoost + sectionProfile.bassVelocityOffset);
}

// A trigger and consecutive holds define the maximum gate; the next trigger
// may follow a rest. Apply the shared groove to both ends of that interval.
function renderSequenceWindows(
  windows: SequenceWindow[],
  barIndex: number,
  layer: "melody" | "bass",
  settings: LoopSettings,
): SequenceRenderWindow[] {
  const barStart = barIndex * 4;
  return windows.map((window) => {
    const nominalTime = barStart + window.startBeat;
    const time = applyGrooveToBeat(nominalTime, settings.sequence.groove);
    const endTime = applyGrooveToBeat(Math.min(barStart + 4, nominalTime + window.durationBeats), settings.sequence.groove);
    return {
      ...window,
      nominalTime,
      grooveOffset: time - nominalTime,
      time,
      duration: shapeDurationByStyle(endTime - time, settings, layer),
      endTime,
    };
  });
}

function shapeDurationByStyle(duration: number, settings: LoopSettings, layer: "melody" | "bass"): number {
  switch (settings.sequence.style) {
    case "staccato":
      return duration * (layer === "bass" ? 0.52 : 0.44);
    case "legato":
      return duration * 0.95;
    case "pulsing":
      return duration * 0.7;
    case "flowing":
      return duration * 0.9;
    default:
      return duration * 0.82;
  }
}

function createBassTarget(
  note: string,
  role: "root" | "octave" | "fifth" | "third" | "passing",
  register: LoopSettings["sequence"]["register"],
): BassTarget {
  const octaveMap = {
    low: { root: 2, octave: 2, fifth: 2, third: 2, passing: 2 },
    mid: { root: 2, octave: 3, fifth: 2, third: 2, passing: 2 },
    high: { root: 3, octave: 3, fifth: 3, third: 3, passing: 3 },
    wide: { root: 2, octave: 3, fifth: 2, third: 3, passing: 2 },
  } as const;

  return {
    note,
    octave: octaveMap[register][role],
  };
}

function choosePassingNote(currentRoot: string, nextRoot: string, scaleNotes: string[]): string {
  const currentIndex = scaleNotes.indexOf(currentRoot);
  const nextIndex = scaleNotes.indexOf(nextRoot);

  if (currentIndex === -1 || nextIndex === -1 || currentRoot === nextRoot) {
    return currentRoot;
  }

  const upwardDistance = (nextIndex - currentIndex + scaleNotes.length) % scaleNotes.length;
  const downwardDistance = (currentIndex - nextIndex + scaleNotes.length) % scaleNotes.length;
  const direction = upwardDistance <= downwardDistance ? 1 : -1;

  return scaleNotes[wrapScaleIndex(currentIndex + direction, scaleNotes.length)] ?? currentRoot;
}

function resolveChordToneTarget(candidate: string, chordTones: string[], scaleNotes: string[]): string {
  if (chordTones.includes(candidate)) {
    return candidate;
  }

  const candidateIndex = scaleNotes.indexOf(candidate);

  if (candidateIndex === -1) {
    return chordTones[0] ?? candidate;
  }

  const orderedTargets = [...chordTones].sort((left, right) => {
    const leftIndex = scaleNotes.indexOf(left);
    const rightIndex = scaleNotes.indexOf(right);
    return Math.abs(leftIndex - candidateIndex) - Math.abs(rightIndex - candidateIndex);
  });

  return orderedTargets[0] ?? candidate;
}

function keepScaleTone(candidate: string, scaleNotes: string[]): string {
  return scaleNotes.includes(candidate) ? candidate : scaleNotes[0];
}

function isStrongAccent(beat: number): boolean {
  return Math.abs((beat % 4) - 0) < 0.001 || Math.abs((beat % 4) - 2) < 0.001;
}

function wrapScaleIndex(index: number, size: number): number {
  return ((index % size) + size) % size;
}

function clampVelocity(value: number): number {
  return Math.min(0.95, Math.max(0.35, value));
}

function clampProbability(value: number): number {
  return Math.min(0.95, Math.max(0.05, value));
}

function pickRandom<T>(items: T[], random: RandomSource): T {
  return items[Math.floor(random() * items.length)];
}

function rollWithMultiplier(baseChance: number, multiplier: number, random: RandomSource): boolean {
  return random() < clampProbability(baseChance * multiplier);
}

export function getLayerSummary(loop: GeneratedLoop, layers: LayerToggles): string[] {
  const parts: string[] = [];

  if (layers.chords) {
    parts.push(`Chords: ${loop.chords.map((chord) => chord.symbol).join(" | ")}`);
  }

  if (layers.melody) {
    parts.push(`Melody notes: ${loop.melody.length}`);
  }

  if (layers.bass) {
    parts.push(`Bass notes: ${loop.bass.length}`);
  }

  if (layers.drums) {
    parts.push(`Drum hits: ${loop.drums.length}`);
  }

  return parts;
}
