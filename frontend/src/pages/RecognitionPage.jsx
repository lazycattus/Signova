import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import HandCamera from '../components/HandCamera'
import { speak } from '../lib/speak'
import { useCameras } from '../lib/cameras'
import { SIGNS, SLOT_STYLE, buildSentence } from '../lib/bimSentence'

export const title = 'Recognition'
export const order = 10

// Module A (deaf user). Converted from the Stitch design.
// The camera is the real <HandCamera recognize />. When a trained model is in public/models/signova/
// the signed words come from it (and the word is drawn on the camera picture). Until then, and as a
// backup, the shortcut / demo buttons add the same word ids.
// Header bar is part of this page. The hospital footer + emergency bar belong in Layout.jsx.

// Words the patient can tap while the classifier is not ready.
const SHORTCUTS = ['head', 'chest', 'repeat']

// Demo scripts: pressing "Sign next word" adds these one by one.
const DEMOS = [
  { en: 'I have an appointment', ms: 'Saya ada temu janji', words: ['saya', 'ada', 'appointment'] },
  { en: 'Appointment in the morning', ms: 'Temu janji pada waktu pagi', words: ['saya', 'ada', 'appointment', 'morning'] },
  { en: 'Pain in the chest', ms: 'Sakit dada', words: ['saya', 'pain', 'chest'] },
  { en: 'Pain since last night', ms: 'Sakit sejak semalam', words: ['saya', 'pain', 'sejak', 'last_night'] },
  { en: 'I need medicine', ms: 'Saya perlukan ubat', words: ['saya', 'perlu', 'medicine'] },
  { en: 'Pain + head + last night', ms: 'Sakit + kepala + semalam', words: ['pain', 'head', 'last_night'] },
  { en: 'Need water', ms: 'Perlu air', words: ['water'] },
  { en: 'Mixed order', ms: 'Susunan bercampur', words: ['last_night', 'head', 'pain'] },
  { en: 'Not dizzy', ms: 'Tidak pening', words: ['no', 'dizzy'] },
]

// Page text in both languages. The EN | BM switch in the top bar picks one.
const TEXT = {
  en: {
    back: 'Back', module: 'Module A • Deaf user', ask: 'Ask the patient', queue: 'Queue calling', showSigns: 'Show signs',
    patientHeader: 'Patient signs response', staffHeader: 'Staff reply • live captions for patient', flashcards: 'Malay & BIM flashcards',
    responding: 'Responding to nurse', signing: (n) => `Signing • ${n} hand${n > 1 ? 's' : ''} detected`,
    lowered: 'Hands lowered • press “Make sentence” when you have signed all the words', idle: 'Show your hands to start signing',
    camera1: 'Camera tracking hands in real-time', camera2: 'Signs detected sequentially to form answer',
    camera3: 'Sign all the words, then press “Make sentence”', numbers: 'numbers per frame for the classifier',
    signedWords: 'Signed words', anyOrder: 'Any order works', noSigns: 'No signs yet. Sign to the camera.',
    preview: 'Sentence preview', previewHint: 'Sign all the words first, then press “Make sentence”.', lines: 'Change the nurse’s line', tools: 'Demo & shortcuts (for testing)', makeSentence: 'Make sentence', del: 'Delete last word', send: 'Sign & send to nurse',
    shortcuts: 'Quick sign shortcuts • tap to add sign', mock: 'Prototype mock tap', demo: 'Demo', next: 'Sign next word',
    nurseSays: 'Nurse says', signsIn: 'Signs in this message', clip: 'sign clip',
    patientSigned: 'Patient signed • spoken to nurse', waiting: 'Waiting for the patient’s answer…',
    staffType: 'Staff: speak or type', recommended: 'Recommended reply', recommendedHint: 'Tap to send to the patient', notUnderstood: 'Could not understand', tryAgain: 'Try again', attempts: (n) => `Failed attempts: ${n} of 3`, aacTitle: 'Signing is not working', aacText: 'Three tries did not work. Use the picture board (AAC) to talk instead.', aacOpen: 'Open AAC board', aacKeep: 'Keep signing', noMore: 'End of the usual conversation', placeholder: 'Type here', sendBtn: 'Send',
    aiActive: 'BIM AI Active', bimMode: 'BIM Mode', soon: 'Not built yet', mic: 'Microphone voice input',
    micSoon: 'Voice input not built yet', speechLang: 'Speech language', camera: 'Camera',
    camOff: 'Turn camera off', camOn: 'Turn camera on', cameraOff: 'Camera is off • you can still tap the shortcuts',
  },
  ms: {
    back: 'Kembali', module: 'Modul A • Pengguna pekak', ask: 'Tanya pesakit', queue: 'Panggil giliran', showSigns: 'Papar isyarat',
    patientHeader: 'Jawapan isyarat pesakit', staffHeader: 'Balasan kakitangan • sari kata langsung untuk pesakit', flashcards: 'Kad isyarat BM & BIM',
    responding: 'Menjawab jururawat', signing: (n) => `Berisyarat • ${n} tangan dikesan`,
    lowered: 'Tangan diturunkan • tekan “Bina ayat” selepas semua perkataan diisyaratkan', idle: 'Tunjukkan tangan anda untuk mula berisyarat',
    camera1: 'Kamera menjejak tangan serta-merta', camera2: 'Isyarat dikesan satu demi satu untuk membentuk jawapan',
    camera3: 'Isyaratkan semua perkataan, kemudian tekan “Bina ayat”', numbers: 'nombor setiap bingkai untuk pengelas',
    signedWords: 'Perkataan isyarat', anyOrder: 'Susunan bebas', noSigns: 'Belum ada isyarat. Berisyarat ke kamera.',
    preview: 'Pratonton ayat', previewHint: 'Isyaratkan semua perkataan dahulu, kemudian tekan “Bina ayat”.', lines: 'Tukar ayat jururawat', tools: 'Demo & pintasan (untuk ujian)', makeSentence: 'Bina ayat', del: 'Padam perkataan terakhir', send: 'Hantar jawapan kepada jururawat',
    shortcuts: 'Pintasan isyarat pantas • tekan untuk tambah', mock: 'Sentuhan prototaip', demo: 'Demo', next: 'Isyarat perkataan seterusnya',
    nurseSays: 'Jururawat berkata', signsIn: 'Isyarat dalam mesej ini', clip: 'klip isyarat',
    patientSigned: 'Pesakit berisyarat • dibacakan kepada jururawat', waiting: 'Menunggu jawapan pesakit…',
    staffType: 'Kakitangan: cakap atau taip', recommended: 'Jawapan disyorkan', recommendedHint: 'Tekan untuk hantar kepada pesakit', notUnderstood: 'Tidak faham', tryAgain: 'Cuba lagi', attempts: (n) => `Percubaan gagal: ${n} daripada 3`, aacTitle: 'Isyarat tidak berjaya', aacText: 'Tiga percubaan tidak berjaya. Guna papan gambar (AAC) untuk berkomunikasi.', aacOpen: 'Buka papan AAC', aacKeep: 'Teruskan berisyarat', noMore: 'Tamat perbualan biasa', placeholder: 'Taip di sini', sendBtn: 'Hantar',
    aiActive: 'AI BIM Aktif', bimMode: 'Mod BIM', soon: 'Belum dibina', mic: 'Input suara mikrofon',
    micSoon: 'Input suara belum dibina', speechLang: 'Bahasa pertuturan', camera: 'Kamera',
    camOff: 'Matikan kamera', camOn: 'Hidupkan kamera', cameraOff: 'Kamera dimatikan • anda masih boleh guna pintasan',
  },
}

// What the nurse can say. `signs` are placeholder glosses for the flashcards.
// The counter conversation, in order. The page starts at the first line and, after the patient sends an answer,
// moves on to the next line by itself. The nurse can still tap any line below to jump to it.
const NURSE_PHRASES = [
  { en: 'Good morning. How can I help you?', bm: 'Selamat pagi. Apa yang boleh saya bantu?', signs: ['PAGI', 'BANTU'] },
  { en: 'What time is your appointment?', bm: 'Pukul berapa temu janji anda?', signs: ['TEMU JANJI', 'BILA'] },
  { en: 'What is the problem today?', bm: 'Apa masalah anda hari ini?', signs: ['APA', 'SAKIT'] },
  { en: 'Where is the pain?', bm: 'Di mana sakit?', signs: ['SAKIT', 'MANA'] },
  { en: 'Since when?', bm: 'Sejak bila?', signs: ['SEJAK', 'BILA'] },
  { en: 'Do you need medicine?', bm: 'Adakah anda perlukan ubat?', signs: ['AWAK', 'PERLU', 'UBAT'] },
  { en: 'The doctor will see you now', bm: 'Doktor akan berjumpa anda sekarang.', signs: ['DOKTOR', 'SEKARANG'] },
  { en: 'Take this medicine after food', bm: 'Ambil ubat ini selepas makan.', signs: ['UBAT', 'MAKAN'] },
  { en: 'Do you have any allergies?', bm: 'Adakah anda mempunyai alahan?', signs: ['ADA', 'ALAHAN'] },
]

const HAND_ICON_PATHS = [
  'M7 11V7a2 2 0 012-2 2 2 0 012 2v4m0 0V5a2 2 0 012-2 2 2 0 012 2v6m0 0V7a2 2 0 012-2 2 2 0 012 2v6m-6 3a4 4 0 004 4h2a4 4 0 004-4V9a2 2 0 00-2-2 2 2 0 00-2 2v4',
  'M7 11.5V14m0-2.5V7a2 2 0 012-2 2 2 0 012 2v5m0-5V5a2 2 0 012-2 2 2 0 012 2v5m0-5V7a2 2 0 012-2 2 2 0 012 2v7',
]

function SignChip({ id, ms }) {
  const s = SIGNS[id]
  const style = SLOT_STYLE[s.slot]
  return (
    <div className={`flex flex-col items-center rounded-xl border-2 px-3.5 py-1.5 ${style.box}`}>
      <span className="text-sm font-extrabold tracking-wide text-slate-900">{(ms ? s.bm : s.en).toUpperCase()}</span>
      <span className={`text-[10px] font-bold uppercase tracking-wider ${style.tag}`}>{ms ? style.ms : style.label}</span>
    </div>
  )
}

function SignClipCard({ gloss, index, label }) {
  return (
    <div className="flex flex-1 flex-col items-center rounded-xl border border-amber-200 bg-white p-3 shadow-2xs">
      <svg className="mb-1.5 h-8 w-8 text-teal-800" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
        <path d={HAND_ICON_PATHS[index % 2]} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-xs font-extrabold tracking-wide text-slate-900">{gloss}</span>
      <span className="text-[10px] font-medium text-slate-400">{label}</span>
    </div>
  )
}

const LANG_KEY = 'signova.recognition.lang'
function loadLang() {
  try {
    return localStorage.getItem(LANG_KEY) === 'ms-MY' ? 'ms-MY' : 'en-US'
  } catch {
    return 'en-US'
  }
}

const CAMERA_KEY = 'signova.recognition.camera'
function loadCamera() {
  try {
    return localStorage.getItem(CAMERA_KEY) || ''
  } catch {
    return ''
  }
}

export default function RecognitionPage() {
  const [lang, setLangState] = useState(loadLang) // page + speech language, remembered after refresh
  function setLang(code) {
    setLangState(code)
    try {
      localStorage.setItem(LANG_KEY, code)
    } catch {
      /* private window or blocked storage: it just won't be remembered */
    }
  }
  const [handCount, setHandCount] = useState(0)
  const lastSeen = useRef(0)
  // Camera choice, remembered after refresh. '' = the browser's default camera.
  const { cameras, refresh: refreshCameras } = useCameras()
  const [cameraId, setCameraId] = useState(loadCamera)
  const [cameraOn, setCameraOn] = useState(true) // on every time the page opens
  const [activeCameraId, setActiveCameraId] = useState('') // the camera really in use
  function chooseCamera(id) {
    setCameraId(id)
    try {
      localStorage.setItem(CAMERA_KEY, id)
    } catch {
      /* not remembered */
    }
  }
  const onStream = useCallback(
    (id) => {
      setActiveCameraId(id)
      refreshCameras() // camera names are only available after permission is given
    },
    [refreshCameras],
  )
  const selectedCamera = cameras.some((c) => c.id === cameraId) ? cameraId : activeCameraId

  const isMs = lang === 'ms-MY'
  const t = TEXT[isMs ? 'ms' : 'en']

  // Which voices this device has. Many PCs have no Malay voice; Indonesian is close enough to read Malay.
  const [voices, setVoices] = useState({ ms: true, id: false })
  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const check = () => {
      const langs = window.speechSynthesis.getVoices().map((v) => v.lang.toLowerCase())
      setVoices({ ms: langs.some((l) => l.startsWith('ms')), id: langs.some((l) => l.startsWith('id')) })
    }
    check()
    window.speechSynthesis.addEventListener('voiceschanged', check)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', check)
  }, [])
  const speakLang = isMs && !voices.ms && voices.id ? 'id-ID' : lang

  const [words, setWords] = useState([]) // signed word ids, in the order signed
  const [demo, setDemo] = useState(0) // which demo script is selected
  const [demoStep, setDemoStep] = useState(0) // next word in that script

  const [nurseMsg, setNurseMsg] = useState(NURSE_PHRASES[0])
  const [showSigns, setShowSigns] = useState(true)
  const [typed, setTyped] = useState('')
  const [lastReply, setLastReply] = useState(null) // what was spoken to the nurse

  // The sentence is only made when the patient says she is finished (a sentence needs ALL the signed words).
  const [finished, setFinished] = useState(false)
  const navigate = useNavigate()
  const [fails, setFails] = useState(0) // failed attempts on the current question; 3 = go to the AAC board
  const [aacOffer, setAacOffer] = useState(false)
  const sentence = useMemo(() => (finished ? buildSentence(words) : null), [words, finished])

  // The camera only reports frames when a hand is visible, so treat "no frame for a moment" as hands lowered.
  const onLandmarks = useCallback((_features, hands) => {
    lastSeen.current = Date.now()
    setHandCount(hands)
  }, [])
  useEffect(() => {
    const t = setInterval(() => {
      if (Date.now() - lastSeen.current > 800) setHandCount(0)
    }, 400)
    return () => clearInterval(t)
  }, [])

  // Automatic failure: hands are signing but NO word is picked up for MISS_MS. Each miss = one failed attempt (3 = AAC board).
  // The clock restarts when a word is picked up, when the hands go down, and after each miss.
  const MISS_MS = 6000
  const missFrom = useRef(0) // when the current "signing without a result" stretch started (0 = not signing)
  useEffect(() => {
    const tick = setInterval(() => {
      if (!cameraOn || aacOffer || finished) { missFrom.current = 0; return }
      if (handCount === 0) { missFrom.current = 0; return }
      const now = Date.now()
      if (!missFrom.current) { missFrom.current = now; return }
      if (now - missFrom.current > MISS_MS) {
        missFrom.current = now
        setFails((n) => {
          const next = n + 1
          if (next >= 3) setAacOffer(true)
          return next
        })
      }
    }, 500)
    return () => clearInterval(tick)
  }, [handCount, cameraOn, aacOffer, finished])

  const addWord = useCallback((id) => {
    missFrom.current = Date.now() // a word was picked up: restart the clock
    setFails(0) // and the run of failures is broken
    setFinished(false) // a new word means the sentence is not finished any more
    setWords((w) => (w.includes(id) ? w : [...w, id]))
  }, [])

  function pickDemo(i) {
    setDemo(i)
    setDemoStep(0)
    setFinished(false)
    setWords([])
  }

  function signNextWord() {
    const script = DEMOS[demo].words
    if (demoStep >= script.length) return
    addWord(script[demoStep])
    setDemoStep(demoStep + 1)
  }

  // A failed attempt = the patient taps "Try again" or the nurse taps "Could not understand".
  // After 3 failed attempts the page offers the AAC board (the picture board).
  function failAttempt() {
    setFinished(false)
    setWords([])
    setDemoStep(0)
    setFails((n) => {
      const next = n + 1
      if (next >= 3) setAacOffer(true)
      return next
    })
  }

  // The recommended reply = the next line of the counter conversation. The nurse sends it with one tap (nothing is sent by itself).
  const nowAt = NURSE_PHRASES.indexOf(nurseMsg)
  const recommended = nowAt >= 0 ? NURSE_PHRASES[nowAt + 1] : NURSE_PHRASES[0]

  function sendNurseLine(p) {
    setNurseMsg(p)
    setFails(0)
    setAacOffer(false)
  }

  function sendToNurse() {
    if (!sentence) return
    speak(isMs ? sentence.bm : sentence.en, speakLang)
    setLastReply(sentence)
    setFails(0)
    setFinished(false)
    setWords([])
    setDemoStep(0)
  }

  function sendNurseText(e) {
    e.preventDefault()
    const text = typed.trim()
    if (!text) return
    sendNurseLine({ en: text, bm: '', signs: [] })
    setTyped('')
  }

  const handStatus = !cameraOn ? t.cameraOff : handCount > 0 ? t.signing(handCount) : words.length ? t.lowered : t.idle

  // Main line follows the chosen language, the other language goes underneath.
  const main = (m) => (m ? (isMs ? m.bm : m.en) : '')
  const second = (m) => (m ? (isMs ? m.en : m.bm) : '')
  const voiceNote =
    isMs && !voices.ms
      ? voices.id
        ? 'Tiada suara Melayu pada peranti ini, jadi suara Indonesia digunakan (sangat hampir dengan Bahasa Melayu).'
        : 'Tiada suara Melayu pada peranti ini, jadi suara lalai digunakan. Tambah di Windows: Tetapan > Masa & bahasa > Pertuturan.'
      : ''

  return (
    // Breaks out of the centred menu column, but stops at a comfortable width on very wide screens.
    <div className="relative left-1/2 flex w-[min(calc(100vw-2rem),1360px)] -translate-x-1/2 flex-col gap-5">
      {/* Header: one calm line */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/" className="text-sm font-semibold text-teal-800 underline underline-offset-2 hover:text-teal-900">
            ← {t.back}
          </Link>
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900">{t.module}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled title={t.soon} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-400">
            {t.ask}
          </button>
          <button type="button" disabled title={t.soon} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-400">
            {t.queue}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={showSigns}
            onClick={() => setShowSigns((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs"
          >
            <span className={`relative inline-flex h-4 w-7 rounded-full transition ${showSigns ? 'bg-teal-700' : 'bg-slate-300'}`}>
              <span className={`inline-block h-3 w-3 translate-y-0.5 rounded-full bg-white transition ${showSigns ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
            </span>
            <span>{t.showSigns}</span>
          </button>
          <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold shadow-xs" role="group" aria-label={t.speechLang}>
            {[['en-US', 'EN'], ['ms-MY', 'BM']].map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`rounded-md px-2.5 py-1 transition ${lang === code ? 'bg-teal-700 text-white' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {voiceNote && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900">
          {voiceNote}
        </p>
      )}

      <div className="grid w-full grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* ============ LEFT: the patient ============ */}
        <section className="flex flex-col gap-4 lg:col-span-7">
          <h2 className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>{t.patientHeader}</span>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-emerald-700">{t.aiActive}</span>
          </h2>

          {/* Camera */}
          <div className="relative overflow-hidden rounded-2xl bg-slate-900 shadow-sm">
            <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-2">
              <span className="pointer-events-auto inline-flex items-center rounded-full bg-slate-950/70 px-3 py-1 text-xs font-semibold text-teal-200 backdrop-blur-sm">
                {handStatus}
              </span>
              <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                {cameras.length > 1 && (
                  <select
                    value={selectedCamera}
                    onChange={(e) => chooseCamera(e.target.value)}
                    aria-label={t.camera}
                    className="max-w-48 truncate rounded-lg bg-slate-950/70 px-2 py-1 text-xs font-semibold text-slate-100 backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  >
                    {cameras.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setCameraOn((on) => !on)}
                  aria-pressed={cameraOn}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold backdrop-blur-sm transition focus:outline-none focus:ring-2 focus:ring-teal-400 ${
                    cameraOn ? 'bg-slate-950/70 text-slate-100 hover:bg-slate-950' : 'bg-teal-600 text-white hover:bg-teal-500'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${cameraOn ? 'bg-emerald-400' : 'bg-red-400'}`} />
                  {cameraOn ? t.camOff : t.camOn}
                </button>
              </div>
            </div>
            {/* HandCamera is used as it is. These classes only make it fill this box. */}
            <div className="pt-12 [&>div]:max-w-none [&>div>div]:mx-auto [&>div>div]:w-[min(100%,calc(44dvh*1.3333))] [&_p]:pb-3 [&_p]:text-slate-300">
              <HandCamera onLandmarks={onLandmarks} lang={isMs ? 'ms' : 'en'} deviceId={cameraId || undefined} onStream={onStream} enabled={cameraOn} recognize onSign={addWord} />
            </div>
            <p className="border-t border-white/10 px-4 py-2 text-center text-xs font-medium text-teal-300">{t.camera3}</p>
          </div>

          {/* The patient's answer */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t.signedWords}</h3>
              <span className="text-xs text-slate-400">{t.anyOrder}</span>
            </div>
            <div className="flex min-h-12 flex-wrap items-center gap-2">
              {words.length === 0 && <span className="text-sm text-slate-400">{t.noSigns}</span>}
              {words.map((id) => <SignChip key={id} id={id} ms={isMs} />)}
            </div>

            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{t.preview}</p>
              {sentence ? (
                <>
                  <p className="mt-1 text-xl font-extrabold text-slate-900">{main(sentence)}</p>
                  <p className="text-sm font-medium text-slate-500">{second(sentence)}</p>
                </>
              ) : (
                <p className="mt-1 text-sm font-medium text-slate-400">{words.length ? t.previewHint : '…'}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[auto_auto_auto_1fr]">
              <button
                type="button"
                onClick={() => { setFinished(false); setWords((w) => w.slice(0, -1)) }}
                disabled={words.length === 0}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-95 disabled:opacity-40"
              >
                {t.del}
              </button>
              <button
                type="button"
                onClick={failAttempt}
                disabled={words.length === 0}
                className="rounded-xl border border-amber-400 px-4 py-2.5 text-sm font-semibold text-amber-800 transition hover:bg-amber-50 active:scale-95 disabled:opacity-40"
              >
                {t.tryAgain}
              </button>
              <button
                type="button"
                onClick={() => setFinished(true)}
                disabled={words.length === 0 || finished}
                className="rounded-xl border-2 border-teal-700 px-4 py-2.5 text-sm font-bold text-teal-800 transition hover:bg-teal-50 active:scale-95 disabled:opacity-40"
              >
                {t.makeSentence}
              </button>
              <button
                type="button"
                onClick={sendToNurse}
                disabled={!sentence}
                className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-95 disabled:opacity-40 sm:col-span-1"
              >
                <span aria-hidden="true">🔊</span>
                <span>{t.send}</span>
              </button>
            </div>
          </div>
        </section>

        {/* ============ RIGHT: the nurse ============ */}
        <section className="flex flex-col gap-4 lg:col-span-5">
          <h2 className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
            <span>{t.staffHeader}</span>
          </h2>

          <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700">{t.nurseSays}</p>
            <div className="space-y-1">
              <p className="text-2xl font-extrabold leading-snug tracking-tight text-slate-900 sm:text-3xl">{main(nurseMsg) || nurseMsg.en}</p>
              {second(nurseMsg) && main(nurseMsg) && <p className="text-sm font-medium text-slate-600">{second(nurseMsg)}</p>}
            </div>
            {showSigns && nurseMsg.signs.length > 0 && (
              <div className="space-y-2 border-t border-amber-200/80 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800/70">{t.signsIn}</p>
                <div className="flex items-stretch gap-3">
                  {nurseMsg.signs.map((g, i) => <SignClipCard key={g} gloss={g} index={i} label={t.clip} />)}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-teal-800 p-5 text-white shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal-200">{t.patientSigned}</p>
            {lastReply ? (
              <>
                <p className="mt-1 text-2xl font-extrabold tracking-tight">{main(lastReply)}</p>
                <p className="text-sm text-teal-100">{second(lastReply)}</p>
              </>
            ) : (
              <p className="mt-1 text-lg font-semibold text-teal-100/80">{t.waiting}</p>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            {recommended ? (
              <button
                type="button"
                onClick={() => sendNurseLine(recommended)}
                className="w-full rounded-xl border-2 border-teal-700 bg-teal-50 px-4 py-3 text-left transition hover:bg-teal-100 active:scale-[0.99]"
              >
                <span className="block text-[11px] font-bold uppercase tracking-wider text-teal-700">{t.recommended} • {t.recommendedHint}</span>
                <span className="block text-base font-extrabold text-slate-900">{main(recommended)}</span>
                <span className="block text-xs font-medium text-slate-500">{second(recommended)}</span>
              </button>
            ) : (
              <p className="text-xs font-medium text-slate-400">{t.noMore}</p>
            )}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={failAttempt}
                className="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-50"
              >
                {t.notUnderstood}
              </button>
              <span className={`text-xs font-semibold ${fails ? 'text-amber-700' : 'text-slate-400'}`}>{t.attempts(fails)}</span>
            </div>
            <form onSubmit={sendNurseText} className="flex items-center gap-2">
              <button
                type="button"
                disabled
                title={t.micSoon}
                aria-label={t.mic}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 opacity-80"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={t.staffType}
                aria-label={t.staffType}
                className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button type="submit" className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-teal-800">
                {t.sendBtn}
              </button>
            </form>

            <details className="group">
              <summary className="cursor-pointer select-none text-xs font-semibold text-slate-500 hover:text-slate-800">{t.lines}</summary>
              <div className="flex flex-wrap gap-1.5 pt-2.5">
                {NURSE_PHRASES.map((p) => (
                  <button
                    key={p.en}
                    type="button"
                    onClick={() => sendNurseLine(p)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      nurseMsg === p ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {isMs ? p.bm : p.en}
                  </button>
                ))}
              </div>
            </details>
          </div>

          {/* Testing tools: tucked away so the page stays calm */}
          <details className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-4">
            <summary className="cursor-pointer select-none text-xs font-semibold text-slate-500 hover:text-slate-800">{t.tools}</summary>
            <div className="space-y-4 pt-3">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{t.shortcuts}</p>
                <div className="flex flex-wrap gap-2">
                  {SHORTCUTS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => addWord(id)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-left transition hover:border-teal-700 hover:bg-teal-50"
                    >
                      <span className="block text-xs font-extrabold text-slate-900">{(isMs ? SIGNS[id].bm : SIGNS[id].en).toUpperCase()}</span>
                      <span className="block text-[10px] text-slate-500">{isMs ? SIGNS[id].en : SIGNS[id].bm}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2 border-t border-slate-200 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{t.demo}</p>
                <div className="flex flex-wrap gap-2">
                  {DEMOS.map((d, i) => (
                    <button
                      key={d.en}
                      type="button"
                      onClick={() => pickDemo(i)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        demo === i ? 'bg-teal-700 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {d[isMs ? 'ms' : 'en']}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={signNextWord}
                  disabled={demoStep >= DEMOS[demo].words.length}
                  className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-40"
                >
                  {t.next}
                </button>
              </div>
            </div>
          </details>
        </section>
      </div>

      {aacOffer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-extrabold text-slate-900">{t.aacTitle}</h3>
            <p className="text-sm font-medium text-slate-600">{t.aacText}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => navigate('/aac')} className="flex-1 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800">
                {t.aacOpen}
              </button>
              <button type="button" onClick={() => { setAacOffer(false); setFails(0) }} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                {t.aacKeep}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
