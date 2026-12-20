import assert from "node:assert/strict";
import { test } from "node:test";
import { Chord, Note } from "tonal";
import { DEFAULT_SETTINGS, KEY_OPTIONS } from "../src/music/constants";
import { buildProgression, getHarmonicContext, type ExperimentalHarmony } from "../src/music/harmony";
import { createRandomStream } from "../src/music/random";
import type { ChordEvent, LoopSettings } from "../src/music/types";

function progression(settings: LoopSettings, seed: number, strategy?: ExperimentalHarmony, existing?: ChordEvent[]) {
  return buildProgression(getHarmonicContext(settings), settings, createRandomStream(seed, "chords"), "test", existing, strategy);
}

test("a local dominant or its tritone substitute leads by semitone into the actual target", () => {
  const rising = progression(DEFAULT_SETTINGS, 0, "approach");
  assert.equal(rising[1].symbol, "D7/F#");
  assert.equal(rising[1].harmonicFunction, "V/V");
  assert.equal(rising[1].bassNote + 1, rising[2].bassNote);
  assert.equal(rising[2].root, "G");

  const falling = progression({ ...DEFAULT_SETTINGS, mood: "Dark", length: 2 }, 0, "approach");
  assert.equal(falling[1].symbol, "Bb7");
  assert.equal(falling[1].harmonicFunction, "subV/vi");
  assert.equal(falling[1].bassNote - 1, falling[0].bassNote);
  assert.equal(falling[0].root, "A");
});

test("a shared bass supports parallel-mode shifts and a two-bar outro avoids a pending turnaround", () => {
  const settings: LoopSettings = { ...DEFAULT_SETTINGS, mood: "Dark", scale: "Minor" };
  const pedal = progression(settings, 0, "pedal");
  assert.deepEqual(pedal.map(({ symbol }) => symbol), ["Cm", "F/C", "Fm/C", "Abadd9"]);
  assert.deepEqual(pedal.map(({ bassNote }) => bassNote), [36, 36, 36, 44]);
  const outro: LoopSettings = { ...settings, length: 2, section: "outro" };
  assert.deepEqual(progression(outro, 0, "approach"), progression(outro, 0, "pedal"));
});

test("experimental plans retain timing, complete voicings, bass clearance and exact harmonic intent on reroll", () => {
  let seed = 891;
  for (const key of KEY_OPTIONS) for (const scale of ["Major", "Minor"] as const) for (const length of [2, 4] as const) {
    const settings: LoopSettings = {
      ...DEFAULT_SETTINGS, key, scale, length,
      section: length === 2 ? "chorus" : "bridge",
      mood: (["Sparse", "Intense", "Calm", "Bright", "Dark", "Balanced"] as const)[seed % 6],
      sequence: { ...DEFAULT_SETTINGS.sequence, register: (["low", "mid", "high", "wide"] as const)[seed % 4] },
    };
    const reference = progression(settings, seed);
    for (const strategy of ["pedal", "approach"] as const) {
      const chords = progression(settings, seed, strategy);
      assert.equal(chords.length, reference.length);
      assert.equal(chords[0].symbol, reference[0].symbol);
      const rerolled = progression(settings, seed + 1, strategy, chords);
      for (const [index, span] of chords.entries()) {
        const { notes, ...intent } = span;
        const { notes: rerolledNotes, ...rerolledIntent } = rerolled[index];
        assert.deepEqual(rerolledIntent, intent);
        assert.equal(span.time, reference[index].time);
        assert.equal(span.duration, reference[index].duration);
        assert.deepEqual(span.tones, Chord.get(span.symbol.split("/")[0]).notes);
        const pitches = new Set(span.tones.map(Note.chroma));
        assert.ok(pitches.has(span.bassNote % 12));
        for (const performance of [notes, rerolledNotes]) {
          assert.ok(performance.every((note) => note.pitch > span.bassNote && note.pitch === Note.midi(note.note!)));
          for (const time of new Set(performance.map((note) => note.time))) {
            assert.deepEqual(new Set(performance.filter((note) => note.time === time).map((note) => note.pitch % 12)), pitches);
          }
        }
      }
    }
    seed++;
  }
});
