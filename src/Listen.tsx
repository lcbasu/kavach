import { useEffect, useRef, useState } from 'react'
import type { Dict, Lang } from './i18n'
import { fill } from './i18n'
import type { ListenState } from './listener'
import { Dot, Shield, Wave, clock } from './ui'

// The parent's screen. Three states, readable from across a room: green, amber, red.

export interface ListenProps {
  t: Dict
  lang: Lang
  state: ListenState
  parentName?: string
  family?: string // first family member's name, if the device is linked
  speaking: boolean
  demo?: boolean
  onStart: () => void
  onStop: () => void
  onHungUp: () => void
  onDismiss: () => void
}

export function ListenScreen({ t, lang, state, parentName, family, speaking, demo, onStart, onStop, onHungUp, onDismiss }: ListenProps) {
  const [now, setNow] = useState(Date.now())
  const live = state.status === 'live' || state.status === 'connecting'
  useEffect(() => {
    if (!live) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [live])

  const capRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    capRef.current?.scrollTo({ top: capRef.current.scrollHeight, behavior: 'smooth' })
  }, [state.lines])

  const level = live || state.status === 'ended' ? state.level : 'green'
  const who = parentName ? fill(t.lsFor, { name: parentName }) : t.lsAlone
  const hitWords = state.hits.map((h) => h.label[lang])

  return (
    <div className={`ls ls-${level} ${demo ? 'ls-demo' : ''}`} role="region" aria-live="assertive">
      <div className="ls-top">
        <span className="ls-brand"><Shield size={18} /> {t.brand}</span>
        <span className="ls-who">{who}</span>
        {live && <span className="ls-clock">{clock(now - state.startedAt)}</span>}
      </div>

      {level === 'red' ? (
        <div className="ls-body red">
          <h2 className="ls-stop">{t.lsRed}</h2>
          {speaking && <span className="ls-speaking"><Wave /> {t.lsSpeaking}</span>}
          <p className="ls-say">{t[`say_${state.pattern}` as keyof Dict] ?? t.say_none}</p>
          {hitWords.length > 0 && <ul className="ls-chips">{hitWords.slice(0, 4).map((w) => <li key={w}>{w}</li>)}</ul>}
          <p className="ls-family">{family ? fill(t.lsFamilyTold, { name: family }) : demo ? fill(t.lsFamilyTold, { name: lang === 'hi' ? 'अमित' : 'Amit' }) : t.lsNoFamily}</p>
          <div className="ls-actions">
            <button className="btn white" onClick={onHungUp}>{t.lsHungUp}</button>
            <button className="btn ghost" onClick={onDismiss}>{t.lsFalseAlarm}</button>
          </div>
        </div>
      ) : (
        <div className={`ls-body ${level}`}>
          {level === 'amber' ? (
            <>
              <span className="ls-state amber"><Dot level="amber" /> {t.lsAmber}</span>
              <h2 className="ls-amber-title">{t.lsAmberTitle}</h2>
              {hitWords.length > 0 && <ul className="ls-chips">{hitWords.slice(0, 4).map((w) => <li key={w}>{w}</li>)}</ul>}
            </>
          ) : (
            <>
              <div className="ls-shield"><Shield size={live ? 64 : 80} /></div>
              <span className="ls-state green">
                <Dot level="green" /> {state.status === 'connecting' ? t.lsConnecting : live ? t.lsGreen : t.lsReady}
              </span>
              {!live && !demo && <p className="ls-hint">{t.lsReadyHint}</p>}
            </>
          )}

          {(live || state.lines.length > 0) && (
            <div className="ls-caps" ref={capRef} aria-label={t.lsSaid}>
              {state.lines.length === 0 && <p className="ls-empty">{t.lsNothingYet}</p>}
              {state.lines.slice(-8).map((l) => (
                <p key={l.id} className={l.final ? '' : 'partial'}>{l.text}</p>
              ))}
            </div>
          )}

          {state.error === 'mic' && <p className="ls-err">{t.lsMicDenied}</p>}
          {state.error === 'limit' && <p className="ls-err">{t.errLimit}</p>}
          {state.error === 'dropped' && <p className="ls-err">{t.lsDropped}</p>}
          {state.error === 'generic' && <p className="ls-err">{t.errGeneric}</p>}

          {!demo && (
            <div className="ls-actions">
              {live ? (
                <button className="btn ghost" onClick={onStop}>{t.lsStop}</button>
              ) : (
                <button className="btn gold big" onClick={onStart}>{t.lsStart}</button>
              )}
              {live && <p className="ls-note">{t.lsWakeNote}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Plays the spoken warning twice, loud, and reports while it is speaking. */
// An empty WAV: playing it inside a click unlocks the element, so a warning that arrives
// seconds later can still play on Safari and on phones.
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

/** Unlocks an audio element during a click, for sound that starts later. */
export function unlockAudio(el: HTMLAudioElement) {
  const src = el.src
  el.muted = true
  el.src = SILENT
  void el.play().catch(() => {}).finally(() => {
    el.pause()
    el.muted = false
    if (src) el.src = src
  })
}

export function useWarningVoice() {
  const [speaking, setSpeaking] = useState(false)
  // One element for every warning, unlocked by the click that started listening.
  const el = useRef<HTMLAudioElement | null>(null)
  const url = useRef<string | null>(null)
  const audio = () => (el.current ??= new Audio())
  const unlock = () => unlockAudio(audio())
  const play = async (blob: Promise<Blob>) => {
    try {
      const a = audio()
      const next = URL.createObjectURL(await blob)
      a.pause()
      if (url.current) URL.revokeObjectURL(url.current)
      url.current = next
      a.src = next
      a.muted = false
      a.volume = 1
      setSpeaking(true)
      let left = 2
      a.onended = () => {
        if (--left > 0 && a.src === next) setTimeout(() => void a.play().catch(() => setSpeaking(false)), 700)
        else setSpeaking(false)
      }
      await a.play()
    } catch {
      setSpeaking(false)
    }
  }
  const stop = () => {
    el.current?.pause()
    if (el.current) el.current.onended = null
    setSpeaking(false)
  }
  return { speaking, play, stop, unlock }
}
