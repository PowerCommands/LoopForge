import { Chord, Note } from "tonal";
import { cloneGeneratedLoop, getLoopSeconds } from "./arrangement";
import { EXPERIMENTAL_ENGINE_VERSION, withComposition } from "./experimental";
import { applyGrooveToBeat } from "./groove";
import { describeGroove, nominalPosition } from "./grooveIdentity";
import { buildProgression, getHarmonicContext } from "./harmony";
import { describeMusicalIdentity, type MotifReference } from "./motif";
import { createRandomStream, type RandomSource } from "./random";
import { varyLoop } from "./variation";
import type {
  ChordEvent, CompositionMode, GeneratedLoop, LayerName, LayerToggles, MusicalEvent, SavedLoop, Section,
  SongSectionRole, SongStructure, TimedNote, VariationStrength,
} from "./types";

export type { SongStructure, SongSectionRole } from "./types";
export const SONG_SKETCH_ENGINE_VERSION = "7.0.0";

export const SONG_STRUCTURES: { id: SongStructure; label: string; description: string }[] = [
  { id: "standard", label: "Standard", description: "Verse, build-up, chorus, bridge and final chorus" },
  { id: "minimal", label: "Minimal", description: "A compact verse and chorus structure" },
  { id: "progressive", label: "Progressive", description: "Theme, development, breakdown and reprise" },
];

export const SONG_SECTION_LABELS: Record<SongSectionRole, string> = {
  intro: "Intro", verse: "Verse", "pre-chorus": "Pre-Chorus", chorus: "Chorus", bridge: "Bridge",
  breakdown: "Breakdown", outro: "Outro", development: "Development", reprise: "Reprise", "main-theme": "Main Theme",
};

const STRUCTURES: Record<SongStructure, readonly SongSectionRole[]> = {
  standard: ["intro", "verse", "pre-chorus", "chorus", "verse", "chorus", "bridge", "chorus", "outro"],
  minimal: ["intro", "verse", "chorus", "verse", "chorus", "outro"],
  progressive: ["intro", "main-theme", "development", "breakdown", "reprise", "outro"],
};
const GENERATION_ROLES: Record<SongSectionRole, Section> = {
  intro: "intro", verse: "verse", "pre-chorus": "bridge", chorus: "chorus", bridge: "bridge",
  breakdown: "intro", outro: "outro", development: "bridge", reprise: "chorus", "main-theme": "verse",
};
const LAYERS = ["chords", "melody", "bass", "drums"] as const;
const NO_KEEP: LayerToggles = { chords: false, melody: false, bass: false, drums: false };
const EPSILON = 1e-8;

interface EnergyProfile {
  activity: Record<LayerName, number>;
  emphasis: number;
  strength: VariationStrength;
}

// Fractions of the actual idea's activity. Harmony, style and pulse retain the
// source context, so even a restrained idea can grow without becoming aggressive.
const ENERGY_PROFILES: Record<SongSectionRole, EnergyProfile> = {
  intro: { activity: { chords: 0.6, melody: 0.5, bass: 0.5, drums: 0.3 }, emphasis: 0.86, strength: "subtle" },
  verse: { activity: { chords: 0.75, melody: 0.72, bass: 0.85, drums: 0.75 }, emphasis: 0.94, strength: "moderate" },
  "pre-chorus": { activity: { chords: 0.9, melody: 0.88, bass: 0.95, drums: 0.9 }, emphasis: 0.99, strength: "moderate" },
  chorus: { activity: { chords: 1, melody: 1, bass: 1, drums: 1 }, emphasis: 1.03, strength: "moderate" },
  bridge: { activity: { chords: 0.9, melody: 0.8, bass: 0.7, drums: 0.65 }, emphasis: 0.94, strength: "strong" },
  breakdown: { activity: { chords: 0.5, melody: 0.4, bass: 0.4, drums: 0.23 }, emphasis: 0.85, strength: "subtle" },
  outro: { activity: { chords: 0.6, melody: 0.55, bass: 0.5, drums: 0.35 }, emphasis: 0.88, strength: "subtle" },
  development: { activity: { chords: 0.9, melody: 0.9, bass: 0.85, drums: 0.9 }, emphasis: 0.98, strength: "strong" },
  reprise: { activity: { chords: 1, melody: 1, bass: 1, drums: 1 }, emphasis: 1.03, strength: "moderate" },
  "main-theme": { activity: { chords: 0.9, melody: 0.9, bass: 0.95, drums: 0.85 }, emphasis: 0.98, strength: "moderate" },
};

/** Measure performed energy rather than treating velocity as its proxy. */
export function describeSectionEnergy(loop: GeneratedLoop) {
  const groove = describeGroove(loop);
  const attacksByLayer = Object.fromEntries(LAYERS.map((layer) => [layer,
    groove.bars.reduce((sum, bar) => sum + bar.layerDensity[layer] * 4, 0),
  ])) as Record<LayerName, number>;
  const active = LAYERS.filter((layer) => attacksByLayer[layer] > 0);
  const attacksPerBeat = LAYERS.reduce((sum, layer) => sum + attacksByLayer[layer], 0) / loop.totalBeats;
  const space = groove.bars.reduce((sum, bar) => sum + LAYERS.reduce((total, layer) => total + bar.layerSpace[layer], 0), 0)
    / (groove.bars.length * LAYERS.length);
  const pitched = [...loop.chords.flatMap((span) => span.notes), ...loop.melody, ...loop.bass].filter((note) => note.velocity > 0);
  const events = [...pitched, ...loop.drums.filter((hit) => hit.velocity > 0)];
  const meanVelocity = events.length ? events.reduce((sum, event) => sum + event.velocity, 0) / events.length : 0;
  return {
    participation: active.length, attacksPerBeat, attacksByLayer, space, meanVelocity,
    register: pitched.length ? [Math.min(...pitched.map((note) => note.pitch)), Math.max(...pitched.map((note) => note.pitch))] : null,
    score: active.length * 0.5 + attacksPerBeat + (1 - space) + meanVelocity * 0.25,
  };
}

function barOf(event: MusicalEvent): number {
  return Math.floor(nominalPosition(event) / 4);
}

function chordAt(chords: ChordEvent[], time: number): ChordEvent | undefined {
  return [...chords].reverse().find((span) => span.time <= time && time < span.time + span.duration);
}

function supportedPitches(span: ChordEvent): Set<number> {
  return new Set([...span.tones.map(Note.chroma), span.bassNote % 12]);
}

function withPitch(note: TimedNote, pitch: number): TimedNote {
  return pitch === note.pitch ? note : { ...note, pitch, note: Note.fromMidi(pitch) };
}

function nearestPitch(tones: Set<number>, target: number, neighbor?: number): number {
  const candidates = Array.from({ length: 128 }, (_, pitch) => pitch).filter((pitch) => tones.has(pitch % 12));
  const nearby = neighbor === undefined ? candidates : candidates.filter((pitch) => Math.abs(pitch - target) <= 5);
  const cost = (pitch: number) => Math.abs(pitch - target) + (neighbor === undefined ? 0 : Math.abs(pitch - neighbor) * 1.15);
  return nearby.sort((a, b) => cost(a) - cost(b))[0] ?? target;
}

function isTension(note: TimedNote | undefined, harmony: ChordEvent[]): boolean {
  const span = note && chordAt(harmony, note.time);
  return !!note && !!span && !span.tones.some((tone) => Note.chroma(tone) === note.pitch % 12);
}

function layerEvents(loop: GeneratedLoop, layer: LayerName): MusicalEvent[] {
  return layer === "chords" ? loop.chords.flatMap((span) => span.notes) : loop[layer];
}

function sourceBar(role: LayerName, primary: MotifReference | null): number {
  return primary?.layer === role ? primary.bar : -1;
}

function touch<T extends MusicalEvent>(event: T, emphasis: number): T {
  return { ...event, velocity: Math.min(1, event.velocity * emphasis) };
}

function fitEvent<T extends MusicalEvent>(event: T, total: number): T[] {
  if (event.time >= total) return [];
  const duration = Math.min(event.duration, total - event.time);
  if (duration <= 0) return [];
  // Leave the actual microtiming provenance intact when only a legacy gate
  // extended beyond the phrase. An out-of-range nominal annotation is replaced
  // only on derived material, never on the archived source.
  const timing = event.nominalTime !== undefined && event.nominalTime >= total
    ? { nominalTime: event.time, grooveOffset: 0, expressiveOffset: 0 } : {};
  return [{ ...event, duration, ...timing }];
}

function fitBounds(loop: GeneratedLoop, keep: LayerToggles): GeneratedLoop {
  const total = loop.totalBeats;
  return {
    ...loop,
    chords: keep.chords ? loop.chords : loop.chords.filter((span) => span.time < total).map((span) => ({
      ...span, duration: Math.min(span.duration, total - span.time),
      notes: span.notes.flatMap((note) => fitEvent(note, total)),
    })),
    melody: keep.melody ? loop.melody : loop.melody.flatMap((note) => fitEvent(note, total)),
    bass: keep.bass ? loop.bass : loop.bass.flatMap((note) => fitEvent(note, total)),
    drums: keep.drums ? loop.drums : loop.drums.flatMap((hit) => fitEvent(hit, total)),
  };
}

// Select actual accented attacks, giving structural anchors priority. A stable
// random rank allows different interpretations without inventing a new motif.
function selectAttacks<T extends MusicalEvent>(events: T[], fraction: number, random: RandomSource, required: Set<string>): T[] {
  if (fraction >= 1 || events.length <= 1) return events;
  const ranked = events.filter((event) => !required.has(event.id)).map((event) => ({
    event, score: event.velocity + (Math.abs(nominalPosition(event) % 2) < EPSILON ? 0.35 : 0) + random() * 0.18,
  })).sort((a, b) => b.score - a.score);
  const count = Math.max(0, Math.round(events.length * fraction) - events.filter((event) => required.has(event.id)).length);
  const retained = new Set([...required, ...ranked.slice(0, count).map(({ event }) => event.id)]);
  return events.filter((event) => retained.has(event.id));
}

function removeUnpreparedTensions(notes: TimedNote[], harmony: ChordEvent[], referenceBar: number, bass: boolean): TimedNote[] {
  return notes.map((note, index) => {
    const span = chordAt(harmony, note.time);
    if (!span || span.edited || barOf(note) === referenceBar) return note;
    const tones = bass ? supportedPitches(span) : new Set(span.tones.map(Note.chroma));
    if (tones.has(note.pitch % 12)) return note;
    const next = notes[index + 1];
    const nextSpan = next && chordAt(harmony, next.time);
    const previous = notes[index - 1];
    const prepares = bass || (previous && Math.abs(previous.pitch - note.pitch) <= 2);
    if (prepares && next && nextSpan && next.time - note.time <= 1.25 && note.duration <= 1
      && Math.abs(next.pitch - note.pitch) <= 2 && supportedPitches(nextSpan).has(next.pitch % 12)) return note;
    return withPitch(note, nearestPitch(tones, note.pitch));
  });
}

function thinLine(loop: GeneratedLoop, layer: "melody" | "bass", activity: number, referenceBar: number,
  omitBar: (bar: number) => boolean, emphasis: number, random: RandomSource): TimedNote[] {
  const notes = [...loop[layer]].sort((a, b) => a.time - b.time);
  const retained = Array.from({ length: loop.settings.length }, (_, bar) => {
    const phrase = notes.filter((note) => barOf(note) === bar);
    if (bar === referenceBar) return phrase;
    if (omitBar(bar)) return [];
    const required = new Set(phrase.slice(0, 1).map((note) => note.id));
    if (layer === "bass") {
      for (const span of loop.chords) {
        const anchor = phrase.find((note) => chordAt(loop.chords, note.time) === span);
        if (anchor) required.add(anchor.id);
      }
    }
    return selectAttacks(phrase, activity, random, required);
  }).flat();
  // If the reference ends on a suspension or passing tone, carry its actual
  // resolution into the next bar even in a particularly sparse interpretation.
  const lastReference = notes.filter((note) => barOf(note) === referenceBar).slice(-1)[0];
  const resolution = lastReference && notes[notes.indexOf(lastReference) + 1];
  if (resolution && isTension(lastReference, loop.chords) && !retained.includes(resolution)
    && Math.abs(lastReference.pitch - resolution.pitch) <= 2 && resolution.time - lastReference.time <= 1.25) {
    retained.push(resolution);
    retained.sort((a, b) => a.time - b.time);
  }
  const adapted = retained.length === notes.length ? retained : removeUnpreparedTensions(retained, loop.chords, referenceBar, layer === "bass");
  return adapted.map((note) => barOf(note) === referenceBar ? note : touch(note, emphasis));
}

function thinChords(loop: GeneratedLoop, activity: number, referenceBar: number, omitBar: (bar: number) => boolean,
  emphasis: number, random: RandomSource): ChordEvent[] {
  return loop.chords.map((span) => {
    if (span.bar === referenceBar) return span;
    if (omitBar(span.bar)) return { ...span, notes: [] };
    const attacks = [...new Set(span.notes.map(nominalPosition))].sort((a, b) => a - b);
    const representatives = attacks.map((onset) => span.notes.find((note) => nominalPosition(note) === onset)!);
    const retained = selectAttacks(representatives, activity, random, new Set(representatives.slice(0, 1).map((note) => note.id)));
    const onsets = new Set(retained.map(nominalPosition));
    return { ...span, notes: span.notes.filter((note) => onsets.has(nominalPosition(note))).map((note) => touch(note, emphasis)) };
  });
}

function thinDrums(loop: GeneratedLoop, activity: number, referenceBar: number, omitBar: (bar: number) => boolean,
  emphasis: number, random: RandomSource) {
  return Array.from({ length: loop.settings.length }, (_, bar) => {
    const phrase = loop.drums.filter((hit) => barOf(hit) === bar);
    if (bar === referenceBar) return phrase;
    if (omitBar(bar)) return [];
    const pulse = phrase.filter((hit) => hit.instrument !== "hihat" && Math.abs(nominalPosition(hit) - Math.round(nominalPosition(hit))) < EPSILON);
    const required = new Set((activity >= 0.65 ? pulse : pulse.slice(0, 1)).map((hit) => hit.id));
    if (!required.size && phrase.length) required.add(phrase[0].id);
    return selectAttacks(phrase, activity, random, required).map((hit) => touch(hit, emphasis));
  }).flat();
}

// Trade one- or two-bar phrases between the two strongest voices. Anchor the
// call to the actual reference bar, wherever it falls in the source. Never
// cut a voice to make room for a reply that isn't there.
function tradingRests(loop: GeneratedLoop, primary: MotifReference, supporting: MotifReference, seed: number) {
  const slow = loop.settings.mood === "Calm" || loop.settings.mood === "Sparse";
  const width = loop.settings.length === 4 && createRandomStream(seed, "song:trading")() < (slow ? 0.8 : 0.3) ? 2 : 1;
  const isCall = (bar: number) => Math.floor(bar / width) % 2 === Math.floor(primary.bar / width) % 2;
  const soundingBars = (layer: LayerName) => new Set(layerEvents(loop, layer).filter((event) => event.velocity > 0).map(barOf));
  const calls = soundingBars(primary.layer);
  const replies = soundingBars(supporting.layer);
  const hasReply = [...replies].some((bar) => !isCall(bar));
  return (layer: LayerName, bar: number) => hasReply && (isCall(bar)
    ? layer === supporting.layer && calls.has(bar)
    : layer === primary.layer && replies.has(bar));
}

function shapeRole(loop: GeneratedLoop, role: SongSectionRole, primary: MotifReference | null, supporting: MotifReference | null,
  seed: number, repeat: boolean, keep: LayerToggles, contrast: boolean): GeneratedLoop {
  const profile = ENERGY_PROFILES[role];
  const soft = loop.settings.mood === "Calm" || loop.settings.mood === "Sparse";
  // Gentle source ideas retain a gentler accent range even at their peak.
  const emphasis = profile.emphasis > 1 && soft ? 1 : profile.emphasis;
  const active = LAYERS.filter((layer) => layerEvents(loop, layer).some((event) => event.velocity > 0));
  const rest = contrast && primary && supporting ? tradingRests(loop, primary, supporting, seed) : null;
  const omitFor = (layer: LayerName) => (bar: number) => {
    if (rest?.(layer, bar)) return true;
    if (repeat) return false;
    const reduced = role === "breakdown" || role === "intro";
    // A one-part idea can still have a smaller musical statement. Keep its
    // reference bar and let an adjacent bar breathe instead of adding layers.
    if (active.length === 1 && reduced) return bar !== primary?.bar && (role === "breakdown" || bar === 0);
    if (layer === primary?.layer) return false;
    if (role === "breakdown" && layer !== supporting?.layer) return true;
    if (role === "intro" && layer !== supporting?.layer) return bar < loop.settings.length / 2;
    if (role === "outro" && layer === "drums") return bar === loop.settings.length - 1;
    return false;
  };
  const statement = role === "verse" || role === "chorus" || role === "reprise" || role === "main-theme";
  const activityFor = (layer: LayerName) => {
    if (contrast && active.length === 1) return 0.45;
    if (repeat || (statement && layer === primary?.layer)) return 1;
    if (layer !== primary?.layer) return profile.activity[layer];
    return Math.max(role === "bridge" || role === "breakdown" ? 0.55 : 0.7, profile.activity[layer]);
  };
  const stream = (layer: LayerName) => createRandomStream(seed, `song:energy:${layer}`);
  const shaped: GeneratedLoop = {
    ...loop,
    chords: keep.chords ? loop.chords : thinChords(loop, activityFor("chords"), sourceBar("chords", primary), omitFor("chords"), emphasis, stream("chords")),
    melody: keep.melody ? loop.melody : thinLine(loop, "melody", activityFor("melody"), sourceBar("melody", primary), omitFor("melody"), emphasis, stream("melody")),
    bass: keep.bass ? loop.bass : thinLine(loop, "bass", activityFor("bass"), sourceBar("bass", primary), omitFor("bass"), emphasis, stream("bass")),
    drums: keep.drums ? loop.drums : thinDrums(loop, activityFor("drums"), sourceBar("drums", primary), omitFor("drums"), emphasis, stream("drums")),
  };
  // A contrasting answer can change register while retaining the actual pitch
  // classes, relative intervals and performed rhythm of the defining gesture.
  if (!keep.melody && !repeat && (role === "bridge" || role === "development") && primary?.layer === "melody") {
    const answerBar = (primary.bar + 1) % loop.settings.length;
    const answer = shaped.melody.filter((note) => barOf(note) === answerBar);
    const accompaniment = [...shaped.chords.flatMap((span) => span.notes), ...shaped.bass]
      .filter((note) => barOf(note) === answerBar);
    const lower = Math.max(59, ...accompaniment.map((note) => note.pitch + 2));
    const shift = soft || loop.settings.mood === "Dark" ? -12 : 12;
    const preceding = shaped.melody.filter((note) => barOf(note) < answerBar).slice(-1)[0];
    const last = answer[answer.length - 1];
    const following = shaped.melody.some((note) => barOf(note) > answerBar);
    if (answer.length && !isTension(preceding, loop.chords) && !(following && isTension(last, loop.chords))
      && answer.every((note) => note.pitch + shift >= lower && note.pitch + shift <= 96)) {
      shaped.melody = shaped.melody.map((note) => barOf(note) === answerBar ? withPitch(note, note.pitch + shift) : note);
    }
  }
  return shaped;
}

/** Rearticulate part of the existing accompaniment for a stronger statement.
 * Split a sustained voicing into two gestures when it has room; the actual
 * pitches, harmonic span and source articulation remain the basis. */
function strengthenStatement(loop: GeneratedLoop, primary: MotifReference | null, seed: number, final: boolean): GeneratedLoop {
  const soft = loop.settings.mood === "Calm" || loop.settings.mood === "Sparse";
  if (soft || loop.settings.sequence.density === "low") return loop;
  const candidates = loop.chords.filter((span) => !span.edited && span.bar !== sourceBar("chords", primary)
    && span.duration >= 2 && span.notes.length > 0 && new Set(span.notes.map(nominalPosition)).size === 1);
  const random = createRandomStream(seed, "song:statement");
  // Favor the second half of a phrase, or any compatible span when an earlier
  // chorus is already articulated. One extra attack is enough for a lift.
  const span = (final ? candidates.slice().reverse() : candidates.filter((candidate) => candidate.bar % 2 === 1))
    .map((candidate) => ({ candidate, rank: random() })).sort((a, b) => b.rank - a.rank)[0]?.candidate;
  if (!span) return loop;
  const nominalTime = span.time + span.duration / 2;
  const time = applyGrooveToBeat(nominalTime, loop.settings.sequence.groove);
  const end = span.time + span.duration;
  if (time >= end || span.notes.some((voice) => voice.time >= time)) return loop;
  const notes = span.notes.flatMap((voice, index) => {
    const first = { ...voice, duration: Math.min(voice.duration, time - voice.time) };
    const answer: TimedNote = {
      ...voice, id: `${loop.id}-statement-${span.bar}-${index}`, time, nominalTime,
      grooveOffset: time - nominalTime, expressiveOffset: 0,
      duration: Math.min(voice.duration, (end - time) * 0.9), velocity: voice.velocity * (final ? 0.97 : 0.89),
      articulation: "comping",
    };
    return [first, answer];
  });
  return { ...loop, chords: loop.chords.map((item) => item === span ? { ...span, notes } : item) };
}

function finishOnTonic(loop: GeneratedLoop, primary: MotifReference | null, seed: number): GeneratedLoop {
  const last = loop.chords[loop.chords.length - 1];
  if (!last || last.edited || last.bar === primary?.bar || Note.chroma(last.root) === Note.chroma(loop.settings.key)) return loop;
  const context = getHarmonicContext(loop.settings);
  const tonic = context.degrees[0];
  const harmony = Chord.get(tonic.symbol);
  const intent: ChordEvent = {
    ...last, symbol: harmony.symbol, root: harmony.tonic!, quality: harmony.quality.toLowerCase(),
    harmonicFunction: tonic.roman, bassNote: nearestPitch(new Set([Note.chroma(harmony.tonic!)]), last.bassNote), tones: harmony.notes,
  };
  const planned = [...loop.chords.slice(0, -1), intent];
  const voiced = buildProgression(context, loop.settings, createRandomStream(seed, "song:outro-cadence"), `${loop.id}-cadence`, planned);
  const voicing = voiced[voiced.length - 1];
  if (!voicing) return loop;
  const finalSpan = { ...intent, notes: last.notes.length ? voicing.notes : [] };
  const adapt = (notes: TimedNote[], bass: boolean) => {
    let first = true;
    return notes.map((note) => {
      if (note.time < last.time) {
        return note.time + note.duration > last.time && !supportedPitches(finalSpan).has(note.pitch % 12)
          ? { ...note, duration: last.time - note.time } : note;
      }
      const pitch = bass && first ? finalSpan.bassNote : nearestPitch(supportedPitches(finalSpan), note.pitch);
      first = false;
      return withPitch(note, pitch);
    });
  };
  const chords = [...loop.chords.slice(0, -1), finalSpan];
  const melody = adapt(loop.melody, false);
  const referenceBar = sourceBar("melody", primary);
  const preceding = melody.filter((note) => note.time < last.time).slice(-1)[0];
  const entrance = melody.find((note) => note.time >= last.time);
  // A new tonic must not invalidate a prepared source hook. If its protected
  // tension needs the previous ending, retain the original cadence instead.
  if (preceding && barOf(preceding) === referenceBar && isTension(preceding, loop.chords)
    && (!entrance || Math.abs(entrance.pitch - preceding.pitch) > 2 || isTension(entrance, chords))) return loop;
  return {
    ...loop, chords,
    melody: removeUnpreparedTensions(melody, chords, referenceBar, false),
    bass: removeUnpreparedTensions(adapt(loop.bass, true), chords, sourceBar("bass", primary), true),
  };
}

/** Develop a phrase ending using the actual following section's opening.
 * Prepared sections retain their source/kept material, including legacy spill. */
function connectSection(loop: GeneratedLoop, role: SongSectionRole, previous: GeneratedLoop | undefined,
  next: GeneratedLoop | undefined, keep: LayerToggles, strength: VariationStrength, primary: MotifReference | null = null): GeneratedLoop {
  const closing = role === "outro";
  const buildUp = role === "pre-chorus" || role === "development";
  const shift = next && (next.settings.section === "intro" || next.settings.section === "outro" || next.settings.section === "chorus");
  const adapt = (layer: "bass" | "melody") => {
    const notes = loop[layer];
    if (keep[layer] || !notes.length) return notes;
    const ordered = [...notes].sort((a, b) => a.time - b.time);
    let opening = ordered[0];
    const previousNotes = previous && [...previous[layer]].sort((a, b) => a.time - b.time);
    const preceding = previousNotes?.[previousNotes.length - 1];
    const initialHarmony = chordAt(loop.chords, opening.time);
    // Let an exposed new melodic entrance answer the preceding phrase when
    // the register leap is large, while retaining the bass's intended anchor.
    if (strength !== "subtle" && layer === "melody" && opening.articulation !== "manual"
      && previous && preceding && previous.totalBeats - preceding.time <= 2 && opening.time <= 1
      && initialHarmony && !initialHarmony.edited && barOf(opening) !== sourceBar(layer, primary)
      && Math.abs(opening.pitch - preceding.pitch) > 7) {
      const pitch = nearestPitch(new Set(initialHarmony.tones.map(Note.chroma)), opening.pitch, preceding.pitch);
      if (Math.abs(pitch - opening.pitch) <= 5 && Math.abs(pitch - preceding.pitch) < Math.abs(opening.pitch - preceding.pitch)) {
        opening = withPitch(opening, pitch);
      }
    }
    const entered = notes.map((note) => note.id === opening.id ? opening : note);
    if (!closing && !buildUp && !shift) return entered;
    const last = ordered[ordered.length - 1];
    if (last.time < loop.totalBeats - 2 || last.time >= loop.totalBeats || last.time + last.duration > loop.totalBeats + EPSILON) return entered;
    const span = chordAt(loop.chords, last.time);
    const nextNote = next && [...next[layer]].sort((a, b) => a.time - b.time)[0];
    let ending = last;
    const penultimate = ordered[ordered.length - 2];
    if (span && !span.edited && strength !== "subtle" && barOf(last) !== sourceBar(layer, primary)
      && !isTension(penultimate, loop.chords)
      && (closing || buildUp) && (layer === "melody" || notes.some((note) => note.time >= span.time && note.time < last.time))) {
      const tones = supportedPitches(span);
      const target = closing && tones.has(Note.chroma(loop.settings.key)) ? new Set([Note.chroma(loop.settings.key)]) : tones;
      const pitch = nearestPitch(target, last.pitch, nextNote?.pitch);
      if (Math.abs(pitch - last.pitch) <= 5) ending = withPitch(last, pitch);
    }
    // Avoid a mandatory fill: a slightly longer final release or short breath
    // before the next downbeat establishes a phrase boundary.
    const room = Math.min(loop.totalBeats, span ? span.time + span.duration : loop.totalBeats) - ending.time;
    const breath = closing ? 0.16 : buildUp ? 0.1 : 0.065;
    const duration = closing && strength !== "subtle" && ending.articulation !== "manual"
      ? Math.min(room - breath, ending.duration * 1.4) : Math.min(ending.duration, room - breath);
    if (duration > 0 && duration !== ending.duration) ending = { ...ending, duration };
    return entered.map((note) => note.id === last.id ? ending : note);
  };
  return { ...loop, melody: adapt("melody"), bass: adapt("bass") };
}

function firstSourceRole(structure: SongStructure, source: Section): SongSectionRole {
  if (structure === "progressive") {
    if (source === "verse" || source === "chorus") return "main-theme";
    if (source === "bridge") return "development";
  }
  return source;
}

function seededSection(seed: number, name: string): number {
  return Math.floor(createRandomStream(seed, name)() * 0x100000000);
}

function sectionName(role: SongSectionRole, occurrence: number, total: number): string {
  if (role === "chorus" && occurrence === total && total > 1) return "Final Chorus";
  return SONG_SECTION_LABELS[role] + (occurrence > 1 ? ` ${occurrence}` : "");
}

export function createSongSketch(source: GeneratedLoop, structure: SongStructure, seed: number,
  composition: CompositionMode = source.settings.composition ?? "standard", preservedLayers: LayerToggles = NO_KEEP): SavedLoop[] {
  const identity = describeMusicalIdentity(source);
  const experimental = composition === "experimental";
  const engineVersion = experimental ? EXPERIMENTAL_ENGINE_VERSION : SONG_SKETCH_ENGINE_VERSION;
  const locked = experimental ? preservedLayers : NO_KEEP;
  const roles = [...STRUCTURES[structure]];
  const sourceRole = firstSourceRole(structure, source.settings.section);
  if (structure === "minimal" && sourceRole === "bridge") roles.splice(roles.length - 2, 0, "bridge");
  const sourceIndex = roles.indexOf(sourceRole);
  // Give one contrasting passage to the exchange, leaving the statement and
  // return recognizable. Use another role when the source owns that passage.
  const exchangeIndex = structure === "minimal" ? roles.lastIndexOf("verse")
    : structure === "progressive" ? roles.indexOf(sourceRole === "development" ? "breakdown" : "development")
    : roles.indexOf(sourceRole === "bridge" ? "pre-chorus" : "bridge");
  const options = experimental ? `:experimental:${LAYERS.filter((layer) => locked[layer]).join(",")}` : "";
  const sketchId = `song-${seededSection(seed, identity.fingerprint + structure + options).toString(36)}-${(seed >>> 0).toString(36)}`;
  const sections: SavedLoop[] = [];
  roles.forEach((role, index) => {
    const occurrence = sections.filter((section) => section.songSection!.role === role).length + 1;
    const sectionSeed = seededSection(seed, `${identity.fingerprint}:${structure}:${role}:${occurrence}`);
    const id = `${sketchId}-${index + 1}`;
    let loop: GeneratedLoop;
    if (index === sourceIndex) {
      loop = cloneGeneratedLoop(source);
    } else {
      const prior = sections.find((section) => section.songSection!.role === role);
      const theme = role === "reprise" ? sections.find((section) => section.songSection!.role === "main-theme") : undefined;
      const base = prior?.loop ?? theme?.loop ?? source;
      const keep = { ...locked };
      if (identity.primaryMotif) keep[identity.primaryMotif.layer] = true;
      const final = role === "reprise" || (role === "chorus" && occurrence === roles.filter((item) => item === "chorus").length);
      const contrast = experimental && index === exchangeIndex;
      const strength = prior || theme ? final ? "moderate" : "subtle" : ENERGY_PROFILES[role].strength;
      const varied = varyLoop(base, contrast && strength === "subtle" ? "moderate" : strength, keep, sectionSeed,
        contrast ? "experimental" : "standard");
      const settings = { ...withComposition(varied.settings, composition), section: GENERATION_ROLES[role] };
      const configured = { ...varied, id: `${id}-music`, settings };
      loop = shapeRole(configured, role, identity.primaryMotif, identity.supportingMotif, sectionSeed, !!prior, locked, contrast);
      if (!locked.chords && (role === "chorus" || role === "reprise")) {
        loop = strengthenStatement(loop, identity.primaryMotif, sectionSeed, final);
      }
      // Recasting the final span also requires adapting the lines above it.
      if (role === "outro" && !locked.chords && !locked.melody && !locked.bass) {
        loop = finishOnTonic(loop, identity.primaryMotif, sectionSeed);
      }
      loop = fitBounds(loop, locked);
      // Song roles live in arrangement metadata. Generation metadata records
      // the derived event revision while the actual original stays intact.
      loop = { ...loop, settings: { ...loop.settings, layers: {
        chords: loop.chords.some((span) => span.notes.length > 0), melody: loop.melody.length > 0,
        bass: loop.bass.length > 0, drums: loop.drums.length > 0,
      } }, generation: {
        seed: sectionSeed, engineVersion,
        layerRevisions: { chords: 0, melody: 0, bass: 0, drums: 0 },
      } };
    }
    sections.push({
      id, name: sectionName(role, occurrence, roles.filter((item) => item === role).length), seconds: getLoopSeconds(loop), loop,
      songSection: {
        structure, role, occurrence, sourceLoopId: source.id, sourceRevisionId: identity.fingerprint,
        sourceMotifId: identity.motifId, sketchSeed: seed >>> 0, seed: sectionSeed,
        engineVersion, kept: index === sourceIndex,
        ...(experimental && { preservedLayers: { ...locked } }),
      },
    });
  });
  return sections.map((section, index) => section.songSection!.kept ? section : {
    ...section, loop: connectSection(section.loop, section.songSection!.role, sections[index - 1]?.loop,
      sections[index + 1]?.loop, locked, "strong", identity.primaryMotif),
  });
}

/** Reinterpret just one section through Keep & Vary. The actual adjacent
 * section can guide a new ending, and the rest of the arrangement stays exact. */
export function developSongSection(sections: SavedLoop[], index: number, strength: VariationStrength,
  preservedLayers: LayerToggles, seed: number,
  composition: CompositionMode = sections[index]?.loop.settings.composition ?? "standard"): SavedLoop[] {
  const current = sections[index];
  if (!current?.songSection || current.songSection.kept) return sections;
  const varied = varyLoop(current.loop, strength, preservedLayers, seed, composition);
  if (varied === current.loop) return sections;
  const loop = connectSection(fitBounds(varied, preservedLayers), current.songSection.role, sections[index - 1]?.loop,
    sections[index + 1]?.loop, preservedLayers, strength);
  const engineVersion = composition === "experimental" ? EXPERIMENTAL_ENGINE_VERSION : SONG_SKETCH_ENGINE_VERSION;
  return sections.map((section, i) => i === index ? {
    ...current, loop, songSection: { ...current.songSection!, seed: seed >>> 0, engineVersion },
  } : section);
}

