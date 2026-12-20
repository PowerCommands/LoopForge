import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_SETTINGS, KEY_OPTIONS, SECTION_OPTIONS, SEQUENCE_DENSITY_OPTIONS,
  SEQUENCE_EVOLUTION_OPTIONS, SEQUENCE_GROOVE_OPTIONS, SEQUENCE_REGISTER_OPTIONS,
  SEQUENCE_STYLE_OPTIONS,
} from "../src/music/constants";
import { generateLoop } from "../src/music/generator";
import { applyGrooveToBeat, getRhythmicStepCount } from "../src/music/groove";
import { describeGroove } from "../src/music/grooveIdentity";
import { developGroove } from "../src/music/groovePerformance";
import { parseMusicalDocument } from "../src/music/musicalDocument";
import { varyLoop } from "../src/music/variation";
import type { DrumEvent, GeneratedLoop, LayerName, LayerToggles, LoopSettings, MusicalEvent, TimedNote } from "../src/music/types";

const moods = ["Balanced", "Dark", "Bright", "Sparse", "Intense", "Calm"] as const;
const strengths = ["subtle", "moderate", "strong"] as const;
const layers = ["chords", "melody", "bass", "drums"] as const;
const none: LayerToggles = { chords: false, melody: false, bass: false, drums: false };
const EPSILON = 1e-8;

function settingsMatrix(): LoopSettings[] {
  const matrix: LoopSettings[] = [];
  for (const [keyIndex, key] of KEY_OPTIONS.entries()) {
    for (const [scaleIndex, scale] of (["Major", "Minor"] as const).entries()) {
      for (const [moodIndex, mood] of moods.entries()) {
        const index = matrix.length;
        matrix.push({
          ...DEFAULT_SETTINGS,
          key, scale, mood, tempo: [60, 110, 180][(keyIndex + scaleIndex + moodIndex) % 3],
          length: (keyIndex + moodIndex + scaleIndex) % 2 ? 2 : 4,
          section: SECTION_OPTIONS[index % SECTION_OPTIONS.length],
          sequence: {
            ...DEFAULT_SETTINGS.sequence,
            patternLength: (keyIndex + scaleIndex) % 2 ? 8 : 16,
            groove: SEQUENCE_GROOVE_OPTIONS[(keyIndex + 2 * scaleIndex + moodIndex) % 3],
            density: SEQUENCE_DENSITY_OPTIONS[(keyIndex + scaleIndex + Math.floor(moodIndex / 2)) % 3],
            variation: ["low", "medium", "high"][(keyIndex + moodIndex) % 3] as LoopSettings["sequence"]["variation"],
            evolution: SEQUENCE_EVOLUTION_OPTIONS[(keyIndex + moodIndex) % 4],
            register: SEQUENCE_REGISTER_OPTIONS[(keyIndex + scaleIndex + moodIndex) % 4],
            style: SEQUENCE_STYLE_OPTIONS[index % SEQUENCE_STYLE_OPTIONS.length],
          },
        });
      }
    }
  }
  return matrix;
}

function nominal(event: MusicalEvent): number {
  return event.nominalTime ?? event.time;
}

function eventsByLayer(loop: GeneratedLoop): Record<LayerName, MusicalEvent[]> {
  return { chords: loop.chords.flatMap((span) => span.notes), melody: loop.melody, bass: loop.bass, drums: loop.drums };
}

function assertValidPerformance(idea: GeneratedLoop) {
  const ids = new Set<string>();
  const groups = eventsByLayer(idea);
  for (const layer of layers) {
    for (const event of groups[layer]) {
      assert.ok(event.time >= 0 && event.time < idea.totalBeats, `${layer} attack outside loop`);
      assert.ok(event.duration > 0 && event.time + event.duration <= idea.totalBeats + EPSILON, `${layer} gate outside loop`);
      assert.ok(event.velocity >= 0 && event.velocity <= 1);
      assert.ok(!ids.has(event.id), `Duplicate event ID ${event.id}`);
      ids.add(event.id);
      if (event.nominalTime !== undefined && event.grooveOffset !== undefined && event.expressiveOffset !== undefined) {
        assert.ok(Math.abs(event.time - event.nominalTime - event.grooveOffset - event.expressiveOffset) < EPSILON,
          "Timing provenance must reconstruct the actual attack");
      }
    }
  }
  for (const layer of ["bass", "melody"] as const) {
    const notes = idea[layer];
    for (let index = 1; index < notes.length; index++) {
      assert.ok(notes[index - 1].time + notes[index - 1].duration <= notes[index].time + EPSILON,
        `${layer} overlap at ${notes[index].time}`);
    }
  }
  assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(idea))), idea);
}

function timedNote(id: string, pitch: number, time: number, duration: number, velocity = 0.75): TimedNote {
  return { id, pitch, time, duration, velocity, nominalTime: time, grooveOffset: 0, expressiveOffset: 0 };
}

function drumHit(id: string, instrument: DrumEvent["instrument"], time: number, velocity = 0.85): DrumEvent {
  return { id, instrument, time, duration: 0.1, velocity, nominalTime: time, grooveOffset: 0, expressiveOffset: 0 };
}

function relationshipFixture(): GeneratedLoop {
  return {
    schemaVersion: 2,
    id: "groove-relationship-fixture",
    settings: { ...structuredClone(DEFAULT_SETTINGS), tempo: 120, length: 2 },
    totalBeats: 8,
    timeSignature: [4, 4],
    chords: [
      { id: "harmony", symbol: "C", root: "C", quality: "major", harmonicFunction: "I", bassNote: 48,
        tones: ["C", "E", "G"], bar: 0, time: 0, duration: 4, notes: [60, 64, 67].map((pitch) => timedNote("chord-" + pitch, pitch, 0, 3.5)) },
    ],
    melody: [timedNote("melody", 72, 0.5, 0.2)],
    bass: [
      timedNote("paired-bass", 48, 0, 0.35), timedNote("anticipated-bass", 55, 1.25, 0.7),
      timedNote("independent-bass", 52, 2.25, 0.22),
    ],
    drums: [
      drumHit("primary-kick", "kick", 0), drumHit("snare-2", "snare", 1),
      drumHit("syncopated-kick", "kick", 1.5), drumHit("muted-kick", "kick", 2.25, 0),
      drumHit("kick-4", "kick", 3), drumHit("snare-4", "snare", 3),
    ],
  };
}

function mean(values: number[]): number {
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;
}

function rhythmSignature(loop: GeneratedLoop): string {
  const parts = eventsByLayer(loop);
  return [
    ...(["melody", "bass"] as const).map((layer) => parts[layer].filter((event) => nominal(event) < 4)
      .map((event) => Math.round(nominal(event) * 24)).join(",")),
    ...(["kick", "snare", "hihat"] as const).map((instrument) => loop.drums
      .filter((event) => event.instrument === instrument && nominal(event) < 4)
      .map((event) => Math.round(nominal(event) * 24)).join(",")),
  ].join("|");
}

function foundationSignature(idea: GeneratedLoop): string {
  const chords = [...new Set(idea.chords.flatMap((span) => span.notes.map(nominal)))];
  return JSON.stringify([
    chords.sort((a, b) => a - b),
    idea.bass.map(nominal),
    ...(["kick", "snare", "hihat"] as const).map((instrument) => idea.drums
      .filter((hit) => hit.instrument === instrument).map(nominal)),
  ]);
}

function measure(ideas: GeneratedLoop[], sources?: GeneratedLoop[]) {
  let bassAttacks = 0, bassWithKick = 0, bassAnticipation = 0;
  let kicks = 0, kicksWithSustainedBass = 0, kicksWithAttack = 0;
  let totalSlots = 0, emptySlots = 0, occupiedSlots = 0, ensembleSlots = 0, pitchedSpace = 0;
  let anchors = 0, retainedAnchors = 0;
  const timing: number[] = [];
  const nonzeroTiming: number[] = [];
  const drumTiming: number[] = [];
  const accentContrast: number[] = [];
  const signatureByMood = new Map(moods.map((mood) => [mood, new Set<string>()]));
  const nominalHatDown: number[] = [], nominalHatOff: number[] = [];
  const grooveDistances: number[] = [];
  for (const [index, idea] of ideas.entries()) {
    const groups = eventsByLayer(idea);
    const kick = idea.drums.filter((event) => event.instrument === "kick");
    const near = 0.025 * idea.settings.tempo / 60;
    for (const note of idea.bass) {
      bassAttacks++;
      if (kick.some((hit) => Math.abs(note.time - hit.time) <= near)) bassWithKick++;
      else if (kick.some((hit) => hit.time - note.time > near && hit.time - note.time <= 0.5)) bassAnticipation++;
    }
    for (const hit of kick) {
      kicks++;
      if (idea.bass.some((note) => Math.abs(note.time - hit.time) <= near)) kicksWithAttack++;
      else if (idea.bass.some((note) => note.time < hit.time - near && note.time + note.duration > hit.time + near)) kicksWithSustainedBass++;
    }
    const attackSlots = new Map<number, Set<LayerName>>();
    for (const layer of layers) {
      for (const event of groups[layer]) {
        const slot = Math.floor(nominal(event) * 12 + EPSILON);
        const active = attackSlots.get(slot) ?? new Set<LayerName>();
        active.add(layer);
        attackSlots.set(slot, active);
        const offsetMs = (event.expressiveOffset ?? 0) * 60000 / idea.settings.tempo;
        timing.push(Math.abs(offsetMs));
        if (layer === "drums") drumTiming.push(Math.abs(offsetMs));
        if (Math.abs(offsetMs) > 0.1) nonzeroTiming.push(Math.abs(offsetMs));
        if (Math.abs(event.grooveOffset ?? 0) > EPSILON) grooveDistances.push(Math.abs(event.grooveOffset!));
      }
    }
    const slotCount = idea.totalBeats * 12;
    totalSlots += slotCount;
    occupiedSlots += attackSlots.size;
    emptySlots += slotCount - attackSlots.size;
    ensembleSlots += [...attackSlots.values()].filter((active) => active.size === layers.length).length;
    for (let slot = 0; slot < slotCount; slot++) {
      const time = (slot + 0.5) / 12;
      if (!groups.melody.some((note) => note.time <= time && time < note.time + note.duration) &&
          !groups.bass.some((note) => note.time <= time && time < note.time + note.duration)) pitchedSpace++;
    }
    for (const instrument of ["kick", "snare", "hihat"] as const) {
      const hits = idea.drums.filter((event) => event.instrument === instrument);
      if (hits.length) accentContrast.push(Math.max(...hits.map((event) => event.velocity)) - Math.min(...hits.map((event) => event.velocity)));
    }
    for (const hat of idea.drums.filter((event) => event.instrument === "hihat")) {
      (Math.abs(nominal(hat) - Math.round(nominal(hat))) < EPSILON ? nominalHatDown : nominalHatOff).push(hat.velocity);
    }
    signatureByMood.get(idea.settings.mood)!.add(rhythmSignature(idea));
    if (sources) {
      const primary = sources[index].drums.filter((event) => event.instrument !== "hihat" && Math.abs(nominal(event) - Math.round(nominal(event))) < EPSILON);
      anchors += primary.length;
      retainedAnchors += primary.filter((event) => idea.drums.some((hit) => hit.instrument === event.instrument &&
        Math.abs(nominal(event) - nominal(hit)) < EPSILON)).length;
    }
  }
  return {
    ideas: ideas.length,
    bassWithKick: bassWithKick + "/" + bassAttacks,
    bassAnticipation: bassAnticipation + "/" + bassAttacks,
    kickWithBassAttack: kicksWithAttack + "/" + kicks,
    kickWithBassSustain: kicksWithSustainedBass + "/" + kicks,
    ensembleAttackSlots: ensembleSlots + "/" + occupiedSlots,
    emptyAttackSlots: emptySlots + "/" + totalSlots,
    bassAndMelodySpace: pitchedSpace + "/" + totalSlots,
    meanDrumVelocityRange: mean(accentContrast).toFixed(3),
    meanHatOnMinusOffVelocity: (mean(nominalHatDown) - mean(nominalHatOff)).toFixed(3),
    meanAbsExpressiveMs: mean(timing).toFixed(2),
    maxAbsExpressiveMs: Math.max(...timing).toFixed(2),
    nonzeroTiming: nonzeroTiming.length + "/" + timing.length,
    drumMeanAbsExpressiveMs: mean(drumTiming).toFixed(2),
    drumMaxAbsExpressiveMs: Math.max(...drumTiming).toFixed(2),
    drumsWithNonzeroTiming: drumTiming.filter((offset) => offset > 0.1).length + "/" + drumTiming.length,
    grooveDisplacements: grooveDistances.length,
    integerDrumAttacksRetained: retainedAnchors + "/" + anchors,
    uniqueFirstBarRhythmsByMood: moods.map((mood) => mood + "=" + signatureByMood.get(mood)!.size).join(", "),
  };
}

test("representative groove matrix reports timing, interaction, density and accent diagnostics", (t) => {
  const sources = settingsMatrix().map((settings, index) => generateLoop(settings, 50260 + index));
  assert.equal(sources.length, 144);
  for (const [index, source] of sources.entries()) {
    assertValidPerformance(source);
    assert.deepEqual(generateLoop(source.settings, 50260 + index), source);
    const step = 4 / getRhythmicStepCount(source.settings.sequence);
    const offsetLimit = Math.min(0.18 * step, 0.028 * source.settings.tempo / 60);
    for (const drum of source.drums) {
      assert.ok(Math.abs(drum.time - applyGrooveToBeat(nominal(drum), source.settings.sequence.groove)) <= offsetLimit + EPSILON,
        `Drum pocket exceeds bounded timing at ${source.settings.tempo} BPM`);
    }
  }
  const generated = measure(sources);
  t.diagnostic("Generated: " + JSON.stringify(generated));
  const pairs = sources.reduce((sum, idea) => sum + describeGroove(idea).bars.reduce((count, phrase) => count + phrase.bassKick.paired, 0), 0);
  const bassCount = sources.reduce((sum, idea) => sum + idea.bass.length, 0);
  assert.ok(pairs > bassCount * 0.2 && pairs < bassCount * 0.8,
    "Show both shared bass/kick accents and independent rhythmic activity");
  assert.ok(sources.some((idea) => describeGroove(idea).bars.some((phrase) => phrase.bassKick.sustaining > 0)),
    "The groove should also contain bass sustain across drum accents");
  const alteredRhythms = new Map<string, number>();
  for (const strength of strengths) {
    const ideas = sources.map((idea, index) => varyLoop(idea, strength, none, 83261 + index));
    for (const [index, idea] of ideas.entries()) {
      assertValidPerformance(idea);
      assert.deepEqual(varyLoop(sources[index], strength, none, 83261 + index), idea);
      const step = 4 / getRhythmicStepCount(idea.settings.sequence);
      const offsetLimit = Math.min(0.18 * step, 0.028 * idea.settings.tempo / 60);
      for (const drum of idea.drums) {
        assert.ok(Math.abs(drum.time - applyGrooveToBeat(nominal(drum), idea.settings.sequence.groove)) <= offsetLimit + EPSILON);
      }
      const anchors = sources[index].drums.filter((event) => event.instrument !== "hihat" &&
        Math.abs(nominal(event) - Math.round(nominal(event))) < EPSILON);
      assert.ok(anchors.every((anchor) => idea.drums.some((hit) => hit.instrument === anchor.instrument &&
        Math.abs(nominal(anchor) - nominal(hit)) < EPSILON)), "Protect established integer-beat kick and snare anchors");
    }
    const changed = ideas.filter((idea, index) => foundationSignature(idea) !== foundationSignature(sources[index])).length;
    alteredRhythms.set(strength, changed);
    t.diagnostic(strength + ": " + JSON.stringify({ ...measure(ideas, sources), structurallyChangedFoundation: changed }));
  }
  assert.ok(alteredRhythms.get("strong")! > alteredRhythms.get("subtle")!,
    "Strong variations should develop more rhythmic foundations than subtle interpretations");
});

test("repeated subtle groove variation does not cumulatively displace the pulse", () => {
  for (const [index, groove] of SEQUENCE_GROOVE_OPTIONS.entries()) {
    for (const tempo of [60, 180]) {
      const settings = { ...DEFAULT_SETTINGS, tempo, length: 4 as const, mood: moods[index * 2],
        sequence: { ...DEFAULT_SETTINGS.sequence, groove } };
      const original = generateLoop(settings, 7731 + index);
      const step = 4 / getRhythmicStepCount(settings.sequence);
      const offsetLimit = Math.min(0.18 * step, 0.028 * tempo / 60);
      const keep = { ...none, chords: true, melody: true };
      let idea = original;
      for (let revision = 0; revision < 20; revision++) {
        idea = varyLoop(idea, "subtle", keep, 18031 + revision);
        assertValidPerformance(idea);
        assert.deepEqual(idea.chords, original.chords);
        assert.deepEqual(idea.melody, original.melody);
        for (const drum of idea.drums) {
          assert.ok(Math.abs(drum.time - applyGrooveToBeat(nominal(drum), groove)) <= offsetLimit + EPSILON,
            "Repeated microtiming accumulated rather than returning to the nominal groove");
        }
        for (const drum of original.drums) {
          const retained = idea.drums.find((event) => event.id === drum.id);
          assert.ok(retained, "Subtle variation lost an original drum attack");
          assert.equal(retained.duration, drum.duration, "Subtle drum variation progressively changed the note gate");
        }
        for (const anchor of original.bass) {
          const retained = idea.bass.find((note) => note.id === anchor.id);
          assert.ok(retained, "Subtle variation lost an original bass attack");
          assert.equal(nominal(retained), nominal(anchor));
          assert.ok(Math.abs(retained.time - applyGrooveToBeat(nominal(retained), groove)) <=
            Math.max(offsetLimit, Math.abs(anchor.expressiveOffset ?? 0)) + EPSILON,
            "Repeated bass variation accumulated expressive displacement");
        }
        const totalGate = idea.bass.reduce((sum, note) => sum + note.duration, 0);
        const originalGate = original.bass.reduce((sum, note) => sum + note.duration, 0);
        assert.ok(totalGate >= originalGate * 0.9 && totalGate <= originalGate * 1.1,
          "Repeated subtle variation should not progressively erase or fill bass space");
      }
    }
  }
});

test("groove identity describes actual performed relationships, accents and space without editing the score", () => {
  const source = relationshipFixture();
  const copy = structuredClone(source);
  const identity = describeGroove(source);
  assert.deepEqual(source, copy);
  assert.deepEqual(describeGroove(JSON.parse(JSON.stringify(source))), identity);
  assert.deepEqual(identity.subdivision, { groove: "straight", stepsPerBeat: 4, durationBeats: 0.25 });
  assert.equal(identity.bars.length, 2);
  const first = identity.bars[0];
  assert.deepEqual(first.kickMotif, [0, 1.5, 3]);
  assert.deepEqual(first.snareMotif, [1, 3]);
  assert.deepEqual(first.bassMotif, [0, 1.25, 2.25]);
  assert.deepEqual(first.bassKick, { paired: 1, anticipations: 1, sustaining: 1, independent: 1 });
  assert.equal(first.layerDensity.chords, 0.25, "One chord attack should count as one rhythmic gesture");
  assert.equal(first.layerDensity.bass, 0.75);
  assert.equal(first.syncopation.bass, 2 / 3);
  assert.ok(first.primaryAnchors.some((anchor) => anchor.id === "primary-kick"));
  assert.ok(first.primaryAnchors.some((anchor) => anchor.id === "snare-2"));
  assert.ok(!first.primaryAnchors.some((anchor) => anchor.id === "syncopated-kick"));
  assert.equal(identity.bars[1].layerDensity.bass, 0, "Empty bar is a genuine rhythmic rest");

  const shifted = structuredClone(source);
  shifted.drums[0].time += 0.09;
  shifted.drums[0].expressiveOffset = 0.09;
  const moved = describeGroove(shifted).bars[0];
  assert.deepEqual(moved.kickMotif, first.kickMotif);
  assert.equal(moved.bassKick.paired, 0, "Performed offset must change the actual relationship even with the same nominal grid");
  assert.equal(moved.bassKick.anticipations, 2);
  assert.ok(moved.timing.drums > first.timing.drums);
});

test("unlocked parts respond to the actual pocket of kept parts with unchanged nominal attacks", () => {
  const source = relationshipFixture();
  source.bass[1] = timedNote("paired-response", 55, 1.5, 0.4);
  const movedDrums = structuredClone(source);
  const movedKick = movedDrums.drums.find((event) => event.id === "syncopated-kick")!;
  movedKick.time += 0.03;
  movedKick.expressiveOffset = 0.03;
  const keepDrums = { ...none, chords: true, melody: true, drums: true };
  const bassA = developGroove(source, { mode: "reroll", seed: 1361, keep: keepDrums, source });
  const bassB = developGroove(movedDrums, { mode: "reroll", seed: 1361, keep: keepDrums, source: movedDrums });
  assert.deepEqual(bassA.drums, source.drums);
  assert.deepEqual(bassB.drums, movedDrums.drums);
  assert.equal(nominal(bassA.bass[1]), nominal(source.bass[1]));
  assert.equal(nominal(bassB.bass[1]), nominal(source.bass[1]));
  assert.ok(bassB.bass[1].time > bassA.bass[1].time + EPSILON,
    "An actual delayed kick should influence the unkept paired bass attack");

  const movedBass = structuredClone(source);
  movedBass.bass[1].time += 0.03;
  movedBass.bass[1].expressiveOffset = 0.03;
  const keepBass = { ...none, chords: true, melody: true, bass: true };
  const drumsA = developGroove(source, { mode: "reroll", seed: 1362, keep: keepBass, source });
  const drumsB = developGroove(movedBass, { mode: "reroll", seed: 1362, keep: keepBass, source: movedBass });
  assert.deepEqual(drumsA.bass, source.bass);
  assert.deepEqual(drumsB.bass, movedBass.bass);
  const kickA = drumsA.drums.find((event) => event.id === "syncopated-kick")!;
  const kickB = drumsB.drums.find((event) => event.id === "syncopated-kick")!;
  assert.ok(kickB.time > kickA.time + EPSILON, "An actual delayed bass attack should influence the paired unkept kick");
});

test("the musical performance profile changes touch and pocket across moods without changing kept records", () => {
  const fixture = relationshipFixture();
  const performances = moods.map((mood) => {
    const source = { ...fixture, settings: { ...fixture.settings, mood } };
    const keep = { ...none, chords: true };
    const result = developGroove(source, { mode: "generate", seed: 5821, keep });
    assert.deepEqual(result.chords, source.chords);
    assert.deepEqual(developGroove(source, { mode: "generate", seed: 5821, keep }), result);
    const signatures = [...result.drums, ...result.bass].map((event) => [event.time, event.velocity]);
    return { result, signature: JSON.stringify(signatures) };
  });
  assert.ok(new Set(performances.map(({ signature }) => signature)).size >= 4,
    "A different mood should have a musically distinct touch and timing profile");
  assert.notDeepEqual(performances[1].result.drums, performances[4].result.drums, "Dark and Intense should differ");
  assert.notDeepEqual(performances[4].result.bass, performances[5].result.bass, "Intense and Calm should differ");
});

test("legacy offsets and manually authored events remain valid through groove development and Keep", () => {
  const source = relationshipFixture();
  const authoredBass: TimedNote = { id: "authored-bass", time: 0.137, duration: 0.267, velocity: 0.69,
    pitch: 48, articulation: "manual" };
  source.bass[0] = authoredBass;
  const authoredDrum: DrumEvent = { id: "authored-drum", instrument: "hihat", time: 1.371,
    duration: 0.11, velocity: 0.62, articulation: "manual" };
  const oldPrimaryKick = { ...drumHit("legacy-large-offset", "kick", 2), time: 2.12, expressiveOffset: 0.12 };
  source.drums = [...source.drums, authoredDrum, oldPrimaryKick].sort((a, b) => a.time - b.time);
  const former = structuredClone(source);
  const developed = developGroove(source, { mode: "moderate", seed: 8721, keep: none, source });
  assert.deepEqual(source, former);
  assert.deepEqual(developed.bass.find((event) => event.id === authoredBass.id), authoredBass,
    "An old note without timing provenance should not receive a synthesized timing grid");
  assert.deepEqual(developed.drums.find((event) => event.id === authoredDrum.id), authoredDrum);
  const retainedKick = developed.drums.find((event) => event.id === oldPrimaryKick.id);
  assert.ok(retainedKick);
  assert.equal(retainedKick.time, oldPrimaryKick.time, "Preserve an existing intentional offset outside microtiming bounds");
  assert.equal(retainedKick.nominalTime, oldPrimaryKick.nominalTime);
  assert.ok(Math.abs(retainedKick.expressiveOffset! - oldPrimaryKick.expressiveOffset) < EPSILON);
  assertValidPerformance(developed);

  const legacy = parseMusicalDocument({
    ...source,
    // Historical documents can have a sustained event that spills over the nominal loop endpoint.
    bass: [...source.bass, { id: "legacy-sustain", pitch: 48, time: 7.87, duration: 0.46, velocity: 0.74 }],
  });
  const keep = { ...none, drums: true, bass: true };
  for (const strength of strengths) {
    const varied = varyLoop(legacy, strength, keep, 6721);
    assert.deepEqual(varied.drums, legacy.drums);
    assert.deepEqual(varied.bass, legacy.bass);
    assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(varied))), varied);
  }
});
