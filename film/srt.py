"""Writes out/our-words-film.en.srt: the same words as the burned-in captions, plus music cues."""
import json
import re

tl = json.load(open("out/timeline.json"))
lines = [
    (0.5, 2.4, "Aanya is seven."), (2.4, 4.4, "She's Deaf."), (4.4, 8.4, "Everyone else at home is hearing.\n(The Patels are a sample family.)"),
    (9.4, 14.6, "Over 90% of Deaf children are born to hearing parents.\n(Mitchell & Karchmer, 2004)"),
    (14.6, 19.2, "So the family learns to sign, alongside their child."),
    (19.6, 25.6, "Sign apps teach everyone the same first words."),
    (25.8, 32.2, "A family needs its own: the dog, Nani, bath time."),
    (32.4, 39.2, "Our Words: a family's own sign dictionary.\nFor hearing families of Deaf children, built on Sign-Speak IRIS 5."),
]
def plain(h):
    h = re.sub(r"<small>", "\n", h)
    return re.sub(r"<[^>]+>", "", h).replace("&amp;", "&")
lines += [(a, b, plain(h)) for a, b, h in tl["caps"]]
lines += [
    (131.6, 143.2, "How Sign-Speak is used: the phone records 6 seconds; our server sends it to IRIS 5 (iris.5.glance).\nEveryday words: the avatar (slg.3.md) signs them once; saved for every family."),
    (143.6, 147.4, "Deaf people are the teachers."),
    (147.4, 152.8, "Our Words helps the family keep up, one word a night.\nour-words.pages.dev"),
    (152.8, 158.6, "Credits: test sign clip \"Hello\" by E5SUON, Wikimedia Commons, CC BY-SA 3.0.\nOriginal music. No voiceover."),
]
lines.sort()
def ts(x):
    ms = int(round(x * 1000)); h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"
out = ["1", f"{ts(0.0)} --> {ts(0.5)}", "[calm piano music]", ""]
for i, (a, b, t) in enumerate(lines, 2):
    out += [str(i), f"{ts(a)} --> {ts(b - 0.05)}", t, ""]
open("out/our-words-film.en.srt", "w").write("\n".join(out))
print(len(lines), "captions")
