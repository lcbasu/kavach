// Builds the home-page demo call (public/demo/scam-call-hi.mp3) from eval/demo-call.json with Amazon Polly.
// Polly's Hindi voices are female, so ffmpeg lowers both voices; the caller also gets a phone-line band.
//   AWS_PROFILE=... npx tsx scripts/make-demo.ts
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PollyClient, SynthesizeSpeechCommand } from '@aws-sdk/client-polly'

const demo = JSON.parse(readFileSync(new URL('../eval/demo-call.json', import.meta.url), 'utf8')) as { turns: { who: string; text: string }[] }
const polly = new PollyClient({ region: process.env.AWS_REGION ?? 'ap-south-1' })
const dir = mkdtempSync(join(tmpdir(), 'kavach-demo-'))

const VOICE = {
  caller: { VoiceId: 'Kajal', Engine: 'neural', pitch: 0.8, filter: ',highpass=f=320,lowpass=f=3300,volume=1.6' },
  user: { VoiceId: 'Aditi', Engine: 'standard', pitch: 0.74, filter: ',volume=1.3' },
} as const

const parts: string[] = []
for (const [i, t] of demo.turns.entries()) {
  const v = VOICE[t.who === 'user' ? 'user' : 'caller']
  const r = await polly.send(new SynthesizeSpeechCommand({ Engine: v.Engine, VoiceId: v.VoiceId, LanguageCode: 'hi-IN', OutputFormat: 'pcm', SampleRate: '16000', Text: t.text }))
  const raw = join(dir, `${i}.raw`)
  writeFileSync(raw, Buffer.from(await r.AudioStream!.transformToByteArray()))
  const wav = join(dir, `${i}.wav`)
  // Lower the pitch, keep the speed, then add 0.6 s of quiet between turns.
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 's16le', '-ar', '16000', '-ac', '1', '-i', raw, '-af',
    `asetrate=${16000 * v.pitch},aresample=16000,atempo=${(1 / v.pitch).toFixed(4)}${v.filter},apad=pad_dur=0.6`, '-ar', '16000', '-ac', '1', wav])
  parts.push(wav)
  process.stdout.write('.')
}
const list = join(dir, 'list.txt')
writeFileSync(list, parts.map((p) => `file '${p}'`).join('\n'))
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-ac', '1', '-ar', '22050', '-b:a', '48k', 'public/demo/scam-call-hi.mp3'])
console.log('\nwrote public/demo/scam-call-hi.mp3')
