import type { LayerName, LayerToggles } from "../music/types";

interface LayerToggleGroupProps {
  value: LayerToggles;
  onChange: (next: LayerToggles) => void;
  preservedLayers: LayerToggles;
  onPreservedLayersChange: (next: LayerToggles) => void;
  onRerollLayer: (layer: LayerName) => void;
  canReroll: boolean;
  protectKept: boolean;
}

const LAYER_OPTIONS: LayerName[] = ["chords", "melody", "bass", "drums"];

export function LayerToggleGroup({ value, onChange, preservedLayers, onPreservedLayersChange, onRerollLayer, canReroll, protectKept }: LayerToggleGroupProps) {
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-muted-foreground">
        <tr>
          <th scope="col" className="pb-2 text-left font-medium">Layer</th>
          <th scope="col" className="pb-2 font-medium">Hear</th>
          <th scope="col" className="pb-2 font-medium">Keep</th>
          <th scope="col" className="pb-2 font-medium">Reroll</th>
        </tr>
      </thead>
      <tbody>
        {LAYER_OPTIONS.map((layer) => (
          <tr className="border-t border-border/70" key={layer}>
            <th scope="row" className="py-1 text-left font-medium capitalize">{layer}</th>
            <td className="text-center">
              <label className="flex min-h-8 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  aria-label={`Hear ${layer}`}
                  className="h-4 w-4 accent-primary"
                  checked={value[layer]}
                  onChange={(event) => onChange({ ...value, [layer]: event.target.checked })}
                />
              </label>
            </td>
            <td className="text-center">
              <label className="flex min-h-8 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  aria-label={`Keep ${layer}`}
                  className="h-4 w-4 accent-primary"
                  checked={preservedLayers[layer]}
                  onChange={(event) => onPreservedLayersChange({ ...preservedLayers, [layer]: event.target.checked })}
                />
              </label>
            </td>
            <td className="py-1 text-center">
              <button
                type="button"
                onClick={() => onRerollLayer(layer)}
                disabled={!canReroll || (protectKept && preservedLayers[layer])}
                className="inline-flex items-center justify-center rounded-md border border-border bg-white/60 px-3 py-1.5 text-sm text-foreground shadow-sm transition hover:bg-white/80 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white/5 dark:hover:bg-white/10"
                title={protectKept && preservedLayers[layer] ? "Clear Keep to reroll this layer" : `Reroll ${layer}`}
                aria-label={`Reroll ${layer}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
                  <rect x="5" y="5" width="14" height="14" rx="2.5" />
                  <circle cx="9" cy="9" r="1" fill="currentColor" stroke="none" />
                  <circle cx="15" cy="9" r="1" fill="currentColor" stroke="none" />
                  <circle cx="9" cy="15" r="1" fill="currentColor" stroke="none" />
                  <circle cx="15" cy="15" r="1" fill="currentColor" stroke="none" />
                </svg>
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
