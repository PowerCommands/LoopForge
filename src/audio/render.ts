import { getPerformanceEvents } from "../music/performance";
import type { GeneratedLoop, LayerToggles } from "../music/types";
import { AudioRenderError, instrumentFor, loadSample, SAMPLE_RATE } from "./samples";

// Accumulate in musical time and seconds. Round only absolute boundaries to
// frames so fractional section lengths don't drift over an arrangement.
export function audioTimeline(loops: GeneratedLoop[], audible?: LayerToggles) {
  if (!loops.length) throw new AudioRenderError("Add a loop before playing or exporting.");

  let beats = 0;
  let seconds = 0;
  const sections = loops.map((loop) => {
    const section = { beats, seconds, secondsPerBeat: 60 / loop.settings.tempo };
    beats += loop.totalBeats;
    seconds += loop.totalBeats * section.secondsPerBeat;
    return section;
  });

  function frameAt(beat: number, section: number) {
    // Older saved notes can extend into a section with a different tempo.
    while (section + 1 < sections.length && sections[section + 1].beats <= beat) section++;
    const start = sections[section];
    return Math.round((start.seconds + (beat - start.beats) * start.secondsPerBeat) * SAMPLE_RATE);
  }

  const events = loops.flatMap((loop, index) =>
    getPerformanceEvents(loop, sections[index].beats, audible)
      .filter((event) => event.velocity > 0)
      .map((event) => {
        const sample = instrumentFor(event);
        const start = frameAt(event.time, index);
        return {
          start,
          gateEnd: Math.max(start + 1, frameAt(event.time + event.duration, index)),
          sample,
          rate: 2 ** ((event.pitch - sample.pitch) / 12),
          velocity: event.velocity,
        };
      }),
  );
  // Legacy overflow may interleave adjacent sections.
  events.sort((left, right) => left.start - right.start);
  return { events, frames: Math.round(seconds * SAMPLE_RATE) };
}

export async function prepareAudio(loops: GeneratedLoop[], audible?: LayerToggles) {
  const { events, frames } = audioTimeline(loops, audible);
  const voices = await Promise.all(events.map(async (event) => {
    const buffer = await loadSample(event.sample.url);
    const end = Math.min(
      event.gateEnd + event.sample.release * SAMPLE_RATE,
      event.start + Math.ceil(buffer.duration * SAMPLE_RATE / event.rate),
    );
    return { ...event, buffer, end };
  }));

  const endFrame = voices.reduce((end, voice) => Math.max(end, voice.end), frames);
  if (!Number.isSafeInteger(endFrame)) throw new AudioRenderError("The music exceeds the supported audio duration.");
  return { voices, frames, endFrame };
}

export type AudioPlan = Awaited<ReturnType<typeof prepareAudio>>;

// The former default listening gain is now a fixed part of the mix. A
// memoryless soft ceiling leaves ordinary peaks linear and reserves ~1 dB
// of headroom even for dense stacks of coincident edited notes.
const MIX_GAIN = 0.3;
const CURVE_RANGE = 4;
const ceiling = Float32Array.from({ length: 16385 }, (_, i) => {
  const x = (i / 8192 - 1) * CURVE_RANGE;
  const above = Math.abs(x) - 0.8;
  return above <= 0 ? x : Math.sign(x) * (0.8 + 0.09 * Math.tanh(above / 0.09));
});

export function createSampleRack(context: BaseAudioContext, destination: AudioNode) {
  const mix = context.createGain();
  mix.gain.value = MIX_GAIN / CURVE_RANGE;
  const protection = context.createWaveShaper();
  protection.curve = ceiling;
  mix.connect(protection).connect(destination);

  const active = new Map<AudioBufferSourceNode, GainNode>();

  function schedule(voice: AudioPlan["voices"][number], offset: number) {
    const source = context.createBufferSource();
    source.buffer = voice.buffer;
    source.playbackRate.value = voice.rate;
    const envelope = context.createGain();
    const gate = (offset + voice.gateEnd) / SAMPLE_RATE;
    const release = voice.sample.release;
    // Match the exponential decay and final linear taper of the original
    // sampler. Each attack owns its release, including unisons and retriggers.
    envelope.gain.value = voice.velocity;
    if (voice.gateEnd < voice.end) {
      const decay = Math.log1p(release) / Math.log(200);
      envelope.gain.setTargetAtTime(0, gate, decay);
      envelope.gain.setValueAtTime(voice.velocity * Math.exp(-0.9 * release / decay), gate + 0.9 * release);
      envelope.gain.linearRampToValueAtTime(0, gate + release);
    }
    source.connect(envelope).connect(mix);
    active.set(source, envelope);
    source.onended = () => {
      active.delete(source);
      source.disconnect();
      envelope.disconnect();
    };
    source.start((offset + voice.start) / SAMPLE_RATE);
    source.stop((offset + voice.end) / SAMPLE_RATE);
  }

  function dispose() {
    protection.disconnect();
    mix.disconnect();
    for (const [source, envelope] of active) {
      source.onended = null;
      source.stop();
      source.disconnect();
      envelope.disconnect();
    }
    active.clear();
  }

  return { schedule, dispose };
}
