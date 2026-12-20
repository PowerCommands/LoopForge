import { Note } from "tonal";
import { generateDrumPattern } from "../lib/generation/drumGenerator";
import { chooseTreatment, EXPERIMENTAL_ENGINE_VERSION, withComposition } from "./experimental";
import { applyGrooveToBeat, getRhythmicStepCount } from "./groove";
import { developGroove } from "./groovePerformance";
import { buildProgression, getHarmonicContext } from "./harmony";
import { audibleHookFocus, createHookPlan, developHookPattern, hookAccentPosition, leaveHookSpace, recurrentHookPitch, recurringPrefixBeats, shapeHookContour, type HookFocus, type HookPlan } from "./hook";
import { describeMusicalIdentity } from "./motif";
import { chooseBassPitch, chooseMelodyPitch } from "./partHarmony";
import { createGenerationSeed, createRandomStream, GENERATION_ENGINE_VERSION, type RandomSource } from "./random";
import { createBaseSequencePattern, createPatternForBar, getPatternStepDuration, getSequenceWindows, type SequenceWindow } from "./sequence";
import type {
  ChordEvent,
  CompositionMode,
  GeneratedLoop,
  LayerName,
  LayerToggles,
  LoopSettings,
  Mood,
  MusicalEvent,
  Section,
  SequenceEvolution,
  TimedNote,
} from "./types";

interface MoodProfile {
  melodyStepwiseChance: number;
  melodyVelocity: number;
  bassVelocity: number;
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
  bassPassingChanceMultiplier: number;
}

const MOOD_PROFILES: Record<Mood, MoodProfile> = {
  Balanced: {
    melodyStepwiseChance: 0.65,
    melodyVelocity: 0.76,
    bassVelocity: 0.86,
  },
  Dark: {
    melodyStepwiseChance: 0.82,
    melodyVelocity: 0.7,
    bassVelocity: 0.8,
  },
  Bright: {
    melodyStepwiseChance: 0.42,
    melodyVelocity: 0.82,
    bassVelocity: 0.88,
  },
  Sparse: {
    melodyStepwiseChance: 0.85,
    melodyVelocity: 0.62,
    bassVelocity: 0.72,
  },
  Intense: {
    melodyStepwiseChance: 0.35,
    melodyVelocity: 0.84,
    bassVelocity: 0.9,
  },
  Calm: {
    melodyStepwiseChance: 0.9,
    melodyVelocity: 0.6,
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
    bassPassingChanceMultiplier: 0.65,
  },
  verse: {
    melodyDensityMultiplier: 1,
    bassDensityMultiplier: 1,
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
    bassPassingChanceMultiplier: 1,
  },
  chorus: {
    melodyDensityMultiplier: 1.2,
    bassDensityMultiplier: 1.12,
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
    bassPassingChanceMultiplier: 1.15,
  },
  bridge: {
    melodyDensityMultiplier: 1.08,
    bassDensityMultiplier: 1.02,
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
    bassPassingChanceMultiplier: 1.2,
  },
  outro: {
    melodyDensityMultiplier: 0.68,
    bassDensityMultiplier: 0.72,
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
    bassPassingChanceMultiplier: 0.6,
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
  const experimental = settings.composition === "experimental";
  if (experimental) generation.engineVersion = EXPERIMENTAL_ENGINE_VERSION;
  const id = `${experimental ? "experimental" : "loop"}-${generation.seed}`;
  const profile = MOOD_PROFILES[settings.mood];
  const sectionProfile = getSectionProfile(settings.section);
  const context = getHarmonicContext(settings);
  const scaleNotes = context.scaleNotes;
  const treatment = chooseTreatment(settings, seed);
  const progression = buildProgression(context, settings, createRandomStream(seed, "chords"), getEventPrefix(id, "chords", 0),
    undefined, treatment === "approach" || treatment === "pedal" ? treatment : undefined);
  const hook = createHookPlan(settings, createRandomStream(seed, "hook:plan"));
  const performanceFocus = audibleHookFocus(hook, settings.layers);
  const bass = settings.layers.bass
    ? buildPart("bass", progression, scaleNotes, settings, profile, sectionProfile, createRandomStream(seed, "bass"), getEventPrefix(id, "bass", 0), hook, [], performanceFocus)
    : [];
  const drums = settings.layers.drums
    ? generateDrumPattern(settings, createRandomStream(seed, "drums"), getEventPrefix(id, "drums", 0))
    : [];
  const anchor = hook.focus === "bass" ? bass : hook.focus === "rhythm" ? drums.filter((hit) => hit.instrument !== "hihat") : [];

  const loop: GeneratedLoop = {
    schemaVersion: 2,
    id,
    settings: { ...settings, layers: { ...settings.layers }, sequence: { ...settings.sequence } },
    totalBeats: settings.length * 4,
    timeSignature: [4, 4],
    generation,
    chords: settings.layers.chords ? progression : progression.map((chord) => ({ ...chord, notes: [] })),
    melody: settings.layers.melody
      ? buildPart("melody", progression, scaleNotes, settings, profile, sectionProfile, createRandomStream(seed, "melody"), getEventPrefix(id, "melody", 0), hook, anchor, performanceFocus)
      : [],
    bass,
    drums,
  };
  return developGroove(loop, {
    mode: "generate", seed: generation.seed, treatment,
    hookFocus: performanceFocus,
    keep: { chords: false, melody: false, bass: false, drums: false },
  });
}

export function rerollGeneratedLoopLayer(existingLoop: GeneratedLoop, settingsForNextLoop: LoopSettings, layer: LayerName,
  composition: CompositionMode = settingsForNextLoop.composition ?? existingLoop.settings.composition ?? "standard"): GeneratedLoop {
  // Regenerate within the existing idea's musical context. The Studio controls
  // can hold different settings for the next full generation operation.
  const settings = { ...withComposition(existingLoop.settings, composition), layers: { ...existingLoop.settings.layers, [layer]: true } };
  // Preserve the saved seed and revision history when an older engine's
  // document receives a new layer. Legacy loops have a stable ID-based seed.
  const previousGeneration = existingLoop.generation
    ?? createGenerationMetadata(Math.floor(createRandomStream(0, existingLoop.id)() * 0x100000000));
  const generation = {
    ...previousGeneration,
    engineVersion: composition === "experimental" ? EXPERIMENTAL_ENGINE_VERSION : GENERATION_ENGINE_VERSION,
    layerRevisions: {
      ...previousGeneration.layerRevisions,
      [layer]: previousGeneration.layerRevisions[layer] + 1,
    },
  };
  const revision = generation.layerRevisions[layer];
  const random = createRandomStream(generation.seed, layer, revision);
  const prefix = getEventPrefix(existingLoop.id, layer, revision);
  const result = { ...existingLoop, settings, generation };
  const identity = describeMusicalIdentity(existingLoop);
  const retainedLayer = [identity.primaryMotif, identity.supportingMotif].find((motif) => motif && motif.layer !== layer)?.layer;
  const hook = createHookPlan(settings, createRandomStream(generation.seed, `hook:${layer}`, revision), retainedLayer);
  const performanceFocus = audibleHookFocus(hook, {
    ...settings.layers,
    melody: layer === "melody" || existingLoop.melody.some((note) => note.velocity > 0),
    bass: layer === "bass" || existingLoop.bass.some((note) => note.velocity > 0),
  });
  const anchor = retainedLayer === "chords" ? existingLoop.chords.flatMap((span) => span.notes)
    : retainedLayer === "drums" ? existingLoop.drums.filter((hit) => hit.instrument !== "hihat")
    : retainedLayer ? existingLoop[retainedLayer] : [];
  const perform = (candidate: GeneratedLoop) => developGroove(candidate, {
    mode: "reroll", source: existingLoop,
    hookFocus: performanceFocus,
    seed: Math.floor(createRandomStream(generation.seed, `groove:${layer}`, revision)() * 0x100000000),
    keep: { chords: layer !== "chords", melody: layer !== "melody", bass: layer !== "bass", drums: layer !== "drums" },
  });

  if (layer === "drums") {
    return perform({ ...result, drums: generateDrumPattern(settings, random, prefix) });
  }

  const profile = MOOD_PROFILES[settings.mood];
  const sectionProfile = getSectionProfile(settings.section);
  const context = getHarmonicContext(settings);
  const scaleNotes = context.scaleNotes;

  if (layer === "chords") {
    return perform({ ...result, chords: buildProgression(context, settings, random, prefix, existingLoop.chords) });
  }

  // Old saved ideas may have no harmonic spans. Derive a plan reproducibly for
  // the new layer without changing any saved performed chord notes.
  const progression = existingLoop.chords.length > 0
    ? existingLoop.chords
    : buildProgression(context, settings, createRandomStream(generation.seed, "chords"), getEventPrefix(existingLoop.id, "chords", 0));

  return perform(layer === "melody"
    ? { ...result, melody: buildPart("melody", progression, scaleNotes, settings, profile, sectionProfile, random, prefix, hook, anchor, performanceFocus) }
    : { ...result, bass: buildPart("bass", progression, scaleNotes, settings, profile, sectionProfile, random, prefix, hook, anchor, performanceFocus) });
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
  pitch: number,
  window: SequenceRenderWindow,
  durationMultiplier: number,
  velocity: number,
  articulation: string,
): TimedNote {
  return {
    id,
    note: Note.fromMidi(pitch),
    pitch,
    time: window.time,
    duration: Math.min(window.duration * durationMultiplier, window.endTime - window.time),
    velocity,
    nominalTime: window.nominalTime,
    grooveOffset: window.grooveOffset,
    expressiveOffset: window.time - window.nominalTime - window.grooveOffset,
    articulation,
  };
}

interface PlannedNote {
  window: SequenceRenderWindow;
  context: EvolutionBarContext;
  noteIndex: number;
  contourMotion: number;
}

function planPart(
  layer: "melody" | "bass",
  settings: LoopSettings,
  profile: MoodProfile,
  sectionProfile: SectionProfile,
  random: RandomSource,
  hook: HookPlan,
  anchor: readonly MusicalEvent[],
  chordTimes: readonly number[],
): PlannedNote[] {
  const basePattern = createBaseSequencePattern(layer, settings.sequence, random);
  const totalBars = settings.length;
  const motifContour = layer === "melody"
    ? shapeHookContour(createMelodyContour(Math.max(1, getBaseWindowCount(basePattern)), settings, profile, sectionProfile, random), hook)
    : [];
  const densityMultiplier = layer === "melody" ? sectionProfile.melodyDensityMultiplier : sectionProfile.bassDensityMultiplier;
  const evolveWindows = layer === "melody" ? evolveMelodyWindows : evolveBassWindows;
  const planned: PlannedNote[] = [];

  for (let barIndex = 0; barIndex < totalBars; barIndex += 1) {
    const context: EvolutionBarContext = { barIndex, totalBars, evolution: settings.sequence.evolution };
    const response = createPatternForBar(basePattern, layer, settings.sequence, barIndex, totalBars, random);
    const pattern = developHookPattern(basePattern, response, settings, barIndex);
    const fullWindows = reshapeWindowsByDensity(getSequenceWindows(pattern), densityMultiplier);
    const rhythmicWindows = leaveHookSpace(fullWindows, layer, hook, settings, barIndex, anchor, chordTimes);
    const windows = evolveWindows(renderSequenceWindows(rhythmicWindows, barIndex, layer, settings), settings, context, sectionProfile);
    const contour = layer === "melody"
      ? evolveMelodyContour(motifContour, windows.length, settings, context, sectionProfile, random)
      : [];

    windows.forEach((window, noteIndex) => {
      planned.push({ window, context, noteIndex, contourMotion: contour[noteIndex] ?? 0 });
    });
  }

  return planned;
}

function buildPart(
  layer: "melody" | "bass",
  progression: ChordEvent[],
  scaleNotes: readonly string[],
  settings: LoopSettings,
  profile: MoodProfile,
  sectionProfile: SectionProfile,
  random: RandomSource,
  eventPrefix: string,
  hook: HookPlan,
  anchor: readonly MusicalEvent[] = [],
  performanceFocus: HookFocus = hook.focus,
): TimedNote[] {
  const harmony = [...progression].sort((left, right) => left.time - right.time);
  const planned = planPart(layer, settings, profile, sectionProfile, random, hook, anchor, harmony.map((chord) => chord.time));
  const harmonies = planned.map(({ window }) => getHarmonyAtTime(harmony, window.time));
  const notes: TimedNote[] = [];
  const opening: TimedNote[] = [];
  let barNotes: TimedNote[] = [];
  const accentPosition = hookAccentPosition(planned.filter(({ context }) => context.barIndex === 0).map(({ window }) => window), hook);
  const durationMultiplier = layer === "melody" ? sectionProfile.melodyDurationMultiplier : sectionProfile.bassDurationMultiplier;

  planned.forEach(({ window, context, noteIndex, contourMotion }, index) => {
    const chord = harmonies[index];
    const previousChord = harmonies[index - 1];
    const nextChord = harmonies[(index + 1) % planned.length];
    const followingChord = harmony.find((span) => span.time > window.time);
    const nextTime = planned[index + 1]?.window.time ?? planned[0].window.time + settings.length * 4;
    const beatInBar = window.nominalTime - context.barIndex * 4;
    if (noteIndex === 0) barNotes = [];
    const previousPitch = notes[index - 1]?.pitch;
    const repeatGesture = context.barIndex > 0 && beatInBar < recurringPrefixBeats(settings, context.barIndex) - 1e-8;
    const motifTarget = repeatGesture
      ? recurrentHookPitch(opening, barNotes, beatInBar, chord, harmonies[0], previousPitch)
      : layer === "bass" && hook.focus === "bass" && context.barIndex === 0
        ? chord.bassNote + hook.bassFigure[noteIndex % hook.bassFigure.length]
        : undefined;
    const leading = performanceFocus === layer || performanceFocus === "rhythm";
    const sharedAttack = !leading && noteIndex > 0 && anchor.some((event) => event.velocity > 0
      && (Math.abs((event.nominalTime ?? event.time) - window.nominalTime) < 0.08 || Math.abs(event.time - window.time) < 0.08));
    const gateMultiplier = durationMultiplier * (sharedAttack ? 0.78 : 1);
    const pitchContext = {
      chord, previousChord, nextChord, followingChord, scaleNotes, settings,
      previousPitch, motifTarget,
      noteIndex, time: window.time,
      duration: Math.min(window.duration * gateMultiplier, window.endTime - window.time),
      nextTime,
      strongAccent: isStrongAccent(beatInBar),
      firstInHarmony: previousChord !== chord || noteIndex === 0,
      lastInHarmony: nextChord !== chord || index === planned.length - 1,
    };
    const pitch = layer === "melody"
      ? chooseMelodyPitch({ ...pitchContext, contourMotion, repeatPitchChance: sectionProfile.repeatPitchChance }, random)
      : chooseBassPitch({ ...pitchContext, passingChanceMultiplier: sectionProfile.bassPassingChanceMultiplier }, random);
    const baseVelocity = layer === "melody"
      ? chooseMelodyVelocity(beatInBar, noteIndex, settings, profile, context, sectionProfile)
      : chooseBassVelocity(beatInBar, noteIndex, profile, settings, context, sectionProfile);
    const accent = accentPosition !== undefined && Math.abs(beatInBar - accentPosition) < 1e-8;
    const velocity = clampVelocity(baseVelocity + (leading && accent ? 0.13 : leading ? -0.02 : sharedAttack ? -0.075 : -0.045));
    const note = createPerformedNote(
      `${eventPrefix}-${context.barIndex}-${noteIndex}`, pitch,
      window, gateMultiplier, velocity, settings.sequence.style,
    );
    // A held trigger may straddle a bridge anticipation. Keep common tones
    // and intended pedals sounding, but release incompatible old harmony.
    const incompatibleChange = harmony.find((span) =>
      span.time > note.time && span.time < note.time + note.duration
      && !span.tones.some((tone) => Note.chroma(tone) === pitch % 12)
      && !(layer === "bass" && span.bassNote % 12 === pitch % 12),
    );
    if (incompatibleChange) note.duration = incompatibleChange.time - note.time;
    notes.push(note);
    barNotes.push(note);
    if (context.barIndex === 0) opening.push(note);
  });

  return notes;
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

function isStrongAccent(beat: number): boolean {
  return Math.abs((beat % 4) - 0) < 0.001 || Math.abs((beat % 4) - 2) < 0.001;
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
