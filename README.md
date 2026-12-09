# Kavach · stop the scam call while it is happening

> **Kavach was built for the [AWS Amplify Your Ideas Competition](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae)** (category: #social-good). The scam call stops while it's happening. Free, and open source. Live at **[kavach.amplify.app](https://kavach.amplify.app)** · [demo video](https://youtu.be/2f-7ZuLr9js) · [article on Builder Center](https://builder.aws.com/content/3NEZ4bfSl5Rt1nVAIz8wc0HoEJg/kavach-the-scam-call-stops-while-its-happening).

**Kavach** (कवच, "armour") listens alongside an elderly parent's phone call. When a "digital arrest", fake-KYC, fake-electricity or other scam script starts, the screen turns red, Kavach tells them out loud in Hindi or English to hang up, and the family gets an alert on their phones, all while the call is still going.

India lost about ₹22,500 crore to cyber fraud in 2025 ([Moneylife](https://moneylife.in/article/fraud-alert-why-seniors-are-in-the-crosshairs/80241.html)). Older people are hit hardest by "digital arrest": a fake police officer keeps them on a video call for hours and has them move their savings into a "safe account". In January 2026 a Delhi couple lost ₹14 crore this way ([Business Today](https://www.businesstoday.in/bt-tv/whats-hot/video/digital-arrest-scam-elderly-delhi-couple-loses-rs-14-crore-in-shocking-cyber-fraud-case-510708-2026-01-13)). Every one of these calls follows a script. Kavach knows the scripts.

| The home page | A demo scam call, caught live (Hindi) |
|---|---|
| ![Kavach home page](docs/img/home.jpg) | ![The demo call turning red](docs/img/demo-caught-hi.jpg) |

**Demo film (2:07):** [watch on YouTube](https://youtu.be/2f-7ZuLr9js), press *Watch the 2-minute film* on [kavach.amplify.app](https://kavach.amplify.app) (adaptive HLS from CloudFront), or [download the 1080p cut](film/out/kavach-demo-1080p.mp4). The film is code too: its script, scenes, voice and score are in [`film/`](film/README.md), and anyone can rebuild it.

## What it does

1. **Listens during calls.** Kavach runs on a tablet, an old phone or a laptop next to the parent, with the call on speaker. Hindi, English and Hinglish captions appear about a second behind speech.
2. **Spots the script.** Seventeen phrase rules (police and agency claims, "tell no one", safe accounts, UPI PINs, screen-share apps, parcels with drugs, KYC blocks and more) give an instant amber. Every few seconds Amazon Nova 2 Lite reads the last 90 seconds and either confirms the scam or calms it down.
3. **Says stop, out loud.** On red the screen turns into a stop sign and Amazon Polly speaks a warning in the parent's language twice: *"Stop. This is fraud. There is no digital arrest in Indian law. Hang up. I have told Amit."*
4. **Tells the family.** Everyone who joined the family's share link gets a Web Push alert. "I hung up" tells them it is over.
5. **Checks a message afterwards.** Paste a WhatsApp message, add a screenshot (Nova reads images) or pick a call recording. You get a plain verdict, read aloud.

There are no accounts, no phone numbers and no audio storage. A family is a random 128-bit key in a share link. The server keeps only its hash, the names typed in, push endpoints, and a list of alert events.

## How it works

```mermaid
flowchart LR
  mic["Listening device<br/>mic → 16 kHz PCM<br/>(AudioWorklet)"] -- "presigned WebSocket<br/>(SigV4, 5 min)" --> tr["Amazon Transcribe<br/>streaming, hi-IN + en-IN"]
  tr -- "captions" --> mic
  mic -- "last 90 s of text" --> api["Amplify Gen 3 API<br/>(Hono, server/)"]
  api --> rules["Phrase rules<br/>shared/rules.ts"]
  api --> nova["Amazon Bedrock<br/>Nova 2 Lite"]
  api -- "on red" --> polly["Amazon Polly<br/>Kajal, hi/en"]
  api -- "on red" --> push["Web Push<br/>to family phones"]
  api --> db[("Amplify Postgres<br/>families, alert events,<br/>usage counters")]
```

- **Audio never touches the server.** Amplify Hosting has a 60-second request limit and no WebSockets, so the server signs a 5-minute Transcribe streaming URL and the browser streams to AWS directly (`server/transcribe.ts`, `src/transcribe.ts`).
- **Rules first, the model second.** Rules run in the browser too, so a dropped network never silences a red. Nova can raise amber to red when it is confident, and it pulls a rules red down to amber when it sees a family member talking *about* scams (`server/score.ts`).
- **Least privilege.** Each environment's IAM role can only stream to Transcribe, call one Bedrock model, synthesize speech with Polly and write its own logs (`scripts/setup-aws.sh`).
- **Cost guards.** Every endpoint has per-caller and global daily caps, bounding the worst day at about $35 (`server/limits.ts`), listening stops after 30 minutes, and the home-page demo plays a recording.

## Accuracy

`eval/calls.json` holds 40 scripted calls: 20 scams across 10 patterns and 20 hard negatives that use the same words in real situations (a real courier OTP, a grandchild talking about digital-arrest news, a daughter who really did send money by mistake). Each call is scored turn by turn, the way it would arrive live.

| Scorer | Scams caught | Normal calls turned red | Normal calls shown amber |
|---|---|---|---|
| Phrase rules only | 7 / 20 | 2 / 20 | not tracked |
| Rules + Nova 2 Lite | **20 / 20** | **0 / 20** | 7 / 20 |

```bash
npm run eval -- --nova
```

These are synthetic calls. Real calls are noisier, and the next step is to test in a real room.

## Run it on your own AWS account

You need Node 22+, Docker (for the local stack), the AWS CLI with Amplify Gen 3 (`aws amplifygen3`) and an AWS account. Use `ap-south-1` (Mumbai) for Hindi streaming.

```bash
git clone https://github.com/lcbasu/kavach && cd kavach
npm install
cp .env.example .env.local   # fill in your profile, then: npx web-push generate-vapid-keys
```

Create the app, its roles and secrets, then deploy a preview:

```bash
AWS_PROFILE=your-profile AWS_REGION=ap-south-1 bash scripts/setup-aws.sh
```

```bash
aws amplifygen3 deploy
```

Run it locally (Postgres in Docker, API on :8787, site on :3000):

```bash
aws amplifygen3 local init --type fullstack --app kavach
```

```bash
aws amplifygen3 local run
```

Enable these in Bedrock model access: **Amazon Nova 2 Lite** (the app calls the `global.amazon.nova-2-lite-v1:0` inference profile). Transcribe and Polly need no setup.

Other scripts:

| Command | What it does |
|---|---|
| `npm test` | Unit tests for the phrase rules |
| `npm run eval -- --nova` | The 40-call accuracy eval (about 2 minutes, a few cents of Nova) |
| `npm run demo-audio` | Rebuilds `public/demo/scam-call-hi.mp3` from `eval/demo-call.json` with Polly and ffmpeg |

## What it costs

List prices for Mumbai (ap-south-1) from the AWS Price List API, 9 December 2026. Usage is measured from CloudWatch, not estimated.

| Service | Price | What Kavach uses | Per hour of live listening |
|---|---|---|---|
| Amazon Transcribe streaming | $0.0001667 / second | the whole call, while listening | $0.60 |
| Amazon Nova 2 Lite (Bedrock, global inference) | $0.00035 / 1K input, $0.00295 / 1K output tokens | measured 774 in + 127 out per call ≈ $0.00065; at most one call every 4 s ([`src/listener.ts`](src/listener.ts)) | up to $0.58 |
| Amazon Polly neural | $16 / 1M characters | only when it speaks a warning or a verdict (~150 characters) | about $0.002 per warning |
| AWS Amplify Hosting and backend | Amplify free tier | site, API, Postgres | $0 |
| Film CDN (S3 + CloudFront) | CloudFront always-free tier: 1 TB and 10M requests a month | the 2-minute film, ~40 MB per full 1080p view | $0 at this scale |

**A typical 5-minute scam call costs about $0.10. An hour of continuous listening costs at most about $1.20.** Everything the whole build has used so far (744 Nova calls, 5,581 Polly characters, every test call and the 40-call evaluation) comes to under $1 at these prices.

Each caller has a daily allowance and the whole app has a daily ceiling ([`server/limits.ts`](server/limits.ts)). Even if every ceiling is hit, the AI services cost at most about $35 a day: 25 hours of Transcribe ($15), 20,000 Nova calls ($13) and 3,000 spoken warnings ($7). Set the ceilings with `LIMIT_*_PER_DAY` to match your budget.

## Security

- **Content-Security-Policy** on every built page ([`vite.config.ts`](vite.config.ts)): scripts only from the site itself, connections only to the API, Transcribe and the film CDN, no plugins, no `<base>` changes.
- **No audio on the server**: the browser streams to Transcribe over a presigned, five-minute WebSocket URL.
- **Least-privilege IAM** per environment ([`scripts/setup-aws.sh`](scripts/setup-aws.sh)), callers counted by a salted daily hash, never a raw IP.
- **Film CDN**: a private, encrypted bucket that only CloudFront can read, HTTPS only, CORS limited to the app ([`infra/film-cdn.yaml`](infra/film-cdn.yaml)).

## Limits

- A web page cannot hear a normal phone call on the same phone, so Kavach needs a second device and the call on speaker.
- iPhones get family alerts only after Kavach is added to the Home Screen (iOS 16.4+).
- Kavach is not affiliated with any police force, bank or government body. If money has already gone, call **1930** or report at [cybercrime.gov.in](https://cybercrime.gov.in).

## Built with

React + Vite, Hono, Amplify Gen 3 (Hosting, managed Postgres, secrets), Amazon Transcribe streaming, Amazon Bedrock (Nova 2 Lite), Amazon Polly, Web Push. Built with the AWS Amplify skill from the AWS Agent Toolkit.

## License

Apache 2.0. Photos in `public/photos/` are from [Unsplash](https://unsplash.com), used under the [Unsplash License](https://unsplash.com/license).
