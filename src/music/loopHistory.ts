import type { GeneratedLoop, LayerToggles } from "./types";

interface LoopSnapshot {
  contextId: number;
  loop: GeneratedLoop;
  savedLoop: GeneratedLoop;
  editingSavedLoopId: string | null;
}

export interface LoopHistory extends LoopSnapshot {
  nextContextId: number;
  undo: LoopSnapshot[];
  redo: LoopSnapshot[];
}

export type LoopAction =
  | { type: "edit"; loop: GeneratedLoop }
  | { type: "open"; loop: GeneratedLoop; editingSavedLoopId: string | null }
  | { type: "save"; editingSavedLoopId?: string | null; loop?: GeneratedLoop }
  | { type: "restore"; loop: GeneratedLoop; savedLoop: GeneratedLoop; editingSavedLoopId: string | null }
  | { type: "detach"; savedLoopId?: string }
  | { type: "reset" | "undo" | "redo" };

export function createLoopHistory(loop: GeneratedLoop, savedLoop = loop, editingSavedLoopId: string | null = null): LoopHistory {
  return { contextId: 0, nextContextId: 1, loop, savedLoop, editingSavedLoopId, undo: [], redo: [] };
}

function snapshot(history: LoopHistory): LoopSnapshot {
  return { contextId: history.contextId, loop: history.loop, savedLoop: history.savedLoop, editingSavedLoopId: history.editingSavedLoopId };
}

export function loopsEqual(left: GeneratedLoop, right: GeneratedLoop): boolean {
  if (left === right) return true;
  const sortObjectKeys = (_key: string, value: unknown) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey)))
      : value;
  return JSON.stringify(left, sortObjectKeys) === JSON.stringify(right, sortObjectKeys);
}

function replace(history: LoopHistory, next: LoopSnapshot): LoopHistory {
  return { ...next, nextContextId: history.nextContextId, undo: [...history.undo, snapshot(history)], redo: [] };
}

export function loopHistoryReducer(history: LoopHistory, action: LoopAction): LoopHistory {
  switch (action.type) {
    case "edit":
      return loopsEqual(history.loop, action.loop) ? history : replace(history, { ...snapshot(history), loop: action.loop });
    case "open":
      return {
        ...replace(history, { contextId: history.nextContextId, loop: action.loop, savedLoop: action.loop, editingSavedLoopId: action.editingSavedLoopId }),
        nextContextId: history.nextContextId + 1,
      };
    case "save": {
      const savedLoop = action.loop ?? history.loop;
      const editingSavedLoopId = action.editingSavedLoopId === undefined ? history.editingSavedLoopId : action.editingSavedLoopId;
      const updateSaved = (entry: LoopSnapshot): LoopSnapshot => {
        if (entry.contextId === history.contextId || (editingSavedLoopId !== null && entry.editingSavedLoopId === editingSavedLoopId)) {
          return { ...entry, savedLoop, editingSavedLoopId };
        }
        return entry;
      };
      return { ...history, savedLoop, editingSavedLoopId, undo: history.undo.map(updateSaved), redo: history.redo.map(updateSaved) };
    }
    case "restore":
      return createLoopHistory(action.loop, action.savedLoop, action.editingSavedLoopId);
    case "detach": {
      const detach = (entry: LoopSnapshot): LoopSnapshot =>
        action.savedLoopId === undefined || action.savedLoopId === entry.editingSavedLoopId
          ? { ...entry, editingSavedLoopId: null }
          : entry;
      return { ...history, ...detach(snapshot(history)), undo: history.undo.map(detach), redo: history.redo.map(detach) };
    }
    case "reset":
      return loopHistoryReducer(history, { type: "edit", loop: history.savedLoop });
    case "undo": {
      const previous = history.undo[history.undo.length - 1];
      if (!previous) return history;
      return {
        ...previous,
        nextContextId: history.nextContextId,
        undo: history.undo.slice(0, -1),
        redo: [snapshot(history), ...history.redo],
      };
    }
    case "redo": {
      const [next, ...redo] = history.redo;
      if (!next) return history;
      return {
        ...next,
        nextContextId: history.nextContextId,
        undo: [...history.undo, snapshot(history)],
        redo,
      };
    }
  }
}

export function audibleLayersForLoop(loop: GeneratedLoop): LayerToggles {
  return {
    chords: loop.chords.some((chord) => chord.notes.length > 0),
    melody: loop.melody.length > 0,
    bass: loop.bass.length > 0,
    drums: loop.drums.length > 0,
  };
}
