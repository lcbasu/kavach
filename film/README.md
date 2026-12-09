# The Kavach demo film

The 2:05 demo film, as code. Every frame is a function of time (`window.seek(t)` in `film.js`), rendered to 4K at 60 fps by a headless browser. Nothing is screen-recorded: each scene rebuilds Kavach's real screens and strings.

- Watch: [`out/kavach-demo-1080p.mp4`](out/kavach-demo-1080p.mp4). The 4K master is attached to the GitHub release `film-v1`.
- Captions: [`out/kavach.srt`](out/kavach.srt), with English translations of the Hindi parts.
- Script and what each scene shows: [`script.json`](script.json).

## How it is made

| Step | File | What it does |
|-|-|-|
| Voice | `tts11.py` | ElevenLabs, voice "Rachelle", model `eleven_v3`. Lines are cached in `vo11/lines/`, so a rebuild needs no key. |
| Word times | `whisper_check.py` | Transcribes every line (faster-whisper) to check it and to time each beat to its words. |
| Real app audio | `callclip.mjs`, `assets/audio/` | The scam caller (Amazon Polly, as the site's demo call is made) and Kavach's own Hindi warning, taken from the live app. |
| Picture | `film.html`, `film.js`, `render4k.mjs` | Scenes, timeline and cursor; parallel, resumable 4K render in 5 s chunks. |
| Score and effects | `audio.py` | Synthesised from scratch; no samples or licensed music. |
| Mix | `mix.py` | Voice, app audio, score ducked under speech, effects; -14 LUFS. |
| Extras | `thumbnail.mjs`, `stills.mjs` | YouTube thumbnail; PNG stills for checking frames. |

## Rebuild it

Needs Node 22, Chrome, ffmpeg and Python 3 with `numpy` and `faster-whisper`.

```bash
cd film && npm install
PYTHON=python3 ./build.sh          # about 7 minutes on a 14-core laptop
node stills.mjs beats              # or check single frames first
```

To change a line, edit `script.json`, delete its file in `vo11/lines/`, and set `ELEVENLABS_API_KEY` (in the environment or a git-ignored `film/.env`). `callclip.mjs` needs your own AWS credentials only if you regenerate the caller's audio.

## Credits

Photos from Unsplash (Unsplash License), shared with the site in `public/photos/`. Fonts: Inter and Noto Sans Devanagari (SIL Open Font License). The voices in the demo call are synthetic; the script follows real cases reported in 2025 and 2026.
