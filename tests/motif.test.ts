import assert from "node:assert/strict";
import { test } from "node:test";
import { Note } from "tonal";
import {
  DEFAULT_SETTINGS, KEY_OPTIONS, SECTION_OPTIONS, SEQUENCE_DENSITY_OPTIONS,
  SEQUENCE_EVOLUTION_OPTIONS, SEQUENCE_GROOVE_OPTIONS, SEQUENCE_REGISTER_OPTIONS,
  SEQUENCE_STYLE_OPTIONS,
} from "../src/music/constants";
import { transposeGeneratedLoop } from "../src/music/editor";
import { generateLoop, rerollGeneratedLoopLayer } from "../src/music/generator";
import { createHookPlan } from "../src/music/hook";
import { createRandomStream } from "../src/music/random";
import { describeMusicalIdentity } from "../src/music/motif";
import { parseMusicalDocument } from "../src/music/musicalDocument";
import { varyLoop } from "../src/music/variation";
import type { GeneratedLoop, LayerToggles, LoopSettings, MusicalEvent, TimedNote } from "../src/music/types";

const moods = ["Balanced", "Dark", "Bright", "Sparse", "Intense", "Calm"] as const;
const strengths = ["subtle", "moderate", "strong"] as const;
const pitchedLayers = ["melody", "bass"] as const;
const layers = ["chords", "melody", "bass", "drums"] as const;
const none: LayerToggles = { chords: false, melody: false, bass: false, drums: false };
const EPSILON = 1e-8;

function settingsMatrix(): LoopSettings[] {
  const result: LoopSettings[] = [];
  for (const [k, key] of KEY_OPTIONS.entries()) {
    for (const [s, scale] of (["Major", "Minor"] as const).entries()) {
      for (const [m, mood] of moods.entries()) {
        const index = result.length;
        result.push({
          ...DEFAULT_SETTINGS, key, scale, mood,
          tempo: [60, 110, 180][(k + s + m) % 3], length: (k + s + m) % 2 ? 2 : 4,
          section: SECTION_OPTIONS[index % SECTION_OPTIONS.length],
          sequence: {
            ...DEFAULT_SETTINGS.sequence,
            patternLength: (k + s) % 2 ? 8 : 16,
            groove: SEQUENCE_GROOVE_OPTIONS[(k + 2 * s + m) % 3],
            density: SEQUENCE_DENSITY_OPTIONS[(k + s + Math.floor(m / 2)) % 3],
            variation: ["low", "medium", "high"][(k + m) % 3] as LoopSettings["sequence"]["variation"],
            evolution: SEQUENCE_EVOLUTION_OPTIONS[(k + m) % 4],
            register: SEQUENCE_REGISTER_OPTIONS[(k + s + m) % 4],
            style: SEQUENCE_STYLE_OPTIONS[index % SEQUENCE_STYLE_OPTIONS.length],
          },
        });
      }
    }
  }
  return result;
}

function nominal(event: MusicalEvent): number {
  return event.nominalTime ?? event.time;
}

function phrase(notes: TimedNote[], bar: number): TimedNote[] {
  return notes.filter((note) => nominal(note) >= bar * 4 - EPSILON && nominal(note) < (bar + 1) * 4 - EPSILON);
}

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function fraction(numerator: number, denominator: number): number {
  return denominator ? Number((numerator / denominator).toFixed(3)) : 0;
}

// Compare short gestures by relative, nominal inter-onset intervals and pitch
// movement. Physical time, register, and octave-wide transposition do not
// change the result; each bar retains its own harmonic/performance context.
function compareGesture(a: TimedNote[], b: TimedNote[]) {
  const length = Math.min(4, a.length, b.length);
  let rhythm = 0, intervals = 0, contour = 0, combined = 0, accents = 0;
  const comparisons = Math.max(0, length - 1);
  for (let i = 1; i < length; i++) {
    const pitchA = a[i].pitch - a[i - 1].pitch;
    const pitchB = b[i].pitch - b[i - 1].pitch;
    const rhythmicMatch = Math.abs(nominal(a[i]) - nominal(a[i - 1]) - nominal(b[i]) + nominal(b[i - 1])) < 1 / 12;
    const intervalMatch = Math.abs(pitchA - pitchB) <= 2;
    if (rhythmicMatch) rhythm++;
    if (intervalMatch) intervals++;
    if (Math.sign(pitchA) === Math.sign(pitchB)) contour++;
    if (intervalMatch && rhythmicMatch) combined++;
    if (Math.sign(a[i].velocity - a[i - 1].velocity) === Math.sign(b[i].velocity - b[i - 1].velocity)) accents++;
  }
  return { comparisons, rhythm, intervals, contour, combined, accents };
}

function phraseSignature(notes: TimedNote[]): string {
  return JSON.stringify(notes.map((note) => [Math.round((nominal(note) - nominal(notes[0])) * 96), note.pitch - notes[0].pitch]));
}

function recurrence(ideas: GeneratedLoop[]) {
  const result = Object.fromEntries(pitchedLayers.map((layer) => {
    let comparisons = 0, rhythm = 0, intervals = 0, contour = 0, combined = 0, accents = 0;
    let recurring = 0, comparable = 0, contrasting = 0;
    for (const idea of ideas) {
      const opening = phrase(idea[layer], 0);
      if (opening.length < 2) continue;
      let best = 0;
      for (let bar = 1; bar < idea.settings.length; bar++) {
        const answer = phrase(idea[layer], bar);
        const match = compareGesture(opening, answer);
        comparisons += match.comparisons;
        rhythm += match.rhythm;
        intervals += match.intervals;
        contour += match.contour;
        combined += match.combined;
        accents += match.accents;
        if (match.comparisons) best = Math.max(best, match.combined / match.comparisons);
      }
      comparable++;
      if (best >= 2 / 3) recurring++;
      const ending = phrase(idea[layer], idea.settings.length - 1);
      if (best >= 2 / 3 && phraseSignature(ending) !== phraseSignature(opening)) contrasting++;
    }
    return [layer, {
      intervalSimilarity: fraction(intervals, comparisons), contour: fraction(contour, comparisons),
      rhythm: fraction(rhythm, comparisons), jointPitchRhythm: fraction(combined, comparisons),
      accentDirection: fraction(accents, comparisons), recurring: `${recurring}/${comparable}`, contrasting,
    }];
  }));
  return result;
}

function compareIdeas(before: GeneratedLoop[], after: GeneratedLoop[]) {
  return Object.fromEntries(pitchedLayers.map((layer) => {
    let originalCount = 0, retained = 0, pitch = 0, timing = 0, accent = 0;
    let pairs = 0, intervals = 0, contour = 0, rhythm = 0;
    for (const [i, source] of before.entries()) {
      const changed = after[i];
      const byId = new Map(changed[layer].map((note) => [note.id, note]));
      for (const [index, note] of source[layer].entries()) {
        originalCount++;
        const replacement = byId.get(note.id);
        if (!replacement) continue;
        retained++;
        if (note.pitch === replacement.pitch) pitch++;
        if (Math.abs(nominal(note) - nominal(replacement)) < EPSILON) timing++;
        const previous = source[layer][index - 1];
        const match = previous && byId.get(previous.id);
        if (!match) continue;
        pairs++;
        const a = note.pitch - previous.pitch, b = replacement.pitch - match.pitch;
        if (a === b) intervals++;
        if (Math.sign(a) === Math.sign(b)) contour++;
        if (Math.abs(nominal(note) - nominal(previous) - nominal(replacement) + nominal(match)) < EPSILON) rhythm++;
        if (Math.sign(note.velocity - previous.velocity) === Math.sign(replacement.velocity - match.velocity)) accent++;
      }
    }
    return [layer, {
      noteRetention: fraction(retained, originalCount), exactPitch: fraction(pitch, originalCount),
      structuralDistance: fraction(2 * originalCount - pitch - timing, 2 * originalCount),
      nominalTiming: fraction(timing, originalCount), intervalIdentity: fraction(intervals, pairs),
      contour: fraction(contour, pairs), rhythmicIdentity: fraction(rhythm, pairs), accentDirection: fraction(accent, pairs),
    }];
  }));
}

function assertSamePitchedStructure(source: GeneratedLoop, varied: GeneratedLoop): void {
  for (const layer of pitchedLayers) {
    const structure = (loop: GeneratedLoop) => loop[layer].map((note) => [note.id, note.pitch, nominal(note)]);
    assert.deepEqual(structure(varied), structure(source), `Subtle must preserve ${layer} pitch and nominal attacks`);
  }
  assert.equal(describeMusicalIdentity(varied).motifId, describeMusicalIdentity(source).motifId);
}

function openingSignature(loop: GeneratedLoop): string {
  return JSON.stringify(pitchedLayers.map((layer) => {
    const notes = phrase(loop[layer], 0);
    return notes.map((note, i) => [Math.round(nominal(note) * 24), i ? note.pitch - notes[i - 1].pitch : 0]);
  }));
}

function rhythmicRecurrence(ideas: GeneratedLoop[]) {
  const overlaps = (a: Set<string>, b: Set<string>) => {
    const union = new Set([...a, ...b]);
    return union.size ? [...a].filter((attack) => b.has(attack)).length / union.size : 0;
  };
  const drums: number[] = [], chords: number[] = [];
  for (const idea of ideas) {
    const keys = (bar: number, events: MusicalEvent[], classify: (event: MusicalEvent) => string) => new Set(events
      .filter((event) => Math.floor((nominal(event) + EPSILON) / 4) === bar)
      .map((event) => `${classify(event)}:${Math.round((nominal(event) - bar * 4) * 96)}`));
    const voices = idea.chords.flatMap((chord) => chord.notes);
    const drumKeys = (bar: number) => keys(bar, idea.drums, (event) => (event as GeneratedLoop["drums"][number]).instrument);
    const chordKeys = (bar: number) => keys(bar, voices, () => "chord");
    for (let bar = 1; bar < idea.settings.length; bar++) {
      drums.push(overlaps(drumKeys(0), drumKeys(bar)));
      chords.push(overlaps(chordKeys(0), chordKeys(bar)));
    }
  }
  return { drumAttackOverlap: Number(mean(drums).toFixed(3)), chordAttackOverlap: Number(mean(chords).toFixed(3)) };
}

function ensemble(ideas: GeneratedLoop[]) {
  let bassAttacks = 0, pairedBass = 0, simultaneous = 0, melodicAttacks = 0;
  let strongBass = 0, strongMelody = 0, bassAnchor = 0, correctBassAnchor = 0;
  let melodyTensions = 0, resolvedTensions = 0;
  for (const idea of ideas) {
    if (idea.bass.length > idea.melody.length * 1.3) strongBass++;
    if (idea.melody.length > idea.bass.length * 1.3) strongMelody++;
    const kick = idea.drums.filter((hit) => hit.instrument === "kick");
    const threshold = 0.025 * idea.settings.tempo / 60;
    const chordAt = (time: number) => idea.chords.findLast((span) => span.time <= time) ?? idea.chords[0];
    let previousChord: GeneratedLoop["chords"][number] | undefined;
    for (const note of idea.bass) {
      bassAttacks++;
      if (kick.some((hit) => Math.abs(note.time - hit.time) <= threshold)) pairedBass++;
      const chord = chordAt(note.time);
      if (chord !== previousChord) {
        bassAnchor++;
        if (note.pitch % 12 === chord.bassNote % 12) correctBassAnchor++;
      }
      previousChord = chord;
    }
    for (const [i, note] of idea.melody.entries()) {
      melodicAttacks++;
      if (idea.bass.some((bass) => Math.abs(nominal(note) - nominal(bass)) < EPSILON)) simultaneous++;
      const chordTone = (pitch: number, time: number) => chordAt(time).tones.some((tone) => Note.chroma(tone) === pitch % 12);
      if (!chordTone(note.pitch, note.time)) {
        melodyTensions++;
        const next = idea.melody[i + 1];
        if (next && Math.abs(next.pitch - note.pitch) <= 2 && chordTone(next.pitch, next.time)) resolvedTensions++;
      }
    }
  }
  return {
    bassWithKick: fraction(pairedBass, bassAttacks), coincidentPitchedAttacks: fraction(simultaneous, melodicAttacks),
    bassDenser: strongBass, melodyDenser: strongMelody, bassAnchors: `${correctBassAnchor}/${bassAnchor}`,
    resolvedMelodyTensions: `${resolvedTensions}/${melodyTensions}`,
    meanMelodyNotesPerBar: Number(mean(ideas.map((idea) => idea.melody.length / idea.settings.length)).toFixed(2)),
    meanBassNotesPerBar: Number(mean(ideas.map((idea) => idea.bass.length / idea.settings.length)).toFixed(2)),
  };
}

test("motif matrix reports recurrence, identity, diversity and musical interaction", (t) => {
  const settings = settingsMatrix();
  const sources = settings.map((item, index) => generateLoop(item, 60260 + index));
  assert.equal(sources.length, 144);
  const diversity = Object.fromEntries(moods.map((mood) => [mood, new Set(sources.filter((idea) => idea.settings.mood === mood).map(openingSignature)).size]));
  const sameSettings = moods.map((mood) => {
    const signatures = Array.from({ length: 12 }, (_, i) => generateLoop({ ...DEFAULT_SETTINGS, mood }, 62001 + i)).map(openingSignature);
    return [mood, new Set(signatures).size];
  });
  const recurrenceStats = recurrence(sources);
  const roles = Object.fromEntries(layers.map((layer) => [layer, sources.filter((idea) => describeMusicalIdentity(idea).primaryMotif?.layer === layer).length]));
  t.diagnostic("Generated: " + JSON.stringify({
    ideas: sources.length, recurrence: recurrenceStats, rhythmicRecurrence: rhythmicRecurrence(sources), primaryRoles: roles,
    ensemble: ensemble(sources), diversity, sameSettings: Object.fromEntries(sameSettings),
  }));
  // The recurrence threshold protects the short opening gesture improvements
  // observed over Phase 05 without requiring every phrase to repeat verbatim.
  assert.ok(recurrenceStats.melody.jointPitchRhythm > 0.6);
  assert.ok(recurrenceStats.bass.jointPitchRhythm > 0.5);
  assert.ok(Object.values(diversity).every((count) => count >= 20));
  assert.ok(sameSettings.every(([, count]) => Number(count) >= 10));
  assert.ok(roles.melody > 0 && roles.bass > 0 && roles.drums > 0);
  const distances: Record<string, number[]> = {};
  for (const strength of strengths) {
    const varied = sources.map((idea, index) => varyLoop(idea, strength, none, 69260 + index));
    const identity = compareIdeas(sources, varied);
    t.diagnostic(strength + ": " + JSON.stringify({ identity, ensemble: ensemble(varied) }));
    distances[strength] = pitchedLayers.map((layer) => identity[layer].structuralDistance);
    if (strength === "subtle") {
      varied.forEach((idea, index) => assertSamePitchedStructure(sources[index], idea));
      for (const layer of pitchedLayers) {
        assert.equal(identity[layer].exactPitch, 1);
        assert.equal(identity[layer].nominalTiming, 1);
      }
    }
  }
  for (const index of [0, 1]) {
    assert.ok(distances.moderate[index] > distances.subtle[index]);
    assert.ok(distances.strong[index] > distances.moderate[index]);
  }
  const original = sources.filter((_idea, index) => index % 6 === Math.floor(index / 6) % 6);
  const repeated = original.map((idea, i) => {
    let current = idea;
    for (let pass = 0; pass < 12; pass++) {
      current = varyLoop(current, "subtle", none, 74000 + i * 12 + pass);
      assertSamePitchedStructure(idea, current);
    }
    return current;
  });
  const stable = compareIdeas(original, repeated);
  t.diagnostic("Twelve successive Subtle: " + JSON.stringify(stable));
  for (const layer of pitchedLayers) {
    assert.equal(stable[layer].noteRetention, 1);
    assert.equal(stable[layer].exactPitch, 1);
    assert.equal(stable[layer].nominalTiming, 1);
    assert.ok(stable[layer].accentDirection >= 0.95);
  }
});



function fixtureNote(id: string, pitch: number, time: number, duration: number, velocity: number): TimedNote {
  return { id, pitch, note: Note.fromMidi(pitch), time, duration, velocity,
    nominalTime: time, grooveOffset: 0, expressiveOffset: 0, articulation: "staccato" };
}

function bassHookFixture(): GeneratedLoop {
  const pitches = [48, 55, 50, 52];
  const times = [0.5, 1.5, 2.5, 3];
  const durations = [0.25, 0.5, 0.25, 0.5];
  const velocities = [0.8, 0.55, 0.64, 0.72];
  return {
    schemaVersion: 2, id: "bass-hook-fixture", totalBeats: 8, timeSignature: [4, 4],
    settings: { ...structuredClone(DEFAULT_SETTINGS), length: 2, mood: "Dark", layers: { ...none, bass: true } },
    chords: [0, 1].map((bar) => ({
      id: `c-${bar}`, root: "C", quality: "major", symbol: "C", bassNote: 48, tones: ["C", "E", "G"],
      harmonicFunction: "I", bar, time: bar * 4, duration: 4, notes: [],
    })),
    melody: [], drums: [],
    bass: [0, 1].flatMap((bar) => pitches.map((pitch, i) => fixtureNote(`bass-${bar}-${i}`,
      pitch + bar * 12, times[i] + bar * 4, durations[i], velocities[i]))),
  };
}

test("motif identity describes actual relative pitch, intentional spaces, accents and harmonic tension", () => {
  const loop = bassHookFixture();
  const snapshot = structuredClone(loop);
  const identity = describeMusicalIdentity(loop);
  assert.deepEqual(loop, snapshot);
  assert.equal(identity.primaryMotif?.layer, "bass");
  assert.equal(identity.supportingMotif, null);
  const first = identity.bass[0];
  assert.deepEqual(first.onsets, [0.5, 1.5, 2.5, 3]);
  assert.deepEqual(first.rhythmicIntervals, [1, 1, 0.5]);
  assert.deepEqual(first.intervals, [7, -5, 2]);
  assert.deepEqual(first.contour, [1, -1, 1]);
  assert.deepEqual(first.register, [48, 55]);
  assert.deepEqual(first.rootIntervals, [0, 7, 2, 4]);
  assert.deepEqual(first.tensions, [false, false, true, false]);
  assert.deepEqual(first.gates, [0.25, 0.5, 0.25, 0.5]);
  assert.deepEqual(first.rests, [0.5, 0.75, 0.5, 0.25, 0.5]);
  assert.deepEqual(first.articulation, Array(4).fill("staccato"));
  assert.equal(first.syncopation, 0.75);
  assert.equal(first.relativeAccents[0], 1);
  assert.equal(first.relativeAccents[1], 0.6875);
  assert.deepEqual(identity.phraseRelationships.find((item) => item.layer === "bass"), {
    layer: "bass", fromBar: 0, toBar: 1, rhythm: 1, intervals: 1, contour: 1, accents: 1,
  });
  assert.deepEqual(describeMusicalIdentity(parseMusicalDocument(JSON.parse(JSON.stringify(loop)))), identity);

  const transposed = transposeGeneratedLoop(loop, 2);
  const changedPerformance = structuredClone(transposed);
  for (const note of changedPerformance.bass) {
    note.time += 0.015;
    note.expressiveOffset = 0.015;
    note.duration *= 0.9;
    note.velocity *= 0.9;
  }
  const changed = describeMusicalIdentity(changedPerformance);
  assert.notEqual(changed.fingerprint, identity.fingerprint);
  assert.equal(changed.motifId, identity.motifId);
  assert.deepEqual(changed.bass[0].intervals, first.intervals);
  assert.deepEqual(changed.bass[0].rhythmicIntervals, first.rhythmicIntervals);
  assert.deepEqual(changed.bass[0].rootIntervals, first.rootIntervals);
  assert.notDeepEqual(changed.bass[0].performedOnsets, first.performedOnsets);
  assert.notDeepEqual(changed.bass[0].gates, first.gates);

  const edited = structuredClone(loop);
  edited.bass[0].pitch = 52;
  edited.bass[0].note = Note.fromMidi(52);
  edited.bass[4].pitch = 64;
  edited.bass[4].note = Note.fromMidi(64);
  assert.notEqual(describeMusicalIdentity(edited).motifId, identity.motifId);
});

test("rhythm-only, chord-only and sparse phrases can establish their own identity", () => {
  const drumOnly = generateLoop({ ...DEFAULT_SETTINGS, layers: { ...none, drums: true } }, 14261);
  const rhythm = describeMusicalIdentity(drumOnly);
  assert.equal(rhythm.primaryMotif?.layer, "drums");
  assert.equal(rhythm.supportingMotif, null);
  const shifted = structuredClone(drumOnly);
  for (const hit of shifted.drums) hit.velocity *= 0.9;
  assert.equal(describeMusicalIdentity(shifted).motifId, rhythm.motifId);
  assert.notEqual(describeMusicalIdentity(shifted).fingerprint, rhythm.fingerprint);
  const lateHats = { ...drumOnly, drums: drumOnly.drums.filter((hit) => hit.instrument === "hihat" && nominal(hit) >= 4) };
  const lateIdentity = describeMusicalIdentity(lateHats);
  assert.equal(lateIdentity.primaryMotif?.layer, "drums");
  assert.equal(lateIdentity.primaryMotif?.bar, 1);
  assert.equal(describeMusicalIdentity({ ...lateHats, drums: [...lateHats.drums].reverse() }).motifId, lateIdentity.motifId);
  assert.notEqual(describeMusicalIdentity({ ...lateHats, drums: lateHats.drums.slice(1) }).motifId, lateIdentity.motifId);
  const chordOnly = generateLoop({ ...DEFAULT_SETTINGS, layers: { ...none, chords: true } }, 14261);
  assert.equal(describeMusicalIdentity(chordOnly).primaryMotif?.layer, "chords");
  const sparse = bassHookFixture();
  sparse.bass = sparse.bass.filter((_note, index) => index % 4 === 0);
  const sparseIdentity = describeMusicalIdentity(sparse);
  assert.equal(sparseIdentity.primaryMotif?.layer, "bass");
  assert.deepEqual(sparseIdentity.bass[0].intervals, []);
  assert.deepEqual(sparseIdentity.bass[0].rests, [0.5, 3.25]);
  sparse.bass = [];
  assert.equal(describeMusicalIdentity(sparse).primaryMotif, null);
});

test("kept bass motifs guide new material while preserving actual events and stored compatibility", () => {
  const source = bassHookFixture();
  const alternative = structuredClone(source);
  for (const [i, note] of alternative.bass.entries()) {
    note.nominalTime = note.time = Math.floor(i / 4) * 4 + [0.25, 1.25, 2.25, 3.5][i % 4];
  }
  assert.equal(describeMusicalIdentity(alternative).primaryMotif?.layer, "bass");
  for (const parent of [source, alternative]) {
    const rerolled = rerollGeneratedLoopLayer(parent, parent.settings, "melody");
    assert.deepEqual(rerolled, rerollGeneratedLoopLayer(parent, parent.settings, "melody"));
    for (const layer of layers) if (layer !== "melody") assert.deepEqual(rerolled[layer], parent[layer]);
    assert.ok(rerolled.melody.length > 0);
    assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(rerolled))), rerolled);
    for (const strength of strengths) {
      const developed = varyLoop(rerolled, strength, { ...none, bass: true }, 99121);
      assert.deepEqual(developed.bass, parent.bass);
      assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(developed))), developed);
    }
  }
  const responseSignature = (loop: GeneratedLoop) => rerollGeneratedLoopLayer(loop, loop.settings, "melody").melody
    .map((note) => [nominal(note), note.pitch, note.duration, note.velocity]);
  assert.notDeepEqual(responseSignature(source), responseSignature(alternative));

  const crowded = bassHookFixture();
  crowded.settings.layers.melody = true;
  crowded.melody = crowded.bass.map((note) => ({ ...note, id: `melody-${note.id}`, pitch: note.pitch + 24, note: Note.fromMidi(note.pitch + 24) }));
  const developed = varyLoop(crowded, "strong", { ...none, bass: true, chords: true }, 99121);
  const responseCollisions = (idea: GeneratedLoop) => idea.melody.filter((note) => nominal(note) >= 4
    && idea.bass.some((bass) => Math.abs(note.time - bass.time) < 0.125)).length;
  assert.deepEqual(developed.bass, crowded.bass);
  assert.ok(developed.melody.some((note) => nominal(note) >= 4));
  assert.ok(responseCollisions(developed) < responseCollisions(crowded), "A developed answer leaves room for the kept, accented bass attacks");
});


test("seeded hook planning explores melodic, bass and rhythmic focal roles within the existing mood settings", () => {
  const counts = Object.fromEntries(moods.map((mood) => [mood, { melody: 0, bass: 0, rhythm: 0 }]));
  for (const mood of moods) {
    const settings = { ...DEFAULT_SETTINGS, mood };
    for (let seed = 12001; seed < 12081; seed++) {
      const plan = createHookPlan(settings, createRandomStream(seed, "hook:plan"));
      assert.deepEqual(plan, createHookPlan(settings, createRandomStream(seed, "hook:plan")));
      assert.ok(plan.cellLength >= 2 && plan.cellLength <= 4);
      counts[mood][plan.focus]++;
    }
    assert.ok(Object.values(counts[mood]).every((count) => count >= 4), `${mood} should produce varied focal roles`);
  }
  assert.ok(counts.Dark.bass > counts.Dark.melody);
  assert.ok(counts.Bright.melody > counts.Bright.bass);
  for (const [layer, focus] of [["bass", "bass"], ["melody", "melody"], ["drums", "rhythm"], ["chords", "rhythm"]] as const) {
    assert.equal(createHookPlan(DEFAULT_SETTINGS, createRandomStream(50, "hook:reroll"), layer).focus, focus);
  }
});


test("repeated Subtle interpretation preserves edited dissonances, rests and legacy spill", () => {
  const original = bassHookFixture();
  // Authored material can include pitches and performance details that were
  // never produced by the engine's regular monophonic note planner.
  original.melody = [
    { id: "legacy-offgrid", pitch: 73, note: "C#5", time: 0.317, duration: 0.764, velocity: 0.58 },
    { id: "legacy-overlap", pitch: 78, note: "F#5", time: 0.75, duration: 0.5, velocity: 0.8 },
    { id: "legacy-spill", pitch: 75, note: "Eb5", time: 7.9, duration: 0.5, velocity: 0.4 },
  ];
  original.settings.layers.melody = true;
  let current = original;
  const structure = (idea: GeneratedLoop) => idea.melody.map(({ id, pitch, time, duration }) => ({ id, pitch, time, duration }));
  for (let pass = 0; pass < 12; pass++) {
    current = varyLoop(current, "subtle", none, 91000 + pass);
    assert.deepEqual(structure(current), structure(original));
    assert.equal(describeMusicalIdentity(current).motifId, describeMusicalIdentity(original).motifId);
    assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(current))), current);
  }
  assert.notDeepEqual(current.melody, original.melody, "Expressive development remains available to authored material");
});
