import type { Lang } from '../shared/langs'
import type { Pattern, RuleResult } from '../shared/rules'

export type Level = 'green' | 'amber' | 'red'
export interface Score { level: Level; risk: number; pattern: Pattern; hits: RuleResult['hits']; nova: { risk: number; signals: string[]; why_en: string; why_hi: string } | null }
export interface CheckResult { level: Level; risk: number; pattern: Pattern; signals: string[]; why_en: string; why_hi: string }
export interface CircleInfo { parentName: string; lang: Lang; guardians: { name: string; id: string }[]; events: { kind: 'red' | 'hung_up' | 'test'; pattern: Pattern; at: string }[]; me: string | null }

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function post<T>(path: string, data: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
  if (!res.ok) {
    const j = await res.json().catch(() => ({}))
    throw new ApiError(res.status, j.error ?? 'error', j.message ?? res.statusText)
  }
  return res.json() as Promise<T>
}

async function audio(data: unknown): Promise<Blob> {
  const res = await fetch('/api/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
  if (!res.ok) throw new ApiError(res.status, 'speak', 'speech failed')
  return res.blob()
}

export const api = {
  listenUrl: (hearing: 'mixed' | 'hi' | 'en', demo = false) => post<{ url: string }>('/listen-url', { hearing, demo }),
  score: (window: string) => post<Score & { limited?: boolean }>('/score', { window }),
  warning: (lang: Lang, pattern: Pattern, family?: string) => audio({ kind: 'warning', lang, pattern, family }),
  sayCheck: (lang: Lang, level: Level, why: string) => audio({ kind: 'check', lang, level, why }),
  check: (text: string, image?: { type: string; base64: string }) => post<CheckResult>('/check', { text: text || undefined, image }),
  pushKey: async () => (await (await fetch('/api/push/key')).json()).key as string | null,
  createCircle: (parentName: string, lang: Lang) => post<{ key: string }>('/circle', { parentName, lang }),
  circle: (key: string, endpoint?: string) => post<CircleInfo>('/circle/info', { key, endpoint }),
  join: (key: string, name: string, subscription: PushSubscriptionJSON) => post<{ parentName: string }>('/circle/join', { key, name, subscription }),
  leave: (endpoint: string) => post('/circle/leave', { endpoint }),
  alert: (key: string, kind: 'red' | 'hung_up' | 'test', pattern: Pattern = 'none', minutes = 0) => post<{ sent: number }>('/alert', { key, kind, pattern, minutes }),
}
