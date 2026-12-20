import { Midi } from "@tonejs/midi";
import type { GeneratedLoop, LayerName, LayerToggles, SavedLoop } from "../music/types";
import { getPerformanceEvents, type PerformanceEvent } from "../music/performance";
import { getArrangementSeconds } from "../music/arrangement";

// Well within Standard MIDI's 15-bit PPQ limit, with resolution for triplets
// and sub-millisecond offsets across the supported tempo range.
export const MIDI_TICKS_PER_BEAT = 9600;
const MIDI_CHANNELS: Record<LayerName, number> = {
  chords: 0,
  melody: 1,
  bass: 2,
  drums: 9,
};

interface VoiceTrack {
  track: ReturnType<Midi["addTrack"]>;
  pitchEnds: Map<number, number>;
}

function toTicks(beats: number): number {
  return Math.round(beats * MIDI_TICKS_PER_BEAT);
}

function createMidi(): Midi {
  const midi = new Midi();
  midi.header.fromJSON({ ...midi.header.toJSON(), ppq: MIDI_TICKS_PER_BEAT });
  return midi;
}

function createExportFilename(loop: GeneratedLoop): string {
  const key = loop.settings.key.replace("#", "sharp").replace("b", "flat");
  const scale = loop.settings.scale.toLowerCase();
  const mood = loop.settings.mood.toLowerCase();

  return `loop-forge_${key}_${scale}_${loop.settings.tempo}_${mood}.mid`;
}

function createArrangementExportFilename(savedLoops: SavedLoop[], filename: string): string {
  const safeBaseName = filename.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").replace(/\.+$/, "");
  const baseName = safeBaseName.length > 0 ? safeBaseName : "loop-forge-arrangement";
  const tempo = savedLoops[0]?.loop.settings.tempo ?? 120;
  const seconds = getArrangementSeconds(savedLoops);

  return sanitizeMidiFilename(`${baseName}_${tempo}_${seconds}sec`);
}

function sanitizeMidiFilename(filename: string): string {
  const trimmed = filename.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-");
  const withoutExtension = trimmed.toLowerCase().endsWith(".mid") ? trimmed.slice(0, -4) : trimmed;
  const safeName = withoutExtension.trim().replace(/\.+$/, "");

  return `${safeName.length > 0 ? safeName : "loop-forge-arrangement"}.mid`;
}


function writePerformanceEvents(midi: Midi, events: PerformanceEvent[]): void {
  const spareChannels = [3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];

  for (const layer of ["chords", "melody", "bass", "drums"] as const) {
    const voices: VoiceTrack[] = [];
    // Keep distinct pitched layers on distinct channels. Identical-pitch
    // overlaps need independent tracks to avoid ambiguous note-off pairing.
    const layerEvents = events.filter((event) => event.layer === layer && event.velocity > 0)
      .sort((left, right) => left.time - right.time);

    for (const event of layerEvents) {
      const ticks = toTicks(event.time);
      const durationTicks = Math.max(1, toTicks(event.time + event.duration) - ticks);
      let voice = voices.find((candidate) => (candidate.pitchEnds.get(event.pitch) ?? 0) <= ticks);

      if (!voice) {
        const track = midi.addTrack();
        const name = layer.charAt(0).toUpperCase() + layer.slice(1);
        track.name = voices.length > 0 ? `${name} voice ${voices.length + 1}` : name;
        // General MIDI drum voices must remain on channel 10. When spare
        // channels run out, separate tracks still retain the original gates.
        track.channel = voices.length === 0 || layer === "drums"
          ? MIDI_CHANNELS[layer]
          : spareChannels.shift() ?? MIDI_CHANNELS[layer];
        voice = { track, pitchEnds: new Map() };
        voices.push(voice);
      }

      voice.track.addNote({
        midi: event.pitch,
        ticks,
        durationTicks,
        // MIDI note-on with velocity zero is interpreted as note-off.
        velocity: Math.max(1 / 127, event.velocity),
      });
      voice.pitchEnds.set(event.pitch, ticks + durationTicks);
    }
  }
}

function downloadMidiFile(midi: Midi, filename: string): void {
  const bytes = midi.toArray();
  const safeBytes = new Uint8Array(bytes.length);
  safeBytes.set(bytes);
  const blob = new Blob([safeBytes], { type: "audio/midi" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}


export function createArrangementMidi(savedLoops: SavedLoop[], layers?: LayerToggles): Midi {
  const midi = createMidi();
  const events: PerformanceEvent[] = [];
  let startBeat = 0;

  savedLoops.forEach((savedLoop, index) => {
    const loop = savedLoop.loop;
    const ticks = toTicks(startBeat);
    const previousLoop = savedLoops[index - 1]?.loop;

    if (!previousLoop || previousLoop.settings.tempo !== loop.settings.tempo) {
      midi.header.tempos.push({ ticks, bpm: loop.settings.tempo });
    }

    if (!previousLoop || previousLoop.timeSignature.join("/") !== loop.timeSignature.join("/")) {
      midi.header.timeSignatures.push({ ticks, timeSignature: [...loop.timeSignature] });
    }

    if (savedLoop.songSection) {
      midi.header.meta.push({ type: "marker", text: savedLoop.name, ticks });
    }

    events.push(...getPerformanceEvents(loop, startBeat, layers));
    startBeat += loop.totalBeats;
  });

  writePerformanceEvents(midi, events);
  // Preserve the intended end of the last phrase, including trailing silence.
  midi.header.meta.push({ type: "marker", text: "LoopForge end", ticks: toTicks(startBeat) });
  midi.header.update();

  return midi;
}

export function createLoopMidi(loop: GeneratedLoop): Midi {
  const midi = createMidi();
  midi.header.setTempo(loop.settings.tempo);
  midi.header.timeSignatures.push({ ticks: 0, timeSignature: [...loop.timeSignature] });
  writePerformanceEvents(midi, getPerformanceEvents(loop));
  midi.header.meta.push({ type: "marker", text: "LoopForge end", ticks: toTicks(loop.totalBeats) });
  midi.header.update();
  return midi;
}

export function exportLoopToMidi(loop: GeneratedLoop): void {
  downloadMidiFile(createLoopMidi(loop), createExportFilename(loop));
}

export function exportArrangementToMidi(savedLoops: SavedLoop[]): void {
  if (savedLoops.length === 0) {
    return;
  }

  const requestedName = window.prompt("Arrangement MIDI filename", "loop-forge-arrangement")?.trim();

  if (requestedName === undefined) {
    return;
  }

  downloadMidiFile(createArrangementMidi(savedLoops), sanitizeMidiFilename(requestedName ?? "loop-forge-arrangement"));
}

export function downloadArrangementMidi(savedLoops: SavedLoop[], filename: string, layers?: LayerToggles): void {
  if (savedLoops.length === 0) {
    return;
  }

  downloadMidiFile(createArrangementMidi(savedLoops, layers), createArrangementExportFilename(savedLoops, filename));
}
