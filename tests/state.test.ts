import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS } from "../src/music/constants";
import { generateLoop, rerollGeneratedLoopLayer } from "../src/music/generator";
import { audibleLayersForLoop, createLoopHistory, loopHistoryReducer } from "../src/music/loopHistory";

test("previous generated and edited ideas survive further generation and undo/redo", () => {
  const first = generateLoop(DEFAULT_SETTINGS, 401);
  const changed = rerollGeneratedLoopLayer(first, first.settings, "bass");
  const second = generateLoop({ ...DEFAULT_SETTINGS, key: "G", length: 2 }, 402);
  const history = createLoopHistory(first);
  const edited = loopHistoryReducer(history, { type: "edit", loop: changed });
  assert.deepEqual(edited.loop.chords, first.chords);
  assert.deepEqual(edited.loop.melody, first.melody);
  assert.deepEqual(edited.loop.drums, first.drums);
  const generated = loopHistoryReducer(edited, { type: "open", loop: second, editingSavedLoopId: null });
  const undone = loopHistoryReducer(generated, { type: "undo" });
  assert.deepEqual(undone.loop, changed);
  const original = loopHistoryReducer(undone, { type: "undo" });
  assert.deepEqual(original.loop, first);
  assert.deepEqual(loopHistoryReducer(original, { type: "redo" }).loop, changed);
  assert.deepEqual(loopHistoryReducer(undone, { type: "redo" }).loop, second);
});

test("save, reset, undo and reopening preserve the exact musical document and context", () => {
  const loop = generateLoop({ ...DEFAULT_SETTINGS, key: "Eb", section: "bridge", tempo: 137 }, 22);
  const changed = rerollGeneratedLoopLayer(loop, loop.settings, "melody");
  const initial = createLoopHistory(loop);
  const edited = loopHistoryReducer(initial, { type: "edit", loop: changed });
  const saved = loopHistoryReducer(edited, { type: "save", editingSavedLoopId: "saved-1" });
  const undone = loopHistoryReducer(saved, { type: "undo" });
  assert.deepEqual(undone.savedLoop, changed);
  assert.deepEqual(loopHistoryReducer(undone, { type: "reset" }).loop, changed);
  const restored = loopHistoryReducer(initial, { type: "restore", loop: changed, savedLoop: loop, editingSavedLoopId: "saved-1" });
  assert.deepEqual(restored.loop.settings, changed.settings);
  assert.deepEqual(restored.savedLoop, loop);
});

test("drums-only content and its independent playback selection", () => {
  const loop = generateLoop({ ...DEFAULT_SETTINGS, layers: { chords: false, melody: false, bass: false, drums: true } }, 10);
  const original = structuredClone(loop);
  assert.deepEqual(audibleLayersForLoop(loop), { chords: false, melody: false, bass: false, drums: true });
  const audible = { ...audibleLayersForLoop(loop), drums: false };
  assert.equal(audible.drums, false);
  assert.deepEqual(loop, original);
  assert.ok(loop.drums.length > 0);
});

test("history keeps distinct arrangement copies of the same musical idea attached to the right saved entry", () => {
  const loop = generateLoop(DEFAULT_SETTINGS, 76);
  const variation = rerollGeneratedLoopLayer(loop, loop.settings, "bass");
  const first = createLoopHistory(loop, loop, "entry-a");
  const second = loopHistoryReducer(first, { type: "open", loop: variation, editingSavedLoopId: "entry-b" });
  const undone = loopHistoryReducer(second, { type: "undo" });
  assert.equal(undone.editingSavedLoopId, "entry-a");
  assert.deepEqual(undone.savedLoop, loop);
  const redone = loopHistoryReducer(undone, { type: "redo" });
  assert.equal(redone.editingSavedLoopId, "entry-b");
  assert.deepEqual(redone.savedLoop, variation);
  const removed = loopHistoryReducer(redone, { type: "detach", savedLoopId: "entry-a" });
  assert.equal(loopHistoryReducer(removed, { type: "undo" }).editingSavedLoopId, null);
});

test("an explicit tempo edit preserves every performed event and is undoable", () => {
  const loop = generateLoop(DEFAULT_SETTINGS, 97);
  const next = { ...loop, settings: { ...loop.settings, tempo: 136 } };
  const changed = loopHistoryReducer(createLoopHistory(loop), { type: "edit", loop: next });
  assert.equal(changed.loop.settings.tempo, 136);
  assert.strictEqual(changed.loop.chords, loop.chords);
  assert.strictEqual(changed.loop.melody, loop.melody);
  assert.strictEqual(changed.loop.bass, loop.bass);
  assert.strictEqual(changed.loop.drums, loop.drums);
  assert.deepEqual(loopHistoryReducer(changed, { type: "undo" }).loop, loop);
});
