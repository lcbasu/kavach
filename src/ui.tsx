import type { Level } from './api'

// Small shared pieces: the shield mark, the bell, the sound wave.

export function Shield({ size = 22, title }: { size?: number; title?: string }) {
  return (
    <svg className="mark" width={size} height={size * 1.1} viewBox="0 0 40 44" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d="M20 2 37 8v13c0 10.5-7.2 18.6-17 21C10.2 39.6 3 31.5 3 21V8z" fill="currentColor" />
      <path d="M13 22c0-3.9 3.1-7 7-7s7 3.1 7 7M9 22c0-6.1 4.9-11 11-11s11 4.9 11 11" fill="none" stroke="var(--mark-ink, #0E1328)" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="20" cy="22" r="2.6" fill="var(--mark-ink, #0E1328)" />
    </svg>
  )
}

export function Wave() {
  return (
    <span className="wave" aria-hidden>
      <i /><i /><i /><i />
    </span>
  )
}

export function Dot({ level }: { level: Level }) {
  return <span className={`dot ${level}`} aria-hidden />
}

export const minutesSince = (t: number) => Math.max(0, (Date.now() - t) / 60000)
export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
