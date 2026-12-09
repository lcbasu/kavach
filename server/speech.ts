import { DICTS } from '../shared/locales/index.js'
import type { Lang } from '../shared/langs.js'
import type { Pattern } from '../shared/rules.js'

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? '')
const tidy = (s: string, max: number) => s.replace(/[<>{}\[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, max)

/** The live warning: fixed words only, so nothing a caller says can change what Kavach tells the parent. */
export function warningText(lang: Lang, pattern: Pattern, family?: string): string {
  const d = DICTS[lang]
  const parts = [d.sayStop, d[`say_${pattern}` as keyof typeof d] ?? d.say_none]
  if (family) parts.push(fill(d.sayFamily, { family: tidy(family, 40) }))
  return parts.join(' ')
}

/** A message check: a fixed opening, then Nova's one-line reason. */
export function checkText(lang: Lang, level: 'red' | 'amber' | 'green', why: string): string {
  const d = DICTS[lang]
  if (level === 'green') return d.sayCheckSafe
  return `${level === 'red' ? d.sayCheckScam : d.sayCheckMaybe} ${tidy(why, 240)}`
}
