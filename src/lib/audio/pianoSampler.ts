import { createSampleRack, loadSampleMap, type SampleMap } from "./sampleRack";

const PIANO_SAMPLE_NOTE_MAP = {
  A1: "A1.mp3",
  C2: "C2.mp3",
  "D#2": "Ds2.mp3",
  "F#2": "Fs2.mp3",
  A2: "A2.mp3",
  C3: "C3.mp3",
  "D#3": "Ds3.mp3",
  "F#3": "Fs3.mp3",
  A3: "A3.mp3",
  C4: "C4.mp3",
  "D#4": "Ds4.mp3",
  "F#4": "Fs4.mp3",
  A4: "A4.mp3",
  C5: "C5.mp3",
  "D#5": "Ds5.mp3",
  "F#5": "Fs5.mp3",
  A5: "A5.mp3",
} as const;

let loadedSamples: Promise<SampleMap> | null = null;

export function loadPianoSamples(): Promise<SampleMap> {
  if (!loadedSamples) {
    loadedSamples = loadSampleMap(PIANO_SAMPLE_NOTE_MAP, "/samples/piano/").catch((error) => {
      loadedSamples = null;
      throw error;
    });
  }
  return loadedSamples;
}

export function createPianoSamplerRack(samples: SampleMap) {
  return createSampleRack(samples, 1);
}
