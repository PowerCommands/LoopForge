import assert from "node:assert/strict";
import { test } from "node:test";
import { Note } from "tonal";
import { normalizeSavedLoop } from "../src/music/arrangement";
import {
  DEFAULT_SETTINGS, KEY_OPTIONS, SECTION_OPTIONS, SEQUENCE_DENSITY_OPTIONS, SEQUENCE_GROOVE_OPTIONS,
  SEQUENCE_STYLE_OPTIONS, SONG_STRUCTURE_OPTIONS,
} from "../src/music/constants";
import { chooseTreatment } from "../src/music/experimental";
import { generateLoop } from "../src/music/generator";
import { nominalPosition } from "../src/music/grooveIdentity";
import { describeMusicalIdentity } from "../src/music/motif";
import { getPerformanceEvents } from "../src/music/performance";
import { createSongSketch, developSongSection } from "../src/music/songSketch";
import type { GeneratedLoop, LayerName, LayerToggles, LoopSettings, SavedLoop, SongStructure, TimedNote } from "../src/music/types";

const layers = ["chords", "melody", "bass", "drums"] as const;
const none = { chords: false, melody: false, bass: false, drums: false };

function gesture(loop: GeneratedLoop, layer: LayerName, bar: number) {
  const events = layer === "chords" ? loop.chords.flatMap((span) => span.notes) : loop[layer];
  return events.filter((event) => Math.floor(nominalPosition(event) / 4) === bar && event.velocity > 0)
    .map((event) => [nominalPosition(event), "pitch" in event ? event.pitch : event.instrument]);
}

function passage(sketch: SavedLoop[], structure: SongStructure, bridgeSource: boolean) {
  const role = structure === "minimal" ? "verse"
    : structure === "progressive" ? (bridgeSource ? "breakdown" : "development")
    : (bridgeSource ? "pre-chorus" : "bridge");
  return sketch.findLast((entry) => entry.songSection?.role === role)!.loop;
}

test("experimental sketches trade phrases in one contrasting role and return to the source gesture", (context) => {
  const moods = ["Balanced", "Dark", "Bright", "Intense", "Calm", "Sparse"] as const;
  let retained = 0, standardSolo = 0, experimentalSolo = 0, bars = 0;
  for (const [i, mood] of moods.entries()) {
    const bridgeSource = i % 2 === 1;
    const source = generateLoop({
      ...DEFAULT_SETTINGS, mood, key: ["C", "Eb", "G", "A", "F", "Bb"][i], scale: i % 2 ? "Minor" : "Major",
      length: i % 3 === 1 ? 2 : 4, section: bridgeSource ? "bridge" : "verse",
      sequence: { ...DEFAULT_SETTINGS.sequence, groove: (["straight", "swing", "triplet"] as const)[i % 3] },
    }, 83000 + i);
    const { primaryMotif: call, supportingMotif: reply } = describeMusicalIdentity(source);
    assert.ok(call && reply);
    const reference = gesture(source, call.layer, call.bar);
    assert.ok(reference.length);
    for (const structure of SONG_STRUCTURE_OPTIONS) {
      const standard = createSongSketch(source, structure, 83100 + i);
      const sketch = createSongSketch(source, structure, 83100 + i, "experimental");
      assert.equal(sketch.length, standard.length);
      assert.deepEqual(sketch.find((entry) => entry.songSection?.kept)?.loop, source);
      for (const { loop, songSection } of sketch) {
        assert.deepEqual(gesture(loop, call.layer, call.bar), reference);
        if (!songSection?.kept) {
          retained++;
          assert.equal(loop.settings.composition, "experimental");
          assert.equal(loop.generation?.engineVersion, "8.0.0");
        }
        for (const event of getPerformanceEvents(loop)) {
          assert.ok(event.time >= 0 && event.duration > 0 && event.time + event.duration <= loop.totalBeats + 1e-8);
        }
      }
      const baseline = passage(standard, structure, bridgeSource);
      const exchange = passage(sketch, structure, bridgeSource);
      const alone = (loop: GeneratedLoop, bar: number) =>
        Boolean(gesture(loop, call.layer, bar).length) !== Boolean(gesture(loop, reply.layer, bar).length);
      assert.equal(gesture(exchange, reply.layer, call.bar).length, 0);
      for (let bar = 0; bar < source.settings.length; bar++) {
        bars++;
        if (alone(baseline, bar)) standardSolo++;
        if (alone(exchange, bar)) experimentalSolo++;
      }
    }
  }
  context.diagnostic(JSON.stringify({ retained, bars, standardSolo, experimentalSolo }));
  assert.ok(experimentalSolo > standardSolo + bars / 2);
});

test("all experimental sketch Keep combinations survive shaping, cadence, transitions and storage", () => {
  const source = generateLoop({ ...DEFAULT_SETTINGS, composition: "experimental", mood: "Dark", scale: "Minor" }, 83200);
  source.melody[0] = { ...source.melody[0], velocity: 0.817, articulation: "manual" };
  const original = structuredClone(source);
  for (let mask = 0; mask < 16; mask++) {
    const keep = Object.fromEntries(layers.map((layer, bit) => [layer, Boolean(mask & (1 << bit))])) as unknown as LayerToggles;
    const structure = SONG_STRUCTURE_OPTIONS[mask % 3];
    const sketch = createSongSketch(source, structure, 83201, "experimental", keep);
    assert.deepEqual(sketch, createSongSketch(source, structure, 83201, undefined, keep));
    for (const entry of sketch) {
      assert.deepEqual(normalizeSavedLoop(JSON.parse(JSON.stringify(entry))), entry);
      assert.equal(entry.songSection?.engineVersion, "8.0.0");
      assert.deepEqual(entry.songSection?.preservedLayers, keep);
      for (const layer of layers) {
        if (keep[layer]) assert.deepEqual(entry.loop[layer], source[layer]);
      }
      // A new accompaniment must still support the tones kept from the source.
      for (const layer of ["bass", "melody"] as const) {
        if (!keep[layer]) continue;
        for (const note of source[layer]) {
          const before = source.chords.findLast((span) => span.time <= note.time)!;
          const after = entry.loop.chords.findLast((span) => span.time <= note.time)!;
          if (before.tones.map(Note.chroma).includes(note.pitch % 12)) {
            assert.ok(after.tones.map(Note.chroma).includes(note.pitch % 12));
          }
        }
      }
    }
  }
  assert.deepEqual(source, original);
  const [entry] = createSongSketch(source, "minimal", 83202);
  assert.throws(() => normalizeSavedLoop({ ...entry,
    songSection: { ...entry.songSection, preservedLayers: { ...none, chords: "true" } },
  }));
});

test("experimental section development respects the new Keep choice independently of the sketch inputs", () => {
  const source = generateLoop(DEFAULT_SETTINGS, 83300);
  const sketch = createSongSketch(source, "standard", 83301, "experimental", { ...none, drums: true });
  const snapshot = structuredClone(sketch);
  const index = sketch.findIndex((entry) => entry.songSection?.role === "chorus");
  const kept = sketch.findIndex((entry) => entry.songSection?.kept);
  const keep = { ...none, melody: true, bass: true };
  assert.equal(developSongSection(sketch, kept, "strong", keep, 83302, "experimental"), sketch);
  const developed = developSongSection(sketch, index, "strong", keep, 83302);
  assert.notDeepEqual(developed[index].loop, sketch[index].loop);
  assert.deepEqual(developed[index].loop.melody, sketch[index].loop.melody);
  assert.deepEqual(developed[index].loop.bass, sketch[index].loop.bass);
  assert.deepEqual(developed[index].songSection?.preservedLayers, { ...none, drums: true });
  assert.deepEqual(developed[index].loop.generation?.variation?.preservedLayers, keep);
  assert.equal(developed[index].songSection?.engineVersion, "8.0.0");
  assert.deepEqual(normalizeSavedLoop(developed[index]), developed[index]);
  sketch.forEach((entry, i) => { if (i !== index) assert.equal(developed[i], entry); });
  assert.deepEqual(sketch, snapshot);
});

test("experimental sources retain bass support and resolve tensions across entire sketches", (context) => {
  const moods = ["Calm", "Intense", "Dark", "Balanced", "Bright", "Sparse"] as const;
  const treatments = new Set<string>();
  const ideas = KEY_OPTIONS.length * moods.length * 2;
  let sections = 0, events = 0, anchors = 0, tensions = 0;
  for (let i = 0; i < ideas; i++) {
    const group = Math.floor(i / moods.length);
    const settings: LoopSettings = {
      ...DEFAULT_SETTINGS, composition: "experimental", key: KEY_OPTIONS[group % KEY_OPTIONS.length],
      mood: moods[i % moods.length], section: SECTION_OPTIONS[i % SECTION_OPTIONS.length],
      scale: (group + i) % 2 ? "Major" : "Minor", tempo: [60, 110, 180][(i + group) % 3],
      length: (group + Math.floor(i / 3)) % 2 ? 2 : 4,
      sequence: { ...DEFAULT_SETTINGS.sequence, patternLength: (i + group) % 2 ? 8 : 16,
        groove: SEQUENCE_GROOVE_OPTIONS[(i + 2 * group) % 3], density: SEQUENCE_DENSITY_OPTIONS[(i + group) % 3],
        style: SEQUENCE_STYLE_OPTIONS[i % SEQUENCE_STYLE_OPTIONS.length] },
    };
    const source = generateLoop(settings, 85300 + i);
    treatments.add(chooseTreatment(settings, 85300 + i)!);
    const sketch = createSongSketch(source, SONG_STRUCTURE_OPTIONS[group % 3], 85500 + i);
    for (const entry of sketch) {
      const { loop } = entry;
      sections++;
      assert.deepEqual(normalizeSavedLoop(entry), entry);
      const performed = getPerformanceEvents(loop);
      events += performed.length;
      assert.ok(performed.length > 0);
      for (const event of performed) {
        assert.ok(event.time >= 0 && event.duration > 0 && event.time + event.duration <= loop.totalBeats + 1e-8);
      }
      for (const span of loop.chords) {
        const anchor = loop.bass.find((note) => note.time >= span.time && note.time < span.time + span.duration);
        if (!anchor) continue;
        anchors++;
        assert.ok([span.bassNote % 12, ...span.tones.map(Note.chroma)].includes(anchor.pitch % 12), entry.id);
      }
      const supported = (note: TimedNote) => loop.chords.findLast((span) => span.time <= note.time)!
        .tones.some((tone) => Note.chroma(tone) === note.pitch % 12);
      loop.melody.forEach((note, j) => {
        if (supported(note)) return;
        tensions++;
        const next = loop.melody[j + 1];
        assert.ok(next && supported(next) && Math.abs(next.pitch - note.pitch) <= 2, entry.id);
      });
    }
  }
  context.diagnostic(JSON.stringify({ ideas, sections, events, anchors, tensions, treatments: [...treatments] }));
  assert.ok(anchors && tensions && treatments.size === 6);
});
