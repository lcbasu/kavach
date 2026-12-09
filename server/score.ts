import { scoreRules, type Pattern, type RuleResult } from '../shared/rules.js'
import { scoreCall, type Verdict } from './nova.js'

export type Level = 'green' | 'amber' | 'red'
export interface Score { level: Level; risk: number; pattern: Pattern; hits: RuleResult['hits']; nova: Pick<Verdict, 'risk' | 'signals' | 'why_en' | 'why_hi'> | null }

const rank = { green: 0, amber: 1, red: 2 } as const

/**
 * Rules and Nova, combined, so that two different checks have to agree before the screen turns red.
 * - Rules say red, Nova agrees (40+): red. Nova says it is clearly not a scam (under 40), e.g. family
 *   discussing a "digital arrest" story in the news: amber. Nova unavailable: the rules' red stands.
 * - Nova alone raises red only when very sure (85+) and the rules saw something too, or it names two
 *   concrete signals.
 */
export function combine(rules: RuleResult, nova: Verdict | null): Score {
  let level: Level = rules.level
  if (nova && level === 'red' && nova.risk < 40) level = 'amber'
  if (nova) {
    const novaLevel: Level =
      nova.risk >= 85 && (rules.risk >= 20 || nova.signals.length >= 2) ? 'red' : nova.risk >= 50 ? 'amber' : 'green'
    if (rank[novaLevel] > rank[level]) level = novaLevel
  }
  const pattern = rules.pattern !== 'none' ? rules.pattern : (nova?.pattern ?? 'none')
  const risk = Math.max(rules.risk, nova?.risk ?? 0)
  return { level, risk, pattern, hits: rules.hits, nova: nova && { risk: nova.risk, signals: nova.signals, why_en: nova.why_en, why_hi: nova.why_hi } }
}

export async function scoreWindow(window: string): Promise<Score> {
  const rules = scoreRules(window)
  let nova: Verdict | null = null
  try {
    nova = await scoreCall(window)
  } catch (err) {
    // The rules still work if the model is slow or down; the warning must never depend on one call.
    console.error(JSON.stringify({ level: 'warn', path: 'score', message: (err as Error).message }))
  }
  return combine(rules, nova)
}
