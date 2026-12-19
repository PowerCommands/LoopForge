import type { GeneratedLoop, LayerToggles, SavedLoop } from "../music/types";
import { createSampleRack, prepareAudio, type AudioPlan } from "../audio/render";
import { preloadSamples, SAMPLE_RATE } from "../audio/samples";

function startSession(context: AudioContext, plan: AudioPlan, volume: number, onEnded?: () => void) {
  const monitor = context.createGain();
  monitor.gain.value = volume;
  monitor.connect(context.destination);
  const rack = createSampleRack(context, monitor);
  // A silent audio-clock marker keeps UI completion and loop lookahead in
  // step with the audio even if the browser suspends the context.
  let marker: ConstantSourceNode | undefined;
  function clearMarker() {
    if (!marker) return;
    marker.onended = null;
    marker.stop();
    marker.disconnect();
    marker = undefined;
  }

  function notifyAt(frame: number, callback: () => void) {
    marker = context.createConstantSource();
    marker.offset.value = 0;
    marker.connect(monitor);
    marker.onended = () => {
      marker?.disconnect();
      marker = undefined;
      callback();
    };
    marker.start();
    marker.stop(frame / SAMPLE_RATE);
  }

  function dispose() {
    clearMarker();
    monitor.disconnect();
    rack.dispose();
  }

  // Keep the live graph bounded on long arrangements. Web Audio owns the
  // exact start and stop times. The callback only queues future voices.
  function scheduleWindow(start: number, index = 0) {
    const now = Math.ceil(context.currentTime * SAMPLE_RATE);
    while (index < plan.voices.length) {
      const voice = plan.voices[index];
      const onset = start + voice.start;
      if (onEnded && onset > now + 4 * SAMPLE_RATE) {
        notifyAt(onset - 2 * SAMPLE_RATE, () => scheduleWindow(start, index));
        return;
      }
      if (onset >= now) rack.schedule(voice, start);
      index++;
    }

    if (onEnded) {
      notifyAt(start + plan.endFrame, onEnded);
    } else {
      const next = start + plan.frames;
      notifyAt(next - SAMPLE_RATE, () => {
        scheduleWindow(Math.max(next, Math.ceil(context.currentTime * SAMPLE_RATE)));
      });
    }
  }

  try {
    scheduleWindow(Math.ceil((context.currentTime + 0.05) * SAMPLE_RATE));
  } catch (error) {
    dispose();
    throw error;
  }

  function setVolume(value: number) {
    const now = context.currentTime;
    const current = monitor.gain.value;
    monitor.gain.cancelScheduledValues(now);
    monitor.gain.setValueAtTime(current, now);
    monitor.gain.linearRampToValueAtTime(value, now + 0.005);
  }

  return {
    setVolume,
    dispose,
    stop() {
      if (context.state !== "running" || !marker) return dispose();
      // Avoid cutting through a nonzero waveform. The old monitor reaches
      // silence well before a replacement session's 50 ms start offset.
      clearMarker();
      setVolume(0);
      notifyAt(Math.ceil((context.currentTime + 0.005) * SAMPLE_RATE), dispose);
    },
  };
}

class LoopPlaybackEngine {
  private context?: AudioContext;
  private session?: ReturnType<typeof startSession>;
  private request = 0;
  private volume = 0.3;

  preload = preloadSamples;

  play(loop: GeneratedLoop, audibleLayers?: LayerToggles) {
    return this.start([loop], audibleLayers);
  }

  playLoopOnce(loop: GeneratedLoop, onEnded: () => void) {
    return this.start([loop], undefined, onEnded);
  }

  playArrangement(savedLoops: SavedLoop[], onEnded: () => void) {
    return this.start(savedLoops.map(({ loop }) => loop), undefined, onEnded);
  }

  private async start(loops: GeneratedLoop[], audible?: LayerToggles, onEnded?: () => void): Promise<boolean> {
    this.stop();
    const request = this.request;
    try {
      if (!this.context || this.context.state === "closed") {
        this.context = new AudioContext({ sampleRate: SAMPLE_RATE });
      }
      const [plan] = await Promise.all([prepareAudio(loops, audible), this.context.resume()]);
      if (request !== this.request) return false;

      this.session = startSession(this.context, plan, this.volume, onEnded && (() => {
        if (request !== this.request) return;
        this.stop();
        onEnded();
      }));
      return true;
    } catch (error) {
      if (request !== this.request) return false;
      throw error;
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    this.session?.setVolume(this.volume);
  }

  stop(): void {
    this.request++;
    this.session?.stop();
    this.session = undefined;
  }

  dispose(): void {
    this.request++;
    this.session?.dispose();
    this.session = undefined;
    void this.context?.close();
    this.context = undefined;
  }
}

export const playbackEngine = new LoopPlaybackEngine();
