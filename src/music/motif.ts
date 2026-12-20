import { Note } from "tonal";
import { applyGrooveToBeat, getRhythmicStepCount } from "./groove";
import { getChordScaleNotes, getHarmonicContext } from "./harmony";
import type { RandomSource } from "./random";
import type { ChordEvent, GeneratedLoop, TimedNote, VariationStrength } from "./types";

interface PhraseIdentity {
  bar: number;
  onsets: number[];
  performedOnsets: number[];
  intervals: number[];
  contour: number[];
  gates: number[];
  accents: number[];
  register: [number, number] | null;
}

/** A transient description of the canonical idea, derived whenever it is needed. */
export interface MusicalIdentity {
  fingerprint: string;
  motifId: string;
  harmony: { rootInterval: number; quality: string; intervals: number[]; harmonicFunction?: string; bassInterval: number; time: number; duration: number }[];
  melody: PhraseIdentity[];
  bass: PhraseIdentity[];
  drums: { instrument: string; time: number; nominalTime: number; accent: number }[];
}

function sortedNotes(notes: TimedNote[]): TimedNote[] {
  return [...notes].sort((a, b) => a.time - b.time || a.pitch - b.pitch);
}

function inBar(notes: TimedNote[], bar: number): TimedNote[] {
  return notes.filter((note) => note.time >= bar * 4 && note.time < (bar + 1) * 4);
}

function describePhrase(notes: TimedNote[], bar: number): PhraseIdentity {
  const phrase = inBar(notes, bar);
  const intervals = phrase.slice(1).map((note, index) => note.pitch - phrase[index].pitch);
  return {
    bar,
    onsets: phrase.map((note) => (note.nominalTime ?? note.time) - bar * 4),
    performedOnsets: phrase.map((note) => note.time - bar * 4),
    intervals,
    contour: intervals.map(Math.sign),
    gates: phrase.map((note) => note.duration),
    accents: phrase.map((note) => note.velocity),
    register: phrase.length ? [Math.min(...phrase.map((note) => note.pitch)), Math.max(...phrase.map((note) => note.pitch))] : null,
  };
}

// Stable across property order and serialization, including manual edits to
// actual pitches, times, gates, dynamics and generation context.
function digest(value: unknown): string {
  const canonical = JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]))
    : item);
  let hash = 14695981039346656037n;
  for (const character of canonical) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(character.codePointAt(0)!)) * 1099511628211n);
  }
  return hash.toString(16).padStart(16, "0");
}

export function describeMusicalIdentity(loop: GeneratedLoop): MusicalIdentity {
  const melodyNotes = sortedNotes(loop.melody);
  const bassNotes = sortedNotes(loop.bass);
  const melody = Array.from({ length: loop.settings.length }, (_, bar) => describePhrase(melodyNotes, bar));
  const bass = Array.from({ length: loop.settings.length }, (_, bar) => describePhrase(bassNotes, bar));
  const tonic = Note.chroma(loop.settings.key);
  const harmony = loop.chords.map((span) => ({
    rootInterval: (Note.chroma(span.root) - tonic + 12) % 12,
    quality: span.quality,
    intervals: span.tones.map((tone) => (Note.chroma(tone) - Note.chroma(span.root) + 12) % 12).sort((a, b) => a - b),
    harmonicFunction: span.harmonicFunction,
    bassInterval: (span.bassNote - Note.chroma(span.root) + 12) % 12,
    time: span.time,
    duration: span.duration,
  }));
  const drums = loop.drums.map((hit) => ({ instrument: hit.instrument, time: hit.time, nominalTime: hit.nominalTime ?? hit.time, accent: hit.velocity }));
  const hook = melody.find((phrase) => phrase.onsets.length) ?? bass.find((phrase) => phrase.onsets.length);
  // The hook signature describes relative pitch and timing. Transposition and
  // performance changes leave it recognizable independently of absolute pitch.
  const signature = hook
    ? { intervals: hook.intervals, rhythm: hook.onsets.map((time) => Math.round((time - hook.onsets[0]) * 96)) }
    : { harmony, drums: drums.map(({ instrument, nominalTime }) => ({ instrument, nominalTime })) };
  return { fingerprint: `music-${digest(loop)}`, motifId: `motif-${digest(signature)}`, harmony, melody, bass, drums };
}

function chordAt(chords: ChordEvent[], time: number): ChordEvent | undefined {
  return [...chords].reverse().find((span) => span.time <= time) ?? chords[0];
}

function chordTones(chord: ChordEvent | undefined, scale: readonly string[]): Set<number> {
  const names = chord ? chord.tones.length ? chord.tones : [chord.root] : scale;
  return new Set(names.map(Note.chroma));
}

function performedTones(chord: ChordEvent, note: TimedNote, scale: readonly string[]): Set<number> {
  const intended = chordTones(chord, scale);
  if (!chord.edited) return intended;
  const sounding = new Set(chord.notes.filter((voice) => voice.time <= note.time && voice.time + voice.duration > note.time
    && voice.velocity > 0).map((voice) => voice.pitch % 12));
  // A manually reharmonized span can differ from its intended label. Actual
  // polyphony guides the answer, while an isolated voice or a rest still uses
  // the intended harmonic context.
  return sounding.size >= 2 ? sounding : intended;
}

function overlaps(left: TimedNote, right: TimedNote): boolean {
  return left.time < right.time + right.duration && right.time < left.time + left.duration;
}

function changedPitch(note: TimedNote, pitch: number): TimedNote {
  return pitch === note.pitch ? note : { ...note, pitch, note: Note.fromMidi(pitch) };
}

function pitchCandidates(tones: Set<number>, target: number): number[] {
  const minimum = Math.max(0, target - 12);
  const maximum = Math.min(127, target + 12);
  return Array.from({ length: maximum - minimum + 1 }, (_, index) => minimum + index).filter((pitch) => tones.has(pitch % 12));
}

function articulate(note: TimedNote, strength: VariationStrength, random: RandomSource, nextTime: number): TimedNote {
  const range = strength === "subtle" ? 0.035 : strength === "moderate" ? 0.055 : 0.08;
  const velocity = note.velocity === 0 ? 0 : Math.max(0.01, Math.min(1, note.velocity + (random() * 2 - 1) * range));
  // Preserve deliberate gaps and keep previously short gates positive. The
  // perturbation is symmetrical so repeated variations need not shrink gates.
  const available = nextTime - note.time;
  const minimum = Math.min(note.duration, 0.12, available);
  const duration = Math.max(minimum, Math.min(available, note.duration * (0.95 + random() * 0.1)));
  return { ...note, velocity, duration };
}

/** Repeat the call's relative pitch and rhythm as an answering phrase. */
function developResponse(
  call: TimedNote[], bar: number, loop: GeneratedLoop, random: RandomSource, prefix: string,
): TimedNote[] {
  const nominal = call.map((note) => note.nominalTime ?? note.time);
  const onsets = nominal.every((time, index) => time >= (bar - 1) * 4 && time < bar * 4
    && (!index || time > nominal[index - 1])) ? nominal : call.map((note) => note.time);
  const origin = onsets[0];
  const span = Math.max(...call.map((note, index) => onsets[index] - origin + note.duration));
  const ratio = Math.min(random() < 0.5 ? 0.75 : 1.25, 3.9 / span);
  const delay = ratio < 1 ? Math.min(0.5, (4 - span * ratio) / 2) : 0;
  const direction = random() < 0.5 ? -1 : 1;
  const transposition = direction * (random() < 0.5 ? 3 : 5);
  const start = bar * 4;
  const end = start + 4;
  const mapTime = (beat: number) => applyGrooveToBeat(beat, loop.settings.sequence.groove);
  const planned = call.map((note, index) => {
    const nominalTime = start + delay + (onsets[index] - origin) * ratio;
    const time = mapTime(nominalTime);
    const pitch = Math.max(0, Math.min(127, note.pitch + transposition));
    return {
      ...changedPitch(note, pitch),
      id: `${prefix}:response:${bar}:${index}`,
      time,
      nominalTime,
      grooveOffset: time - nominalTime,
      expressiveOffset: 0,
      duration: note.duration * ratio,
    };
  });
  return planned.map((note, index) => articulate(note, "strong", random, planned[index + 1]?.time ?? end));
}

// Move one weak answer attack by half a subdivision when the original rests
// allow it. Restrict movement to the existing nominal grid, so applying this
// transformation repeatedly cannot progressively displace the same attack.
function displaceResponse(phrase: TimedNote[], loop: GeneratedLoop, random: RandomSource): TimedNote[] {
  const step = 4 / getRhythmicStepCount(loop.settings.sequence);
  const candidates = phrase.slice(1, -1).flatMap((note, index) => {
    const nominalTime = note.nominalTime ?? note.time;
    if (Math.abs(nominalTime / step - Math.round(nominalTime / step)) > 1e-6 || Math.abs(nominalTime % 2) < 1e-6) return [];
    const previous = phrase[index];
    const next = phrase[index + 2];
    return [-step / 2, step / 2].flatMap((offset) => {
      const newNominal = nominalTime + offset;
      const time = applyGrooveToBeat(newNominal, loop.settings.sequence.groove);
      if (time < previous.time + previous.duration || time + note.duration > next.time) return [];
      return [{ ...note, time, nominalTime: newNominal, grooveOffset: time - newNominal, expressiveOffset: 0 }];
    });
  });
  if (!candidates.length) return phrase;
  const changed = candidates[Math.floor(random() * candidates.length)];
  return phrase.map((note) => note.id === changed.id ? changed : note);
}

function alternativeEnding(
  note: TimedNote, previous: TimedNote, next: TimedNote | undefined, tones: Set<number>, random: RandomSource,
): TimedNote {
  const alternatives = pitchCandidates(tones, note.pitch).filter((pitch) => pitch !== note.pitch
    && Math.abs(pitch - note.pitch) <= 5 && Math.abs(pitch - previous.pitch) <= 7
    && (!next || Math.abs(pitch - next.pitch) <= 7));
  if (!alternatives.length) return note;
  const score = (pitch: number) => Math.abs(pitch - note.pitch) + (next ? Math.abs(next.pitch - pitch) * 0.75 : 0) + random() * 3;
  const choice = alternatives.map((pitch) => ({ pitch, cost: score(pitch) })).sort((a, b) => a.cost - b.cost)[0];
  return changedPitch(note, choice.pitch);
}

function harmonizeMelody(
  planned: TimedNote[], chords: ChordEvent[], bass: TimedNote[], loop: GeneratedLoop, strength: VariationStrength,
): TimedNote[] {
  if (!chords.length) return planned;
  const scale = getHarmonicContext(loop.settings).scaleNotes;
  const active = planned.map((note) => chordAt(chords, note.time)!);
  const harmonies = active.map((chord, index) => performedTones(chord, planned[index], scale));
  const originalPitches = new Map(loop.melody.map((note) => [note.id, note.pitch]));
  // First establish chord-tone targets. Keep compatible pitches outright, and
  // adapt displaced targets by nearest pitch, contour, and actual register.
  const anchors: TimedNote[] = [];
  planned.forEach((note, index) => {
    const tones = harmonies[index];
    const previous = anchors[index - 1];
    const interval = previous ? note.pitch - planned[index - 1].pitch : 0;
    const voices = active[index].notes.filter((voice) => overlaps(voice, note));
    const bottom = Math.max(-1, ...bass.filter((voice) => overlaps(voice, note)).map((voice) => voice.pitch + 4));
    const top = Math.max(-1, ...voices.map((voice) => voice.pitch));
    if (tones.has(note.pitch % 12) && (note.pitch === originalPitches.get(note.id) || note.pitch > Math.max(bottom, top))) {
      anchors.push(note);
      return;
    }
    const score = (pitch: number) => Math.abs(pitch - note.pitch) * 1.5
      + (previous ? Math.abs(pitch - previous.pitch - interval) * 0.45 : 0)
      + Math.max(0, top + 1 - pitch) * 0.65 + Math.max(0, bottom - pitch) * 2;
    const candidates = pitchCandidates(tones, note.pitch).map((pitch) => ({ pitch, cost: score(pitch) })).sort((a, b) => a.cost - b.cost);
    anchors.push(changedPitch(note, candidates[0]?.pitch ?? note.pitch));
  });

  // Preserve an original or transformed non-chord tone only where the actual
  // surrounding melody offers a local stepwise release. Consecutive tensions
  // are avoided, as are unresolved non-chord tones at the loop seam.
  const result: TimedNote[] = [];
  planned.forEach((note, index) => {
    const previous = result[index - 1];
    const next = anchors[index + 1];
    const localScale = new Set(getChordScaleNotes(scale, active[index]).map(Note.chroma));
    const isTension = !harmonies[index].has(note.pitch % 12);
    const newPitch = note.pitch !== originalPitches.get(note.id);
    const clearRegister = !newPitch || (!active[index].notes.some((voice) => overlaps(voice, note) && voice.pitch >= note.pitch - 1)
      && !bass.some((voice) => overlaps(voice, note) && voice.pitch >= note.pitch - 4));
    // A Strong call must be able to stand on its own before a new answer.
    // Resolve its final tension during the first development so a later
    // randomized response cannot force an accepted call to change again.
    const closesCall = strength === "strong" && Math.floor(note.time / 4) % 2 === 0
      && next && Math.floor(next.time / 4) !== Math.floor(note.time / 4);
    const canResolve = !closesCall && previous && next && isTension && note.duration <= 1
      && next.time - note.time <= 1.25 && next.time > note.time
      && Math.abs(previous.pitch - note.pitch) <= 2 && Math.abs(next.pitch - note.pitch) <= 2
      && (localScale.has(note.pitch % 12) || harmonies[index + 1].has(note.pitch % 12)
        || previous.pitch === note.pitch)
      && harmonies[index - 1].has(previous.pitch % 12) && clearRegister;
    let resolved = canResolve ? note : anchors[index];
    const change = chords.find((span) => span.time > resolved.time && span.time < resolved.time + resolved.duration
      && !chordTones(span, scale).has(resolved.pitch % 12));
    if (change) resolved = { ...resolved, duration: change.time - resolved.time };
    result.push(resolved);
  });
  return result;
}

/** Develop the accepted motif using performance accents, phrase endings, or call and response. */
export function developMelody(
  loop: GeneratedLoop, chords: ChordEvent[], bass: TimedNote[], strength: VariationStrength, random: RandomSource, prefix: string,
): TimedNote[] {
  const source = sortedNotes(loop.melody);
  if (!source.length) return loop.melody;
  // Existing manually edited polyphony or legacy boundary spill should never
  // be mistaken for an ordinary monophonic phrase and truncated on variation.
  if (source.some((note, index) => note.time >= loop.totalBeats || note.time + note.duration > loop.totalBeats + 1e-8
    || (index > 0 && (source[index - 1].time >= note.time || source[index - 1].time + source[index - 1].duration > note.time + 1e-8)))) {
    return loop.melody.map((note) => ({ ...note, velocity: note.velocity === 0 ? 0 : Math.max(0.01, Math.min(1, note.velocity + (random() - 0.5) * 0.07)) }));
  }

  const harmony = [...chords].sort((a, b) => a.time - b.time);
  const scale = getHarmonicContext(loop.settings).scaleNotes;
  const planned: TimedNote[] = [];
  const hasResponse = source.some((note) => Math.floor(note.time / 4) % 2 === 1);
  for (let bar = 0; bar < loop.settings.length; bar++) {
    let phrase = inBar(source, bar);
    if (!phrase.length) continue;
    const response = bar % 2 === 1;
    const call = response ? inBar(source, bar - 1) : [];
    // Strong responses derive afresh from a retained call. This bounds note
    // density and prevents successive compressions or transpositions accumulating.
    if (strength === "strong" && response && call.length >= 2 && harmony.length
      && call[call.length - 1].time + call[call.length - 1].duration <= bar * 4 + 1e-8) {
      planned.push(...developResponse(call, bar, loop, random, prefix));
      continue;
    }
    if (strength === "moderate" && response && phrase.length > 2 && harmony.length) phrase = displaceResponse(phrase, loop, random);
    const ending = response && strength !== "subtle" && phrase.length >= 2 && harmony.length;
    phrase.forEach((note, index) => {
      const last = index === phrase.length - 1;
      const next = phrase[index + 1] ?? source.find((item) => item.time > phrase[phrase.length - 1].time);
      const target = ending && last
        ? alternativeEnding(note, phrase[index - 1], next ?? source[0], chordTones(chordAt(harmony, note.time), scale), random)
        : note;
      // Call pitches and onsets stay recognizable. Keep its opening accent;
      // responses and inner attacks can explore changes in touch.
      planned.push(!response && hasResponse ? target : articulate(target, strength, random, next?.time ?? loop.totalBeats));
    });
  }
  return harmonizeMelody(planned, harmony, bass, loop, strength);
}
