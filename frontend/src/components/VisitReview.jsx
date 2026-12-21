import { useEffect, useState } from 'react'
import { answersFromEntries, painProblem, PAIN_PLACES, PAIN_TYPES, summaryAnswers } from '../lib/visitSummary'
import { visitApi } from '../lib/visitApi'

// "Make my report": the patient checks what she signed, fills the pain details by tapping,
// registers once and confirms. It saves with the same backend calls as the AAC board, so the
// nurse sees it on the same daily dashboard and in the same printable report.

const TEXT = {
  en: {
    title: 'Review my summary', sub: 'This is what you signed. Check it, fix the pain details, then confirm.',
    symptoms: 'Symptoms reported', pain: 'Pain', other: 'Other messages', none: 'Nothing signed yet.', remove: 'Remove',
    where: 'Where is the pain?', side: 'Which side?', left: 'Left', right: 'Right', score: 'How bad? (0 = none, 10 = worst)',
    type: 'What does it feel like? (optional)', started: 'When did it start? (optional)', ok: 'I checked this summary. These are my answers.',
    next: 'Continue', save: 'Confirm and save', back: 'Back', close: 'Close', needScore: 'Tap a pain score for each pain.',
    needPlace: 'Choose where the pain is.', needSide: 'Choose left or right.', needCheck: 'Tick the box to confirm.',
    regTitle: 'Register this visit', regSub: 'Enter your details once. They are saved with your summary.',
    name: 'Full name', ic: 'IC number (12 digits, or a TEST- demo ID)', noIc: 'I do not have an IC', lang: 'Language',
    mine: 'These details are correct and the answers above are mine.', needName: 'Enter your full name.',
    needIc: 'Enter a 12-digit IC, a TEST- demo ID, or tick “I do not have an IC”.', saving: 'Saving...',
    savedTitle: 'Saved', queue: 'Your queue number', version: 'Summary version', done: 'Done',
    savedNote: 'The nurse can now see your summary on the patient dashboard.',
    from: 'Signed in BIM', fromTap: 'Tapped by you',
  },
  ms: {
    title: 'Semak ringkasan saya', sub: 'Ini yang anda isyaratkan. Semak, betulkan butiran sakit, kemudian sahkan.',
    symptoms: 'Simptom dilaporkan', pain: 'Sakit', other: 'Mesej lain', none: 'Belum ada isyarat.', remove: 'Buang',
    where: 'Di mana sakit?', side: 'Bahagian mana?', left: 'Kiri', right: 'Kanan', score: 'Setahap mana? (0 = tiada, 10 = paling sakit)',
    type: 'Rasa bagaimana? (pilihan)', started: 'Bila ia bermula? (pilihan)', ok: 'Saya sudah semak ringkasan ini. Ini jawapan saya.',
    next: 'Teruskan', save: 'Sahkan dan simpan', back: 'Kembali', close: 'Tutup', needScore: 'Tekan skor sakit untuk setiap sakit.',
    needPlace: 'Pilih tempat sakit.', needSide: 'Pilih kiri atau kanan.', needCheck: 'Tandakan kotak untuk mengesahkan.',
    regTitle: 'Daftar lawatan ini', regSub: 'Masukkan butiran anda sekali. Ia disimpan bersama ringkasan anda.',
    name: 'Nama penuh', ic: 'No. IC (12 digit, atau ID demo TEST-)', noIc: 'Saya tiada IC', lang: 'Bahasa',
    mine: 'Butiran ini betul dan jawapan di atas milik saya.', needName: 'Masukkan nama penuh anda.',
    needIc: 'Masukkan IC 12 digit, ID demo TEST-, atau tandakan “Saya tiada IC”.', saving: 'Menyimpan...',
    savedTitle: 'Disimpan', queue: 'Nombor giliran anda', version: 'Versi ringkasan', done: 'Selesai',
    savedNote: 'Jururawat kini boleh melihat ringkasan anda di papan pemuka pesakit.',
    from: 'Diisyaratkan dalam BIM', fromTap: 'Dipilih oleh anda',
  },
}

const chip = (on) =>
  `rounded-lg border-2 px-3 py-1.5 text-sm font-bold transition ${on ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-teal-500'}`

// The dialog is mounted only while it is open, so every opening starts with fresh state.
export default function VisitReview(props) {
  return props.open ? <ReviewDialog {...props} /> : null
}

function ReviewDialog({ entries, isMs, initialLang, onClose, onSaved }) {
  const t = TEXT[isMs ? 'ms' : 'en']
  const [answers, setAnswers] = useState(() => answersFromEntries(entries))
  const [phase, setPhase] = useState('review') // review | register | saved
  const [checked, setChecked] = useState(false)
  const [visit, setVisit] = useState(null) // an already registered visit on this browser
  const [draft, setDraft] = useState({ full_name: '', ic_number: '', needs_help: false, preferred_language: initialLang })
  const [mine, setMine] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(null)
  const [registerId] = useState(() => crypto.randomUUID())
  const [summaryId] = useState(() => crypto.randomUUID())

  useEffect(() => {
    visitApi('/visits/current').then((r) => setVisit(r.visit)).catch(() => setVisit(null))
  }, [])

  const symptoms = answers.filter((a) => a.kind === 'symptom')
  const pains = answers.filter((a) => a.kind === 'pain')
  const others = answers.filter((a) => a.kind !== 'symptom' && a.kind !== 'pain')
  const patch = (target, change) => setAnswers((list) => list.map((a) => (a === target ? { ...a, ...change } : a)))
  const patchPain = (target, change) => patch(target, { pain: { ...target.pain, ...change } })
  const remove = (target) => setAnswers((list) => list.filter((a) => a !== target))
  const text = (m) => (isMs ? m.bm : m.en)
  const alt = (m) => (isMs ? m.en : m.bm)

  function choosePlace(a, place) {
    patchPain(a, { site: place.en, side: place.limb ? a.pain.side : null, region: { model_version: 'signova-body-v1', part: place.part, sub: null, side: null } })
  }

  function validateReview() {
    if (answers.length === 0) return t.none
    for (const a of pains) {
      const problem = painProblem(a.pain)
      if (problem === 'place') return t.needPlace
      if (problem === 'side') return t.needSide
      if (problem === 'score') return t.needScore
    }
    if (!checked) return t.needCheck
    return ''
  }

  async function save(registeredVisit) {
    const body = { request_id: summaryId, patient_confirmed: true, answers: summaryAnswers(answers) }
    const result = await visitApi('/visits/current/summaries', body)
    setSaved({ version: result.version, queue: (registeredVisit ?? visit)?.queue_number })
    setPhase('saved')
    onSaved?.()
  }

  async function next() {
    const problem = validateReview()
    if (problem) return setError(problem)
    setError('')
    if (visit) {
      setBusy(true)
      try { await save() } catch (err) { setError(err.message) } finally { setBusy(false) }
    } else {
      setPhase('register')
    }
  }

  async function registerAndSave() {
    if (!draft.full_name.trim()) return setError(t.needName)
    const id = draft.ic_number.replace(/[\s-]/g, '')
    if (!draft.needs_help && !/^\d{12}$/.test(id) && !/^TEST-[A-Z0-9]{3,24}$/i.test(draft.ic_number.trim())) return setError(t.needIc)
    if (!mine) return setError(t.needCheck)
    setBusy(true); setError('')
    try {
      const r = await visitApi('/visits/self-register', {
        request_id: registerId, full_name: draft.full_name.trim(),
        ic_number: draft.needs_help ? null : draft.ic_number.trim(),
        preferred_language: draft.preferred_language, details_confirmed: true, answers_belong_to_me: true,
      })
      setVisit(r.visit)
      await save(r.visit)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base'

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-3 sm:items-center" role="dialog" aria-modal="true">
      <div className="my-4 w-full max-w-xl space-y-4 rounded-2xl bg-white p-5 shadow-xl">
        {phase === 'saved' ? (
          <div className="space-y-3 text-center">
            <p className="text-sm font-bold uppercase tracking-wider text-emerald-700">{t.savedTitle}</p>
            {saved?.queue && (
              <>
                <p className="text-xs font-semibold text-slate-500">{t.queue}</p>
                <p className="text-5xl font-extrabold tracking-tight text-slate-900">{saved.queue}</p>
              </>
            )}
            <p className="text-sm text-slate-600">{t.version} {saved?.version}. {t.savedNote}</p>
            <button type="button" onClick={onClose} className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white hover:bg-teal-800">{t.done}</button>
          </div>
        ) : phase === 'register' ? (
          <>
            <div>
              <h3 className="text-xl font-extrabold text-slate-900">{t.regTitle}</h3>
              <p className="text-sm text-slate-500">{t.regSub}</p>
            </div>
            <label className="block text-sm font-semibold text-slate-700">{t.name}
              <input className={`${field} mt-1`} value={draft.full_name} onChange={(e) => setDraft({ ...draft, full_name: e.target.value })} autoComplete="name" />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={draft.needs_help} onChange={(e) => setDraft({ ...draft, needs_help: e.target.checked })} /> {t.noIc}
            </label>
            {!draft.needs_help && (
              <label className="block text-sm font-semibold text-slate-700">{t.ic}
                <input className={`${field} mt-1`} value={draft.ic_number} onChange={(e) => setDraft({ ...draft, ic_number: e.target.value })} inputMode="text" />
              </label>
            )}
            <div>
              <p className="mb-1 text-sm font-semibold text-slate-700">{t.lang}</p>
              <div className="flex gap-2">
                <button type="button" className={chip(draft.preferred_language === 'en')} onClick={() => setDraft({ ...draft, preferred_language: 'en' })}>English</button>
                <button type="button" className={chip(draft.preferred_language === 'bm')} onClick={() => setDraft({ ...draft, preferred_language: 'bm' })}>Bahasa Malaysia</button>
              </div>
            </div>
            <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={mine} onChange={(e) => setMine(e.target.checked)} /> {t.mine}
            </label>
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700" role="alert">{error}</p>}
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => { setPhase('review'); setError('') }} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{t.back}</button>
              <button type="button" disabled={busy} onClick={registerAndSave} className="flex-1 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">{busy ? t.saving : t.save}</button>
            </div>
          </>
        ) : (
          <>
            <div>
              <h3 className="text-xl font-extrabold text-slate-900">{t.title}</h3>
              <p className="text-sm text-slate-500">{t.sub}</p>
            </div>

            <section className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t.symptoms}</h4>
              {symptoms.length === 0 && <p className="text-sm text-slate-400">—</p>}
              {symptoms.map((a, i) => (
                <div key={i} className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3">
                  <div><p className="font-bold text-slate-900">{text(a.say)}</p><p className="text-xs text-slate-500">{alt(a.say)}</p></div>
                  <button type="button" onClick={() => remove(a)} className="shrink-0 text-xs font-semibold text-red-600 hover:underline">{t.remove}</button>
                </div>
              ))}
            </section>

            {pains.length > 0 && (
              <section className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t.pain}</h4>
                {pains.map((a, i) => {
                  const place = PAIN_PLACES.find((p) => p.part === a.pain.region?.part)
                  return (
                    <div key={i} className="space-y-3 rounded-xl border-2 border-red-200 bg-red-50/40 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-bold text-slate-900">{text(a.say)}</p>
                        <button type="button" onClick={() => remove(a)} className="shrink-0 text-xs font-semibold text-red-600 hover:underline">{t.remove}</button>
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-semibold text-slate-600">{t.where}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {PAIN_PLACES.map((p) => (
                            <button key={p.part} type="button" className={chip(place?.part === p.part)} onClick={() => choosePlace(a, p)}>{isMs ? p.bm : p.en}</button>
                          ))}
                        </div>
                      </div>
                      {place?.limb && (
                        <div>
                          <p className="mb-1 text-xs font-semibold text-slate-600">{t.side}</p>
                          <div className="flex gap-1.5">
                            <button type="button" className={chip(a.pain.side === 'l')} onClick={() => patchPain(a, { side: 'l' })}>{t.left}</button>
                            <button type="button" className={chip(a.pain.side === 'r')} onClick={() => patchPain(a, { side: 'r' })}>{t.right}</button>
                          </div>
                        </div>
                      )}
                      <div>
                        <p className="mb-1 text-xs font-semibold text-slate-600">{t.score}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {Array.from({ length: 11 }, (_, n) => (
                            <button key={n} type="button" aria-label={`${n} / 10`} className={`${chip(a.pain.score === n)} min-w-10`} onClick={() => patchPain(a, { score: n })}>{n}</button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-semibold text-slate-600">{t.type}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {PAIN_TYPES.map((ty) => (
                            <button key={ty} type="button" className={chip(a.pain.type === ty)} onClick={() => patchPain(a, { type: a.pain.type === ty ? null : ty })}>{ty}</button>
                          ))}
                        </div>
                      </div>
                      <label className="block text-xs font-semibold text-slate-600">{t.started}
                        <input className={`${field} mt-1`} value={a.pain.onset ?? ''} onChange={(e) => patchPain(a, { onset: e.target.value })} maxLength={200} />
                      </label>
                    </div>
                  )
                })}
              </section>
            )}

            <section className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">{t.other}</h4>
              {others.length === 0 && <p className="text-sm text-slate-400">—</p>}
              {others.map((a, i) => (
                <div key={i} className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3">
                  <div><p className="font-bold text-slate-900">{text(a.say)}</p><p className="text-xs text-slate-500">{alt(a.say)}</p></div>
                  <button type="button" onClick={() => remove(a)} className="shrink-0 text-xs font-semibold text-red-600 hover:underline">{t.remove}</button>
                </div>
              ))}
            </section>

            <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => setChecked(e.target.checked)} /> {t.ok}
            </label>
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700" role="alert">{error}</p>}
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={onClose} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{t.close}</button>
              <button type="button" disabled={busy} onClick={next} className="flex-1 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">{busy ? t.saving : visit ? t.save : t.next}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
