import { Hono, type Context } from 'hono'
import { serve } from '@hono/node-server'
import { secureHeaders } from 'hono/secure-headers'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { LANG_CODES } from '../shared/langs.js'
import { PATTERNS, scoreRules } from '../shared/rules.js'
import { allow, type Action } from './limits.js'
import { listenUrl } from './transcribe.js'
import { scoreWindow } from './score.js'
import { checkMessage } from './nova.js'
import { speak } from './speak.js'
import { checkText, warningText } from './speech.js'
import { allowedEndpoint, alertCircle, circleInfo, createCircle, endpointId, joinCircle, leave, pushPublicKey } from './circles.js'

const app = new Hono().basePath('/api')

app.use(
  '*',
  secureHeaders({
    contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    strictTransportSecurity: 'max-age=63072000; includeSubDomains',
  }),
)

app.onError((err, c) => {
  console.error(JSON.stringify({ level: 'error', path: c.req.path, message: err.message }))
  return c.json({ error: 'internal', message: 'Something went wrong on our side. Please try again.' }, 500)
})

const ipOf = (c: Context) => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || c.req.header('x-real-ip') || 'unknown'

/** Returns a 429 response when over today's ceiling, else null. */
async function limited(c: Context, action: Action) {
  const r = await allow(action, ipOf(c))
  return r.ok ? null : c.json({ error: 'limit', scope: r.scope, message: 'Kavach is busy right now. Please try again in a little while.' }, 429)
}

async function body<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T> | null> {
  const parsed = schema.safeParse(await c.req.json().catch(() => null))
  return parsed.success ? parsed.data : null
}
const bad = (c: Context) => c.json({ error: 'bad_request', message: 'That request was not understood.' }, 400)

app.get('/health', (c) => c.json({ ok: true }))

// ---- Live listening -------------------------------------------------------

const ListenBody = z.object({ hearing: z.enum(['mixed', 'hi', 'en']).default('mixed'), demo: z.boolean().default(false) })

app.post('/listen-url', bodyLimit({ maxSize: 1024 }), async (c) => {
  const b = await body(c, ListenBody)
  if (!b) return bad(c)
  const stop = await limited(c, b.demo ? 'demo' : 'listen')
  if (stop) return stop
  c.header('cache-control', 'no-store')
  return c.json({ url: await listenUrl(b.hearing), expiresIn: 300 })
})

// The last 90 seconds of captions, scored. Text only: the server never receives audio.
const ScoreBody = z.object({ window: z.string().trim().min(1).max(4000) })

app.post('/score', bodyLimit({ maxSize: 16 * 1024 }), async (c) => {
  const b = await body(c, ScoreBody)
  if (!b) return bad(c)
  const stop = await limited(c, 'score')
  // Over the limit, the rules still answer: the warning never goes quiet because of a budget.
  if (stop) return c.json({ ...scoreRules(b.window), nova: null, limited: true })
  return c.json(await scoreWindow(b.window))
})

const SpeakBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('warning'), lang: z.enum(LANG_CODES), pattern: z.enum(PATTERNS), family: z.string().trim().max(40).optional() }),
  z.object({ kind: z.literal('check'), lang: z.enum(LANG_CODES), level: z.enum(['red', 'amber', 'green']), why: z.string().max(400) }),
])

app.post('/speak', bodyLimit({ maxSize: 4 * 1024 }), async (c) => {
  const b = await body(c, SpeakBody)
  if (!b) return bad(c)
  const stop = await limited(c, 'speak')
  if (stop) return stop
  const text = b.kind === 'warning'
    ? warningText(b.lang, b.pattern, b.family)
    : checkText(b.lang, b.level, b.why)
  const audio = await speak(text, b.lang)
  return c.body(audio as unknown as ArrayBuffer, 200, { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=86400' })
})

// ---- Message check --------------------------------------------------------

const IMAGE_TYPES = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' } as const
const CheckBody = z.object({
  text: z.string().max(6000).optional(),
  image: z.object({ type: z.enum(['image/jpeg', 'image/png', 'image/webp']), base64: z.string().max(5_500_000) }).optional(),
})

app.post('/check', bodyLimit({ maxSize: 5_800_000 }), async (c) => {
  const b = await body(c, CheckBody)
  if (!b || (!b.text?.trim() && !b.image)) return bad(c)
  const stop = await limited(c, 'check')
  if (stop) return stop
  const image = b.image && { bytes: new Uint8Array(Buffer.from(b.image.base64, 'base64')), format: IMAGE_TYPES[b.image.type] }
  const v = await checkMessage({ text: b.text, image })
  const rules = b.text ? scoreRules(b.text) : null
  const risk = Math.max(v.risk, rules?.risk ?? 0)
  const level = v.risk >= 70 || rules?.level === 'red' ? 'red' : risk >= 40 ? 'amber' : 'green'
  return c.json({ level, risk, pattern: v.pattern, signals: v.signals, why_en: v.why_en, why_hi: v.why_hi })
})

// ---- Family circles -------------------------------------------------------

const Key = z.string().regex(/^[A-Za-z0-9_-]{22}$/)
const Sub = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) })

app.get('/push/key', (c) => c.json({ key: pushPublicKey() }))

app.post('/circle', bodyLimit({ maxSize: 2048 }), async (c) => {
  const b = await body(c, z.object({ parentName: z.string().trim().min(1).max(40), lang: z.enum(LANG_CODES) }))
  if (!b) return bad(c)
  const stop = await limited(c, 'circle')
  if (stop) return stop
  return c.json(await createCircle(b.parentName, b.lang))
})

app.post('/circle/info', bodyLimit({ maxSize: 2048 }), async (c) => {
  const b = await body(c, z.object({ key: Key, endpoint: z.string().max(1000).optional() }))
  if (!b) return bad(c)
  const info = await circleInfo(b.key)
  if (!info) return c.json({ error: 'not_found' }, 404)
  return c.json({ ...info, me: b.endpoint ? endpointId(b.endpoint) : null })
})

app.post('/circle/join', bodyLimit({ maxSize: 4096 }), async (c) => {
  const b = await body(c, z.object({ key: Key, name: z.string().trim().min(1).max(40), subscription: Sub }))
  if (!b) return bad(c)
  if (!allowedEndpoint(b.subscription.endpoint)) return c.json({ error: 'bad_endpoint', message: 'This browser’s alert service is not supported.' }, 400)
  const stop = await limited(c, 'circle')
  if (stop) return stop
  const r = await joinCircle(b.key, b.name, b.subscription)
  return r ? c.json(r) : c.json({ error: 'not_found' }, 404)
})

app.post('/circle/leave', bodyLimit({ maxSize: 2048 }), async (c) => {
  const b = await body(c, z.object({ endpoint: z.string().max(1000) }))
  if (!b) return bad(c)
  await leave(b.endpoint)
  return c.json({ ok: true })
})

app.post('/alert', bodyLimit({ maxSize: 1024 }), async (c) => {
  const b = await body(c, z.object({ key: Key, kind: z.enum(['red', 'hung_up', 'test']), pattern: z.enum(PATTERNS).default('none'), minutes: z.number().min(0).max(600).default(0) }))
  if (!b) return bad(c)
  const stop = await limited(c, 'alert')
  if (stop) return stop
  const r = await alertCircle(b.key, b.kind, b.pattern, b.minutes)
  return r ? c.json(r) : c.json({ error: 'not_found' }, 404)
})

const port = Number(process.env.PORT) || 8787
serve({ fetch: app.fetch, port })
console.log(JSON.stringify({ level: 'info', message: `kavach api on :${port}` }))
