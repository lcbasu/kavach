#!/bin/bash
# Full build: voice (cached) -> word times -> timeline -> 4K picture -> score + effects -> mix (4K + 1080p) -> thumbnail.
#   ./build.sh [workers]
set -e
cd "$(dirname "$0")"
PY=${PYTHON:-python3}   # needs numpy and faster-whisper
$PY tts11.py
$PY whisper_check.py
node -e "
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => { const b = await chromium.launch({ channel: 'chrome', headless: true }); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto('file://' + path.resolve('film.html')); await p.evaluate(() => document.fonts.ready);
for (const [k, f] of [['TIMELINE','timeline'],['EVENTS','events'],['DIEGETIC','diegetic']]) fs.writeFileSync('out/'+f+'.json', JSON.stringify(await p.evaluate((k) => window[k], k), null, 1));
await b.close(); })();"
node render4k.mjs ${1:-7}
$PY audio.py
python3 captions.py
$PY mix.py out/video-4k.mp4 out/kavach-demo-4k.mp4
ffmpeg -y -loglevel error -i out/kavach-demo-4k.mp4 -vf scale=1920:1080:flags=lanczos -c:v libx264 -pix_fmt yuv420p -crf 17 -preset slow -r 30 -c:a copy -movflags +faststart out/kavach-demo-1080p.mp4
node thumbnail.mjs
echo BUILD-DONE
