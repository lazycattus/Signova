import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import '../lib/boardLook.css'
import HandCamera from '../components/HandCamera'
import { speak } from '../lib/speak'
import { useCameras } from '../lib/cameras'
import { SIGNS, SLOT_STYLE, buildSentence } from '../lib/bimSentence'
import { answersFromEntries } from '../lib/visitSummary'
import { answerToQuestion } from '../lib/nurseQuestions'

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
  { en: 'Sick, chest (sakit dada)', ms: 'Sakit dada', words: ['saya', 'pain', 'chest'] },
  { en: 'Sick since last night', ms: 'Sakit sejak semalam', words: ['saya', 'pain', 'sejak', 'last_night'] },
  { en: 'I need medicine', ms: 'Saya perlukan ubat', words: ['saya', 'perlu', 'medicine'] },
  { en: 'Sick + head + last night', ms: 'Sakit + kepala + semalam', words: ['pain', 'head', 'last_night'] },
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
    signedWords: 'Signed words', anyOrder: 'Any order works • tap a word to delete it', noSigns: 'No signs yet. Sign to the camera.',
    preview: 'Sentence preview', previewHint: 'Sign all the words first, then press “Make sentence”.', lines: 'Change the nurse’s line', tools: 'Demo & shortcuts (for testing)', makeSentence: 'Make sentence', del: 'Delete', send: 'Sign & send to nurse',
    shortcuts: 'Quick sign shortcuts • tap to add sign', mock: 'Prototype mock tap', demo: 'Demo', next: 'Sign next word',
    nurseSays: 'Nurse says', signsIn: 'Signs in this message', clip: 'sign clip',
    patientSigned: 'Patient signed • spoken to nurse', waiting: 'Waiting for the patient’s answer…',
    staffType: 'Staff: speak or type', recommended: 'Recommended replies', nextStep: 'Next step', makeReport: 'Finish and make my report', reportHint: (n) => `${n} signed ${n === 1 ? 'message' : 'messages'} ready for the report`, recommendedWait: 'Appears when the patient sends a sign answer.', recommendedHint: 'Tap one to send to the patient', notUnderstood: 'Could not understand', tryAgain: 'Try again', attempts: (n) => `Failed attempts: ${n} of 3`, failOk: 'No problems so far. 3 failed attempts will open the AAC board.', failWarn: (n) => `Sign was not picked up. ${n} more ${n > 1 ? 'fails' : 'fail'} and the AAC board opens.`, failBad: 'Opening the AAC board…', aacTitle: 'Signing is not working', aacText: 'Three tries did not work. Use the picture board (AAC) to talk instead.', aacOpen: 'Open AAC board', aacKeep: 'Keep signing', noMore: 'End of the usual conversation', placeholder: 'Type here', sendBtn: 'Send',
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
    signedWords: 'Perkataan isyarat', anyOrder: 'Susunan bebas • tekan perkataan untuk padam', noSigns: 'Belum ada isyarat. Berisyarat ke kamera.',
    preview: 'Pratonton ayat', previewHint: 'Isyaratkan semua perkataan dahulu, kemudian tekan “Bina ayat”.', lines: 'Tukar ayat jururawat', tools: 'Demo & pintasan (untuk ujian)', makeSentence: 'Bina ayat', del: 'Padam', send: 'Hantar jawapan kepada jururawat',
    shortcuts: 'Pintasan isyarat pantas • tekan untuk tambah', mock: 'Sentuhan prototaip', demo: 'Demo', next: 'Isyarat perkataan seterusnya',
    nurseSays: 'Jururawat berkata', signsIn: 'Isyarat dalam mesej ini', clip: 'klip isyarat',
    patientSigned: 'Pesakit berisyarat • dibacakan kepada jururawat', waiting: 'Menunggu jawapan pesakit…',
    staffType: 'Kakitangan: cakap atau taip', recommended: 'Jawapan disyorkan', nextStep: 'Langkah seterusnya', makeReport: 'Selesai dan buat laporan saya', reportHint: (n) => `${n} mesej isyarat sedia untuk laporan`, recommendedWait: 'Muncul apabila pesakit menghantar jawapan isyarat.', recommendedHint: 'Tekan satu untuk hantar kepada pesakit', notUnderstood: 'Tidak faham', tryAgain: 'Cuba lagi', attempts: (n) => `Percubaan gagal: ${n} daripada 3`, failOk: 'Tiada masalah. 3 percubaan gagal akan membuka papan AAC.', failWarn: (n) => `Isyarat tidak dikesan. ${n} lagi gagal dan papan AAC dibuka.`, failBad: 'Membuka papan AAC…', aacTitle: 'Isyarat tidak berjaya', aacText: 'Tiga percubaan tidak berjaya. Guna papan gambar (AAC) untuk berkomunikasi.', aacOpen: 'Buka papan AAC', aacKeep: 'Teruskan berisyarat', noMore: 'Tamat perbualan biasa', placeholder: 'Taip di sini', sendBtn: 'Hantar',
    aiActive: 'AI BIM Aktif', bimMode: 'Mod BIM', soon: 'Belum dibina', mic: 'Input suara mikrofon',
    micSoon: 'Input suara belum dibina', speechLang: 'Bahasa pertuturan', camera: 'Kamera',
    camOff: 'Matikan kamera', camOn: 'Hidupkan kamera', cameraOff: 'Kamera dimatikan • anda masih boleh guna pintasan',
  },
}

// What the nurse can say. `signs` are placeholder glosses for the flashcards.
// The counter conversation, in order. The page starts at the first line and, after the patient sends an answer,
// moves on to the next line by itself. The nurse can still tap any line below to jump to it.
const NURSE_PHRASES = [
  { en: 'Good morning. How can I help you?', bm: 'Selamat pagi. Apa yang boleh saya bantu?', signs: ['SELAMAT PAGI', 'APA', 'BOLEH', 'SAYA', 'BANTU'] },
  { en: 'When is your appointment?', bm: 'Bila temu janji anda?', signs: ['BILA', 'TEMU JANJI', 'AWAK'] },
  { en: 'What is the problem today?', bm: 'Apa masalah anda hari ini?', signs: ['APA', 'MASALAH', 'AWAK', 'HARI INI'] },
  { en: 'Where is the pain?', bm: 'Di mana sakit?', signs: ['DI MANA', 'SAKIT'] },
  { en: 'Since when?', bm: 'Sejak bila?', signs: ['SEJAK', 'BILA'] },
  { en: 'Do you have any other symptoms?', bm: 'Adakah anda ada gejala lain?', signs: ['ADA', 'LAIN', 'SAKIT', 'AWAK'] },
  { en: 'The doctor will see you now', bm: 'Doktor akan berjumpa anda sekarang.', signs: ['DOKTOR', 'AKAN', 'JUMPA', 'AWAK', 'SEKARANG'] },
  { en: 'Take this medicine after food', bm: 'Ambil ubat ini selepas makan.', signs: ['AMBIL', 'UBAT', 'INI', 'SELEPAS', 'MAKAN'] },
  { en: 'Do you have any allergies?', bm: 'Adakah anda mempunyai alahan?', signs: ['ADA', 'AWAK', 'ALAHAN'] },
]

const OTHER_SYMPTOMS = NURSE_PHRASES.find((p) => p.en === 'Do you have any other symptoms?')
const DOCTOR_LINE = NURSE_PHRASES.find((p) => p.en === 'The doctor will see you now')

// Other common things a nurse says at the counter. They are suggested next to the "next step" line.
const COMMON_REPLIES = [
  { en: 'Please wait for your number to be called.', bm: 'Sila tunggu nombor anda dipanggil.', signs: ['TUNGGU', 'NOMBOR', 'AWAK', 'PANGGIL'] },
  { en: 'Please sign again.', bm: 'Sila isyarat sekali lagi.', signs: ['ISYARAT', 'LAGI'] },
  { en: 'Do you need anything else?', bm: 'Adakah anda perlukan apa-apa lagi?', signs: ['ADA', 'LAGI', 'APA'] },
  { en: 'Thank you. Please take a seat.', bm: 'Terima kasih. Sila duduk.', signs: ['TERIMA KASIH', 'DUDUK'] },
]
const ALL_LINES = [...NURSE_PHRASES, ...COMMON_REPLIES]

const HAND_ICON_PATHS = [
  'M7 11V7a2 2 0 012-2 2 2 0 012 2v4m0 0V5a2 2 0 012-2 2 2 0 012 2v6m0 0V7a2 2 0 012-2 2 2 0 012 2v6m-6 3a4 4 0 004 4h2a4 4 0 004-4V9a2 2 0 00-2-2 2 2 0 00-2 2v4',
  'M7 11.5V14m0-2.5V7a2 2 0 012-2 2 2 0 012 2v5m0-5V5a2 2 0 012-2 2 2 0 012 2v5m0-5V7a2 2 0 012-2 2 2 0 012 2v7',
]

// Shows how many signing attempts failed: 3 big dots that turn amber then red, with a clear message.
// 0 = green "all good", 1-2 = amber warning, 3 = red (the AAC board is offered).
function FailMeter({ fails, t }) {
  const tone = fails === 0 ? 'ok' : fails < 3 ? 'warn' : 'bad'
  const box = { ok: 'border-[#B5E3D0] bg-[#EEF9F4]', warn: 'border-amber-300 bg-amber-50', bad: 'border-[#F0B4AE] bg-[#FDECEA]' }[tone]
  const text = { ok: 'text-[#0E6B4C]', warn: 'text-amber-900', bad: 'text-[#AE2016]' }[tone]
  const msg = fails === 0 ? t.failOk : fails < 3 ? t.failWarn(3 - fails) : t.failBad
  return (
    <div className={`flex items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 ${box}`} role="status" aria-live="polite">
      <div className="flex shrink-0 items-center gap-1.5" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-extrabold ${
              i < fails ? (fails >= 3 ? 'border-[#CF2619] bg-[#CF2619] text-white' : 'border-amber-500 bg-amber-500 text-white') : 'border-[#CFD4E3] bg-white text-transparent'
            }`}
          >
            {i < fails ? '✕' : '·'}
          </span>
        ))}
      </div>
      <div className="min-w-0">
        <p className={`text-sm font-extrabold leading-tight ${text}`}>{t.attempts(fails)}</p>
        <p className={`text-xs font-medium ${text} opacity-80`}>{msg}</p>
      </div>
    </div>
  )
}

// Tap a chip to delete that word (the small x shows it can be removed).
function SignChip({ id, ms, onRemove, removeLabel }) {
  const s = SIGNS[id]
  const style = SLOT_STYLE[s.slot]
  const name = ms ? s.bm : s.en
  return (
    <button
      type="button"
      onClick={onRemove}
      title={`${removeLabel}: ${name}`}
      aria-label={`${removeLabel}: ${name}`}
      className={`group relative flex flex-col items-center rounded-xl border-2 px-3.5 py-1.5 transition hover:brightness-95 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#4A7BA6] ${style.box}`}
    >
      <span className="text-sm font-extrabold tracking-wide text-[#141A33]">{name.toUpperCase()}</span>
      <span className={`text-[10px] font-bold uppercase tracking-wider ${style.tag}`}>{ms ? style.ms : style.label}</span>
      <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#38405F] text-xs font-bold leading-none text-white shadow group-hover:bg-[#CF2619]" aria-hidden="true">×</span>
    </button>
  )
}

// Real BIM Sign Bank pictures live in public/signs/<gloss>.jpg (gloss in lowercase, spaces as _, e.g. temu_janji.jpg).
// A word that has no picture yet shows the small hand icon instead.
function SignClipCard({ gloss, index, label }) {
  const [missing, setMissing] = useState(false)
  const [wide, setWide] = useState(false) // two-step signs (a wide picture) get a wider card
  const file = `${import.meta.env.BASE_URL}signs/${gloss.toLowerCase().replace(/\s+/g, '_')}.jpg`
  return (
    <div className={`flex flex-col items-center rounded-xl border border-amber-200 bg-white p-2.5 shadow-2xs ${wide ? 'min-w-[13rem] flex-[2]' : 'min-w-[6.5rem] flex-1'}`}>
      {missing ? (
        <div className="mb-1.5 flex h-28 w-full items-center justify-center">
          <svg className="h-9 w-9 text-[#173A58]" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
            <path d={HAND_ICON_PATHS[index % 2]} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      ) : (
        <img src={file} alt={`BIM sign: ${gloss}`} loading="lazy" onLoad={(e) => setWide(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight > 1.5)} onError={() => setMissing(true)} className="mb-1.5 h-28 w-full object-contain" />
      )}
      <span className="text-xs font-extrabold tracking-wide text-[#141A33]">{gloss}</span>
      <span className="text-[10px] font-medium text-[#7A82A0]">{label}</span>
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
  const [entries, setEntries] = useState([]) // every sentence the patient sent: the source of the visit report
  const [reportSaved, setReportSaved] = useState(false) // the report is saved: the next step is "the doctor will see you now"
  const [scriptAt, setScriptAt] = useState(0) // where we are in the usual conversation
  const [patientSent, setPatientSent] = useState(false) // true after the patient sends a sign answer; the recommended reply only appears then

  // The sentence is only made when the patient says she is finished (a sentence needs ALL the signed words).
  const [finished, setFinished] = useState(false)
  const navigate = useNavigate()
  const [reportOpen, setReportOpen] = useState(false)

  // Same soft page background as the AAC board, only while this page is open.
  useEffect(() => {
    const before = document.body.style.background
    document.body.style.background = '#F3F5FA'
    return () => { document.body.style.background = before }
  }, [])

  // The pop-up tells us when the patient closes the form: go back to the conversation.
  useEffect(() => {
    const onMessage = (e) => {
      if (e.origin !== window.location.origin || e.data?.type !== 'signova-sign-report-closed') return
      setReportOpen(false)
      if (e.data.saved) {
        // Saved: start fresh and suggest "the doctor will see you now". Not saved: keep the answers so the button can open the form again.
        setEntries([])
        setReportSaved(true)
        setPatientSent(true)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  // Hand what the patient signed over to the AAC board's own pain form, summary and report (Module B).
  const finishReport = (list = entries) => {
    const answers = answersFromEntries(list)
    const firstPain = answers.find((a) => a.kind === 'pain')
    const handoff = {
      lang: isMs ? 'bm' : 'en',
      answers: answers.filter((a) => a.kind !== 'pain').map((a) => ({ kind: a.kind, say: a.say })),
      pain: firstPain
        ? { part: firstPain.pain.region?.part ?? null, sub: firstPain.pain.region?.sub ?? null, side: firstPain.pain.region?.side ?? null, onset: firstPain.pain.onset ?? null }
        : null,
    }
    try { window.sessionStorage.setItem('signova-sign-handoff', JSON.stringify(handoff)) } catch { /* storage off: the board opens empty */ }
    setReportOpen(true) // the AAC form opens as a pop-up right here
  }
  const [fails, setFails] = useState(0) // failed attempts on the current question; 3 = go to the AAC board
  const [aacOffer, setAacOffer] = useState(false)
  // A YES / NO to a question the nurse asked is turned into a full sentence from that question (see nurseQuestions.js).
  const sentence = useMemo(() => (finished ? (answerToQuestion(nurseMsg?.en, words) ?? buildSentence(words)) : null), [words, finished, nurseMsg])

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

  function removeWord(id) {
    setFinished(false) // the sentence has to be made again without that word
    setWords((w) => w.filter((x) => x !== id))
  }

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
  // Suggestions = the next step of the usual conversation first, then other common lines (never the line just sent).
  // The nurse keeps asking about other symptoms until the patient signs NO (that makes the report); only then the doctor.
  const next = reportSaved ? DOCTOR_LINE : nurseMsg === OTHER_SYMPTOMS ? OTHER_SYMPTOMS : NURSE_PHRASES[scriptAt + 1]
  const suggestions = [next, ...ALL_LINES.filter((p) => p !== next && p !== nurseMsg)].filter(Boolean).slice(0, 6)

  function sendNurseLine(p) {
    setNurseMsg(p)
    setReportSaved(false)
    if (NURSE_PHRASES.includes(p)) setScriptAt(NURSE_PHRASES.indexOf(p))
    setPatientSent(false) // wait for the patient's next answer before recommending again
    setFails(0)
    setAacOffer(false)
  }

  function sendToNurse() {
    if (!sentence) return
    speak(isMs ? sentence.bm : sentence.en, speakLang)
    const entry = { words, ask: nurseMsg?.bm ? { en: nurseMsg.en, bm: nurseMsg.bm } : null }
    setEntries((list) => [...list, entry])
    setLastReply(sentence)
    setPatientSent(true) // now the recommended reply is made
    setFails(0)
    setFinished(false)
    setWords([])
    setDemoStep(0)
    // "Do you have any other symptoms?" + the patient signs NO = nothing more to tell, so make the report now.
    if (nurseMsg?.en === 'Do you have any other symptoms?' && words.includes('no')) {
      setTimeout(() => finishReport([...entries, entry]), 1200)
    }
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
    <div className="board-look relative left-1/2 flex w-[min(calc(100vw-2rem),1360px)] -translate-x-1/2 flex-col gap-5">
      {/* Header: one calm line */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/" className="text-sm font-semibold text-[#173A58] underline underline-offset-2 hover:text-[#0F2A42]">
            ← {t.back}
          </Link>
          <h1 className="text-lg font-extrabold tracking-tight text-[#141A33]">{t.module}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled title={t.soon} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#7A82A0]">
            {t.ask}
          </button>
          <button type="button" disabled title={t.soon} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#7A82A0]">
            {t.queue}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={showSigns}
            onClick={() => setShowSigns((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E3E6F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#38405F] shadow-[0_2px_4px_rgba(28,38,92,.05),0_4px_10px_rgba(28,38,92,.06)]"
          >
            <span className={`relative inline-flex h-4 w-7 rounded-full transition ${showSigns ? 'bg-[#1E4466]' : 'bg-[#CFD4E3]'}`}>
              <span className={`inline-block h-3 w-3 translate-y-0.5 rounded-full bg-white transition ${showSigns ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
            </span>
            <span>{t.showSigns}</span>
          </button>
          <div className="flex rounded-lg border border-[#E3E6F0] bg-white p-0.5 text-xs font-semibold shadow-[0_2px_4px_rgba(28,38,92,.05),0_4px_10px_rgba(28,38,92,.06)]" role="group" aria-label={t.speechLang}>
            {[['en-US', 'EN'], ['ms-MY', 'BM']].map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`rounded-md px-2.5 py-1 transition ${lang === code ? 'bg-[#1E4466] text-white' : 'text-[#5B6483] hover:text-[#1F2644]'}`}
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
          <h2 className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5B6483]">
            <span>{t.patientHeader}</span>
            <span className="rounded-full bg-[#E1F5EC] px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-[#11805B]">{t.aiActive}</span>
          </h2>

          {/* Camera */}
          <div className="relative overflow-hidden rounded-[16px] bg-[#141A33] shadow-sm">
            <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-2">
              <span className="pointer-events-auto inline-flex items-center rounded-full bg-[#0E1328]/70 px-3 py-1 text-xs font-semibold text-[#BFD3E4] backdrop-blur-sm">
                {handStatus}
              </span>
              <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                {cameras.length > 1 && (
                  <select
                    value={selectedCamera}
                    onChange={(e) => chooseCamera(e.target.value)}
                    aria-label={t.camera}
                    className="max-w-48 truncate rounded-lg bg-[#0E1328]/70 px-2 py-1 text-xs font-semibold text-[#EDEFF6] backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-[#6A95BA]"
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
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold backdrop-blur-sm transition focus:outline-none focus:ring-2 focus:ring-[#6A95BA] ${
                    cameraOn ? 'bg-[#0E1328]/70 text-[#EDEFF6] hover:bg-[#0E1328]' : 'bg-[#2D5F8A] text-white hover:bg-[#4A7BA6]'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${cameraOn ? 'bg-[#3DBE8F]' : 'bg-[#E5584B]'}`} />
                  {cameraOn ? t.camOff : t.camOn}
                </button>
              </div>
            </div>
            {/* HandCamera is used as it is. These classes only make it fill this box. */}
            <div className="pt-12 [&>div]:max-w-none [&>div>div]:mx-auto [&>div>div]:w-[min(100%,calc(44dvh*1.3333))] [&_p]:pb-3 [&_p]:text-[#CFD4E3]">
              <HandCamera onLandmarks={onLandmarks} lang={isMs ? 'ms' : 'en'} deviceId={cameraId || undefined} onStream={onStream} enabled={cameraOn} recognize onSign={addWord} />
            </div>
            <p className="border-t border-white/10 px-4 py-2 text-center text-xs font-medium text-[#9DBAD3]">{t.camera3}</p>
          </div>

          {/* The patient's answer */}
          <div className="space-y-4 rounded-[16px] border border-[#E3E6F0] bg-white p-5 shadow-[0_2px_4px_rgba(28,38,92,.05),0_4px_10px_rgba(28,38,92,.06)]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6483]">{t.signedWords}</h3>
              <span className="text-xs text-[#7A82A0]">{t.anyOrder}</span>
            </div>
            {fails > 0 && <FailMeter fails={fails} t={t} />}
            <div className="flex min-h-12 flex-wrap items-center gap-2">
              {words.length === 0 && <span className="text-sm text-[#7A82A0]">{t.noSigns}</span>}
              {words.map((id) => <SignChip key={id} id={id} ms={isMs} removeLabel={t.del} onRemove={() => removeWord(id)} />)}
            </div>

            <div className="rounded-xl bg-[#F7F8FC] px-4 py-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A82A0]">{t.preview}</p>
              {sentence ? (
                <>
                  <p className="mt-1 text-xl font-extrabold text-[#141A33]">{main(sentence)}</p>
                  <p className="text-sm font-medium text-[#5B6483]">{second(sentence)}</p>
                </>
              ) : (
                <p className="mt-1 text-sm font-medium text-[#7A82A0]">{words.length ? t.previewHint : '…'}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[auto_auto_1fr]">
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
                className="rounded-xl border-2 border-[#1E4466] px-4 py-2.5 text-sm font-bold text-[#173A58] transition hover:bg-[#E6EEF5] active:scale-95 disabled:opacity-40"
              >
                {t.makeSentence}
              </button>
              <button
                type="button"
                onClick={sendToNurse}
                disabled={!sentence}
                className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-[#1E4466] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#173A58] active:scale-95 disabled:opacity-40 sm:col-span-1"
              >
                <span aria-hidden="true">🔊</span>
                <span>{t.send}</span>
              </button>
            </div>
          </div>
        </section>

        {/* ============ RIGHT: the nurse ============ */}
        <section className="flex flex-col gap-4 lg:col-span-5">
          <h2 className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5B6483]">
            <span>{t.staffHeader}</span>
          </h2>

          <div className="space-y-3 rounded-[16px] border border-amber-200 bg-amber-50/60 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700">{t.nurseSays}</p>
            <div className="space-y-1">
              <p className="text-2xl font-extrabold leading-snug tracking-tight text-[#141A33] sm:text-3xl">{main(nurseMsg) || nurseMsg.en}</p>
              {second(nurseMsg) && main(nurseMsg) && <p className="text-sm font-medium text-[#454D6D]">{second(nurseMsg)}</p>}
            </div>
            {showSigns && nurseMsg.signs.length > 0 && (
              <div className="space-y-2 border-t border-amber-200/80 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800/70">{t.signsIn}</p>
                <div className="flex flex-wrap items-stretch gap-2.5">
                  {nurseMsg.signs.map((g, i) => <SignClipCard key={g} gloss={g} index={i} label={t.clip} />)}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-[16px] bg-[#173A58] p-5 text-white shadow-sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#BFD3E4]">{t.patientSigned}</p>
            {lastReply ? (
              <>
                <p className="mt-1 text-2xl font-extrabold tracking-tight">{main(lastReply)}</p>
                <p className="text-sm text-[#D5E3EF]">{second(lastReply)}</p>
              </>
            ) : (
              <p className="mt-1 text-lg font-semibold text-[#D5E3EF]/80">{t.waiting}</p>
            )}
          </div>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => finishReport()}
              className="group flex w-full items-center gap-4 rounded-[16px] bg-gradient-to-r from-[#173A58] to-[#2D5F8A] px-5 py-4 text-left text-white shadow-lg shadow-[#0F2A42]/20 ring-1 ring-white/10 transition hover:brightness-110 active:scale-[0.99]"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-extrabold leading-tight">{t.makeReport}</span>
                <span className="mt-0.5 block text-xs font-medium text-[#D5E3EF]/90">{t.reportHint(entries.length)}</span>
              </span>
              <svg className="h-5 w-5 shrink-0 transition group-hover:translate-x-1" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}

          <div className="space-y-3 rounded-[16px] border border-[#E3E6F0] bg-white p-4 shadow-[0_2px_4px_rgba(28,38,92,.05),0_4px_10px_rgba(28,38,92,.06)]">
            {!patientSent ? (
              <div className="rounded-xl border-2 border-dashed border-[#CFD4E3] bg-[#F7F8FC] px-4 py-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[#7A82A0]">{t.recommended}</span>
                <span className="block text-sm font-medium text-[#5B6483]">{t.recommendedWait}</span>
              </div>
            ) : (
              <div>
                <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-[#1E4466]">{t.recommended} • {t.recommendedHint}</span>
                <div className="grid gap-2">
                  {suggestions.map((p) => (
                    <button
                      key={p.en}
                      type="button"
                      onClick={() => sendNurseLine(p)}
                      className={`w-full rounded-xl border-2 px-4 py-2.5 text-left transition active:scale-[0.99] ${
                        p === next ? 'border-[#1E4466] bg-[#E6EEF5] hover:bg-[#D5E3EF]' : 'border-[#E3E6F0] bg-white hover:border-[#1E4466] hover:bg-[#E6EEF5]'
                      }`}
                    >
                      {p === next && <span className="mb-0.5 inline-block rounded-full bg-[#1E4466] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">{t.nextStep}</span>}
                      <span className="block text-sm font-extrabold text-[#141A33]">{main(p)}</span>
                      <span className="block text-xs font-medium text-[#5B6483]">{second(p)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <FailMeter fails={fails} t={t} />
            <button
              type="button"
              onClick={failAttempt}
              className="w-full rounded-xl border-2 border-amber-400 bg-white px-3 py-2 text-sm font-bold text-amber-800 transition hover:bg-amber-50 active:scale-[0.99]"
            >
              {t.notUnderstood}
            </button>
            <form onSubmit={sendNurseText} className="flex items-center gap-2">
              <button
                type="button"
                disabled
                title={t.micSoon}
                aria-label={t.mic}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDEFF6] text-[#5B6483] opacity-80"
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
                className="min-w-0 flex-1 rounded-xl border border-[#CFD4E3] px-3.5 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#4A7BA6]"
              />
              <button type="submit" className="rounded-xl bg-[#1E4466] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#173A58]">
                {t.sendBtn}
              </button>
            </form>

            <details className="group">
              <summary className="cursor-pointer select-none text-xs font-semibold text-[#5B6483] hover:text-[#1F2644]">{t.lines}</summary>
              <div className="flex flex-wrap gap-1.5 pt-2.5">
                {ALL_LINES.map((p) => (
                  <button
                    key={p.en}
                    type="button"
                    onClick={() => sendNurseLine(p)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      nurseMsg === p ? 'bg-[#1E4466] text-white' : 'bg-[#EDEFF6] text-[#38405F] hover:bg-[#E3E6F0]'
                    }`}
                  >
                    {isMs ? p.bm : p.en}
                  </button>
                ))}
              </div>
            </details>
          </div>

          {/* Testing tools: tucked away so the page stays calm */}
          <details className="rounded-[16px] border border-dashed border-[#CFD4E3] bg-white/60 p-4">
            <summary className="cursor-pointer select-none text-xs font-semibold text-[#5B6483] hover:text-[#1F2644]">{t.tools}</summary>
            <div className="space-y-4 pt-3">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#7A82A0]">{t.shortcuts}</p>
                <div className="flex flex-wrap gap-2">
                  {SHORTCUTS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => addWord(id)}
                      className="rounded-xl border border-[#CFD4E3] bg-white px-3 py-1.5 text-left transition hover:border-[#1E4466] hover:bg-[#E6EEF5]"
                    >
                      <span className="block text-xs font-extrabold text-[#141A33]">{(isMs ? SIGNS[id].bm : SIGNS[id].en).toUpperCase()}</span>
                      <span className="block text-[10px] text-[#5B6483]">{isMs ? SIGNS[id].en : SIGNS[id].bm}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2 border-t border-[#E3E6F0] pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#7A82A0]">{t.demo}</p>
                <div className="flex flex-wrap gap-2">
                  {DEMOS.map((d, i) => (
                    <button
                      key={d.en}
                      type="button"
                      onClick={() => pickDemo(i)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        demo === i ? 'bg-[#1E4466] text-white' : 'border border-[#CFD4E3] bg-white text-[#38405F] hover:bg-[#F7F8FC]'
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
                  className="rounded-xl bg-[#141A33] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#1F2644] disabled:opacity-40"
                >
                  {t.next}
                </button>
              </div>
            </div>
          </details>
        </section>
      </div>


      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-[#141A33]/40">
          <iframe
            title="Signova visit report"
            src={`${import.meta.env.BASE_URL}aac-board.html?embed=sign`}
            className="h-full w-full border-0"
            allow="microphone"
          />
        </div>
      )}

      {aacOffer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141A33]/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md space-y-4 rounded-[16px] bg-white p-6 shadow-xl">
            <h3 className="text-xl font-extrabold text-[#141A33]">{t.aacTitle}</h3>
            <p className="text-sm font-medium text-[#454D6D]">{t.aacText}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => navigate('/aac')} className="flex-1 rounded-xl bg-[#1E4466] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#173A58]">
                {t.aacOpen}
              </button>
              <button type="button" onClick={() => { setAacOffer(false); setFails(0) }} className="rounded-xl border border-[#CFD4E3] px-4 py-2.5 text-sm font-semibold text-[#38405F] hover:bg-[#F7F8FC]">
                {t.aacKeep}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
