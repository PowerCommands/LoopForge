import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ArrangementLibraryView } from "./components/ArrangementLibraryView";
import { AppShell } from "./components/AppShell";
import { LeftSidebar } from "./components/LeftSidebar";
import { HelpWorkspace } from "./components/HelpWorkspace";
import { LyricsWorkspace } from "./components/LyricsWorkspace";
import { MainWorkspace } from "./components/MainWorkspace";
import { RightSidebar } from "./components/RightSidebar";
import { SettingsWorkspace } from "./components/SettingsWorkspace";
import { TopBar } from "./components/TopBar";
import { useTheme } from "./components/ThemeProvider";
import { TextPromptDialog } from "./components/ui/text-prompt-dialog";
import {
  AudioRenderError,
  audioBufferToWavBlob,
  createArrangementWavFilename,
  createLoopWavFilename,
  downloadBlob,
  renderArrangementToAudioBuffer,
  renderCurrentLoopToAudioBuffer,
} from "./audio/exportWav";
import type { ExportFormat } from "./components/ui/export-dialog";
import {
  cloneGeneratedLoop,
  cloneSavedLoops,
  createSavedLoop,
  getLoopSeconds,
} from "./music/arrangement";
import {
  applyEditableLoopChanges,
  createEditableLoopFromGeneratedLoop,
  transposeGeneratedLoop,
  type EditableLoop,
} from "./music/editor";
import {
  createStoredArrangement,
  loadStoredArrangements,
  saveStoredArrangements,
  type StoredArrangement,
} from "./music/arrangementLibrary";
import { DEFAULT_SEQUENCE_SETTINGS, DEFAULT_SETTINGS, KEY_OPTIONS, normalizeLoopSettings, SECTION_OPTIONS } from "./music/constants";
import { generateLoop, rerollGeneratedLoopLayer } from "./music/generator";
import { createGenerationSeed } from "./music/random";
import { createSongSketch, developSongSection } from "./music/songSketch";
import { varyLoop } from "./music/variation";
import { downloadArrangementMidi, exportLoopToMidi } from "./midi/exportMidi";
import type { GeneratedLoop, LayerName, LayerToggles, LoopSettings, Mood, SavedLoop, ScaleType, Section, SongStructure, VariationStrength } from "./music/types";
import { APP_STORAGE_KEYS, loadStudioDraft, readStoredVolume, saveStudioDraft } from "./lib/appStorage";
import { audibleLayersForLoop, createLoopHistory, loopHistoryReducer, loopsEqual } from "./music/loopHistory";
import { playbackEngine } from "./playback/transport";

const MOOD_OPTIONS: Mood[] = ["Balanced", "Dark", "Bright", "Sparse", "Intense", "Calm"];
const SCALE_OPTIONS: ScaleType[] = ["Major", "Minor"];
const SECTION_LABELS: Record<Section, string> = {
  intro: "Intro",
  verse: "Verse",
  chorus: "Chorus",
  bridge: "Bridge",
  outro: "Outro",
};
const AUTOPLAY_STORAGE_KEY = "loop-forge-autoplay";
const VOLUME_STORAGE_KEY = "loop-forge-volume";
const SAMPLE_LOAD_ERROR = "Audio samples could not be loaded. Try playback or WAV export again.";
const NO_PRESERVED_LAYERS: LayerToggles = { chords: false, melody: false, bass: false, drums: false };
const SETTINGS_COOKIE_KEYS = {
  key: "loop-forge-key",
  scale: "loop-forge-scale",
  tempo: "loop-forge-tempo",
  length: "loop-forge-length",
  mood: "loop-forge-mood",
  section: "loop-forge-section",
  patternLength: "loop-forge-pattern-length",
  density: "loop-forge-density",
  variation: "loop-forge-variation",
  evolution: "loop-forge-evolution",
  style: "loop-forge-style",
  groove: "loop-forge-groove",
  register: "loop-forge-register",
} as const;

interface StudioDraftState {
  settings: LoopSettings;
  loop: GeneratedLoop;
  savedLoop: GeneratedLoop;
  audibleLayers: LayerToggles;
  preservedLayers: LayerToggles;
  variationStrength: VariationStrength;
  savedLoops: SavedLoop[];
  arrangementName: string;
  arrangementUrl: string;
  editingArrangementId: string | null;
  editingSavedLoopId: string | null;
  error: string | null;
}

interface LoopNameDialogState {
  open: boolean;
  initialValue: string;
  loop: GeneratedLoop | null;
}

interface ArrangementDraft {
  savedLoops: SavedLoop[];
  arrangementName: string;
  arrangementUrl: string;
  editingArrangementId: string | null;
  contextId: number;
}

interface ArrangementHistory {
  current: ArrangementDraft;
  undo: ArrangementDraft[];
  redo: ArrangementDraft[];
  nextContextId: number;
}

function createArrangementHistory(draft: Omit<ArrangementDraft, "contextId">): ArrangementHistory {
  return { current: { ...draft, contextId: 0 }, undo: [], redo: [], nextContextId: 1 };
}

function getCookieValue(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }

  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${name}=`));

  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

function setCookieValue(name: string, value: string): void {
  if (typeof document === "undefined") {
    return;
  }

  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}

function getInitialSettings(): LoopSettings {
  if (typeof document === "undefined") {
    return DEFAULT_SETTINGS;
  }

  const key = getCookieValue(SETTINGS_COOKIE_KEYS.key);
  const scale = getCookieValue(SETTINGS_COOKIE_KEYS.scale);
  const tempo = Number(getCookieValue(SETTINGS_COOKIE_KEYS.tempo));
  const length = Number(getCookieValue(SETTINGS_COOKIE_KEYS.length));
  const mood = getCookieValue(SETTINGS_COOKIE_KEYS.mood);
  const section = getCookieValue(SETTINGS_COOKIE_KEYS.section);
  const patternLength = Number(getCookieValue(SETTINGS_COOKIE_KEYS.patternLength));
  const density = getCookieValue(SETTINGS_COOKIE_KEYS.density);
  const variation = getCookieValue(SETTINGS_COOKIE_KEYS.variation);
  const evolution = getCookieValue(SETTINGS_COOKIE_KEYS.evolution);
  const style = getCookieValue(SETTINGS_COOKIE_KEYS.style);
  const groove = getCookieValue(SETTINGS_COOKIE_KEYS.groove);
  const register = getCookieValue(SETTINGS_COOKIE_KEYS.register);

  return normalizeLoopSettings({
    key: key && (KEY_OPTIONS as readonly string[]).includes(key) ? key : DEFAULT_SETTINGS.key,
    scale: scale === "Major" || scale === "Minor" ? scale : DEFAULT_SETTINGS.scale,
    tempo: Number.isFinite(tempo) && tempo >= 60 && tempo <= 180 ? tempo : DEFAULT_SETTINGS.tempo,
    length: length === 2 || length === 4 ? length : DEFAULT_SETTINGS.length,
    mood: mood && MOOD_OPTIONS.includes(mood as Mood) ? (mood as Mood) : DEFAULT_SETTINGS.mood,
    section: section && SECTION_OPTIONS.includes(section as Section) ? (section as Section) : DEFAULT_SETTINGS.section,
    layers: DEFAULT_SETTINGS.layers,
    sequence: {
      patternLength: patternLength === 8 || patternLength === 16 ? patternLength : DEFAULT_SEQUENCE_SETTINGS.patternLength,
      density: density === "low" || density === "medium" || density === "high" ? density : DEFAULT_SEQUENCE_SETTINGS.density,
      variation:
        variation === "low" || variation === "medium" || variation === "high"
          ? variation
          : DEFAULT_SEQUENCE_SETTINGS.variation,
      evolution:
        evolution === "static" ||
        evolution === "subtle variation" ||
        evolution === "developing" ||
        evolution === "call & response"
          ? evolution
          : DEFAULT_SEQUENCE_SETTINGS.evolution,
      style:
        style === "straight" || style === "syncopated" || style === "flowing" || style === "arp-like" || style === "staccato" || style === "legato" || style === "pulsing"
          ? style
          : DEFAULT_SEQUENCE_SETTINGS.style,
      groove: groove === "straight" || groove === "swing" || groove === "triplet" ? groove : DEFAULT_SEQUENCE_SETTINGS.groove,
      register:
        register === "low" || register === "mid" || register === "high" || register === "wide"
          ? register
          : DEFAULT_SEQUENCE_SETTINGS.register,
    },
  });
}

function loadStudioDraftState(): StudioDraftState {
  const fallbackSettings = getInitialSettings();
  let error: string | null = null;
  try {
    const draft = loadStudioDraft();
    if (draft) {
      const loop = draft.loop ?? draft.savedLoop ?? generateLoop(draft.settings);
      return {
        ...draft,
        loop,
        savedLoop: draft.savedLoop ?? loop,
        audibleLayers: draft.audibleLayers ?? audibleLayersForLoop(loop),
        preservedLayers: draft.preservedLayers ?? NO_PRESERVED_LAYERS,
        variationStrength: draft.variationStrength ?? "moderate",
        error: null,
      };
    }
  } catch (cause) {
    console.error(cause);
    error = "The stored studio draft could not be read. Its original data is preserved. Use Settings to recover or restore your data.";
  }
  const loop = generateLoop(fallbackSettings);
  return {
    settings: fallbackSettings,
    loop,
    savedLoop: loop,
    audibleLayers: audibleLayersForLoop(loop),
    preservedLayers: NO_PRESERVED_LAYERS,
    variationStrength: "moderate",
    savedLoops: [],
    arrangementName: "",
    arrangementUrl: "",
    editingArrangementId: null,
    editingSavedLoopId: null,
    error,
  };
}

function loadLibraryState(): { arrangements: StoredArrangement[]; error: string | null } {
  try {
    return { arrangements: loadStoredArrangements(), error: null };
  } catch (cause) {
    console.error(cause);
    return { arrangements: [], error: "The stored arrangement library could not be read. Its original data is preserved. Use Settings to recover or restore your data." };
  }
}

export default function App() {
  const { setTheme } = useTheme();
  const [initialStudioDraft] = useState<StudioDraftState>(() => loadStudioDraftState());
  const [settings, setSettings] = useState<LoopSettings>(initialStudioDraft.settings);
  const [history, dispatchLoop] = useReducer(loopHistoryReducer, initialStudioDraft, (draft) =>
    createLoopHistory(draft.loop, draft.savedLoop, draft.editingSavedLoopId),
  );
  const { loop: currentLoop, savedLoop: savedCurrentLoop, editingSavedLoopId, undo: undoStack, redo: redoStack } = history;
  const editableLoop = useMemo(() => createEditableLoopFromGeneratedLoop(currentLoop), [currentLoop]);
  const [audibleLayers, setAudibleLayers] = useState(initialStudioDraft.audibleLayers);
  const [preservedLayers, setPreservedLayers] = useState(initialStudioDraft.preservedLayers);
  const [variationStrength, setVariationStrength] = useState(initialStudioDraft.variationStrength);
  const [variationStatus, setVariationStatus] = useState<string | null>(null);
  const [draftError, setDraftError] = useState(initialStudioDraft.error);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [preferenceError, setPreferenceError] = useState<string | null>(null);
  const playbackModeRef = useRef<"studio" | "preview" | "arrangement" | null>(null);
  const playbackRequestRef = useRef(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeView, setActiveView] = useState<"studio" | "library" | "lyrics" | "settings" | "help">("studio");
  const [autoplay, setAutoplay] = useState(() => {
    if (typeof document === "undefined") {
      return false;
    }

    return getCookieValue(AUTOPLAY_STORAGE_KEY) === "true";
  });
  const [volume, setVolume] = useState(() => typeof window === "undefined" ? 0.3 : readStoredVolume());
  const [arrangementHistory, setArrangementHistory] = useState(() => createArrangementHistory({
    savedLoops: initialStudioDraft.savedLoops,
    arrangementName: initialStudioDraft.arrangementName,
    arrangementUrl: initialStudioDraft.arrangementUrl,
    editingArrangementId: initialStudioDraft.editingArrangementId,
  }));
  const { savedLoops, arrangementName, arrangementUrl, editingArrangementId } = arrangementHistory.current;
  const [sketchStatus, setSketchStatus] = useState<string | null>(null);
  const [initialLibrary] = useState(loadLibraryState);
  const [storedArrangements, setStoredArrangements] = useState(initialLibrary.arrangements);
  const [libraryError, setLibraryError] = useState(initialLibrary.error);
  const [wavExport, setWavExport] = useState<{
    stage: "rendering" | "encoding" | "done" | "error";
    message: string;
  } | null>(null);
  const isExportingWav = wavExport?.stage === "rendering" || wavExport?.stage === "encoding";
  const [loopNameDialog, setLoopNameDialog] = useState<LoopNameDialogState>({
    open: false,
    initialValue: "",
    loop: null,
  });
  const canGenerate = Object.values(settings.layers).some(Boolean);
  const currentContent = audibleLayersForLoop(currentLoop);
  const canVary = (Object.keys(currentContent) as LayerName[]).some((layer) => currentContent[layer] && !preservedLayers[layer]);
  const varyHint = Object.values(currentContent).some(Boolean)
    ? "Clear Keep on a layer with musical material to enable Vary."
    : "Generate a loop to create variations.";
  const topBarStatus = `${currentLoop.settings.key} ${currentLoop.settings.scale} · ${currentLoop.settings.tempo} BPM · ${SECTION_LABELS[currentLoop.settings.section]}`;

  const updateArrangementLoops = (update: (loops: SavedLoop[]) => SavedLoop[]) => {
    setArrangementHistory((previous) => {
      const next = update(previous.current.savedLoops);
      if (next === previous.current.savedLoops) return previous;
      return {
        ...previous,
        current: { ...previous.current, savedLoops: next },
        undo: [...previous.undo, previous.current],
        redo: [],
      };
    });
  };

  // Name and URL edits belong to the whole arrangement draft, including its
  // earlier section revisions. Starting a new sketch creates a new context.
  const updateArrangementDetails = (details: Partial<Pick<ArrangementDraft, "arrangementName" | "arrangementUrl">>) => {
    setArrangementHistory((previous) => {
      const update = (draft: ArrangementDraft) => draft.contextId === previous.current.contextId ? { ...draft, ...details } : draft;
      return { ...previous, current: update(previous.current), undo: previous.undo.map(update), redo: previous.redo.map(update) };
    });
  };

  useEffect(() => {
    if (wavExport?.stage !== "done") return;
    const timer = window.setTimeout(() => setWavExport(null), 5000);
    return () => window.clearTimeout(timer);
  }, [wavExport]);

  useEffect(() => {
    playbackEngine.setVolume(volume);
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
      setPreferenceError(null);
    } catch (cause) {
      console.error(cause);
      setPreferenceError("The volume preference could not be saved.");
    }
  }, [volume]);

  useEffect(() => {
    const request = playbackRequestRef.current;
    void playbackEngine.preload().catch((cause) => {
      if (request !== playbackRequestRef.current) return;
      console.error(cause);
      setPlaybackError(SAMPLE_LOAD_ERROR);
    });
    return () => {
      playbackRequestRef.current++;
      playbackEngine.dispose();
    };
  }, []);

  useEffect(() => {
    setCookieValue(AUTOPLAY_STORAGE_KEY, String(autoplay));
  }, [autoplay]);

  useEffect(() => {
    setCookieValue(SETTINGS_COOKIE_KEYS.key, settings.key);
    setCookieValue(SETTINGS_COOKIE_KEYS.scale, settings.scale);
    setCookieValue(SETTINGS_COOKIE_KEYS.tempo, String(settings.tempo));
    setCookieValue(SETTINGS_COOKIE_KEYS.length, String(settings.length));
    setCookieValue(SETTINGS_COOKIE_KEYS.mood, settings.mood);
    setCookieValue(SETTINGS_COOKIE_KEYS.section, settings.section);
    setCookieValue(SETTINGS_COOKIE_KEYS.patternLength, String(settings.sequence.patternLength));
    setCookieValue(SETTINGS_COOKIE_KEYS.density, settings.sequence.density);
    setCookieValue(SETTINGS_COOKIE_KEYS.variation, settings.sequence.variation);
    setCookieValue(SETTINGS_COOKIE_KEYS.evolution, settings.sequence.evolution);
    setCookieValue(SETTINGS_COOKIE_KEYS.style, settings.sequence.style);
    setCookieValue(SETTINGS_COOKIE_KEYS.groove, settings.sequence.groove);
    setCookieValue(SETTINGS_COOKIE_KEYS.register, settings.sequence.register);
  }, [
    settings.key,
    settings.scale,
    settings.tempo,
    settings.length,
    settings.mood,
    settings.section,
    settings.sequence.patternLength,
    settings.sequence.density,
    settings.sequence.variation,
    settings.sequence.evolution,
    settings.sequence.style,
    settings.sequence.groove,
    settings.sequence.register,
  ]);

  useEffect(() => {
    try {
      saveStoredArrangements(storedArrangements);
      setLibraryError(null);
    } catch (cause) {
      console.error(cause);
      setLibraryError("The arrangement library could not be saved. Existing stored data is preserved. Review storage in Settings.");
    }
  }, [storedArrangements]);

  useEffect(() => {
    try {
      saveStudioDraft({
        settings: normalizeLoopSettings(settings),
        loop: currentLoop,
        savedLoop: savedCurrentLoop,
        audibleLayers,
        preservedLayers,
        variationStrength,
        savedLoops,
        arrangementName,
        arrangementUrl,
        editingArrangementId,
        editingSavedLoopId,
      });
      setDraftError(null);
    } catch (cause) {
      console.error(cause);
      setDraftError("The studio draft could not be saved. Existing stored data is preserved. Review storage in Settings.");
    }
  }, [arrangementName, arrangementUrl, currentLoop, editingArrangementId, editingSavedLoopId, savedCurrentLoop, savedLoops, settings, audibleLayers, preservedLayers, variationStrength]);

  const stopPlayback = () => {
    playbackRequestRef.current++;
    playbackModeRef.current = null;
    playbackEngine.stop();
    setIsPlaying(false);
  };

  const startPlayback = async (
    mode: "studio" | "preview" | "arrangement",
    play: (onEnded: () => void) => Promise<boolean>,
  ) => {
    const request = ++playbackRequestRef.current;
    playbackModeRef.current = mode;
    setPlaybackError(null);
    const onEnded = () => {
      if (request !== playbackRequestRef.current) return;
      playbackModeRef.current = null;
      setIsPlaying(false);
    };
    try {
      const started = await play(onEnded);
      if (request !== playbackRequestRef.current) return;
      if (started) setIsPlaying(true);
      else onEnded();
    } catch (cause) {
      if (request !== playbackRequestRef.current) return;
      console.error(cause);
      onEnded();
      setPlaybackError(cause instanceof AudioRenderError
        ? cause.message
        : "Playback could not start. Check your audio device and try again.");
    }
  };

  const playStudio = (loop: GeneratedLoop, layers = audibleLayers) =>
    startPlayback("studio", () => playbackEngine.play(loop, layers));

  const startOneShotPlayback = (loop: GeneratedLoop) =>
    startPlayback("preview", (onEnded) => playbackEngine.playLoopOnce(loop, onEnded));

  useEffect(() => {
    const handleKeyDown = async (event: KeyboardEvent) => {
      if (event.code !== "Space") {
        return;
      }

      const target = event.target as HTMLElement | null;

      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.matches("summary, button:focus-visible")) ||
        target?.isContentEditable
      ) {
        return;
      }

      event.preventDefault();

      if (event.repeat) return;
      if (playbackModeRef.current) {
        stopPlayback();
        return;
      }

      if (activeView !== "studio" || !currentLoop) {
        return;
      }

      await playStudio(currentLoop);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeView, currentLoop, audibleLayers]);

  const updateSettings = <K extends keyof LoopSettings>(key: K, value: LoopSettings[K]) => {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const handleGenerate = async (seed?: number) => {
    if (!canGenerate) return;
    const generationSettings = normalizeLoopSettings(settings);
    setSettings(generationSettings);
    const nextLoop = generateLoop(generationSettings, seed);
    const layers = audibleLayersForLoop(nextLoop);
    stopPlayback();
    dispatchLoop({ type: "open", loop: nextLoop, editingSavedLoopId: null });
    setAudibleLayers(layers);
    setPreservedLayers(NO_PRESERVED_LAYERS);
    setVariationStatus(null);
    if (autoplay) await playStudio(nextLoop, layers);
  };

  const handleVary = async () => {
    if (!canVary) return;
    let nextLoop: GeneratedLoop;
    try {
      nextLoop = varyLoop(currentLoop, variationStrength, preservedLayers, undefined, settings.composition ?? "standard");
    } catch (cause) {
      console.error(cause);
      setVariationStatus("Variation could not be created. Try again or change the preserved layers.");
      return;
    }
    if (loopsEqual(currentLoop, nextLoop)) {
      setVariationStatus("No compatible variation found. Try again, change strength or unkeep another layer.");
      return;
    }
    dispatchLoop({ type: "edit", loop: nextLoop });
    setVariationStatus("Variation created. Undo and Redo to compare.");
    if (playbackModeRef.current === "studio" || autoplay) await playStudio(nextLoop);
  };

  const handleRerollLayer = async (layer: LayerName) => {
    if (settings.composition === "experimental" && preservedLayers[layer]) return;
    const nextLoop = rerollGeneratedLoopLayer(currentLoop, settings, layer, settings.composition ?? "standard");
    const layers = { ...audibleLayers, [layer]: true };
    const wasPlaying = playbackModeRef.current === "studio";
    dispatchLoop({ type: "edit", loop: nextLoop });
    setAudibleLayers(layers);
    setVariationStatus(null);
    if (wasPlaying || autoplay) await playStudio(nextLoop, layers);
  };

  const handleUpdateLayers = async (layers: LayerToggles) => {
    setAudibleLayers(layers);
    if (playbackModeRef.current === "studio") await playStudio(currentLoop, layers);
  };

  const handlePlay = () => playStudio(currentLoop);
  const handleStop = stopPlayback;

  const handlePlayArrangement = async () => {
    if (savedLoops.length === 0) return;
    await startPlayback("arrangement", (onEnded) => playbackEngine.playArrangement(savedLoops, onEnded));
  };

  const handlePreviewSavedLoop = async (savedLoop: SavedLoop) => {
    await startOneShotPlayback(savedLoop.loop);
  };

  const handlePreviewLibraryLoop = async (storedLoop: StoredArrangement["loops"][number]) => {
    await startOneShotPlayback(storedLoop.loop);
  };

  const handleExport = () => {
    if (!currentLoop) {
      return;
    }

    exportLoopToMidi(currentLoop);
  };

  const exportWav = async (filename: string, render: () => Promise<AudioBuffer>) => {
    if (isExportingWav) return;
    setWavExport({ stage: "rendering", message: `Rendering ${filename}…` });
    try {
      const buffer = await render();
      setPlaybackError((error) => error === SAMPLE_LOAD_ERROR ? null : error);
      setWavExport({ stage: "encoding", message: `Encoding ${filename}…` });
      downloadBlob(await audioBufferToWavBlob(buffer), filename);
      setWavExport({ stage: "done", message: `Download started for ${filename}.` });
    } catch (error) {
      console.error(error);
      const reason = error instanceof AudioRenderError ? error.message : "Please try again.";
      setWavExport({ stage: "error", message: `WAV export failed. ${reason}` });
    }
  };

  const handleExportWav = () =>
    exportWav(createLoopWavFilename(currentLoop), () => renderCurrentLoopToAudioBuffer(currentLoop));

  const closeLoopNameDialog = () => {
    setLoopNameDialog({
      open: false,
      initialValue: "",
      loop: null,
    });
  };

  const appendLoopToArrangement = (loopToSave: GeneratedLoop, name: string) => {
    const nextSavedLoop = createSavedLoop(loopToSave, name);
    updateArrangementLoops((current) => [...current, nextSavedLoop]);
    return nextSavedLoop;
  };

  const handleAddLoop = () => {
    if (!currentLoop) {
      return;
    }

    setLoopNameDialog({
      open: true,
      initialValue: SECTION_LABELS[currentLoop.settings.section],
      loop: cloneGeneratedLoop(currentLoop),
    });
  };

  const handleSubmitLoopName = (name: string) => {
    if (!loopNameDialog.loop) {
      return;
    }

    const nextSavedLoop = appendLoopToArrangement(loopNameDialog.loop, name);
    dispatchLoop({ type: "save", editingSavedLoopId: nextSavedLoop.id, loop: loopNameDialog.loop });
    closeLoopNameDialog();
  };

  const handleRenameSavedLoop = (id: string, name: string) => {
    setArrangementHistory((previous) => {
      const update = (draft: ArrangementDraft) => draft.contextId === previous.current.contextId ? {
        ...draft,
        savedLoops: draft.savedLoops.map((savedLoop) => savedLoop.id === id ? { ...savedLoop, name } : savedLoop),
      } : draft;
      return { ...previous, current: update(previous.current), undo: previous.undo.map(update), redo: previous.redo.map(update) };
    });
  };

  const handleReorderSavedLoops = (sourceId: string, targetId: string) => {
    updateArrangementLoops((current) => {
      const sourceIndex = current.findIndex((savedLoop) => savedLoop.id === sourceId);
      const targetIndex = current.findIndex((savedLoop) => savedLoop.id === targetId);

      if (sourceIndex === -1 || targetIndex === -1 || sourceIndex === targetIndex) {
        return current;
      }

      const next = [...current];
      const [movedLoop] = next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, movedLoop);
      return next;
    });
  };

  const handleRemoveSavedLoop = (id: string) => {
    updateArrangementLoops((current) => current.filter((savedLoop) => savedLoop.id !== id));
    dispatchLoop({ type: "detach", savedLoopId: id });
    setSketchStatus(null);
  };

  const handleClearSavedLoops = () => {
    updateArrangementLoops(() => []);
    dispatchLoop({ type: "detach" });
    setSketchStatus(null);
  };

  const handleCreateSongSketch = (structure: SongStructure) => {
    try {
      const sections = createSongSketch(currentLoop, structure, createGenerationSeed(), settings.composition ?? "standard", preservedLayers);
      stopPlayback();
      setArrangementHistory((previous) => ({
        current: {
          savedLoops: sections,
          arrangementName: `${currentLoop.settings.key} ${currentLoop.settings.scale} Song Sketch`,
          arrangementUrl: "",
          editingArrangementId: null,
          contextId: previous.nextContextId,
        },
        undo: [...previous.undo, previous.current],
        redo: [],
        nextContextId: previous.nextContextId + 1,
      }));
      dispatchLoop({ type: "detach" });
      setSketchStatus(`${sections.length} related sections created from the current loop. Play the sketch or preview a section.`);
    } catch (cause) {
      console.error(cause);
      setSketchStatus("The song sketch could not be created. Try a different source idea.");
    }
  };

  const handleKeepSongSection = (id: string, kept: boolean) => {
    updateArrangementLoops((current) => current.map((savedLoop) => savedLoop.id === id && savedLoop.songSection
      ? { ...savedLoop, songSection: { ...savedLoop.songSection, kept } }
      : savedLoop));
    if (kept && editingSavedLoopId === id) {
      dispatchLoop({ type: "detach", savedLoopId: id });
      setSketchStatus("Section kept. The open Studio idea is now an independent copy.");
    } else {
      setSketchStatus(null);
    }
  };

  const handleDevelopSongSection = (id: string) => {
    const index = savedLoops.findIndex((savedLoop) => savedLoop.id === id);
    const original = savedLoops[index];
    if (!original?.songSection || original.songSection.kept) return;
    try {
      const next = developSongSection(savedLoops, index, variationStrength, preservedLayers, createGenerationSeed(), settings.composition ?? "standard");
      const developed = next[index];
      if (loopsEqual(original.loop, developed.loop)) {
        setSketchStatus("No compatible development found. Change variation strength or clear Keep on another layer.");
        return;
      }
      updateArrangementLoops(() => next);
      if (editingSavedLoopId === id) dispatchLoop({ type: "detach", savedLoopId: id });
      if (playbackModeRef.current === "arrangement" || playbackModeRef.current === "preview") stopPlayback();
      setSketchStatus(`${original.name} developed. Use arrangement Undo and Redo to compare.${editingSavedLoopId === id ? " Reopen the section to edit the new version." : ""}`);
      if (autoplay) void startOneShotPlayback(developed.loop);
    } catch (cause) {
      console.error(cause);
      setSketchStatus("The section could not be developed. Try another strength or Keep selection.");
    }
  };

  const handleArrangementHistory = (direction: "undo" | "redo") => {
    const previous = arrangementHistory;
    const next = direction === "undo" ? previous.undo[previous.undo.length - 1] : previous.redo[0];
    if (!next) return;
    setArrangementHistory({
      ...previous,
      current: next,
      undo: direction === "undo" ? previous.undo.slice(0, -1) : [...previous.undo, previous.current],
      redo: direction === "undo" ? [previous.current, ...previous.redo] : previous.redo.slice(1),
    });
    if (editingSavedLoopId) {
      const before = savedLoops.find((savedLoop) => savedLoop.id === editingSavedLoopId);
      const after = next.savedLoops.find((savedLoop) => savedLoop.id === editingSavedLoopId);
      if (!before || !after || after.songSection?.kept || !loopsEqual(before.loop, after.loop)) {
        dispatchLoop({ type: "detach", savedLoopId: editingSavedLoopId });
      }
    }
    if (playbackModeRef.current === "arrangement" || playbackModeRef.current === "preview") stopPlayback();
    setSketchStatus(null);
  };

  const handleSaveArrangement = () => {
    if (savedLoops.length === 0 || arrangementName.trim().length === 0) {
      return;
    }

    if (editingArrangementId) {
      setStoredArrangements((current) =>
        current.map((arrangement) =>
          arrangement.id === editingArrangementId
            ? {
                ...arrangement,
                name: arrangementName.trim(),
                url: arrangementUrl.trim(),
                tempo: savedLoops[0]?.loop.settings.tempo ?? arrangement.tempo,
                loops: cloneSavedLoops(savedLoops),
              }
            : arrangement,
        ),
      );
    } else {
      const arrangement = createStoredArrangement(arrangementName.trim(), arrangementUrl.trim(), savedLoops);
      setStoredArrangements((current) => [arrangement, ...current]);
    }

    setArrangementHistory(createArrangementHistory({ savedLoops, arrangementName: "", arrangementUrl: "", editingArrangementId: null }));
    setSketchStatus(null);
    setActiveView("library");
  };

  const handleArrangementLyricsChange = (arrangementId: string, lyrics: { text1?: string; text2?: string }) => {
    setStoredArrangements((current) =>
      current.map((arrangement) =>
        arrangement.id === arrangementId
          ? {
              ...arrangement,
              text1: lyrics.text1 ?? arrangement.text1,
              text2: lyrics.text2 ?? arrangement.text2,
            }
          : arrangement,
      ),
    );
  };

  const handleStorageChanged = () => {
    stopPlayback();
    const library = loadLibraryState();
    setStoredArrangements(library.arrangements);
    setLibraryError(library.error);
    const studioDraft = loadStudioDraftState();
    setSettings(studioDraft.settings);
    dispatchLoop({ type: "restore", loop: studioDraft.loop, savedLoop: studioDraft.savedLoop, editingSavedLoopId: studioDraft.editingSavedLoopId });
    setDraftError(studioDraft.error);
    setAudibleLayers(studioDraft.audibleLayers);
    setPreservedLayers(studioDraft.preservedLayers);
    setVariationStrength(studioDraft.variationStrength);
    setVariationStatus(null);
    setArrangementHistory(createArrangementHistory({
      savedLoops: studioDraft.savedLoops, arrangementName: studioDraft.arrangementName,
      arrangementUrl: studioDraft.arrangementUrl, editingArrangementId: studioDraft.editingArrangementId,
    }));
    setSketchStatus(null);
    setVolume(readStoredVolume());
    const storedTheme = window.localStorage.getItem(APP_STORAGE_KEYS.theme);
    setTheme(storedTheme === "light" || storedTheme === "dark" || storedTheme === "system" ? storedTheme : "dark");
  };

  const handleExportArrangement = ({ loops, name }: Pick<StoredArrangement, "loops" | "name">, format: ExportFormat, layers?: LayerToggles) => {
    if (format === "midi") {
      downloadArrangementMidi(loops, name, layers);
      return;
    }

    void exportWav(createArrangementWavFilename(name, loops), () => renderArrangementToAudioBuffer(loops, layers));
  };

  const handleEditArrangement = (arrangement: StoredArrangement) => {
    setArrangementHistory(createArrangementHistory({
      savedLoops: cloneSavedLoops(arrangement.loops), arrangementName: arrangement.name,
      arrangementUrl: arrangement.url, editingArrangementId: arrangement.id,
    }));
    setSketchStatus(null);
    dispatchLoop({ type: "detach" });
    setActiveView("studio");
  };

  const handleEditSavedLoop = (savedLoop: SavedLoop) => {
    stopPlayback();
    const loop = cloneGeneratedLoop(savedLoop.loop);
    dispatchLoop({ type: "open", loop, editingSavedLoopId: savedLoop.songSection?.kept ? null : savedLoop.id });
    setSettings(loop.settings);
    setAudibleLayers(audibleLayersForLoop(loop));
    setPreservedLayers(NO_PRESERVED_LAYERS);
    setVariationStatus(null);
    setSketchStatus(savedLoop.songSection?.kept
      ? "Kept section opened as an independent idea. Unkeep and reopen to update its arrangement entry."
      : null);
    setActiveView("studio");
  };

  const handleHistoryChange = (type: "undo" | "redo" | "reset") => {
    const next = loopHistoryReducer(history, { type });
    if (next === history) return;
    dispatchLoop({ type });
    setVariationStatus(null);
    if (next.contextId !== history.contextId) {
      setSettings(next.loop.settings);
      setAudibleLayers(audibleLayersForLoop(next.loop));
      setPreservedLayers(NO_PRESERVED_LAYERS);
    }
    if (playbackModeRef.current === "studio") {
      if (next.contextId === history.contextId) {
        void playStudio(next.loop);
      } else {
        stopPlayback();
      }
    }
  };

  const handleCurrentLoopUndo = () => handleHistoryChange("undo");
  const handleCurrentLoopRedo = () => handleHistoryChange("redo");
  const handleCurrentLoopReset = () => handleHistoryChange("reset");

  const changeCurrentLoop = async (loop: GeneratedLoop) => {
    if (loopsEqual(currentLoop, loop)) return;
    const previousContent = audibleLayersForLoop(currentLoop);
    const nextContent = audibleLayersForLoop(loop);
    const layers = { ...audibleLayers };
    for (const layer of Object.keys(layers) as LayerName[]) {
      if (!previousContent[layer] && nextContent[layer]) layers[layer] = true;
    }
    setAudibleLayers(layers);
    dispatchLoop({ type: "edit", loop });
    setVariationStatus(null);
    if (playbackModeRef.current === "studio") await playStudio(loop, layers);
  };

  const handleCurrentLoopTranspose = (semitones: number) => changeCurrentLoop(transposeGeneratedLoop(currentLoop, semitones));

  const handleCurrentLoopSave = () => {
    dispatchLoop({ type: "save" });
    if (!editingSavedLoopId) return;
    const target = savedLoops.find((savedLoop) => savedLoop.id === editingSavedLoopId);
    if (target?.songSection?.kept) {
      dispatchLoop({ type: "detach", savedLoopId: editingSavedLoopId });
      setSketchStatus("Section kept. The Studio idea was saved independently.");
      return;
    }
    if (!target || loopsEqual(target.loop, currentLoop)) return;
    updateArrangementLoops((current) => current.map((savedLoop) => savedLoop.id === editingSavedLoopId ? {
      ...savedLoop,
      seconds: getLoopSeconds(currentLoop),
      loop: cloneGeneratedLoop(currentLoop),
    } : savedLoop));
  };

  const handleCurrentLoopChange = (nextLoop: EditableLoop) =>
    changeCurrentLoop(applyEditableLoopChanges(currentLoop, nextLoop));

  const handleDeleteArrangement = (arrangement: StoredArrangement) => {
    setStoredArrangements((current) => current.filter((item) => item.id !== arrangement.id));

    if (editingArrangementId === arrangement.id) {
      setArrangementHistory(createArrangementHistory({ savedLoops: [], arrangementName: "", arrangementUrl: "", editingArrangementId: null }));
      setSketchStatus(null);
      dispatchLoop({ type: "detach" });
    }
  };

  return (
    <>
      <AppShell
        topBar={
          <>
            <TopBar
              status={topBarStatus}
              volume={volume}
              activeView={activeView}
              onVolumeChange={setVolume}
              onViewChange={setActiveView}
            />
            {[draftError, libraryError, playbackError, preferenceError].filter(Boolean).map((error) => (
              <p key={error} role="alert" className="mx-auto my-2 w-[90%] text-sm text-[hsl(var(--destructive))]">{error}</p>
            ))}
          </>
        }
        content={
          activeView === "library" ? (
            <ArrangementLibraryView
              arrangements={storedArrangements}
              isExportingWav={isExportingWav}
              onExportArrangement={handleExportArrangement}
              onPlayLoop={handlePreviewLibraryLoop}
              onEdit={handleEditArrangement}
              onDelete={handleDeleteArrangement}
            />
          ) : activeView === "lyrics" ? (
            <LyricsWorkspace arrangements={storedArrangements} onArrangementLyricsChange={handleArrangementLyricsChange} />
          ) : activeView === "settings" ? (
            <SettingsWorkspace arrangements={storedArrangements} onStorageChanged={handleStorageChanged} />
          ) : activeView === "help" ? (
            <HelpWorkspace />
          ) : undefined
        }
        leftSidebar={
          activeView === "studio" ? (
            <LeftSidebar
              settings={settings}
              loop={currentLoop}
              audibleLayers={audibleLayers}
              preservedLayers={preservedLayers}
              variationStrength={variationStrength}
              variationStatus={canVary ? variationStatus : varyHint}
              keyOptions={KEY_OPTIONS}
              scaleOptions={SCALE_OPTIONS}
              moodOptions={MOOD_OPTIONS}
              sectionOptions={SECTION_OPTIONS.map((section) => ({ value: section, label: SECTION_LABELS[section] }))}
              canGenerate={canGenerate}
              canVary={canVary}
              hasCurrentLoop={Boolean(savedCurrentLoop)}
              isPlaying={isPlaying}
              autoplay={autoplay}
              onUpdateSetting={updateSettings}
              onUpdateCurrentTempo={(tempo) => void changeCurrentLoop({ ...currentLoop, settings: { ...currentLoop.settings, tempo } })}
              onUpdateLayers={handleUpdateLayers}
              onPreservedLayersChange={(layers) => {
                setPreservedLayers(layers);
                setVariationStatus(null);
              }}
              onVariationStrengthChange={(strength) => {
                setVariationStrength(strength);
                setVariationStatus(null);
              }}
              onRerollLayer={handleRerollLayer}
              onAutoplayChange={setAutoplay}
              onGenerate={handleGenerate}
              onVary={handleVary}
              onPlay={handlePlay}
              onStop={handleStop}
              onExportMidi={handleExport}
              onAddLoop={handleAddLoop}
              onExportWav={handleExportWav}
              isExportingWav={isExportingWav}
            />
          ) : null
        }
        mainWorkspace={
          activeView === "studio" ? (
            <MainWorkspace
              loop={currentLoop}
              editableLoop={editableLoop}
              onLoopChange={handleCurrentLoopChange}
              onUndo={handleCurrentLoopUndo}
              onRedo={handleCurrentLoopRedo}
              onReset={handleCurrentLoopReset}
              onTranspose={handleCurrentLoopTranspose}
              onSave={handleCurrentLoopSave}
              onAdd={handleAddLoop}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              hasUnsavedChanges={!loopsEqual(currentLoop, savedCurrentLoop)}
            />
          ) : null
        }
        rightSidebar={
          activeView === "studio" ? (
            <RightSidebar
              savedLoops={savedLoops}
              arrangementName={arrangementName}
              arrangementUrl={arrangementUrl}
              isEditingArrangement={editingArrangementId !== null}
              canCreateSketch={Object.values(currentContent).some(Boolean)}
              sketchStatus={sketchStatus}
              preservedLayers={preservedLayers}
              variationStrength={variationStrength}
              canUndo={arrangementHistory.undo.length > 0}
              canRedo={arrangementHistory.redo.length > 0}
              isExportingWav={isExportingWav}
              onCreateSketch={handleCreateSongSketch}
              onKeepSection={handleKeepSongSection}
              onDevelopSection={handleDevelopSongSection}
              onUndo={() => handleArrangementHistory("undo")}
              onRedo={() => handleArrangementHistory("redo")}
              onRename={handleRenameSavedLoop}
              onReorder={handleReorderSavedLoops}
              onRemove={handleRemoveSavedLoop}
              onClearAll={handleClearSavedLoops}
              onPlayLoop={handlePreviewSavedLoop}
              onEditLoop={handleEditSavedLoop}
              onArrangementNameChange={(name) => updateArrangementDetails({ arrangementName: name })}
              onArrangementUrlChange={(url) => updateArrangementDetails({ arrangementUrl: url })}
              onPlayArrangement={handlePlayArrangement}
              onStopArrangement={handleStop}
              onSaveArrangement={handleSaveArrangement}
              onExportArrangement={(format) => handleExportArrangement({ loops: savedLoops, name: arrangementName.trim() || "Song Sketch" }, format)}
            />
          ) : null
        }
      />
      {wavExport && (
        <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm shadow-panel">
          <p
            role={wavExport.stage === "error" ? "alert" : "status"}
            className={`min-w-0 line-clamp-3 break-words ${wavExport.stage === "error" ? "text-[hsl(var(--destructive))]" : "text-foreground"}`}
          >
            {wavExport.message}
          </p>
          {!isExportingWav && (
            <button type="button" aria-label="Dismiss export status" className="pointer-events-auto p-1 text-lg" onClick={() => setWavExport(null)}>
              ×
            </button>
          )}
        </div>
      )}
      <TextPromptDialog
        open={loopNameDialog.open}
        title="Name This Loop"
        description="Choose a clear name before adding the loop to your arrangement. Playback can keep running while you do this."
        label="Loop name"
        initialValue={loopNameDialog.initialValue}
        submitLabel="Add Loop"
        placeholder="Example: Chorus Lift"
        onClose={closeLoopNameDialog}
        onSubmit={handleSubmitLoopName}
      />
    </>
  );
}
