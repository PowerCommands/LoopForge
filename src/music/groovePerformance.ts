import { Note } from "tonal";
import { chooseTreatment, developAnswers, type Treatment } from "./experimental";
import { audibleLayersForLoop } from "./loopHistory";
import { applyGrooveToBeat } from "./groove";
import { describeGroove, grooveTolerance, isPrimaryBeat, isQuarterBeat, nominalPosition, type GrooveIdentity } from "./grooveIdentity";
import type { HookFocus } from "./hook";
import { createRandomStream } from "./random";
import type { ChordEvent, DrumEvent, GeneratedLoop, LayerToggles, Mood, MusicalEvent, TimedNote, VariationStrength } from "./types";

type GrooveMode = "generate" | "reroll" | VariationStrength;
type PerformancePart = "chords" | "melody" | "bass" | DrumEvent["instrument"];
interface GrooveOptions {
  treatment?: Treatment;
  mode: GrooveMode;
  keep: LayerToggles;
  seed: number;
  source?: GeneratedLoop;
  hookFocus?: HookFocus;
}

interface PocketProfile {
  timingMs: Record<PerformancePart, number>;
  drive: number;
  space: number;
}

// These are musical performance heuristics, expressed in milliseconds so
// the pocket does not expand disproportionately at lower tempos.
const POCKETS: Record<Mood, PocketProfile> = {
  Balanced: { timingMs: { kick: 0, snare: 9, hihat: 3, bass: 5, melody: 7, chords: 7 }, drive: 0, space: 0.1 },
  Dark: { timingMs: { kick: 0, snare: 14, hihat: 5, bass: 8, melody: 13, chords: 10 }, drive: -0.02, space: 0.2 },
  Bright: { timingMs: { kick: -2, snare: 4, hihat: -3, bass: 0, melody: -6, chords: -4 }, drive: 0.04, space: 0.08 },
  Sparse: { timingMs: { kick: 0, snare: 11, hihat: 4, bass: 6, melody: 13, chords: 9 }, drive: -0.05, space: 0.27 },
  Intense: { timingMs: { kick: -4, snare: 2, hihat: -5, bass: -2, melody: -8, chords: -3 }, drive: 0.07, space: 0.04 },
  Calm: { timingMs: { kick: 1, snare: 17, hihat: 7, bass: 10, melody: 18, chords: 12 }, drive: -0.06, space: 0.23 },
};

const EPSILON = 1e-8;

interface GrooveContext {
  loop: GeneratedLoop;
  options: GrooveOptions;
  identity: GrooveIdentity;
  profile: PocketProfile;
  step: number;
  tolerance: number;
  maxOffset: number;
  pulse: number[][];
  accents: number[];
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function barOf(event: MusicalEvent): number {
  return Math.floor(event.time / 4);
}

function gridTime(nominal: number, context: GrooveContext): number {
  return applyGrooveToBeat(nominal, context.loop.settings.sequence.groove);
}

function gridOnset(event: MusicalEvent): number {
  return nominalPosition(event) + (event.grooveOffset ?? 0);
}

function hasProvenance(event: MusicalEvent): boolean {
  return event.nominalTime !== undefined && event.grooveOffset !== undefined && event.expressiveOffset !== undefined;
}

function isWithinLoop(event: MusicalEvent, context: GrooveContext): boolean {
  return event.time >= 0 && event.time < context.loop.totalBeats
    && event.duration > 0 && event.time + event.duration <= context.loop.totalBeats + EPSILON;
}

function nearestEvent<T extends MusicalEvent>(events: T[], time: number, radius: number): T | undefined {
  let nearest: T | undefined;
  for (const event of events) {
    if (event.velocity <= 0 || Math.abs(event.time - time) > radius) continue;
    if (!nearest || Math.abs(event.time - time) < Math.abs(nearest.time - time)) nearest = event;
  }
  return nearest;
}

function pulseOffset(event: MusicalEvent, part: PerformancePart, context: GrooveContext): number {
  const bar = clamp(Math.floor(nominalPosition(event) / 4), 0, context.pulse.length - 1);
  const beat = clamp(Math.floor(nominalPosition(event) - bar * 4 + EPSILON), 0, 3);
  const shared = context.pulse[bar][beat];
  const bpm = context.loop.settings.tempo;
  const pulseShape = context.profile.timingMs[part] + shared;
  return clamp(pulseShape * bpm / 60000, -context.maxOffset, context.maxOffset);
}

function targetTime(
  event: MusicalEvent, part: PerformancePart, context: GrooveContext, partner?: MusicalEvent,
): number {
  if (!hasProvenance(event) || !isWithinLoop(event, context)) return event.time;
  const grid = gridOnset(event);
  const performedOffset = event.time - grid;
  // The sequence planner can supply a substantial intentional delay for a
  // phrase entrance. Preserve it. Small pocket offsets are always recomputed
  // from the nominal position, so a sequence of variations cannot add them up.
  if (Math.abs(performedOffset) > context.maxOffset + EPSILON
    || ((context.options.mode === "generate" || context.options.mode === "reroll") && Math.abs(performedOffset) > EPSILON)) {
    return event.time;
  }
  const preferred = grid + pulseOffset(event, part, context);
  const relationship = partner
    ? partner.time + (part === "bass" ? 0.0025 : -0.0025) * context.loop.settings.tempo / 60
    : preferred;
  return clamp(relationship, grid - context.maxOffset, grid + context.maxOffset);
}

function accentLevel(event: MusicalEvent): number {
  const nominal = nominalPosition(event);
  if (isPrimaryBeat(nominal)) return 1;
  if (isQuarterBeat(nominal)) return 0.55;
  return Math.abs(nominal * 2 - Math.round(nominal * 2)) < 1e-6 ? 0.35 : 0.08;
}

function velocityTarget(event: MusicalEvent, target: number, context: GrooveContext): number {
  if (!event.velocity || event.velocity < 0.15) return event.velocity;
  const bar = clamp(barOf(event), 0, context.accents.length - 1);
  const response = bar % 2 === 1;
  const ending = bar === context.loop.settings.length - 1;
  const section = context.loop.settings.section;
  const phrase = context.accents[bar] + (response ? -0.022 : 0.015)
    + (section === "chorus" ? 0.03 : section === "intro" || section === "outro" ? -0.025 : 0)
    + (ending && context.loop.settings.sequence.evolution === "developing" ? 0.04 : 0);
  const destination = clamp(target + phrase + context.profile.drive, 0.17, 0.98);
  const weight = context.options.mode === "subtle" ? 0.32 : context.options.mode === "moderate" ? 0.68 : 0.92;
  return clamp(event.velocity + (destination - event.velocity) * weight, 0.01, 0.99);
}

function withTiming<T extends MusicalEvent>(event: T, time: number, duration: number, velocity: number): T {
  return {
    ...event, time, duration, velocity,
    ...(hasProvenance(event) && { expressiveOffset: time - gridOnset(event) }),
  };
}

function nearestGrid(time: number, start: number, end: number, context: GrooveContext): number {
  const ideal = Math.round(time / context.step);
  const candidates = [ideal - 1, ideal, ideal + 1]
    .map((index) => index * context.step)
    .filter((nominal) => nominal >= start && nominal < end);
  return candidates.sort((a, b) => Math.abs(gridTime(a, context) - time) - Math.abs(gridTime(b, context) - time))[0] ?? start;
}

/** Reinterpret at most one weak kick per bar. Accented downbeats are fixed,
 * and a kick can be left alone when the bass supplies a useful counter-rhythm. */
function coordinateKicks(drums: DrumEvent[], bass: TimedNote[], context: GrooveContext): DrumEvent[] {
  if (context.options.mode === "subtle" || !bass.length || context.loop.settings.sequence.density === "low") return drums;
  const random = createRandomStream(context.options.seed, "groove:kick-responses");
  const result = [...drums];
  for (const phrase of context.identity.bars) {
    const start = phrase.bar * 4;
    const end = start + 4;
    if (context.options.mode === "moderate" && phrase.bar % 2 === 0) continue;
    const kicks = result.filter((event) => barOf(event) === phrase.bar && event.instrument === "kick" && event.velocity > 0);
    if (!kicks.length) continue;
    const bassAttacks = bass.filter((note) => barOf(note) === phrase.bar && note.velocity > 0);
    const paired = bassAttacks.filter((note) => nearestEvent(kicks, note.time, context.tolerance)).length;
    // Keep an open bass response even in an energetic interpretation.
    if (paired >= Math.ceil(bassAttacks.length * 0.65)) continue;
    const snare = result.filter((event) => barOf(event) === phrase.bar && event.instrument === "snare");
    const candidates = bassAttacks.flatMap((note) => {
      const nominal = nearestGrid(note.time, start, end, context);
      const time = gridTime(nominal, context);
      if (isQuarterBeat(nominal) || nearestEvent(kicks, time, context.step * 0.55)
        || nearestEvent(snare.filter((event) => event.velocity >= 0.65), time, context.tolerance)
        || Math.abs(note.time - time) > context.maxOffset + context.tolerance) return [];
      return [{ nominal, time, score: note.velocity + 0.2 + random() * 0.35 }];
    });
    // A held bass note can supply the weight while the drummer places a
    // separate syncopated attack. In response bars, this is often preferable
    // to reinforcing another bass onset.
    for (const note of bassAttacks) {
      if (note.duration < context.step * 1.4) continue;
      const step = Math.ceil((note.time + context.tolerance * 2) / context.step);
      const nominal = step * context.step;
      const time = gridTime(nominal, context);
      if (time >= end || isQuarterBeat(nominal) || time <= note.time + context.tolerance
        || time + context.tolerance >= note.time + note.duration
        || nearestEvent(kicks, time, context.step * 0.55)
        || nearestEvent(snare.filter((event) => event.velocity >= 0.65), time, context.tolerance)) continue;
      candidates.push({ nominal, time, score: note.velocity + (phrase.bar % 2 === 1 ? 0.45 : 0.05) + random() * 0.2 });
    }
    candidates.sort((a, b) => b.score - a.score);
    const support = candidates[0];
    if (!support) continue;
    const movable = kicks.filter((event) => hasProvenance(event) && isWithinLoop(event, context)
      && !isQuarterBeat(nominalPosition(event)) && event.velocity < 0.9
      && Math.abs(event.time - gridOnset(event)) <= context.maxOffset + EPSILON
      && !nearestEvent(bassAttacks, event.time, context.tolerance)
      && !bassAttacks.some((note) => note.time < event.time && note.time + note.duration > event.time));
    const original = movable.sort((a, b) => a.velocity - b.velocity)[0];
    const baseDuration = Math.min(original?.duration ?? 0.18, end - support.time);
    if (!original && (kicks.length >= (context.loop.settings.sequence.density === "high" ? 6 : 4)
      || context.profile.space >= 0.2)) continue;
    const newKick: DrumEvent = {
      ...original, instrument: "kick",
      id: original?.id ?? `${context.loop.id}:groove:kick:${context.options.seed}:${phrase.bar}:${Math.round(support.nominal / context.step)}`,
      nominalTime: support.nominal,
      grooveOffset: support.time - support.nominal,
      expressiveOffset: 0,
      time: support.time,
      duration: baseDuration,
      velocity: Math.min(original?.velocity ?? 0.74, 0.79),
      articulation: "hit",
    };
    if (original) result[result.indexOf(original)] = newKick;
    else if (!result.some((event) => event.id === newKick.id)) result.push(newKick);
  }
  return result;
}

function performDrums(drums: DrumEvent[], bass: TimedNote[], context: GrooveContext): DrumEvent[] {
  const coordinated = coordinateKicks(drums, bass, context);
  const result = coordinated.map((event) => {
    if (!hasProvenance(event) || !isWithinLoop(event, context)) return event;
    const barStart = barOf(event) * 4;
    const barEnd = Math.min(context.loop.totalBeats, barStart + 4);
    if (event.time + event.duration > barEnd + EPSILON || event.duration > barEnd - barStart) return event;
    const nominal = nominalPosition(event);
    const primary = event.instrument === "kick" && isPrimaryBeat(nominal);
    const partner = event.instrument === "kick" && !primary
      ? nearestEvent(bass, gridOnset(event), context.maxOffset + context.tolerance) : undefined;
    const time = clamp(primary ? event.time : targetTime(event, event.instrument, context, partner), barStart, barEnd - event.duration);
    const accent = accentLevel(event);
    const target = event.instrument === "kick" ? (primary ? 0.94 : 0.68 + accent * 0.11 + (partner ? 0.045 : 0))
      : event.instrument === "snare" ? (event.velocity < 0.5 || !isQuarterBeat(nominal) ? 0.29 : 0.81)
        : 0.32 + accent * 0.28 + (context.loop.settings.sequence.density === "high" ? 0.025 : 0);
    return withTiming(event, time, event.duration, velocityTarget(event, target, context));
  });
  return result.sort((a, b) => a.time - b.time);
}

function chordAt(chords: ChordEvent[], time: number): ChordEvent | undefined {
  for (let index = chords.length - 1; index >= 0; index--) {
    if (chords[index].time <= time) return chords[index];
  }
  return chords[0];
}

function hasTone(chord: ChordEvent, note: TimedNote, layer: "melody" | "bass"): boolean {
  return chord.tones.some((tone) => Note.chroma(tone) === note.pitch % 12)
    || (layer === "bass" && chord.bassNote % 12 === note.pitch % 12);
}

function performLine(
  notes: TimedNote[], layer: "bass" | "melody", context: GrooveContext, drums: DrumEvent[], bass: TimedNote[],
): TimedNote[] {
  const sorted = [...notes].sort((a, b) => a.time - b.time);
  // Unusual authored polyphony and boundary spills should survive subsequent
  // interpretations. They lack the monophonic phrase assumptions below.
  if (sorted.some((event, index) => !isWithinLoop(event, context)
    || (index > 0 && sorted[index - 1].time + sorted[index - 1].duration > event.time + EPSILON))) return notes;
  const harmony = [...context.loop.chords].sort((a, b) => a.time - b.time);
  const kicks = drums.filter((event) => event.instrument === "kick");
  const result: TimedNote[] = [];
  const interpretedBars = new Set<number>();
  const developing = context.options.mode !== "generate" && context.options.mode !== "reroll";
  const hookFocus = context.options.hookFocus;
  const meanVelocity = sorted.reduce((sum, note) => sum + note.velocity, 0) / Math.max(1, sorted.length);
  sorted.forEach((note, index) => {
    const bar = barOf(note);
    if (!hasProvenance(note) || (developing && layer === "melody" && bar % 2 === 0)) {
      result.push(note);
      return;
    }
    const span = chordAt(harmony, note.time);
    const next = sorted[index + 1];
    const previous = sorted[index - 1];
    const anchor = !previous || chordAt(harmony, previous.time) !== span || barOf(previous) !== bar;
    const nominal = nominalPosition(note);
    let nearKick = nearestEvent(kicks, gridOnset(note), context.maxOffset + context.tolerance);
    const nearBass = nearestEvent(bass, note.time, context.tolerance);
    // Microtiming retains the same harmony at the attack, and the gate cannot
    // cross an incompatible chord change or a following/preceding note.
    const change = harmony.find((chord) => chord.time > note.time + EPSILON);
    const incompatible = harmony.find((chord) => chord.time > note.time + EPSILON && !hasTone(chord, note, layer));
    const lower = Math.max(bar * 4, span?.time ?? 0, result.length ? result[result.length - 1].time + result[result.length - 1].duration : 0);
    const upperEnd = Math.min(next?.time ?? context.loop.totalBeats, (bar + 1) * 4, incompatible?.time ?? context.loop.totalBeats);
    const upper = Math.min(upperEnd - note.duration, (change?.time ?? context.loop.totalBeats) - EPSILON);
    let planned = note;
    // A weak bass response may move to another subdivision within its own
    // beat. Limit the displacement to one response per bar and preserve both
    // the harmonic anchors and the local beat on repeated interpretations.
    if (layer === "bass" && (context.options.mode === "moderate" || context.options.mode === "strong")
      && bar % 2 === 1 && !interpretedBars.has(bar) && !anchor && !isQuarterBeat(nominal) && !nearKick
      && Math.abs(nominal / context.step - Math.round(nominal / context.step)) < EPSILON
      && Math.abs(note.time - gridOnset(note)) <= context.maxOffset + EPSILON) {
      const kick = nearestEvent(kicks, note.time, context.step * 1.2);
      if (kick) {
        const target = nearestGrid(kick.time, bar * 4, (bar + 1) * 4, context);
        const time = gridTime(target, context);
        if (!isQuarterBeat(target) && Math.floor(target + EPSILON) === Math.floor(nominal + EPSILON)
          && Math.abs(time - kick.time) <= context.maxOffset + context.tolerance && time >= lower && time <= upper) {
          planned = { ...note, nominalTime: target, grooveOffset: time - target, expressiveOffset: 0, time };
          nearKick = kick;
          interpretedBars.add(bar);
        }
      }
    }
    const partner = layer === "bass" && nearKick && (anchor || isPrimaryBeat(nominal) || nearKick.velocity >= 0.7)
      ? nearKick : undefined;
    const proposed = targetTime(planned, layer, context, partner);
    // Preserve the trigger window's rest. Delay can use unused gate slack,
    // while an early attack cannot retreat across an intended harmony change.
    const time = lower <= upper ? clamp(proposed, lower, upper) : note.time;
    const accent = accentLevel(planned);
    const nextKick = kicks.find((kick) => kick.time > time + context.tolerance && kick.time < time + Math.max(context.step, 0.12));
    const sustain = kicks.some((kick) => kick.time > time + context.tolerance && kick.time < time + note.duration);
    const collision = layer === "melody" && nearBass && nearKick && !anchor && !isPrimaryBeat(nominal);
    const phrase = context.identity.bars[bar];
    const active = phrase?.layerDensity.melody ?? 0;
    const weak = !anchor && !isPrimaryBeat(nominal);
    const anticipation = layer === "bass" && nextKick && !partner;
    const sectionEnd = !next || barOf(next) > bar;
    const moreSpace = context.options.mode !== "subtle" && weak && (collision
      || (layer === "bass" && !partner && !sustain && active >= 1.5 && (phrase?.layerSpace.melody ?? 1) < 0.7)
      || (sectionEnd && bar % 2 === 1));
    const available = Math.min(upperEnd - time, Math.max(note.duration, (next ? next.time : upperEnd) - time));
    const gateRatio = layer === "bass" && partner ? 0.78 : 0.62 - context.profile.space * 0.5;
    // The target follows the space between attacks, not a repeatedly applied
    // duration multiplier. Long notes and active sustain are left in place.
    let duration = moreSpace && note.duration < 1.5 && !sustain && available > 0
      ? Math.min(note.duration, Math.max(Math.min(note.duration, 0.14), available * gateRatio))
      : note.duration;
    // Newly generated trigger/hold windows retain their original release
    // when an intentional pocket delay would otherwise fill a rest. Existing
    // performed gates are kept stable across interpretations.
    if (!developing && time > note.time) {
      duration = Math.min(duration, Math.max(Math.min(note.duration, 0.025), note.time + note.duration - time));
    }
    const dynamic = layer === "bass"
      ? 0.64 + accent * 0.13 + (anchor ? 0.06 : 0) + (partner ? 0.075 : anticipation ? 0.035 : sustain ? 0.02 : 0)
      : 0.59 + accent * 0.12 + (anchor ? 0.075 : 0) + (collision ? -0.055 : 0);
    // Keep the characteristic accent of the planned gesture audible through
    // the shared metrical and interlocking-layer performance profile.
    const hookDynamic = !developing && hookFocus !== undefined
      ? hookFocus === layer || hookFocus === "rhythm" ? clamp((note.velocity - meanVelocity) * 0.55, -0.07, 0.09) : -0.035
      : 0;
    result.push(withTiming(planned, time, duration, velocityTarget(note, dynamic + hookDynamic, context)));
  });
  return result;
}

function accompanimentGrid(span: ChordEvent, melody: TimedNote[], bass: TimedNote[], context: GrooveContext): number | undefined {
  const start = span.time;
  const end = span.time + span.duration;
  const steps = Math.ceil((start + 0.75) / context.step);
  const candidates: { nominal: number; score: number }[] = [];
  for (let step = steps; step * context.step < end - 0.45; step++) {
    const nominal = step * context.step;
    const time = gridTime(nominal, context);
    const melodyAttack = nearestEvent(melody, time, context.step * 0.55);
    const bassAttack = nearestEvent(bass, time, context.tolerance);
    if (melodyAttack && (isPrimaryBeat(nominalPosition(melodyAttack)) || melodyAttack.velocity > 0.77)) continue;
    const melodySustain = melody.some((note) => note.time < time && note.time + note.duration > time);
    const bassFocus = context.options.hookFocus === "bass";
    const score = (isQuarterBeat(nominal) ? 0 : 1.2) + (!melodyAttack ? 1 : -2)
      + (!melodySustain ? 0.55 : 0) + (bassAttack ? (bassFocus ? -1 : -0.3) : (bassFocus ? 0.7 : 0.3))
      - Math.abs(time - start - span.duration * 0.62) * 0.3;
    candidates.push({ nominal, score });
  }
  return candidates.sort((a, b) => b.score - a.score)[0]?.nominal;
}

function performChords(chords: ChordEvent[], melody: TimedNote[], bass: TimedNote[], context: GrooveContext): ChordEvent[] {
  const density = context.loop.settings.sequence.density;
  return chords.map((span) => {
    if (span.edited || span.notes.some((note) => !hasProvenance(note) || !isWithinLoop(note, context)) || !span.notes.length) return span;
    // A delayed upper voice joins sustaining lower voices. Treating it as a
    // second chord would cut off the foundation before that voice arrives.
    if (span.notes.some((note) => note.articulation === "delayed")) return span;
    const attacks = [...new Set(span.notes.map((note) => note.time))].sort((a, b) => a - b);
    const primary = span.notes.filter((note) => note.time === span.time);
    if (!primary.length || attacks.length > 2 || attacks[0] !== span.time) return span;
    const response = span.bar % 2 === 1;
    const melodyDensity = context.identity.bars[span.bar]?.layerDensity.melody ?? 0;
    const energetic = context.loop.settings.mood === "Bright" || context.loop.settings.mood === "Intense"
      || context.loop.settings.sequence.style === "syncopated" || context.loop.settings.sequence.style === "pulsing";
    const newResponse = attacks.length === 1 && response && energetic && context.profile.space < 0.2
      && density !== "low" && span.duration >= 2.5 && melodyDensity < 2.5 && context.options.mode !== "subtle";
    const shouldReinterpret = (newResponse || attacks.length === 2) && context.options.mode !== "subtle";
    const nominal = shouldReinterpret ? accompanimentGrid(span, melody, bass, context) : undefined;
    const originalSecondary = attacks.length > 1 ? span.notes.filter((note) => note.time === attacks[1]) : [];
    if (nominal === undefined && !originalSecondary.length) {
      return { ...span, notes: span.notes.map((note, index) => ({
        ...note, velocity: velocityTarget(note, 0.49 + (index === primary.length - 1 ? 0.035 : 0), context),
      })) };
    }
    const secondary = originalSecondary.length ? originalSecondary : primary;
    const secondNominal = nominal ?? nominalPosition(secondary[0]);
    const secondGrid = nominal === undefined ? gridOnset(secondary[0]) : gridTime(secondNominal, context);
    const offsetEvent = { ...secondary[0], nominalTime: secondNominal, grooveOffset: secondGrid - secondNominal };
    const secondTime = nominal === undefined ? secondary[0].time : clamp(
      secondGrid + pulseOffset(offsetEvent, "chords", context), span.time + 0.4, span.time + span.duration - 0.28);
    const space = context.profile.space + (melodyDensity >= 2 ? 0.15 : 0);
    const firstGate = secondTime - span.time;
    const secondGate = span.time + span.duration - secondTime;
    const first = primary.map((note, index) => ({
      ...note,
      duration: Math.min(note.duration, firstGate * (context.options.mode === "subtle" ? 1 : 0.93 - space * 0.25)),
      velocity: velocityTarget(note, 0.51 + (index === primary.length - 1 ? 0.035 : 0), context),
    }));
    const answer = secondary.map((note, index) => ({
      ...note,
      id: originalSecondary.length ? note.id : `${note.id}:groove-answer`,
      nominalTime: secondNominal,
      grooveOffset: secondGrid - secondNominal,
      expressiveOffset: secondTime - secondGrid,
      time: secondTime,
      duration: Math.min(note.duration, secondGate * (context.options.mode === "subtle" ? 1 : 0.73 - space * 0.3)),
      velocity: velocityTarget(note, 0.43 + (index === secondary.length - 1 ? 0.035 : 0), context),
      articulation: "comping",
    }));
    return { ...span, notes: [...first, ...answer] };
  });
}

/** Coordinate an already harmonized candidate. Preserved records remain exact;
 * the derived groove describes the actual context so edited and kept layers
 * can guide any other layer's performance without a separate stored model. */
export function developGroove(loop: GeneratedLoop, options: GrooveOptions): GeneratedLoop {
  if (options.source) {
    loop = {
      ...loop,
      chords: options.keep.chords ? options.source.chords : loop.chords,
      melody: options.keep.melody ? options.source.melody : loop.melody,
      bass: options.keep.bass ? options.source.bass : loop.bass,
      drums: options.keep.drums ? options.source.drums : loop.drums,
    };
  }
  if (loop.settings.composition === "experimental" && options.mode !== "subtle") {
    const treatment = options.treatment ?? chooseTreatment({ ...loop.settings, layers: audibleLayersForLoop(loop) },
      options.seed, options.keep);
    loop = developAnswers(loop, treatment, options.keep, options.mode === "moderate");
  }
  const identity = describeGroove(loop);
  if (!identity.bars.length) return loop;
  const step = identity.subdivision.durationBeats;
  const random = createRandomStream(options.seed, "groove:shared-pulse");
  const context: GrooveContext = {
    loop, options, identity, step,
    tolerance: grooveTolerance(loop),
    maxOffset: Math.min(step * 0.18, 0.028 * loop.settings.tempo / 60),
    profile: POCKETS[loop.settings.mood],
    // One timing gesture per shared beat and one dynamic gesture per phrase.
    // All players share that deviation while interpreting it in their pocket.
    pulse: identity.bars.map(() => Array.from({ length: 4 }, () => (random() - 0.5) * 5)),
    accents: identity.bars.map(() => (random() - 0.5) * 0.045),
  };
  const drums = options.keep.drums ? loop.drums : performDrums(loop.drums, loop.bass, context);
  const bass = options.keep.bass ? loop.bass : performLine(loop.bass, "bass", context, drums, []);
  const melody = options.keep.melody ? loop.melody : performLine(loop.melody, "melody", context, drums, bass);
  const chords = options.keep.chords ? loop.chords : performChords(loop.chords, melody, bass, context);
  return { ...loop, chords, melody, bass, drums };
}
