import { useEffect, useRef, useState } from 'react'
import type { Dict } from './i18n'

// The demo film streams as adaptive HLS from a CloudFront CDN (infra/film-cdn.yaml).
// VITE_FILM_BASE is the version folder, e.g. https://dxxxx.cloudfront.net/v1. Without it
// the button is not shown, so a fork works before it has its own CDN.
const BASE = (import.meta.env.VITE_FILM_BASE as string | undefined)?.replace(/\/$/, '')

type Player = { destroy(): void }

// MSE first (hls.js; Chrome, Edge, Firefox, Safari on Mac, iOS 17.1+ via ManagedMediaSource),
// native HLS only where MSE is missing (older iPhones), and the progressive MP4 if all else fails.
// Some Chromium builds answer "maybe" for native HLS and then cannot play it, so native is never tried first.
async function attach(video: HTMLVideoElement, base: string, onFatal: () => void): Promise<Player | null> {
  const src = `${base}/master.m3u8`
  const mp4 = () => { video.src = `${base}/film-1080p.mp4`; void video.play().catch(() => undefined) }
  const { default: Hls } = await import('hls.js/light') // loaded only when someone presses play
  if (Hls.isSupported()) {
    const hls = new Hls({ capLevelToPlayerSize: true, startLevel: -1, maxBufferLength: 20, maxMaxBufferLength: 30 }) // fetch ~30 s ahead, not the whole film
    hls.on(Hls.Events.ERROR, (_e, data) => {
      if (!data.fatal) return
      hls.destroy(); onFatal(); mp4()
    })
    hls.loadSource(src)
    hls.attachMedia(video)
    return hls
  }
  if (video.canPlayType('application/vnd.apple.mpegurl')) {
    video.addEventListener('error', () => { onFatal(); mp4() }, { once: true })
    video.src = src
    return null
  }
  mp4()
  return null
}

export function FilmButton({ t, className }: { t: Dict; className: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const player = useRef<Player | null>(null)
  const [failed, setFailed] = useState(false)

  const close = () => dialog.current?.close()
  const onClose = () => {
    video.current?.pause()
    player.current?.destroy()
    player.current = null
    video.current?.removeAttribute('src')
    video.current?.load()
  }
  const open = async () => {
    if (!BASE || !dialog.current || !video.current) return
    setFailed(false)
    dialog.current.showModal()
    try {
      player.current = await attach(video.current, BASE, () => { player.current = null })
      await video.current.play().catch(() => undefined) // autoplay with sound needs the click; the controls stay if it is refused
    } catch { setFailed(true) }
  }

  useEffect(() => () => player.current?.destroy(), [])
  if (!BASE) return null

  return (
    <>
      <button type="button" className={className} onClick={open}>{t.filmCta}</button>
      <dialog ref={dialog} className="film" aria-label={t.filmTitle} onClose={onClose}
        onClick={(e) => { if (e.target === dialog.current) close() }}>
        <div className="film-frame">
          <video ref={video} controls playsInline crossOrigin="anonymous" preload="none" poster={`${BASE}/poster.jpg`}
            onError={() => { if (video.current?.src.endsWith('.mp4')) setFailed(true) }}>
            <track kind="captions" src={`${BASE}/captions-en.vtt`} srcLang="en" label="English" default />
          </video>
          {failed && <p className="film-err" role="alert">{t.filmError}</p>}
          <button type="button" className="film-x" onClick={close} aria-label={t.filmClose}>×</button>
        </div>
      </dialog>
    </>
  )
}
