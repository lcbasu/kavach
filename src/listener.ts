import { useCallback, useEffect, useRef, useState } from 'react'
import { decodeTo16k, micSource, pcmSource, type Source } from './audio'
import { openStream, type Segment, type Stream } from './transcribe'
import { api, type Level, type Score } from './api'
import { scoreRules, type Hit, type Pattern } from '../shared/rules'

// One live listening session: audio → Transcribe → captions → score → warning.
// Used for a real call (microphone), the home-page demo and a recording someone picks.

export interface Line { id: string; text: string; final: boolean; at: number }
export type Status = 'idle' | 'connecting' | 'live' | 'ended' | 'error'

export interface ListenState {
  status: Status
  level: Level
  pattern: Pattern
  hits: Hit[]
  lines: Line[]
  startedAt: number
  error: string | null
  why: { en: string; hi: string } | null
}

const WINDOW_MS = 90_000
const MAX_SESSION_MS = 30 * 60_000
const SCORE_EVERY_MS = 4_000
const rank = { green: 0, amber: 1, red: 2 } as const
const higher = (a: Level, b: Level) => (rank[b] > rank[a] ? b : a)

const initial: ListenState = { status: 'idle', level: 'green', pattern: 'none', hits: [], lines: [], startedAt: 0, error: null, why: null }

export type SourceSpec =
  | { kind: 'mic' }
  | { kind: 'file'; data: ArrayBuffer; speed?: number; demo?: boolean; onDecoded?: (seconds: number) => void }

export function useListener(opts: { onRed?: (s: ListenState) => void; onEnd?: (s: ListenState) => void } = {}) {
  const [state, setState] = useState<ListenState>(initial)
  const ref = useRef(state)
  ref.current = state
  const cb = useRef(opts)
  cb.current = opts
  // Captions also live in a ref, so scoring reads the newest line in the same tick it arrives.
  const live = useRef<{ source?: Source; stream?: Stream; stopping?: boolean; ignoreBefore: number; lastScore: number; scoring: boolean; pending: boolean; timer?: number; gen: number; lines: Line[] }>({
    ignoreBefore: 0, lastScore: 0, scoring: false, pending: false, gen: 0, lines: [],
  })

  const update = (patch: Partial<ListenState> | ((s: ListenState) => Partial<ListenState>)) => {
    setState((s) => {
      const next = { ...s, ...(typeof patch === 'function' ? patch(s) : patch) }
      if (s.level !== 'red' && next.level === 'red') queueMicrotask(() => cb.current.onRed?.(next))
      return next
    })
  }

  const windowText = () => {
    const now = Date.now()
    const from = Math.max(now - WINDOW_MS, live.current.ignoreBefore)
    return live.current.lines.filter((l) => l.final && l.at >= from).map((l) => l.text).join(' ')
  }

  const applyScore = (s: Pick<Score, 'level' | 'pattern' | 'hits'> & { nova?: Score['nova'] }) =>
    update((cur) => {
      const level = higher(cur.level, s.level)
      const hits = [...cur.hits]
      for (const h of s.hits) if (!hits.some((x) => x.id === h.id)) hits.push(h)
      const why = s.nova && rank[s.level] >= 1 ? { en: s.nova.why_en, hi: s.nova.why_hi } : cur.why
      return { level, pattern: cur.pattern === 'none' || rank[s.level] > rank[cur.level] ? s.pattern : cur.pattern, hits, why }
    })

  // Server scoring (rules + Nova), at most every few seconds. If the server can't be reached,
  // the same rules run here, so a dead network never silences a red warning.
  const score = async () => {
    const L = live.current
    if (L.scoring) {
      L.pending = true
      return
    }
    const text = windowText()
    if (!text) return
    L.scoring = true
    L.lastScore = Date.now()
    const gen = L.gen
    try {
      const s = await api.score(text)
      if (gen === L.gen) applyScore(s)
    } catch {
      if (gen === L.gen) applyScore(scoreRules(text))
    } finally {
      L.scoring = false
      if (L.pending) {
        L.pending = false
        window.clearTimeout(L.timer)
        L.timer = window.setTimeout(score, Math.max(0, SCORE_EVERY_MS - (Date.now() - L.lastScore)))
      }
    }
  }

  const onSegment = (seg: Segment) => {
    const lines = live.current.lines.filter((l) => l.id !== seg.id)
    lines.push({ id: seg.id, text: seg.text, final: seg.final, at: Date.now() })
    live.current.lines = lines.slice(-60)
    update({ lines: live.current.lines })
    if (!seg.final) return
    // Instant local rules: amber shows at once; red waits the second or two for Nova to agree.
    const local = scoreRules(windowText())
    if (local.level !== 'green') applyScore({ ...local, level: 'amber' })
    const L = live.current
    if (Date.now() - L.lastScore >= SCORE_EVERY_MS) void score()
    else L.pending = true
    if (!L.scoring && L.pending) {
      window.clearTimeout(L.timer)
      L.timer = window.setTimeout(() => { live.current.pending = false; void score() }, SCORE_EVERY_MS - (Date.now() - L.lastScore))
    }
  }

  const teardown = () => {
    const L = live.current
    L.gen++
    window.clearTimeout(L.timer)
    L.source?.stop()
    L.stream?.close()
    L.source = undefined
    L.stream = undefined
  }

  const connect = async (demo: boolean): Promise<Stream> => {
    const { url } = await api.listenUrl('mixed', demo)
    return new Promise((resolve, reject) => {
      let opened = false
      const s = openStream(url, {
        open: () => {
          opened = true
          resolve(s)
        },
        segment: onSegment,
        error: (m) => (opened ? update({ error: m }) : reject(new Error(m))),
        close: (clean) => {
          if (!opened) return reject(new Error('closed'))
          if (live.current.stopping || clean) {
            const st = ref.current
            update({ status: 'ended' })
            cb.current.onEnd?.({ ...st, status: 'ended' })
            return
          }
          // The network blinked. Reconnect with a fresh URL and keep the captions.
          void reconnect(demo)
        },
      })
    })
  }

  const reconnect = async (demo: boolean) => {
    const L = live.current
    for (let attempt = 0; attempt < 3 && !L.stopping; attempt++) {
      try {
        L.stream = await connect(demo)
        update({ error: null })
        return
      } catch {
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)))
      }
    }
    update({ status: 'error', error: 'dropped' })
  }

  const start = useCallback(async (spec: SourceSpec) => {
    teardown()
    const L = live.current
    L.stopping = false
    L.ignoreBefore = 0
    L.lastScore = 0
    L.lines = []
    setState({ ...initial, status: 'connecting', startedAt: Date.now() })
    try {
      const demo = spec.kind === 'file' && !!spec.demo
      let pcm: Int16Array | null = null
      if (spec.kind === 'file') {
        pcm = await decodeTo16k(spec.data)
        spec.onDecoded?.(pcm.length / 16000)
      }
      const stream = await connect(demo)
      L.stream = stream
      const send = (f: ArrayBuffer) => live.current.stream?.send(f)
      if (spec.kind === 'mic') L.source = await micSource(send)
      else
        L.source = pcmSource(pcm!, send, {
          speed: spec.speed ?? 1,
          // Let the last words come back before closing.
          onEnd: () => { live.current.stopping = true; window.setTimeout(() => live.current.stream?.end(), 1500) },
        })
      update({ status: 'live', startedAt: Date.now() })
      L.timer = window.setTimeout(() => stop(), MAX_SESSION_MS)
    } catch (err) {
      teardown()
      const name = (err as Error).name
      const status = (err as { status?: number }).status
      update({ status: 'error', error: name === 'NotAllowedError' || name === 'SecurityError' ? 'mic' : status === 429 ? 'limit' : 'generic' })
    }
  }, [])

  const stop = useCallback(() => {
    live.current.stopping = true
    live.current.stream?.end()
    window.setTimeout(teardown, 1200)
    update({ status: 'ended' })
  }, [])

  /** "It was a real call": back to green, and the words said so far no longer count. */
  const dismiss = useCallback(() => {
    live.current.ignoreBefore = Date.now()
    update({ level: 'green', pattern: 'none', hits: [], why: null })
  }, [])

  const reset = useCallback(() => {
    teardown()
    live.current.lines = []
    setState(initial)
  }, [])

  useEffect(() => () => teardown(), [])

  return { state, start, stop, dismiss, reset }
}
