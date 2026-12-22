// Hand-over from Module A (the sign recognition page) to this board.
//
// The patient signs in Module A. When they press "Finish and make my report", Module A stores what they
// signed in sessionStorage and opens this board. On start-up the board reads it ONCE and:
//   1. adds the signed sentences as normal chips (so they show in the same summary and report),
//   2. opens the normal pain form (body map, score, type) with the place and "since when" already filled in,
//   3. opens the normal "Review my summary" screen when the pain form closes.
// From there it is exactly the same flow, registration and report as the AAC board. Nothing is guessed:
// the pain score is always picked by the patient in the pain form.
import { useBoard } from '../store.ts'
import { useVisit } from '../visitStore.ts'
import type { Lang } from './types.ts'
import type { PainDraft } from './text.ts'

/** True when this board is open as the pop-up inside the sign recognition page. */
export const isSignEmbed = new URLSearchParams(window.location.search).get('embed') === 'sign'

const KEY = 'signova-sign-handoff'

type Say = { en: string; bm: string }
type Handoff = {
  lang: Lang
  answers: { kind: 'request' | 'need' | 'reply' | 'symptom' | 'feeling' | 'question' | 'answer' | 'typed'; say: Say }[]
  pain: { part: PainDraft['part']; sub: PainDraft['sub']; side: PainDraft['side']; onset: string | null } | null
}

let painPrefill: Partial<PainDraft> | null = null

/** The pain form calls this once when it opens, to start with what the patient signed. */
export function takePainPrefill(): Partial<PainDraft> | null {
  const p = painPrefill
  painPrefill = null
  return p
}

const short = (s: Say): Say => ({ en: s.en.replace(/[.!?]+$/, '').slice(0, 60), bm: s.bm.replace(/[.!?]+$/, '').slice(0, 60) })

export function applySignHandoff(): void {
  let h: Handoff | null = null
  try {
    const raw = window.sessionStorage.getItem(KEY)
    if (raw) { window.sessionStorage.removeItem(KEY); h = JSON.parse(raw) as Handoff }
  } catch { return } // storage off or bad data: the board just starts normally
  if (!h || !Array.isArray(h.answers)) return

  useBoard.setState({ lang: h.lang === 'bm' ? 'bm' : 'en' })
  const { addItem, setModal } = useBoard.getState()
  for (const a of h.answers) addItem({ kind: a.kind, say: a.say, short: short(a.say) }, 'Sign recognition', true)

  if (h.pain) {
    painPrefill = { part: h.pain.part, sub: h.pain.sub, side: h.pain.side, ...(h.pain.onset && { onset: h.pain.onset }) }
    setModal('pain')
    // When the pain form closes (saved or not), go straight to the summary.
    const stop = useBoard.subscribe((s, prev) => {
      if (prev.modal === 'pain' && s.modal === null) { useVisit.getState().set({ summaryOpen: true }); stop() }
    })
  } else {
    useVisit.getState().set({ summaryOpen: true })
  }
}
