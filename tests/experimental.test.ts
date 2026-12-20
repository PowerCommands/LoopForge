import assert from "node:assert/strict";
import { test } from "node:test";
import { Note } from "tonal";
import {
  DEFAULT_SETTINGS, KEY_OPTIONS, SECTION_OPTIONS, SEQUENCE_DENSITY_OPTIONS, SEQUENCE_EVOLUTION_OPTIONS,
  SEQUENCE_GROOVE_OPTIONS, SEQUENCE_REGISTER_OPTIONS, SEQUENCE_STYLE_OPTIONS,
} from "../src/music/constants";
import { chooseTreatment } from "../src/music/experimental";
import { generateLoop, rerollGeneratedLoopLayer } from "../src/music/generator";
import { applyGrooveToBeat } from "../src/music/groove";
import { nominalPosition } from "../src/music/grooveIdentity";
import { describeMusicalIdentity } from "../src/music/motif";
import { parseMusicalDocument } from "../src/music/musicalDocument";
import { getPerformanceEvents } from "../src/music/performance";
import { createSongSketch } from "../src/music/songSketch";
import type { GeneratedLoop, LayerToggles, LoopSettings, MusicalEvent, TimedNote } from "../src/music/types";
import { varyLoop } from "../src/music/variation";

const experimental: LoopSettings = { ...DEFAULT_SETTINGS, composition: "experimental" };
const layers = ["chords", "melody", "bass", "drums"] as const;
const moods = ["Balanced", "Dark", "Bright", "Intense", "Calm", "Sparse"] as const;
const none = { chords: false, melody: false, bass: false, drums: false };
const epsilon = 1e-8;

function assertValid(loop: GeneratedLoop) {
  assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(loop))), loop);
  for (const event of [...loop.chords.flatMap((span) => span.notes), ...loop.melody, ...loop.bass, ...loop.drums]) {
    assert.ok(event.time >= 0 && event.duration > 0 && event.time + event.duration <= loop.totalBeats + epsilon);
    const grid = applyGrooveToBeat(event.nominalTime!, loop.settings.sequence.groove);
    assert.ok(Math.abs(grid - event.nominalTime! - event.grooveOffset!) < epsilon);
    assert.ok(Math.abs(grid + event.expressiveOffset! - event.time) < epsilon);
  }
  for (const line of [loop.bass, loop.melody]) {
    line.slice(1).forEach((note, i) => assert.ok(line[i].time + line[i].duration <= note.time + epsilon));
  }
}

test("Standard reproduces Phase 07 snapshots including variation lineage, reroll and sketch", () => {
  // Captured at 02a9913 before adding Experimental.
  const source = generateLoop(DEFAULT_SETTINGS, 807);
  const snapshots = [
    source, rerollGeneratedLoopLayer(source, DEFAULT_SETTINGS, "bass"),
    varyLoop(source, "strong", { ...none, melody: true }, 808),
    ...createSongSketch(source, "progressive", 809).map(({ loop }) => loop),
  ];
  assert.deepEqual(snapshots.map((loop) => describeMusicalIdentity(loop).fingerprint), [
    "music-92cfffe80a1c1bb6", "music-81b45badf20b5898", "music-e0410ac1bd553cf7",
    "music-25b255f52268e38d", "music-92cfffe80a1c1bb6", "music-3fdc04266e564786",
    "music-b3dc9614c38b5efa", "music-0271f280b15af01c", "music-ccd4f545afd7d2cc",
  ]);
  assert.equal(Object.hasOwn(parseMusicalDocument(source).settings, "composition"), false);
  for (const composition of ["extreme", false, {}, null, 0]) {
    assert.throws(() => parseMusicalDocument({ ...source, settings: { ...source.settings, composition } }), /composition/);
  }
});

function secondBar(events: MusicalEvent[]) {
  return events.filter((event) => event.time >= 4 && event.time < 8).map(nominalPosition);
}

test("seeded responses mirror motion, trade phrases and group accents over a stable pulse", () => {
  const spaced = generateLoop(experimental, 1);
  const chord = spaced.chords[1];
  assert.deepEqual(chord.notes.map((note) => note.time), [4, 4, 5]);
  assert.ok(chord.notes.every((note) => note.time + note.duration === 8));
  assert.equal(chord.notes[2].articulation, "delayed");
  const mirror = generateLoop(experimental, 4);
  assert.deepEqual(mirror.melody.slice(0, 3).map((note) => note.pitch), [76, 79, 76]);
  assert.deepEqual(secondBar(mirror.melody), [4.5, 5, 5.25, 6.75]);
  assert.deepEqual(mirror.melody.filter((note) => note.time >= 4).slice(0, 3).map((note) => note.pitch), [72, 69, 72]);
  const exchange = generateLoop(experimental, 14);
  assert.deepEqual(secondBar(exchange.bass), [4, 4.75, 5]);
  assert.deepEqual(secondBar(exchange.melody), [6, 6.75, 7]);
  for (const groove of SEQUENCE_GROOVE_OPTIONS) {
    const settings = { ...experimental, sequence: { ...experimental.sequence, groove } };
    const cross = generateLoop(settings, 5);
    const hits = secondBar(cross.drums.filter((hit) => hit.instrument === "hihat"));
    assert.deepEqual(hits, groove === "triplet" ? [4, 4 + 4 / 3, 4 + 8 / 3] : [4, 5.5, 7]);
    assert.deepEqual(secondBar(cross.bass), hits);
    assertValid(cross);
  }
});

test("the same Studio settings allow several different ways to answer a call", (context) => {
  function compare(settings: LoopSettings) {
    let contrastingBars = 0;
    const rhythms = new Set<string>();
    const approaches = new Set<string | undefined>();
    for (let seed = 0; seed < 64; seed++) {
      const loop = generateLoop(settings, seed);
      const bar = (start: number) => [loop.melody, loop.bass, loop.drums.filter((hit) => hit.instrument === "hihat")]
        .map((line) => line.filter((note) => note.time >= start && note.time < start + 4)
          .map((note) => Math.round((nominalPosition(note) - start) * 96)).join(",")).join("|");
      const response = bar(4);
      if (response !== bar(0)) contrastingBars++;
      rhythms.add(response);
      approaches.add(chooseTreatment(settings, seed));
    }
    return { contrastingBars, rhythms: rhythms.size, approaches: approaches.size };
  }
  const before = compare(DEFAULT_SETTINGS), after = compare(experimental);
  context.diagnostic(JSON.stringify({ before, after }));
  assert.equal(after.approaches, 6);
  assert.ok(after.contrastingBars >= before.contrastingBars + 24);
  assert.ok(after.rhythms >= 55);
});

function tally() {
  return { events: 0, bassAnchors: 0, melody: 0, tensions: 0, resolved: 0, pairedAttacks: 0, lineBeats: 0, chromaticSpans: 0 };
}

function measure(loop: GeneratedLoop, totals: ReturnType<typeof tally>) {
  totals.events += getPerformanceEvents(loop).length;
  const scale = Note.chroma(loop.settings.key);
  const steps = loop.settings.scale === "Major" ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
  for (const span of loop.chords) {
    if (span.tones.some((tone) => !steps.includes((Note.chroma(tone) - scale + 12) % 12))) totals.chromaticSpans++;
    const first = loop.bass.find((note) => note.time >= span.time && note.time < span.time + span.duration);
    if (first) {
      totals.bassAnchors++;
      assert.equal(first.pitch, span.bassNote);
    }
  }
  const supported = (note: TimedNote) => loop.chords.findLast((span) => span.time <= note.time)!
    .tones.some((tone) => Note.chroma(tone) === note.pitch % 12);
  totals.lineBeats += [...loop.melody, ...loop.bass].reduce((sum, note) => sum + note.duration, 0);
  loop.melody.forEach((note, i) => {
    totals.melody++;
    if (loop.bass.some((bass) => Math.abs(note.time - bass.time) < 0.08)) totals.pairedAttacks++;
    if (!supported(note)) {
      totals.tensions++;
      const next = loop.melody[i + 1];
      if (next && supported(next) && Math.abs(next.pitch - note.pitch) <= 2) totals.resolved++;
    }
  });
}

function structure(loop: GeneratedLoop) {
  const pitched = (notes: TimedNote[]) => notes.map((note) => [note.pitch, nominalPosition(note)]);
  return JSON.stringify([pitched(loop.chords.flatMap((span) => span.notes)), pitched(loop.melody), pitched(loop.bass),
    loop.drums.map((hit) => [hit.instrument, nominalPosition(hit)])]);
}

test("paired Standard and Experimental ideas cover keys, moods, grooves and solo parts", (context) => {
  const standard = tally(), adventurous = tally();
  const decisions = new Map<string, number>();
  let pairs = 0, changed = 0, solo = 0, soloChanged = 0, sameCall = 0;
  for (const [k, key] of KEY_OPTIONS.entries()) for (const [m, mood] of moods.entries()) {
    for (let pass = 0; pass < 4; pass++) {
      const i = pairs++;
      const seed = 80000 + i;
      const single = pass >= 2;
      const settings: LoopSettings = {
        ...DEFAULT_SETTINGS, key, mood, scale: pass % 2 ? "Minor" : "Major",
        length: (k + m + pass) % 2 ? 2 : 4, tempo: [60, 82, 110, 145, 180][i % 5],
        layers: single ? { ...none, [layers[(k + m + pass) % 4]]: true } : DEFAULT_SETTINGS.layers,
        section: SECTION_OPTIONS[(k + 2 * m + pass) % 5],
        sequence: {
          ...DEFAULT_SETTINGS.sequence, patternLength: (k + pass) % 2 ? 8 : 16,
          density: SEQUENCE_DENSITY_OPTIONS[(k + m + pass) % 3],
          groove: SEQUENCE_GROOVE_OPTIONS[(k + 2 * m + 2 * pass) % 3],
          evolution: SEQUENCE_EVOLUTION_OPTIONS[(m + pass) % 4], style: SEQUENCE_STYLE_OPTIONS[i % 7],
          register: SEQUENCE_REGISTER_OPTIONS[(k + m + pass) % 4],
        },
      };
      const original = generateLoop(settings, seed);
      const alternative = generateLoop({ ...settings, composition: "experimental" }, seed);
      const choice = chooseTreatment(alternative.settings, seed)!;
      assert.ok(choice);
      decisions.set(choice, (decisions.get(choice) ?? 0) + 1);
      assertValid(alternative);
      assert.deepEqual(generateLoop(alternative.settings, seed), alternative);
      const different = structure(original) !== structure(alternative);
      if (different) changed++;
      if (single) {
        solo++;
        if (different) soloChanged++;
        assert.deepEqual([...new Set(getPerformanceEvents(alternative).map(({ layer }) => layer))],
          layers.filter((layer) => settings.layers[layer]));
      } else {
        const opening = (loop: GeneratedLoop) => loop.melody.filter((note) => note.time < 4)
          .map((note) => [nominalPosition(note), note.pitch]);
        if (JSON.stringify(opening(original)) === JSON.stringify(opening(alternative))) sameCall++;
        measure(original, standard);
        measure(alternative, adventurous);
      }
    }
  }
  context.diagnostic(JSON.stringify({ pairs, changed, solo, soloChanged, sameCall, standard, adventurous,
    choices: Object.fromEntries(decisions) }));
  assert.equal(decisions.size, 6);
  assert.ok(changed > 0.8 * pairs && soloChanged > 0.7 * solo);
  assert.ok(sameCall > 0.6 * (pairs - solo));
  assert.ok(adventurous.events < standard.events * 1.03 && adventurous.events > standard.events * 0.65);
  assert.ok(adventurous.lineBeats < standard.lineBeats);
  assert.ok(adventurous.pairedAttacks / adventurous.melody < standard.pairedAttacks / standard.melody);
  assert.ok(adventurous.chromaticSpans > standard.chromaticSpans);
  assert.equal(adventurous.tensions, adventurous.resolved);
});

test("repeated development keeps staggered voices bounded and preserves a locked phrase", () => {
  let loop = generateLoop(experimental, 1);
  const source = structuredClone(loop);
  for (let i = 0; i < 24; i++) {
    loop = varyLoop(loop, i % 3 ? "moderate" : "strong", { ...none, melody: true }, 89000 + i);
    assertValid(loop);
    assert.deepEqual(loop.melody, source.melody);
    for (const chord of loop.chords) {
      assert.ok(chord.notes.length <= chord.tones.length * 2);
      assert.ok(chord.notes.filter((note) => note.articulation === "delayed").length <= 1);
    }
  }
});

test("varying and rerolling respect every Keep combination, manual edits and the selected mode", () => {
  const source = generateLoop(DEFAULT_SETTINGS, 37);
  source.melody[0] = { ...source.melody[0], velocity: 0.82, articulation: "manual" };
  source.chords[1].edited = true;
  const original = structuredClone(source);
  for (let mask = 0; mask < 16; mask++) {
    const keep = Object.fromEntries(layers.map((name, bit) => [name, Boolean(mask & (1 << bit))])) as unknown as LayerToggles;
    for (const strength of ["subtle", "moderate", "strong"] as const) {
      const varied = varyLoop(source, strength, keep, 84000 + mask, "experimental");
      assert.deepEqual(varied, varyLoop(source, strength, keep, 84000 + mask, "experimental"));
      assertValid(varied);
      for (const layer of layers) if (keep[layer]) assert.deepEqual(varied[layer], source[layer]);
      if (mask === 15) assert.equal(varied, source);
      else {
        assert.equal(varied.settings.composition, "experimental");
        assert.equal(varied.generation?.variation?.parentRevisionId, describeMusicalIdentity(source).fingerprint);
        assert.equal(varied.generation?.variation?.engineVersion, "8.0.0");
      }
    }
  }
  for (const layer of layers) {
    const rerolled = rerollGeneratedLoopLayer(source, experimental, layer);
    assertValid(rerolled);
    assert.equal(rerolled.settings.composition, "experimental");
    assert.deepEqual(rerolled, rerollGeneratedLoopLayer(source, experimental, layer));
    for (const other of layers) if (other !== layer) assert.deepEqual(source[other], rerolled[other]);
    const regular = varyLoop(rerolled, "moderate", none, 1, "standard");
    assert.equal(regular.settings.composition, undefined);
    assert.equal(regular.generation?.variation?.engineVersion, "6.0.0");
  }
  assert.deepEqual(source, original);
});
