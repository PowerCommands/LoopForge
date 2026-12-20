import assert from "node:assert/strict";
import { test } from "node:test";
import { Midi } from "@tonejs/midi";
import { Note } from "tonal";
import { createArrangementMidi, MIDI_TICKS_PER_BEAT } from "../src/midi/exportMidi";
import { getArrangementSeconds, normalizeSavedLoop } from "../src/music/arrangement";
import {
  DEFAULT_SETTINGS, KEY_OPTIONS, SECTION_OPTIONS, SEQUENCE_DENSITY_OPTIONS, SEQUENCE_GROOVE_OPTIONS,
  SEQUENCE_STYLE_OPTIONS, SONG_STRUCTURE_OPTIONS,
} from "../src/music/constants";
import { generateLoop } from "../src/music/generator";
import { describeMusicalIdentity } from "../src/music/motif";
import { getPerformanceEvents } from "../src/music/performance";
import { createSongSketch, developSongSection, describeSectionEnergy } from "../src/music/songSketch";
import type { GeneratedLoop, LayerName, LayerToggles, LoopSettings, MusicalEvent, SavedLoop, SongSectionRole } from "../src/music/types";

const layers = ["chords", "melody", "bass", "drums"] as const;
const moods = ["Balanced", "Dark", "Bright", "Sparse", "Intense", "Calm"] as const;
const keepNone: LayerToggles = { chords: false, melody: false, bass: false, drums: false };
const keepAll: LayerToggles = { chords: true, melody: true, bass: true, drums: true };
const epsilon = 1e-8;

function mean(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function rounded(value: number): number {
  return Number(value.toFixed(3));
}

function nominal(event: MusicalEvent): number {
  return event.nominalTime ?? event.time;
}

function layerEvents(loop: GeneratedLoop, layer: LayerName) {
  return layer === "chords" ? loop.chords.flatMap((span) => span.notes) : loop[layer];
}

// Measure an actual bar's pitch/position gesture, allowing transposition and
// omitting dynamics. Drum signatures retain the instrument identity.
function gesture(loop: GeneratedLoop, layer: LayerName, bar: number, rhythmOnly = false): Set<string> {
  const events = layerEvents(loop, layer).filter((event) => event.velocity > 0
    && nominal(event) >= bar * 4 && nominal(event) < (bar + 1) * 4)
    .sort((a, b) => nominal(a) - nominal(b));
  const firstPitch = events.find((event) => "pitch" in event);
  const origin = firstPitch && "pitch" in firstPitch ? firstPitch.pitch : 0;
  return new Set(events.map((event) => {
    const position = Math.round((nominal(event) - bar * 4) * 96);
    const pitch = "pitch" in event ? event.pitch - origin : event.instrument;
    return rhythmOnly ? String(position) : `${position}:${pitch}`;
  }));
}

function overlap(left: Set<string>, right: Set<string>): number {
  const union = new Set([...left, ...right]);
  return union.size ? [...left].filter((value) => right.has(value)).length / union.size : 0;
}

function motifMatch(source: GeneratedLoop, target: GeneratedLoop, layer: LayerName, bar: number, rhythmOnly = false): number {
  const reference = gesture(source, layer, bar, rhythmOnly);
  return Math.max(...Array.from({ length: target.settings.length }, (_, targetBar) =>
    overlap(reference, gesture(target, layer, targetBar, rhythmOnly))));
}

function sectionSignature(loop: GeneratedLoop): Set<string> {
  return new Set(layers.flatMap((layer) => layerEvents(loop, layer).filter((event) => event.velocity > 0)
    .map((event) => `${layer}:${"pitch" in event ? event.pitch : event.instrument}:${Math.round(nominal(event) * 96)}`)));
}

function assertBounded(loop: GeneratedLoop): void {
  for (const event of getPerformanceEvents(loop)) {
    assert.ok(event.time >= 0 && event.time < loop.totalBeats, `${loop.id}/${event.id} onset`);
    assert.ok(event.duration > 0 && event.time + event.duration <= loop.totalBeats + epsilon, `${loop.id}/${event.id} gate`);
    assert.ok(event.velocity >= 0 && event.velocity <= 1);
    assert.ok(Number.isInteger(event.pitch) && event.pitch >= 0 && event.pitch <= 127);
  }
  for (const chord of loop.chords) {
    assert.ok(chord.time >= 0 && chord.time + chord.duration <= loop.totalBeats + epsilon);
  }
}

function matrix(): LoopSettings[] {
  return KEY_OPTIONS.flatMap((key, keyIndex) => moods.map((mood, moodIndex) => ({
    ...DEFAULT_SETTINGS, key, mood,
    scale: (keyIndex + moodIndex) % 2 ? "Major" : "Minor",
    length: (keyIndex + moodIndex) % 2 ? 2 : 4,
    tempo: [60, 110, 180][(keyIndex + moodIndex) % 3],
    section: SECTION_OPTIONS[(keyIndex * 6 + moodIndex) % SECTION_OPTIONS.length],
    sequence: {
      ...DEFAULT_SETTINGS.sequence,
      groove: SEQUENCE_GROOVE_OPTIONS[(keyIndex + 2 * moodIndex) % 3],
      density: SEQUENCE_DENSITY_OPTIONS[(keyIndex + Math.floor(moodIndex / 2)) % 3],
      style: SEQUENCE_STYLE_OPTIONS[(keyIndex + moodIndex) % SEQUENCE_STYLE_OPTIONS.length],
      patternLength: (keyIndex + moodIndex) % 2 ? 8 : 16,
    },
  })));
}

test("seeded song sketches carry actual motifs through contrasting, bounded sections", (context) => {
  const sourceMatches: number[] = [];
  const independentMatches: number[] = [];
  const rhythmicMatches: number[] = [];
  const independentRhythm: number[] = [];
  const repeats: number[] = [];
  const repeatedSections: number[] = [];
  const introContrast: number[] = [];
  const bridgeContrast: number[] = [];
  const roleStats = new Map<SongSectionRole, { density: number[]; score: number[]; continuity: number[] }>();
  let sectionCount = 0;
  let bassAnchors = 0;
  let compatibleBassAnchors = 0;
  let melodyTensions = 0;
  let resolvedTensions = 0;
  let melodicAnchors = 0;
  let compatibleMelodicAnchors = 0;
  let transitions = 0;
  const boundaryLeaps: number[] = [];
  for (const [index, settings] of matrix().entries()) {
    const source = generateLoop(settings, 70000 + index);
    const original = structuredClone(source);
    const identity = describeMusicalIdentity(source);
    assert.ok(identity.primaryMotif);
    const { layer, bar } = identity.primaryMotif;
    const structure = SONG_STRUCTURE_OPTIONS[Math.floor(index / moods.length) % SONG_STRUCTURE_OPTIONS.length];
    const sections = createSongSketch(source, structure, 72000 + index);
    assert.ok(sections.length >= 5);
    assert.equal(new Set(sections.map((entry) => entry.id)).size, sections.length);
    assert.deepEqual(source, original);
    assert.ok(sections.some((entry) => entry.songSection?.kept && JSON.stringify(entry.loop) === JSON.stringify(source)));
    const byRole = new Map<SongSectionRole, SavedLoop>();
    for (const [sectionIndex, section] of sections.entries()) {
      const { loop } = section;
      assert.deepEqual(normalizeSavedLoop(JSON.parse(JSON.stringify(section))), section);
      assertBounded(loop);
      assert.equal(loop.settings.tempo, source.settings.tempo);
      assert.equal(loop.settings.key, source.settings.key);
      assert.equal(loop.settings.scale, source.settings.scale);
      assert.equal(loop.settings.mood, source.settings.mood);
      assert.equal(loop.settings.sequence.groove, source.settings.sequence.groove);
      const metadata = section.songSection!;
      assert.equal(metadata.structure, structure);
      assert.equal(metadata.sourceLoopId, source.id);
      assert.equal(metadata.sourceRevisionId, identity.fingerprint);
      assert.equal(metadata.sourceMotifId, identity.motifId);
      assert.equal(metadata.sketchSeed, 72000 + index);
      const stats = roleStats.get(metadata.role) ?? { density: [], score: [], continuity: [] };
      const energy = describeSectionEnergy(loop);
      assert.ok(Number.isFinite(energy.score));
      stats.density.push(getPerformanceEvents(loop).filter((event) => event.velocity > 0).length / loop.totalBeats);
      stats.score.push(energy.score);
      const match = motifMatch(source, loop, layer, bar);
      stats.continuity.push(match);
      roleStats.set(metadata.role, stats);
      sectionCount++;
      if (!metadata.kept) {
        const independent = generateLoop(loop.settings, 76000 + index * 10 + sectionIndex);
        sourceMatches.push(match);
        independentMatches.push(motifMatch(source, independent, layer, bar));
        rhythmicMatches.push(motifMatch(source, loop, layer, bar, true));
        independentRhythm.push(motifMatch(source, independent, layer, bar, true));
      }
      const earlier = byRole.get(metadata.role);
      if (earlier) {
        repeats.push(motifMatch(earlier.loop, loop, layer, bar));
        repeatedSections.push(overlap(sectionSignature(earlier.loop), sectionSignature(loop)));
      }
      else byRole.set(metadata.role, section);

      // Measure intended-harmony support at the first bass attack of each
      // span. Passing and approach tones later in the span are valid music.
      for (const span of loop.chords) {
        const attack = loop.bass.find((note) => nominal(note) >= span.time && nominal(note) < span.time + span.duration);
        if (!attack) continue;
        bassAnchors++;
        const tones = new Set([span.bassNote % 12, ...span.tones.map(Note.chroma)]);
        if (tones.has(attack.pitch % 12)) compatibleBassAnchors++;
      }
      const chordTone = (pitch: number, time: number) => {
        const span = loop.chords.findLast((chord) => chord.time <= time);
        return span?.tones.some((tone) => Note.chroma(tone) === pitch % 12) ?? true;
      };
      loop.melody.forEach((note, noteIndex) => {
        const supported = chordTone(note.pitch, note.time);
        if (Math.abs(nominal(note) % 2) < epsilon) {
          melodicAnchors++;
          if (supported) compatibleMelodicAnchors++;
        }
        const next = loop.melody[noteIndex + 1];
        if (!supported && next) {
          melodyTensions++;
          if (Math.abs(next.pitch - note.pitch) <= 2 && chordTone(next.pitch, next.time)) resolvedTensions++;
        }
      });
      if (sectionIndex) {
        transitions++;
        const previous = sections[sectionIndex - 1].loop;
        const last = [...previous.bass].sort((a, b) => b.time - a.time)[0];
        const first = [...loop.bass].sort((a, b) => a.time - b.time)[0];
        if (last && first) boundaryLeaps.push(Math.abs(first.pitch - last.pitch));
      }
    }
    const theme = byRole.get("chorus") ?? byRole.get("main-theme");
    assert.ok(theme);
    const intro = byRole.get("intro")!;
    const contrast = byRole.get("bridge") ?? byRole.get("breakdown");
    introContrast.push(1 - overlap(sectionSignature(theme.loop), sectionSignature(intro.loop)));
    if (contrast) bridgeContrast.push(1 - overlap(sectionSignature(theme.loop), sectionSignature(contrast.loop)));
    assert.ok(new Set(sections.map((section) => JSON.stringify([...sectionSignature(section.loop)].sort()))).size > 2);
  }
  const related = mean(sourceMatches);
  const independent = mean(independentMatches);
  context.diagnostic(JSON.stringify({
    ideas: matrix().length, sections: sectionCount, transitions,
    primaryGesture: rounded(related), independentGesture: rounded(independent),
    nominalRhythm: rounded(mean(rhythmicMatches)), independentRhythm: rounded(mean(independentRhythm)),
    repeatedRoleGesture: rounded(mean(repeats)), repeatedRoles: repeats.length,
    repeatedRoleWholeSectionOverlap: rounded(mean(repeatedSections)),
    introThemeContrast: rounded(mean(introContrast)), bridgeBreakdownThemeContrast: rounded(mean(bridgeContrast)),
    compatibleBassAnchors: `${compatibleBassAnchors}/${bassAnchors}`, averageBoundaryBassLeap: rounded(mean(boundaryLeaps)),
    structuralMelodyAnchors: `${compatibleMelodicAnchors}/${melodicAnchors}`,
    stepwiseTensionResolutions: `${resolvedTensions}/${melodyTensions}`,
    roles: Object.fromEntries([...roleStats].map(([role, stats]) => [role, {
      count: stats.density.length, notesPerBeat: rounded(mean(stats.density)),
      energy: rounded(mean(stats.score)), sourceGesture: rounded(mean(stats.continuity)),
    }])),
  }));
  assert.ok(related > independent + 0.1, "related sections should retain more actual motif relationships than independent loops");
  assert.ok(mean(rhythmicMatches) > mean(independentRhythm));
  assert.ok(compatibleBassAnchors / bassAnchors > 0.95);
  assert.ok(compatibleMelodicAnchors / melodicAnchors > 0.85);
  assert.ok(resolvedTensions / melodyTensions > 0.9);
  assert.ok(mean(introContrast) > 0.3 && mean(bridgeContrast) > 0.3);
  assert.ok(mean(repeatedSections) > 1 - mean(bridgeContrast));
});

test("deterministic sketch alternatives and independent section development preserve keeps", () => {
  const source = generateLoop({ ...DEFAULT_SETTINGS, key: "Eb", scale: "Minor", mood: "Dark", section: "bridge" }, 70026);
  for (const structure of SONG_STRUCTURE_OPTIONS) {
    const initial = createSongSketch(source, structure, 73000);
    assert.deepEqual(createSongSketch(source, structure, 73000), initial);
    const alternative = createSongSketch(source, structure, 73001);
    assert.notDeepEqual(alternative.map((section) => sectionSignature(section.loop)), initial.map((section) => sectionSignature(section.loop)));
    const keptIndex = initial.findIndex((section) => section.songSection?.kept);
    const index = initial.findIndex((section) => !section.songSection?.kept && section.loop.melody.length && section.loop.bass.length);
    assert.ok(keptIndex >= 0 && index >= 0);
    assert.deepEqual(developSongSection(initial, keptIndex, "strong", keepNone, 73010), initial);
    assert.deepEqual(developSongSection(initial, index, "strong", keepAll, 73010), initial);
    const snapshot = structuredClone(initial);
    for (const strength of ["subtle", "moderate", "strong"] as const) {
      for (let mask = 0; mask < 16; mask++) {
        const keep = Object.fromEntries(layers.map((layer, bit) => [layer, Boolean(mask & (1 << bit))])) as unknown as LayerToggles;
        const developed = developSongSection(initial, index, strength, keep, 73010);
        assert.deepEqual(developSongSection(initial, index, strength, keep, 73010), developed);
        for (const layer of layers) {
          if (keep[layer]) assert.deepEqual(developed[index].loop[layer], initial[index].loop[layer]);
        }
        assert.equal(developed[index].id, initial[index].id);
        assert.equal(developed[index].songSection?.sketchSeed, 73000);
        for (const [otherIndex, section] of initial.entries()) {
          if (otherIndex !== index) assert.deepEqual(developed[otherIndex], section);
        }
        assertBounded(developed[index].loop);
        assert.deepEqual(normalizeSavedLoop(developed[index]), developed[index]);
      }
    }
    assert.deepEqual(initial, snapshot);
  }
});

test("different sketch seeds produce distinct actual arrangements from fixed material", (context) => {
  const source = generateLoop({ ...DEFAULT_SETTINGS, key: "G", mood: "Bright", section: "chorus" }, 70205);
  const counts: Record<string, number> = {};
  for (const structure of SONG_STRUCTURE_OPTIONS) {
    const variants = Array.from({ length: 8 }, (_, index) => createSongSketch(source, structure, 73900 + index));
    const signatures = variants.map((sections) => JSON.stringify(sections.map((entry) => [...sectionSignature(entry.loop)].sort())));
    counts[structure] = new Set(signatures).size;
    assert.ok(counts[structure] >= 6);
  }
  context.diagnostic(`Distinct musical arrangements across eight seeds: ${JSON.stringify(counts)}`);
});

test("sparse and single-layer source ideas retain participation and nonempty motifs", () => {
  for (const [index, layer] of layers.entries()) {
    const source = generateLoop({
      ...DEFAULT_SETTINGS, mood: "Calm", length: 2, section: "outro", tempo: 60,
      layers: { ...keepNone, [layer]: true },
      sequence: { ...DEFAULT_SETTINGS.sequence, density: "low", groove: "triplet" },
    }, 74000 + index);
    const snapshot = structuredClone(source);
    for (const structure of SONG_STRUCTURE_OPTIONS) {
      const sections = createSongSketch(source, structure, 74100 + index);
      for (const entry of sections) {
        assertBounded(entry.loop);
        assert.ok(layerEvents(entry.loop, layer).length > 0, `${layer} motif in ${entry.name}`);
        for (const other of layers) {
          if (other !== layer) assert.equal(layerEvents(entry.loop, other).length, 0);
        }
      }
    }
    assert.deepEqual(source, snapshot);
  }
});

test("authored source gestures and legacy boundary spill are preserved in the source snapshot", () => {
  const source = generateLoop({ ...DEFAULT_SETTINGS, length: 2, section: "chorus", layers: { ...keepNone, bass: true } }, 74400);
  source.bass = [
    { id: "authored-call", pitch: 45, time: 0.15, duration: 0.19, velocity: 0.91, articulation: "manual" },
    { id: "authored-answer", pitch: 48, time: 0.87, duration: 0.22, velocity: 0.64, articulation: "manual" },
    { id: "authored-return", pitch: 45, time: 2.67, duration: 0.3, velocity: 0.78, articulation: "manual" },
    { id: "legacy-spill", pitch: 40, time: 7.8, duration: 0.7, velocity: 0.7 },
  ];
  const snapshot = structuredClone(source);
  const sections = createSongSketch(source, "minimal", 74401);
  const kept = sections.find((entry) => entry.songSection?.kept)!;
  assert.deepEqual(kept.loop, snapshot);
  assert.deepEqual(source, snapshot);
  for (const entry of sections.filter((section) => !section.songSection?.kept)) assertBounded(entry.loop);
  assert.ok(sections.some((entry) => entry.name === "Final Chorus" && entry.loop.bass.some((note) => note.id === "authored-call" && note.pitch === 45)));
  assert.deepEqual(normalizeSavedLoop(kept), kept);
});

test("full sketch MIDI retains the canonical events and section endpoints", () => {
  const source = generateLoop({ ...DEFAULT_SETTINGS, mood: "Intense", key: "A", scale: "Minor", tempo: 145,
    sequence: { ...DEFAULT_SETTINGS.sequence, groove: "swing" } }, 75000);
  const sections = createSongSketch(source, "standard", 75001);
  let beat = 0;
  const expected: string[] = [];
  const markers: [string, number][] = [];
  for (const section of sections) {
    markers.push([section.name, beat * MIDI_TICKS_PER_BEAT]);
    for (const event of getPerformanceEvents(section.loop, beat).filter((event) => event.velocity > 0)) {
      const ticks = Math.round(event.time * MIDI_TICKS_PER_BEAT);
      const gate = Math.max(1, Math.round((event.time + event.duration) * MIDI_TICKS_PER_BEAT) - ticks);
      expected.push(`${event.layer}:${event.pitch}:${ticks}:${gate}:${Math.floor(Math.max(1 / 127, event.velocity) * 127)}`);
    }
    beat += section.loop.totalBeats;
  }
  const midi = new Midi(createArrangementMidi(sections).toArray());
  const actual = midi.tracks.flatMap((track) => track.notes.map((note) =>
    `${track.name.split(" ")[0].toLowerCase()}:${note.midi}:${note.ticks}:${note.durationTicks}:${Math.round(note.velocity * 127)}`));
  assert.deepEqual(actual.sort(), expected.sort());
  assert.equal(midi.header.meta.find((meta) => meta.text === "LoopForge end")?.ticks, beat * MIDI_TICKS_PER_BEAT);
  assert.deepEqual(midi.header.meta.filter((meta) => meta.text !== "LoopForge end").map((meta) => [meta.text, meta.ticks]), markers);
  assert.equal(getArrangementSeconds(sections), Math.round(beat * 60 / source.settings.tempo));
  assert.equal(midi.header.tempos.length, 1);
  assert.ok(midi.tracks.filter((track) => track.name.startsWith("Drums")).every((track) => track.channel === 9));
});
