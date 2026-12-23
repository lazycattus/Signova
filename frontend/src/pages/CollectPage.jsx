import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import HandCamera from '../components/HandCamera'
import { ClipCutter, trimToHands } from '../lib/clipCutter'
import { signList, TARGET, TIPS } from '../lib/collectSigns'
import { collectApiAddress, deleteClip, getCounts, uploadClip, waitForServer } from '../lib/collectApi'

// Hidden page (not in the menu): a friend opens /collect on a phone, tablet or laptop and records signs.
// Only the numbers made from the camera are uploaded (to the separate collector backend), never video or pictures.
export const path = '/collect'
export const title = 'Collect'
export const hidden = true

const IDLE_FRAMES = 80 // 4 seconds at 20 samples per second
const SLOW_WARN = 17 // below this many samples per second the page warns
const SLOW_REJECT = 13 // below this the clips would look stretched (the model learns 20 per second): do not save them
const store = {
  get: (k) => { try { return window.localStorage.getItem(k) ?? '' } catch { return '' } },
  set: (k, v) => { try { window.localStorage.setItem(k, v) } catch { /* private mode: fine */ } },
}

const LIVE_TEXT = {
  waiting: ['Hands down. Sign when you are ready.', 'bg-slate-100 text-slate-700'],
  signing: ['Signing...', 'bg-emerald-100 text-emerald-800'],
  pause: ['Got it. Keep your hands down for a moment.', 'bg-sky-100 text-sky-800'],
}

export default function CollectPage() {
  const [stage, setStage] = useState('setup') // setup | connecting | record | done
  const [participant, setParticipant] = useState(() => store.get('collect-participant'))
  const [code, setCode] = useState(() => store.get('collect-code'))
  const [consent, setConsent] = useState(false)
  const [mode, setMode] = useState('demo')
  const [error, setError] = useState('')
  const [idx, setIdx] = useState(0)
  const [counts, setCounts] = useState({})
  const [queued, setQueued] = useState({}) // clips taken but not uploaded yet, per sign
  const [live, setLive] = useState('waiting')
  const [flash, setFlash] = useState('')
  const [paused, setPaused] = useState(false)
  const [gotFrames, setGotFrames] = useState(false)
  const [idleLeft, setIdleLeft] = useState(null) // null = not recording idle, else 0..1 progress
  const [canUndo, setCanUndo] = useState(false)
  const [rate, setRate] = useState(null) // samples per second this device manages (should be about 20)

  const signs = useMemo(() => signList(mode), [mode])
  const sign = signs[idx]

  const cutter = useRef(new ClipCutter())
  const signRef = useRef(null)
  const pausedRef = useRef(false)
  const liveRef = useRef('waiting')
  const idleRef = useRef(null)
  const queue = useRef([])
  const sending = useRef(false)
  const uploaded = useRef([]) // [{ id, sign }] newest last, for Undo
  const advanceTimer = useRef(null)
  const flashTimer = useRef(null)
  const creds = useRef({ code: '', participant: '' })
  const gotFramesRef = useRef(false)
  const timing = useRef({ last: 0, dt: 50, shown: 0 }) // average time between samples, in ms

  useEffect(() => {
    signRef.current = stage === 'record' ? sign?.id : null
    cutter.current.reset()
    idleRef.current = null
    // eslint-disable-next-line react-hooks/set-state-in-effect -- switching sign resets the little live indicators
    setIdleLeft(null)
    setLive('waiting')
    liveRef.current = 'waiting'
  }, [sign, stage])
  useEffect(() => { pausedRef.current = paused }, [paused])
  useEffect(() => {
    // after the last word (the page moved on by itself) show the thank-you page
    // eslint-disable-next-line react-hooks/set-state-in-effect -- plain page switch
    if (stage === 'record' && idx >= signs.length) setStage('done')
  }, [stage, idx, signs.length])
  useEffect(() => () => { clearTimeout(advanceTimer.current); clearTimeout(flashTimer.current) }, [])

  const say = useCallback((text) => {
    setFlash(text)
    clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setFlash(''), 3500)
  }, [])

  const goTo = useCallback((i) => {
    clearTimeout(advanceTimer.current)
    if (i >= signs.length) setStage('done')
    else setIdx(Math.max(0, i))
  }, [signs.length])

  const syncQueued = () => {
    const per = {}
    for (const c of queue.current) per[c.sign] = (per[c.sign] ?? 0) + 1
    setQueued(per)
  }

  const flush = useCallback(async () => {
    if (sending.current) return
    sending.current = true
    while (queue.current.length) {
      const item = queue.current[0]
      try {
        const data = await uploadClip(creds.current.code, creds.current.participant, item.sign, item.frames)
        queue.current.shift()
        uploaded.current.push({ id: data.id, sign: item.sign })
        setCanUndo(true)
        setCounts((c) => ({ ...c, [item.sign]: data.count }))
        syncQueued()
        if (data.count === TARGET && signRef.current === item.sign) {
          clearTimeout(advanceTimer.current)
          advanceTimer.current = setTimeout(() => { if (signRef.current === item.sign) setIdx((i) => i + 1) }, 2200)
        }
      } catch (err) {
        if (err.status === 401 || err.status === 400) { // a clip the server will never accept: drop it and say why
          queue.current.shift()
          syncQueued()
          say(err.message)
        } else {
          await new Promise((r) => setTimeout(r, 4000)) // no internet: try again in a moment
        }
      }
    }
    sending.current = false
  }, [say])

  const enqueue = useCallback((signId, frames) => {
    queue.current.push({ sign: signId, frames })
    syncQueued()
    flush()
  }, [flush])

  // every frame (20 per second) comes here from the camera
  const onFeatures = useCallback((features, _hasHand, ts) => {
    if (!gotFramesRef.current) { gotFramesRef.current = true; setGotFrames(true) }
    const tm = timing.current
    if (tm.last && ts > tm.last) tm.dt = tm.dt * 0.95 + (ts - tm.last) * 0.05 // smooth average
    tm.last = ts
    const perSecond = 1000 / tm.dt
    if (Math.abs(perSecond - tm.shown) > 1) { tm.shown = perSecond; setRate(Math.round(perSecond)) }
    const tooSlow = perSecond < SLOW_REJECT
    const id = signRef.current
    if (!id || pausedRef.current) return
    if (id === 'idle') {
      const rec = idleRef.current
      if (!rec) return
      rec.frames.push(features)
      if (rec.frames.length % 8 === 0) setIdleLeft(rec.frames.length / IDLE_FRAMES)
      if (rec.frames.length >= IDLE_FRAMES) {
        idleRef.current = null
        setIdleLeft(null)
        const clip = trimToHands(rec.frames)
        if (tooSlow) say('This device is too slow right now, so the clip was not saved. Close other apps and tabs, plug in the charger, and try again.')
        else if (clip && clip.length >= 8) enqueue('idle', clip)
        else say('No hands were seen. Raise your hands at least once during the 4 seconds, then try again.')
      }
      return
    }
    const result = cutter.current.push(features)
    if (cutter.current.state !== liveRef.current) { liveRef.current = cutter.current.state; setLive(liveRef.current) }
    if (result.event === 'clip') {
      if (tooSlow) say('This device is too slow right now, so the clip was not saved. Close other apps and tabs, plug in the charger, and try again.')
      else enqueue(id, result.clip)
    }
    else if (result.event === 'short') say('That was too short. Sign it again.')
    else if (result.event === 'long') say('Put both hands down for a second between repeats.')
  }, [enqueue, say])

  const start = async (e) => {
    e.preventDefault()
    const who = participant.trim().toUpperCase()
    setError('')
    if (!/^[A-Z0-9_-]{1,12}$/.test(who)) return setError('Signer code: 1 to 12 letters or numbers, for example P03.')
    if (!code.trim()) return setError('Type the access code.')
    if (!consent) return setError('Please tick the box to agree.')
    store.set('collect-participant', who)
    store.set('collect-code', code.trim())
    creds.current = { code: code.trim(), participant: who }
    setParticipant(who)
    setStage('connecting')
    try {
      for (let tries = 0; ; tries++) { // a free server sleeps and needs up to a minute to wake up
        try { await waitForServer(); break } catch (err) { if (tries >= 20) throw err; await new Promise((r) => setTimeout(r, 4000)) }
      }
      setCounts(await getCounts(creds.current.code, who))
      setIdx(0)
      setStage('record')
    } catch (err) {
      setStage('setup')
      setError(err.status === 401 ? 'The access code is wrong.' : (err.message || 'Cannot reach the server.'))
    }
  }

  const undo = async () => {
    const i = uploaded.current.map((u) => u.sign).lastIndexOf(sign.id)
    if (i < 0) return
    const [item] = uploaded.current.splice(i, 1)
    setCanUndo(uploaded.current.some((u) => u.sign === sign.id))
    try {
      await deleteClip(creds.current.code, creds.current.participant, item.id)
      setCounts(await getCounts(creds.current.code, creds.current.participant))
      say('Last clip removed.')
    } catch (err) {
      say(err.message)
    }
  }
  useEffect(() => {
    setCanUndo(uploaded.current.some((u) => u.sign === sign?.id))
  }, [sign])

  if (stage === 'setup' || stage === 'connecting') {
    return (
      <form onSubmit={start} className="mx-auto max-w-lg space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Record signs for Signova</h1>
        <p className="text-slate-600">Thank you for helping! You will sign each word 10 times in front of the camera. It takes about 20 minutes for the main words.</p>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Your signer code (Aina will tell you)</span>
          <input value={participant} onChange={(e) => setParticipant(e.target.value)} placeholder="P03" autoCapitalize="characters"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3 text-lg uppercase" />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-slate-700">Access code</span>
          <input value={code} onChange={(e) => setCode(e.target.value)} type="password" autoComplete="off"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3 text-lg" />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-slate-700">Which words?</legend>
          {[['demo', 'The 12 main words + not signing (about 20 minutes)'], ['all', 'All words (about 45 minutes, main words first)']].map(([v, label]) => (
            <label key={v} className="flex items-center gap-2"><input type="radio" name="mode" checked={mode === v} onChange={() => setMode(v)} /> {label}</label>
          ))}
        </fieldset>
        <label className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>I agree to take part. The page saves <b>only numbers</b> made from the positions of my hands, arms and face. <b>No video and no pictures</b> are saved or uploaded. The numbers are used to train a sign recognition model for a university project (UPM). I can ask Aina to delete my clips at any time.</span>
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
        <button disabled={stage === 'connecting'} className="w-full rounded-xl bg-blue-700 px-4 py-3 text-lg font-bold text-white disabled:opacity-60">
          {stage === 'connecting' ? 'Connecting... (the first time can take a minute)' : 'Start'}
        </button>
        <p className="text-xs text-slate-400">Server: {collectApiAddress}</p>
      </form>
    )
  }

  if (stage === 'record' && !sign) return null

  if (stage === 'done') {
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">All done. Thank you!</h1>
        <p className="text-slate-600">Your clips are saved. You can close this page.</p>
        <button onClick={() => { setIdx(0); setStage('record') }} className="rounded-xl border border-slate-300 px-4 py-2">Go back and record more</button>
      </div>
    )
  }

  const have = (counts[sign.id] ?? 0) + (queued[sign.id] ?? 0)
  const isIdle = sign.id === 'idle'
  const [liveText, liveColor] = LIVE_TEXT[live]
  const slow = gotFrames && rate !== null && rate < SLOW_WARN
  const waitingForUpload = Object.values(queued).reduce((a, b) => a + b, 0)
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
        <span>Signer <b>{participant}</b> · word {idx + 1} of {signs.length}</span>
        {waitingForUpload > 0 && <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">Uploading {waitingForUpload}... (keep this page open)</span>}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-4">
          <img src={`${import.meta.env.BASE_URL}signs/${sign.bm.toLowerCase().replace(/\s+/g, '_')}.jpg`} alt="" className="h-28 w-28 rounded-lg object-contain" onError={(e) => { e.currentTarget.style.display = 'none' }} />
          <div className="min-w-0 flex-1">
            <p className="text-sm uppercase tracking-wide text-slate-500">Sign this word</p>
            <h1 className="text-4xl font-extrabold text-slate-900">{sign.bm}</h1>
            <p className="text-lg text-slate-600">{sign.en}</p>
            {TIPS[sign.id] && <p className="mt-1 text-sm text-slate-500">{TIPS[sign.id]}</p>}
          </div>
          <div className="text-right"><span className="text-3xl font-bold text-blue-700">{Math.min(have, TARGET)}</span><span className="text-slate-400"> / {TARGET}</span></div>
        </div>
        <div className="mt-3 flex gap-1" aria-hidden="true">
          {Array.from({ length: TARGET }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i < have ? 'bg-emerald-500' : 'bg-slate-200'}`} />)}
        </div>
        {have >= TARGET && <p className="mt-3 rounded-lg bg-emerald-100 p-2 text-center font-semibold text-emerald-800">Done! Moving to the next word...</p>}
      </section>

      {slow && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">This device is slow ({rate} samples per second, it should be about 20). {rate < SLOW_REJECT ? 'Clips are NOT being saved. ' : ''}Close other apps and browser tabs, plug in the charger and keep this page in front.</p>}
      {!gotFrames && <p className="rounded-lg bg-amber-50 p-3 text-amber-800">Loading the trackers (the first time takes 10 to 20 seconds). Allow the camera if it asks. Stand or sit so your head, arms and hands are all in the picture.</p>}

      {isIdle ? (
        <div className="space-y-2">
          <p className="rounded-lg bg-slate-100 p-3 text-slate-700">Do <b>not</b> sign. Press the button, then do something different each time while waiting (hands in your lap, on the table, touching your hair, hands half up...). Do it 10 times.</p>
          <button disabled={idleLeft !== null || paused || !gotFrames} onClick={() => { idleRef.current = { frames: [] }; setIdleLeft(0) }}
            className="w-full rounded-xl bg-blue-700 px-4 py-4 text-lg font-bold text-white disabled:opacity-50">
            {idleLeft === null ? 'Record 4 seconds of NOT signing' : `Recording... ${Math.round(idleLeft * 100)}%`}
          </button>
        </div>
      ) : (
        <p aria-live="polite" className={`rounded-lg p-3 text-center text-lg font-semibold ${paused ? 'bg-amber-100 text-amber-800' : liveColor}`}>
          {paused ? 'Paused. Nothing is being recorded.' : liveText}
        </p>
      )}
      {flash && <p role="status" className="rounded-lg bg-amber-100 p-3 text-center text-amber-900">{flash}</p>}

      <HandCamera lang="en" onFeatures={onFeatures} />

      <p className="text-center text-sm text-slate-500">{isIdle ? '' : 'Sign the word, put both hands down for about one second, and sign it again. The page counts each one by itself.'}</p>

      <div className="flex flex-wrap gap-2">
        <button onClick={undo} disabled={!canUndo} className="rounded-xl border border-slate-300 bg-white px-4 py-3 disabled:opacity-40">Undo last clip</button>
        <button onClick={() => { cutter.current.reset(); setPaused((p) => !p) }} className="rounded-xl border border-slate-300 bg-white px-4 py-3">{paused ? 'Resume' : 'Pause'}</button>
        <button onClick={() => goTo(idx - 1)} disabled={idx === 0} className="rounded-xl border border-slate-300 bg-white px-4 py-3 disabled:opacity-40">Back</button>
        <button onClick={() => goTo(idx + 1)} className="ml-auto rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white">{idx + 1 >= signs.length ? 'Finish' : 'Next word'}</button>
      </div>

      <details className="rounded-xl border border-slate-200 bg-white p-3">
        <summary className="cursor-pointer font-semibold text-slate-700">All words</summary>
        <div className="mt-3 flex flex-wrap gap-2">
          {signs.map((s, i) => {
            const n = (counts[s.id] ?? 0) + (queued[s.id] ?? 0)
            return <button key={s.id} onClick={() => goTo(i)} className={`rounded-lg border px-3 py-2 text-sm ${i === idx ? 'border-blue-600 bg-blue-50' : 'border-slate-200'} ${n >= TARGET ? 'text-emerald-700' : 'text-slate-700'}`}>{s.bm} {n}/{TARGET}</button>
          })}
        </div>
      </details>
    </div>
  )
}
