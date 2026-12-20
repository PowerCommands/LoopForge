import assert from "node:assert/strict";
import { test } from "node:test";
import { Midi } from "@tonejs/midi";
import { Note } from "tonal";
import { createLoopMidi } from "../src/midi/exportMidi";
import { DEFAULT_SETTINGS, KEY_OPTIONS, SECTION_OPTIONS, SEQUENCE_DENSITY_OPTIONS, SEQUENCE_GROOVE_OPTIONS, SEQUENCE_REGISTER_OPTIONS, SEQUENCE_STYLE_OPTIONS } from "../src/music/constants";
import { generateLoop, rerollGeneratedLoopLayer } from "../src/music/generator";
import { createLoopHistory, loopHistoryReducer } from "../src/music/loopHistory";
import { parseMusicalDocument } from "../src/music/musicalDocument";
import { getPerformanceEvents } from "../src/music/performance";
import { varyLoop } from "../src/music/variation";
import type { ChordEvent, GeneratedLoop, LayerToggles, LoopSettings, TimedNote, VariationStrength } from "../src/music/types";

const layers = ["chords", "melody", "bass", "drums"] as const;
const strengths: VariationStrength[] = ["subtle", "moderate", "strong"];
const none = { chords: false, melody: false, bass: false, drums: false };
const all = { chords: true, melody: true, bass: true, drums: true };
const moods = ["Balanced", "Dark", "Bright", "Sparse", "Intense", "Calm"] as const;

function fixture(index: number, key: string, scale: LoopSettings["scale"], mood: LoopSettings["mood"]) {
  return generateLoop({
    ...DEFAULT_SETTINGS, key, scale, mood, tempo: [60, 110, 180][index % 3],
    length: index % 2 === 0 ? 2 : 4,
    section: SECTION_OPTIONS[index % SECTION_OPTIONS.length],
    sequence: {
      ...DEFAULT_SETTINGS.sequence,
      patternLength: index % 2 ? 8 : 16,
      density: SEQUENCE_DENSITY_OPTIONS[Math.floor(index / 2) % 3],
      register: SEQUENCE_REGISTER_OPTIONS[index % 4],
      groove: SEQUENCE_GROOVE_OPTIONS[index % 3],
      style: SEQUENCE_STYLE_OPTIONS[index % SEQUENCE_STYLE_OPTIONS.length],
    },
  }, 19001 + index);
}

function chordAt(loop: GeneratedLoop, time: number): ChordEvent | undefined {
  return loop.chords.findLast((chord) => chord.time <= time) ?? loop.chords[0];
}

function chordTone(chord: ChordEvent, pitch: number) {
  return chord.tones.some((tone) => Note.chroma(tone) === pitch % 12);
}

function validateEvents(loop: GeneratedLoop) {
  const events = getPerformanceEvents(loop);
  for (const event of events) {
    assert.ok(Number.isInteger(event.pitch) && event.pitch >= 0 && event.pitch <= 127);
    assert.ok(event.time >= 0 && event.duration > 0 && event.time + event.duration <= loop.totalBeats + 1e-8,
      `${event.layer} ${event.time} + ${event.duration} exceeds ${loop.totalBeats}`);
    assert.ok(event.velocity >= 0 && event.velocity <= 1);
  }
  const bass = [...loop.bass].sort((a, b) => a.time - b.time);
  bass.slice(1).forEach((note, i) => assert.ok(bass[i].time + bass[i].duration <= note.time + 1e-8, "Overlapping bass"));
  for (const note of [...loop.chords.flatMap((chord) => chord.notes), ...loop.melody, ...loop.bass, ...loop.drums]) {
    if (note.nominalTime !== undefined && note.grooveOffset !== undefined && note.expressiveOffset !== undefined) {
      assert.ok(Math.abs(note.time - note.nominalTime - note.grooveOffset - note.expressiveOffset) < 1e-8,
        "Stored timing provenance must reconstruct the performed onset");
    }
  }
  assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(loop))), loop);
}

function assertPreserved(source: GeneratedLoop, varied: GeneratedLoop, kept: LayerToggles) {
  for (const layer of layers) if (kept[layer]) assert.deepEqual(varied[layer], source[layer], `${layer} changed while kept`);
  assert.deepEqual(varied.settings, source.settings);
  assert.equal(varied.totalBeats, source.totalBeats);
}

function retainedMatch(before: TimedNote[], after: TimedNote[]) {
  const byId = new Map(after.map((note) => [note.id, note]));
  return before.flatMap((note) => {
    const match = byId.get(note.id);
    return match ? [{ before: note, after: match }] : [];
  });
}

// Measure actual melodic intervals and inter-onset relationships, independent
// of velocity, note counts, or harmony's pitch-class validity.
function similarity(source: GeneratedLoop, varied: GeneratedLoop) {
  const retained = retainedMatch(source.melody, varied.melody);
  const corresponding = new Map(retained.map(({ before, after }) => [before.id, after]));
  let intervals = 0, contour = 0, intervalMatch = 0, rhythmMatch = 0;
  source.melody.slice(1).forEach((note, index) => {
    const previous = source.melody[index];
    const a = corresponding.get(previous.id), b = corresponding.get(note.id);
    if (!a || !b) return;
    intervals++;
    const original = note.pitch - previous.pitch, developed = b.pitch - a.pitch;
    if (Math.sign(original) === Math.sign(developed)) contour++;
    if (Math.abs(original - developed) <= 2) intervalMatch++;
    if (Math.abs((note.time - previous.time) - (b.time - a.time)) <= 1 / 12) rhythmMatch++;
  });
  const roots = source.chords.filter((chord, index) => varied.chords[index]?.root === chord.root).length;
  const exact = retained.filter(({ before, after }) => before.pitch === after.pitch && before.time === after.time &&
    before.duration === after.duration && before.velocity === after.velocity).length;
  const changedRhythm = retained.filter(({ before, after }) => Math.abs(before.time - after.time) > 1e-8).length;
  const changedNominalRhythm = retained.filter(({ before, after }) =>
    Math.abs((before.nominalTime ?? before.time) - (after.nominalTime ?? after.time)) > 1e-8).length;
  return { retained: retained.length, intervals, contour, intervalMatch, rhythmMatch, roots, exact, changedRhythm, changedNominalRhythm };
}

test("Keep preserves the complete performed layers for all combinations and all strengths", () => {
  for (const [index, original] of [fixture(1, "Eb", "Minor", "Dark"), fixture(4, "G", "Major", "Calm")].entries()) {
    const unchanged = structuredClone(original);
    for (let mask = 0; mask < 16; mask++) {
      const keep = Object.fromEntries(layers.map((layer, bit) => [layer, Boolean(mask & (1 << bit))])) as unknown as LayerToggles;
      for (const strength of strengths) {
        const varied = varyLoop(original, strength, keep, 330 + index);
        assertPreserved(original, varied, keep);
        validateEvents(varied);
        assert.deepEqual(varied, varyLoop(original, strength, keep, 330 + index));
        if (mask === 15) assert.deepEqual(varied, original);
      }
    }
    assert.deepEqual(original, unchanged, "Variation mutated its input");
  }
});

test("variation strengths preserve and develop musical relationships across supported settings", (t) => {
  const totals = Object.fromEntries(strengths.map((strength) => [strength, {
    notes: 0, retained: 0, intervals: 0, contour: 0, intervalMatch: 0, rhythmMatch: 0,
    roots: 0, spans: 0, exact: 0, changedRhythm: 0, changedNominalRhythm: 0, anchorNotes: 0, chordAnchors: 0,
    bassAnchors: 0, bassIntent: 0, melodyClear: 0, bassClear: 0, melodyCount: 0, bassCount: 0,
    tensions: 0, resolutions: 0, changed: 0, responses: 0, responseIntervals: 0, responseContour: 0,
    responseRhythm: 0,
  }])) as Record<VariationStrength, Record<string, number>>;
  let index = 0;
  for (const key of KEY_OPTIONS) for (const scale of ["Major", "Minor"] as const) for (const mood of moods) {
    const source = fixture(index, key, scale, mood);
    const variants = strengths.map((strength) => varyLoop(source, strength, none, 42001 + index));
    for (const [i, loop] of variants.entries()) {
      const strength = strengths[i], stats = totals[strength];
      assertPreserved(source, loop, none);
      validateEvents(loop);
      stats.notes += source.melody.length;
      stats.spans += source.chords.length;
      for (const [name, value] of Object.entries(similarity(source, loop))) stats[name] += value;
      if (layers.some((layer) => JSON.stringify(source[layer]) !== JSON.stringify(loop[layer]))) stats.changed++;
      if (strength === "strong") {
        for (let bar = 1; bar < source.settings.length; bar += 2) {
          const call = source.melody.filter((note) => Math.floor(note.time / 4) === bar - 1);
          const response = loop.melody.filter((note) => Math.floor(note.time / 4) === bar);
          if (call.length < 2 || response.length !== call.length || response.some((note) => !note.id.includes(":response:"))) continue;
          stats.responses++;
          const scale = ((response.at(-1)!.nominalTime ?? response.at(-1)!.time) - (response[0].nominalTime ?? response[0].time)) /
            ((call.at(-1)!.nominalTime ?? call.at(-1)!.time) - (call[0].nominalTime ?? call[0].time));
          for (let j = 1; j < call.length; j++) {
            stats.responseIntervals++;
            if (Math.sign(call[j].pitch - call[j - 1].pitch) === Math.sign(response[j].pitch - response[j - 1].pitch)) stats.responseContour++;
            const callInterval = (call[j].nominalTime ?? call[j].time) - (call[j - 1].nominalTime ?? call[j - 1].time);
            const responseInterval = (response[j].nominalTime ?? response[j].time) - (response[j - 1].nominalTime ?? response[j - 1].time);
            if (Math.abs(callInterval * scale - responseInterval) < 1 / 12) stats.responseRhythm++;
          }
        }
      }
      for (const [noteIndex, note] of loop.melody.entries()) {
        const chord = chordAt(loop, note.time)!;
        const voices = chord.notes.map((voice) => voice.pitch);
        stats.melodyCount++;
        if (note.pitch > Math.max(...voices)) stats.melodyClear++;
        if (Math.abs((note.nominalTime ?? note.time) % 2) < 1e-8) {
          stats.anchorNotes++;
          if (chordTone(chord, note.pitch)) stats.chordAnchors++;
        }
        const next = loop.melody[noteIndex + 1];
        if (next && !chordTone(chord, note.pitch)) {
          stats.tensions++;
          if (Math.abs(next.pitch - note.pitch) <= 2 && chordTone(chordAt(loop, next.time)!, next.pitch)) stats.resolutions++;
        }
      }
      let previous: ChordEvent | undefined;
      for (const note of loop.bass) {
        const chord = chordAt(loop, note.time)!;
        stats.bassCount++;
        if (note.pitch < Math.min(...chord.notes.map((voice) => voice.pitch))) stats.bassClear++;
        if (chord !== previous) {
          stats.bassAnchors++;
          if (note.pitch % 12 === chord.bassNote % 12) stats.bassIntent++;
        }
        previous = chord;
      }
    }
    assert.notDeepEqual(getPerformanceEvents(variants[0]), getPerformanceEvents(variants[1]));
    assert.notDeepEqual(getPerformanceEvents(variants[1]), getPerformanceEvents(variants[2]));
    const subtleIntent = variants[0].chords.map(({ root, tones, time }) => ({ root, tones, time }));
    assert.deepEqual(subtleIntent, source.chords.map(({ root, tones, time }) => ({ root, tones, time })));
    index++;
  }
  for (const strength of strengths) {
    const s = totals[strength];
    t.diagnostic(`${strength}: ${s.changed}/${index} changed; motif notes retained ${s.retained}/${s.notes}; contour ${s.contour}/${s.intervals}; interval similarity ${s.intervalMatch}/${s.intervals}; rhythm similarity ${s.rhythmMatch}/${s.intervals}; roots ${s.roots}/${s.spans}; exact melody events ${s.exact}/${s.notes}; shifted onsets ${s.changedRhythm}; structural melody ${s.chordAnchors}/${s.anchorNotes}; stepwise tension resolutions ${s.resolutions}/${s.tensions}; bass anchors ${s.bassIntent}/${s.bassAnchors}; register clearance melody ${s.melodyClear}/${s.melodyCount}, bass ${s.bassClear}/${s.bassCount}`);
    assert.ok(s.changed >= index * 0.95);
    assert.ok(s.retained / s.notes > 0.35, "Preserve a substantial part of the original motif");
    assert.ok(s.contour / s.intervals > 0.65, "Preserve relative melodic contour");
    assert.ok(s.intervalMatch / s.intervals > 0.65, "Preserve interval relationships");
    assert.ok(s.roots / s.spans >= 0.5, "Preserve harmonic identity");
    assert.ok(s.chordAnchors / s.anchorNotes > 0.8, "Structural melody must fit harmony");
    assert.ok(s.resolutions / s.tensions > 0.9, "Resolve melodic tensions stepwise");
    assert.ok(s.bassIntent / s.bassAnchors > 0.9, "Bass must support the intended harmony");
    assert.ok(s.melodyClear / s.melodyCount > 0.8 && s.bassClear / s.bassCount > 0.9, "Keep the layers in usable registers");
  }
  assert.ok(totals.subtle.retained > totals.strong.retained);
  assert.ok(totals.subtle.roots >= totals.strong.roots);
  // Subtle preserves nominal melodic rhythm while allowing expressive
  // placement around the shared pulse. Moderate develops actual rhythm.
  assert.ok(totals.moderate.changedNominalRhythm > 0 && totals.subtle.changedNominalRhythm === 0);
  assert.ok(totals.subtle.rhythmMatch / totals.subtle.intervals > 0.95);
  const strong = totals.strong;
  assert.ok(strong.responses > index / 2 && strong.responseRhythm / strong.responseIntervals > 0.85);
  assert.ok(strong.responseContour / strong.responseIntervals > 0.55);
  t.diagnostic(`Strong call/response: ${strong.responses} transformed phrases; relative contour ${strong.responseContour}/${strong.responseIntervals}; scaled rhythmic intervals ${strong.responseRhythm}/${strong.responseIntervals}`);
});

test("harmonic development respects actual kept melody and bass notes across difficult lock combinations", (t) => {
  let alternatives = 0, checkedTones = 0, preservedBass = 0;
  for (let index = 0; index < 36; index++) {
    const source = fixture(index, KEY_OPTIONS[index % 12], index % 2 ? "Minor" : "Major", moods[Math.floor(index / 2) % 6]);
    for (const keep of [{ ...none, melody: true }, { ...none, bass: true }, { ...none, melody: true, bass: true, drums: true }]) {
      const varied = varyLoop(source, "strong", keep, 9910 + index);
      assertPreserved(source, varied, keep);
      for (const [i, before] of source.chords.entries()) {
        const after = varied.chords[i];
        if (before.root === after.root && before.tones.join() === after.tones.join() && before.bassNote === after.bassNote) continue;
        alternatives++;
        for (const layer of ["melody", "bass"] as const) if (keep[layer]) {
          const notes = source[layer].filter((note) => note.time < before.time + before.duration - 1e-8 &&
            note.time + note.duration > before.time + 1e-8);
          for (const note of notes) if (chordTone(before, note.pitch)) {
            checkedTones++;
            assert.ok(chordTone(after, note.pitch), `Changed harmony conflicts with a kept ${layer} chord tone`);
          }
          if (layer === "bass") {
            const first = notes.find((note) => note.time >= before.time);
            if (first) {
              preservedBass++;
              assert.equal(after.bassNote % 12, first.pitch % 12, "Harmonic alternative should respect the kept bass anchor");
            }
          }
        }
      }
    }
  }
  assert.ok(alternatives > 0 && checkedTones > 0 && preservedBass > 0);
  t.diagnostic(`${alternatives} changed spans constrained by preserved melody and/or bass; ${checkedTones} retained consonant notes, ${preservedBass} retained bass anchors`);
});

test("variation uses actual parent content for lineage and survives editing, serialization and history", () => {
  const original = fixture(10, "D", "Major", "Balanced");
  const keep = { ...none, melody: true, drums: true };
  const first = varyLoop(original, "strong", keep, 999);
  const lineage = first.generation?.variation;
  assert.ok(lineage);
  assert.equal(lineage.parentLoopId, original.id);
  assert.equal(lineage.seed, 999);
  assert.equal(lineage.strength, "strong");
  assert.deepEqual(lineage.preservedLayers, keep);
  assert.ok(lineage.parentRevisionId && lineage.motifId && lineage.engineVersion);
  const roundTrip = parseMusicalDocument(JSON.parse(JSON.stringify(original)));
  assert.deepEqual(varyLoop(roundTrip, "strong", keep, 999), first);
  const edited = structuredClone(original);
  edited.melody[0].velocity *= 0.9;
  const editedVariation = varyLoop(edited, "strong", keep, 999);
  assert.notEqual(editedVariation.generation?.variation?.parentRevisionId, lineage.parentRevisionId);
  assert.notEqual(editedVariation.id, first.id);
  assert.deepEqual(editedVariation.melody, edited.melody);

  const second = varyLoop(first, "moderate", keep, 1000);
  assert.equal(second.generation?.variation?.parentLoopId, first.id);
  assert.deepEqual(rerollGeneratedLoopLayer(first, first.settings, "bass").generation?.variation, lineage);
  const initial = createLoopHistory(original, original, "original-library-entry");
  const one = loopHistoryReducer(initial, { type: "edit", loop: first });
  const two = loopHistoryReducer(one, { type: "edit", loop: second });
  assert.deepEqual(two.savedLoop, original);
  const undone = loopHistoryReducer(two, { type: "undo" });
  assert.deepEqual(undone.loop, first);
  assert.deepEqual(loopHistoryReducer(undone, { type: "undo" }).loop, original);
  assert.deepEqual(loopHistoryReducer(undone, { type: "redo" }).loop, second);
});

test("repeated development preserves the locked foundation, event validity and usable density", () => {
  for (let index = 0; index < 12; index++) {
    const original = fixture(index, KEY_OPTIONS[index], index % 2 ? "Major" : "Minor", moods[index % 6]);
    const keep = { ...none, chords: index % 3 === 0, melody: index % 3 === 1, bass: index % 3 === 2, drums: true };
    let loop = original;
    for (let revision = 0; revision < 12; revision++) {
      loop = varyLoop(loop, strengths[revision % 3], keep, 7100 + revision);
      validateEvents(loop);
      assertPreserved(original, loop, keep);
      for (const layer of ["melody", "bass", "drums"] as const) {
        assert.ok(loop[layer].length > 0 && loop[layer].length <= original[layer].length * 3, `${layer} density drifted`);
      }
    }
  }
});

test("successive strong interpretations keep a stable call and avoid progressive thinning", () => {
  for (let index = 0; index < 12; index++) {
    const original = fixture(index, KEY_OPTIONS[index], index % 2 ? "Minor" : "Major", moods[index % 6]);
    const keep = { ...none, chords: true };
    let loop = original;
    let developed: GeneratedLoop | undefined;
    for (let revision = 0; revision < 16; revision++) {
      loop = varyLoop(loop, "strong", keep, 90004 + revision);
      validateEvents(loop);
      const call = (idea: GeneratedLoop) => idea.melody.filter((note) => Math.floor(note.time / 4) % 2 === 0);
      if (!developed) developed = loop;
      assert.deepEqual(call(loop), call(developed), "A repeated answer should preserve its call");
      assert.ok(loop.bass.length >= Math.max(1, original.bass.length * 0.5));
      assert.ok(loop.drums.length >= Math.max(1, original.drums.length * 0.5));
      assert.ok(loop.melody.length <= original.melody.length * 2.5);
    }
  }
});

test("legacy and manually edited notes keep their exact events, and empty layers stay empty", () => {
  const legacy = parseMusicalDocument({
    id: "legacy-variation", totalBeats: 8, settings: { ...DEFAULT_SETTINGS, length: 2 },
    chords: [{ symbol: "I (C-E-G)", root: "C2", notes: ["C4", "E4", "G4"], bar: 0, time: 0, duration: 4 }],
    melody: [{ note: "C#5", time: 2 / 3 + 0.01, duration: 0.333, velocity: 0.643 }],
    bass: [{ note: "G2", time: 7.9, duration: 0.5, velocity: 0.77 }],
  });
  const keep = { ...none, melody: true, bass: true };
  const result = varyLoop(legacy, "strong", keep, 88);
  assertPreserved(legacy, result, keep);
  assert.deepEqual(result.drums, []);
  assert.deepEqual(parseMusicalDocument(result), result);
  const onlyDrums = generateLoop({ ...DEFAULT_SETTINGS, layers: { ...none, drums: true } }, 821);
  const drums = varyLoop(onlyDrums, "strong", none, 822);
  assert.deepEqual(drums.melody, []);
  assert.deepEqual(drums.bass, []);
  assert.ok(drums.chords.every((chord) => chord.notes.length === 0));
  validateEvents(drums);
  assert.deepEqual(varyLoop(onlyDrums, "strong", { ...none, drums: true }, 823), onlyDrums);
});

test("MIDI serializes the varied performance including preserved events with original timing and velocity", () => {
  const source = fixture(11, "Eb", "Minor", "Calm");
  const variation = varyLoop(source, "moderate", { ...none, chords: true, drums: true }, 96);
  const performance = getPerformanceEvents(variation);
  const midi = new Midi(createLoopMidi(variation).toArray());
  assert.equal(midi.tracks.flatMap((track) => track.notes).length, performance.length);
  const expected = performance.map(({ pitch, time, duration, velocity }) => ({
    pitch, ticks: Math.round(time * midi.header.ppq),
    duration: Math.max(1, Math.round((time + duration) * midi.header.ppq) - Math.round(time * midi.header.ppq)),
    velocity: Math.floor(velocity * 127 + 1e-7),
  }));
  for (const note of midi.tracks.flatMap((track) => track.notes)) {
    const index = expected.findIndex((event) => event.pitch === note.midi && event.ticks === note.ticks &&
      event.duration === note.durationTicks && Math.abs(event.velocity - note.velocity * 127) <= 1.01);
    assert.ok(index >= 0, `Unexpected MIDI event ${note.midi} at ${note.ticks}`);
    expected.splice(index, 1);
  }
  assert.equal(expected.length, 0);
});
