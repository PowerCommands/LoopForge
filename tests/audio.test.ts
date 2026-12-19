import assert from "node:assert/strict";
import { test } from "node:test";
import { audioTimeline } from "../src/audio/render";
import { audioBufferToWavBlob } from "../src/audio/exportWav";
import { instrumentFor } from "../src/audio/samples";
import { DEFAULT_SETTINGS } from "../src/music/constants";
import type { GeneratedLoop } from "../src/music/types";

function phrase(tempo: number): GeneratedLoop {
  return {
    id: "phrase", schemaVersion: 2, totalBeats: 8, timeSignature: [4, 4],
    settings: { ...DEFAULT_SETTINGS, length: 2, tempo },
    chords: [], drums: [], bass: [], melody: [],
  };
}

test("one timeline follows tempo changes through overlapping gates, preserving velocities and pitch", () => {
  const first = phrase(180);
  first.melody = [
    { id: "sustain", pitch: 61, time: 7.5, duration: 1, velocity: 0.41 },
    { id: "omit", pitch: 63, time: 0, duration: 1, velocity: 0 },
  ];
  const second = phrase(60);
  second.bass = [{ id: "unison", pitch: 61, time: 0, duration: 0.125, velocity: 0.72 }];
  second.drums = [{ id: "hit", instrument: "snare", time: 2 / 3 + 0.001, duration: 0.002, velocity: 0.34 }];
  const score = [first, second];
  const before = structuredClone(score);
  const { events, frames } = audioTimeline(score);
  assert.equal(frames, 512000);
  assert.deepEqual(events.map(({ start, gateEnd, velocity }) => [start, gateEnd, velocity]), [
    [120000, 152000, 0.41], [128000, 134000, 0.72], [160048, 160144, 0.34],
  ]);
  assert.equal(events[0].sample.url, "/samples/piano/C4.mp3");
  assert.equal(events[0].rate, 2 ** (1 / 12));
  assert.equal(events[0].sample, events[1].sample);
  assert.equal(events[2].sample.url, "/samples/drums/snare.wav");
  assert.equal(events[2].rate, 1);
  assert.deepEqual(audioTimeline(score, { chords: false, melody: false, bass: false, drums: true }).events, [events[2]]);
  assert.deepEqual(score, before);
});

test("fractional phrase durations round once, with a frame for the shortest positive gate", () => {
  const loop = phrase(137);
  loop.bass = [{ id: "short", pitch: 47, time: 1 / 3, duration: 0.000001, velocity: 0.51 }];
  const { frames, events } = audioTimeline(Array(100).fill(loop));
  assert.equal(frames, Math.round(800 * 60 / 137 * 48000));
  assert.equal(events[99].start, Math.round((792 + 1 / 3) * 60 / 137 * 48000));
  assert.equal(events[99].gateEnd, events[99].start + 1);
  assert.equal(events[99].sample.pitch, 48);
  assert.equal(events[99].rate, 2 ** (-1 / 12));
  assert.throws(() => audioTimeline([]), /Add a loop/);
});

test("piano samples span the bundled range and drum sounds follow GM percussion pitches", () => {
  const sample = (pitch: number) => instrumentFor({ layer: "chords", pitch });
  assert.equal(sample(0).pitch, 33);
  assert.equal(sample(127).pitch, 81);
  assert.equal(sample(66).url, "/samples/piano/Fs4.mp3");
  assert.equal(sample(66).release, 1);
  for (const [pitch, name] of [[36, "kick"], [38, "snare"], [42, "hihat"]] as const) {
    const drum = instrumentFor({ layer: "drums", pitch });
    assert.equal(drum.url, `/samples/drums/${name}.wav`);
    assert.equal(drum.release, 0.2);
  }
  assert.throws(() => instrumentFor({ layer: "drums", pitch: 44 }), /unavailable/);
});

function stereo(...channels: Float32Array[]) {
  return { length: channels[0].length, sampleRate: 48000, getChannelData: (i: number) => channels[i] } as AudioBuffer;
}

test("24-bit PCM preserves stereo interleaving, polarity, low levels and lengths across blocks", async () => {
  const left = new Float32Array(65537);
  const right = new Float32Array(65537);
  left.set([-1, -0.5, 0]);
  right.set([1, 0.5, 1 / 8388608]);
  right[65536] = -1 / 8388608;
  const blob = await audioBufferToWavBlob(stereo(left, right));
  assert.equal(blob.type, "audio/wav");
  const buffer = await blob.arrayBuffer();
  const header = new DataView(buffer);
  const ascii = (pos: number, length: number) => new TextDecoder().decode(buffer.slice(pos, pos + length));
  assert.equal(ascii(0, 4), "RIFF");
  assert.equal(ascii(8, 8), "WAVEfmt ");
  assert.equal(ascii(36, 4), "data");
  assert.equal(header.getUint32(4, true), buffer.byteLength - 8);
  assert.equal(header.getUint16(20, true), 1);
  assert.equal(header.getUint16(22, true), 2);
  assert.equal(header.getUint32(24, true), 48000);
  assert.equal(header.getUint32(28, true), 288000);
  assert.equal(header.getUint16(32, true), 6);
  assert.equal(header.getUint16(34, true), 24);
  assert.equal(header.getUint32(40, true), left.length * 6);
  assert.equal(buffer.byteLength, 44 + left.length * 6);
  assert.deepEqual([...new Uint8Array(buffer, 44, 18)], [
    0, 0, 128, 255, 255, 127, 0, 0, 192, 0, 0, 64, 0, 0, 0, 1, 0, 0,
  ]);
  assert.deepEqual([...new Uint8Array(buffer.slice(-6))], [0, 0, 0, 255, 255, 255]);
});

test("WAV encoding rejects invalid audio and RIFF overflow", async () => {
  await assert.rejects(audioBufferToWavBlob(stereo(Float32Array.of(NaN), Float32Array.of(0))), /invalid samples/);
  await assert.rejects(audioBufferToWavBlob({ length: 2 ** 30 } as AudioBuffer), /too long/);
});
