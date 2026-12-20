import { Note } from "tonal";
import type { RandomSource } from "./random";
import type { SequenceWindow } from "./sequence";
import type { ChordEvent, LayerName, LayerToggles, LoopSettings, MusicalEvent, SequencePattern, TimedNote } from "./types";

export type HookFocus = "melody" | "bass" | "rhythm";

/** Planning information only. The resulting hook lives in the performed events. */
export interface HookPlan {
  focus: HookFocus;
  cellLength: number;
  accentPosition: number;
  bassFigure: number[];
}

const FOCUS_WEIGHTS: Record<LoopSettings["mood"], [number, number, number]> = {
  Balanced: [0.48, 0.30, 0.22],
  Dark: [0.22, 0.56, 0.22],
  Bright: [0.64, 0.17, 0.19],
  Sparse: [0.38, 0.35, 0.27],
  Intense: [0.28, 0.34, 0.38],
  Calm: [0.56, 0.24, 0.20],
};

export function createHookPlan(settings: LoopSettings, random: RandomSource, retainedLayer?: LayerName): HookPlan {
  const [melody, bass, rhythm] = FOCUS_WEIGHTS[settings.mood];
  const rhythmicStyle = settings.sequence.style === "syncopated" || settings.sequence.style === "pulsing"
    || settings.sequence.style === "staccato";
  const draw = random() * (melody + bass + rhythm + (rhythmicStyle ? 0.18 : 0));
  const focus: HookFocus = retainedLayer === "chords" || retainedLayer === "drums" ? "rhythm"
    : retainedLayer ?? (draw < melody ? "melody" : draw < melody + bass ? "bass" : "rhythm");
  const gentle = settings.mood === "Sparse" || settings.mood === "Calm" || settings.mood === "Dark";
  const cellLength = gentle ? 2 + Math.floor(random() * 2) : 2 + Math.floor(random() * 3);
  const accentPosition = random();
  const figures = gentle ? [[0, 0, 7], [0, 7, 0], [0, 3, 0], [0, 0, 5]]
    : [[0, 7, 3, 7], [0, 7, 0, 12], [0, 3, 7, 0], [0, 0, 7, 3], [0, -5, 0, 7]];
  return { focus, cellLength, accentPosition, bassFigure: figures[Math.floor(random() * figures.length)] };
}

export function audibleHookFocus(plan: HookPlan, layers: LayerToggles): HookFocus {
  if (plan.focus === "rhythm" || layers[plan.focus]) return plan.focus;
  if (layers.melody) return "melody";
  if (layers.bass) return "bass";
  return "rhythm";
}

/** A and its response share a recognisable opening; only the tail is free. */
export function recurringPrefixBeats(settings: LoopSettings, bar: number): number {
  if (bar === 0 || (settings.length === 4 && bar === 2)) return 4;
  const final = bar === settings.length - 1;
  switch (settings.sequence.evolution) {
    case "static": return final && settings.sequence.variation === "high" ? 3 : 4;
    case "subtle variation": return final ? 3 : 3.5;
    case "developing": return final ? 2 : 3;
    case "call & response": return 2;
  }
}

export function developHookPattern(base: SequencePattern, response: SequencePattern, settings: LoopSettings, bar: number): SequencePattern {
  const prefixSteps = Math.round(recurringPrefixBeats(settings, bar) * base.length / 4);
  const steps = [...base.steps.slice(0, prefixSteps), ...response.steps.slice(prefixSteps)];
  // A response cannot extend a hold if the repeated statement ended in rest.
  for (let index = prefixSteps; index < steps.length; index += 1) {
    if (steps[index] === "hold" && steps[index - 1] === "rest") steps[index] = "rest";
  }
  return { ...base, steps };
}

/** Short directional cells repeat within the statement, with a possible turn
 * at the end. Pitch selection still adapts every event to its current harmony. */
export function shapeHookContour(contour: number[], plan: HookPlan): number[] {
  if (contour.length <= plan.cellLength + 1) return contour;
  const cell = contour.slice(1, plan.cellLength + 1);
  return contour.map((motion, index) => {
    if (index === 0 || index === contour.length - 1) return motion;
    const position = (index - 1) % (cell.length + 1);
    if (position === cell.length) return Math.max(-3, Math.min(3, -cell.reduce((sum, step) => sum + step, 0)));
    return cell[position];
  });
}

function nominal(event: MusicalEvent): number {
  return event.nominalTime ?? event.time;
}

/** Remove only surplus competing gestures. Opening and harmony attacks are
 * protected, and low-density user settings keep their entire trigger pattern. */
export function leaveHookSpace(
  windows: SequenceWindow[], layer: "melody" | "bass", plan: HookPlan, settings: LoopSettings,
  bar: number, anchor: readonly MusicalEvent[], chordTimes: readonly number[],
): SequenceWindow[] {
  if (settings.sequence.density === "low" || windows.length < 5) return windows;
  const supporting = plan.focus !== layer && (plan.focus !== "rhythm" || layer === "melody");
  const spacious = settings.mood === "Sparse" || settings.mood === "Calm";
  if (!supporting && !spacious) return windows;
  const firstInHarmony = new Set(chordTimes.map((time) => windows.find((window) => window.startBeat + bar * 4 >= time - 1e-8)));
  const candidates = windows.slice(1).filter((window) => !firstInHarmony.has(window))
    .map((window) => {
      const time = window.startBeat + bar * 4;
      const coincident = anchor.some((event) => Math.abs(nominal(event) - time) < 0.08 && event.velocity > 0);
      const short = 1 - Math.min(1, window.durationBeats);
      const offbeat = Math.abs(window.startBeat - Math.round(window.startBeat)) > 1e-8;
      return { window, score: (coincident ? 2 : 0) + (offbeat ? 0.8 : 0) + short };
    }).sort((left, right) => right.score - left.score || right.window.startBeat - left.window.startBeat);
  const removeCount = supporting && windows.length >= 8 ? 2 : 1;
  const omissions = new Set(candidates.slice(0, removeCount).map(({ window }) => window));
  return windows.filter((window) => !omissions.has(window));
}

function octaveNear(pitch: number, reference: number): number {
  return pitch + Math.round((reference - pitch) / 12) * 12;
}

/** Recurrence follows the actual opening event intervals. The first attack
 * finds a new harmonic anchor, and the remaining gesture follows its contour. */
export function recurrentHookPitch(
  opening: readonly TimedNote[], currentBar: readonly TimedNote[], timeInBar: number,
  chord: ChordEvent, openingChord: ChordEvent, previousPitch: number | undefined,
): number | undefined {
  if (!opening.length) return undefined;
  const reference = opening.find((note) => Math.abs(nominal(note) - timeInBar) < 1e-7);
  if (!reference) return undefined;
  if (currentBar.length) return currentBar[0].pitch + reference.pitch - opening[0].pitch;
  const rootMotion = Note.chroma(chord.root) - Note.chroma(openingChord.root);
  const rootAdjusted = Number.isFinite(rootMotion) ? octaveNear(reference.pitch + rootMotion, reference.pitch) : reference.pitch;
  return previousPitch === undefined ? rootAdjusted : octaveNear(rootAdjusted, previousPitch);
}

/** Custom emphasis remains tied to a rhythmic position as the note material
 * develops. Its actual dynamics continue through the shared groove stage. */
export function hookAccentPosition(windows: SequenceWindow[], plan: HookPlan): number | undefined {
  const offbeats = windows.slice(1).filter((window) => Math.abs(window.startBeat - Math.round(window.startBeat)) > 1e-8);
  const candidates = offbeats.length ? offbeats : windows.slice(1);
  return candidates[Math.floor(plan.accentPosition * candidates.length)]?.startBeat;
}
