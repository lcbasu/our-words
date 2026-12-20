// Our Words film: a deterministic timeline. window.seek(t) draws the frame at t seconds
// (and waits for video frames); render.mjs screenshots each frame.
// Captions-first: every sentence of the story is on screen; there is no voiceover.

const $ = (s) => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x) => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, x) => a + (b - a) * x;
// Opacity for something shown from a to b, with fade in/out of d seconds.
const vis = (t, a, b, din = .6, dout = .5) => Math.min(easeOut((t - a) / din), 1 - easeInOut((t - (b - dout)) / dout));
// A line that rises in and fades out.
function rise(el, t, a, b, dy = 22, din = .7, dout = .5) {
  const o = clamp(vis(t, a, b, din, dout));
  el.style.opacity = o;
  el.style.transform = `translateY(${(1 - easeOut((t - a) / din)) * dy}px)`;
}

// ---------------- timeline (seconds) ----------------
const S = {
  open: [0, 8.6], stat: [8.4, 19.4], gap: [19.2, 32.4], title: [32.2, 39.4],
  prod: [39.2, 131.6], how: [131.4, 143.4], close: [143.2, 153], cred: [152.8, 159],
};
const TOTAL = 159;

// Product footage on the phone: [sceneStart, sceneEnd, file, sourceStart]
const SEG = [
  [39.2, 55.0, "welcome", 0.0],
  [55.0, 68.0, "rule", 0.0],
  [68.0, 76.0, "oreo", 0.6],
  [76.0, 87.2, "milk", 1.0],
  [87.2, 95.2, "addhello", 0.5],
  [95.2, 108.4, "miss", 0.8],      // tap practise, intro, ready, 3-2-1, six seconds of signing
  [108.4, 117.2, "miss", 24.5],    // cut: the last moment of reading, then the result
  [117.2, 126.9, "match", 1.0],    // ready, 3-2-1, signing
  [126.9, 131.6, "match", 33.6],   // cut: the result
];

// Narrative captions in the left column: [a, b, html]
const CAPS = [
  [39.6, 44.6, "Open a family's book. Here, the sample Patels."],
  [44.6, 49.8, "Aanya records the family's name signs. <em>She is the teacher.</em>"],
  [49.8, 55.0, "Until a real signer records them, her cards say <em>placeholder</em>.<small>No one's signing is faked.</small>"],
  [55.4, 61.4, "Name signs are given by Deaf people, <em>not made up.</em>"],
  [61.4, 68.0, "So a name sign must be recorded.<small>Without a recording, the app won't save it. The avatar can't sign one.</small>"],
  [68.2, 76.0, "Iris never grades a name sign.<small>Parents copy Aanya in a mirror, then ask her.</small>"],
  [76.4, 81.8, "Everyday words come from the <em>Sign-Speak avatar.</em><small>Labelled a practice aid.</small>"],
  [81.8, 87.2, "Slow it down. Or record Aanya's way, and hers replaces it."],
  [87.4, 95.2, "Add a word from today.<small>\"hello\": she waves it to the neighbours.</small>"],
  [95.4, 100.6, "Each night, three words from her day. <em>First: milk.</em>"],
  [100.6, 108.4, "Our test signer signs <em>HELLO</em> instead, on purpose.<small>No hint is sent with the clip.</small>"],
  [108.4, 112.6, "IRIS 5 reads the clip."],
  [112.6, 117.2, "It says exactly what it read.<small>Then it plays the sign again, to copy.</small>"],
  [117.4, 122.2, "Now the word is <em>hello.</em>"],
  [122.2, 126.9, "Same test clip, signed twice in six seconds."],
  [126.9, 131.6, "When it matches, it says so plainly."],
];
const CHAPTERS = [
  [39.4, 55.0, 1, "The book"],
  [55.2, 76.0, 2, "Never invented"],
  [76.2, 95.2, 3, "Everyday words"],
  [95.4, 131.6, 4, "Tonight's practice"],
];

// ---------------- build DOM ----------------
const screen = $("#screen");
const videos = {};
for (const f of [...new Set(SEG.map((s) => s[2]))]) {
  const v = document.createElement("video");
  v.src = `caps/${f}.mp4`; v.muted = true; v.preload = "auto"; v.playsInline = true;
  screen.appendChild(v); videos[f] = v;
}
const detail = $("#detail");
const DETAILS = [
  { a: 63.6, b: 68.2, src: "rule", x: 20, y: 1345, w: 740, h: 250 },
  { a: 110.6, b: 115.4, src: "miss", x: 30, y: 180, w: 720, h: 440 },
  { a: 127.4, b: 131.8, src: "match", x: 30, y: 168, w: 720, h: 430, out: .1 },
];
const dv = {};
for (const k of [...new Set(DETAILS.map((d) => d.src))]) dv[k] = document.createElement("video");
for (const k in dv) { dv[k].src = `caps/${k}.mp4`; dv[k].muted = true; dv[k].preload = "auto"; dv[k].style.opacity = 0; detail.appendChild(dv[k]); }

const col = $("#col");
const capEls = CAPS.map(([a, b, html]) => { const d = document.createElement("div"); d.className = "cap"; d.innerHTML = html; col.appendChild(d); return d; });

const dots = $("#dots");
const dotEls = [];
for (let i = 0; i < 100; i++) { const d = document.createElement("i"); if (i >= 95) d.className = "d"; else d.className = "h"; dots.appendChild(d); dotEls.push(d); }

const cardsBox = $("#cards");
const GENERIC = [["cat", 360], ["ball", 795], ["apple", 1230]];
const FAMILY = [
  ["Oreo", "our dog", "#f4d9c6", 150], ["Nani", "visits on Sundays", "#e3dcef", 560],
  ["bath time", "", "#d9e6dc", 970], ["too loud?", "", "#dbe3ee", 1380],
];
const gEls = GENERIC.map(([w, x]) => {
  const d = document.createElement("div"); d.className = "wcard generic";
  d.style.left = x + "px"; d.style.top = "380px";
  d.innerHTML = `<div class="art">word ${GENERIC.findIndex((g) => g[0] === w) + 1} of 100</div><div class="w">${w}</div>`;
  cardsBox.appendChild(d); return d;
});
const fEls = FAMILY.map(([w, note, tint, x], i) => {
  const d = document.createElement("div"); d.className = "wcard";
  d.style.left = x + "px"; d.style.top = "380px"; d.style.width = "360px";
  d.innerHTML = `<div class="tape"></div><div class="art" style="background:${tint}">${i < 2 ? "name sign" : i === 3 ? "family sign" : "everyday word"}</div><div class="w">${w}${note ? `<span>${note}</span>` : ""}</div>`;
  cardsBox.appendChild(d); return d;
});

// ---------------- draw ----------------
function layer(id, t) {
  const [a, b] = S[id];
  const el = $("#s-" + id);
  const o = clamp(vis(t, a, b, .6, .6));
  el.style.opacity = o;
  el.style.display = o > 0 ? "block" : "none";
  if (el.classList.contains("center") && o > 0) el.style.display = "flex";
  return o > 0;
}

const seeks = [];
function setVideo(v, time) {
  time = Math.max(0, Math.min(time, (v.duration || 999) - 0.04));
  if (Math.abs(v.currentTime - time) > 0.004) {
    seeks.push(new Promise((r) => { v.addEventListener("seeked", r, { once: true }); }));
    v.currentTime = time;
  }
}

function draw(t) {
  // 1 open
  if (layer("open", t)) {
    rise($("#o1"), t, .5, 8.6, 26, 1.0);
    rise($("#o2"), t, 2.4, 8.6, 26, 1.0);
    rise($("#o3"), t, 4.4, 8.6, 26, 1.0);
    rise($("#o4"), t, 5.2, 8.6, 10, 1.0);
  }
  // 2 stat
  if (layer("stat", t)) {
    dotEls.forEach((d, i) => {
      const r = Math.floor(i / 10), c = i % 10;
      const k = easeOut((t - 8.8 - (r + c) * 0.06) / .6);
      d.style.opacity = k; d.style.transform = `scale(${lerp(.2, 1, k)})`;
    });
    rise($("#st1"), t, 9.4, 19.4);
    rise($("#st2"), t, 10.2, 19.4);
    rise($("#st3"), t, 11.4, 19.4, 10);
    rise($("#st4"), t, 14.6, 19.4);
    rise($("#leg"), t, 12.4, 19.4, 8);
  }
  // 3 gap
  if (layer("gap", t)) {
    rise($("#g1"), t, 19.6, 25.6);
    rise($("#g2"), t, 25.8, 32.4);
    gEls.forEach((el, i) => {
      const a = 20.2 + i * .25;
      const inK = easeOut((t - a) / .8), outK = easeInOut((t - 24.8 - i * .12) / .9);
      el.style.opacity = inK * (1 - outK);
      el.style.transform = `translateY(${(1 - inK) * 40 + outK * 120}px) rotate(${outK * (i - 1) * 6}deg)`;
    });
    fEls.forEach((el, i) => {
      const a = 26.2 + i * .32;
      const k = easeOut((t - a) / .9);
      el.style.opacity = k;
      el.style.transform = `translateY(${(1 - k) * 60}px) rotate(${[-2, 1.5, -1, 2][i] * k}deg)`;
    });
  }
  // 4 title
  if (layer("title", t)) {
    const k = easeOut((t - 32.4) / 1.4);
    $("#tcard").style.transform = `translateY(${(1 - k) * 30}px) scale(${lerp(.96, 1, k) + (t - 32.4) * .002})`;
    $("#tcard").style.opacity = k;
    rise($("#t2"), t, 33.8, 39.4, 12);
  }
  // product
  if (layer("prod", t)) drawProd(t);
  // how
  if (layer("how", t)) {
    rise($("#h0"), t, 131.6, 143.4);
    const order = [["#n1", 132.2], ["#a1", 133.0], ["#n2", 133.4], ["#a2", 134.2], ["#n3", 134.6], ["#l1", 135.8], ["#n4", 137.0], ["#a4", 137.6], ["#n5", 138.0], ["#a5", 138.8], ["#n6", 139.2], ["#priv", 140.4]];
    for (const [sel, a] of order) {
      const el = $(sel);
      if (sel.startsWith("#a")) { const k = easeOut((t - a) / .5); el.style.opacity = clamp(k * 3); el.style.transform = `scaleX(${k})`; }
      else rise(el, t, a, 143.4, 18, .7);
    }
  }
  // close
  if (layer("close", t)) {
    rise($("#c1"), t, 143.6, 153);
    rise($("#c2"), t, 145.4, 153);
    rise($("#c3"), t, 147.4, 153, 16);
    rise($("#c4"), t, 148.0, 153, 10);
    rise($("#c5"), t, 149.0, 153, 10);
  }
  if (layer("cred", t)) {
    const el = $("#s-cred");
    el.style.opacity = clamp(vis(t, 152.8, 159, .8, 1.4));
  }
}

function drawProd(t) {
  // Phone entrance and a slow push-in that resets per chapter.
  const pIn = easeOut((t - 39.4) / 1.2);
  const wrap = $("#phoneWrap");
  let scale = lerp(.94, 1, pIn), tx = 0, ty = (1 - pIn) * 50;
  const seg = SEG.find((s) => t >= s[0] && t < s[1]) || SEG[SEG.length - 1];
  scale *= 1 + (t - seg[0]) * 0.0016;
  // Detail push: the phone eases back while a crop of the capture comes forward.
  const D = DETAILS.map((d) => vis(t, d.a, d.b, .7, d.out ?? .6));
  const dK = Math.max(...D);
  const di = D.indexOf(dK);
  scale *= lerp(1, .9, dK); tx = lerp(0, -40, dK);
  wrap.style.opacity = clamp(pIn) * lerp(1, .5, dK);
  wrap.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  wrap.style.filter = dK > 0.01 ? `blur(${dK * 3}px)` : "none";

  // Footage
  for (const f in videos) videos[f].style.opacity = 0;
  // The current segment fades in over 0.35 s. A new file dissolves over the last frame of
  // the previous one; a jump within the same file (a shortened wait) dips briefly to paper.
  const FADE = .35;
  for (let i = 0; i < SEG.length; i++) {
    const [a, b, f, s0] = SEG[i];
    if (t < a || t >= b) continue;
    const v = videos[f];
    v.style.opacity = i === 0 ? 1 : clamp((t - a) / FADE);
    v.style.zIndex = 2;
    setVideo(v, s0 + (t - a));
    const prev = SEG[i - 1];
    if (prev && prev[2] !== f && t < a + FADE) {
      const pv = videos[prev[2]];
      pv.style.opacity = 1; pv.style.zIndex = 1;
      setVideo(pv, prev[3] + (prev[1] - prev[0]));
    }
  }

  // Chapter label
  const ch = CHAPTERS.find((c) => t >= c[0] - .2 && t < c[1] + .2);
  const chEl = $("#chapter");
  if (ch) {
    chEl.querySelector(".n").textContent = ch[2]; chEl.querySelector(".t").textContent = ch[3];
    rise(chEl, t, ch[0], ch[1], 14, .6, .45);
  } else chEl.style.opacity = 0;
  CAPS.forEach(([a, b], i) => rise(capEls[i], t, a, b, 20, .6, .4));
  $("#foot").style.opacity = clamp(vis(t, 40.4, 131.4, .8, .5)) * (1 - dK * 0);

  // Test-clip credit while the signer is on screen; waiting-cut note at the cuts.
  rise($("#credit"), t, 99.4, 108.8, 10, .5, .4);
  if (t >= 118.4 && t < 127.2) rise($("#credit"), t, 118.6, 127.2, 10, .5, .4);
  const cut = $("#cut");
  if (t < 117) { $("#cutText").textContent = "12 s of reading shortened"; rise(cut, t, 108.4, 112.0, 10, .35, .4); }
  else { $("#cutText").textContent = "22 s of reading shortened"; rise(cut, t, 126.9, 129.4, 10, .35, .4); }

  // Detail crop (pixels in the 780x1688 capture), timed by the phone's footage.
  if (dK > 0.001) {
    const crop = DETAILS[di];
    const seg = SEG.filter((g) => g[2] === crop.src && t >= g[0] - .5).pop() || SEG.find((g) => g[2] === crop.src);
    const W = crop.W || 820, k = W / crop.w;
    detail.style.width = W + "px"; detail.style.height = crop.h * k + "px";
    detail.style.top = (540 - crop.h * k / 2) + "px";
    detail.style.opacity = dK;
    detail.style.transform = `translateY(${(1 - dK) * 30}px) scale(${lerp(.96, 1, dK)})`;
    for (const key in dv) dv[key].style.opacity = key === crop.src ? 1 : 0;
    const v = dv[crop.src];
    v.style.width = 780 * k + "px"; v.style.height = 1688 * k + "px";
    v.style.left = -crop.x * k + "px"; v.style.top = -crop.y * k + "px";
    setVideo(v, seg[3] + (t - seg[0]));
  } else detail.style.opacity = 0;
}

window.TIMELINE = { total: TOTAL, scenes: S, caps: CAPS };
window.ready = Promise.all([...Object.values(videos), ...Object.values(dv)].map((v) => new Promise((r) => {
  if (v.readyState >= 2) r(); else v.addEventListener("loadeddata", r, { once: true });
}))).then(() => document.fonts.ready);
window.seek = async (t) => {
  seeks.length = 0;
  draw(t);
  await Promise.all(seeks);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
};
