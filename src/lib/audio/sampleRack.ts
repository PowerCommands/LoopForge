import * as Tone from "tone";

export type SampleMap = Record<string, AudioBuffer>;

export interface SampleRack {
  output: Tone.Volume;
  sampler: Tone.Sampler;
  dispose: () => void;
}

export async function loadSampleMap(urls: Record<string, string>, baseUrl: string): Promise<SampleMap> {
  const buffers = new Tone.ToneAudioBuffers({ urls, baseUrl });

  try {
    await Tone.loaded();
    const samples: SampleMap = {};
    for (const note of Object.keys(urls)) {
      const buffer = buffers.get(note).get();
      if (!buffer) {
        throw new Error(`Sample ${urls[note]} could not be loaded.`);
      }
      samples[note] = buffer;
    }
    return samples;
  } finally {
    // The returned AudioBuffer references remain available for subsequent racks.
    buffers.dispose();
  }
}

export function createSampleRack(samples: SampleMap, release: number): SampleRack {
  const output = new Tone.Volume(0).toDestination();
  const sampler = new Tone.Sampler({ urls: samples, release }).connect(output);
  return {
    output,
    sampler,
    dispose: () => {
      sampler.dispose();
      output.dispose();
    },
  };
}
