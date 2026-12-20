import { Note } from "tonal";
import { applyGrooveToBeat } from "./groove";
import { nominalPosition } from "./grooveIdentity";
import type { ExperimentalHarmony } from "./harmony";
import { responsePitch } from "./partHarmony";
import { createRandomStream } from "./random";
import type { ChordEvent, CompositionMode, DrumEvent, GeneratedLoop, LayerToggles, LoopSettings, MusicalEvent, TimedNote } from "./types";

export const EXPERIMENTAL_ENGINE_VERSION = "8.0.0";
export type Treatment = ExperimentalHarmony | "exchange" | "mirror" | "cross" | "space";
type Line = "melody" | "bass";

export function withComposition(settings: LoopSettings, composition: CompositionMode): LoopSettings {
  if ((settings.composition ?? "standard") === composition) return settings;
  const { composition: _previous, ...rest } = settings;
  return composition === "standard" ? rest : { ...rest, composition };
}

// Choose one foreground idea. New harmony is eligible only before generating
// the parts. A kept line can still supply the call for a different player.
export function chooseTreatment(settings: LoopSettings, seed: number, keep?: LayerToggles): Treatment | undefined {
  if (settings.composition !== "experimental") return;
  const { mood, layers } = settings;
  const quiet = mood === "Calm" || mood === "Sparse";
  const rhythmic = mood === "Intense" || settings.sequence.style === "syncopated";
  const line = (layers.melody && !keep?.melody) || (layers.bass && !keep?.bass);
  const percussion = layers.drums && !keep?.drums;
  const chord = layers.chords && !keep?.chords;
  // Repeated entries weight the draw without consuming another random stream.
  const choices: Treatment[] = [];
  if (!keep && (chord || layers.bass)) {
    choices.push("pedal", "approach", quiet || mood === "Dark" ? "pedal" : "approach");
  }
  if (line && layers.bass && layers.melody) choices.push("exchange", "exchange", "exchange");
  if (line) choices.push("mirror", mood === "Bright" || quiet ? "mirror" : "cross");
  if (percussion || line) {
    choices.push("cross");
    if (rhythmic && !quiet) choices.push("cross", "cross");
  }
  if (chord || percussion) {
    choices.push("space");
    if (quiet) choices.push("space", "space", "space");
  }
  if (choices.length) return choices[Math.floor(createRandomStream(seed, "composition:decision")() * choices.length)];
}

function atBeat<T extends MusicalEvent>(event: T, beat: number, end: number, loop: GeneratedLoop): T {
  const time = applyGrooveToBeat(beat, loop.settings.sequence.groove);
  return { ...event, time, nominalTime: beat, grooveOffset: time - beat, expressiveOffset: 0,
    duration: Math.min(event.duration, end - time) };
}

function inBar(event: MusicalEvent, start: number): boolean {
  return event.time >= start && event.time < start + 4;
}

function playableLine(notes: TimedNote[], loop: GeneratedLoop): boolean {
  return notes.every((note, i) => note.velocity > 0 && note.nominalTime !== undefined && note.articulation
    && note.articulation !== "manual" && note.time + note.duration <= loop.totalBeats + 1e-8
    && (!i || notes[i - 1].time + notes[i - 1].duration <= note.time + 1e-8));
}

function spanAt(loop: GeneratedLoop, time: number): ChordEvent | undefined {
  return loop.chords.find((span) => span.time <= time && time < span.time + span.duration);
}

function consonant(loop: GeneratedLoop, note: TimedNote): boolean {
  return !!spanAt(loop, note.time)?.tones.some((tone) => Note.chroma(tone) === note.pitch % 12);
}

// The response uses existing event slots. Follow the call's relative motion,
// reversed around the new first pitch for a mirror. Fit each note to the
// sounding harmony and release it before the next change, rest or attack.
function answer(loop: GeneratedLoop, layer: Line, start: number, treatment: Treatment, call: TimedNote[],
  pattern: number[]): TimedNote[] {
  const line = loop[layer];
  const phrase = line.filter((note) => inBar(note, start));
  if (!phrase.length || !call.length || !playableLine(line, loop)) return line;
  const previous = line[line.indexOf(phrase[0]) - 1];
  // Never move the resolution of a prepared tension or replace a tied voice.
  if (previous && (!consonant(loop, previous) || previous.time + previous.duration > start + 1e-8)) return line;
  const attacks = pattern.filter((offset) => offset >= 0 && offset < 3.9).slice(0, phrase.length);
  if (!attacks.length) return line;
  const beats = attacks.map((offset) => start + offset);
  const times = beats.map((beat) => applyGrooveToBeat(beat, loop.settings.sequence.groove));
  const response: TimedNote[] = [];
  for (const [i, beat] of beats.entries()) {
    const span = spanAt(loop, times[i]);
    if (!span?.tones.length || span.edited || (i && times[i] <= times[i - 1] + 0.05)) return line;
    const anchor = layer === "bass" && (!i || spanAt(loop, times[i - 1]) !== span);
    const source = call[i % call.length];
    const motion = (source.pitch - call[0].pitch) * (treatment === "mirror" ? -1 : 1);
    const pivot = response[0]?.pitch ?? phrase[0].pitch;
    const pitch = anchor ? span.bassNote : responsePitch(span, layer, loop.settings.sequence.register,
      pivot + motion, response[i - 1]?.pitch ?? previous?.pitch);
    const end = Math.min(times[i + 1] ?? start + 4, span.time + span.duration);
    const duration = source.duration * (treatment === "mirror" ? 1.35 : 1);
    response.push(atBeat({ ...phrase[i], duration, pitch, note: Note.fromMidi(pitch) }, beat, end, loop));
  }
  return [...line.filter((note) => note.time < start), ...response, ...line.filter((note) => note.time >= start + 4)];
}

// Expose the first half of a bass or melody phrase, then let its partner
// answer. Harmonic changes and existing approach/resolution pairs take priority.
function leaveRoom(loop: GeneratedLoop, layer: Line, start: number): TimedNote[] {
  const notes = loop[layer];
  if (!playableLine(notes, loop)) return notes;
  return notes.filter((note, i) => {
    if (!inBar(note, start) || nominalPosition(note) < start + 2) return true;
    const previous = notes[i - 1];
    return !previous || previous.time < start || spanAt(loop, previous.time) !== spanAt(loop, note.time)
      || !consonant(loop, previous) || !consonant(loop, note);
  });
}

function acrossPulse(loop: GeneratedLoop, start: number, offsets: number[]): DrumEvent[] {
  const hats = loop.drums.filter((hit) => inBar(hit, start) && hit.instrument === "hihat" && hit.articulation === "hit");
  if (!hats.length) return loop.drums;
  const others = loop.drums.filter((hit) => !hats.includes(hit));
  const moved = hats.slice(0, offsets.length).map((hit, i) => atBeat(hit, start + offsets[i], start + 4, loop));
  return [...others, ...moved].sort((a, b) => a.time - b.time);
}

function openSpace(loop: GeneratedLoop, keep: LayerToggles, start: number): GeneratedLoop {
  // Let the lower voices speak first. The top note answers in a gap between
  // melodic attacks, keeping the original release and harmonic span.
  const chords = keep.chords ? loop.chords : loop.chords.map((span) => {
    if (span.edited || span.time < start || span.time >= start + 4
      || span.notes.some((note) => note.articulation === "delayed")) return span;
    const opening = span.notes.filter((note) => note.time === span.time);
    if (opening.length < 2) return span;
    const top = opening.reduce((a, b) => a.pitch > b.pitch ? a : b);
    const end = top.time + top.duration;
    const gap = [1.5, 1, 0.5].map((offset) => span.time + offset).find((beat) => {
      const time = applyGrooveToBeat(beat, loop.settings.sequence.groove);
      return time < end - 0.2 && !loop.melody.some((note) => Math.abs(note.time - time) < 0.15);
    });
    if (gap === undefined) return span;
    const delayed = atBeat({ ...top, articulation: "delayed" }, gap, end, loop);
    return { ...span, notes: span.notes.map((note) => note === top ? delayed : note)
      .sort((a, b) => a.time - b.time) };
  });
  const drums = keep.drums ? loop.drums : loop.drums.filter((hit) =>
    hit.articulation !== "hit" || !inBar(hit, start) || hit.instrument === "snare" || nominalPosition(hit) < start + 2);
  return { ...loop, chords, drums: drums.length ? drums : loop.drums };
}

/** Reinterpret answer bars before the shared pocket and articulation stage. */
export function developAnswers(candidate: GeneratedLoop, treatment: Treatment | undefined, keep: LayerToggles,
  moderate: boolean): GeneratedLoop {
  if (!treatment || treatment === "approach" || treatment === "pedal") return candidate;
  let loop = candidate;
  const quiet = loop.settings.mood === "Calm" || loop.settings.mood === "Sparse";
  const pulse = loop.settings.sequence.groove === "triplet" ? [0, 4 / 3, 8 / 3] : [0, 1.5, 3];
  for (let start = moderate ? loop.totalBeats - 4 : 4; start < loop.totalBeats; start += 8) {
    if (treatment === "space") {
      loop = openSpace(loop, keep, start);
      continue;
    }
    if (treatment === "cross" && !keep.drums) loop = { ...loop, drums: acrossPulse(loop, start, pulse) };
    const bassFirst = treatment === "cross" || (treatment === "mirror" && loop.settings.mood === "Dark");
    const useBass = keep.melody || !loop.melody.length || (bassFirst && !keep.bass && loop.bass.length > 0);
    const layer: Line = useBass ? "bass" : "melody";
    if (keep[layer] || !loop[layer].length) continue;
    const caller: Line = layer === "melody" ? "bass" : "melody";
    const exchange = treatment === "exchange";
    const call = exchange
      ? loop[caller].filter((note) => inBar(note, start) && nominalPosition(note) < start + 2 && note.velocity > 0)
      : loop[layer].filter((note) => inBar(note, start - 4));
    if (!call.length) continue;
    const pattern = treatment === "cross" ? pulse : call.slice(0, exchange ? 3 : 4).map((note) => {
      const relative = nominalPosition(note) - nominalPosition(call[0]);
      return exchange ? 2 + relative : (quiet ? 1 : 0.5) + relative * (quiet ? 1.5 : 1);
    });
    // Kept players cannot yield the second half of a bar. Shift the answer
    // as a unit only when that avoids attacks without losing the fragment.
    if (exchange && keep[caller]) {
      const step = loop.settings.sequence.groove === "triplet" ? 1 / 3 : 0.5;
      const crowding = (delay: number) => pattern.reduce((score, offset) => {
        const time = applyGrooveToBeat(start + offset + delay, loop.settings.sequence.groove);
        return score + (loop[caller].some((note) => Math.abs(note.time - time) < 0.12) ? 1 : 0);
      }, 0);
      if (pattern.every((offset) => offset + step < 3.9) && crowding(step) < crowding(0)) {
        for (let i = 0; i < pattern.length; i++) pattern[i] += step;
      }
    }
    const response = answer(loop, layer, start, treatment, call, pattern);
    if (response === loop[layer]) continue;
    const support = exchange && !keep[caller] ? leaveRoom(loop, caller, start) : loop[caller];
    loop = { ...loop, [layer]: response, [caller]: support };
  }
  return loop;
}
