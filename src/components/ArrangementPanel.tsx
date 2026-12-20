import { useState } from "react";
import type { LayerName, LayerToggles, SavedLoop, SongStructure, VariationStrength } from "../music/types";
import { getArrangementSeconds } from "../music/arrangement";
import { audibleLayersForLoop } from "../music/loopHistory";
import { SONG_SECTION_LABELS, SONG_STRUCTURES } from "../music/songSketch";
import { useConfirmDialog } from "./ui/confirm-dialog";
import { Button } from "./ui/button";
import { ExportDialog, type ExportFormat } from "./ui/export-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Select } from "./ui/select";

interface ArrangementPanelProps {
  savedLoops: SavedLoop[];
  arrangementName: string;
  arrangementUrl: string;
  isEditingArrangement: boolean;
  canCreateSketch: boolean;
  sketchStatus: string | null;
  preservedLayers: LayerToggles;
  variationStrength: VariationStrength;
  canUndo: boolean;
  canRedo: boolean;
  isExportingWav: boolean;
  onCreateSketch: (structure: SongStructure) => void;
  onKeepSection: (id: string, kept: boolean) => void;
  onDevelopSection: (id: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onRename: (id: string, name: string) => void;
  onReorder: (sourceId: string, targetId: string) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onPlayLoop: (savedLoop: SavedLoop) => void;
  onEditLoop: (savedLoop: SavedLoop) => void;
  onArrangementNameChange: (name: string) => void;
  onArrangementUrlChange: (url: string) => void;
  onPlayArrangement: () => void;
  onStopArrangement: () => void;
  onSaveArrangement: () => void;
  onExportArrangement: (format: ExportFormat) => void;
}

export function ArrangementPanel({
  savedLoops,
  arrangementName,
  arrangementUrl,
  isEditingArrangement,
  canCreateSketch,
  sketchStatus,
  preservedLayers,
  variationStrength,
  canUndo,
  canRedo,
  isExportingWav,
  onCreateSketch,
  onKeepSection,
  onDevelopSection,
  onUndo,
  onRedo,
  onRename,
  onReorder,
  onRemove,
  onClearAll,
  onPlayLoop,
  onEditLoop,
  onArrangementNameChange,
  onArrangementUrlChange,
  onPlayArrangement,
  onStopArrangement,
  onSaveArrangement,
  onExportArrangement,
}: ArrangementPanelProps) {
  const canSaveArrangement = savedLoops.length > 0 && arrangementName.trim().length > 0;
  const totalSeconds = getArrangementSeconds(savedLoops);
  const [draggedLoopId, setDraggedLoopId] = useState<string | null>(null);
  const [structure, setStructure] = useState<SongStructure>("standard");
  const [exportOpen, setExportOpen] = useState(false);
  const confirm = useConfirmDialog();
  const isSongSketch = savedLoops.some((savedLoop) => savedLoop.songSection !== undefined);

  const handleCreateSketch = async () => {
    if (savedLoops.length > 0) {
      const shouldContinue = await confirm({
        title: "Create a New Song Sketch?",
        description: "This replaces the current arrangement draft with related sections from the current loop. Arrangement Undo restores the previous draft. Any existing Library arrangement stays saved.",
        confirmLabel: "Create Sketch",
      });
      if (!shouldContinue) return;
    }
    onCreateSketch(structure);
  };

  const handleClearAll = async () => {
    const shouldContinue = await confirm({
      title: "Clear Arrangement?",
      description: "This removes all loops currently loaded in the arrangement.",
      confirmLabel: "Clear All",
      tone: "destructive",
    });

    if (!shouldContinue) {
      return;
    }

    onClearAll();
  };

  const handleEditLoop = async (savedLoop: SavedLoop) => {
    const shouldContinue = await confirm({
      title: "Open Loop For Editing?",
      description: savedLoop.songSection?.kept
        ? "This opens a separate editable copy of the kept section in Studio. Unkeep and reopen to update the arrangement entry."
        : "The current piano roll loop will be replaced with this arrangement loop.",
      confirmLabel: "Open Loop",
    });

    if (!shouldContinue) {
      return;
    }

    onEditLoop(savedLoop);
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle>Arrangement</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3 rounded-lg border border-border bg-white/45 p-3 dark:bg-white/5">
          <label htmlFor="song-structure" className="block text-sm font-medium text-foreground">Song structure</label>
          <Select id="song-structure" aria-label="Song structure" value={structure} onChange={(event) => setStructure(event.target.value as SongStructure)}>
            {SONG_STRUCTURES.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </Select>
          <p className="m-0 text-xs leading-5 text-muted-foreground">{SONG_STRUCTURES.find((option) => option.id === structure)?.description}</p>
          <Button type="button" className="w-full" onClick={() => void handleCreateSketch()} disabled={!canCreateSketch}>
            Create Song Sketch
          </Button>
          <p className="m-0 text-xs text-muted-foreground">Develop the current loop into related song sections.</p>
        </div>
        <div className="flex gap-3">
          <Button type="button" onClick={onPlayArrangement} disabled={savedLoops.length === 0} className="flex-1">
            Play
          </Button>
          <Button type="button" variant="secondary" onClick={onStopArrangement} className="flex-1">
            Stop
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={!canUndo} onClick={onUndo} aria-label="Undo arrangement">
            Undo
          </Button>
          <Button type="button" variant="secondary" size="sm" disabled={!canRedo} onClick={onRedo} aria-label="Redo arrangement">
            Redo
          </Button>
        </div>
        {sketchStatus && <p role="status" className="m-0 text-sm text-muted-foreground">{sketchStatus}</p>}

        {savedLoops.length > 0 ? (
          <div className="flex items-center justify-between gap-3">
            <p className="m-0 text-sm font-medium text-muted-foreground">Total arrangement time: {totalSeconds} sec</p>
            <Button type="button" size="sm" variant="secondary" onClick={handleClearAll}>
              Clear all
            </Button>
          </div>
        ) : null}

        <Input
          type="text"
          value={arrangementName}
          onChange={(event) => onArrangementNameChange(event.target.value)}
          placeholder="Arrangement name"
          aria-label="Arrangement name"
        />
        <Input
          type="url"
          value={arrangementUrl}
          onChange={(event) => onArrangementUrlChange(event.target.value)}
          placeholder="Arrangement URL"
          aria-label="Arrangement URL"
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={onSaveArrangement} disabled={!canSaveArrangement} className="flex-1">
            {isEditingArrangement ? "Update Arrangement" : "Save Arrangement"}
          </Button>
          <Button type="button" variant="secondary" onClick={() => setExportOpen(true)} disabled={savedLoops.length === 0} className="flex-1">
            Export Arrangement
          </Button>
        </div>

        {savedLoops.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-white/45 px-4 py-6 text-sm text-muted-foreground dark:bg-[#17152d]">
            Add individual loops or create a song sketch from the current loop.
          </div>
        ) : (
          <div className="space-y-3">
            {isSongSketch && (
              <p className="m-0 text-xs leading-5 text-muted-foreground">
                Develop uses the Studio's {variationStrength} strength and layer Keep selection. Keep a section to preserve its complete musical document during development.
              </p>
            )}
            {savedLoops.map((savedLoop, index) => {
              const section = savedLoop.songSection;
              const content = audibleLayersForLoop(savedLoop.loop);
              const canDevelop = !section?.kept && (Object.keys(content) as LayerName[]).some((layer) => content[layer] && !preservedLayers[layer]);
              const role = section?.role ?? savedLoop.loop.settings.section;
              return (
                <section
                  className={`rounded-md border border-border bg-white/60 p-4 transition dark:bg-[#17152d] ${draggedLoopId === savedLoop.id ? "opacity-70" : ""}`}
                  key={savedLoop.id}
                  draggable
                  onDragStart={() => setDraggedLoopId(savedLoop.id)}
                  onDragEnd={() => setDraggedLoopId(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();

                    if (!draggedLoopId || draggedLoopId === savedLoop.id) {
                      return;
                    }

                    onReorder(draggedLoopId, savedLoop.id);
                    setDraggedLoopId(null);
                  }}
                >
                  <Input
                    type="text"
                    value={savedLoop.name}
                    onChange={(event) => onRename(savedLoop.id, event.target.value)}
                    aria-label={`Loop name ${index + 1}`}
                  />
                  <p className="mb-0 mt-3 text-sm text-muted-foreground">
                    {savedLoop.loop.settings.key} {savedLoop.loop.settings.scale} | {savedLoop.loop.settings.tempo} BPM |{" "}
                    {savedLoop.loop.settings.length} bars | {savedLoop.seconds} sec | {savedLoop.loop.settings.mood} |{" "}
                    {SONG_SECTION_LABELS[role]}
                    {section && savedLoop.loop.id === section.sourceLoopId && " | Source idea"}
                  </p>
                  <p className="mb-0 mt-2 text-sm text-muted-foreground">
                    {savedLoop.loop.chords.length > 0
                      ? savedLoop.loop.chords.map((chord) => chord.symbol.split(" ")[0]).join(" - ")
                      : "No chords"}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={() => onPlayLoop(savedLoop)} title="Play loop" aria-label="Play loop">
                      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                        <path d="M8 5.14v13.72a1 1 0 0 0 1.52.86l10.29-6.86a1 1 0 0 0 0-1.66L9.52 4.28A1 1 0 0 0 8 5.14Z" />
                      </svg>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleEditLoop(savedLoop)}
                      title="Edit loop"
                      aria-label="Edit loop"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
                        <path d="M12 20h9" />
                        <path d="m16.5 3.5 4 4L7 21H3v-4L16.5 3.5Z" />
                      </svg>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => onRemove(savedLoop.id)}
                      title="Remove loop"
                      aria-label="Remove loop"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
                        <path d="M3 6h18" />
                        <path d="M8 6V4h8v2" />
                        <path d="M19 6l-1 14H6L5 6" />
                        <path d="M10 11v6" />
                        <path d="M14 11v6" />
                      </svg>
                    </Button>
                  </div>
                  {section && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <label className="flex items-center gap-2 text-sm text-foreground">
                        <input
                          type="checkbox"
                          checked={section.kept}
                          onChange={(event) => onKeepSection(savedLoop.id, event.target.checked)}
                          aria-label={`Keep section ${index + 1}: ${savedLoop.name}`}
                          className="h-4 w-4 accent-primary"
                        />
                        Keep section
                      </label>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => onDevelopSection(savedLoop.id)}
                        disabled={!canDevelop}
                        title={section.kept ? "Section is kept" : canDevelop ? "Develop this section using Studio Keep and Vary" : "Clear Keep on a layer in this section"}
                        aria-label={`Develop section ${index + 1}: ${savedLoop.name}`}
                      >
                        Develop
                      </Button>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

      </CardContent>
      <ExportDialog
        open={exportOpen}
        title={`Export ${arrangementName.trim() || "Arrangement"}`}
        description="Both formats include the complete arrangement and its saved layers. WAV lets the final notes ring out and ignores listening volume."
        isExportingWav={isExportingWav}
        onClose={() => setExportOpen(false)}
        onDownload={(format) => {
          onExportArrangement(format);
          setExportOpen(false);
        }}
      />
    </Card>
  );
}
