import { cloneGeneratedLoop, normalizeSavedLoop } from "./arrangement";
import { APP_STORAGE_KEYS } from "../lib/storageKeys";
import { requireArray, requireId, requireNumber, requireRecord, requireString, requireUniqueIds } from "./documentValidation";
import type { SavedLoop } from "./types";

export interface StoredArrangementLoop {
  id: string;
  name: string;
  seconds: number;
  loop: SavedLoop["loop"];
}

export interface StoredArrangement {
  id: string;
  name: string;
  url: string;
  tempo: number;
  createdAt: string;
  text1: string;
  text2: string;
  loops: StoredArrangementLoop[];
}

export const ARRANGEMENT_LIBRARY_STORAGE_KEY = APP_STORAGE_KEYS.arrangements;

export function createStoredArrangement(name: string, url: string, savedLoops: SavedLoop[]): StoredArrangement {
  return {
    id: `arrangement-${Date.now()}`,
    name,
    url,
    tempo: savedLoops[0]?.loop.settings.tempo ?? 120,
    createdAt: new Date().toISOString(),
    text1: "",
    text2: "",
    loops: savedLoops.map((savedLoop) => ({
      id: savedLoop.id,
      name: savedLoop.name,
      seconds: savedLoop.seconds,
      loop: cloneGeneratedLoop(savedLoop.loop),
    })),
  };
}

export function parseStoredArrangements(value: unknown): StoredArrangement[] {
  const arrangements = requireArray(value, "Arrangement library").map((value) => {
    const record = requireRecord(value, "Arrangement");
    const loops = requireArray(record.loops, "Arrangement loops").map(normalizeSavedLoop);
    requireUniqueIds(loops, "Arrangement");
    return {
      id: requireId(record.id, "Arrangement identifier"),
      name: requireString(record.name, "Arrangement name"),
      url: requireString(record.url ?? "", "Arrangement URL"),
      tempo: requireNumber(record.tempo, "Arrangement tempo", 60, 180),
      createdAt: requireString(record.createdAt, "Arrangement creation time"),
      text1: requireString(record.text1 ?? "", "Arrangement lyrics"),
      text2: requireString(record.text2 ?? "", "Arrangement lyrics"),
      loops,
    };
  });
  requireUniqueIds(arrangements, "Arrangement library");
  return arrangements;
}

export function loadStoredArrangements(storage?: Storage): StoredArrangement[] {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) {
    return [];
  }
  const raw = target.getItem(ARRANGEMENT_LIBRARY_STORAGE_KEY);
  if (raw === null) {
    return [];
  }
  return parseStoredArrangements(JSON.parse(raw));
}

export function saveStoredArrangements(arrangements: StoredArrangement[], storage?: Storage): void {
  const target = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!target) {
    return;
  }
  // Keep the original raw library recoverable if loading or migration failed.
  loadStoredArrangements(target);
  target.setItem(ARRANGEMENT_LIBRARY_STORAGE_KEY, JSON.stringify(parseStoredArrangements(arrangements)));
}
