import { applyGrooveToBeat, getRhythmicStepCount } from "./groove";
import type { DrumEvent, DrumInstrument, GeneratedLoop, LayerName, MusicalEvent, SequenceGroove, TimedNote } from "./types";

const LAYERS = ["chords", "melody", "bass", "drums"] as const;
const EPSILON = 1e-6;

export interface GrooveAnchor {
  id: string;
  layer: LayerName;
  instrument?: DrumInstrument;
  time: number;
  nominalTime: number;
  velocity: number;
}

interface BassKickRelationships {
  paired: number;
  anticipations: number;
  sustaining: number;
  independent: number;
}

interface AccentHierarchy {
  primary: number;
  secondary: number;
  weak: number;
}

export interface GrooveBar {
  bar: number;
  primaryAnchors: GrooveAnchor[];
  kickMotif: number[];
  snareMotif: number[];
  bassMotif: number[];
  bassGates: number[];
  bassArticulations: string[];
  bassKickTiming: number[];
  melodyMotif: number[];
  layerDensity: Record<LayerName, number>;
  layerSpace: Record<LayerName, number>;
  syncopation: Record<LayerName, number>;
  bassKick: BassKickRelationships;
  accents: Record<LayerName, AccentHierarchy>;
  timing: Record<LayerName, number>;
}

export interface GrooveIdentity {
  subdivision: { groove: SequenceGroove; stepsPerBeat: number; durationBeats: number };
  bars: GrooveBar[];
}

export function nominalPosition(event: MusicalEvent): number {
  return event.nominalTime ?? event.time;
}

export function isQuarterBeat(time: number): boolean {
  return Math.abs(time - Math.round(time)) < EPSILON;
}

export function isPrimaryBeat(time: number): boolean {
  return Math.abs(time / 2 - Math.round(time / 2)) < EPSILON;
}

export function grooveTolerance(loop: GeneratedLoop): number {
  return Math.min(0.06, loop.settings.tempo * 0.025 / 60);
}

function layerRecord<T>(describe: (layer: LayerName) => T): Record<LayerName, T> {
  return {
    chords: describe("chords"),
    melody: describe("melody"),
    bass: describe("bass"),
    drums: describe("drums"),
  };
}

function isPrimary(event: MusicalEvent, layer: LayerName): boolean {
  const nominal = nominalPosition(event);
  if (layer !== "drums") return isPrimaryBeat(nominal);
  const drum = event as DrumEvent;
  return drum.instrument === "kick" && isQuarterBeat(nominal)
    || drum.instrument === "snare" && isQuarterBeat(nominal) && drum.velocity >= 0.6;
}

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function accentHierarchy(events: MusicalEvent[], layer: LayerName): AccentHierarchy {
  const primary = events.filter((event) => isPrimary(event, layer));
  const secondary = events.filter((event) => !isPrimary(event, layer) && isQuarterBeat(nominalPosition(event)));
  const weak = events.filter((event) => !isQuarterBeat(nominalPosition(event)));
  return {
    primary: mean(primary.map((event) => event.velocity)),
    secondary: mean(secondary.map((event) => event.velocity)),
    weak: mean(weak.map((event) => event.velocity)),
  };
}

function describeBassKick(
  bass: TimedNote[], kicks: DrumEvent[], tolerance: number, anticipationWindow: number,
): BassKickRelationships {
  const result = { paired: 0, anticipations: 0, sustaining: 0, independent: 0 };
  for (const note of bass) {
    if (kicks.some((kick) => Math.abs(note.time - kick.time) <= tolerance)) result.paired++;
    else if (kicks.some((kick) => kick.time - note.time > tolerance && kick.time - note.time <= anticipationWindow)) result.anticipations++;
    else result.independent++;
  }
  result.sustaining = kicks.filter((kick) => bass.some((note) =>
    note.time + tolerance < kick.time && note.time + note.duration > kick.time + tolerance,
  )).length;
  return result;
}

function measureSpace(events: MusicalEvent[], start: number, end: number): number {
  let occupied = 0;
  let previousEnd = start;
  for (const event of [...events].sort((a, b) => a.time - b.time)) {
    if (event.velocity <= 0 || event.time >= end || event.time + event.duration <= start) continue;
    const from = Math.max(start, event.time, previousEnd);
    const to = Math.min(end, event.time + event.duration);
    occupied += Math.max(0, to - from);
    previousEnd = Math.max(previousEnd, to);
  }
  return 1 - occupied / (end - start);
}

/** Describe the actual stored performance. Chord attacks count as one rhythmic gesture,
 * regardless of voicing. These ephemeral descriptions are never persisted or played. */
export function describeGroove(loop: GeneratedLoop): GrooveIdentity {
  const stepsPerBeat = getRhythmicStepCount(loop.settings.sequence) / 4;
  const step = 1 / stepsPerBeat;
  const groove = loop.settings.sequence.groove;
  const chordAttacks = new Map<number, TimedNote>();
  for (const span of loop.chords) {
    for (const note of span.notes) {
      if (note.velocity > (chordAttacks.get(note.time)?.velocity ?? 0)) chordAttacks.set(note.time, note);
    }
  }
  const events: Record<LayerName, MusicalEvent[]> = {
    chords: [...chordAttacks.values()],
    melody: loop.melody,
    bass: loop.bass,
    drums: loop.drums,
  };
  const tolerance = grooveTolerance(loop);
  const allKicks = loop.drums.filter((event) => event.instrument === "kick" && event.velocity > 0);
  const bars = Array.from({ length: Math.ceil(loop.totalBeats / 4) }, (_, bar): GrooveBar => {
    const start = bar * 4;
    const end = start + 4;
    const inBar = (event: MusicalEvent) => event.velocity > 0 && event.time >= start && event.time < end;
    const parts = layerRecord((layer) => events[layer].filter(inBar).sort((a, b) => a.time - b.time));
    const drums = parts.drums as DrumEvent[];
    const relative = (part: MusicalEvent[]) => part.map((event) => nominalPosition(event) - start);
    const primaryAnchors = LAYERS.flatMap((layer) => parts[layer].filter((event) => isPrimary(event, layer)).map((event) => ({
      id: event.id,
      layer,
      ...(layer === "drums" && { instrument: (event as DrumEvent).instrument }),
      time: event.time,
      nominalTime: nominalPosition(event),
      velocity: event.velocity,
    })));
    return {
      bar,
      primaryAnchors,
      kickMotif: relative(drums.filter((event) => event.instrument === "kick")),
      snareMotif: relative(drums.filter((event) => event.instrument === "snare")),
      bassMotif: relative(parts.bass),
      bassGates: parts.bass.map((note) => note.duration),
      bassArticulations: parts.bass.map((note) => note.articulation ?? "unspecified"),
      bassKickTiming: parts.bass.flatMap((note) => {
        const offsets = allKicks.map((kick) => note.time - kick.time).filter((offset) => Math.abs(offset) <= tolerance);
        return offsets.sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, 1);
      }),
      melodyMotif: relative(parts.melody),
      layerDensity: layerRecord((layer) => parts[layer].length / 4),
      layerSpace: layerRecord((layer) => measureSpace(layer === "chords" ? loop.chords.flatMap((span) => span.notes) : events[layer], start, end)),
      syncopation: layerRecord((layer) => mean(parts[layer].map((event) => Number(!isQuarterBeat(nominalPosition(event)))))),
      bassKick: describeBassKick(parts.bass as TimedNote[], allKicks, tolerance, Math.max(step, 0.12)),
      accents: layerRecord((layer) => accentHierarchy(parts[layer], layer)),
      timing: layerRecord((layer) => mean(parts[layer].map((event) => event.time - applyGrooveToBeat(nominalPosition(event), groove)))),
    };
  });
  return { subdivision: { groove, stepsPerBeat, durationBeats: step }, bars };
}
