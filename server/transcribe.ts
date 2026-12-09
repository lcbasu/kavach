import { SignatureV4 } from '@smithy/signature-v4'
import { Sha256 } from '@aws-crypto/sha256-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'

// Amplify Gen 3 hosting can't hold a WebSocket open, and requests end at 60 seconds. So the browser
// streams the call audio straight to Amazon Transcribe over a WebSocket, using a URL this server signs.
// The URL is good for one stream, can only start a transcription, and must be opened within 5 minutes.
// The audio never passes through, or is stored by, this app.
const region = process.env.TRANSCRIBE_REGION ?? process.env.AWS_REGION ?? 'ap-south-1'
const signer = new SignatureV4({ credentials: fromNodeProviderChain(), region, service: 'transcribe', sha256: Sha256 })

export type Hearing = 'mixed' | 'hi' | 'en'

export async function listenUrl(hearing: Hearing): Promise<string> {
  const host = `transcribestreaming.${region}.amazonaws.com`
  const query: Record<string, string> = { 'media-encoding': 'pcm', 'sample-rate': '16000' }
  if (hearing === 'mixed') {
    // Calls switch between Hindi and English mid-sentence; let Transcribe pick per segment.
    Object.assign(query, { 'identify-multiple-languages': 'true', 'language-options': 'hi-IN,en-IN', 'preferred-language': 'hi-IN' })
  } else {
    query['language-code'] = hearing === 'hi' ? 'hi-IN' : 'en-IN'
  }
  const req = await signer.presign(
    { method: 'GET', protocol: 'wss:', hostname: host, port: 8443, path: '/stream-transcription-websocket', headers: { host: `${host}:8443` }, query },
    { expiresIn: 300 },
  )
  const qs = new URLSearchParams(req.query as Record<string, string>).toString()
  return `wss://${host}:8443${req.path}?${qs}`
}
