import { createSampleRack, loadSampleMap, type SampleMap } from "./sampleRack";

const DRUM_SAMPLE_NOTE_MAP = {
  C2: "kick.wav",
  D2: "snare.wav",
  "F#2": "hihat.wav",
} as const;

let loadedSamples: Promise<SampleMap> | null = null;

export function loadDrumSamples(): Promise<SampleMap> {
  if (!loadedSamples) {
    loadedSamples = loadSampleMap(DRUM_SAMPLE_NOTE_MAP, "/samples/drums/").catch((error) => {
      loadedSamples = null;
      throw error;
    });
  }
  return loadedSamples;
}

export function createDrumSamplerRack(samples: SampleMap) {
  return createSampleRack(samples, 0.2);
}
