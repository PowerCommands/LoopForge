import type { GeneratedLoop, LayerToggles, SavedLoop } from "../music/types";
import { getArrangementSeconds } from "../music/arrangement";
import { createSampleRack, prepareAudio, type AudioPlan } from "./render";
import { AudioRenderError, SAMPLE_RATE } from "./samples";

export { AudioRenderError };

const CHANNELS = 2;
const BYTES_PER_FRAME = CHANNELS * 3;

function sanitizeFilenamePart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[#]/g, "sharp")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function writeString(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index));
  }
}

export function createLoopWavFilename(loop: GeneratedLoop): string {
  const key = sanitizeFilenamePart(loop.settings.key);
  const scale = sanitizeFilenamePart(loop.settings.scale);

  return `loop-forge_${key}_${scale}_${loop.settings.tempo}bpm.wav`;
}

export function createArrangementWavFilename(name: string, savedLoops: SavedLoop[]): string {
  const safeName = sanitizeFilenamePart(name).replace(/\.+$/, "");
  const tempo = savedLoops[0]?.loop.settings.tempo ?? 120;
  const seconds = getArrangementSeconds(savedLoops);

  return `${safeName.length > 0 ? safeName : "loop-forge-arrangement"}_${tempo}_${seconds}sec.wav`;
}

function checkLength(frames: number) {
  if (!Number.isSafeInteger(frames) || frames < 1 || frames * BYTES_PER_FRAME + 36 > 0xffffffff) {
    throw new AudioRenderError("This music is too long for a standard WAV file. Export a shorter selection.");
  }
}

function yieldToBrowser() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0));
}

async function render(plan: AudioPlan, repeat: boolean): Promise<AudioBuffer> {
  const { voices, frames, endFrame } = plan;
  // Include only voices still ringing from earlier cycles. Copy the last
  // cycle after mixing, so even the wrap goes through the same peak protection.
  const length = repeat ? Math.ceil(endFrame / frames) * frames : endFrame;
  const skip = repeat ? length - frames : 0;
  checkLength(length);
  let context: OfflineAudioContext;
  try {
    context = new OfflineAudioContext(CHANNELS, length, SAMPLE_RATE);
  } catch {
    throw new AudioRenderError("The browser could not allocate the WAV render. Try a shorter arrangement.");
  }
  const rack = createSampleRack(context, context.destination);
  try {
    let count = 0;
    for (let offset = 0; offset <= skip; offset += frames) {
      for (const voice of voices) {
        if (offset + voice.end <= skip || offset + voice.start >= length) continue;
        rack.schedule(voice, offset);
        if (++count % 256 === 0) await yieldToBrowser();
      }
    }

    const audio = await context.startRendering();
    if (!skip) return audio;

    const loop = context.createBuffer(CHANNELS, frames, SAMPLE_RATE);
    for (let channel = 0; channel < CHANNELS; channel++) {
      loop.copyToChannel(audio.getChannelData(channel).subarray(skip), channel);
    }
    return loop;
  } finally {
    rack.dispose();
  }
}

export async function renderCurrentLoopToAudioBuffer(loop: GeneratedLoop): Promise<AudioBuffer> {
  return render(await prepareAudio([loop]), true);
}

export async function renderArrangementToAudioBuffer(savedLoops: SavedLoop[], layers?: LayerToggles): Promise<AudioBuffer> {
  return render(await prepareAudio(savedLoops.map(({ loop }) => loop), layers), false);
}

export async function audioBufferToWavBlob(audio: AudioBuffer): Promise<Blob> {
  checkLength(audio.length);
  const dataLength = audio.length * BYTES_PER_FRAME;
  const header = new DataView(new ArrayBuffer(44));
  writeString(header, 0, "RIFF");
  header.setUint32(4, 36 + dataLength, true);
  writeString(header, 8, "WAVE");
  writeString(header, 12, "fmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, CHANNELS, true);
  header.setUint32(24, audio.sampleRate, true);
  header.setUint32(28, audio.sampleRate * BYTES_PER_FRAME, true);
  header.setUint16(32, BYTES_PER_FRAME, true);
  header.setUint16(34, 24, true);
  writeString(header, 36, "data");
  header.setUint32(40, dataLength, true);

  const channels = [audio.getChannelData(0), audio.getChannelData(1)];
  const parts: BlobPart[] = [header];
  const blockFrames = 65536;
  let lastYield = performance.now();
  for (let start = 0; start < audio.length; start += blockFrames) {
    const end = Math.min(start + blockFrames, audio.length);
    const bytes = new Uint8Array((end - start) * BYTES_PER_FRAME);
    let offset = 0;
    for (let frame = start; frame < end; frame++) {
      for (const samples of channels) {
        const sample = samples[frame];
        if (!Number.isFinite(sample)) throw new AudioRenderError("The audio contains invalid samples.");
        const pcm = Math.max(-0x800000, Math.min(0x7fffff, Math.round(sample * 0x800000)));
        bytes[offset++] = pcm;
        bytes[offset++] = pcm >> 8;
        bytes[offset++] = pcm >> 16;
      }
    }
    parts.push(new Blob([bytes]));
    if (performance.now() - lastYield > 8) {
      await yieldToBrowser();
      lastYield = performance.now();
    }
  }
  return new Blob(parts, { type: "audio/wav" });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.URL.revokeObjectURL(url);
}
