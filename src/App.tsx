import { useEffect, useMemo, useRef, useState } from 'react'
import { FilmButton } from './Film'
import './App.css'
import { T, fill, type Dict, type Lang } from './i18n'
import { api, ApiError, type CheckResult, type CircleInfo } from './api'
import { useListener, type ListenState } from './listener'
import { ListenScreen, unlockAudio, useWarningVoice } from './Listen'
import { currentSubscription, device, pushSupport, subscribe, useDevice } from './store'
import { Dot, Shield, minutesSince } from './ui'

type Route = { name: 'home' } | { name: 'protect' } | { name: 'family' } | { name: 'listen' } | { name: 'check' } | { name: 'join'; key: string }

function parseRoute(): Route {
  const h = location.hash.replace(/^#/, '')
  const join = h.match(/^join\/([A-Za-z0-9_-]{22})$/)
  if (join) return { name: 'join', key: join[1] }
  if (h === 'protect' || h === 'family' || h === 'listen' || h === 'check') return { name: h }
  return { name: 'home' }
}
const go = (hash: string) => { location.hash = hash }

const initialLang = (): Lang => {
  try {
    const saved = localStorage.getItem('kavach.lang')
    if (saved === 'en' || saved === 'hi') return saved
  } catch { /* ignore */ }
  return navigator.language.startsWith('hi') ? 'hi' : 'en'
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseRoute)
  const [lang, setLang] = useState<Lang>(initialLang)
  const t = T[lang]
  const dev = useDevice()

  useEffect(() => {
    const on = () => { setRoute(parseRoute()); window.scrollTo({ top: 0 }) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = lang === 'hi' ? 'कवच · ठगी वाली कॉल को बीच में रोकें' : 'Kavach · stop the scam call while it is happening'
    try { localStorage.setItem('kavach.lang', lang) } catch { /* ignore */ }
  }, [lang])

  const fullBleed = route.name === 'listen'
  return (
    <div className={`app ${fullBleed ? 'app-listen' : ''}`}>
      <header className={`nav ${route.name === 'home' ? 'over' : ''}`}>
        <a className="brand" href="#" aria-label={t.brand}><Shield size={24} /> <span>{t.brand}</span></a>
        <nav className="links">
          {!fullBleed && <a href="#how" onClick={(e) => { if (route.name === 'home') { e.preventDefault(); document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' }) } else { e.preventDefault(); go(''); setTimeout(() => document.getElementById('how')?.scrollIntoView(), 50) } }}>{t.navHow}</a>}
          {!fullBleed && <a href="#check">{t.navCheck}</a>}
          {dev.key && dev.role === 'family' && !fullBleed && <a href="#family">{t.navFamily}</a>}
          {dev.key && dev.role === 'listener' && !fullBleed && <a className="pill" href="#listen">{t.navListen}</a>}
        </nav>
        <div className="nav-right">
          <div className="langs" role="group" aria-label="Language">
            <button aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
            <button aria-pressed={lang === 'hi'} onClick={() => setLang('hi')} lang="hi">हिन्दी</button>
          </div>
          {!fullBleed && !dev.key && <a className="btn nav-cta" href="#protect">{t.ctaProtect}</a>}
        </div>
      </header>

      {route.name === 'home' && <Home t={t} lang={lang} />}
      {route.name === 'protect' && <Protect t={t} lang={lang} />}
      {route.name === 'family' && <Family t={t} lang={lang} />}
      {route.name === 'join' && <Join t={t} lang={lang} k={route.key} />}
      {route.name === 'listen' && <ListenPage t={t} lang={lang} />}
      {route.name === 'check' && <Check t={t} lang={lang} />}

      {!fullBleed && (
        <footer className="foot">
          <p><Shield size={16} /> <span>{t.footer}</span></p>
          <a href="https://github.com/lcbasu/kavach">{t.footerOpen}</a>
        </footer>
      )}
    </div>
  )
}

// ---- Home -------------------------------------------------------------------

function Home({ t, lang }: { t: Dict; lang: Lang }) {
  const papa = lang === 'hi' ? 'पापा' : 'Papa'
  const scrollTo = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <h1>{t.heroTitle1} {t.heroTitle2}</h1>
          <p className="lede">{t.heroLede}</p>
          <div className="ctas">
            <a className="btn white" href="#demo" onClick={scrollTo('demo')}><Play /> {t.ctaDemo}</a>
            <a className="btn glass" href="#protect">{t.ctaProtect}</a>
            <FilmButton t={t} className="btn link-light" />
          </div>
        </div>
        <div className="hero-stage" aria-hidden>
          <div className="phone hero-phone"><HeroPhone t={t} lang={lang} /></div>
          <div className="float cap">
            <div className="fh"><b>{t.capLabel}</b> · {lang === 'hi' ? 'हिंदी' : 'Hindi'} · 0:47</div>
            <p lang="hi">अब से आप <mark>डिजिटल अरेस्ट</mark> में हैं। <mark>किसी को कुछ मत बताइए।</mark></p>
            <div className="risk"><span className="rbar"><i style={{ width: '92%' }} /></span><small>{t.capRisk} 92</small></div>
          </div>
          <div className="float push">
            <span className="pic"><Shield size={16} /></span>
            <div><b>{fill(t.pushRedTitle, { name: papa }).replace(/ right now| अभी/, '')}</b><p>{t.heroPushBody}</p></div>
          </div>
        </div>
      </section>

      <section className="wrap proof">
        {([[t.proof1, t.proof1d], [t.proof2, t.proof2d], [t.proof3, t.proof3d], [t.proof4, t.proof4d]] as const).map(([n, d]) => (
          <div key={d}><b>{n}</b><span>{d}</span></div>
        ))}
      </section>

      <section className="wrap sec">
        <h2>{t.statTitle}</h2>
        <p className="sub">{t.statSub}</p>
        <div className="nums">
          <div><b>{t.stat1.replace('crore', 'cr').replace('करोड़', 'करोड़')}</b><span>{t.stat1d}<sup> 1</sup></span></div>
          <div><b>{t.stat2.replace('crore', 'cr')}</b><span>{t.stat2d}<sup> 2</sup></span></div>
          <div><b>{t.stat3}</b><span>{t.stat3d}</span></div>
        </div>
        <p className="srcs">
          1 <a href="https://moneylife.in/article/fraud-alert-why-seniors-are-in-the-crosshairs/80241.html">Moneylife</a> ·
          2 <a href="https://www.businesstoday.in/bt-tv/whats-hot/video/digital-arrest-scam-elderly-delhi-couple-loses-rs-14-crore-in-shocking-cyber-fraud-case-510708-2026-01-13">Business Today</a>
        </p>
      </section>

      <Demo t={t} lang={lang} />

      <section className="wrap sec" id="how">
        <h2>{t.howTitle}</h2>
        <div className="steps">
          <article className="step">
            <div className="vis blue"><div className="mini"><div className="ms blue"><b>{t.brand}</b><span>{fill(t.famShare, { name: papa })}</span></div></div></div>
            <div className="txt"><h3>1. {t.how1}</h3><p>{t.how1d}</p></div>
          </article>
          <article className="step">
            <div className="vis photo" style={{ backgroundImage: 'url(/photos/tablet.webp)' }} />
            <div className="txt"><h3>2. {t.how2}</h3><p>{t.how2d}</p></div>
          </article>
          <article className="step">
            <div className="vis rose"><div className="mini"><div className="ms red"><b>{t.lsRed}</b><span>{t.lsSpeaking}…</span></div></div></div>
            <div className="txt"><h3>3. {t.how4}</h3><p>{t.how4d}</p></div>
          </article>
        </div>
        <p className="how3"><b>{t.how3}.</b> {t.how3d}</p>
      </section>

      <section className="wrap sec split checkband">
        <div>
          <h2>{t.checkTitle}</h2>
          <p className="sub">{t.checkBody}</p>
          <a className="btn ink" href="#check">{t.checkCta}</a>
        </div>
        <div className="msg-sample" aria-hidden>
          <div className="bubble">{t.ckPastePh}</div>
          <div className="verdict"><Dot level="red" /> <b>{t.ckScam}</b></div>
        </div>
      </section>

      <section className="privacy">
        <div className="wrap split">
          <div className="pphoto" style={{ backgroundImage: 'url(/photos/smile.webp)' }} role="img" aria-label="" />
          <div>
            <h2>{t.privacyTitle}</h2>
            <ul className="priv">
              <li>{t.privacy1}</li>
              <li>{t.privacy2}</li>
              <li>{t.privacy3}</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="wrap stack">
        <span>{t.stackLabel}</span><b>Amazon Transcribe</b><b>Amazon Bedrock · Nova</b><b>Amazon Polly</b><b>AWS Amplify</b>
        <a href="https://github.com/lcbasu/kavach">Apache 2.0 · {t.footerOpen}</a>
      </section>
    </main>
  )
}

const Play = () => <svg width="9" height="10" viewBox="0 0 8 9" aria-hidden><path d="M0 0l8 4.5L0 9z" fill="currentColor" /></svg>

/** The hero picture: the red warning, as Papa would see it. Static; the demo below is the live one. */
function HeroPhone({ t, lang }: { t: Dict; lang: Lang }) {
  const state: ListenState = {
    status: 'ended', level: 'red', pattern: 'digital_arrest', startedAt: Date.now(), error: null, why: null, lines: [],
    hits: [
      { id: 'a', severity: 'amber', pattern: 'digital_arrest', label: { en: 'Claims to be police', hi: 'ख़ुद को पुलिस बताया' } },
      { id: 'b', severity: 'red', pattern: 'digital_arrest', label: { en: '“Tell no one”', hi: '“किसी को न बताएँ”' } },
      { id: 'c', severity: 'red', pattern: 'digital_arrest', label: { en: 'Safe account', hi: 'सेफ अकाउंट' } },
    ],
  }
  return <ListenScreen t={t} lang={lang} state={state} parentName={lang === 'hi' ? 'पापा' : 'Papa'} family={lang === 'hi' ? 'अमित' : 'Amit'} speaking demo onStart={() => {}} onStop={() => {}} onHungUp={() => {}} onDismiss={() => {}} />
}

function Demo({ t, lang }: { t: Dict; lang: Lang }) {
  const voice = useWarningVoice()
  const audio = useRef<HTMLAudioElement | null>(null)
  const { state, start, reset } = useListener({
    onRed: (s) => {
      audio.current && (audio.current.volume = 0.25) // the scammer fades so Kavach is heard
      void voice.play(api.warning(lang, s.pattern, lang === 'hi' ? 'अमित' : 'Amit'))
    },
    onEnd: () => { audio.current?.pause() },
  })
  const [busy, setBusy] = useState(false)
  const playing = state.status === 'live' || state.status === 'connecting'

  const play = async () => {
    setBusy(true)
    voice.stop()
    // Unlock both speakers inside the click; the call starts after decoding, the warning later still.
    voice.unlock()
    const a = new Audio('/demo/scam-call-hi.mp3')
    unlockAudio(a)
    audio.current = a
    try {
      const data = await (await fetch('/demo/scam-call-hi.mp3')).arrayBuffer()
      await start({
        kind: 'file', data, demo: true,
        // Start the speaker and the stream together, so captions follow the voice.
        onDecoded: () => { a.muted = false; if (!a.src.endsWith('/demo/scam-call-hi.mp3')) a.src = '/demo/scam-call-hi.mp3'; void a.play().catch(() => {}) },
      })
    } finally {
      setBusy(false)
    }
  }
  const stop = () => { audio.current?.pause(); voice.stop(); reset() }

  return (
    <section className="demo" id="demo">
      <div className="wrap split">
        <div className="demo-copy">
          <h2>{t.demoTitle}</h2>
          <p className="sub">{t.demoBody}</p>
          {playing ? (
            <button className="btn glass" onClick={stop}>{t.demoStop}</button>
          ) : (
            <button className="btn white" onClick={play} disabled={busy}><Play /> {t.demoPlay}</button>
          )}
          <p className="note">{t.demoNote}</p>
        </div>
        <div className="phone">
          <ListenScreen t={t} lang={lang} state={state} parentName={lang === 'hi' ? 'पापा' : 'Papa'} speaking={voice.speaking} demo
            onStart={play} onStop={stop} onHungUp={stop} onDismiss={stop} />
        </div>
      </div>
    </section>
  )
}

// ---- Listen (the parent's device) ----------------------------------------------

function ListenPage({ t, lang }: { t: Dict; lang: Lang }) {
  const dev = useDevice()
  const [info, setInfo] = useState<CircleInfo | null>(null)
  const voice = useWarningVoice()
  const speakLang = dev.lang ?? lang
  const family = info?.guardians[0]?.name
  const wake = useRef<WakeLockSentinel | null>(null)

  useEffect(() => {
    if (dev.key) api.circle(dev.key).then(setInfo).catch(() => setInfo(null))
  }, [dev.key])

  const { state, start, stop, dismiss, reset } = useListener({
    onRed: (s) => {
      navigator.vibrate?.([400, 200, 400, 200, 400])
      void voice.play(api.warning(speakLang, s.pattern, family))
      if (dev.key) void api.alert(dev.key, 'red', s.pattern, minutesSince(s.startedAt)).catch(() => {})
    },
    onEnd: () => { void wake.current?.release(); wake.current = null },
  })

  const begin = async () => {
    voice.unlock()
    try { wake.current = await navigator.wakeLock?.request('screen') } catch { /* not supported: the note asks to keep the screen on */ }
    await start({ kind: 'mic' })
  }
  const hungUp = () => {
    voice.stop()
    if (dev.key) void api.alert(dev.key, 'hung_up', state.pattern, minutesSince(state.startedAt)).catch(() => {})
    stop()
    setTimeout(reset, 400)
  }

  return (
    <main className="listen-page">
      <ListenScreen t={t} lang={lang} state={state} parentName={info?.parentName ?? dev.parentName} family={family} speaking={voice.speaking}
        onStart={begin} onStop={() => { stop(); setTimeout(reset, 400) }} onHungUp={hungUp} onDismiss={() => { voice.stop(); dismiss() }} />
    </main>
  )
}

// ---- Protect + family -----------------------------------------------------------

function errText(t: Dict, e: unknown) {
  if (e instanceof ApiError && e.status === 429) return t.errLimit
  if ((e as Error)?.message === 'denied') return t.errPushDenied
  return t.errGeneric
}

async function enableAlerts(key: string, name: string) {
  const pk = await api.pushKey()
  if (!pk) throw new Error('no_push')
  const sub = await subscribe(pk)
  await api.join(key, name, sub.toJSON())
}

function Protect({ t, lang }: { t: Dict; lang: Lang }) {
  const [parent, setParent] = useState('')
  const [you, setYou] = useState('')
  const [plang, setPlang] = useState<Lang>(lang === 'en' ? 'hi' : lang)
  const support = useMemo(pushSupport, [])
  const [alerts, setAlerts] = useState(support === 'ok')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      const parentName = parent.trim() || t.protNamePh
      const familyName = you.trim() || t.protYouPh
      const { key } = await api.createCircle(parentName, plang)
      device.set({ key, role: 'family', parentName, familyName, lang: plang })
      if (alerts) await enableAlerts(key, familyName).catch((e2) => setErr(errText(t, e2)))
      go('family')
    } catch (e2) {
      setErr(errText(t, e2))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page narrow">
      <form className="card form" onSubmit={submit}>
        <h1>{t.protTitle}</h1>
        <label><span>{t.protName}</span><input value={parent} onChange={(e) => setParent(e.target.value)} placeholder={t.protNamePh} maxLength={40} /></label>
        <label><span>{t.protLang}</span>
          <select value={plang} onChange={(e) => setPlang(e.target.value as Lang)}>
            <option value="hi">हिन्दी</option>
            <option value="en">English</option>
          </select>
        </label>
        <label><span>{t.protYou}</span><input value={you} onChange={(e) => setYou(e.target.value)} placeholder={t.protYouPh} maxLength={40} /></label>
        {support === 'ok' ? (
          <label className="toggle"><span>{t.protAlerts}</span><input type="checkbox" checked={alerts} onChange={(e) => setAlerts(e.target.checked)} /></label>
        ) : (
          <p className="warn-note">{t.errPushUnsupported}</p>
        )}
        <p className="small">{t.protNote}</p>
        {err && <p className="err">{err}</p>}
        <button className="btn dark big" disabled={busy}>{busy ? t.protCreating : t.protCreate}</button>
      </form>
    </main>
  )
}

function Family({ t, lang }: { t: Dict; lang: Lang }) {
  const dev = useDevice()
  const [info, setInfo] = useState<CircleInfo | null>(null)
  const [endpoint, setEndpoint] = useState<string | undefined>()
  const [copied, setCopied] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    if (!dev.key) return
    const sub = await currentSubscription().catch(() => null)
    setEndpoint(sub?.endpoint)
    setInfo(await api.circle(dev.key, sub?.endpoint).catch(() => null))
  }
  useEffect(() => { void load() }, [dev.key])

  if (!dev.key) {
    return (
      <main className="page narrow"><div className="card"><h1>{t.protTitle}</h1><a className="btn dark" href="#protect">{t.ctaProtect}</a></div></main>
    )
  }
  const name = info?.parentName ?? dev.parentName ?? ''
  const link = `${location.origin}/#join/${dev.key}`
  const subscribed = !!info?.me && info.guardians.some((g) => g.id === info.me)

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* the link is shown */ }
  }
  const act = async (f: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    setMsg(null)
    try { await f(); if (done) setMsg(done); await load() } catch (e) { setMsg(errText(t, e)) } finally { setBusy(false) }
  }

  return (
    <main className="page">
      <div className="fam">
        <section className="card share">
          <p className="kicker dark"><Shield size={16} /> {t.brand}</p>
          <h1>{fill(t.famTitle, { name })}</h1>
          <h2>{fill(t.famShare, { name })}</h2>
          <p className="small">{fill(t.famShareHelp, { name })}</p>
          <code className="link">{link}</code>
          <div className="row">
            <a className="btn gold" href={`https://wa.me/?text=${encodeURIComponent(fill(T[info?.lang ?? lang].famWhatsAppText, { link }))}`} target="_blank" rel="noreferrer">{t.famWhatsApp}</a>
            <button className="btn line" onClick={copy}>{copied ? t.famCopied : t.famCopy}</button>
            <button className="btn line" onClick={() => { device.set({ role: 'listener' }); go('listen') }}>{t.famOpenHere}</button>
          </div>
        </section>

        <section className="card">
          <h2>{t.famPeople}</h2>
          <ul className="people">
            {info?.guardians.map((g) => <li key={g.id}><Shield size={16} /> {g.name}{g.id === info.me && <em> · {t.famYou}</em>}</li>)}
          </ul>
          <p className="small">{t.famAddOther}</p>
          <div className="row">
            {subscribed ? (
              <>
                <button className="btn line" disabled={busy} onClick={() => act(() => api.alert(dev.key!, 'test'), t.famTestSent)}>{t.famTest}</button>
                <button className="btn text" disabled={busy} onClick={() => act(async () => { if (endpoint) await api.leave(endpoint) })}>{t.famLeave}</button>
              </>
            ) : pushSupport() === 'ok' ? (
              <button className="btn dark" disabled={busy} onClick={() => act(() => enableAlerts(dev.key!, dev.familyName || t.protYouPh))}>{t.protAlerts}</button>
            ) : (
              <p className="warn-note">{t.errPushUnsupported}</p>
            )}
          </div>
          {msg && <p className="small strong">{msg}</p>}
        </section>

        <section className="card">
          <h2>{t.famEvents}</h2>
          {!info?.events.length ? <p className="small">{t.famNoEvents}</p> : (
            <ul className="events">
              {info.events.map((e) => (
                <li key={e.at + e.kind}>
                  <Dot level={e.kind === 'red' ? 'red' : e.kind === 'hung_up' ? 'green' : 'amber'} />
                  <span>{e.kind === 'red' ? fill(t.evRed, { script: t[`pat_${e.pattern}` as keyof Dict] ?? t.pat_none }) : e.kind === 'hung_up' ? t.evHung : t.evTest}</span>
                  <time>{new Date(e.at).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</time>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}

function Join({ t, k }: { t: Dict; lang: Lang; k: string }) {
  const [info, setInfo] = useState<CircleInfo | null | 'bad'>(null)
  const [mode, setMode] = useState<'ask' | 'family'>('ask')
  const [you, setYou] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    api.circle(k).then(setInfo).catch(() => setInfo('bad'))
    // The key has been read; take it out of the address bar and history.
    history.replaceState(null, '', location.pathname + '#join')
  }, [k])

  if (info === 'bad') return <main className="page narrow"><div className="card"><p className="err">{t.joinBad}</p></div></main>
  if (!info) return <main className="page narrow"><div className="card"><p className="small">…</p></div></main>
  const name = info.parentName

  const listen = () => { device.set({ key: k, role: 'listener', parentName: name, lang: info.lang }); go('listen') }
  const family = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    try {
      const me = you.trim() || t.protYouPh
      await enableAlerts(k, me)
      device.set({ key: k, role: 'family', parentName: name, familyName: me, lang: info.lang })
      go('family')
    } catch (e2) {
      setErr(errText(t, e2))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="page narrow">
      <div className="card">
        <p className="kicker dark"><Shield size={16} /> {fill(t.joinTitle, { name })}</p>
        <h1>{t.joinQ}</h1>
        {mode === 'ask' ? (
          <div className="choices">
            <button className="choice" onClick={listen}><b>{fill(t.joinListen, { name })}</b><span>{t.joinListenSub}</span></button>
            <button className="choice" onClick={() => setMode('family')}><b>{t.joinFamily}</b><span>{fill(t.joinFamilySub, { name })}</span></button>
          </div>
        ) : (
          <form className="form" onSubmit={family}>
            <label><span>{t.protYou}</span><input value={you} onChange={(e) => setYou(e.target.value)} placeholder={t.protYouPh} maxLength={40} autoFocus /></label>
            {pushSupport() !== 'ok' && <p className="warn-note">{t.errPushUnsupported}</p>}
            {err && <p className="err">{err}</p>}
            <button className="btn dark big" disabled={busy || pushSupport() !== 'ok'}>{t.protAlerts}</button>
          </form>
        )}
      </div>
    </main>
  )
}

// ---- Check a message ------------------------------------------------------------

async function shrinkImage(file: File): Promise<{ type: string; base64: string }> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  const url = c.toDataURL('image/jpeg', 0.85)
  return { type: 'image/jpeg', base64: url.slice(url.indexOf(',') + 1) }
}

function Check({ t, lang }: { t: Dict; lang: Lang }) {
  const [text, setText] = useState('')
  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  const [result, setResult] = useState<CheckResult | null>(null)
  const [busy, setBusy] = useState<'reading' | 'hearing' | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const voice = useWarningVoice()
  const heard = useRef<((s: ListenState) => void) | null>(null)
  const rec = useListener({ onEnd: (s) => heard.current?.(s) })

  const run = async (words: string, img?: { file: File }) => {
    voice.unlock()
    setBusy('reading')
    setErr(null)
    try {
      const r = await api.check(words, img ? await shrinkImage(img.file) : undefined)
      setResult(r)
      void voice.play(api.sayCheck(lang, r.level, lang === 'hi' ? r.why_hi : r.why_en))
    } catch (e) {
      setErr(errText(t, e))
    } finally {
      setBusy(null)
    }
  }

  const onAudio = async (f: File) => {
    setBusy('hearing')
    setErr(null)
    const done = new Promise<ListenState>((resolve) => { heard.current = resolve })
    await rec.start({ kind: 'file', data: await f.arrayBuffer(), speed: 2 })
    const s = await done
    const words = s.lines.filter((l) => l.final).map((l) => l.text).join(' ')
    setText(words)
    if (words) await run(words)
    else { setBusy(null); setErr(t.errGeneric) }
  }

  if (result) {
    const why = lang === 'hi' ? result.why_hi : result.why_en
    return (
      <main className="page narrow">
        <div className={`card verdict-card ${result.level}`}>
          <h1><Dot level={result.level} /> {result.level === 'red' ? t.ckScam : result.level === 'amber' ? t.ckMaybe : t.ckSafe}</h1>
          {why && <p className="why">{why}</p>}
          {result.level === 'green' && <p className="small">{t.ckSafeNote}</p>}
          {result.signals.length > 0 && result.level !== 'green' && <ul className="chips">{result.signals.map((s) => <li key={s} lang="en">{s}</li>)}</ul>}
          <div className="row">
            <button className="btn dark" onClick={() => void voice.play(api.sayCheck(lang, result.level, why))}>{t.ckListen}</button>
            <button className="btn line" onClick={() => { voice.stop(); setResult(null); setText(''); setImage(null) }}>{t.ckAgain}</button>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="page narrow">
      <form className="card form" onSubmit={(e) => { e.preventDefault(); void run(text, image ?? undefined) }}>
        <h1>{t.ckTitle}</h1>
        <label><span>{t.ckPaste}</span><textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.ckPastePh} maxLength={6000} /></label>
        {image && (
          <div className="thumb"><img src={image.url} alt="" /><button type="button" className="btn text" onClick={() => setImage(null)}>{t.ckRemove}</button></div>
        )}
        <div className="row">
          <label className="btn line file">{t.ckImage}<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) setImage({ file: f, url: URL.createObjectURL(f) }) }} /></label>
          <label className="btn line file">{t.ckAudio}<input type="file" accept="audio/*,video/mp4" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onAudio(f) }} /></label>
        </div>
        {busy === 'hearing' && <div className="hearing"><p className="small strong">{t.ckHearing}</p>{rec.state.lines.slice(-3).map((l) => <p key={l.id} className="small">{l.text}</p>)}</div>}
        {err && <p className="err">{err}</p>}
        <button className="btn dark big" disabled={!!busy || (!text.trim() && !image)}>{busy === 'reading' ? t.ckWorking : t.ckGo}</button>
      </form>
    </main>
  )
}
