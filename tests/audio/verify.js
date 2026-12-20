import { playbackEngine as engine } from "../../src/playback/transport";
import { audioBufferToWavBlob, renderArrangementToAudioBuffer, renderCurrentLoopToAudioBuffer } from "../../src/audio/exportWav";
import { getPerformanceEvents } from "../../src/music/performance";
import { DEFAULT_SETTINGS } from "../../src/music/constants";
import { generateLoop } from "../../src/music/generator";
import { varyLoop } from "../../src/music/variation";
import { createSongSketch } from "../../src/music/songSketch";
import { rate, check, compare, readWav } from "./measure";

const muted = { chords: false, melody: false, bass: false, drums: false };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function fixture(groove, tempo, length) {
  return generateLoop({
    ...DEFAULT_SETTINGS, tempo, length,
    sequence: { ...DEFAULT_SETTINGS.sequence, groove },
  }, 42023);
}

// Intercept only this isolated page's destination connection and source start
// calls. No test hooks, recorder or special clock in the production engine.
async function installRecorder(loop) {
  let context, tap, through = 0;
  const connect = AudioNode.prototype.connect;
  const start = AudioBufferSourceNode.prototype.start;
  const attacks = [];
  let blocks = [];
  AudioNode.prototype.connect = function (destination, ...args) {
    if (this.context instanceof AudioContext && destination === this.context.destination) {
      context = this.context;
      if (tap && this !== tap) destination = tap;
    }
    return connect.call(this, destination, ...args);
  };
  AudioBufferSourceNode.prototype.start = function (when, ...args) {
    if (this.context instanceof AudioContext) attacks.push(Math.round(when * rate));
    return start.call(this, when, ...args);
  };
  await engine.play(loop, muted);
  engine.stop();
  check(context.sampleRate === rate, "Unexpected live sample rate");
  await context.audioWorklet.addModule("/tests/audio/capture.js");
  tap = new AudioWorkletNode(context, "capture", { numberOfInputs: 2, channelCount: 2, channelCountMode: "explicit" });
  const sync = context.createConstantSource();
  sync.connect(tap, 0, 1);
  const anchor = Math.ceil((context.currentTime + 0.1) * rate);
  sync.start(anchor / rate);
  sync.stop((anchor + 480) / rate);
  tap.port.onmessage = ({ data }) => {
    data.frame += anchor;
    blocks.push(data);
    through = data.frame + 128;
  };
  tap.connect(context.destination);
  while (!through) await sleep(20);

  return {
    attacks,
    reset() {
      attacks.length = 0;
      blocks = [];
    },
    async read(first, length) {
      while (through < first + length) await sleep(20);
      const audio = [new Float32Array(length), new Float32Array(length)];
      let prev = -1;
      for (const { frame, channels } of blocks) {
        check(prev < 0 || frame === prev + 128, `Bad worklet frames ${prev} and ${frame}`);
        prev = frame;
        const offset = frame - first;
        if (offset >= length || offset + 128 <= 0) continue;
        channels.forEach((samples, i) => {
          audio[i].set(samples.subarray(Math.max(0, -offset), length - offset), Math.max(0, offset));
        });
      }
      return audio;
    },
    async silence() {
      const first = Math.ceil((context.currentTime + 0.02) * rate);
      const audio = await this.read(first, 4800);
      check(audio.every((channel) => channel.every((value) => value === 0)), "Leaked audio after stop or mute");
    },
  };
}

function expectedTiming(loops) {
  const starts = [];
  let seconds = 0;
  for (const loop of loops) {
    const beat = 60 / loop.settings.tempo;
    for (const { time, velocity } of getPerformanceEvents(loop)) {
      if (velocity > 0) starts.push(Math.round((seconds + time * beat) * rate));
    }
    seconds += loop.totalBeats * beat;
  }
  return { starts, frames: Math.round(seconds * rate) };
}

async function exportBytes(loops, arrangement, layers) {
  const buffer = arrangement
    ? await renderArrangementToAudioBuffer(loops.map((loop) => ({ loop })), layers)
    : await renderCurrentLoopToAudioBuffer(loops[0]);
  return (await audioBufferToWavBlob(buffer)).arrayBuffer();
}

export async function verify(rows) {
  const straight = fixture("straight", 165, 2);
  const swing = fixture("swing", 137, 2);
  const triplet = fixture("triplet", 174, 4);
  swing.melody.push(
    { id: "sustain", pitch: 62, time: 1 / 3, duration: 4.12, velocity: 0.42 },
    { id: "repeat", pitch: 62, time: 0.6923, duration: 0.17, velocity: 0.61 },
  );
  const slow = fixture("swing", 83, 2);
  slow.melody.push({ id: "last", pitch: 60, time: 7.5, duration: 0.5, velocity: 0.63 });

  const requests = new Map();
  const fetchSample = window.fetch;
  window.fetch = (url, ...args) => {
    if (typeof url === "string" && url.startsWith("/samples/")) {
      requests.set(url, (requests.get(url) || 0) + 1);
      if (url.endsWith("kick.wav") && requests.get(url) === 1) return Promise.resolve(new Response("", { status: 503 }));
    }
    return fetchSample(url, ...args);
  };
  try {
    const failed = await exportBytes([straight]).catch((error) => error.message);
    check(typeof failed === "string" && failed.includes("kick.wav"), "Missing kick must fail visibly");
    await Promise.all([engine.preload(), engine.preload()]);

    // Compare the arrangement export filter with explicitly isolated copies
    // of the same events, including a drum-only section that may become silent.
    const selectionLoops = [straight, slow, { ...straight, chords: [], melody: [], bass: [] }];
    const selectionSnapshot = JSON.stringify(selectionLoops);
    const selections = [
      { chords: true, melody: true, bass: true, drums: true },
      { chords: true, melody: true, bass: true, drums: false },
      { chords: false, melody: false, bass: true, drums: true },
      { chords: false, melody: true, bass: false, drums: false },
      { chords: true, melody: false, bass: false, drums: false },
    ];
    const selectionTiming = expectedTiming(selectionLoops);
    for (const layers of selections) {
      const selected = await exportBytes(selectionLoops, true, layers);
      const referenceLoops = selectionLoops.map((loop) => ({
        ...loop,
        chords: layers.chords ? loop.chords : loop.chords.map((chord) => ({ ...chord, notes: [] })),
        melody: layers.melody ? loop.melody : [],
        bass: layers.bass ? loop.bass : [],
        drums: layers.drums ? loop.drums : [],
      }));
      const reference = await exportBytes(referenceLoops, true);
      check(selected.byteLength >= 44 + selectionTiming.frames * 6, "Filtered arrangement lost section time");
      check(selected.byteLength === reference.byteLength, "Filtered arrangement WAV length differs from selected events");
      const selectedSamples = readWav(selected);
      const referenceSamples = readWav(reference);
      let difference = 0;
      for (const [channel, samples] of selectedSamples.entries()) {
        for (let i = 0; i < samples.length; i++) {
          difference = Math.max(difference, Math.abs(samples[i] - referenceSamples[channel][i]));
        }
      }
      // Offline graph mixing order can differ at floating-point precision.
      check(difference < 0.000002, `Filtered arrangement WAV differs from selected events (${difference})`);
    }
    check(JSON.stringify(selectionLoops) === selectionSnapshot, "Layer export changed the arrangement");

    const recorder = await installRecorder(straight);

    async function run(name, loops, arrangement = false, variableRelease = false) {
      recorder.reset();
      const { starts, frames } = expectedTiming(loops);
      const gain = 0.37;
      engine.setVolume(gain);
      let ended = 0;
      if (arrangement) await engine.playArrangement(loops.map((loop) => ({ loop })), () => ended++);
      else await engine.play(loops[0]);
      const origin = recorder.attacks[0] - starts[0];
      const before = performance.now();
      const bytes = await exportBytes(loops, arrangement);
      const renderMs = Math.round(performance.now() - before);
      const wav = readWav(bytes);
      const length = wav[0].length;
      // These arrangements have a held piano note ending exactly at the
      // endpoint. A full piano release should extend playback by one second.
      if (variableRelease) {
        check(length >= frames && length <= frames + rate, `${name} length ${length}`);
      } else {
        check(length === frames + (arrangement ? rate : 0), `${name} length ${length}`);
      }
      const first = origin + (arrangement ? 0 : frames);
      const live = await recorder.read(first, length);
      if (arrangement) {
        await recorder.silence();
        check(ended === 1, "Arrangement did not finish exactly once");
      }
      engine.stop();
      const attacks = recorder.attacks.filter((frame) => frame >= first && frame < first + length);
      check(attacks.length === starts.length && starts.every((frame, i) => frame === attacks[i] - first),
        `${name} missing, duplicate or displaced source`);
      for (const channel of live) for (let i = 0; i < channel.length; i++) channel[i] /= gain;
      rows.push({ name, notes: starts.length, frames: length, renderMs, ...compare(live, wav, starts) });
      return wav;
    }

    const stems = [];
    for (const layer of ["drums", "chords", "melody", "bass"]) {
      // Isolate the same performed events. Independent generation can adapt
      // to the available instruments, so regenerating would compare different
      // musical material rather than verify that the mix sums its stems.
      const loop = {
        ...straight,
        chords: layer === "chords" ? straight.chords : straight.chords.map((chord) => ({ ...chord, notes: [] })),
        melody: layer === "melody" ? straight.melody : [],
        bass: layer === "bass" ? straight.bass : [],
        drums: layer === "drums" ? straight.drums : [],
      };
      stems.push(await run(layer, [loop]));
    }
    const original = await run("straight", [straight]);
    // At normal levels the four independently rendered layers must sum to
    // the complete performance. Allow for four floating-point graph passes.
    for (const [c, samples] of original.entries()) {
      for (let i = 0; i < samples.length; i++) {
        const sum = stems.reduce((value, stem) => value + stem[c][i], 0);
        check(Math.abs(samples[i] - sum) < 0.000002, "Layer balance changed");
      }
    }
    await run("swing + unisons", [swing]);
    await run("triplet", [triplet]);
    await run("165 to 83", [straight, slow], true);
    const dense = fixture("straight", 180, 2);
    dense.drums = Array.from({ length: 10 }, (_, i) => ({ ...dense.drums[0], id: String(i), velocity: 1 }));
    await run("peak protection", [dense]);
    check(rows.at(-1).peak > 0.88 && rows.at(-1).peak < 0.90, "Unexpected mix ceiling");

    // Variations use the normal playback and export entry points. Keep the
    // original melody and drums, then exercise a second generation from it.
    const keep = { chords: false, melody: true, bass: false, drums: true };
    const subtle = varyLoop(straight, "subtle", keep, 441);
    const moderate = varyLoop(subtle, "moderate", keep, 442);
    const strong = varyLoop(triplet, "strong", muted, 443);
    check(JSON.stringify(moderate.melody) === JSON.stringify(straight.melody), "Keep melody changed");
    check(JSON.stringify(moderate.drums) === JSON.stringify(straight.drums), "Keep drums changed");
    await run("subtle keep", [subtle]);
    await run("moderate keep", [moderate]);
    await run("strong triplet", [strong]);

    const relaxed = generateLoop({
      ...DEFAULT_SETTINGS, mood: "Calm", tempo: 60, length: 2, section: "intro",
      sequence: { ...DEFAULT_SETTINGS.sequence, groove: "swing", density: "low" },
    }, 42024);
    const driving = generateLoop({
      ...DEFAULT_SETTINGS, mood: "Intense", tempo: 180, length: 2, section: "chorus",
      sequence: { ...DEFAULT_SETTINGS.sequence, groove: "triplet", density: "high" },
    }, 42025);
    const bassKeep = { ...muted, bass: true };
    const drivingVariation = varyLoop(driving, "strong", bassKeep, 444);
    check(JSON.stringify(drivingVariation.bass) === JSON.stringify(driving.bass), "Keep bass changed");
    await run("relaxed swing 60", [relaxed]);
    await run("driving keep bass 180", [drivingVariation]);

    const sketch = createSongSketch(driving, "minimal", 707);
    await run("six-section song sketch", sketch.map(({ loop }) => loop), true, true);

    const experimental = { ...DEFAULT_SETTINGS, composition: "experimental", tempo: 165, length: 2 };
    const exchanged = generateLoop(experimental, 14);
    await run("experimental exchange", [exchanged]);
    const stretched = generateLoop({ ...experimental, mood: "Calm",
      sequence: { ...experimental.sequence, groove: "swing" } }, 1);
    await run("experimental swing", [stretched]);
    const displaced = generateLoop({
      ...experimental, mood: "Intense", key: "A", scale: "Minor", tempo: 180,
      sequence: { ...experimental.sequence, groove: "triplet", style: "syncopated" },
    }, 2);
    const progressive = createSongSketch(displaced, "progressive", 808);
    await run("experimental progressive", progressive.map(({ loop }) => loop), true, true);

    const cancelled = engine.play(straight);
    engine.stop();
    check(!await cancelled, "Stopped request started playback");
    let previewCompleted = false;
    await engine.playLoopOnce(straight, () => { previewCompleted = true; });
    await sleep(100);
    await engine.play(straight, muted);
    await recorder.silence();
    recorder.reset();
    await engine.play(straight);
    const restarted = await recorder.read(recorder.attacks[0], 4800);
    check(restarted[0].some((value) => Math.abs(value) > 0.01), "Silent restart");
    engine.setVolume(0);
    await recorder.silence();
    for (let i = 0; i < 2; i++) {
      const repeated = readWav(await exportBytes([straight]));
      let maxDifference = 0;
      original.forEach((channel, c) => {
        check(channel.length === repeated[c].length, "Repeated export length changed");
        for (let j = 0; j < channel.length; j++) {
          maxDifference = Math.max(maxDifference, Math.abs(channel[j] - repeated[c][j]));
        }
      });
      rows.push({ name: "zero monitor " + (i + 1), maxDifference });
      // Floating-point summation order may vary between native graphs.
      check(maxDifference < 1e-6, `Repeated or muted export changed by ${maxDifference}`);
    }
    engine.setVolume(1);
    await sleep(150);
    engine.stop();
    await recorder.silence();
    check(!previewCompleted, "Interrupted preview completed");
    await engine.playLoopOnce(straight, () => { previewCompleted = true; });
    await sleep(250);
    check(!previewCompleted, "Premature preview completion");
    while (!previewCompleted) await sleep(20);
    await recorder.silence();
    check(requests.size === 20 && [...requests.values()].reduce((a, b) => a + b) === 21, "Unexpected sample request count");
    const long = Array.from({ length: 12 }, (_, i) => i % 2 ? slow : triplet);
    const { frames, starts } = expectedTiming(long);
    const before = performance.now();
    let updates = 0;
    const timer = setInterval(() => updates++, 25);
    const bytes = await exportBytes(long, true);
    clearInterval(timer);
    check(updates > 0 && bytes.byteLength === 44 + (frames + rate) * 6, "Long render blocked or lost frames");
    rows.push({ name: "12 sections", notes: starts.length, frames: frames + rate,
      renderMs: Math.round(performance.now() - before), updates });

    const sketchSource = generateLoop({
      ...DEFAULT_SETTINGS, mood: "Dark", key: "Eb", scale: "Minor", tempo: 80, length: 4, section: "verse",
      sequence: { ...DEFAULT_SETTINGS.sequence, groove: "swing", density: "medium" },
    }, 708);
    const longerSketch = createSongSketch(sketchSource, "standard", 709).map(({ loop }) => loop);
    const longerTiming = expectedTiming(longerSketch);
    const longerBefore = performance.now();
    let longerUpdates = 0;
    const longerTimer = setInterval(() => longerUpdates++, 25);
    try {
      const longerBytes = await exportBytes(longerSketch, true);
      const renderMs = Math.round(performance.now() - longerBefore);
      const length = (longerBytes.byteLength - 44) / 6;
      const header = new DataView(longerBytes);
      check(header.getUint32(24, true) === rate && header.getUint16(22, true) === 2
        && header.getUint16(34, true) === 24 && header.getUint32(40, true) === length * 6, "Unexpected long sketch WAV format");
      check(longerUpdates > 0 && length >= longerTiming.frames && length <= longerTiming.frames + rate,
        "Long song sketch render blocked or lost frames");
      rows.push({ name: "long standard sketch", notes: longerTiming.starts.length, frames: length, renderMs, updates: longerUpdates });
    } finally {
      clearInterval(longerTimer);
    }
  } finally {
    engine.dispose();
    window.fetch = fetchSample;
  }
}
