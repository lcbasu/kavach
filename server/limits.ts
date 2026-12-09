import { createHash } from 'node:crypto'
import { query } from './db.js'

// A public URL that calls paid AI services needs a ceiling. Each caller gets a
// daily allowance, and the whole app has a daily cap, so the worst case is a
// known, small bill. Callers are counted by a salted hash, never their raw IP.
// Worst case per day at Mumbai list prices, if every global ceiling is hit:
// listen 300 x 5-min stream URLs = 25 h of Transcribe = $15; score 20,000 Nova calls = $13;
// speak 3,000 Polly warnings = $7. About $35 a day at most; raise them as real use grows.
const LIMITS = {
  listen: { perCaller: Number(process.env.LIMIT_LISTEN_PER_CALLER ?? 40), global: Number(process.env.LIMIT_LISTEN_PER_DAY ?? 300) }, // 5-minute stream URLs
  demo: { perCaller: 10, global: Number(process.env.LIMIT_DEMO_PER_DAY ?? 400) },
  score: { perCaller: Number(process.env.LIMIT_SCORE_PER_CALLER ?? 600), global: Number(process.env.LIMIT_SCORE_PER_DAY ?? 20000) },
  check: { perCaller: 30, global: 3000 },
  speak: { perCaller: 120, global: Number(process.env.LIMIT_SPEAK_PER_DAY ?? 3000) },
  circle: { perCaller: 20, global: 5000 },
  alert: { perCaller: 30, global: 5000 },
} as const

export type Action = keyof typeof LIMITS

const salt = process.env.RATE_LIMIT_SALT ?? 'kavach'

export function callerBucket(ip: string): string {
  const day = new Date().toISOString().slice(0, 10)
  return createHash('sha256').update(`${salt}:${day}:${ip}`).digest('hex').slice(0, 24)
}

/** Count this call; return false when the caller or the app is over today's limit. */
export async function allow(action: Action, ip: string): Promise<{ ok: boolean; scope?: 'caller' | 'app' }> {
  const { rows } = await query<{ bucket: string; count: number }>(
    `insert into public.usage_counters (day, bucket, action, count)
       values (current_date, $1, $2, 1), (current_date, 'global', $2, 1)
     on conflict (day, bucket, action) do update set count = public.usage_counters.count + 1
     returning bucket, count`,
    [callerBucket(ip), action],
  )
  const caller = rows.find((r) => r.bucket !== 'global')?.count ?? 0
  const all = rows.find((r) => r.bucket === 'global')?.count ?? 0
  if (all > LIMITS[action].global) return { ok: false, scope: 'app' }
  if (caller > LIMITS[action].perCaller) return { ok: false, scope: 'caller' }
  return { ok: true }
}
