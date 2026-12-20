// Screen captures of the LIVE app for the film (https://our-words.pages.dev).
//   node capture.mjs welcome,oreo,rule,milk   -> no paid calls
//   node capture.mjs miss,match               -> 1 real IRIS 5 reading each
// Each shot is a CDP screencast of a 390x844 phone viewport at DPR 2, turned
// into an all-intra 30 fps MP4 in caps/<shot>.mp4 (exact seeking in film.html).
// The camera is Chrome's fake camera playing a CC clip (Wikimedia Commons
// Hello1.ogv by E5SUON, CC BY-SA 3.0, signed twice). It is credited on screen
// as test input, never presented as a family member.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";

const dir = path.dirname(new URL(import.meta.url).pathname);
const BASE = process.env.BASE || "https://our-words.pages.dev";
const want = (process.argv[2] || "welcome,oreo,rule,milk").split(",");
const W = 390, H = 844, DPR = 2;

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-video-capture=${path.join(dir, "caps", "hello.y4m")}`,
    "--autoplay-policy=no-user-gesture-required",
  ],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: false, permissions: ["camera"] });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.error("pageerror", e.message));
// No new avatar renders for the film: the user-added word "hello" gets no avatar video.
await page.route(/\/api\/avatar\?word=hello/i, (r) =>
  r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reason: "not rendered" }) }));
page.on("response", async (res) => {
  if (/\/api\/recognize\/./.test(res.url())) {
    try { const j = await res.json(); if (j.status === "done") console.log("IRIS READ:", JSON.stringify(j)); } catch {}
  }
});

// A soft touch marker so viewers can follow taps (capture-only overlay).
async function showTap(x, y) {
  await page.evaluate(([x, y]) => {
    const d = document.createElement("div");
    d.style.cssText = `position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;background:rgba(42,36,27,.22);border:2px solid rgba(42,36,27,.35);z-index:99999;pointer-events:none;transform:scale(.6);opacity:0;transition:transform .25s ease,opacity .25s ease`;
    document.body.appendChild(d);
    requestAnimationFrame(() => { d.style.transform = "scale(1)"; d.style.opacity = "1"; });
    setTimeout(() => { d.style.opacity = "0"; d.style.transform = "scale(1.3)"; }, 380);
    setTimeout(() => d.remove(), 800);
  }, [x, y]);
}
async function tap(locator) {
  const el = typeof locator === "string" ? page.locator(locator).first() : locator.first();
  await el.scrollIntoViewIfNeeded();
  const b = await el.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await showTap(x, y);
  await page.waitForTimeout(260);
  await el.click();
}
async function scrollBy(dy, ms = 1400) {
  const steps = Math.round(ms / 16);
  await page.evaluate(([dy, steps]) => new Promise((res) => {
    const y0 = scrollY; let i = 0;
    const tick = () => { i++; const p = i / steps; const e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; scrollTo(0, y0 + dy * e); i < steps ? requestAnimationFrame(tick) : res(); };
    tick();
  }), [dy, steps]);
}
async function typeSlow(sel, text) {
  await tap(sel);
  await page.keyboard.type(text, { delay: 110 });
}
const wait = (ms) => page.waitForTimeout(ms);

async function cast(name, fn) {
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", async (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W * DPR, maxHeight: H * DPR, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  await fn();
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  await cdp.detach();
  const fdir = path.join(dir, "caps", "frames-" + name);
  rmSync(fdir, { recursive: true, force: true });
  mkdirSync(fdir, { recursive: true });
  let list = "";
  frames.forEach((f, i) => {
    const file = path.join(fdir, `${String(i).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(f.data, "base64"));
    const next = i + 1 < frames.length ? frames[i + 1].t : Math.max(t1, f.t + 0.5);
    list += `file '${file}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}\n`;
  });
  list += `file '${path.join(fdir, String(frames.length - 1).padStart(5, "0") + ".jpg")}'\n`;
  writeFileSync(path.join(fdir, "list.txt"), list);
  const out = path.join(dir, "caps", name + ".mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(fdir, "list.txt"),
    "-vf", `fps=30,scale=${W * DPR}:${H * DPR}:force_original_aspect_ratio=decrease,pad=${W * DPR}:${H * DPR}:(ow-iw)/2:(oh-ih)/2:color=0xf3efe6,format=yuv420p`,
    "-c:v", "libx264", "-g", "1", "-crf", "16", "-preset", "medium", "-movflags", "+faststart", out]);
  rmSync(fdir, { recursive: true, force: true });
  console.log("shot", name, frames.length, "frames", (t1 - t0).toFixed(1) + "s", "first frame at", frames.length ? (frames[0].t - t0).toFixed(2) : "-");
}

async function freshSample() {
  await page.goto(BASE + "/");
  await page.evaluate(async () => { localStorage.clear(); const dbs = await indexedDB.databases(); await Promise.all(dbs.map((d) => new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = r; }))); });
  await page.goto(BASE + "/#/");
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await page.locator('[data-testid="sample"]').waitFor();
}
async function ensureSample() {
  if (!page.url().startsWith(BASE)) { await page.goto(BASE + "/#/"); }
  await page.locator('[data-testid="sample"], [data-testid="practise"]').first().waitFor();
  if (await page.locator('[data-testid="sample"]').count()) { await page.locator('[data-testid="sample"]').click(); await page.locator('[data-testid="practise"]').waitFor(); }
}

const shots = {
  async welcome() {
    await freshSample();
    await wait(400);
    await cast("welcome", async () => {
      await wait(1800);
      await tap('[data-testid="sample"]');
      await page.locator('[data-testid="practise"]').waitFor();
      await wait(2200);
      await scrollBy(560, 2200); await wait(900);
      await scrollBy(700, 2400); await wait(900);
      await scrollBy(-1260, 2000); await wait(1400);
    });
  },
  async oreo() {
    await ensureSample();
    await page.goto(BASE + "/#/"); await wait(800);
    await cast("oreo", async () => {
      await wait(1000);
      await tap(page.locator('[data-testid="card"] a').filter({ hasText: "Oreo" }));
      await wait(2600);
      await scrollBy(330, 1500); await wait(2600);
    });
  },
  async rule() {
    await ensureSample();
    await page.goto(BASE + "/#/add"); await wait(1000);
    await cast("rule", async () => {
      await wait(1200);
      await typeSlow('#word', "Grandpa");
      await wait(700);
      await scrollBy(260, 1300); await wait(2200);
      const add = page.getByRole("button", { name: /Add to our book/ });
      await tap(add);
      await wait(3200);
    });
  },
  async milk() {
    await ensureSample();
    await page.goto(BASE + "/#/"); await wait(800);
    await cast("milk", async () => {
      await wait(900);
      await tap(page.locator('[data-testid="card"] a').filter({ hasText: /^.*milk/ }));
      await page.locator("video").first().waitFor({ timeout: 20000 }).catch(() => {});
      await wait(4200);
      const slow = page.locator("button.slow");
      if (await slow.count()) { await tap(slow); await wait(3600); }
    });
  },
  async miss() {
    await ensureSample();
    await page.goto(BASE + "/#/"); await wait(500);
    await page.locator('[data-testid="card"] a').filter({ hasText: /milk/ }).first().click();
    await wait(1500);
    await cast("miss", async () => {
      await wait(800);
      await tap(page.getByRole("link", { name: /Practise this word with Iris/ }));
      await wait(2800);
      await tap('[data-testid="ready"]');
      await page.locator('[data-testid="result"]').waitFor({ timeout: 70000 });
      await wait(5500);
    });
  },
  async match() {
    await ensureSample();
    await page.goto(BASE + "/#/add?kind=everyday"); await wait(1000);
    await cast("addhello", async () => {
      await wait(900);
      await typeSlow('#word', "hello");
      const note = page.locator('#note');
      if (await note.count()) { await typeSlow('#note', "she waves it to the neighbours"); }
      await wait(500);
      await tap(page.locator("label").filter({ hasText: "Use the Sign-Speak avatar" }));
      await wait(900);
      await tap(page.getByRole("button", { name: /Add to our book/ }));
      await wait(2200);
    });
    // Open the new card and practise it.
    await page.goto(BASE + "/#/"); await wait(600);
    const id = await page.evaluate(() => [...document.querySelectorAll('[data-testid="card"] a')].find((a) => /hello/.test(a.textContent))?.getAttribute("href"));
    await page.goto(BASE + "/" + id.replace("#/card/", "#/practice?card="));
    await page.locator('[data-testid="ready"]').waitFor();
    await wait(800);
    await cast("match", async () => {
      await wait(800);
      await tap('[data-testid="ready"]');
      await page.locator('[data-testid="result"]').waitFor({ timeout: 70000 });
      await wait(4500);
    });
  },
};

for (const s of want) {
  console.log("==", s);
  await shots[s]();
}
await browser.close();
