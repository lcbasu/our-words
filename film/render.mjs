// node render.mjs stills 10,45,100   -> out/still-<t>.png
// node render.mjs film [fps]         -> out/video.mp4 (picture only); SCALE=2 for 4K
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const dir = path.dirname(new URL(import.meta.url).pathname);
const mode = process.argv[2] || "stills";
const scale = +(process.env.SCALE || 1);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: scale });
page.on("pageerror", (e) => console.error("pageerror", e.message));
page.on("console", (m) => m.type() === "error" && console.error("console", m.text()));
await page.goto("file://" + path.join(dir, "film.html"));
await page.evaluate(() => window.ready);
const tl = await page.evaluate(() => window.TIMELINE);
mkdirSync(path.join(dir, "out"), { recursive: true });
writeFileSync(path.join(dir, "out", "timeline.json"), JSON.stringify(tl, null, 1));

if (mode === "stills") {
  for (const t of (process.argv[3] || "5").split(",").map(Number)) {
    await page.evaluate((t) => window.seek(t), t);
    await page.screenshot({ path: path.join(dir, "out", `still-${t}.png`) });
    console.log("still", t);
  }
} else {
  const fps = +(process.argv[3] || 30);
  const frames = Math.ceil(tl.total * fps);
  const start = +(process.env.START || 0);   // resume after a crash: START=<frame> writes a part file
  const out = path.join(dir, "out", (scale === 2 ? "video-4k" : "video") + (start ? `-from-${start}` : "") + ".mp4");
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", scale === 2 ? "mjpeg" : "png", "-i", "-",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", scale === 2 ? "19" : "16", "-preset", scale === 2 ? "medium" : "slow", "-tune", "stillimage", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  for (let i = start; i < frames; i++) {
    await page.evaluate((t) => window.seek(t), i / fps);
    const buf = await page.screenshot(scale === 2 ? { type: "jpeg", quality: 95 } : { type: "png" });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if (i % (fps * 10) === 0) console.log(`frame ${i}/${frames} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log("video done", out);
}
await browser.close();
