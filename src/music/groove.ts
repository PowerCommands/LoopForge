import type { SequenceGroove, SequencePatternLength, SequenceSettings } from "./types";

export type RhythmicStepCount = SequencePatternLength | 12 | 24;

export function getRhythmicStepCount(settings: SequenceSettings): RhythmicStepCount {
  return settings.groove === "triplet"
    ? settings.patternLength === 8 ? 12 : 24
    : settings.patternLength;
}

// A 2:1 eighth-note swing maps the first half of each beat to two thirds
// and the second half to one third. Triplets use their own nominal grid.
// Only the generator applies this mapping; outputs use the final event time.
export function applyGrooveToBeat(beat: number, groove: SequenceGroove): number {
  if (groove !== "swing") {
    return beat;
  }

  const wholeBeat = Math.floor(beat);
  const fraction = beat - wholeBeat;
  const swungFraction = fraction <= 0.5
    ? fraction * (4 / 3)
    : 2 / 3 + (fraction - 0.5) * (2 / 3);

  return wholeBeat + swungFraction;
}
