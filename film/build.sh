#!/bin/bash
# Full build: live-site captures (only if missing) -> picture -> score -> mix -> upload copy + captions.
# Captures make real IRIS 5 calls (2), so they are kept and not redone on each build.
set -e
cd "$(dirname "$0")"
PY=${PY:-python3}   # needs numpy for music.py
[ -f caps/hello.y4m ] || ffmpeg -y -loglevel error -i assets/cc/hello2x.mp4 -pix_fmt yuv420p -r 30 caps/hello.y4m
[ -f caps/welcome.mp4 ] || node capture.mjs welcome,oreo,rule,milk
[ -f caps/miss.mp4 ] || node capture.mjs miss,match
node render.mjs film 30   # if Chrome dies mid-render: START=<last frame> node render.mjs film 30, then concat
$PY music.py out/music.wav
python3 srt.py
ffmpeg -y -loglevel error -i out/video.mp4 -i out/music.wav -filter_complex \
  "[1:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart out/our-words-film-1080p.mp4
# Upload copy under 100 MB (the 1080p master is ~47 MB, so it is the same file; re-encode only if it grows).
if [ $(stat -f%z out/our-words-film-1080p.mp4) -lt 100000000 ]; then cp out/our-words-film-1080p.mp4 out/our-words-film-upload.mp4
else ffmpeg -y -loglevel error -i out/our-words-film-1080p.mp4 -c:v libx264 -crf 22 -preset slow -pix_fmt yuv420p -c:a copy -movflags +faststart out/our-words-film-upload.mp4; fi
rm -f out/video.mp4 out/music.wav
ls -lh out/*.mp4 out/*.srt
