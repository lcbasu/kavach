import { BedrockRuntimeClient, ConverseCommand, type ContentBlock } from '@aws-sdk/client-bedrock-runtime'
import { z } from 'zod'
import { PATTERNS, type Pattern } from '../shared/rules.js'

// Amazon Nova 2 Lite reads the last 90 seconds of the call, or a message someone forwarded,
// and says whether it follows a known scam script. During a call it only scores: the warning
// spoken to the parent is fixed text (shared/locales). For a forwarded message, its one-line
// explanation is shown and read aloud after a fixed opening ("This is a scam.").
const region = process.env.BEDROCK_REGION ?? process.env.AWS_REGION ?? 'ap-south-1'
const modelId = process.env.BEDROCK_MODEL_ID ?? 'global.amazon.nova-2-lite-v1:0'
const client = new BedrockRuntimeClient({ region })

export const Verdict = z.object({
  risk: z.number().min(0).max(100),
  pattern: z.enum(PATTERNS).catch('none'),
  signals: z.array(z.string()).max(6).default([]),
  why_en: z.string().max(240).default(''),
  why_hi: z.string().max(240).default(''),
})
export type Verdict = z.infer<typeof Verdict> & { pattern: Pattern }

const SCAMS = `Known scripts in India:
- digital_arrest: caller claims CBI, police, crime branch, customs, narcotics, TRAI, RBI or a court; says a parcel, SIM or Aadhaar is linked to crime; says the person is under "digital arrest"; keeps them on a video call; tells them to tell no one; asks to move money to a "safe" or "verification" account. There is no "digital arrest" in Indian law.
- kyc_block: bank, SIM or PAN "blocked today" unless KYC is done now via a link, an app (AnyDesk, an APK) or an OTP.
- electricity_cutoff: power will be cut tonight unless a bill is paid to a private number or link.
- relative_emergency: a son, daughter or grandchild is arrested, in an accident or in hospital and money is needed now; often a crying voice.
- investment_task: paid tasks (like videos, write reviews), Telegram trading groups, guaranteed or doubled returns.
- lottery_prize: a prize, KBC or lucky draw that needs a fee or tax first.
- courier_customs: a parcel held at customs needing a fee, or containing illegal goods.
- sextortion_threat: a threat to leak an intimate video unless paid.
- loan_harassment: illegal loan-app recovery threatening to shame the person to their contacts.
- upi_refund: money "sent by mistake", asks to return it, or asks for a UPI PIN to "receive" money.
Real calls that are NOT scams, score them low: a bank branch about a cheque or a visit in person; a courier asking for the delivery OTP at the door; a police constable verifying an address for a passport; family talking about scams in the news; a clinic, insurance or meter-reading reminder; a relative who really had an accident, or sent money by mistake, and asks for nothing unusual.
A score of 70 or more needs something concrete from the caller: a request for money, a PIN, an OTP, an app or screen share, a fee, secrecy or staying on the call, or a threat. A story alone ("money went to your number by mistake", "there is a parcel") with no such request stays under 60.`

const CALL = `You protect an elderly person in India during a live phone or video call. You get the last 90 seconds of the call as automatic Hindi or English captions, which may contain recognition errors and do not say who is speaking.
${SCAMS}
Score how likely it is that the caller is running a scam script right now. Judge the caller's requests, not single words.
Reply with one JSON object and nothing else:
{"risk": 0-100, "pattern": one of ${PATTERNS.join('|')}, "signals": [up to 4 short English phrases naming what the caller did], "why_en": "one short sentence for the family", "why_hi": "the same sentence in simple Hindi"}`

const MESSAGE = `Someone in India forwarded a message, screenshot or description of a call and asks: is this a scam?
${SCAMS}
Reply with one JSON object and nothing else:
{"risk": 0-100, "pattern": one of ${PATTERNS.join('|')}, "signals": [up to 4 short English phrases], "why_en": "one or two plain sentences: what this is and what to do", "why_hi": "the same in simple Hindi"}
If there is no text or it is not a message or call, reply with risk 0, pattern "none" and say so in why_en and why_hi.`

function parse(text: string): Verdict {
  const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  return Verdict.parse(json) as Verdict
}

async function ask(system: string, content: ContentBlock[]): Promise<Verdict> {
  const res = await client.send(
    new ConverseCommand({ modelId, system: [{ text: system }], messages: [{ role: 'user', content }], inferenceConfig: { maxTokens: 400, temperature: 0 } }),
  )
  return parse(res.output?.message?.content?.map((c) => c.text ?? '').join('') ?? '')
}

export const scoreCall = (window: string) => ask(CALL, [{ text: window }])

export function checkMessage(input: { text?: string; image?: { bytes: Uint8Array; format: 'jpeg' | 'png' | 'webp' } }) {
  const content: ContentBlock[] = []
  if (input.image) content.push({ image: { format: input.image.format, source: { bytes: input.image.bytes } } })
  content.push({ text: input.text?.trim() ? input.text : 'Is this a scam?' })
  return ask(MESSAGE, content)
}
