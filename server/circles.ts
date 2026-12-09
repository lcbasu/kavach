import { createHash, randomBytes } from 'node:crypto'
import webpush from 'web-push'
import { query } from './db.js'
import { DICTS } from '../shared/locales/index.js'
import type { Lang } from '../shared/langs.js'
import type { Pattern } from '../shared/rules.js'

// A circle is one protected parent plus the family phones that get alerts.
// Its key is 128 random bits that live only in the share link (after the #, so it never reaches
// a server log). The database stores the key's hash. No accounts, no phone numbers.

const hash = (key: string) => createHash('sha256').update(key).digest('hex')
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''))

let configured: boolean | null = null
function ready(): boolean {
  if (configured !== null) return configured
  const pub = process.env.VAPID_PUBLIC_KEY
  const priv = process.env.VAPID_PRIVATE_KEY
  configured = Boolean(pub && priv)
  if (configured) webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://github.com/lcbasu/kavach', pub!, priv!)
  return configured
}
export const pushPublicKey = () => (ready() ? process.env.VAPID_PUBLIC_KEY! : null)

// Only the push services browsers really use, so a stored endpoint can't aim a request at another host.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/]
export function allowedEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && PUSH_HOSTS.some((h) => h.test(u.hostname))
  } catch {
    return false
  }
}

export interface Subscription { endpoint: string; keys: { p256dh: string; auth: string } }
interface Circle { id: string; parent_name: string; lang: Lang }

async function find(key: string): Promise<Circle | null> {
  if (!/^[A-Za-z0-9_-]{22}$/.test(key)) return null
  const { rows } = await query<Circle>('select id, parent_name, lang from public.circles where key_hash = $1', [hash(key)])
  return rows[0] ?? null
}

export async function createCircle(parentName: string, lang: Lang): Promise<{ key: string }> {
  const key = randomBytes(16).toString('base64url')
  await query('insert into public.circles (key_hash, parent_name, lang) values ($1, $2, $3)', [hash(key), parentName, lang])
  return { key }
}

export async function circleInfo(key: string) {
  const c = await find(key)
  if (!c) return null
  const [g, e] = await Promise.all([
    query<{ name: string; endpoint: string }>('select name, endpoint from public.guardians where circle_id = $1 order by created_at', [c.id]),
    query<{ kind: string; pattern: string; at: string }>(
      'select kind, pattern, at from public.circle_events where circle_id = $1 order by at desc limit 10', [c.id]),
  ])
  return {
    parentName: c.parent_name,
    lang: c.lang,
    // Endpoints stay on the server; a phone learns only whether it is one of them (by hashing its own).
    guardians: g.rows.map((r) => ({ name: r.name, id: hash(r.endpoint).slice(0, 12) })),
    events: e.rows,
  }
}

export const endpointId = (endpoint: string) => hash(endpoint).slice(0, 12)

export async function joinCircle(key: string, name: string, sub: Subscription) {
  const c = await find(key)
  if (!c) return null
  await query(
    `insert into public.guardians (circle_id, name, endpoint, p256dh, auth) values ($1, $2, $3, $4, $5)
     on conflict (endpoint) do update set circle_id = excluded.circle_id, name = excluded.name, p256dh = excluded.p256dh, auth = excluded.auth`,
    [c.id, name, sub.endpoint, sub.keys.p256dh, sub.keys.auth],
  )
  return { parentName: c.parent_name }
}

export async function leave(endpoint: string) {
  await query('delete from public.guardians where endpoint = $1', [endpoint])
}

export type AlertKind = 'red' | 'hung_up' | 'test'

/** Tell every family phone in the circle. A red alert goes out at most once every 2 minutes per circle. */
export async function alertCircle(key: string, kind: AlertKind, pattern: Pattern, minutes: number) {
  const c = await find(key)
  if (!c) return null
  if (kind === 'red') {
    const { rows } = await query("select 1 from public.circle_events where circle_id = $1 and kind = 'red' and at > now() - interval '2 minutes'", [c.id])
    if (rows.length) return { sent: 0, deduped: true }
  }
  await query('insert into public.circle_events (circle_id, kind, pattern) values ($1, $2, $3)', [c.id, kind, pattern])
  if (!ready()) return { sent: 0 }
  const { rows: gs } = await query<{ endpoint: string; p256dh: string; auth: string }>(
    'select endpoint, p256dh, auth from public.guardians where circle_id = $1', [c.id])
  // Family phones read the alert in the language chosen for the circle.
  const d = DICTS[c.lang]
  const v = { name: c.parent_name, script: d[`pat_${pattern}` as keyof typeof d] ?? d.pat_none, m: Math.max(1, Math.round(minutes)) }
  const payload =
    kind === 'red' ? { title: fill(d.pushRedTitle, v), body: fill(d.pushRedBody, v), tag: `kavach-red-${c.id}` }
    : kind === 'hung_up' ? { title: fill(d.pushHungTitle, v), body: fill(d.pushHungBody, v), tag: `kavach-hung-${c.id}` }
    : { title: fill(d.pushTestTitle, v), body: fill(d.pushTestBody, v), tag: `kavach-test-${c.id}` }
  let sent = 0
  await Promise.all(gs.map(async (g) => {
    try {
      await webpush.sendNotification({ endpoint: g.endpoint, keys: { p256dh: g.p256dh, auth: g.auth } },
        JSON.stringify({ ...payload, url: '/#family' }), { TTL: kind === 'red' ? 600 : 3600, urgency: 'high' })
      sent++
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) await leave(g.endpoint) // the phone unsubscribed
      else console.error(JSON.stringify({ level: 'warn', path: 'push', status, message: (err as Error).message }))
    }
  }))
  return { sent }
}
