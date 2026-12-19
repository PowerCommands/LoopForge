import type { DrumInstrument, GeneratedLoop, LayerName, LayerToggles } from "./types";

export const DRUM_MIDI_PITCHES: Record<DrumInstrument, number> = {
  kick: 36,
  snare: 38,
  hihat: 42,
};

export interface PerformanceEvent {
  id: string;
  layer: LayerName;
  pitch: number;
  time: number;
  duration: number;
  velocity: number;
}

// Output adapters consume the performed notes, including each chord tone's
// independent gate and velocity. Harmonic spans are a separate part of the score.
export function getPerformanceEvents(
  loop: GeneratedLoop,
  startBeat = 0,
  audibleLayers?: LayerToggles,
): PerformanceEvent[] {
  return [
    ...loop.chords.flatMap((chord) => chord.notes.map((note) => ({ ...note, layer: "chords" as const }))),
    ...loop.melody.map((note) => ({ ...note, layer: "melody" as const })),
    ...loop.bass.map((note) => ({ ...note, layer: "bass" as const })),
    ...loop.drums.map((event) => ({ ...event, pitch: DRUM_MIDI_PITCHES[event.instrument], layer: "drums" as const })),
  ]
    .filter((event) => !audibleLayers || audibleLayers[event.layer])
    .map(({ id, layer, pitch, time, duration, velocity }) => ({
      id,
      layer,
      pitch,
      time: time + startBeat,
      duration,
      velocity,
    }))
    .sort((left, right) => left.time - right.time);
}
