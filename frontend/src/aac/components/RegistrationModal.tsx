import { useState, type FormEvent } from 'react'
import { useBoard } from '../store.ts'
import { useVisit, type CurrentVisit } from '../visitStore.ts'
import { visitApi } from '../lib/visitApi.ts'
import { isSignEmbed } from '../lib/signHandoff.ts'
import { CloseButton, Sheet, SheetTitle, btnAlt, btnPrimary, sheetFoot, sheetHead, useT } from './ui.tsx'

const input = 'min-h-12 w-full rounded-[12px] border border-line-2 bg-surface px-3 py-2 text-[17px]'

export function RegistrationModal() {
  const t = useT()
  const draft = useVisit(s => s.draft)
  const phase = useVisit(s => s.registrationPhase)
  const current = useVisit(s => s.current)
  const set = useVisit(s => s.set)
  const items = useBoard(s => s.items)
  const hasAnswers = items.some(item => item.kind !== 'staff' && item.kind !== 'message')
  const [answersMine, setAnswersMine] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [finishing, setFinishing] = useState(false)
  const close = () => { if (!busy) set({ registrationOpen: false }) }
  const patch = (value: Partial<typeof draft>) => set({ draft: { ...draft, ...value } })
  const fail = (err: unknown) => setError(err instanceof Error ? err.message : t('Could not save. Please try again.', 'Tidak dapat menyimpan. Sila cuba lagi.'))

  function review(event: FormEvent) {
    event.preventDefault(); setError(''); setAnswersMine(false)
    if (!draft.full_name.trim()) return setError(t('Enter your full name.', 'Masukkan nama penuh anda.'))
    const id = draft.ic_number.replace(/[\s-]/g, '')
    if (!draft.needs_help && !/^\d{12}$/.test(id) && !/^TEST-[A-Z0-9]{3,24}$/i.test(draft.ic_number.trim())) {
      return setError(t('Enter a 12-digit IC, a TEST- demo ID, or select “I don’t have an IC”.', 'Masukkan IC 12 digit, ID demo TEST-, atau pilih “Saya tiada IC”.'))
    }
    set({ draft: { ...draft, full_name: draft.full_name.trim(), ic_number: draft.needs_help ? '' : draft.ic_number.trim() }, registrationPhase: 'review' })
  }

  async function register() {
    if (busy || (hasAnswers && !answersMine)) return
    setBusy(true); setError('')
    try {
      const response = await visitApi<{ visit: CurrentVisit; reused: boolean }>('/visits/self-register', {
        request_id: useVisit.getState().registrationRequestId,
        full_name: draft.full_name, ic_number: draft.needs_help ? null : draft.ic_number,
        preferred_language: draft.preferred_language,
        details_confirmed: true, answers_belong_to_me: !hasAnswers || answersMine,
      })
      // In the sign pop-up, go straight back to the summary so the patient only has to tick and confirm it.
      set({ current: response.visit, confirmation: null, registrationPhase: 'registered', ...(isSignEmbed && { registrationOpen: false, summaryOpen: true }) })
      useBoard.getState().setLang(draft.preferred_language)
      // Self-registration signs out any staff session on the shared device.
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('signova-nurse-session'); channel.postMessage('logout'); channel.close()
      }
    } catch (err) { fail(err) }
    finally { setBusy(false) }
  }

  async function finish() {
    if (busy) return
    setBusy(true); setError('')
    try {
      await visitApi('/visits/current/lock', {})
      useBoard.getState().newVisit()
    } catch (err) { fail(err) }
    finally { setBusy(false) }
  }

  return <Sheet labelledBy="registrationTitle" cat="desk">
    <div className={sheetHead}>
      <SheetTitle id="registrationTitle" title={t('Register / Today’s visit', 'Daftar / Lawatan hari ini')}
        sub={t('Enter your details, review them and register to continue.', 'Masukkan butiran, semak dan daftar untuk meneruskan.')} />
      <CloseButton label={t('Close registration', 'Tutup pendaftaran')} onClick={close} />
    </div>
    <div className="min-h-0 space-y-5 overflow-auto p-5">
      {error && <p role="alert" className="rounded-[12px] bg-no-soft p-3 font-semibold text-no">{error}</p>}
      {!current && phase === 'edit' && <form id="registrationForm" onSubmit={review} className="space-y-4">
        <p className="text-muted">{t('Your details are saved when you choose Register and continue. Reloading clears an unsubmitted draft.', 'Butiran disimpan apabila anda memilih Daftar dan teruskan. Muat semula memadam draf yang belum diserahkan.')}</p>
        <label className="block space-y-1"><b>{t('Full name', 'Nama penuh')}</b><input className={input} autoComplete="off" name="patient-name" value={draft.full_name} required maxLength={150} onChange={e => patch({ full_name: e.target.value })} /></label>
        <label className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line p-3"><input type="checkbox" checked={draft.needs_help} onChange={e => patch({ needs_help: e.target.checked, ic_number: e.target.checked ? '' : draft.ic_number })} />{t('I don’t have an IC', 'Saya tiada IC')}</label>
        {!draft.needs_help && <label className="block space-y-1"><b>{t('IC number', 'Nombor IC')}</b><input className={input} autoComplete="off" name="patient-ic" value={draft.ic_number} required maxLength={32} onChange={e => patch({ ic_number: e.target.value })} aria-describedby="ic-help" /><small id="ic-help" className="block text-muted">{t('12 digits. For testing, use a fictional ID such as TEST-PATIENT01.', '12 digit. Untuk ujian, guna ID rekaan seperti TEST-PATIENT01.')}</small></label>}
        <label className="block space-y-1"><b>{t('Preferred language', 'Bahasa pilihan')}</b><select className={input} value={draft.preferred_language} onChange={e => patch({ preferred_language: e.target.value as 'en' | 'bm' })}><option value="en">English</option><option value="bm">Bahasa Malaysia</option></select></label>
      </form>}
      {!current && phase === 'review' && <section className="space-y-4">
        <h3 className="text-xl">{t('Check your registration details', 'Semak butiran pendaftaran')}</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-3 rounded-[16px] bg-surface-2 p-4"><dt>{t('Name', 'Nama')}</dt><dd className="font-bold">{draft.full_name}</dd><dt>IC</dt><dd>{draft.needs_help ? t('Not provided', 'Tidak diberikan') : draft.ic_number}</dd><dt>{t('Language', 'Bahasa')}</dt><dd>{draft.preferred_language === 'en' ? 'English' : 'Bahasa Malaysia'}</dd></dl>
        <p>{t('If these details are correct, register and continue to your symptoms or pain report.', 'Jika butiran betul, daftar dan teruskan ke laporan simptom atau sakit anda.')}</p>
        {hasAnswers && <label className="flex min-h-12 items-start gap-3 rounded-[12px] bg-brand-soft p-3"><input type="checkbox" className="mt-1" checked={answersMine} disabled={busy} onChange={e => setAnswersMine(e.target.checked)} />{t('The temporary pain reports and messages on this device are mine.', 'Laporan sakit dan mesej sementara pada peranti ini milik saya.')}</label>}
      </section>}
      {current && <section className="space-y-4 text-center">
        <p role="status" className="text-xl font-bold text-yes">{t('Registration saved', 'Pendaftaran disimpan')}</p><p>{current.patient_name}</p><p className="text-5xl font-extrabold text-brand-ink">{current.queue_number}</p><p>{current.visit_date}</p>
        <p>{t('Continue with your symptoms or pain, then review and confirm your summary.', 'Teruskan dengan simptom atau sakit, kemudian semak dan sahkan ringkasan anda.')}</p>
        {!finishing ? <><div className="flex flex-wrap justify-center gap-3">
          <button className={btnPrimary} onClick={() => { close(); useBoard.getState().setModal('sym') }}>{t('Report symptoms', 'Lapor simptom')}</button>
          <button className={btnPrimary} onClick={() => { close(); useBoard.getState().setModal('pain') }}>{t('Report pain', 'Lapor sakit')}</button>
          <button className={btnAlt} onClick={() => set({ registrationOpen: false, summaryOpen: true })}>{t('Review my summary', 'Semak ringkasan saya')}</button>
          <button className={btnAlt} onClick={close}>{t('Continue to AAC board', 'Teruskan ke papan AAC')}</button>
        </div><button className="min-h-12 underline text-muted" onClick={() => setFinishing(true)}>{t('Finish patient session', 'Tamatkan sesi pesakit')}</button></> : <div className="space-y-3 rounded-[12px] bg-surface-2 p-4">
          <p>{t('Finish this session and clear the screen? Unsaved answers will be cleared. Saved reports remain in the database.', 'Tamatkan sesi dan kosongkan skrin? Jawapan belum disimpan akan dipadam. Laporan tersimpan kekal dalam pangkalan data.')}</p>
          <button className={btnPrimary} disabled={busy} onClick={() => void finish()}>{busy ? t('Please wait…', 'Sila tunggu…') : t('Finish and clear device', 'Tamat dan kosongkan peranti')}</button>
          <button className={`${btnAlt} ml-2`} disabled={busy} onClick={() => setFinishing(false)}>{t('Keep this session', 'Kekalkan sesi ini')}</button>
        </div>}
      </section>}
    </div>
    <div className={sheetFoot}>
      {!current && phase === 'edit' && <button className={btnPrimary} type="submit" form="registrationForm">{t('Continue to review', 'Teruskan untuk semakan')}</button>}
      {!current && phase === 'review' && <><button className={btnAlt} disabled={busy} onClick={() => { setError(''); setAnswersMine(false); set({ registrationPhase: 'edit', registrationRequestId: crypto.randomUUID() }) }}>{t('Edit details', 'Ubah butiran')}</button><button className={btnPrimary} disabled={busy || (hasAnswers && !answersMine)} onClick={() => void register()}>{busy ? t('Registering…', 'Mendaftar…') : t('Register and continue', 'Daftar dan teruskan')}</button></>}
    </div>
  </Sheet>
}
