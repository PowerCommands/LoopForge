import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createServer } from "vite";

// Serve only on loopback. The page sends measurements, never the captured PCM.
const browser = process.env.CHROME_BIN || ({
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
}[process.platform] ?? "google-chrome");
const result = Promise.withResolvers();
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false },
  appType: "mpa",
  plugins: [{
    name: "audio-results",
    configureServer({ middlewares }) {
      middlewares.use("/audio-result", async (req, res) => {
        let report = "";
        for await (const chunk of req) report += chunk;
        res.end();
        result.resolve(report);
      });
    },
  }],
});
const temp = resolve(tmpdir());
const profile = await mkdtemp(join(temp, "loopforge-audio-"));
let chrome;
let timeout;
try {
  await server.listen();
  chrome = spawn(browser, [
    "--headless", "--no-first-run", "--no-default-browser-check", "--disable-background-networking",
    "--autoplay-policy=no-user-gesture-required", `--user-data-dir=${profile}`,
    server.resolvedUrls.local[0] + "tests/audio/index.html",
  ], { windowsHide: true, stdio: "ignore" });
  chrome.on("error", result.reject);
  chrome.on("exit", (code) => result.reject(new Error(`Browser exited before reporting (${code})`)));
  // The song sketch comparison includes complete, real-time section playback.
  timeout = setTimeout(() => result.reject(new Error("Audio test timed out")), 210000);
  const { rows, error } = JSON.parse(await result.promise);
  console.table(rows);
  if (error) throw new Error(error);
  console.log("Live capture, WAV parity, monitoring, retries and session checks passed.");
} finally {
  clearTimeout(timeout);
  chrome?.kill();
  await server.close();
  if (dirname(profile) === temp) await rm(profile, { recursive: true, force: true, maxRetries: 5 });
}
