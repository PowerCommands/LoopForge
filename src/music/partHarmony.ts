import { Note } from "tonal";
import { getChordScaleNotes } from "./harmony";
import type { RandomSource } from "./random";
import type { ChordEvent, LoopSettings, Mood, SequenceRegister } from "./types";

interface PitchContext {
  chord: ChordEvent;
  nextChord: ChordEvent;
  previousChord?: ChordEvent;
  followingChord?: ChordEvent;
  scaleNotes: readonly string[];
  settings: LoopSettings;
  previousPitch?: number;
  motifTarget?: number;
  noteIndex: number;
  time: number;
  duration: number;
  nextTime: number;
  strongAccent: boolean;
  firstInHarmony: boolean;
  lastInHarmony: boolean;
}

export interface MelodyPitchContext extends PitchContext {
  contourMotion: number;
  repeatPitchChance: number;
}

export interface BassPitchContext extends PitchContext {
  passingChanceMultiplier: number;
}

interface Register {
  min: number;
  max: number;
  center: number;
}

const MELODY_REGISTERS: Record<SequenceRegister, Register> = {
  low: { min: 60, max: 78, center: 68 },
  mid: { min: 65, max: 85, center: 75 },
  high: { min: 72, max: 91, center: 82 },
  wide: { min: 60, max: 91, center: 75 },
};

const BASS_REGISTERS: Record<SequenceRegister, Register> = {
  low: { min: 31, max: 48, center: 38 },
  mid: { min: 33, max: 54, center: 42 },
  high: { min: 40, max: 57, center: 49 },
  wide: { min: 31, max: 55, center: 42 },
};

const MOOD_MELODY_CENTER: Record<Mood, number> = {
  Balanced: 0, Dark: -2, Bright: 2, Sparse: -1, Intense: 2, Calm: -2,
};

const MOOD_TENSION_CHANCE: Record<Mood, number> = {
  Balanced: 0.62, Dark: 0.7, Bright: 0.58, Sparse: 0.35, Intense: 0.8, Calm: 0.43,
};

const MOOD_BASS_APPROACH_CHANCE: Record<Mood, number> = {
  Balanced: 0.5, Dark: 0.5, Bright: 0.55, Sparse: 0.23, Intense: 0.72, Calm: 0.32,
};

function pitchClasses(tones: readonly string[]): Set<number> {
  return new Set(tones.map(Note.chroma).filter(Number.isFinite));
}

function chordPitchClasses(chord: ChordEvent): Set<number> {
  const classes = pitchClasses(chord.tones);
  if (classes.size === 0) {
    const root = Note.chroma(chord.root);
    classes.add(Number.isFinite(root) ? root : chord.bassNote % 12);
  }
  return classes;
}

function pitchesInRegister(classes: Set<number>, register: Register): number[] {
  return Array.from({ length: register.max - register.min + 1 }, (_, index) => register.min + index)
    .filter((pitch) => classes.has(pitch % 12));
}

/** Project a transformed interval onto the current harmony in the player's register. */
export function responsePitch(chord: ChordEvent, layer: "melody" | "bass", register: SequenceRegister,
  target: number, previous?: number): number {
  const range = layer === "melody" ? MELODY_REGISTERS[register] : BASS_REGISTERS[register];
  const pitches = pitchesInRegister(chordPitchClasses(chord), range);
  const cost = (pitch: number) => Math.abs(pitch - target)
    + (previous === undefined ? 0 : Math.max(0, Math.abs(pitch - previous) - 7) * 2)
    + (layer === "melody" ? melodicVoicingCost(pitch, chord, range, false) : bassVoicingCost(pitch, chord));
  return pitches.reduce((best, pitch) => cost(pitch) < cost(best) ? pitch : best);
}

function nearestDistance(pitch: number, targets: number[]): number {
  return Math.min(...targets.map((target) => Math.abs(pitch - target)));
}

function chooseByScore(pitches: number[], score: (pitch: number) => number, random: RandomSource): number {
  const scores = pitches.map(score);
  const best = Math.min(...scores);
  const weights = scores.map((value) => Math.exp(-(value - best) / 1.15));
  let choice = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let index = 0; index < pitches.length; index += 1) {
    choice -= weights[index];
    if (choice <= 0) return pitches[index];
  }
  return pitches[pitches.length - 1];
}

// Move through the actual pitches of the local scale so crossing C no longer
// creates an accidental octave jump. The contour still comes from the phrase.
function moveByScaleSteps(pitch: number, motion: number, scale: Set<number>): number {
  const direction = Math.sign(motion);
  let remaining = Math.abs(motion);
  while (remaining > 0) {
    pitch += direction;
    if (scale.has((pitch % 12 + 12) % 12)) remaining -= 1;
  }
  return pitch;
}

function melodicVoicingCost(pitch: number, chord: ChordEvent, register: Register, tension: boolean): number {
  // The intended chord tones still determine musical choices for legacy edits
  // and silent chord layers. Actual notes only supply register and spacing hints.
  const voices = chord.notes.map((note) => note.pitch);
  const top = voices.length > 0 ? Math.max(...voices) : register.min - 2;
  const crossing = Math.max(0, top + 2 - pitch) * 0.4;
  const unison = voices.includes(pitch) ? 2.5 : 0;
  const closeDissonance = tension && nearestDistance(pitch, voices) === 1 ? 2.4 : 0;
  return crossing + unison + closeDissonance;
}

export function chooseMelodyPitch(input: MelodyPitchContext, random: RandomSource): number {
  const { chord, nextChord, previousChord, previousPitch, settings } = input;
  const register = MELODY_REGISTERS[settings.sequence.register];
  const center = register.center + MOOD_MELODY_CENTER[settings.mood] + (settings.section === "chorus" ? 2 : 0);
  const tones = chordPitchClasses(chord);
  const scale = pitchClasses(getChordScaleNotes(input.scaleNotes, chord));
  for (const tone of tones) scale.add(tone);
  const anchors = pitchesInRegister(tones, register);
  const nextAnchors = pitchesInRegister(chordPitchClasses(nextChord), register);
  const previousWasTension = previousPitch !== undefined && previousChord !== undefined
    && !chordPitchClasses(previousChord).has(previousPitch % 12);
  const nextGap = input.nextTime - input.time;
  const canResolve = input.nextTime < settings.length * 4 && nextGap <= 1.25 && input.duration <= 1;
  const isArpeggio = settings.sequence.style === "arp-like";
  const heldAcrossChange = input.followingChord !== undefined
    && input.time + input.duration > input.followingChord.time + 1e-8;
  const heldChordTones = heldAcrossChange && input.followingChord ? chordPitchClasses(input.followingChord) : undefined;
  let motion = input.contourMotion;
  if (previousPitch !== undefined && (random() < input.repeatPitchChance
    || (settings.sequence.style === "pulsing" && input.noteIndex % 2 === 1 && random() < 0.65))) {
    motion = 0;
  }
  const wide = settings.sequence.register === "wide";
  const comfortableRange = wide ? 11 : 7;
  const lowerTurn = Math.max(register.min, center - comfortableRange);
  const upperTurn = Math.min(register.max, center + comfortableRange);
  let target = previousPitch === undefined ? center : moveByScaleSteps(previousPitch, motion, scale);
  // When a repeated ascending or descending contour reaches the edge of its
  // melodic register, turn the phrase back inward rather than saturating on
  // one high or low note for the remainder of the pattern.
  if (motion > 0 && target > upperTurn) target = 2 * upperTurn - target;
  if (motion < 0 && target < lowerTurn) target = 2 * lowerTurn - target;
  // An actual earlier gesture gives a more specific target than the generic
  // directional contour. Harmonic eligibility and resolution still apply.
  if (input.motifTarget !== undefined) target = input.motifTarget;

  let candidates = anchors;
  if (previousWasTension && previousPitch !== undefined) {
    // A passing tone, anticipation or prepared suspension resolves at the next
    // attack. A common tone at the change can resolve without moving at all.
    const close = anchors.filter((pitch) => Math.abs(pitch - previousPitch) <= 2);
    if (close.length) candidates = close;
  } else if (previousPitch !== undefined && canResolve && !isArpeggio) {
    const canSuspend = input.firstInHarmony && previousChord !== chord && nextChord === chord
      && !tones.has(previousPitch % 12) && nearestDistance(previousPitch, anchors) <= 2
      && previousPitch >= register.min && previousPitch <= register.max && random() < 0.14;
    if (canSuspend && melodicVoicingCost(previousPitch, chord, register, true) < 3) return previousPitch;

    if (!input.strongAccent && !input.firstInHarmony && !heldAcrossChange
      && random() < MOOD_TENSION_CHANCE[settings.mood]) {
      // Weak short notes can approach the next chord or decorate this one,
      // but their entry and available exit must be stepwise.
      const localPitches = pitchesInRegister(scale, register);
      const canAnticipate = input.lastInHarmony && nextGap <= 0.75;
      const approachPitches = canAnticipate ? [...new Set([...localPitches, ...nextAnchors])] : localPitches;
      const passing = approachPitches.filter((pitch) => !tones.has(pitch % 12)
        && Math.abs(pitch - previousPitch) > 0 && Math.abs(pitch - previousPitch) <= 2
        && nearestDistance(pitch, nextAnchors) <= 2);
      candidates = [...anchors, ...passing];
    }
  }

  const rootClass = Note.chroma(chord.root);
  const orderedTones = [...tones].sort((a, b) => ((a - rootClass + 12) % 12) - ((b - rootClass + 12) % 12));
  const arpTone = orderedTones[input.noteIndex % orderedTones.length];
  return chooseByScore(candidates, (pitch) => {
    const isTension = !tones.has(pitch % 12);
    const leap = previousPitch === undefined ? 0 : Math.abs(pitch - previousPitch);
    const expressiveLeap = wide || Math.abs(motion) >= 3 || isArpeggio;
    const leapCost = Math.max(0, leap - (expressiveLeap ? 7 : 5)) * 1.8;
    const centerDistance = Math.abs(pitch - center);
    const registerCost = centerDistance * 0.2 + Math.max(0, centerDistance - comfortableRange + 2) * 0.45;
    const contourCost = Math.abs(pitch - target) * (input.motifTarget !== undefined ? 2.45 : isArpeggio ? 0.5 : 0.92);
    const arpCost = isArpeggio && pitch % 12 !== arpTone ? 4 : 0;
    const repetitionCost = motion !== 0 && previousPitch === pitch && settings.sequence.style !== "pulsing" ? 1.3 : 0;
    const resolutionCost = previousWasTension ? leap * 0.7 : 0;
    const nextCost = heldChordTones ? (heldChordTones.has(pitch % 12) ? 0 : 4)
      : input.lastInHarmony ? nearestDistance(pitch, nextAnchors) * 0.32 : 0;
    const tensionCost = isTension ? 0.75 : 0;
    return contourCost + registerCost + leapCost + arpCost + repetitionCost + resolutionCost + nextCost + tensionCost
      + melodicVoicingCost(pitch, chord, register, isTension);
  }, random);
}

function bassVoicingCost(pitch: number, chord: ChordEvent): number {
  if (!chord.notes.length) return 0;
  const lowestVoice = Math.min(...chord.notes.map((note) => note.pitch));
  return Math.max(0, pitch - lowestVoice + 4) * 0.65;
}

export function chooseBassPitch(input: BassPitchContext, random: RandomSource): number {
  const { chord, nextChord, previousPitch, settings } = input;
  const intent = chord.bassNote;
  // Explicit inversion or pedal intent also survives a prior edit or migration.
  if (input.firstInHarmony || previousPitch === undefined) return intent;

  const register = BASS_REGISTERS[settings.sequence.register];
  const root = Note.chroma(chord.root);
  const tones = chordPitchClasses(chord);
  // Legacy chord tone arrays can be in voicing order. Use intervals from the
  // intended root to find the support tones, independently of enharmonic spelling.
  const interval = (tone: number) => (tone - root + 12) % 12;
  const fifth = [...tones].find((tone) => [6, 7, 8].includes(interval(tone))) ?? root;
  const third = [...tones].find((tone) => [3, 4].includes(interval(tone))) ?? root;
  const intentClass = intent % 12;
  // An old edited document can explicitly request an extreme first attack.
  // Subsequent supports use the equivalent pitch class in the bass register.
  const supportIntent = intent >= register.min && intent <= register.max ? intent
    : pitchesInRegister(new Set([intentClass]), register)
      .reduce((nearest, pitch) => Math.abs(pitch - register.center) < Math.abs(nearest - register.center) ? pitch : nearest);
  const pedal = !tones.has(intentClass)
    || (nextChord.root !== chord.root && nextChord.bassNote === intent)
    || (input.previousChord && input.previousChord.root !== chord.root && input.previousChord.bassNote === intent);

  const nextBass = nextChord.bassNote;
  const nextGap = input.nextTime - input.time;
  const cadential = (root - Note.chroma(nextChord.root) + 12) % 12 === 7;
  const approachChance = MOOD_BASS_APPROACH_CHANCE[settings.mood] * input.passingChanceMultiplier + (cadential ? 0.1 : 0);
  if (input.lastInHarmony && nextBass !== intent && nextGap <= 1.25 && input.duration <= 1
    && random() < approachChance) {
    const localScale = pitchClasses(getChordScaleNotes(input.scaleNotes, chord));
    const approaches = [nextBass - 2, nextBass - 1, nextBass + 1, nextBass + 2]
      .filter((pitch) => pitch >= register.min && pitch <= register.max
        && Math.abs(pitch - previousPitch) <= 7 && pitch !== nextBass
        && (input.strongAccent ? tones.has(pitch % 12) : localScale.has(pitch % 12)
          || (settings.mood === "Intense" && Math.abs(pitch - nextBass) === 1)));
    if (approaches.length) {
      return chooseByScore(approaches, (pitch) => Math.abs(pitch - previousPitch) * 0.45
        + Math.abs(pitch - nextBass) * 0.5 + bassVoicingCost(pitch, chord), random);
    }
  }

  const style = settings.sequence.style;
  const softMood = settings.mood === "Sparse" || settings.mood === "Calm";
  const patternIndex = input.noteIndex % 4;
  const targetClass = style === "arp-like" ? [intentClass, third, fifth, root][patternIndex]
    : pedal || input.strongAccent || (style === "pulsing" && input.noteIndex % 2 === 0) ? intentClass
      : [root, fifth, root, softMood ? fifth : third][patternIndex];
  const candidates = pitchesInRegister(new Set([root, intentClass, third, fifth]), register);
  const preferOctave = style === "arp-like" && patternIndex === 3 && supportIntent + 12 <= register.max;
  return chooseByScore(candidates, (pitch) => {
    const move = Math.abs(pitch - previousPitch);
    const classCost = pitch % 12 === targetClass ? 0 : pedal ? 4.5 : 2;
    const octaveCost = preferOctave ? Math.abs(pitch - supportIntent - 12) * 0.3 : Math.abs(pitch - supportIntent) * 0.12;
    const anchorCost = input.strongAccent || pedal || (style === "pulsing" && input.noteIndex % 2 === 0)
      ? Math.abs(pitch - supportIntent) * 0.22 : 0;
    const repetitionCost = !softMood && !pedal && !input.strongAccent && targetClass !== intentClass
      && pitch === previousPitch ? 1.4 : 0;
    const centerCost = Math.abs(pitch - register.center) * 0.14;
    const motifCost = input.motifTarget === undefined ? 0 : Math.abs(pitch - input.motifTarget) * 1.8;
    return move * 0.3 + Math.max(0, move - 7) * 0.9 + classCost + octaveCost + anchorCost + motifCost
      + repetitionCost + centerCost + bassVoicingCost(pitch, chord);
  }, random);
}
