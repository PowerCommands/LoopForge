import { DRUM_MIDI_PITCHES, type PerformanceEvent } from "../music/performance";

export const SAMPLE_RATE = 48_000;
export class AudioRenderError extends Error {}

// The bundled piano is sampled every minor third from A1 through A5.
const piano = [
  "A1", "C2", "Ds2", "Fs2", "A2", "C3", "Ds3", "Fs3", "A3",
  "C4", "Ds4", "Fs4", "A4", "C5", "Ds5", "Fs5", "A5",
].map((name, index) => ({
  url: `/samples/piano/${name}.mp3`, pitch: 33 + index * 3, release: 1,
}));

const drums = Object.entries(DRUM_MIDI_PITCHES).map(([name, pitch]) => ({
  url: `/samples/drums/${name}.wav`, pitch, release: 0.2,
}));

export function instrumentFor({ layer, pitch }: Pick<PerformanceEvent, "layer" | "pitch">) {
  if (layer === "drums") {
    const drum = drums.find((sample) => sample.pitch === pitch);
    if (!drum) throw new AudioRenderError("A drum sound is unavailable.");
    return drum;
  }

  const nearest = Math.round((pitch - piano[0].pitch) / 3);
  return piano[Math.max(0, Math.min(piano.length - 1, nearest))];
}

const cache = new Map<string, Promise<AudioBuffer>>();
let decoder: OfflineAudioContext | undefined;

async function decode(url: string): Promise<AudioBuffer> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Sample request failed (${response.status}).`);
    const data = await response.arrayBuffer();
    // Decode at the rendering rate, including during preload before the first
    // user gesture. Decoded AudioBuffers can be shared across contexts.
    decoder ??= new OfflineAudioContext(2, 1, SAMPLE_RATE);
    return await decoder.decodeAudioData(data);
  } catch {
    cache.delete(url);
    throw new AudioRenderError(`Could not load ${url.split("/").pop()}. Check your connection and try again.`);
  } finally {
    clearTimeout(timeout);
  }
}

export function loadSample(url: string): Promise<AudioBuffer> {
  let loading = cache.get(url);
  if (!loading) {
    loading = decode(url);
    cache.set(url, loading);
  }
  return loading;
}

export async function preloadSamples(): Promise<void> {
  await Promise.all([...piano, ...drums].map(({ url }) => loadSample(url)));
}
