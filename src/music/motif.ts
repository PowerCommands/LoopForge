import { Note } from "tonal";
import { applyGrooveToBeat, getRhythmicStepCount } from "./groove";
import { describeGroove, nominalPosition, type GrooveIdentity } from "./grooveIdentity";
import { getChordScaleNotes, getHarmonicContext } from "./harmony";
import type { RandomSource } from "./random";
import type { ChordEvent, GeneratedLoop, LayerName, MusicalEvent, TimedNote, VariationStrength } from "./types";

export interface PhraseIdentity {
  bar: number;
  onsets: number[];
  performedOnsets: number[];
  rhythmicIntervals: number[];
  intervals: number[];
  contour: number[];
  gates: number[];
  accents: number[];
  relativeAccents: number[];
  articulation: string[];
  rests: number[];
  syncopation: number;
  rootIntervals: (number | null)[];
  tensions: boolean[];
  resolutions: boolean[];
  register: [number, number] | null;
}

export interface PhraseRelationship {
  layer: Exclude<LayerName, "drums">;
  fromBar: number;
  toBar: number;
  rhythm: number;
  intervals: number;
  contour: number;
  accents: number;
}

export interface MotifReference {
  layer: LayerName;
  bar: number;
  score: number;
}

/** A transient description of the canonical idea, derived whenever it is needed. */
export interface MusicalIdentity {
  fingerprint: string;
  motifId: string;
  harmony: { rootInterval: number; quality: string; intervals: number[]; harmonicFunction?: string; bassInterval: number; time: number; duration: number }[];
  melody: PhraseIdentity[];
  bass: PhraseIdentity[];
  chords: PhraseIdentity[];
  drums: { instrument: string; time: number; nominalTime: number; accent: number }[];
  groove: GrooveIdentity;
  phraseRelationships: PhraseRelationship[];
  primaryMotif: MotifReference | null;
  supportingMotif: MotifReference | null;
}

function sortedNotes(notes: TimedNote[]): TimedNote[] {
  return [...notes].sort((a, b) => a.time - b.time || a.pitch - b.pitch);
}

function inBar(notes: TimedNote[], bar: number): TimedNote[] {
  return notes.filter((note) => note.time >= bar * 4 && note.time < (bar + 1) * 4);
}

function describePhrase(notes: TimedNote[], bar: number, harmony: ChordEvent[]): PhraseIdentity {
  const phrase = notes.filter((note) => note.velocity > 0 && nominalPosition(note) >= bar * 4
    && nominalPosition(note) < (bar + 1) * 4)
    .sort((a, b) => nominalPosition(a) - nominalPosition(b) || a.pitch - b.pitch);
  const onsets = phrase.map((note) => nominalPosition(note) - bar * 4);
  const intervals = phrase.slice(1).map((note, index) => note.pitch - phrase[index].pitch);
  const peak = Math.max(0, ...phrase.map((note) => note.velocity));
  const accents = phrase.map((note) => note.velocity);
  const harmonies = phrase.map((note) => chordAt(harmony, note.time));
  const tensions = phrase.map((note, index) => Boolean(harmonies[index]
    && !performedTones(harmonies[index]!, note, []).has(note.pitch % 12)));
  let release = Math.max(bar * 4, ...notes.filter((note) => note.velocity > 0 && note.time < bar * 4)
    .map((note) => note.time + note.duration));
  const rests = phrase.map((note) => {
    const gap = Math.max(0, note.time - release);
    release = Math.max(release, note.time + note.duration);
    return gap;
  });
  rests.push(Math.max(0, (bar + 1) * 4 - release));
  return {
    bar,
    onsets,
    performedOnsets: phrase.map((note) => note.time - bar * 4),
    rhythmicIntervals: onsets.slice(1).map((time, index) => time - onsets[index]),
    intervals,
    contour: intervals.map(Math.sign),
    gates: phrase.map((note) => note.duration),
    accents,
    relativeAccents: accents.map((accent) => accent / peak),
    articulation: phrase.map((note) => note.articulation ?? "unspecified"),
    rests,
    syncopation: onsets.length ? onsets.filter((time) => Math.abs(time - Math.round(time)) > 1e-6).length / onsets.length : 0,
    rootIntervals: phrase.map((note, index) => harmonies[index] ? (note.pitch - Note.chroma(harmonies[index]!.root) + 12) % 12 : null),
    tensions,
    resolutions: tensions.map((tension, index) => tension && index + 1 < phrase.length && !tensions[index + 1]
      && Math.abs(phrase[index + 1].pitch - phrase[index].pitch) <= 2),
    register: phrase.length ? [Math.min(...phrase.map((note) => note.pitch)), Math.max(...phrase.map((note) => note.pitch))] : null,
  };
}

function seriesSimilarity(left: number[], right: number[], tolerance: number): number {
  const length = Math.max(left.length, right.length);
  if (!length) return 1;
  return left.filter((value, index) => Math.abs(value - right[index]) <= tolerance).length / length;
}

function normalizedRhythm(phrase: PhraseIdentity): number[] {
  const span = phrase.onsets[phrase.onsets.length - 1] - phrase.onsets[0];
  return phrase.onsets.map((time) => span ? (time - phrase.onsets[0]) / span : 0);
}

function comparePhrases(layer: PhraseRelationship["layer"], from: PhraseIdentity, to: PhraseIdentity): PhraseRelationship {
  return {
    layer,
    fromBar: from.bar,
    toBar: to.bar,
    rhythm: seriesSimilarity(normalizedRhythm(from), normalizedRhythm(to), 1 / 12),
    intervals: seriesSimilarity(from.intervals, to.intervals, 2),
    contour: seriesSimilarity(from.contour, to.contour, 0),
    accents: seriesSimilarity(from.relativeAccents, to.relativeAccents, 0.1),
  };
}

function rhythmicSignature(phrase: GrooveIdentity["bars"][number]): string[] {
  return [
    ...phrase.kickMotif.map((time) => `kick:${Math.round(time * 96)}`),
    ...phrase.snareMotif.map((time) => `snare:${Math.round(time * 96)}`),
  ];
}

function rhythmicSimilarity(left: string[], right: string[]): number {
  return left.length || right.length
    ? new Set(left.filter((event) => right.includes(event))).size / new Set([...left, ...right]).size
    : 1;
}

function rankMotifs(
  loop: GeneratedLoop, phrases: Record<PhraseRelationship["layer"], PhraseIdentity[]>,
  relationships: PhraseRelationship[], groove: GrooveIdentity,
): MotifReference[] {
  const references: MotifReference[] = [];
  for (const layer of ["melody", "bass", "chords"] as const) {
    const active = phrases[layer].filter((phrase) => phrase.onsets.length > 0);
    const candidates = active.map((phrase) => {
      const related = relationships.filter((item) => item.layer === layer && (item.fromBar === phrase.bar || item.toBar === phrase.bar));
      const recurrence = related.length ? Math.max(...related.map((item) => item.rhythm * 0.5 + item.contour * 0.3 + item.intervals * 0.2)) : 0;
      const count = phrase.onsets.length;
      const concise = count >= 2 && count <= 6 ? 0.16 : count === 1 ? 0.04 : 0.08;
      const pitchMotion = phrase.intervals.some((interval) => interval !== 0) ? 0.12 : 0.03;
      const context = (layer === "bass" && loop.settings.mood === "Dark" ? 0.12 : 0)
        + (layer === "melody" && (loop.settings.mood === "Bright" || loop.settings.mood === "Calm") ? 0.1 : 0)
        + (layer === "chords" ? -0.22 : 0);
      return { layer, bar: phrase.bar, score: recurrence * 0.6 + concise + pitchMotion + phrase.syncopation * 0.2 + context };
    });
    const strongest = candidates.sort((a, b) => b.score - a.score || a.bar - b.bar)[0];
    if (strongest) references.push(strongest);
  }
  const drumCandidates = groove.bars.map((bar) => {
    const signature = rhythmicSignature(bar);
    if (!signature.length) return null;
    const related = groove.bars.filter((other) => other.bar !== bar.bar && rhythmicSignature(other).length);
    const recurrence = related.length ? Math.max(...related.map((other) => rhythmicSimilarity(signature, rhythmicSignature(other)))) : 0;
    const syncopated = [...bar.kickMotif, ...bar.snareMotif].filter((time) => Math.abs(time - Math.round(time)) > 1e-6).length;
    return { layer: "drums" as const, bar: bar.bar,
      score: recurrence * 0.6 + Math.min(syncopated, 3) * 0.1 + (loop.settings.mood === "Intense" ? 0.14 : 0.01) };
  }).filter((candidate): candidate is MotifReference & { layer: "drums" } => candidate !== null);
  const drumMotif = drumCandidates.sort((a, b) => b.score - a.score || a.bar - b.bar)[0];
  if (drumMotif) references.push(drumMotif);
  // A hat-only idea still has an identity, even when it lacks kick/snare gestures.
  if (!drumMotif) {
    const firstHit = loop.drums.filter((event) => event.velocity > 0).sort((a, b) => nominalPosition(a) - nominalPosition(b))[0];
    if (firstHit) references.push({ layer: "drums", bar: Math.floor(nominalPosition(firstHit) / 4), score: 0 });
  }
  return references.sort((a, b) => b.score - a.score || a.bar - b.bar);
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
  const orderedHarmony = [...loop.chords].sort((a, b) => a.time - b.time);
  const chordAttacks = new Map<number, TimedNote>();
  for (const note of loop.chords.flatMap((span) => span.notes)) {
    const onset = nominalPosition(note);
    if (note.velocity > 0 && (!chordAttacks.has(onset) || note.pitch > chordAttacks.get(onset)!.pitch)) chordAttacks.set(onset, note);
  }
  const phrases = {
    melody: Array.from({ length: loop.settings.length }, (_, bar) => describePhrase(melodyNotes, bar, orderedHarmony)),
    bass: Array.from({ length: loop.settings.length }, (_, bar) => describePhrase(bassNotes, bar, orderedHarmony)),
    chords: Array.from({ length: loop.settings.length }, (_, bar) => describePhrase([...chordAttacks.values()], bar, orderedHarmony)),
  };
  const phraseRelationships = (["melody", "bass", "chords"] as const).flatMap((layer) =>
    phrases[layer].flatMap((from, index) => phrases[layer].slice(index + 1)
      .filter((to) => from.onsets.length && to.onsets.length).map((to) => comparePhrases(layer, from, to))));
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
  const groove = describeGroove(loop);
  const [primaryMotif = null, supportingMotif = null] = rankMotifs(loop, phrases, phraseRelationships, groove);
  const hook = primaryMotif && primaryMotif.layer !== "drums" ? phrases[primaryMotif.layer][primaryMotif.bar] : null;
  // Structural identity uses nominal timing and relative pitch. Absolute
  // register and expressive performance can change independently.
  const signature = hook
    ? { layer: primaryMotif!.layer, intervals: hook.intervals, rhythm: hook.onsets.map((time) => Math.round(time * 96)) }
    : primaryMotif
      ? drums.filter(({ nominalTime, accent }) => accent > 0 && Math.floor(nominalTime / 4) === primaryMotif.bar)
        .map(({ instrument, nominalTime }) => ({ instrument, time: Math.round((nominalTime - primaryMotif.bar * 4) * 96) }))
        .sort((a, b) => a.time - b.time || a.instrument.localeCompare(b.instrument))
      : { harmony };
  return {
    fingerprint: `music-${digest(loop)}`, motifId: `motif-${digest(signature)}`,
    harmony, ...phrases, drums, groove, phraseRelationships, primaryMotif, supportingMotif,
  };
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

function anchorAccentAt(anchors: MusicalEvent[], time: number, radius: number): number {
  return Math.max(0, ...anchors.filter((note) => Math.abs(note.time - time) <= radius).map((note) => note.velocity));
}

/** Repeat the call's relative pitch and rhythm as an answering phrase. */
function developResponse(
  call: TimedNote[], bar: number, loop: GeneratedLoop, random: RandomSource, prefix: string, keptAnchors: MusicalEvent[],
): TimedNote[] {
  const nominal = call.map((note) => note.nominalTime ?? note.time);
  const onsets = nominal.every((time, index) => time >= (bar - 1) * 4 && time < bar * 4
    && (!index || time > nominal[index - 1])) ? nominal : call.map((note) => note.time);
  const origin = onsets[0];
  const span = Math.max(...call.map((note, index) => onsets[index] - origin + note.duration));
  const ratio = Math.min(random() < 0.5 ? 0.75 : 1.25, 3.9 / span);
  const defaultDelay = ratio < 1 ? Math.min(0.5, (4 - span * ratio) / 2) : 0;
  const direction = random() < 0.5 ? -1 : 1;
  const transposition = direction * (random() < 0.5 ? 3 : 5);
  const start = bar * 4;
  const end = start + 4;
  const mapTime = (beat: number) => applyGrooveToBeat(beat, loop.settings.sequence.groove);
  const room = 4 - span * ratio;
  const radius = Math.min(0.15, 2 / getRhythmicStepCount(loop.settings.sequence));
  // Place the complete response in a gap in the kept hook's accented
  // attacks, preserving the interval and scaled rhythm of the call.
  const delay = keptAnchors.length && room >= 0.125
    ? [defaultDelay, 0, 0.125, 0.25, 0.5, 0.75].filter((value) => value <= room)
      .map((value) => ({
        value,
        score: onsets.reduce((cost, time, index) => cost
          + anchorAccentAt(keptAnchors, mapTime(start + value + (time - origin) * ratio), radius) * call[index].velocity, 0)
          + Math.abs(defaultDelay - value) * 0.15,
      })).sort((a, b) => a.score - b.score)[0].value
    : defaultDelay;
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
  // Around a kept hook, a single crowded interior attack can be omitted
  // while retaining the opening/ending and the characteristic call fragment.
  const omission = planned.length > 3 && keptAnchors.length
    ? planned.slice(1, -1).filter((note) => anchorAccentAt(keptAnchors, note.time, radius) >= 0.72)
      .sort((a, b) => a.velocity - b.velocity)[0]
    : undefined;
  const answer = planned.filter((note) => note !== omission);
  return answer.map((note, index) => articulate(note, "strong", random, answer[index + 1]?.time ?? end));
}

// Move one weak answer attack by half a subdivision when the original rests
// allow it. Restrict movement to the existing nominal grid, so applying this
// transformation repeatedly cannot progressively displace the same attack.
function displaceResponse(phrase: TimedNote[], loop: GeneratedLoop, random: RandomSource, keptAnchors: MusicalEvent[]): TimedNote[] {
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
  const changed = keptAnchors.length ? candidates.map((note) => ({
    note,
    cost: anchorAccentAt(keptAnchors, note.time, Math.min(0.15, step / 2)) + random() * 0.2,
  })).sort((a, b) => a.cost - b.cost)[0].note : candidates[Math.floor(random() * candidates.length)];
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
  keptAnchors: MusicalEvent[] = [],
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
      planned.push(...developResponse(call, bar, loop, random, prefix, keptAnchors));
      continue;
    }
    if (strength === "moderate" && response && phrase.length > 2 && harmony.length)
      phrase = displaceResponse(phrase, loop, random, keptAnchors);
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
