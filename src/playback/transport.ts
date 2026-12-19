import * as Tone from "tone";
import type { GeneratedLoop, LayerToggles, SavedLoop } from "../music/types";
import { getPerformanceEvents } from "../music/performance";
import {
  createDrumSamplerRack,
  loadDrumSamples,
} from "../lib/audio/drumSampler";
import {
  createPianoSamplerRack,
  loadPianoSamples,
} from "../lib/audio/pianoSampler";
import type { SampleMap } from "../lib/audio/sampleRack";

export interface LoopPlaybackInstrumentRack {
  output: Tone.Volume;
  drumsOutput: Tone.Volume;
  piano: Tone.Sampler;
  drums: Tone.Sampler;
  dispose: () => void;
}

// Transport.schedule preserves the fractional tick remainder. Tone.Part's
// internal note scheduling rounds startOffset to integer ticks instead.
function beatToTransportTime(beats: number): ReturnType<typeof Tone.Ticks> {
  return Tone.Ticks(beats * Tone.Transport.PPQ);
}

export function getLoopDurationSeconds(loop: GeneratedLoop): number {
  return (loop.totalBeats * 60) / loop.settings.tempo;
}

export function setRackVolume(output: Tone.Volume, volume: number): void {
  const normalizedVolume = Math.min(1, Math.max(0, volume));
  output.mute = normalizedVolume === 0;
  if (!output.mute) {
    output.volume.value = Tone.gainToDb(normalizedVolume);
  }
}

function createLoopPlaybackInstrumentRack(
  pianoSamples: SampleMap,
  drumSamples: SampleMap,
): LoopPlaybackInstrumentRack {
  const pianoRack = createPianoSamplerRack(pianoSamples);
  const drumRack = createDrumSamplerRack(drumSamples);

  return {
    output: pianoRack.output,
    drumsOutput: drumRack.output,
    piano: pianoRack.sampler,
    drums: drumRack.sampler,
    dispose: () => {
      pianoRack.dispose();
      drumRack.dispose();
    },
  };
}

class LoopPlaybackEngine {
  private rack: LoopPlaybackInstrumentRack | null = null;
  private scheduledEventIds: number[] = [];
  private playbackRequestId = 0;
  private volume = 0.3;

  async play(loop: GeneratedLoop, audibleLayers?: LayerToggles): Promise<boolean> {
    const requestId = ++this.playbackRequestId;
    if (!(await this.preparePlayback(requestId))) {
      return false;
    }

    this.setTempo(loop.settings.tempo);
    Tone.Transport.loop = true;
    Tone.Transport.loopEnd = `${loop.totalBeats * Tone.Transport.PPQ}i`;
    this.scheduleLoop(loop, 0, audibleLayers);
    Tone.Transport.start();
    return true;
  }

  async playLoopOnce(loop: GeneratedLoop): Promise<boolean> {
    const requestId = ++this.playbackRequestId;
    if (!(await this.preparePlayback(requestId))) {
      return false;
    }

    this.setTempo(loop.settings.tempo);
    Tone.Transport.loop = false;
    this.scheduleLoop(loop, 0);
    this.scheduleStop(loop.totalBeats);
    Tone.Transport.start();
    return true;
  }

  async playArrangement(savedLoops: SavedLoop[]): Promise<boolean> {
    if (savedLoops.length === 0) {
      return false;
    }

    const requestId = ++this.playbackRequestId;
    if (!(await this.preparePlayback(requestId))) {
      return false;
    }

    this.setTempo(savedLoops[0].loop.settings.tempo);
    Tone.Transport.loop = false;

    let startBeat = 0;
    let previousTempo = savedLoops[0].loop.settings.tempo;

    savedLoops.forEach((savedLoop, index) => {
      const tempo = savedLoop.loop.settings.tempo;
      if (index > 0 && tempo !== previousTempo) {
        this.scheduledEventIds.push(Tone.Transport.scheduleOnce((time) => {
          Tone.Transport.bpm.setValueAtTime(tempo, time);
        }, beatToTransportTime(startBeat)));
        previousTempo = tempo;
      }

      this.scheduleLoop(savedLoop.loop, startBeat);
      startBeat += savedLoop.loop.totalBeats;
    });

    this.scheduleStop(startBeat);
    Tone.Transport.start();
    return true;
  }

  setTempo(tempo: number): void {
    Tone.Transport.bpm.value = tempo;
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.rack) {
      setRackVolume(this.rack.output, volume);
      setRackVolume(this.rack.drumsOutput, volume);
    }
  }

  async preload(): Promise<boolean> {
    await Promise.all([loadPianoSamples(), loadDrumSamples()]);
    return true;
  }

  stop(): void {
    this.playbackRequestId += 1;
    this.resetTransportState();
  }

  dispose(): void {
    this.stop();
  }

  private scheduleLoop(loop: GeneratedLoop, startBeat: number, audibleLayers?: LayerToggles): void {
    const rack = this.rack;
    if (!rack) {
      throw new Error("Playback instruments have not been initialized.");
    }

    for (const event of getPerformanceEvents(loop, startBeat, audibleLayers)) {
      if (event.velocity <= 0) {
        continue;
      }

      const sampler = event.layer === "drums" ? rack.drums : rack.piano;
      const pitch = Tone.Frequency(event.pitch, "midi").toFrequency();
      const scheduledId = Tone.Transport.schedule((time) => {
        const tempo = Tone.Transport.bpm.getValueAtTime(time);
        sampler.triggerAttackRelease(pitch, (event.duration * 60) / tempo, time, event.velocity);
      }, beatToTransportTime(event.time));
      this.scheduledEventIds.push(scheduledId);
    }
  }

  private scheduleStop(endBeat: number): void {
    const stopId = Tone.Transport.scheduleOnce((time) => {
      Tone.Transport.stop(time);
    }, beatToTransportTime(endBeat));

    this.scheduledEventIds.push(stopId);
  }

  private async preparePlayback(requestId: number): Promise<boolean> {
    try {
      await Tone.start();
      if (requestId !== this.playbackRequestId) {
        return false;
      }
      const [pianoSamples, drumSamples] = await Promise.all([loadPianoSamples(), loadDrumSamples()]);
      if (requestId !== this.playbackRequestId) {
        return false;
      }

      this.resetTransportState();
      this.rack = createLoopPlaybackInstrumentRack(pianoSamples, drumSamples);
      this.setVolume(this.volume);
      return true;
    } catch (error) {
      if (requestId !== this.playbackRequestId) {
        return false;
      }
      throw error;
    }
  }

  private resetTransportState(): void {
    Tone.Transport.stop();
    Tone.Transport.position = 0;
    // Groove is already encoded in the authoritative performed onset.
    Tone.Transport.swing = 0;
    this.scheduledEventIds.forEach((eventId) => Tone.Transport.clear(eventId));
    this.scheduledEventIds = [];
    // Each run owns its output nodes. Disposing them cuts previously scheduled
    // note tails on stop and on muted-layer playback restarts. Decoded samples
    // remain cached for the next run.
    this.rack?.dispose();
    this.rack = null;
  }
}

export const playbackEngine = new LoopPlaybackEngine();
