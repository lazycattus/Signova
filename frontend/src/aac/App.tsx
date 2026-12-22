import { useEffect } from 'react'
import { NurseGate } from './components/NurseGate.tsx'
import { useVisit } from './visitStore.ts'
import { RegistrationModal } from './components/RegistrationModal.tsx'
import { PatientSummary } from './components/PatientSummary.tsx'
import { VisitTools } from './components/VisitTools.tsx'
import { useBoard } from './store.ts'
import { cancelSpeech } from './lib/speech.ts'
import { applySignHandoff } from './lib/signHandoff.ts'
import { preloadBody } from './lib/preload.ts'
import { Board } from './components/Board.tsx'
import { Composer } from './components/Composer.tsx'
import { IconSprite } from './components/Icon.tsx'
import { FlowModal, PainModal } from './components/Modals.tsx'
import { Alarm, BigDrawing, ClerkView, Footer, NotesDrawer, Toast } from './components/Overlays.tsx'
import { GuideDrawer, IdleGuard } from './components/Guide.tsx'
import { StaffView } from './components/StaffView.tsx'
import { TopBar } from './components/TopBar.tsx'

// Layout idea: fixed zones that never move (message on top, quick replies on the left,
// Emergency bottom-right); only the card area changes.
export function App() {
  const registrationOpen = useVisit(s => s.registrationOpen)
  const summaryOpen = useVisit(s => s.summaryOpen)
  const notes = useBoard(s => s.notes)
  const modal = useBoard(s => s.modal)
  const staffOpen = useBoard(s => s.staffOpen)
  const alarm = useBoard(s => s.alarm)
  const clerk = useBoard(s => s.clerk)
  const guide = useBoard(s => s.guide)
  const bigImage = useBoard(s => s.bigImage)

  // Opened inside the sign recognition page (Module A) as a pop-up: show only the pain form, summary and
  // registration (no board), and tell the parent page when they are all closed.
  const embedded = new URLSearchParams(window.location.search).get('embed') === 'sign'
  useEffect(() => {
    if (!embedded) return
    document.documentElement.style.background = 'transparent'
    document.body.style.background = 'transparent'
  }, [embedded])
  useEffect(() => {
    if (!embedded) return
    // Wait a moment: "Edit pain report" closes the summary and opens the pain form in the same click.
    const id = setTimeout(() => {
      const v = useVisit.getState(), b = useBoard.getState()
      if (!v.summaryOpen && !v.registrationOpen && !b.modal) window.parent.postMessage({ type: 'signova-sign-report-closed', saved: v.confirmation?.version != null }, window.location.origin)
    }, 300)
    return () => clearTimeout(id)
  }, [embedded, summaryOpen, registrationOpen, modal])

  // Coming from the sign recognition page (Module A)? Take over what the patient signed, once.
  useEffect(() => { applySignHandoff() }, [])

  // Warm the 3D pain map while the board is idle.
  useEffect(() => {
    if (!('requestIdleCallback' in window)) { const t = setTimeout(preloadBody, 2000); return () => clearTimeout(t) } // older Safari
    const id = requestIdleCallback(preloadBody, { timeout: 4000 })
    return () => cancelIdleCallback(id)
  }, [])


  useEffect(() => {
    window.addEventListener('pagehide', cancelSpeech)
    return () => window.removeEventListener('pagehide', cancelSpeech)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const s = useBoard.getState()
      if (useVisit.getState().registrationOpen) return
      if (useVisit.getState().summaryOpen) { useVisit.getState().set({ summaryOpen: false }); return }
      if (s.modal) s.setModal(null)
      else if (s.staffOpen) s.setStaffOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <div className={embedded ? 'hidden' : 'grid h-full min-w-0 grid-rows-[auto_auto_auto_1fr_auto] max-md:h-auto max-md:min-h-full'}>
        <TopBar />
        <VisitTools />
        <Composer />
        <Board />
        <Footer />
      </div>
      {modal === 'pain' && <PainModal />}
      {modal && modal !== 'pain' && modal !== 'register' && <FlowModal key={modal} k={modal} />}
      {(registrationOpen || modal === 'register') && <RegistrationModal />}
      {summaryOpen && !registrationOpen && !modal && <PatientSummary />}
      {clerk && <ClerkView />}
      {guide && <GuideDrawer />}
      <IdleGuard />
      {staffOpen && (
  <NurseGate>
    <StaffView />
  </NurseGate>
)}
      {bigImage && <BigDrawing src={bigImage} />}
      {alarm && <Alarm />}
      {notes && <NotesDrawer />}
      <Toast />
      <IconSprite />
    </>
  )
}
