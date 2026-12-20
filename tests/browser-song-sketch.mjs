import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { preview } from "vite";
import midiPackage from "@tonejs/midi";

const { Midi } = midiPackage;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const temp = resolve(tmpdir());
const root = await mkdtemp(join(temp, "loopforge-song-sketch-"));
const profile = join(root, "profile");
const downloads = join(root, "downloads");
await mkdir(downloads);
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = process.env.CHROME_BIN || ({
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
}[process.platform] ?? "google-chrome");
let chrome, socket;
let sequence = 0;
const pending = new Map();
const errors = [];

async function retry(test, label, timeout = 10000) {
  const end = Date.now() + timeout;
  let cause;
  while (Date.now() < end) {
    try {
      const result = await test();
      if (result) return result;
    } catch (error) {
      cause = error;
    }
    await sleep(100);
  }
  throw new Error(`Timed out: ${label}`, { cause });
}

function send(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timeout: ${method}`));
    }, 15000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}

const until = (expression, label, timeout) => retry(() => evaluate(expression), label, timeout);
const draft = () => evaluate('JSON.parse(localStorage.getItem("loop-forge-studio-draft"))');
const library = () => evaluate('JSON.parse(localStorage.getItem("loop-forge-arrangement-library"))');

async function click(selector) {
  const expression = `document.querySelector(${JSON.stringify(selector)})`;
  await until(`!!(${expression}) && !(${expression}).disabled`, selector);
  await evaluate(`(${expression}).click()`);
  await sleep(120);
}

async function clickText(label, scope = "document") {
  const expression = `[...${scope}.querySelectorAll('button')].find(el => el.textContent.trim() === ${JSON.stringify(label)} && !el.disabled)`;
  await until(`!!(${expression})`, `button ${label}`);
  await evaluate(`(${expression}).click()`);
  await sleep(120);
}

async function change(selector, value) {
  await until(`!!document.querySelector(${JSON.stringify(selector)})`, selector);
  await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const prototype = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  await sleep(120);
}

async function setChecked(selector, checked) {
  const value = await evaluate(`document.querySelector(${JSON.stringify(selector)})?.checked`);
  if (value !== checked) await click(selector);
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(selector)})?.checked`), checked);
}

async function download(extension, action) {
  const files = new Set(await readdir(downloads));
  await action();
  const filename = await retry(async () => (await readdir(downloads)).find((name) => name.endsWith(extension) && !files.has(name)), `${extension} download`, 30000);
  const path = join(downloads, filename);
  const bytes = await readFile(path);
  await rm(path);
  return { filename, bytes };
}

function events(loop) {
  const drums = { kick: 36, snare: 38, hihat: 42 };
  return [
    ...loop.chords.flatMap(chord => chord.notes.map(note => ({ ...note, layer: "Chords" }))),
    ...loop.melody.map(note => ({ ...note, layer: "Melody" })),
    ...loop.bass.map(note => ({ ...note, layer: "Bass" })),
    ...loop.drums.map(event => ({ ...event, pitch: drums[event.instrument], layer: "Drums" })),
  ].filter(event => event.velocity > 0);
}

function checkMidi(file, sections) {
  const midi = new Midi(new Uint8Array(file.bytes));
  assert.equal(midi.header.ppq, 9600);
  assert.ok(Math.abs(midi.header.tempos[0].bpm - sections[0].loop.settings.tempo) < 0.001);
  const expected = [];
  let startBeat = 0;
  for (const { loop, name } of sections) {
    assert.ok(midi.header.meta.some(event => event.text === name && event.ticks === startBeat * midi.header.ppq));
    for (const event of events(loop)) {
      const time = startBeat + event.time;
      const ticks = Math.round(time * midi.header.ppq);
      expected.push({ layer: event.layer, pitch: event.pitch, ticks,
        gate: Math.max(1, Math.round((time + event.duration) * midi.header.ppq) - ticks),
        velocity: Math.floor(Math.max(1 / 127, event.velocity) * 127 + 1e-7) });
    }
    startBeat += loop.totalBeats;
  }
  const notes = midi.tracks.flatMap(track => {
    if (track.name.startsWith("Drums")) assert.equal(track.channel, 9);
    return track.notes.map(note => ({ note, layer: track.name.split(" ")[0] }));
  });
  assert.equal(notes.length, expected.length);
  for (const { note, layer } of notes) {
    const index = expected.findIndex(event => event.layer === layer && event.pitch === note.midi && event.ticks === note.ticks
      && event.gate === note.durationTicks && Math.abs(event.velocity - note.velocity * 127) <= 1.01);
    assert.ok(index >= 0, `MIDI mismatch ${layer} ${note.midi} ${note.ticks} ${note.durationTicks}`);
    expected.splice(index, 1);
  }
  assert.ok(midi.header.meta.some(event => event.text === "LoopForge end" && event.ticks === startBeat * midi.header.ppq));
  console.log(`MIDI downloaded ${file.filename}: ${notes.length} notes, ${file.bytes.length} bytes; event pitch/onset/gate/velocity/layer, section markers and endpoint verified`);
}

function checkWav(file, loops) {
  const data = file.bytes;
  assert.equal(data.toString("ascii", 0, 4), "RIFF");
  assert.equal(data.toString("ascii", 8, 12), "WAVE");
  assert.equal(data.readUInt16LE(22), 2);
  assert.equal(data.readUInt32LE(24), 48000);
  assert.equal(data.readUInt16LE(34), 24);
  const frames = data.readUInt32LE(40) / 6;
  assert.equal(data.length, frames * 6 + 44);
  const nominalFrames = Math.round(loops.reduce((seconds, loop) => seconds + loop.totalBeats * 60 / loop.settings.tempo, 0) * 48000);
  assert.ok(frames >= nominalFrames && frames <= nominalFrames + 48000);
  assert.ok(data.subarray(44).some(value => value !== 0), "WAV silent");
  console.log(`WAV downloaded ${file.filename}: ${frames} frames, ${data.length} bytes; stereo 48 kHz 24-bit PCM verified`);
}

function rowSelector(index, button) {
  return `section:has(input[aria-label="Loop name ${index + 1}"]) ${button}`;
}

try {
  chrome = spawn(browser, [
    "--headless", "--no-first-run", "--no-default-browser-check", "--disable-background-networking",
    "--remote-debugging-port=0", "--autoplay-policy=no-user-gesture-required", "--window-size=1600,1200",
    `--user-data-dir=${profile}`, "about:blank",
  ], { windowsHide: true, stdio: "ignore" });
  const port = await retry(async () => Number((await readFile(join(profile, "DevToolsActivePort"), "utf8")).split(/\r?\n/)[0]), "Chrome active port");
  const tab = await retry(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(tab => tab.type === "page"), "Chrome page");
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const request = pending.get(message.id);
      if (!request) return;
      clearTimeout(request.timer);
      pending.delete(message.id);
      if (message.error) request.reject(new Error(JSON.stringify(message.error))); else request.resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") {
      errors.push(message.params.exceptionDetails.text + " " + (message.params.exceptionDetails.exception?.description ?? ""));
    } else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(" "));
    }
  });
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  await send("Page.navigate", { url: server.resolvedUrls.local[0] });
  await until('!!document.querySelector(\'button[title="Generate"]\') && !!localStorage.getItem("loop-forge-studio-draft")', "studio ready");
  assert.ok((await evaluate('document.querySelector("footer").innerText')).includes("Version 1.0.007"));

  // A fast, short bass-driven chorus also keeps full playback practical.
  await change("#key", "Eb");
  await change("#scale", "Minor");
  await change("#tempo", 180);
  await change("#length", 2);
  await change("#mood", "Dark");
  await change("#section", "chorus");
  await change("#sequence-groove", "swing");
  await change("#sequence-style", "syncopated");
  await click('button[title="Generate"]');
  const source = (await draft()).loop;
  assert.equal(source.settings.key, "Eb");
  assert.equal(source.settings.section, "chorus");
  await click('[title="Add loop"]');
  await change('[role="dialog"] input', "Original chorus");
  await click('[role="dialog"] button[type="submit"]');
  assert.deepEqual((await draft()).savedLoops[0].loop, source);
  await change('[aria-label="Arrangement name"]', "Original idea");
  await clickText("Save Arrangement");
  const original = (await library())[0];
  assert.deepEqual(original.loops[0].loop, source);
  await clickText("Studio");

  await change("#song-structure", "minimal");
  await clickText("Create Song Sketch");
  await clickText("Cancel");
  assert.deepEqual((await draft()).savedLoops, original.loops);
  await clickText("Create Song Sketch");
  await clickText("Create Sketch");
  const created = await retry(async () => {
    const state = await draft();
    return state.savedLoops.length > 1 && state;
  }, "song sketch created");
  assert.deepEqual(created.loop, source);
  assert.equal(created.savedLoops.length, 6);
  assert.deepEqual(created.savedLoops.find(section => section.loop.id === source.id)?.loop, source);
  assert.ok(created.savedLoops.every(section => section.songSection?.sourceLoopId === source.id));
  assert.deepEqual((await library()).find(arrangement => arrangement.id === original.id), original);
  await click('[aria-label="Undo arrangement"]');
  assert.deepEqual((await draft()).savedLoops, original.loops);
  await click('[aria-label="Redo arrangement"]');
  assert.deepEqual((await draft()).savedLoops, created.savedLoops);

  const developIndex = created.savedLoops.findIndex(section => section.songSection.role === "verse" && section.loop.bass.length && !section.songSection.kept);
  assert.ok(developIndex >= 0);
  const keepIndex = created.savedLoops.findIndex((section, index) => index !== developIndex && !section.songSection.kept);
  assert.ok(keepIndex >= 0);
  await setChecked(rowSelector(keepIndex, 'input[aria-label^="Keep section"]'), true);
  let before = (await draft()).savedLoops;
  assert.equal(before[keepIndex].songSection.kept, true);
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(rowSelector(keepIndex, 'button[aria-label^="Develop section"]'))}).disabled`), true);
  await setChecked('[aria-label="Keep bass"]', true);
  await change("#variation-strength", "moderate");
  await click(rowSelector(developIndex, 'button[aria-label^="Develop section"]'));
  const developed = (await draft()).savedLoops;
  assert.notDeepEqual(developed[developIndex].loop, before[developIndex].loop);
  assert.deepEqual(developed[developIndex].loop.bass, before[developIndex].loop.bass);
  for (const [index, section] of developed.entries()) if (index !== developIndex) assert.deepEqual(section, before[index]);
  await click('[aria-label="Undo arrangement"]');
  assert.deepEqual((await draft()).savedLoops, before);
  await click('[aria-label="Redo arrangement"]');
  assert.deepEqual((await draft()).savedLoops, developed);
  assert.deepEqual((await draft()).loop, source);
  console.log("Six-section creation, exact source and Keep, independent section development, arrangement Undo/Redo passed.");

  // Check real playback requests without intercepting the application's audio graph.
  await click(rowSelector(developIndex, 'button[aria-label="Play loop"]'));
  await until('!!document.querySelector(\'button[title="Restart"]\')', "section preview started");
  await until('!!document.querySelector(\'button[title="Play"]\')', "section preview completed", 10000);
  await clickText("Play");
  await until('!!document.querySelector(\'button[title="Restart"]\')', "arrangement started");
  await until('!!document.querySelector(\'button[title="Play"]\')', "complete arrangement played", 25000);

  const loops = developed.map(section => section.loop);
  await change('[aria-label="Arrangement name"]', "Phase 07 song sketch");
  checkMidi(await download(".mid", async () => {
    await clickText("Export Arrangement");
    await clickText("Download", 'document.querySelector(\'[role="dialog"]\')');
  }), developed);
  checkWav(await download(".wav", async () => {
    await clickText("Export Arrangement");
    await change("#export-format", "wav");
    await clickText("Download", 'document.querySelector(\'[role="dialog"]\')');
  }), loops);
  await clickText("Save Arrangement");
  const saved = (await library()).find(arrangement => arrangement.name === "Phase 07 song sketch");
  assert.deepEqual(saved.loops, developed);
  await send("Page.reload", { ignoreCache: true });
  await until('!!document.querySelector(\'button[title="Generate"]\')', "reload studio");
  assert.deepEqual((await draft()).savedLoops, developed);
  assert.deepEqual((await draft()).loop, source);
  assert.deepEqual((await library()).find(arrangement => arrangement.id === saved.id), saved);
  await clickText("Library");
  await click('tr:has(button[aria-label="Edit arrangement"]):first-of-type button[aria-label="Expand arrangement"]');
  await until(`document.body.innerText.includes(${JSON.stringify(developed[developIndex].name)})`, "expanded sketch Library");
  checkMidi(await download(".mid", async () => {
    await click('[aria-label="Export output"]');
    await clickText("Download", 'document.querySelector(\'[role="dialog"]\')');
  }), developed);
  checkWav(await download(".wav", async () => {
    await click('[aria-label="Export output"]');
    await change("#export-format", "wav");
    await clickText("Download", 'document.querySelector(\'[role="dialog"]\')');
  }), loops);
  await click('[aria-label="Edit arrangement"]');
  await clickText("Open In Studio");
  await until('!!document.querySelector(\'input[aria-label="Loop name 1"]\')', "reopened sketch");
  assert.deepEqual((await draft()).savedLoops, developed);

  // Kept sections can be used as editable copies without changing the saved section.
  await click(rowSelector(keepIndex, 'button[aria-label="Edit loop"]'));
  await clickText("Open Loop");
  assert.deepEqual((await draft()).loop, developed[keepIndex].loop);
  await click('[aria-label="Transpose up"]');
  assert.notDeepEqual((await draft()).loop, developed[keepIndex].loop);
  await click('[aria-label="Save"]');
  assert.deepEqual((await draft()).savedLoops, developed);

  // Reopen a generated section as an editable source and create a different structure.
  await click(rowSelector(developIndex, 'button[aria-label="Edit loop"]'));
  await clickText("Open Loop");
  assert.deepEqual((await draft()).loop, developed[developIndex].loop);
  await change("#song-structure", "progressive");
  await clickText("Create Song Sketch");
  await clickText("Create Sketch");
  const next = (await draft()).savedLoops;
  assert.ok(next.every(section => section.songSection?.structure === "progressive"));
  assert.deepEqual(next.find(section => section.loop.id === developed[developIndex].loop.id)?.loop, developed[developIndex].loop);
  await change("#song-structure", "standard");
  await clickText("Create Song Sketch");
  await clickText("Create Sketch");
  const standard = (await draft()).savedLoops;
  assert.equal(standard.length, 9);
  assert.equal(standard.filter(section => section.songSection?.role === "chorus").length, 3);
  assert.ok(standard.every(section => section.songSection?.structure === "standard"));
  assert.deepEqual((await library()).find(arrangement => arrangement.id === saved.id), saved);
  assert.deepEqual((await library()).find(arrangement => arrangement.id === original.id), original);
  assert.equal(await evaluate('document.querySelectorAll(\'[role="alert"]\').length'), 0);
  assert.deepEqual(errors, []);
  console.log("Production Chrome song sketch workflow PASS (footer 1.0.007): source selection, templates, preview, arrangement playback, exact preservation, direct and Library exports, save/reload/reopen, no alerts or console errors.");
} finally {
  if (errors.length) console.log("Browser errors:", errors);
  if (socket?.readyState === WebSocket.OPEN) {
    await send("Browser.close").catch(() => {});
    socket.close();
  }
  chrome?.kill();
  await new Promise((resolve) => server.httpServer.close(resolve));
  if (dirname(root) === temp) await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
