import { Chord, Note } from "tonal";
import { EXPERIMENTAL_ENGINE_VERSION, withComposition } from "./experimental";
import { applyGrooveToBeat, getRhythmicStepCount } from "./groove";
import { developGroove } from "./groovePerformance";
import { bassSymbol, buildProgression, getChordScaleNotes, getHarmonicContext, type HarmonicContext } from "./harmony";
import { describeMusicalIdentity, developMelody } from "./motif";
import { createGenerationSeed, createRandomStream, type RandomSource } from "./random";
import type { ChordEvent, CompositionMode, DrumEvent, GeneratedLoop, LayerName, LayerToggles, MusicalEvent, TimedNote, VariationStrength } from "./types";

export const VARIATION_ENGINE_VERSION = "6.0.0";
const LAYERS = ["chords", "melody", "bass", "drums"] as const;
const EPSILON = 1e-8;

function isWithinLoop(event: MusicalEvent, loop: GeneratedLoop): boolean {
  return event.time < loop.totalBeats && event.time + event.duration <= loop.totalBeats + EPSILON;
}

function isTone(pitch: number, chord: ChordEvent): boolean {
  return chord.tones.some((tone) => Note.chroma(tone) === pitch % 12);
}

function overlaps(note: MusicalEvent, chord: ChordEvent): boolean {
  return note.time < chord.time + chord.duration - EPSILON && note.time + note.duration > chord.time + EPSILON;
}

function chordAt(chords: ChordEvent[], time: number): ChordEvent | undefined {
  return [...chords].reverse().find((span) => span.time <= time) ?? chords[0];
}

function isAccent(note: MusicalEvent): boolean {
  const beat = note.nominalTime ?? note.time;
  return Math.abs(beat / 2 - Math.round(beat / 2)) < EPSILON;
}

function nearestClass(pitchClass: number, target: number, low = 0, high = 127): number | undefined {
  return Array.from({ length: Math.max(0, high - low + 1) }, (_, index) => low + index)
    .filter((pitch) => pitch % 12 === pitchClass)
    .sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];
}

function pitchClasses(chord: ChordEvent): number[] {
  return [...new Set(chord.tones.map(Note.chroma))].sort((a, b) => a - b);
}

function sameTones(left: ChordEvent, right: ChordEvent): boolean {
  return pitchClasses(left).join(",") === pitchClasses(right).join(",");
}

function varyVelocity(velocity: number, strength: VariationStrength, random: RandomSource): number {
  // Keep rests and explicitly very quiet notes quiet. Reflect at the normal
  // dynamic ceiling to avoid building up accents through repeated variations.
  if (velocity === 0) return 0;
  const amount = strength === "subtle" ? 0.045 : strength === "moderate" ? 0.08 : 0.12;
  return Math.max(Math.min(velocity, 0.15), Math.min(1, velocity * (1 + (random() * 2 - 1) * amount)));
}

function compatibleLockedNotes(notes: TimedNote[], original: ChordEvent, candidate: ChordEvent, chords: ChordEvent[]): boolean {
  return notes.every((note, index) => {
    if (!overlaps(note, original) || isTone(note.pitch, candidate)) return true;
    // Keep an existing weak passing tone only if its actual resolution
    // remains intact. Never turn a previously consonant sustained note into
    // a tension, including notes that start before the changed chord.
    if (isTone(note.pitch, original) || note.time < original.time || note.duration > 1 || isAccent(note)) return false;
    const next = notes[index + 1];
    if (!next || next.time - note.time > 1.25 || Math.abs(next.pitch - note.pitch) > 2) return false;
    const nextChord = chordAt(chords, next.time);
    return !!nextChord && isTone(next.pitch, nextChord === original ? candidate : nextChord);
  });
}

function harmonyAlternatives(
  span: ChordEvent, context: HarmonicContext, loop: GeneratedLoop, preserved: LayerToggles,
  progression: ChordEvent[], allowSubstitution: boolean,
): ChordEvent[] {
  const original = Chord.get(span.symbol.split("/")[0]);
  if (original.empty || span.edited || !span.notes.length) return [];
  const degree = context.degrees.find((entry) => entry.roman === span.harmonicFunction)
    ?? context.degrees.find((entry) => Note.chroma(Chord.get(entry.symbol).tonic!) === Note.chroma(span.root));
  const minor = original.quality === "Minor";
  const major = original.quality === "Major";
  const root = span.root;
  const colors = [degree?.symbol, degree?.seventh];
  if (minor || major || span.quality === "suspended") {
    colors.push(`${root}${minor ? "madd9" : "add9"}`, `${root}${minor ? "m7" : "maj7"}`);
    if (loop.settings.mood === "Calm" || loop.settings.mood === "Bright") colors.push(`${root}${minor ? "m6" : "6"}`);
  }
  const localScale = getChordScaleNotes(context.scaleNotes, span).map(Note.chroma);
  const options = colors.flatMap((symbol) => {
    if (!symbol) return [];
    const chord = Chord.get(symbol);
    if (chord.empty || Note.chroma(chord.tonic!) !== Note.chroma(root) || !chord.notes.every((tone) => localScale.includes(Note.chroma(tone)))) return [];
    // Modal/borrowed triads keep their original core pitches.
    if (original.notes.slice(0, 3).some((tone) => !chord.notes.some((candidate) => Note.chroma(candidate) === Note.chroma(tone)))) return [];
    return [{ chord, roman: span.harmonicFunction }];
  });
  if (allowSubstitution && degree) {
    // Relative tonic and subdominant chords (and dominant equivalents)
    // share both function and at least two tones with the source span.
    for (const candidate of context.degrees) {
      if (candidate.function !== degree.function || candidate === degree) continue;
      const chord = Chord.get(candidate.symbol);
      if (chord.notes.filter((tone) => pitchClasses(span).includes(Note.chroma(tone))).length >= 2) {
        options.push({ chord, roman: candidate.roman });
      }
    }
  }

  const melody = [...loop.melody].sort((a, b) => a.time - b.time);
  const bass = [...loop.bass].sort((a, b) => a.time - b.time);
  const firstBass = bass.find((note) => note.time >= span.time && note.time < span.time + span.duration);
  return options.flatMap(({ chord, roman }) => {
    const tones = [...chord.notes];
    const classes = tones.map(Note.chroma);
    const newRoot = chord.tonic!;
    const bassPitch = preserved.bass && firstBass ? firstBass.pitch : span.bassNote;
    if (preserved.bass && !classes.includes(bassPitch % 12)) return [];
    const bassNote = classes.includes(bassPitch % 12)
      ? bassPitch
      : nearestClass(Note.chroma(newRoot), span.bassNote) ?? span.bassNote;
    const candidate: ChordEvent = {
      ...span,
      symbol: bassSymbol(chord.symbol, newRoot, bassNote, tones),
      root: newRoot,
      quality: chord.type.includes("suspended") ? "suspended" : chord.quality.toLowerCase(),
      ...(roman !== undefined && { harmonicFunction: roman }),
      bassNote, tones,
    };
    if (sameTones(span, candidate) && candidate.bassNote === span.bassNote) return [];
    if (preserved.melody && !compatibleLockedNotes(melody, span, candidate, progression)) return [];
    if (!preserved.melody && melody.some((note) => overlaps(note, span) && (note === melody[0] || isAccent(note) || note.duration >= 1)
      && isTone(note.pitch, span) && !isTone(note.pitch, candidate))) return [];
    if (preserved.bass && !compatibleLockedNotes(bass, span, candidate, progression)) return [];
    return [candidate];
  });
}

function varyHarmonyPlan(loop: GeneratedLoop, strength: VariationStrength, preserved: LayerToggles, random: RandomSource): ChordEvent[] {
  const progression = [...loop.chords].sort((a, b) => a.time - b.time);
  if (strength === "subtle") return progression;
  const context = getHarmonicContext(loop.settings);
  const choices = progression.map((span, index) => ({
    span, index,
    // Keep the opening root and preserve the final dominant's resolution.
    options: harmonyAlternatives(span, context, loop, preserved, progression,
      index > 0 && (strength === "strong" || (loop.settings.length === 4 && index < progression.length - 1))
      && !(index === progression.length - 1 && /^V(?:\/|$)/.test(span.harmonicFunction ?? ""))),
  })).filter(({ options }) => options.length > 0);
  const budget = strength === "strong" && loop.settings.length === 4 ? 2 : 1;
  // Favor root substitutions in the stronger interpretation; moderate color
  // changes remain more likely, while still allowing related functional motion.
  const ranked = choices.map((choice) => ({
    ...choice,
    rank: random() + (strength === "strong" && choice.options.some((option) => option.root !== choice.span.root) ? 2 : 0),
  })).sort((a, b) => b.rank - a.rank);
  const melody = [...loop.melody].sort((a, b) => a.time - b.time);
  const bass = [...loop.bass].sort((a, b) => a.time - b.time);
  for (const { span, index, options } of ranked.slice(0, budget)) {
    const rankedOptions = options.map((option) => ({
      option,
      rank: random() + (option.root !== span.root ? (strength === "strong" ? 2 : -0.5) : 0),
    })).sort((a, b) => b.rank - a.rank);
    // Validate all admitted substitutions against the proposed complete plan.
    // A later chord can change the resolution of an earlier passing tone.
    const compatible = rankedOptions.find(({ option }) => {
      const trial = progression.map((current, position) => position === index ? option : current);
      return trial.every((current) => {
        const source = loop.chords.find((chord) => chord.id === current.id)!;
        return current === source
          || ((!preserved.melody || compatibleLockedNotes(melody, source, current, trial))
            && (!preserved.bass || compatibleLockedNotes(bass, source, current, trial)));
      });
    });
    if (compatible) progression[index] = compatible.option;
  }
  return progression;
}

function varyChords(loop: GeneratedLoop, strength: VariationStrength, preserved: LayerToggles, random: RandomSource, prefix: string): ChordEvent[] {
  const plan = varyHarmonyPlan(loop, strength, preserved, random);
  // Legacy spills or edited/unknown spans keep their performed arrangement.
  const suitable = (span: ChordEvent) => span.time < loop.totalBeats && span.time + span.duration <= loop.totalBeats + EPSILON
    && span.tones.length > 0 && !span.edited && span.notes.length > 0
    && span.notes.every((note) => isWithinLoop(note, loop) && isTone(note.pitch, span)
      && note.time >= span.time && note.time + note.duration <= span.time + span.duration + EPSILON);
  // The shared full-voice path search supplies cyclic, complete voicings.
  const realizable = plan.filter((span) => suitable(loop.chords.find((source) => source.id === span.id)!));
  const voiced = realizable.length > 0
    ? buildProgression(getHarmonicContext(loop.settings), loop.settings, random, prefix, realizable)
    : [];
  const varied = loop.chords.map((source) => {
    const index = realizable.findIndex((span) => span.id === source.id);
    const fallback = () => ({ ...source, notes: source.notes.map((note) =>
      isWithinLoop(note, loop) ? { ...note, velocity: varyVelocity(note.velocity, strength, random) } : note) });
    if (index < 0 || !voiced[index]?.notes.length) return fallback();
    const intent = realizable[index];
    const voices = voiced[index].notes.filter((note) => note.time === voiced[index].time);
    const before = source.notes.map((note) => note.pitch);
    const after = voices.map((note) => note.pitch);
    const high = Math.max(...after);
    const low = Math.min(...after);
    const melody = loop.melody.filter((note) => overlaps(note, source));
    const bass = loop.bass.filter((note) => overlaps(note, source));
    // Avoid a drastic register jump in transposed or custom loops and avoid
    // crossing preserved lines that originally occupied their own register.
    const registerLimit = strength === "subtle" ? 6 : 9;
    if (Math.abs(Math.max(...before) - high) > registerLimit || Math.abs(Math.min(...before) - low) > registerLimit
      || melody.some((note) => note.pitch > Math.max(...before) && note.pitch <= high)
      || bass.some((note) => note.pitch < Math.min(...before) && note.pitch >= low)) return fallback();
    if (strength !== "strong" && sameTones(source, intent)) {
      return {
        ...intent,
        notes: source.notes.map((note) => {
          const voice = voices.find((candidate) => candidate.pitch % 12 === note.pitch % 12);
          const pitch = voice?.pitch ?? note.pitch;
          return {
            ...note, pitch,
            ...(pitch !== note.pitch && { note: Note.fromMidi(pitch) }),
            duration: strength === "moderate" && source.bar % 2 === 1
              ? Math.max(Math.min(note.duration, 0.16), Math.min(note.duration * (0.94 + random() * 0.12), source.time + source.duration - note.time))
              : note.duration,
            velocity: varyVelocity(note.velocity, strength, random),
          };
        }),
      };
    }
    // A different harmonic color needs a complete new voicing. Strong
    // interpretation changes the accompaniment into rhythmic question/answer
    // gestures, rebuilding attacks per span to prevent cumulative density.
    const spanEnd = intent.time + intent.duration;
    // A staggered entrance belongs to the same voicing. Recoloring must not
    // expand each delayed voice into another full chord.
    const sourceAttacks = [...new Set(source.notes.filter((note) => note.articulation !== "delayed").map((note) => note.time))];
    if (!sourceAttacks.length) return fallback();
    const response = intent.bar % 2 === 1;
    const activeKeptLine = (preserved.bass && bass.length / intent.duration >= 1.5)
      || (preserved.melody && melody.length / intent.duration >= 1.5);
    const rhythmic = strength === "strong" && intent.duration >= 1.5 && !activeKeptLine;
    const offset = applyGrooveToBeat(intent.time + intent.duration / 2, loop.settings.sequence.groove);
    const attacks = rhythmic ? [intent.time, offset].filter((time) => time < spanEnd) : sourceAttacks;
    return {
      ...intent,
      notes: attacks.flatMap((time, attackIndex) => {
        const end = attacks[attackIndex + 1] ?? spanEnd;
        const existing = source.notes.filter((note) => note.time === time);
        const duration = Math.min(end - time, rhythmic ? (end - time) * (response ? 0.58 : 0.92) : existing[0]?.duration ?? end - time);
        if (duration <= 0) return [];
        // A recolored chord inherits the actual rhythmic attack and its
        // provenance. A newly composed attack receives its own nominal beat.
        const nominalTime = rhythmic
          ? attackIndex === 0 ? intent.time : intent.time + intent.duration / 2
          : existing[0]?.nominalTime ?? time;
        const grooveOffset = rhythmic ? time - nominalTime : existing[0]?.grooveOffset ?? 0;
        return voices.map((voice, voiceIndex) => ({
          ...voice,
          id: `${prefix}-${index}-${attackIndex}-${voiceIndex}`,
          time, duration,
          velocity: varyVelocity(existing.find((note) => note.pitch % 12 === voice.pitch % 12)?.velocity ?? voice.velocity, strength, random),
          nominalTime, grooveOffset, expressiveOffset: time - nominalTime - grooveOffset,
          articulation: rhythmic ? "comping" : (existing[0]?.articulation ?? "sustain"),
        }));
      }),
    };
  });
  // A register fallback can revert a planned chord. Recheck the surviving
  // substitutions with the actual realized harmonic plan, retaining the
  // original plan when a joint reinterpretation is no longer compatible.
  const ordered = [...varied].sort((a, b) => a.time - b.time);
  const lockedMelody = [...loop.melody].sort((a, b) => a.time - b.time);
  const lockedBass = [...loop.bass].sort((a, b) => a.time - b.time);
  const incompatible = ordered.some((span) => {
    const source = loop.chords.find((chord) => chord.id === span.id)!;
    return (!sameTones(span, source) || span.bassNote !== source.bassNote)
      && ((preserved.melody && !compatibleLockedNotes(lockedMelody, source, span, ordered))
        || (preserved.bass && !compatibleLockedNotes(lockedBass, source, span, ordered)));
  });
  return incompatible ? loop.chords : varied;
}

function varyBass(
  loop: GeneratedLoop, chords: ChordEvent[], strength: VariationStrength, random: RandomSource, primary: boolean,
): TimedNote[] {
  const ordered = [...loop.bass].sort((a, b) => a.time - b.time);
  // Authored overlapping/polyphonic bass and legacy spills are intentional
  // stored music. Use performance changes when structural retiming would
  // otherwise erase or truncate them.
  if (ordered.some((note, index) => !isWithinLoop(note, loop)
    || (index > 0 && ordered[index - 1].time + ordered[index - 1].duration > note.time + EPSILON))) {
    return loop.bass.map((note) => isWithinLoop(note, loop) ? { ...note, velocity: varyVelocity(note.velocity, strength, random) } : note);
  }
  const harmony = [...chords].sort((a, b) => a.time - b.time);
  const sourceHarmony = [...loop.chords].sort((a, b) => a.time - b.time);
  const result: TimedNote[] = [];
  const step = 4 / getRhythmicStepCount(loop.settings.sequence);
  const moderateEndings = new Map<number, string>();
  if (strength === "moderate") {
    ordered.forEach((note, index) => {
      const bar = Math.floor(note.time / 4);
      const previous = ordered[index - 1];
      const span = chordAt(harmony, note.time);
      if (bar % 2 === 1 && previous && Math.floor(previous.time / 4) === bar
        && chordAt(harmony, previous.time) === span && !isAccent(note)) moderateEndings.set(bar, note.id);
    });
  }
  ordered.forEach((note, index) => {
    if (!isWithinLoop(note, loop)) {
      result.push(note);
      return;
    }
    const span = chordAt(harmony, note.time);
    const previous = ordered[index - 1];
    const next = ordered[index + 1];
    const bar = Math.floor(note.time / 4);
    const anchor = !previous || chordAt(harmony, previous.time) !== span || Math.floor(previous.time / 4) !== bar;
    const response = bar % 2 === 1;
    // Strong response bars leave space by retiring a weak middle trigger.
    // Never retire the first attack in a harmonic span or an accented note.
    const nominal = note.nominalTime ?? note.time;
    const subdivision = Math.round(nominal / step);
    const augment = strength === "strong" && !primary && response && !anchor && !isAccent(note)
      && subdivision % 2 === 1 && Math.abs(nominal - subdivision * step) < EPSILON
      && next && chordAt(harmony, next.time) === span;
    if (augment && result.length && result[result.length - 1].time >= bar * 4) return;
    let pitch = note.pitch;
    if (span) {
      const nextSpan = next && chordAt(harmony, next.time);
      const approaching = next && nextSpan && nextSpan !== span && note.duration <= 1
        && next.time - note.time <= 1.25 && Math.abs(nextSpan.bassNote - pitch) <= 2;
      const target = span.bassNote;
      if (anchor) pitch = target;
      else if ((!isTone(pitch, span) && pitch % 12 !== target % 12 && !approaching)
        || (response && !isAccent(note) && !approaching
          && (strength === "strong" || moderateEndings.get(bar) === note.id))) {
        const supports = new Set([target % 12, ...span.tones.map(Note.chroma)]);
        const upperVoice = span.notes.length ? Math.min(...span.notes.map((voice) => voice.pitch)) - 2 : target + 15;
        const low = Math.max(0, target - 6);
        const high = Math.min(127, Math.max(low, Math.min(target + 12, upperVoice)));
        const relativeBeat = nominal - bar * 4;
        const call = response ? ordered.filter((event) => Math.floor(event.time / 4) === bar - 1) : [];
        const reference = [...call].sort((a, b) => Math.abs((a.nominalTime ?? a.time) - (bar - 1) * 4 - relativeBeat)
          - Math.abs((b.nominalTime ?? b.time) - (bar - 1) * 4 - relativeBeat))[0];
        const referenceSpan = reference && chordAt(sourceHarmony, reference.time);
        const projectedPitch = reference ? target + reference.pitch - (referenceSpan?.bassNote ?? call[0].pitch) : pitch;
        // The answer borrows its pitch direction and register motion from the
        // actual preceding riff, then adapts it to the new harmonic function.
        const preferred = strength === "strong" ? projectedPitch : pitch;
        const candidates = Array.from({ length: high - low + 1 }, (_, offset) => low + offset)
          .filter((candidate) => supports.has(candidate % 12))
          .map((candidate) => ({
            pitch: candidate,
            cost: Math.abs(candidate - preferred) * 1.4 + Math.abs(candidate - pitch) * 0.35
              + random() * 0.6,
          })).sort((a, b) => a.cost - b.cost);
        const ending = moderateEndings.get(bar) === note.id
          ? candidates.find((candidate) => candidate.pitch !== pitch && Math.abs(candidate.pitch - pitch) <= 5)
          : undefined;
        pitch = (ending ?? candidates[0])?.pitch ?? target;
      }
      const upperVoices = [...span.notes, ...loop.melody].filter((voice) =>
        voice.time < note.time + note.duration && voice.time + voice.duration > note.time && voice.pitch > note.pitch);
      if (upperVoices.length > 0) {
        const ceiling = Math.min(...upperVoices.map((voice) => voice.pitch)) - 1;
        if (pitch > ceiling) {
          // Prefer the same harmonic target one octave lower to crossing an
          // existing upper voice. At an extreme authored register retain the
          // original note if no valid octave of the target is available.
          pitch = nearestClass(pitch % 12, note.pitch, 0, ceiling) ?? note.pitch;
        }
      }
    }
    const time = note.time;
    const limit = Math.min(loop.totalBeats, (bar + 1) * 4, next?.time ?? loop.totalBeats);
    const change = harmony.find((chord) => chord.time > time && chord.time < time + note.duration
      && !isTone(pitch, chord) && pitch % 12 !== chord.bassNote % 12);
    const gate = Math.min(note.duration, limit - time, (change?.time ?? loop.totalBeats) - time);
    if (gate <= 0) {
      result.push(note);
      return;
    }
    result.push({
      ...note, pitch, ...(pitch !== note.pitch && { note: Note.fromMidi(pitch) }),
      time, duration: gate, velocity: varyVelocity(note.velocity, strength, random),
    });
  });
  return result;
}

function varyDrums(loop: GeneratedLoop, strength: VariationStrength, random: RandomSource, prefix: string): DrumEvent[] {
  const step = 4 / getRhythmicStepCount(loop.settings.sequence);
  const result = loop.drums.filter((note) => {
    if (!isWithinLoop(note, loop) || strength !== "strong" || note.instrument !== "hihat") return true;
    // Half-time hat responses preserve the kick and snare syncopation. Reset
    // to the chosen subdivision rather than repeatedly multiplying density.
    const nominal = note.nominalTime ?? note.time;
    return Math.floor(nominal / 4) % 2 !== 1 || Math.abs(nominal - Math.round(nominal)) < EPSILON;
  }).map((event) => isWithinLoop(event, loop) ? { ...event, velocity: varyVelocity(event.velocity, strength, random) } : event);

  const hasHit = (instrument: DrumEvent["instrument"], time: number) => result.some((event) =>
    event.instrument === instrument && Math.abs(event.time - time) < 0.08);
  function addHit(instrument: DrumEvent["instrument"], nominalTime: number, velocity: number) {
    const time = applyGrooveToBeat(nominalTime, loop.settings.sequence.groove);
    if (time < 0 || time >= loop.totalBeats || hasHit(instrument, time)) return;
    result.push({
      id: `${prefix}-extra-${instrument}-${Math.round(nominalTime / step)}`,
      instrument, nominalTime, time, grooveOffset: time - nominalTime, expressiveOffset: 0,
      duration: Math.min(instrument === "kick" ? 0.18 : instrument === "snare" ? 0.16 : 0.1, loop.totalBeats - time),
      velocity, articulation: "hit",
    });
  }
  if (strength === "subtle" && loop.settings.sequence.density !== "low" && random() < 0.5) {
    addHit("snare", loop.totalBeats - step, 0.28);
  } else if (strength !== "subtle") {
    const bars = strength === "strong" ? Array.from({ length: loop.settings.length }, (_, bar) => bar) : [loop.settings.length - 1];
    for (const bar of bars) {
      const barStart = bar * 4;
      if (strength === "strong" && bar % 2 === 0 && loop.settings.sequence.density !== "low") {
        for (let beat = 0; beat < 4; beat += 1) addHit("hihat", barStart + beat + (loop.settings.sequence.groove === "triplet" ? 2 / 3 : 0.5), 0.47);
      }
      if (bar === loop.settings.length - 1) addHit("snare", barStart + 4 - step, 0.34);
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

function layersEqual(left: GeneratedLoop, right: GeneratedLoop, layer: LayerName): boolean {
  return left[layer] === right[layer] || JSON.stringify(left[layer]) === JSON.stringify(right[layer]);
}

// Subtle touch scales the entire dynamic gesture coherently. A peak's narrow
// dynamic band is stable across repeated interpretations, so accents do not
// gradually converge on an unrelated performance profile.
function subtleTouch<T extends MusicalEvent>(source: T[], performed: T[], random: RandomSource): T[] {
  const peak = Math.max(0, ...source.map((event) => event.velocity));
  if (!peak) return performed;
  const center = Math.round(peak * 10) / 10;
  const target = peak < 0.1 ? peak : Math.min(1, center + (random() * 2 - 1) * 0.018);
  const gain = Math.max(0.955, Math.min(1.045, target / peak));
  const accents = new Map(source.map((event) => [event.id, event.velocity]));
  return performed.map((event) => ({ ...event, velocity: Math.min(1, (accents.get(event.id) ?? event.velocity) * gain) }));
}

function subtleLine(source: TimedNote[], performed: TimedNote[], loop: GeneratedLoop, random: RandomSource): TimedNote[] {
  const notes = subtleTouch(source, performed, random);
  const ordered = [...notes].sort((a, b) => a.time - b.time);
  if (ordered.some((note, index) => !isWithinLoop(note, loop)
    || (index > 0 && ordered[index - 1].time + ordered[index - 1].duration > note.time + EPSILON))) return notes;
  return ordered.map((note, index) => {
    if (note.nominalTime === undefined || note.grooveOffset === undefined || note.expressiveOffset === undefined
      || note.duration < 0.18 || note.articulation === "manual") return note;
    const change = loop.chords.find((chord) => chord.time > note.time);
    const limit = Math.min(ordered[index + 1]?.time ?? loop.totalBeats, change?.time ?? loop.totalBeats, loop.totalBeats);
    // Choose a gate in a stable, very narrow band, only where the existing
    // phrase has space. The performed timing and silence are otherwise intact.
    const center = Math.round(note.duration * 24) / 24;
    const halfWidth = 1 / 96;
    if (note.time + Math.max(note.duration, center + halfWidth) + 1 / 24 > limit) return note;
    return { ...note, duration: center + (random() * 2 - 1) * halfWidth };
  });
}

function subtlePerformance(
  source: GeneratedLoop, performed: GeneratedLoop, keep: LayerToggles, stream: (layer: LayerName) => RandomSource,
): GeneratedLoop {
  const chordVoices = keep.chords ? [] : subtleTouch(
    source.chords.flatMap((span) => span.notes), performed.chords.flatMap((span) => span.notes), stream("chords"));
  const chordById = new Map(chordVoices.map((note) => [note.id, note]));
  return {
    ...performed,
    chords: keep.chords ? source.chords : performed.chords.map((span) => ({
      ...span, notes: span.notes.map((note) => chordById.get(note.id) ?? note),
    })),
    melody: keep.melody ? source.melody : subtleLine(source.melody, performed.melody, source, stream("melody")),
    bass: keep.bass ? source.bass : subtleLine(source.bass, performed.bass, source, stream("bass")),
    drums: keep.drums ? source.drums : subtleTouch(source.drums, performed.drums, stream("drums")),
  };
}

/** Reinterpret a stored musical idea, with the original events as the source. */
export function varyLoop(
  loop: GeneratedLoop, strength: VariationStrength, preservedLayers: LayerToggles, variationSeed = createGenerationSeed(),
  composition: CompositionMode = loop.settings.composition ?? "standard",
): GeneratedLoop {
  if (LAYERS.every((layer) => preservedLayers[layer] || (layer === "chords" ? loop.chords.every((span) => !span.notes.length) : !loop[layer].length))) return loop;
  const seed = variationSeed >>> 0;
  const identity = describeMusicalIdentity(loop);
  const configuration = LAYERS.map((layer) => preservedLayers[layer] ? "1" : "0").join("");
  const revisionSeed = Math.floor(createRandomStream(seed, `${identity.fingerprint}:${strength}:${configuration}`)() * 0x100000000);
  const engineVersion = composition === "experimental" ? EXPERIMENTAL_ENGINE_VERSION : VARIATION_ENGINE_VERSION;
  const id = `${composition === "experimental" ? "experimental-" : ""}variation-${revisionSeed.toString(36)}-${seed.toString(36)}`;
  const stream = (layer: LayerName) => createRandomStream(seed, `variation:${layer}:${identity.fingerprint}`);
  const chords = strength === "subtle" || preservedLayers.chords || loop.chords.every((span) => !span.notes.length)
    ? loop.chords : varyChords(loop, strength, preservedLayers, stream("chords"), `${id}-chords`);
  const bass = strength === "subtle" || preservedLayers.bass || !loop.bass.length ? loop.bass
    : varyBass(loop, chords, strength, stream("bass"), identity.primaryMotif?.layer === "bass");
  const keptAnchors = [
    ...(preservedLayers.bass ? loop.bass : []),
    ...(preservedLayers.drums && identity.primaryMotif?.layer === "drums"
      ? loop.drums.filter((hit) => hit.instrument !== "hihat" && hit.velocity >= 0.65) : []),
  ];
  const melody = strength === "subtle" || preservedLayers.melody || !loop.melody.length ? loop.melody
    : developMelody(loop, chords, bass, strength, stream("melody"), `${id}-melody`, keptAnchors);
  const drums = strength === "subtle" || preservedLayers.drums || !loop.drums.length ? loop.drums
    : varyDrums(loop, strength, stream("drums"), `${id}-drums`);
  const settings = withComposition(loop.settings, composition);
  const performed = developGroove({ ...loop, settings, chords, bass, melody, drums }, {
    mode: strength,
    keep: strength === "subtle" ? { ...preservedLayers, chords: true } : preservedLayers,
    seed: revisionSeed, source: loop,
  });
  const varied = strength === "subtle" ? subtlePerformance(loop, performed, preservedLayers, stream) : performed;
  const changed = LAYERS.filter((layer) => !layersEqual(loop, varied, layer));
  if (!changed.length) return loop;
  const revisions = { ...(loop.generation?.layerRevisions ?? { chords: 0, melody: 0, bass: 0, drums: 0 }) };
  for (const layer of changed) revisions[layer] = Math.min(Number.MAX_SAFE_INTEGER, revisions[layer] + 1);
  return {
    ...varied, id, settings,
    generation: {
      seed: loop.generation?.seed ?? Math.floor(createRandomStream(0, loop.id)() * 0x100000000),
      engineVersion,
      layerRevisions: revisions,
      variation: {
        parentLoopId: loop.id,
        parentRevisionId: identity.fingerprint,
        seed,
        engineVersion,
        strength,
        preservedLayers: { ...preservedLayers },
        motifId: identity.motifId,
      },
    },
  };
}
