import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SETTINGS } from "../src/music/constants";
import { generateLoop, rerollGeneratedLoopLayer } from "../src/music/generator";
import { applyGrooveToBeat, getRhythmicStepCount } from "../src/music/groove";
import { createRandomStream } from "../src/music/random";
import { createBaseSequencePattern, getSequenceWindows } from "../src/music/sequence";
import type { GeneratedLoop, LoopSettings, MusicalEvent, TimedNote } from "../src/music/types";

const EPSILON = 1e-8;

function closeTo(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < EPSILON, `${actual} should equal ${expected}`);
}

function performedNotes(loop: GeneratedLoop): TimedNote[] {
  return [...loop.chords.flatMap((chord) => chord.notes), ...loop.melody, ...loop.bass];
}

function assertMusicalEvents(loop: GeneratedLoop): void {
  const ids = new Set<string>();
  const events: MusicalEvent[] = [...performedNotes(loop), ...loop.drums];

  for (const event of events) {
    assert.ok(event.time >= 0 && event.time < loop.totalBeats);
    assert.ok(event.duration > 0);
    assert.ok(event.time + event.duration <= loop.totalBeats + EPSILON);
    assert.ok(event.velocity > 0 && event.velocity <= 1);
    assert.ok(!ids.has(event.id), `Duplicate event ID ${event.id}`);
    ids.add(event.id);
    closeTo(event.time, event.nominalTime! + event.grooveOffset! + event.expressiveOffset!);
    closeTo(event.grooveOffset!, applyGrooveToBeat(event.nominalTime!, loop.settings.sequence.groove) - event.nominalTime!);
  }

  for (const note of performedNotes(loop)) {
    assert.ok(Number.isInteger(note.pitch) && note.pitch >= 0 && note.pitch <= 127);
  }

  for (const notes of [loop.melody, loop.bass]) {
    for (let index = 1; index < notes.length; index += 1) {
      assert.ok(notes[index - 1].time + notes[index - 1].duration <= notes[index].time + EPSILON,
        `Unexpected overlap at beat ${notes[index].time}`);
    }
  }
}

test("seeded generation reproduces the same idea and independent underlying musical streams", () => {
  const settings: LoopSettings = {
    ...DEFAULT_SETTINGS,
    key: "Eb", scale: "Minor", mood: "Intense", section: "bridge",
    sequence: { ...DEFAULT_SETTINGS.sequence, groove: "swing", evolution: "developing" },
  };
  const first = generateLoop(settings, 732198);
  assert.deepEqual(generateLoop(settings, 732198), first);
  assert.notDeepEqual(generateLoop(settings, 123456).melody, first.melody);

  const bassOnly = generateLoop({ ...settings, layers: { chords: false, melody: false, bass: true, drums: false } }, 732198);
  // The pitches and nominal bass motif are independently seeded. Its
  // performance responds to the actual ensemble when drums are present.
  const bassMotif = (loop: GeneratedLoop) => loop.bass.map(({ id, pitch, nominalTime }) => ({ id, pitch, nominalTime }));
  assert.deepEqual(bassMotif(bassOnly), bassMotif(first));
  assert.deepEqual(bassOnly.chords, first.chords.map((chord) => ({ ...chord, notes: [] })));
  const drumsOnly = generateLoop({ ...settings, layers: { chords: false, melody: false, bass: false, drums: true } }, 732198);
  const drumAnchors = (loop: GeneratedLoop) => loop.drums.filter((hit) => hit.instrument !== "hihat"
    && Math.abs(hit.nominalTime! - Math.round(hit.nominalTime!)) < EPSILON)
    .map(({ instrument, nominalTime }) => ({ instrument, nominalTime }))
    .sort((a, b) => a.nominalTime! - b.nominalTime! || a.instrument.localeCompare(b.instrument));
  assert.deepEqual(drumAnchors(drumsOnly), drumAnchors(first));
  assert.deepEqual(drumsOnly, generateLoop(drumsOnly.settings, 732198));
  assert.equal(performedNotes(drumsOnly).length, 0);
});

test("seed 41 reproduces the engine 6 G-major swing hook and performance fixture", () => {
  const loop = generateLoop({
    ...DEFAULT_SETTINGS, key: "G", scale: "Major", length: 2, mood: "Calm", section: "verse",
    sequence: { ...DEFAULT_SETTINGS.sequence, patternLength: 8, density: "low", style: "legato", groove: "swing" },
  }, 41);
  assert.equal(loop.chords[0].root, "G");
  assert.equal(loop.chords[0].quality, "major");
  assert.equal(loop.generation?.engineVersion, "6.0.0");
  assert.equal(loop.chords[1].symbol, "Eb/G");
  assert.equal(loop.chords[0].bassNote, 43);
  assert.deepEqual(loop.chords[0].notes.filter((note) => note.time === loop.chords[0].time).map((note) => note.pitch), [55, 59, 62]);
  assert.deepEqual(loop.melody.slice(0, 4).map((note) => note.pitch), [74, 79, 79, 74]);
  assert.deepEqual(loop.bass.slice(0, 4).map((note) => note.pitch), [43, 43, 43, 43]);
  closeTo(loop.melody[0].nominalTime!, 0);
  closeTo(loop.melody[0].time, 0.029439120578385578);
  closeTo(loop.melody[0].duration, 0.6038942127549477);
  closeTo(loop.melody[0].velocity, 0.7572692858487553);
  closeTo(loop.melody[3].nominalTime!, 2.5);
  closeTo(loop.melody[3].grooveOffset!, 1 / 6);
  closeTo(loop.melody[3].time, 2.6960126345638806);
  closeTo(loop.melody[3].duration, 0.9206540321027856);
  closeTo(loop.melody[3].velocity, 0.6458092858487554);
  assert.deepEqual(loop.melody.filter((note) => note.nominalTime! >= 4).map((note) => note.nominalTime! - 4),
    loop.melody.filter((note) => note.nominalTime! < 4).map((note) => note.nominalTime));
  assert.deepEqual(loop.bass.map((note) => note.nominalTime), [0, 2, 4, 6]);
  assert.equal(loop.drums[2].instrument, "hihat");
  closeTo(loop.drums[2].nominalTime!, 0.5);
  closeTo(loop.drums[2].time, 0.6759391205783856);
  closeTo(loop.drums[2].duration, 0.1);
});

test("layer rerolls preserve unrelated content and use independent reproducible revisions", () => {
  const first = generateLoop(DEFAULT_SETTINGS, 819);
  const futureSettings: LoopSettings = { ...DEFAULT_SETTINGS, key: "F#", section: "chorus", length: 2 };
  const bass = rerollGeneratedLoopLayer(first, futureSettings, "bass");
  assert.deepEqual(bass, rerollGeneratedLoopLayer(first, futureSettings, "bass"));
  assert.deepEqual(bass.settings, first.settings);
  assert.equal(bass.totalBeats, first.totalBeats);
  assert.deepEqual(bass.chords, first.chords);
  assert.deepEqual(bass.melody, first.melody);
  assert.deepEqual(bass.drums, first.drums);
  assert.notDeepEqual(bass.bass.map((note) => note.pitch), first.bass.map((note) => note.pitch));

  const nextBass = rerollGeneratedLoopLayer(bass, futureSettings, "bass");
  assert.deepEqual(nextBass, rerollGeneratedLoopLayer(bass, futureSettings, "bass"));
  assert.equal(nextBass.generation?.layerRevisions.bass, 2);
  const drumsAfterBass = rerollGeneratedLoopLayer(bass, futureSettings, "drums");
  const drumsFirst = rerollGeneratedLoopLayer(first, futureSettings, "drums");
  const bassAfterDrums = rerollGeneratedLoopLayer(drumsFirst, futureSettings, "bass");
  // Each reroll is reproducible with its actual context and only changes its
  // requested layer. Different ordering can create a different performance.
  assert.deepEqual(drumsAfterBass, rerollGeneratedLoopLayer(bass, futureSettings, "drums"));
  assert.deepEqual(bassAfterDrums, rerollGeneratedLoopLayer(drumsFirst, futureSettings, "bass"));
  assert.deepEqual(drumsAfterBass.bass, bass.bass);
  assert.deepEqual(bassAfterDrums.drums, drumsFirst.drums);
  assert.deepEqual(drumsAfterBass.generation?.layerRevisions, bassAfterDrums.generation?.layerRevisions);
  assert.deepEqual(drumsAfterBass.chords, first.chords);
  assert.deepEqual(bassAfterDrums.melody, first.melody);

  const chords = rerollGeneratedLoopLayer(first, futureSettings, "chords");
  assert.deepEqual(chords.bass, first.bass);
  assert.deepEqual(chords.melody, first.melody);
  assert.deepEqual(chords.drums, first.drums);
});

test("bass regeneration follows intended harmony independently of chord voicing", () => {
  const loop = generateLoop({ ...DEFAULT_SETTINGS, key: "G", length: 2 }, 1938);
  const chord = loop.chords[0];
  const invertedG = {
    ...chord,
    root: "G", quality: "major", symbol: "G", tones: ["G", "B", "D"], bassNote: 43,
    notes: chord.notes.filter((note) => note.time === chord.time).map((note, index) => ({ ...note, note: ["D4", "G4", "B4"][index], pitch: [62, 67, 71][index] })),
  };
  loop.chords = [invertedG, ...loop.chords.slice(1)];
  const result = rerollGeneratedLoopLayer(loop, loop.settings, "bass");
  assert.equal(result.bass[0].pitch, 43);
  assert.deepEqual(result.chords[0], invertedG);

  loop.chords[0] = { ...invertedG, tones: ["D", "G", "B"] };
  assert.deepEqual(rerollGeneratedLoopLayer(loop, loop.settings, "bass").bass, result.bass);

  loop.chords[0] = { ...invertedG, bassNote: 38 };
  assert.equal(rerollGeneratedLoopLayer(loop, loop.settings, "bass").bass[0].pitch, 38);
});

test("chorus articulation and bridge anticipation retain the planned number of bars", () => {
  for (const length of [2, 4] as const) {
    const chorus = generateLoop({ ...DEFAULT_SETTINGS, length, section: "chorus" }, 73);
    assert.equal(chorus.chords.length, length);
    assert.equal(chorus.totalBeats, length * 4);
    for (const chord of chorus.chords) {
      assert.equal(chord.duration, 4);
      const attacks = [...new Set(chord.notes.map((note) => note.nominalTime))];
      assert.equal(attacks[0], chord.time);
      assert.ok(attacks.length >= 2 && attacks.every((time) => time! >= chord.time && time! < chord.time + chord.duration));
      assert.ok(chord.notes.every((note) => note.time + note.duration <= chord.time + chord.duration + EPSILON));
    }
    const bridge = generateLoop({ ...DEFAULT_SETTINGS, length, section: "bridge" }, 73);
    assert.equal(bridge.chords.length, length * 2 - 1);
    assert.equal(bridge.totalBeats, length * 4);
    assert.equal(bridge.chords.reduce((total, chord) => total + chord.duration, 0), length * 4);
    for (const [index, span] of bridge.chords.entries()) {
      if (index > 0) {
        const previous = bridge.chords[index - 1];
        closeTo(span.time, previous.time + previous.duration);
      }
    }
    assertMusicalEvents(chorus);
    assertMusicalEvents(bridge);
  }
});

test("trigger and hold define the available gate, and rest remains silent", () => {
  const windows = getSequenceWindows({ length: 8, steps: ["trigger", "hold", "rest", "hold", "trigger", "rest", "trigger", "hold"] });
  assert.deepEqual(windows.map(({ startBeat, durationBeats }) => [startBeat, durationBeats]), [[0, 1], [2, 0.5], [3, 1]]);

  const seed = 3921;
  const settings: LoopSettings = { ...DEFAULT_SETTINGS, sequence: { ...DEFAULT_SETTINGS.sequence, style: "legato", density: "low" } };
  const generated = generateLoop(settings, seed);
  const basePattern = createBaseSequencePattern("melody", settings.sequence, createRandomStream(seed, "melody"));
  const firstBarWindows = getSequenceWindows(basePattern);
  const notes = generated.melody.filter((note) => note.time < 4);
  assert.ok(basePattern.steps.includes("rest"));
  assert.equal(notes.length, firstBarWindows.length);
  firstBarWindows.forEach((window, index) => {
    closeTo(notes[index].nominalTime!, window.startBeat);
    assert.ok(notes[index].duration <= window.durationBeats + EPSILON);
    assert.ok(notes[index].time + notes[index].duration <= window.startBeat + window.durationBeats + EPSILON);
  });
});

test("swing and triplet timing is shared across pitched and drum events", () => {
  closeTo(applyGrooveToBeat(0.5, "swing"), 2 / 3);
  closeTo(applyGrooveToBeat(0.25, "swing"), 1 / 3);
  closeTo(applyGrooveToBeat(0.75, "swing"), 5 / 6);
  for (const groove of ["straight", "swing", "triplet"] as const) {
    for (const patternLength of [8, 16] as const) {
      const settings = { ...DEFAULT_SETTINGS, sequence: { ...DEFAULT_SETTINGS.sequence, patternLength, groove } };
      const loop = generateLoop(settings, 159263);
      const grid = getRhythmicStepCount(settings.sequence) / 4;
      for (const event of [...performedNotes(loop), ...loop.drums]) {
        closeTo(event.nominalTime! * grid, Math.round(event.nominalTime! * grid));
        closeTo(event.time - event.expressiveOffset!, applyGrooveToBeat(event.nominalTime!, groove));
      }
      assert.ok(loop.drums.some((event) => event.instrument === "hihat" && event.duration > 0 && event.duration <= 0.18));
      assert.ok(loop.drums.some((event) => Math.abs(event.expressiveOffset!) > EPSILON));
      assertMusicalEvents(loop);
    }
  }
});

test("representative seeded configurations preserve section bounds and monophonic bass", () => {
  const sections = ["intro", "verse", "chorus", "bridge", "outro"] as const;
  const styles = ["straight", "syncopated", "flowing", "arp-like", "staccato", "legato", "pulsing"] as const;
  const moods = ["Balanced", "Dark", "Bright", "Sparse", "Intense", "Calm"] as const;
  const evolutions = ["static", "subtle variation", "developing", "call & response"] as const;
  const keys = ["C", "C#", "Eb", "F#", "A", "Bb"] as const;
  let seed = 9276;
  for (const section of sections) {
    for (const length of [2, 4] as const) {
      for (const groove of ["straight", "swing", "triplet"] as const) {
        for (const style of styles) {
          const settings: LoopSettings = {
            ...DEFAULT_SETTINGS,
            section, length,
            key: keys[seed % keys.length],
            scale: seed % 2 === 0 ? "Major" : "Minor",
            mood: moods[seed % moods.length],
            sequence: { ...DEFAULT_SETTINGS.sequence, groove, style, evolution: evolutions[seed % evolutions.length], patternLength: seed % 2 === 0 ? 8 : 16 },
          };
          const loop = generateLoop(settings, seed++);
          assertMusicalEvents(loop);
        }
      }
    }
  }
});
