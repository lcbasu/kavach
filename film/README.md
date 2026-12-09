# The Kavach demo film

The 2:07 demo film, as code. Every frame is a function of time (`window.seek(t)` in `film.js`), rendered to 4K at 60 fps by a headless browser. Nothing is screen-recorded: each scene rebuilds Kavach's real screens and strings.

- Watch: [YouTube](https://youtu.be/2f-7ZuLr9js), or [`out/kavach-demo-1080p.mp4`](out/kavach-demo-1080p.mp4). The 4K master is attached to the GitHub release `film-v1`.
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
| Captions | `captions.py` | English captions timed to the measured words, with translations of the Hindi call and warning. |
| Streaming | `hls.sh`, `publish.sh`, [`../infra/film-cdn.yaml`](../infra/film-cdn.yaml) | Adaptive HLS (2160p60 to 480p, 4 s CMAF segments) on a private S3 bucket behind CloudFront. |
| Extras | `thumbnail.mjs`, `stills.mjs` | YouTube thumbnail; PNG stills for checking frames. |

## Rebuild it

Needs Node 22, Chrome, ffmpeg and Python 3 with `numpy` and `faster-whisper`.

```bash
cd film && npm install
PYTHON=python3 ./build.sh          # about 7 minutes on a 14-core laptop
node stills.mjs beats              # or check single frames first
```

To change a line, edit `script.json`, delete its file in `vo11/lines/`, and set `ELEVENLABS_API_KEY` (in the environment or a git-ignored `film/.env`). `callclip.mjs` needs your own AWS credentials only if you regenerate the caller's audio.

## Stream it from your own AWS account

The site plays the film from a CDN you own. The bucket is private and encrypted; only CloudFront can read it (Origin Access Control), every path is versioned and cached as immutable, and CORS allows only the origins you list.

```bash
aws cloudformation deploy --stack-name kavach-film-cdn --template-file ../infra/film-cdn.yaml \
  --parameter-overrides AllowedOrigins=https://<your-app>.amplify.app
./hls.sh && ./publish.sh kavach-film-cdn   # prints VITE_FILM_BASE=...
aws amplifygen3 var set VITE_FILM_BASE <that value> -e preview   # then deploy
```

Without `VITE_FILM_BASE` the site simply leaves the film button out.

## Credits

Photos from Unsplash (Unsplash License), shared with the site in `public/photos/`. Fonts: Inter and Noto Sans Devanagari (SIL Open Font License). The voices in the demo call are synthetic; the script follows real cases reported in 2025 and 2026.
