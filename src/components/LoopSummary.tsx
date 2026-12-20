import type { GeneratedLoop } from "../music/types";
import { Input } from "./ui/input";

interface LoopSummaryProps {
  loop: GeneratedLoop | null;
  compact?: boolean;
  onTempoChange: (tempo: number) => void;
}

export function LoopSummary({ loop, compact = false, onTempoChange }: LoopSummaryProps) {
  if (!loop) {
    return (
      <section className="rounded-lg border border-dashed border-border bg-white/50 p-4 dark:bg-[#17152d]">
        <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">Current Loop</p>
        <p className="m-0 text-sm text-muted-foreground">
          Generate a loop to preview the structure before exporting it to MIDI.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-border bg-white/55 p-4 dark:bg-[#17152d]">
      <p className="mb-2 text-sm font-semibold uppercase tracking-[0.16em] text-muted-foreground">Current Loop</p>
      <p className="mb-2 text-base font-semibold text-foreground">
        Key / Scale: {loop.settings.key} {loop.settings.scale}
      </p>
      <ul className={`m-0 text-sm text-muted-foreground ${compact ? "space-y-1.5 pl-5" : "space-y-2 pl-5"}`}>
        <li>
          <label className="inline-flex items-center gap-2">
            Current tempo
            <Input
              key={`${loop.id}-${loop.settings.tempo}`}
              aria-label="Current tempo"
              type="number"
              min={60}
              max={180}
              step="any"
              defaultValue={loop.settings.tempo}
              className="h-7 w-20 px-2"
              onBlur={(event) => {
                const tempo = event.currentTarget.valueAsNumber;
                if (Number.isFinite(tempo) && tempo >= 60 && tempo <= 180) onTempoChange(tempo);
                else event.currentTarget.value = String(loop.settings.tempo);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
            BPM
          </label>
        </li>
        <li>Section: {formatSectionLabel(loop.settings.section)}</li>
        {loop.settings.composition === "experimental" && <li>Composition: Experimental</li>}
        <li>
          Chord progression:{" "}
          {loop.chords.length > 0
            ? loop.chords.map((chord) => chord.symbol.split(" ")[0]).join(" - ")
            : "No chords enabled"}
          {loop.chords.length > 0 && !loop.chords.some((chord) => chord.notes.length > 0) ? " (unplayed)" : ""}
          {loop.chords.some((chord) => chord.edited) ? " (edited voicing)" : ""}
        </li>
        <li>Length: {loop.settings.length} bars</li>
        <li>
          Sequence: {loop.settings.sequence.patternLength} steps, {loop.settings.sequence.density} density,{" "}
          {loop.settings.sequence.variation} variation, {loop.settings.sequence.evolution} evolution, {loop.settings.sequence.style},{" "}
          {loop.settings.sequence.groove} groove,{" "}
          {loop.settings.sequence.register} register
        </li>
        <li>Drums: {loop.drums.length > 0 ? `${loop.drums.length} hits` : "No drums enabled"}</li>
      </ul>
    </section>
  );
}

function formatSectionLabel(section: GeneratedLoop["settings"]["section"]): string {
  return section.charAt(0).toUpperCase() + section.slice(1);
}
