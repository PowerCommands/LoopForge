import { normalizeGeneratedLoop, normalizeSavedLoop } from "../music/arrangement";
import { parseStoredArrangements } from "../music/arrangementLibrary";
import { requireArray, requireId, requireRecord, requireString, requireUniqueIds } from "../music/documentValidation";
import { parseLayerToggles, parseLoopSettings, parseVariationStrength } from "../music/musicalDocument";
import type { GeneratedLoop, LayerToggles, LoopSettings, SavedLoop, VariationStrength } from "../music/types";
import { APP_STORAGE_KEYS } from "./storageKeys";

export { APP_STORAGE_KEYS } from "./storageKeys";

export interface StudioDraftPayload {
  schemaVersion?: 2;
  settings: LoopSettings;
  loop?: GeneratedLoop;
  savedLoop?: GeneratedLoop;
  savedLoops: SavedLoop[];
  arrangementName: string;
  arrangementUrl: string;
  editingArrangementId: string | null;
  editingSavedLoopId: string | null;
  audibleLayers?: LayerToggles;
  preservedLayers?: LayerToggles;
  variationStrength?: VariationStrength;
}

export function parseStudioDraft(value: unknown): StudioDraftPayload {
  const record = requireRecord(value, "Studio draft");
  if (record.schemaVersion !== undefined && record.schemaVersion !== 1 && record.schemaVersion !== 2) {
    throw new Error("Unsupported studio draft version.");
  }
  if (record.settings === undefined && record.loop === undefined && record.savedLoop === undefined && record.savedLoops === undefined) {
    throw new Error("Studio draft is missing its musical content and settings.");
  }
  const loop = record.loop === undefined ? undefined : normalizeGeneratedLoop(record.loop);
  const savedLoop = record.savedLoop === undefined ? undefined : normalizeGeneratedLoop(record.savedLoop);
  const savedLoops = record.savedLoops === undefined ? [] : requireArray(record.savedLoops, "Studio saved loops").map(normalizeSavedLoop);
  requireUniqueIds(savedLoops, "Studio arrangement");
  return {
    schemaVersion: 2,
    settings: parseLoopSettings(
      record.settings === undefined && record.schemaVersion !== 2 ? loop?.settings ?? savedLoop?.settings : record.settings,
      undefined,
      record.schemaVersion === 2,
    ),
    ...(loop && { loop }),
    ...(savedLoop && { savedLoop }),
    savedLoops,
    arrangementName: requireString(record.arrangementName ?? "", "Studio arrangement name"),
    arrangementUrl: requireString(record.arrangementUrl ?? "", "Studio arrangement URL"),
    editingArrangementId: record.editingArrangementId == null ? null : requireId(record.editingArrangementId, "Edited arrangement identifier"),
    editingSavedLoopId: record.editingSavedLoopId == null ? null : requireId(record.editingSavedLoopId, "Edited loop identifier"),
    ...(record.audibleLayers !== undefined && { audibleLayers: parseLayerToggles(record.audibleLayers) }),
    ...(record.preservedLayers !== undefined && { preservedLayers: parseLayerToggles(record.preservedLayers) }),
    ...(record.variationStrength !== undefined && { variationStrength: parseVariationStrength(record.variationStrength) }),
  };
}

export function loadStudioDraft(storage: Storage = window.localStorage): StudioDraftPayload | null {
  const raw = storage.getItem(APP_STORAGE_KEYS.studioDraft);
  return raw === null ? null : parseStudioDraft(JSON.parse(raw));
}

export function saveStudioDraft(payload: StudioDraftPayload, storage: Storage = window.localStorage): void {
  // An invalid draft must remain available to export or repair. An automatic
  // fallback loop must never overwrite that draft.
  loadStudioDraft(storage);
  storage.setItem(APP_STORAGE_KEYS.studioDraft, JSON.stringify(parseStudioDraft(payload)));
}

function parseVolume(raw: string | null): number | undefined {
  const value = raw === null || raw.trim() === "" ? NaN : Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : undefined;
}

export function readStoredVolume(storage: Storage = window.localStorage): number {
  return parseVolume(storage.getItem(APP_STORAGE_KEYS.volume)) ?? 0.3;
}

export interface ManagedStorageFileDescriptor {
  key: string;
  name: string;
  description: string;
  primary?: boolean;
}

export interface ManagedStorageFileSnapshot extends ManagedStorageFileDescriptor {
  exists: boolean;
  bytes: number;
  recordCount: number;
  rawValue: string | null;
}

export interface AppBackupPayload {
  version: string;
  exportedAt: string;
  files: Array<{
    key: string;
    value: string;
  }>;
}

const MANAGED_STORAGE_FILES: ManagedStorageFileDescriptor[] = [
  {
    key: APP_STORAGE_KEYS.arrangements,
    name: "Arrangement Library",
    description: "Saved arrangements including loops, URLs and lyrics.",
    primary: true,
  },
  {
    key: APP_STORAGE_KEYS.studioDraft,
    name: "Studio Draft",
    description: "Current unsaved studio work including loop settings and arrangement draft fields.",
  },
  {
    key: APP_STORAGE_KEYS.volume,
    name: "Volume",
    description: "The current master volume preference.",
  },
  {
    key: APP_STORAGE_KEYS.theme,
    name: "Theme",
    description: "The selected application theme.",
  },
];

export function getManagedStorageFileDescriptors(): ManagedStorageFileDescriptor[] {
  return MANAGED_STORAGE_FILES;
}

export function getManagedStorageSnapshots(storage: Storage = window.localStorage): ManagedStorageFileSnapshot[] {
  return MANAGED_STORAGE_FILES.map((descriptor) => {
    const rawValue = storage.getItem(descriptor.key);
    const exists = rawValue !== null;
    return {
      ...descriptor,
      exists,
      rawValue,
      bytes: exists ? getUtf8ByteLength(descriptor.key) + getUtf8ByteLength(rawValue) : 0,
      recordCount: getRecordCount(descriptor.key, rawValue),
    };
  });
}

export function getBrowserStorageUsageBytes(storage: Storage = window.localStorage): number {
  let total = 0;

  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index) ?? "";
    const value = storage.getItem(key) ?? "";
    total += getUtf8ByteLength(key);
    total += getUtf8ByteLength(value);
  }

  return total;
}

export function createAppBackupPayload(storage: Storage = window.localStorage): AppBackupPayload {
  return {
    version: "2.0.0",
    exportedAt: new Date().toISOString(),
    files: getManagedStorageFileDescriptors()
      .map((file) => ({
        key: file.key,
        value: storage.getItem(file.key),
      }))
      .filter((file): file is { key: string; value: string } => typeof file.value === "string"),
  };
}

export function serializeAppBackup(payload: AppBackupPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function parseAppBackup(json: string): AppBackupPayload {
  return validateAppBackup(JSON.parse(json));
}

function validateAppBackup(value: unknown): AppBackupPayload {
  const record = requireRecord(value, "Backup");
  const version = requireString(record.version, "Backup version");
  if (version !== "1.0.0" && version !== "2.0.0") {
    throw new Error("Unsupported backup version.");
  }
  const exportedAt = requireString(record.exportedAt, "Backup timestamp");
  if (!Number.isFinite(Date.parse(exportedAt))) {
    throw new Error("Backup timestamp is invalid.");
  }
  const files = requireArray(record.files, "Backup files").map((value) => {
    const file = requireRecord(value, "Backup file");
    const key = requireString(file.key, "Backup file key");
    const raw = requireString(file.value, "Backup file contents");
    switch (key) {
      case APP_STORAGE_KEYS.arrangements:
        parseStoredArrangements(JSON.parse(raw));
        break;
      case APP_STORAGE_KEYS.studioDraft:
        parseStudioDraft(JSON.parse(raw));
        break;
      case APP_STORAGE_KEYS.volume:
        if (parseVolume(raw) === undefined) {
          throw new Error("Backup contains an invalid volume setting.");
        }
        break;
      case APP_STORAGE_KEYS.theme:
        if (raw !== "light" && raw !== "dark" && raw !== "system") {
          throw new Error("Backup contains an invalid theme setting.");
        }
        break;
      default:
        throw new Error("Backup contains an unsupported storage key.");
    }
    return { key, value: raw };
  });
  requireUniqueIds(files.map(({ key }) => ({ id: key })), "Backup");
  return {
    version,
    exportedAt,
    files,
  };
}

export class BackupRestoreError extends Error {
  readonly recoveryBackup: AppBackupPayload;

  constructor(message: string, recoveryBackup: AppBackupPayload) {
    super(message);
    this.name = "BackupRestoreError";
    this.recoveryBackup = recoveryBackup;
  }
}

export function restoreAppBackup(payload: AppBackupPayload, storage: Storage = window.localStorage): void {
  const backup = validateAppBackup(payload);
  const previous = createAppBackupPayload(storage);
  const incoming = new Map(backup.files.map(({ key, value }) => [key, value]));
  const touched = new Set<string>();
  try {
    // Validate every incoming document first. Removing obsolete keys before
    // writing replacements reduces temporary storage usage.
    for (const { key } of MANAGED_STORAGE_FILES) {
      if (!incoming.has(key)) {
        touched.add(key);
        storage.removeItem(key);
      }
    }
    for (const { key, value } of backup.files) {
      touched.add(key);
      storage.setItem(key, value);
    }
  } catch {
    try {
      // Remove only keys that may have changed, then restore their exact raw
      // contents. This also frees space if a quota failure caused the restore.
      const originalValues = new Map(previous.files.map(({ key, value }) => [key, value]));
      const changed = [...touched].filter((key) => storage.getItem(key) !== (originalValues.get(key) ?? null));
      for (const key of changed) {
        storage.removeItem(key);
      }
      for (const { key, value } of previous.files) {
        if (changed.includes(key)) {
          storage.setItem(key, value);
        }
      }
    } catch {
      throw new BackupRestoreError("Backup restore and automatic recovery failed. Save the original data from the recovery backup.", previous);
    }
    throw new Error("Backup restore failed. Previous local data was restored.");
  }
}

export function deleteManagedStorageFile(key: string, storage: Storage = window.localStorage): void {
  storage.removeItem(key);
}

export function deleteAllManagedStorageFiles(storage: Storage = window.localStorage): void {
  MANAGED_STORAGE_FILES.forEach((file) => {
    storage.removeItem(file.key);
  });
}

function getRecordCount(key: string, rawValue: string | null): number {
  if (!rawValue) {
    return 0;
  }

  if (key === APP_STORAGE_KEYS.arrangements) {
    try {
      const parsed = JSON.parse(rawValue);
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  }

  if (key === APP_STORAGE_KEYS.studioDraft) {
    try {
      const parsed = JSON.parse(rawValue) as { savedLoops?: unknown[]; loop?: unknown };
      const savedLoopCount = Array.isArray(parsed.savedLoops) ? parsed.savedLoops.length : 0;
      const currentLoopCount = parsed.loop ? 1 : 0;
      return savedLoopCount + currentLoopCount;
    } catch {
      return 0;
    }
  }

  return 1;
}

function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}
