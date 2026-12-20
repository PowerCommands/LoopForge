import { ControlField } from "./ControlField";
import { LayerToggleGroup } from "./LayerToggleGroup";
import { LoopSummary } from "./LoopSummary";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Select } from "./ui/select";
import {
  SEQUENCE_DENSITY_OPTIONS,
  SEQUENCE_EVOLUTION_OPTIONS,
  SEQUENCE_GROOVE_OPTIONS,
  SEQUENCE_PATTERN_LENGTH_OPTIONS,
  SEQUENCE_REGISTER_OPTIONS,
  SEQUENCE_STYLE_OPTIONS,
  SEQUENCE_VARIATION_OPTIONS,
} from "../music/constants";
import type { GeneratedLoop, LayerName, LoopSettings, Mood, ScaleType, LayerToggles, Section, VariationStrength } from "../music/types";

interface SectionOption {
  value: Section;
  label: string;
}

interface LeftSidebarProps {
  settings: LoopSettings;
  audibleLayers: LayerToggles;
  preservedLayers: LayerToggles;
  variationStrength: VariationStrength;
  variationStatus: string | null;
  loop: GeneratedLoop | null;
  keyOptions: readonly string[];
  scaleOptions: readonly ScaleType[];
  moodOptions: readonly Mood[];
  sectionOptions: readonly SectionOption[];
  canGenerate: boolean;
  canVary: boolean;
  hasCurrentLoop: boolean;
  isPlaying: boolean;
  autoplay: boolean;
  onUpdateSetting: <K extends keyof LoopSettings>(key: K, value: LoopSettings[K]) => void;
  onUpdateCurrentTempo: (tempo: number) => void;
  onUpdateLayers: (layers: LayerToggles) => void;
  onPreservedLayersChange: (layers: LayerToggles) => void;
  onVariationStrengthChange: (strength: VariationStrength) => void;
  onRerollLayer: (layer: LayerName) => void;
  onAutoplayChange: (autoplay: boolean) => void;
  onGenerate: (seed?: number) => void;
  onVary: () => void;
  onPlay: () => void;
  onStop: () => void;
  onExportMidi: () => void;
  onAddLoop: () => void;
  onExportWav: () => void;
  isExportingWav: boolean;
}

export function LeftSidebar({
  settings,
  audibleLayers,
  preservedLayers,
  variationStrength,
  variationStatus,
  loop,
  keyOptions,
  scaleOptions,
  moodOptions,
  sectionOptions,
  canGenerate,
  canVary,
  hasCurrentLoop,
  isPlaying,
  autoplay,
  onUpdateSetting,
  onUpdateCurrentTempo,
  onUpdateLayers,
  onPreservedLayersChange,
  onVariationStrengthChange,
  onRerollLayer,
  onAutoplayChange,
  onGenerate,
  onVary,
  onPlay,
  onStop,
  onExportMidi,
  onAddLoop,
  onExportWav,
  isExportingWav,
}: LeftSidebarProps) {
  const iconClassName = "h-4 w-4";

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,1fr)]">
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>Generator Settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <ControlField label="Key" htmlFor="key">
                <Select id="key" value={settings.key} onChange={(event) => onUpdateSetting("key", event.target.value)}>
                  {keyOptions.map((key) => (
                    <option key={key} value={key}>
                      {key}
                    </option>
                  ))}
                </Select>
              </ControlField>

              <ControlField label="Scale" htmlFor="scale">
                <Select
                  id="scale"
                  value={settings.scale}
                  onChange={(event) => onUpdateSetting("scale", event.target.value as ScaleType)}
                >
                  {scaleOptions.map((scale) => (
                    <option key={scale} value={scale}>
                      {scale}
                    </option>
                  ))}
                </Select>
              </ControlField>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <ControlField label="Tempo" htmlFor="tempo" hint="Recommended range: 80 to 160 BPM">
                <Input
                  id="tempo"
                  type="number"
                  min={60}
                  max={180}
                  value={settings.tempo}
                  onChange={(event) => onUpdateSetting("tempo", Number(event.target.value))}
                />
              </ControlField>

              <ControlField label="Length" htmlFor="length">
                <Select
                  id="length"
                  value={settings.length}
                  onChange={(event) => onUpdateSetting("length", Number(event.target.value) as 2 | 4)}
                >
                  <option value={2}>2 bars</option>
                  <option value={4}>4 bars</option>
                </Select>
              </ControlField>
            </div>

            <ControlField label="Mood" htmlFor="mood">
              <Select
                id="mood"
                value={settings.mood}
                onChange={(event) => onUpdateSetting("mood", event.target.value as Mood)}
              >
                {moodOptions.map((mood) => (
                  <option key={mood} value={mood}>
                    {mood}
                  </option>
                ))}
              </Select>
            </ControlField>

            <div className="space-y-2">
              <ControlField label="Composition" htmlFor="composition" hint={settings.composition === "experimental"
                ? "Explore unexpected chords, offbeat answers and space. Try Generate, reroll, Moderate or Strong Vary, or a song sketch."
                : "Use the familiar sound for new loops, variations and sketches."}>
                <Select id="composition" aria-label="Composition" value={settings.composition ?? "standard"}
                  onChange={(event) => onUpdateSetting("composition", event.target.value === "experimental" ? "experimental" : undefined)}>
                  <option value="standard">Standard</option>
                  <option value="experimental">Experimental</option>
                </Select>
              </ControlField>
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">Replay a seed</summary>
                <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(event) => {
                  event.preventDefault();
                  const seed = Number(new FormData(event.currentTarget).get("seed"));
                  if (Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff) onGenerate(seed);
                }}>
                  <ControlField label="Generation seed" htmlFor="composition-seed">
                    <Input key={loop?.generation?.seed} id="composition-seed" name="seed" className="w-36"
                      type="number" min={0} max={4294967295} step={1} required defaultValue={loop?.generation?.seed} />
                  </ControlField>
                  <Button type="submit" variant="secondary" disabled={!canGenerate}>Generate from seed</Button>
                  <span>Starts fresh with these settings. Switch composition and reuse the seed to compare. Edits and variations require the saved idea.</span>
                </form>
              </details>
            </div>

            <ControlField label="Section" htmlFor="section" hint="Shapes the loop for its role in a song.">
              <Select
                id="section"
                value={settings.section}
                onChange={(event) => onUpdateSetting("section", event.target.value as Section)}
              >
                {sectionOptions.map((section) => (
                  <option key={section.value} value={section.value}>
                    {section.label}
                  </option>
                ))}
              </Select>
            </ControlField>

            <div className="rounded-lg border border-border bg-white/45 p-3 dark:bg-white/5">
              <div className="mb-3">
                <p className="m-0 text-sm font-semibold text-foreground">Bass / Melody Sequence</p>
              </div>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                <ControlField label="Pattern Length" htmlFor="pattern-length">
                  <Select
                    id="pattern-length"
                    value={settings.sequence.patternLength}
                    onChange={(event) =>
                      onUpdateSetting("sequence", {
                        ...settings.sequence,
                        patternLength: Number(event.target.value) as 8 | 16,
                      })
                    }
                  >
                    {SEQUENCE_PATTERN_LENGTH_OPTIONS.map((length) => (
                      <option key={length} value={length}>
                        {length} steps
                      </option>
                    ))}
                  </Select>
                </ControlField>

                <ControlField label="Style" htmlFor="sequence-style">
                  <Select
                    id="sequence-style"
                    value={settings.sequence.style}
                    onChange={(event) =>
                      onUpdateSetting("sequence", {
                        ...settings.sequence,
                        style: event.target.value as LoopSettings["sequence"]["style"],
                      })
                    }
                  >
                    {SEQUENCE_STYLE_OPTIONS.map((style) => (
                      <option key={style} value={style}>
                        {style}
                      </option>
                    ))}
                  </Select>
                </ControlField>

                <ControlField label="Density" htmlFor="sequence-density">
                  <Select
                    id="sequence-density"
                    value={settings.sequence.density}
                    onChange={(event) =>
                      onUpdateSetting("sequence", {
                        ...settings.sequence,
                        density: event.target.value as LoopSettings["sequence"]["density"],
                      })
                    }
                  >
                    {SEQUENCE_DENSITY_OPTIONS.map((density) => (
                      <option key={density} value={density}>
                        {density}
                      </option>
                    ))}
                  </Select>
                </ControlField>

                <ControlField label="Pattern Variation" htmlFor="sequence-variation">
                  <Select
                    id="sequence-variation"
                    value={settings.sequence.variation}
                    onChange={(event) =>
                      onUpdateSetting("sequence", {
                        ...settings.sequence,
                        variation: event.target.value as LoopSettings["sequence"]["variation"],
                      })
                    }
                  >
                    {SEQUENCE_VARIATION_OPTIONS.map((variation) => (
                      <option key={variation} value={variation}>
                        {variation}
                      </option>
                    ))}
                  </Select>
                </ControlField>

                <ControlField label="Evolution" htmlFor="sequence-evolution">
                  <Select
                    id="sequence-evolution"
                    value={settings.sequence.evolution}
                    onChange={(event) =>
                      onUpdateSetting("sequence", {
                        ...settings.sequence,
                        evolution: event.target.value as LoopSettings["sequence"]["evolution"],
                      })
                    }
                  >
                    {SEQUENCE_EVOLUTION_OPTIONS.map((evolution) => (
                      <option key={evolution} value={evolution}>
                        {evolution}
                      </option>
                    ))}
                  </Select>
                </ControlField>

                <ControlField label="Groove" htmlFor="sequence-groove">
                  <Select
                    id="sequence-groove"
                    value={settings.sequence.groove}
                    onChange={(event) =>
                      onUpdateSetting("sequence", {
                        ...settings.sequence,
                        groove: event.target.value as LoopSettings["sequence"]["groove"],
                      })
                    }
                  >
                    {SEQUENCE_GROOVE_OPTIONS.map((groove) => (
                      <option key={groove} value={groove}>
                        {groove}
                      </option>
                    ))}
                  </Select>
                </ControlField>

                <ControlField label="Register" htmlFor="sequence-register">
                  <Select
                    id="sequence-register"
                    value={settings.sequence.register}
                    onChange={(event) =>
                      onUpdateSetting("sequence", {
                        ...settings.sequence,
                        register: event.target.value as LoopSettings["sequence"]["register"],
                      })
                    }
                  >
                    {SEQUENCE_REGISTER_OPTIONS.map((register) => (
                      <option key={register} value={register}>
                        {register}
                      </option>
                    ))}
                  </Select>
                </ControlField>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle>Layers</CardTitle>
          </CardHeader>
          <CardContent>
            <LayerToggleGroup
              value={audibleLayers}
              onChange={onUpdateLayers}
              preservedLayers={preservedLayers}
              onPreservedLayersChange={onPreservedLayersChange}
              onRerollLayer={onRerollLayer}
              canReroll={hasCurrentLoop}
              protectKept={settings.composition === "experimental"}
            />
            <p className="mt-2 text-xs text-muted-foreground">
              Hear controls Studio playback only. Keep protects layers during Vary and Develop.
              {settings.composition === "experimental" && " Experimental sketches also keep these layers throughout. Generate starts fresh."}
            </p>
            <section className="mt-4 rounded-lg border border-border bg-white/45 p-3 dark:bg-white/5" aria-label="Keep &amp; Vary">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <ControlField label="Variation strength" htmlFor="variation-strength">
                    <Select
                      id="variation-strength"
                      value={variationStrength}
                      onChange={(event) => onVariationStrengthChange(event.target.value as VariationStrength)}
                    >
                      <option value="subtle">Subtle</option>
                      <option value="moderate">Moderate</option>
                      <option value="strong">Strong</option>
                    </Select>
                  </ControlField>
                </div>
                <Button type="button" className="h-11 shrink-0" title="Vary" onClick={onVary} disabled={!canVary}>
                  Vary
                </Button>
              </div>
              <p className="mb-0 mt-2 text-xs text-muted-foreground" role="status">
                {variationStatus ?? "Explore a related idea, then use Undo and Redo to compare."}
              </p>
            </section>
            <div className="mt-4">
              <ControlField label="Layers for next Generate">
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(settings.layers) as LayerName[]).map((layer) => (
                    <label className="flex items-center gap-2 text-sm capitalize" key={layer}>
                      <input
                        type="checkbox"
                        aria-label={`Generate ${layer}`}
                        checked={settings.layers[layer]}
                        onChange={(event) => onUpdateSetting("layers", { ...settings.layers, [layer]: event.target.checked })}
                        className="h-4 w-4 accent-primary"
                      />
                      {layer}
                    </label>
                  ))}
                </div>
              </ControlField>
            </div>
            <div className="mt-4">
              <LoopSummary loop={loop} compact onTempoChange={onUpdateCurrentTempo} />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-nowrap items-center gap-3 overflow-x-auto">
            <Button type="button" onClick={() => onGenerate()} disabled={!canGenerate} className="shrink-0 gap-2 px-3" title="Generate">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={iconClassName} aria-hidden="true">
                <rect x="5" y="5" width="14" height="14" rx="2.5" />
                <circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
                <circle cx="15" cy="9" r="1" fill="currentColor" stroke="none" />
                <circle cx="9" cy="15" r="1" fill="currentColor" stroke="none" />
                <circle cx="15" cy="15" r="1" fill="currentColor" stroke="none" />
              </svg>
              Generate
            </Button>
            <Button
              type="button"
              onClick={onPlay}
              disabled={!hasCurrentLoop}
              className="shrink-0 px-3"
              title={isPlaying ? "Restart" : "Play"}
            >
              {isPlaying ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={iconClassName} aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7" />
                  <path d="M3 3v6h6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
                  <path d="M8 5.14v13.72a1 1 0 0 0 1.52.86l10.29-6.86a1 1 0 0 0 0-1.66L9.52 4.28A1 1 0 0 0 8 5.14Z" />
                </svg>
              )}
            </Button>
            <Button type="button" variant="secondary" onClick={onStop} className="shrink-0 px-3" title="Stop">
              <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
                <rect x="6" y="6" width="12" height="12" rx="1.5" />
              </svg>
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onExportMidi}
              disabled={!hasCurrentLoop}
              className="shrink-0 px-3"
              title="Export MIDI"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={iconClassName} aria-hidden="true">
                <path d="M12 3v12" />
                <path d="m7 10 5 5 5-5" />
                <path d="M5 19h14" />
              </svg>
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={onAddLoop}
              disabled={!hasCurrentLoop}
              className="shrink-0 px-3"
              title="Add loop"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={iconClassName} aria-hidden="true">
                <path d="M12 5v14" />
                <path d="M5 12h14" />
              </svg>
            </Button>
            <label className="ml-2 inline-flex shrink-0 items-center gap-2 rounded-md border border-border bg-white/55 px-3 py-2 text-sm text-foreground dark:bg-white/5">
              <input
                type="checkbox"
                checked={autoplay}
                onChange={(event) => onAutoplayChange(event.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span className="font-medium">Autoplay</span>
            </label>
            <Button
              type="button"
              variant="secondary"
              onClick={onExportWav}
              disabled={!hasCurrentLoop || isExportingWav}
              className="shrink-0 gap-2 px-3"
              title="Export WAV"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={iconClassName} aria-hidden="true">
                <path d="M12 3v12" />
                <path d="m7 10 5 5 5-5" />
                <path d="M5 19h14" />
              </svg>
              <span>{isExportingWav ? "Exporting WAV..." : "Export WAV"}</span>
            </Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            MIDI and WAV include all layers, even muted ones. WAV keeps the exact loop length and ignores listening volume.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
