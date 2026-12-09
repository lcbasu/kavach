// The scam caller's "digital arrest" line, made the way the app's demo call is (Polly Kajal, lowered, phone band).
// One clip per sentence so the captions can land on the words. Writes assets/audio/call-<n>.wav and call.json.
// Run from film/ with your own AWS credentials (Polly in ap-south-1): node callclip.mjs
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly'
import os from 'node:os'
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const LINES = [
  ['अब से आप डिजिटल अरेस्ट में हैं।', 'From now on, you are under digital arrest.'],
  ['कमरा बंद कीजिए। घर में किसी को कुछ मत बताइए,', 'Lock the room. Tell no one at home,'],
  ['और कॉल बिल्कुल मत काटिए, वरना लोकल पुलिस अभी आपको उठा लेगी।', 'and do not hang up, or the local police will pick you up right now.'],
]
const polly = new PollyClient({ region: process.env.AWS_REGION ?? 'ap-south-1' })
const out = []
for (const [i, [hi, en]] of LINES.entries()) {
  const r = await polly.send(new SynthesizeSpeechCommand({ Engine: 'neural', VoiceId: 'Kajal', LanguageCode: 'hi-IN', OutputFormat: 'pcm', SampleRate: '16000', Text: hi }))
  writeFileSync(`${os.tmpdir()}/kv-call-${i}.raw`, Buffer.from(await r.AudioStream.transformToByteArray()))
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '16000', '-ac', '1', '-i', `${os.tmpdir()}/kv-call-${i}.raw`, '-af',
    'asetrate=12800,aresample=16000,atempo=1.25,highpass=f=320,lowpass=f=3300,volume=1.6', '-ar', '48000', '-ac', '1', `assets/audio/call-${i}.wav`])
  const d = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `assets/audio/call-${i}.wav`]).toString()
  out.push({ hi, en, seconds: +d.toFixed(2) }); console.log(i, d.toFixed(2))
}
writeFileSync('assets/audio/call.json', JSON.stringify(out, null, 1))
writeFileSync('vo/call.js', 'window.CALL=' + JSON.stringify(out) + ';\n')
