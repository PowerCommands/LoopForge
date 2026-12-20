import { requireBoolean, requireId, requireInteger, requireRecord, requireString } from "./documentValidation";
import { SONG_SECTION_ROLE_OPTIONS, SONG_STRUCTURE_OPTIONS } from "./constants";
import { parseLayerToggles, parseMusicalDocument } from "./musicalDocument";
import type { GeneratedLoop, SavedLoop, SongSectionMetadata } from "./types";

export function getDefaultLoopName(savedLoops: SavedLoop[]): string {
  return `Loop ${savedLoops.length + 1}`;
}

export function getLoopSeconds(loop: GeneratedLoop): number {
  return Math.round((loop.totalBeats * 60) / loop.settings.tempo);
}

export function getArrangementSeconds(savedLoops: SavedLoop[]): number {
  return Math.round(savedLoops.reduce((total, { loop }) => total + (loop.totalBeats * 60) / loop.settings.tempo, 0));
}

export function normalizeGeneratedLoop(loop: unknown): GeneratedLoop {
  return parseMusicalDocument(loop);
}

export function cloneGeneratedLoop(loop: GeneratedLoop): GeneratedLoop {
  return structuredClone(loop);
}

export function createSavedLoop(loop: GeneratedLoop, name: string): SavedLoop {
  return {
    id: `${loop.id}-saved-${Date.now()}`,
    name,
    seconds: getLoopSeconds(loop),
    loop: cloneGeneratedLoop(loop),
  };
}

export function normalizeSavedLoop(value: unknown): SavedLoop {
  const savedLoop = requireRecord(value, "Saved loop");
  const loop = normalizeGeneratedLoop(savedLoop.loop);
  return {
    id: requireId(savedLoop.id, "Saved loop identifier"),
    name: requireString(savedLoop.name, "Saved loop name"),
    seconds:
      typeof savedLoop.seconds === "number" && Number.isFinite(savedLoop.seconds) && savedLoop.seconds > 0
        ? Math.round(savedLoop.seconds)
        : getLoopSeconds(loop),
    loop,
    ...(savedLoop.songSection !== undefined && { songSection: parseSongSection(savedLoop.songSection) }),
  };
}

function parseSongSection(value: unknown): SongSectionMetadata {
  const record = requireRecord(value, "Song section");
  const structure = SONG_STRUCTURE_OPTIONS.find((option) => option === record.structure);
  const role = SONG_SECTION_ROLE_OPTIONS.find((option) => option === record.role);
  if (!structure || !role) {
    throw new Error("Song section structure or role is invalid.");
  }
  return {
    structure,
    role,
    occurrence: requireInteger(record.occurrence, "Song section occurrence", 1, Number.MAX_SAFE_INTEGER),
    sourceLoopId: requireId(record.sourceLoopId, "Song source loop identifier"),
    sourceRevisionId: requireId(record.sourceRevisionId, "Song source revision identifier"),
    sourceMotifId: requireId(record.sourceMotifId, "Song source motif identifier"),
    sketchSeed: requireInteger(record.sketchSeed, "Song sketch seed", 0, 0xffffffff),
    seed: requireInteger(record.seed, "Song section seed", 0, 0xffffffff),
    engineVersion: requireId(record.engineVersion, "Song sketch engine version"),
    kept: requireBoolean(record.kept, "Song section keep"),
    ...(record.preservedLayers !== undefined && { preservedLayers: parseLayerToggles(record.preservedLayers) }),
  };
}

export function cloneSavedLoops(savedLoops: SavedLoop[]): SavedLoop[] {
  return structuredClone(savedLoops);
}

export function moveSavedLoop(savedLoops: SavedLoop[], index: number, direction: -1 | 1): SavedLoop[] {
  const nextIndex = index + direction;

  if (nextIndex < 0 || nextIndex >= savedLoops.length) {
    return savedLoops;
  }

  const nextLoops = [...savedLoops];
  const [item] = nextLoops.splice(index, 1);
  nextLoops.splice(nextIndex, 0, item);

  return nextLoops;
}
