import assert from "node:assert/strict";
import { test } from "node:test";
import { Chord, Note, VoiceLeading } from "tonal";
import { DEFAULT_SETTINGS, KEY_OPTIONS } from "../src/music/constants";
import { transposeGeneratedLoop } from "../src/music/editor";
import { generateLoop, rerollGeneratedLoopLayer } from "../src/music/generator";
import { parseMusicalDocument } from "../src/music/musicalDocument";
import type { ChordEvent, GeneratedLoop, LoopSettings, TimedNote } from "../src/music/types";

const moods = ["Balanced", "Dark", "Bright", "Sparse", "Intense", "Calm"] as const;
const registers = ["low", "mid", "high", "wide"] as const;
const densities = ["low", "medium", "high"] as const;

function pitchClasses(tones: string[]): number[] {
  return [...new Set(tones.map((tone) => Note.chroma(tone)!))].sort((a, b) => a - b);
}

function chordAt(loop: GeneratedLoop, time: number): ChordEvent {
  return loop.chords.findLast((chord) => chord.time <= time) ?? loop.chords[0];
}

function firstAttack(chord: ChordEvent): TimedNote[] {
  return chord.notes.filter((note) => note.time === chord.time);
}

function isChordTone(pitch: number, chord: ChordEvent): boolean {
  return chord.tones.some((tone) => Note.chroma(tone) === pitch % 12);
}

test("generated harmony preserves complete chord identities, spacing, and intent across the supported settings", (t) => {
  let index = 0;
  let motion = 0;
  let referenceMotion = 0;
  let transitions = 0;
  let commonTones = 0;
  let retained = 0;
  let structuralMelody = 0;
  let anchoredMelody = 0;
  let melodicTensions = 0;
  let resolvedTensions = 0;
  let melodicMoves = 0;
  let moderateMoves = 0;
  let clearMelody = 0;
  let melodyNotes = 0;
  let bassAnchors = 0;
  let bassOnIntent = 0;
  let bassNotes = 0;
  let nonRootBass = 0;
  let clearBass = 0;

  for (const key of KEY_OPTIONS) {
    for (const scale of ["Major", "Minor"] as const) {
      for (const mood of moods) {
        const settings: LoopSettings = {
          ...DEFAULT_SETTINGS,
          key, scale, mood, tempo: [60, 110, 180][index % 3],
          length: index % 2 === 0 ? 2 : 4,
          section: index % 3 === 0 ? "bridge" : index % 3 === 1 ? "chorus" : "verse",
          sequence: {
            ...DEFAULT_SETTINGS.sequence, density: densities[Math.floor(index / 2) % 3],
            register: registers[index % registers.length], groove: ["straight", "swing", "triplet"][index % 3] as LoopSettings["sequence"]["groove"],
          },
        };
        const loop = generateLoop(settings, 13067 + index++);
        assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(loop))), loop);

        for (const [chordIndex, chord] of loop.chords.entries()) {
          const identity = Chord.get(chord.symbol.split("/")[0]);
          assert.ok(!identity.empty, `Unknown generated chord ${chord.symbol}`);
          assert.equal(Note.chroma(identity.tonic!), Note.chroma(chord.root));
          assert.deepEqual(pitchClasses(chord.tones), pitchClasses(identity.notes));
          const attack = firstAttack(chord);
          const pitches = attack.map((note) => note.pitch);
          assert.deepEqual(pitchClasses(attack.map((note) => note.note!)), pitchClasses(chord.tones));
          assert.ok(pitches.every((pitch, i) => i === 0 || pitch > pitches[i - 1]), chord.symbol);
          assert.ok(pitches[pitches.length - 1] - pitches[0] <= 24, chord.symbol);
          assert.ok(chord.bassNote < pitches[0], chord.symbol);

          const previous = loop.chords[(chordIndex + loop.chords.length - 1) % loop.chords.length];
          if (previous) {
            const previousAttack = firstAttack(previous);
            motion += VoiceLeading.distance(previousAttack.map((note) => note.note!), attack.map((note) => note.note!))!;
            referenceMotion += VoiceLeading.distance(previous.tones.map((tone) => `${tone}4`), chord.tones.map((tone) => `${tone}4`))!;
            transitions++;
            for (const note of previousAttack) {
              if (isChordTone(note.pitch, chord)) {
                commonTones++;
                if (pitches.includes(note.pitch)) retained++;
              }
            }
          }
        }

        for (const [noteIndex, note] of loop.melody.entries()) {
          const chord = chordAt(loop, note.time);
          melodyNotes++;
          if (note.pitch > Math.max(...firstAttack(chord).map((voice) => voice.pitch))) clearMelody++;
          if (Math.abs(note.nominalTime! % 2) < 1e-8) {
            structuralMelody++;
            if (isChordTone(note.pitch, chord)) anchoredMelody++;
          }
          const next = loop.melody[noteIndex + 1];
          if (next) {
            melodicMoves++;
            if (Math.abs(next.pitch - note.pitch) <= 7) moderateMoves++;
            if (!isChordTone(note.pitch, chord)) {
              melodicTensions++;
              if (Math.abs(next.pitch - note.pitch) <= 2 && isChordTone(next.pitch, chordAt(loop, next.time))) {
                resolvedTensions++;
              }
            }
          }
          for (const span of loop.chords) {
            if (span.time > note.time && span.time < note.time + note.duration - 1e-8) {
              assert.ok(isChordTone(note.pitch, span), "An incompatible old harmony should release at the change");
            }
          }
        }
        let previousBassChord: ChordEvent | undefined;
        for (const note of loop.bass) {
          const chord = chordAt(loop, note.time);
          bassNotes++;
          if (note.pitch % 12 !== Note.chroma(chord.root)) nonRootBass++;
          if (note.pitch < Math.min(...firstAttack(chord).map((voice) => voice.pitch))) clearBass++;
          if (chord !== previousBassChord) {
            bassAnchors++;
            if (note.pitch === chord.bassNote) bassOnIntent++;
          }
          previousBassChord = chord;
        }
      }
    }
  }

  assert.equal(index, 144);
  t.diagnostic(`${transitions} cyclic transitions: average voice motion ${(motion / transitions).toFixed(2)} semitones, fixed-octave reference ${(referenceMotion / transitions).toFixed(2)}; common tones retained ${retained}/${commonTones}`);
  t.diagnostic(`Structural melody ${anchoredMelody}/${structuralMelody}; resolved tensions ${resolvedTensions}/${melodicTensions}; moves of a fifth or less ${moderateMoves}/${melodicMoves}; above chord voices ${clearMelody}/${melodyNotes}`);
  t.diagnostic(`Bass anchors ${bassOnIntent}/${bassAnchors}; non-root bass notes ${nonRootBass}/${bassNotes}; below chord voices ${clearBass}/${bassNotes}`);
  assert.ok(motion < referenceMotion * 0.95, `Movement ${motion / transitions} vs ${referenceMotion / transitions} semitones`);
  assert.ok(retained / commonTones > 0.45, `Common tones retained ${retained}/${commonTones}`);
  assert.ok(anchoredMelody / structuralMelody > 0.85, `Structural melody ${anchoredMelody}/${structuralMelody}`);
  assert.ok(melodicTensions > melodyNotes * 0.04, "Melodies should include purposeful non-chord notes");
  assert.ok(resolvedTensions / melodicTensions > 0.9, `Resolved tensions ${resolvedTensions}/${melodicTensions}`);
  assert.ok(moderateMoves / melodicMoves > 0.9, "Most melodic motion should remain within a fifth");
  assert.ok(clearMelody / melodyNotes > 0.9, "Melody should generally have room above chord voicings");
  assert.equal(bassOnIntent, bassAnchors);
  assert.ok(nonRootBass / bassNotes > 0.2, "Bass should make meaningful non-root movements");
  assert.ok(clearBass / bassNotes > 0.95, "Bass should generally remain below chord voicings");
});

test("mood shapes progression vocabulary and repeated seeds produce diverse, reproducible ideas", (t) => {
  let extended = 0;
  let simple = 0;
  let inversions = 0;
  let pedals = 0;
  let borrowed = 0;
  let total = 0;
  const rootsByMood = new Map<string, Set<string>>();
  const extensionsByMood = new Map<string, number>();
  for (const mood of moods) {
    const signatures = new Set<string>();
    let colored = 0;
    for (let seed = 41; seed < 65; seed++) {
      const loop = generateLoop({ ...DEFAULT_SETTINGS, mood }, seed);
      signatures.add(loop.chords.map((chord) => chord.root).join("-"));
      for (const [index, chord] of loop.chords.entries()) {
        const chordSize = pitchClasses(chord.tones).length;
        if (chordSize > 3) { extended++; colored++; }
        else simple++;
        const bassClass = chord.bassNote % 12;
        if (bassClass !== Note.chroma(chord.root)) {
          if (isChordTone(chord.bassNote, chord)) inversions++;
        }
        const previous = loop.chords[index - 1];
        if (previous && previous.root !== chord.root && previous.bassNote === chord.bassNote) pedals++;
        if (chord.tones.some((tone) => ![0, 2, 4, 5, 7, 9, 11].includes(Note.chroma(tone)!))) borrowed++;
        total++;
      }
    }
    rootsByMood.set(mood, signatures);
    extensionsByMood.set(mood, colored);
    assert.ok(signatures.size >= 3, `${mood} has only ${signatures.size} root progressions`);
  }
  assert.ok(extended > total * 0.12 && simple > total * 0.35);
  assert.ok(inversions > 0);
  assert.ok(pedals > 0);
  assert.ok(borrowed > 0);
  assert.ok(extensionsByMood.get("Sparse")! < extensionsByMood.get("Calm")!);
  assert.notDeepEqual(rootsByMood.get("Dark"), rootsByMood.get("Bright"));
  t.diagnostic(`${total} spans: ${extended} extended, ${simple} three-tone chords, ${inversions} inversions, ${pedals} shared bass transitions, ${borrowed} altered scale chords`);
  t.diagnostic(moods.map((mood) => `${mood}: ${rootsByMood.get(mood)!.size} root sequences and ${extensionsByMood.get(mood)} extensions`).join("; "));
});

test("chord rerolls retain harmonic intent and independent parts", () => {
  const idea = generateLoop({ ...DEFAULT_SETTINGS, key: "Eb", mood: "Calm", scale: "Minor" }, 88041);
  const existing = parseMusicalDocument(JSON.parse(JSON.stringify(idea)));
  const varied = rerollGeneratedLoopLayer(existing, DEFAULT_SETTINGS, "chords");
  assert.deepEqual(varied, rerollGeneratedLoopLayer(existing, DEFAULT_SETTINGS, "chords"));
  const intent = (loop: GeneratedLoop) => loop.chords.map(({ root, tones, bassNote, time, duration }) => ({ root, tones, bassNote, time, duration }));
  assert.deepEqual(intent(varied), intent(existing));
  assert.deepEqual(varied.melody, existing.melody);
  assert.deepEqual(varied.bass, existing.bass);
  assert.deepEqual(varied.drums, existing.drums);
  assert.equal(varied.generation?.seed, existing.generation?.seed);
  assert.equal(varied.generation?.layerRevisions.chords, 1);
  assert.notDeepEqual(varied.chords.map((chord) => firstAttack(chord).map((note) => note.pitch)),
    existing.chords.map((chord) => firstAttack(chord).map((note) => note.pitch)));
  assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(varied))), varied);
});

test("older harmonic labels and edited spans can receive deterministic new layer revisions", () => {
  const source = generateLoop({ ...DEFAULT_SETTINGS, key: "G", length: 2 }, 41);
  const original = {
    ...source,
    generation: { ...source.generation!, engineVersion: "2.0.0", layerRevisions: { chords: 2, melody: 0, bass: 1, drums: 0 } },
    chords: [{
      ...source.chords[0], symbol: "I (G-B-D)", root: "G", quality: "major", harmonicFunction: "I",
      tones: ["G", "B", "D"], bassNote: 43, edited: true,
      notes: [62, 67, 71].map((pitch, index) => ({
        id: `legacy-g-${index}`, pitch, note: Note.fromMidi(pitch), time: 0, duration: 4, velocity: 0.55,
      })),
    }],
  };
  const old = parseMusicalDocument(JSON.parse(JSON.stringify(original)));
  assert.deepEqual(old, original);
  const bass = rerollGeneratedLoopLayer(old, DEFAULT_SETTINGS, "bass");
  assert.deepEqual(bass, rerollGeneratedLoopLayer(old, DEFAULT_SETTINGS, "bass"));
  assert.equal(bass.bass[0].pitch, 43);
  assert.deepEqual(bass.chords, old.chords);
  assert.deepEqual(bass.melody, old.melody);
  assert.equal(bass.generation!.seed, old.generation!.seed);
  assert.notEqual(bass.generation!.engineVersion, old.generation!.engineVersion);
  assert.equal(bass.generation!.layerRevisions.bass, 2);
  const legacy = { ...old, generation: undefined, chords: [] };
  assert.deepEqual(rerollGeneratedLoopLayer(legacy, DEFAULT_SETTINGS, "melody"),
    rerollGeneratedLoopLayer(legacy, DEFAULT_SETTINGS, "melody"));
});

test("lead-sheet chord identities and slash bass transpose and persist with their musical events", () => {
  const source = generateLoop(DEFAULT_SETTINGS, 96);
  assert.ok(source.chords.some((chord) => chord.symbol.includes("/")));
  const loop = transposeGeneratedLoop(source, 2);
  assert.equal(loop.settings.key, "D");
  for (const [i, chord] of loop.chords.entries()) {
    const previous = source.chords[i];
    assert.equal(chord.bassNote, previous.bassNote + 2);
    assert.deepEqual(chord.notes.map((note) => note.pitch), previous.notes.map((note) => note.pitch + 2));
    assert.deepEqual(pitchClasses(Chord.get(chord.symbol.split("/")[0]).notes), pitchClasses(chord.tones));
    const bass = Chord.get(chord.symbol).bass;
    if (bass) assert.equal(Note.chroma(bass), chord.bassNote % 12);
  }
  assert.deepEqual(parseMusicalDocument(JSON.parse(JSON.stringify(loop))), loop);
});
