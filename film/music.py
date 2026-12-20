"""Original calm score for the Our Words film, synthesised from scratch (no samples, no AI).
Felt-piano arpeggios, a warm pad and a soft bass in D major at 72 bpm, with a swell under the
title, a small chime when Iris's reading matches, and a long resolve under the close.
Writes out/music.wav (48 kHz stereo)."""
import json
import sys
import wave

import numpy as np

SR = 48000
tl = json.load(open("out/timeline.json"))
TOTAL = tl["total"]
N = int((TOTAL + 0.5) * SR)
L = np.zeros(N)
R = np.zeros(N)
rng = np.random.default_rng(11)
BEAT = 60 / 72
BAR = 4 * BEAT


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(round(start * SR))
    if i >= N:
        return
    j = min(N, i + len(sig))
    s = sig[: j - i] * gain
    L[i:j] += s * np.sqrt((1 - pan) / 2)
    R[i:j] += s * np.sqrt((1 + pan) / 2)


def piano(m, vel=0.5, dur=3.2):
    t = np.arange(int(dur * SR)) / SR
    f = hz(m)
    s = np.zeros(len(t))
    bright = 0.35 + 0.5 * vel
    for k in range(1, 9):
        fk = f * k * (1 + 0.0004 * k * k)
        if fk > 9000:
            break
        amp = (bright ** (k - 1)) / k
        s += amp * np.sin(2 * np.pi * fk * t + rng.uniform(0, 6.28)) * np.exp(-t * (0.9 + 0.55 * k) * (1 + (m - 60) / 60))
    att = np.minimum(1, t / 0.006)
    hammer = rng.standard_normal(len(t)) * np.exp(-t * 400) * 0.02
    rel = np.minimum(1, (dur - t) / 0.3)
    return (s * att + hammer) * rel * vel * 0.32


def pad(ms, dur, gain=0.06):
    t = np.arange(int(dur * SR)) / SR
    s = np.zeros(len(t))
    for m in ms:
        for d in (-0.07, 0.0, 0.07):
            f = hz(m) * 2 ** (d / 12)
            ph = rng.uniform(0, 6.28)
            s += np.sin(2 * np.pi * f * t + ph) + 0.25 * np.sin(4 * np.pi * f * t + ph) + 0.08 * np.sin(6 * np.pi * f * t + ph)
    s /= len(ms) * 3
    env = np.minimum(1, t / 1.6) * np.minimum(1, (dur - t) / 1.8)
    trem = 1 + 0.05 * np.sin(2 * np.pi * 0.23 * t)
    return s * env * trem * gain


def bass(m, dur, gain=0.11):
    t = np.arange(int(dur * SR)) / SR
    f = hz(m)
    s = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    env = np.minimum(1, t / 0.04) * np.exp(-t * 0.5) * np.minimum(1, (dur - t) / 0.4)
    return s * env * gain


def chime(m, gain=0.12):
    t = np.arange(int(3.5 * SR)) / SR
    s = np.zeros(len(t))
    for ratio, a in ((1, 1), (2.76, 0.4), (5.4, 0.18), (8.93, 0.08)):
        s += a * np.sin(2 * np.pi * hz(m) * ratio * t) * np.exp(-t * (1.2 + ratio * 0.5))
    return s * np.minimum(1, t / 0.003) * gain


# Chords as (bass note, pad notes, arpeggio notes) in D major.
CH = {
    "D": (38, [62, 66, 69], [62, 66, 69, 74, 69, 66]),
    "A/C#": (37, [61, 64, 69], [61, 64, 69, 73, 69, 64]),
    "Bm": (35, [62, 66, 71], [59, 62, 66, 71, 66, 62]),
    "G": (43, [62, 67, 71], [55, 62, 67, 71, 67, 62]),
    "Em": (40, [64, 67, 71], [52, 59, 64, 67, 64, 59]),
    "A": (33, [61, 64, 69], [57, 61, 64, 69, 64, 61]),
    "D/F#": (42, [62, 66, 69], [54, 62, 66, 69, 66, 62]),
    "Gmaj7": (43, [62, 66, 71], [55, 62, 66, 71, 66, 62]),
}
PROG_A = ["D", "Bm", "G", "A"]
PROG_B = ["D", "A/C#", "Bm", "G", "Em", "D/F#", "G", "A"]

T = tl["scenes"]
title_t = T["title"][0]
prod_t = T["prod"][0]
how_t = T["how"][0]
close_t = T["close"][0]

bars = int(TOTAL / BAR) + 2
for b in range(bars):
    t0 = b * BAR
    if t0 > TOTAL - 1:
        break
    if t0 < title_t - 0.5:
        name = PROG_A[b % 4]
    elif t0 >= close_t - BAR * 0.5:
        name = ["G", "A", "D", "D", "Gmaj7", "D"][min(5, int((t0 - close_t) / BAR + 0.5))]
    else:
        name = PROG_B[b % 8]
    bn, pn, arp = CH[name]
    # Section intensity
    if t0 < 8.4:
        inten = 0.45
    elif t0 < title_t - 0.5:
        inten = 0.6
    elif t0 < prod_t:
        inten = 0.85
    elif t0 < how_t:
        inten = 0.7
    elif t0 < close_t:
        inten = 0.8
    else:
        inten = 0.9
    fade = min(1, (TOTAL - t0) / 6)
    add(pad(pn, BAR + 1.9, 0.05 + 0.04 * inten), t0, 0, fade)
    if t0 >= 8.0:
        add(bass(bn, BAR + 0.2, 0.09 * inten), t0, 0, fade)
    # Arpeggio: sparse in the opening, flowing eighths later.
    step = BEAT if t0 < 8.4 else BEAT / 2
    count = int(BAR / step + 0.001)
    for k in range(count):
        if t0 < 8.4 and k % 2 == 1:
            continue
        n = arp[k % len(arp)] + (12 if (t0 >= how_t and k % 4 == 3) else 0)
        vel = (0.42 + 0.12 * (k % 2 == 0) + rng.uniform(-0.05, 0.05)) * inten
        add(piano(n, vel, 2.6), t0 + k * step + rng.uniform(0, 0.012), pan=0.35 * np.sin(k * 1.3), gain=fade)

# A simple melody over the title and the close (scale degrees 3-2-1-5, then home).
def melody(start, notes):
    t = start
    for m, beats, vel in notes:
        if m:
            add(piano(m, vel, 3.0), t, 0.1, 1.0)
        t += beats * BEAT

def at_bar(x):
    return round(x / BAR) * BAR

melody(at_bar(title_t), [(78, 1.5, 0.55), (76, 0.5, 0.45), (74, 2, 0.5), (69, 2, 0.45), (71, 1, 0.45), (74, 1, 0.5)])
melody(at_bar(close_t), [(78, 1.5, 0.5), (76, 0.5, 0.42), (74, 2, 0.48), (81, 2, 0.5), (78, 2, 0.45), (74, 4, 0.5)])

# Small cues: chime on the matched reading; a soft low bloom under the title.
add(chime(86, 0.10), 127.3, 0.2)
add(chime(93, 0.05), 127.42, -0.2)
add(pad([50, 57, 62], 6.0, 0.08), title_t - 1.0)

# Reverb: convolve with a decaying, softened noise tail.
ir_t = np.arange(int(3.0 * SR)) / SR
ir = rng.standard_normal(len(ir_t)) * np.exp(-ir_t * 2.1)
for _ in range(3):
    ir = np.convolve(ir, np.ones(6) / 6, mode="same")
ir /= np.sqrt(np.sum(ir ** 2))


def conv(x):
    n = len(x) + len(ir)
    nf = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, nf) * np.fft.rfft(ir, nf), nf)[: len(x)]

wetL, wetR = conv(L), conv(np.roll(R, 240))
outL = L * 0.78 + wetL * 0.32
outR = R * 0.78 + wetR * 0.32
# Final fades.
fade_out = np.ones(N)
k = int(3.0 * SR)
end = int(TOTAL * SR)
fade_out[end - k:end] = np.linspace(1, 0, k) ** 1.5
fade_out[end:] = 0
fade_in = np.minimum(1, np.arange(N) / (0.8 * SR))
outL *= fade_out * fade_in
outR *= fade_out * fade_in
peak = max(np.abs(outL).max(), np.abs(outR).max())
stereo = np.stack([outL, outR], axis=1) / peak * 0.85
pcm = (stereo * 32767).astype(np.int16)
with wave.open(sys.argv[1] if len(sys.argv) > 1 else "out/music.wav", "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("music", TOTAL, "s")
