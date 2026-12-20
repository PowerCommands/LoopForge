import { Chord, Interval, Key, Mode, Note, VoiceLeading } from "tonal";
import type { RandomSource } from "./random";
import type { ChordEvent, LoopSettings, Mood } from "./types";

type KeyScale = ReturnType<typeof Key.majorKey> | ReturnType<typeof Key.minorKey>["natural"];
export type ExperimentalHarmony = "approach" | "pedal";

interface DegreeHarmony {
  degree: number;
  roman: string;
  function: string;
  symbol: string;
  seventh: string;
  scaleNotes: readonly string[];
}

/** Derived tonal vocabulary for generation. The musical document stores the chosen spans. */
export interface HarmonicContext {
  tonic: string;
  mode: "ionian" | "aeolian";
  scaleNotes: string[];
  degrees: DegreeHarmony[];
}

interface HarmonyProfile {
  openingMajor: number[];
  openingMinor: number[];
  motionMajor: number[];
  motionMinor: number[];
  repeat: number;
  color: number;
  borrowing: number;
  inversion: number;
  pedal: number;
  velocity: number;
}

const PROFILES: Record<Mood, HarmonyProfile> = {
  Balanced: {
    openingMajor: [7, 0, 0, 2, 0, 3, 0], openingMinor: [8, 0, 2, 1, 0, 2, 0],
    motionMajor: [5, 3, 1, 5, 5, 4, 1], motionMinor: [5, 2, 3, 5, 4, 5, 4],
    repeat: 0.7, color: 0.4, borrowing: 0.25, inversion: 0.3, pedal: 0.1, velocity: 0.55,
  },
  Dark: {
    openingMajor: [3, 0, 2, 0, 0, 8, 0], openingMinor: [10, 0, 1, 2, 0, 1, 0],
    motionMajor: [3, 4, 4, 4, 3, 7, 2], motionMinor: [6, 4, 2, 5, 5, 6, 4],
    repeat: 1.1, color: 0.52, borrowing: 0.62, inversion: 0.28, pedal: 0.2, velocity: 0.49,
  },
  Bright: {
    openingMajor: [11, 0, 0, 3, 1, 1, 0], openingMinor: [6, 0, 6, 0, 0, 2, 0],
    motionMajor: [8, 3, 1, 7, 6, 3, 3], motionMinor: [5, 1, 7, 5, 3, 5, 6],
    repeat: 0.45, color: 0.43, borrowing: 0.42, inversion: 0.35, pedal: 0.05, velocity: 0.59,
  },
  Sparse: {
    openingMajor: [10, 0, 0, 0, 0, 2, 0], openingMinor: [11, 0, 0, 0, 0, 1, 0],
    motionMajor: [8, 1, 0.4, 6, 4, 3, 0.3], motionMinor: [8, 0.4, 2, 4, 3, 5, 4],
    repeat: 3.8, color: 0.18, borrowing: 0.12, inversion: 0.12, pedal: 0.3, velocity: 0.43,
  },
  Intense: {
    openingMajor: [8, 0, 0, 1, 0, 4, 0], openingMinor: [12, 0, 0, 0, 0, 1, 0],
    motionMajor: [5, 4, 1, 6, 9, 5, 2], motionMinor: [6, 4, 2, 6, 9, 5, 4],
    repeat: 0.55, color: 0.35, borrowing: 0.55, inversion: 0.18, pedal: 0.15, velocity: 0.64,
  },
  Calm: {
    openingMajor: [10, 0, 0, 1, 0, 2, 0], openingMinor: [10, 0, 1, 0, 0, 2, 0],
    motionMajor: [8, 2, 3, 7, 2, 6, 0.7], motionMinor: [7, 1, 5, 5, 2, 5, 3],
    repeat: 2.2, color: 0.62, borrowing: 0.2, inversion: 0.4, pedal: 0.3, velocity: 0.45,
  },
};

// Relative weights describe motion between scale degrees. Modal variants share
// these positions, but are admitted only where their chromatic motion is useful.
const MAJOR_MOTION = [
  [0, 2, 1, 4, 3, 4, 1],
  [1, 0, 0.5, 2, 5, 1, 1],
  [1, 1, 0, 3, 1, 5, 0.5],
  [4, 2, 1, 0, 5, 2, 1],
  [6, 0.5, 0.5, 2, 0, 3, 0.5],
  [2, 3, 1, 5, 4, 0, 1],
  [5, 0.5, 1, 3, 0.5, 1, 0],
];

const MINOR_MOTION = [
  [0, 1, 2, 4, 3, 5, 4],
  [1, 0, 0.5, 2, 5, 1, 1],
  [2, 0.5, 0, 2, 2, 4, 4],
  [5, 1, 1, 0, 5, 3, 3],
  [6, 0.5, 1, 2, 0, 3, 2],
  [4, 2, 3, 3, 4, 0, 5],
  [5, 0.5, 4, 3, 2, 3, 0],
];

function pitchClasses(tones: readonly string[]): Set<number> {
  return new Set(tones.map(Note.chroma));
}

function uniqueTones(tones: readonly string[]): string[] {
  const seen = new Set<number>();
  return tones.filter((tone) => {
    const chroma = Note.chroma(tone);
    if (!Number.isFinite(chroma) || seen.has(chroma)) return false;
    seen.add(chroma);
    return true;
  });
}

function romanFor(grade: string, symbol: string): string {
  const quality = Chord.get(symbol).quality;
  return quality === "Minor" || quality === "Diminished" ? grade.toLowerCase() : grade;
}

function getKeyDegrees(key: KeyScale): DegreeHarmony[] {
  return key.triads.map((symbol, index) => ({
    degree: index,
    roman: romanFor(key.grades[index], symbol),
    function: key.chordsHarmonicFunction[index],
    symbol,
    seventh: key.chords[index],
    scaleNotes: key.scale,
  }));
}

export function getHarmonicContext(settings: Pick<LoopSettings, "key" | "scale">): HarmonicContext {
  const tonic = Note.pitchClass(settings.key) || "C";
  const mode = settings.scale === "Minor" ? "aeolian" : "ionian";
  const key = mode === "ionian" ? Key.majorKey(tonic) : Key.minorKey(tonic).natural;
  return { tonic, mode, scaleNotes: [...key.scale], degrees: getKeyDegrees(key) };
}

/** Inflect the local scale with the authoritative chord's altered degrees. */
export function getChordScaleNotes(scaleNotes: readonly string[], chord: ChordEvent): string[] {
  const tones = uniqueTones(chord.tones);
  const chromas = pitchClasses(tones);
  const inflected = scaleNotes.map((note) => {
    if (chromas.has(Note.chroma(note))) return note;
    return tones.find((tone) => tone[0] === note[0]) ?? note;
  });
  return uniqueTones([...inflected, ...tones]);
}

function chooseWeighted<T>(items: readonly T[], weights: readonly number[], random: RandomSource): T {
  let threshold = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let index = 0; index < items.length; index += 1) {
    threshold -= weights[index];
    if (threshold < 0) return items[index];
  }
  return items[items.length - 1];
}

function pickDegrees(context: HarmonicContext, settings: LoopSettings, profile: HarmonyProfile, random: RandomSource): DegreeHarmony[] {
  const major = context.mode === "ionian";
  const motion = major ? MAJOR_MOTION : MINOR_MOTION;
  const opening = major ? profile.openingMajor : profile.openingMinor;
  const bias = major ? profile.motionMajor : profile.motionMinor;
  const first = chooseWeighted(context.degrees, opening, random);
  const progression = [first];

  for (let bar = 1; bar < settings.length; bar += 1) {
    const previous = progression[bar - 1];
    const closing = bar === settings.length - 1;

    const weights = context.degrees.map((candidate) => {
      const repeats = candidate.degree === previous.degree;
      let weight = bias[candidate.degree] * (repeats ? profile.repeat : motion[previous.degree][candidate.degree]);
      if (closing) {
        // Prefer a convincing return to the opening chord on repetition.
        weight *= candidate.degree === first.degree ? 1.4 : 0.7 + motion[candidate.degree][first.degree] * 0.5;
        if (settings.section === "outro" || settings.section === "intro") {
          weight *= candidate.degree === 0 ? 2.5 : 0.7;
        } else if (settings.mood === "Intense" && candidate.function === "D") {
          weight *= 2;
        }
      }
      if (bar === 1 && repeats && settings.length === 2) weight *= 0.3;
      return weight;
    });

    progression.push(chooseWeighted(context.degrees, weights, random));
  }

  return progression;
}

function modalDegree(context: HarmonicContext, mode: string, degree: number, roman: string, role: string): DegreeHarmony {
  return {
    degree,
    roman,
    function: role,
    symbol: Mode.triads(mode, context.tonic)[degree],
    seventh: Mode.seventhChords(mode, context.tonic)[degree],
    scaleNotes: Mode.notes(mode, context.tonic),
  };
}

function chooseModalInflection(
  progression: DegreeHarmony[], context: HarmonicContext, settings: LoopSettings, profile: HarmonyProfile, random: RandomSource,
): DegreeHarmony[] {
  if (random() >= profile.borrowing) return progression;

  const options: { index: number; substitute: DegreeHarmony; weight: number }[] = [];
  const add = (index: number, substitute: DegreeHarmony, weight: number) => options.push({ index, substitute, weight });
  for (let index = 1; index < progression.length; index += 1) {
    const current = progression[index];
    const next = progression[(index + 1) % progression.length];
    if (context.mode === "ionian") {
      if (current.degree === 3 && [0, 5].includes(next.degree)) {
        add(index, modalDegree(context, "aeolian", 3, "iv", "SD"), settings.mood === "Dark" ? 5 : 2);
        add(index, modalDegree(context, "mixolydian", 6, "bVII", "SD"), settings.mood === "Bright" ? 5 : 1);
      }
      if (current.degree === 6 && [0, 3].includes(next.degree)) {
        add(index, modalDegree(context, "mixolydian", 6, "bVII", "SD"), settings.mood === "Bright" ? 5 : 3);
      }
      if (current.degree === 5 && [0, 3, 4].includes(next.degree) && settings.mood !== "Bright") {
        add(index, modalDegree(context, "aeolian", 5, "bVI", "SD"), settings.mood === "Dark" ? 4 : 1);
      }
      if (current.degree === 1 && [0, 4].includes(next.degree) && settings.mood === "Bright") {
        add(index, modalDegree(context, "lydian", 1, "II", "SD"), 3);
      }
    } else {
      if (current.degree === 4 && [0, 5].includes(next.degree)) {
        const harmonicDominant = getKeyDegrees(Key.minorKey(context.tonic).harmonic)[4];
        add(index, harmonicDominant, settings.mood === "Intense" ? 7 : 4);
      }
      if (current.degree === 3 && [0, 4, 6].includes(next.degree)) {
        add(index, modalDegree(context, "dorian", 3, "IV", "SD"), settings.mood === "Bright" ? 6 : 1);
      }
      if (current.degree === 1 && [0, 4].includes(next.degree) && settings.mood !== "Bright") {
        add(index, modalDegree(context, "phrygian", 1, "bII", "SD"), settings.mood === "Dark" || settings.mood === "Intense" ? 5 : 1);
      }
    }
  }

  if (options.length === 0) return progression;
  const { index, substitute } = chooseWeighted(options, options.map((option) => option.weight), random);
  // Change a single eligible occurrence, keeping the tonal center and the rest
  // of the progression intact.
  return progression.map((degree, position) => position === index ? substitute : degree);
}

function chordFitsScale(symbol: string, scaleNotes: readonly string[]): boolean {
  const chromas = pitchClasses(scaleNotes);
  const chord = Chord.get(symbol);
  return !chord.empty && chord.notes.every((tone) => chromas.has(Note.chroma(tone)));
}

function colorChord(degree: DegreeHarmony, next: DegreeHarmony, mood: Mood, profile: HarmonyProfile, random: RandomSource): string {
  const triad = Chord.get(degree.symbol);
  const dominantResolution = degree.function === "D" && degree.degree === 4 && next.degree === 0;
  const chance = dominantResolution && mood === "Intense" ? 0.8 : profile.color;
  if (random() >= chance) return degree.symbol;

  const root = triad.tonic!;
  const minor = triad.quality === "Minor";
  const major = triad.quality === "Major";
  const options: [string, number][] = [[degree.seventh, mood === "Intense" || mood === "Dark" ? 4 : 2]];
  if (major || minor) {
    options.push([`${root}${minor ? "madd9" : "add9"}`, mood === "Calm" || mood === "Bright" ? 6 : 3]);
    if (mood !== "Sparse" && mood !== "Intense") {
      const seventh = Chord.get(degree.seventh);
      const ninth = seventh.aliases.includes("maj7") ? "maj9" : minor ? "m9" : "9";
      options.push([`${root}${ninth}`, mood === "Calm" ? 2 : 0.8]);
    }
    if (mood === "Bright" || mood === "Calm") options.push([`${root}${minor ? "m6" : "6"}`, 2]);
    if (major) {
      options.push([`${root}sus2`, mood === "Bright" || mood === "Sparse" ? 4 : 1]);
      if (dominantResolution || degree.degree === 0 || degree.degree === 3) options.push([`${root}sus4`, 2]);
      if (dominantResolution && mood === "Intense") options.push([`${root}7sus4`, 3]);
    }
  }

  const available = options.filter(([symbol]) => chordFitsScale(symbol, degree.scaleNotes));
  if (available.length === 0) return degree.symbol;
  return chooseWeighted(available, available.map((option) => option[1]), random)[0];
}

function nearestPitch(tone: string, target: number, minimum: number, maximum: number): number {
  const chroma = Note.chroma(tone);
  const pitches = Array.from({ length: maximum - minimum + 1 }, (_, index) => minimum + index)
    .filter((pitch) => pitch % 12 === chroma);
  return pitches.reduce((nearest, pitch) => Math.abs(pitch - target) < Math.abs(nearest - target) ? pitch : nearest, pitches[0] ?? target);
}

function bassRange(settings: LoopSettings) {
  const register = settings.sequence.register;
  return {
    minimum: register === "low" ? 31 : register === "high" ? 42 : 34,
    maximum: register === "low" ? 43 : register === "high" ? 55 : 48,
  };
}

function intendedBassNotes(
  chords: ReturnType<typeof Chord.get>[], progression: DegreeHarmony[], context: HarmonicContext, settings: LoopSettings,
  profile: HarmonyProfile, random: RandomSource,
): number[] {
  const { minimum, maximum } = bassRange(settings);
  const basses: number[] = [];
  const keyName = `${context.tonic} ${context.mode === "ionian" ? "major" : "minor"}`;
  const functions = chords.map((chord, index) => Key.analyzeChord(keyName, chord.symbol, {
    previous: chords[(index - 1 + chords.length) % chords.length].symbol,
    next: chords[(index + 1) % chords.length].symbol,
  })[0]?.function || progression[index].function);
  for (let index = 0; index < chords.length; index += 1) {
    const chord = chords[index];
    const root = chord.tonic!;
    const previous = basses[index - 1];
    const center = previous ?? (minimum + maximum) / 2;
    const rootPitch = nearestPitch(root, center, minimum, maximum);
    let pitch = rootPitch;
    if (index > 0 && functions[index] !== "D" && random() < profile.inversion) {
      const alternatives = chord.notes.slice(1).filter((tone) => {
        const interval = Interval.semitones(Note.distance(root, tone));
        return interval === 3 || interval === 4 || interval === 7;
      }).map((tone) => nearestPitch(tone, center, minimum, maximum));
      const smoothest = alternatives.sort((left, right) => Math.abs(left - previous) - Math.abs(right - previous))[0];
      if (smoothest !== undefined && Math.abs(smoothest - previous) <= Math.abs(rootPitch - previous) + 1) pitch = smoothest;
    }
    basses.push(pitch);
  }

  // A short tonic pedal works under diatonic tonic/subdominant motion. A
  // compatible chord tone is required to avoid a low-register semitone grind.
  if (random() < profile.pedal && progression[0].degree === 0) {
    const tonicPitch = basses[0];
    const index = chords.findIndex((chord, position) => position > 0 && functions[position] === "SD" &&
      chord.notes.some((tone) => Note.chroma(tone) === Note.chroma(context.tonic)));
    if (index >= 0) basses[index] = tonicPitch;
  }
  return basses;
}

export function bassSymbol(symbol: string, root: string, bassNote: number, tones: readonly string[]): string {
  if (bassNote % 12 === Note.chroma(root)) return symbol;
  const bass = tones.find((tone) => Note.chroma(tone) === bassNote % 12) ?? Note.pitchClass(Note.fromMidi(bassNote));
  return `${symbol}/${bass}`;
}

interface PlannedHarmony {
  chord: ReturnType<typeof Chord.get>;
  roman: string;
  bassNote: number;
}

/** Reinterpret a single approach to a real destination, including the loop seam.
 * The dominant's third rises to the target root. A tritone substitute can
 * approach from above with the same guide-tone tritone in the upper voices. */
function approachTarget(plan: PlannedHarmony[], context: HarmonicContext, settings: LoopSettings, random: RandomSource): boolean {
  const targets = plan.flatMap(({ chord }, index) => {
    // Keep the opening chord and avoid requiring a repeat to finish an outro.
    if (index === 1 || (index === 0 && settings.section === "outro")) return [];
    if (chord.quality !== "Major" && chord.quality !== "Minor") return [];
    const weight = chord.tonic === context.tonic ? 1 : 5;
    return [{ index, weight: index === 0 ? weight : weight * 2 }];
  });
  if (!targets.length) return false;
  const { index } = chooseWeighted(targets, targets.map((target) => target.weight), random);
  const target = plan[index];
  const root = target.chord.tonic!;
  const { minimum, maximum } = bassRange(settings);
  target.bassNote = nearestPitch(root, target.bassNote, minimum, maximum);
  const substituteChance = settings.mood === "Intense" || settings.mood === "Dark" ? 0.5 : 0.15;
  const descending = target.bassNote === minimum || (target.bassNote < maximum && random() < substituteChance);
  // Keep the familiar dominant spelling. For a chromatic descent, avoid
  // double-flat chord names such as Bbb7 on the way to Ab.
  const dominantRoot = descending ? Note.simplify(Note.transpose(root, "2m")) : Note.transpose(root, "5P");
  plan[(index + plan.length - 1) % plan.length] = {
    chord: Chord.get(`${dominantRoot}7`),
    roman: (descending ? "subV" : "V") + (root === context.tonic ? "" : `/${target.roman}`),
    bassNote: target.bassNote + (descending ? 1 : -1),
  };
  return true;
}

/** Keep the opening bass while the upper voices exchange diatonic or
 * parallel-mode triads. Only use chord tones as pedal notes. */
function exchangeOverPedal(plan: PlannedHarmony[], context: HarmonicContext, settings: LoopSettings, random: RandomSource): void {
  const { bassNote, chord: opening } = plan[0];
  const openingClasses = pitchClasses(opening.notes);
  const parallel = context.mode === "ionian" ? Key.minorKey(context.tonic).natural : Key.majorKey(context.tonic);
  const preferMinor = settings.mood === "Dark" || settings.mood === "Intense";
  const preferMajor = settings.mood === "Bright";
  const options = [...context.degrees, ...getKeyDegrees(parallel)].flatMap(({ symbol, roman }) => {
    const chord = Chord.get(symbol);
    if (chord.quality === "Diminished" || chord.tonic === opening.tonic ||
      !pitchClasses(chord.notes).has(bassNote % 12) || (plan[1].chord.symbol === symbol && plan[1].bassNote === bassNote)) return [];
    const matchesMood = chord.quality === "Minor" ? preferMinor : preferMajor;
    const shared = chord.notes.filter((note) => openingClasses.has(Note.chroma(note))).length;
    return [{ chord, roman, weight: (matchesMood ? 3 : 1) * shared }];
  });
  if (!options.length) return;
  const { chord, roman } = chooseWeighted(options, options.map((option) => option.weight), random);
  plan[1] = { chord, roman, bassNote };
  const third = plan[2];
  if (third && third.chord.notes.slice(0, 3).some((tone) => Note.chroma(tone) === bassNote % 12)) {
    third.bassNote = bassNote;
  }
}

function planProgression(context: HarmonicContext, settings: LoopSettings, random: RandomSource, strategy?: ExperimentalHarmony): ChordEvent[] {
  const profile = PROFILES[settings.mood];
  const degrees = chooseModalInflection(pickDegrees(context, settings, profile, random), context, settings, profile, random);
  const symbols = new Map<string, string>();
  let colors = 0;
  const chords = degrees.map((degree, index) => {
    let symbol = symbols.get(degree.symbol);
    if (!symbol) {
      symbol = colors < (settings.length === 2 ? 1 : 2)
        ? colorChord(degree, degrees[(index + 1) % degrees.length], settings.mood, profile, random)
        : degree.symbol;
      if (symbol !== degree.symbol) colors += 1;
      symbols.set(degree.symbol, symbol);
    }
    return Chord.get(symbol);
  });
  const bassNotes = intendedBassNotes(chords, degrees, context, settings, profile, random);
  const plan = chords.map((chord, index) => ({ chord, roman: degrees[index].roman, bassNote: bassNotes[index] }));
  if (strategy === "pedal" || (strategy === "approach" && !approachTarget(plan, context, settings, random))) {
    exchangeOverPedal(plan, context, settings, random);
  }

  function createSpan(chordIndex: number, time: number, duration: number): ChordEvent {
    const { chord, roman, bassNote } = plan[chordIndex];
    const root = chord.tonic!;
    const suspended = chord.type.includes("suspended");
    return {
      id: "",
      symbol: bassSymbol(chord.symbol, root, bassNote, chord.notes),
      root,
      quality: suspended ? "suspended" : chord.quality.toLowerCase(),
      harmonicFunction: roman,
      bassNote,
      tones: [...chord.notes],
      bar: Math.floor(time / 4),
      time,
      duration,
      notes: [],
    };
  }

  return plan.flatMap((_, bar) => {
    const time = bar * 4;
    return settings.section === "bridge" && bar < settings.length - 1
      ? [createSpan(bar, time, 2), createSpan(bar + 1, time + 2, 2)]
      : [createSpan(bar, time, 4)];
  });
}

interface VoicingCandidate {
  notes: string[];
  cost: number;
}

function voicingCandidates(chord: ChordEvent, settings: LoopSettings, center: number, random: RandomSource): VoicingCandidate[] {
  const notes = uniqueTones(chord.tones);
  const registerLow = settings.sequence.register === "low" ? 46 : 49;
  const low = chord.bassNote >= 24 && chord.bassNote <= 55 ? Math.max(registerLow, chord.bassNote + 4) : registerLow;
  const registerHigh = settings.sequence.register === "high" || settings.sequence.register === "wide" ? 72 : 69;
  const high = Math.max(registerHigh, low + 11);
  const firstAttack = Math.min(...chord.notes.map((note) => note.time));
  const previousPitches = chord.notes.filter((note) => note.time === firstAttack).map((note) => note.pitch).sort((a, b) => a - b);
  const options = notes.map((tone) => {
    const pitches = Array.from({ length: high - low + 1 }, (_, index) => low + index).filter((pitch) => pitch % 12 === Note.chroma(tone));
    return pitches.map((pitch) => ({ pitch, note: Note.enharmonic(Note.fromMidi(pitch), tone) }));
  });

  // Each voicing contains every intended pitch class exactly once. Candidate
  // enumeration is bounded to the normal harmonic vocabulary (up to five tones).
  const choices = options.length <= 5
    ? options.reduce<{ pitch: number; note: string }[][]>((combinations, positions) =>
      combinations.flatMap((combination) => positions.map((position) => [...combination, position])), [[]])
    : [options.map((positions) => positions[0])];

  const candidates = choices.map((choice) => {
    const sorted = [...choice].sort((a, b) => a.pitch - b.pitch);
    const pitches = sorted.map(({ pitch }) => pitch);
    const bottom = pitches[0];
    const top = pitches[pitches.length - 1];
    const spread = top - bottom;
    const average = pitches.reduce((sum, pitch) => sum + pitch, 0) / pitches.length;
    const preferredSpread = notes.length === 3 ? 10 : notes.length === 4 ? 12 : 15;
    let cost = Math.abs(average - center) * 0.6 + Math.abs(spread - preferredSpread) * 0.45;
    if (chord.bassNote >= 24 && chord.bassNote <= 55) cost += Math.max(0, 6 - (bottom - chord.bassNote)) * 2.5;
    if (pitches.length === previousPitches.length && pitches.every((pitch, index) => pitch === previousPitches[index])) cost += 5;
    for (let index = 1; index < pitches.length; index += 1) {
      const gap = pitches[index] - pitches[index - 1];
      if (pitches[index - 1] < 55 && gap < 3) cost += (3 - gap) * 3;
      if (gap === 1) cost += 2;
      if (gap > 9) cost += (gap - 9) * 0.5;
    }
    return { notes: sorted.map(({ note }) => note), cost: cost + random() * 1.4 };
  });
  return candidates.sort((left, right) => left.cost - right.cost).slice(0, 14);
}

function chooseVoicings(progression: ChordEvent[], settings: LoopSettings, random: RandomSource): string[][] {
  const center = (settings.sequence.register === "low" ? 56 : settings.sequence.register === "high" ? 62 : 59) + random() * 4 - 2;
  const candidates = progression.map((chord) => voicingCandidates(chord, settings, center, random));
  // Evaluate the return to each promising opening voicing as part of the
  // path. Local spacing costs leave room for expression and variation, while
  // larger leaps between consecutive chords have greater influence.
  const paths = candidates[0].slice(0, 3).map((first) => {
    const cycle = [[first], ...candidates.slice(1), [{ ...first, cost: 0 }]];
    return VoiceLeading.path(cycle.map((choices) => choices.map(({ notes }) => notes)), {
      metric: "L1",
      maxLeap: 7,
      costs: cycle.map((choices) => choices.map(({ cost }) => cost * 0.6)),
    });
  });
  const path = paths.reduce((best, candidate) => candidate.cost < best.cost ? candidate : best);
  return path.voicings.slice(0, progression.length);
}

function regeneratePlan(existing: ChordEvent[], context: HarmonicContext, settings: LoopSettings): ChordEvent[] {
  const end = settings.length * 4;
  return existing.filter((span) => span.time >= 0 && span.time < end && span.duration > 0).map((span) => {
    const chord = Chord.get(span.symbol);
    const matchingDegree = context.degrees.find((degree) => Note.chroma(Chord.get(degree.symbol).tonic!) === Note.chroma(span.root));
    const fallback = !chord.empty ? Chord.getChord(Chord.tokenize(chord.symbol)[1], chord.tonic!).notes
      : matchingDegree ? Chord.get(matchingDegree.symbol).notes : [span.root];
    const tones = span.tones.length ? span.tones : fallback;
    const { edited: _edited, ...intent } = span;
    return {
      ...intent,
      bar: Math.floor(span.time / 4),
      duration: Math.min(span.duration, end - span.time),
      tones: tones.length > 0 ? tones : [span.root],
    };
  }).sort((left, right) => left.time - right.time);
}

export function buildProgression(
  context: HarmonicContext, settings: LoopSettings, random: RandomSource, eventPrefix: string, existingProgression?: ChordEvent[],
  strategy?: ExperimentalHarmony,
): ChordEvent[] {
  const retained = existingProgression && regeneratePlan(existingProgression, context, settings);
  const progression = retained?.length ? retained : planProgression(context, settings, random, strategy);
  const voicings = chooseVoicings(progression, settings, random);
  const baseVelocity = PROFILES[settings.mood].velocity;
  return progression.map((span, index) => {
    const id = `${eventPrefix}-span-${index}`;
    const attackDuration = settings.section === "chorus" ? Math.min(2, span.duration) : span.duration;
    const attackTimes = settings.section === "chorus" && span.duration > 2 ? [span.time, span.time + 2] : [span.time];
    const notes = voicings[index];
    return {
      ...span,
      id,
      notes: attackTimes.flatMap((time, attackIndex) => notes.map((note, noteIndex) => ({
        id: `${id}-${attackIndex}-${noteIndex}`,
        pitch: Note.midi(note)!,
        note,
        time,
        duration: Math.min(attackDuration, span.time + span.duration - time),
        velocity: baseVelocity + (noteIndex === notes.length - 1 ? 0.025 : 0) - attackIndex * 0.045 + random() * 0.04 - 0.02,
        nominalTime: time,
        grooveOffset: 0,
        expressiveOffset: 0,
        articulation: "sustain",
      }))),
    };
  });
}
