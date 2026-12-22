// When the nurse asks a yes / no question and the patient signs YES or NO, the sentence is made FROM THE QUESTION,
// so "NO" after "Do you have any other symptoms?" becomes "No, I do not have any other symptoms."
//
// Only questions listed here are understood. For any other question (or one the nurse typed) nothing is assumed:
// the bare sign stays a bare sign and the report keeps the question next to it.

const QA = {
  'Do you have any other symptoms?': {
    yes: { en: 'Yes, I have other symptoms.', bm: 'Ya, saya ada gejala lain.' },
    no: { en: 'No, I do not have any other symptoms.', bm: 'Tidak, saya tiada gejala lain.' },
  },
  'Do you have any allergies?': {
    yes: { en: 'Yes, I have allergies.', bm: 'Ya, saya ada alahan.' },
    no: { en: 'No, I do not have any allergies.', bm: 'Tidak, saya tiada alahan.' },
  },
  'Do you need anything else?': {
    yes: { en: 'Yes, I need something else.', bm: 'Ya, saya perlukan sesuatu yang lain.' },
    no: { en: 'No, I do not need anything else.', bm: 'Tidak, saya tidak perlukan apa-apa lagi.' },
  },
  'The doctor will see you now': {
    yes: { en: 'Yes, I understand.', bm: 'Ya, saya faham.' },
    no: { en: 'No, I do not understand. Please explain again.', bm: 'Tidak, saya tidak faham. Sila terangkan sekali lagi.' },
  },
  'Take this medicine after food': {
    yes: { en: 'Yes, I understand.', bm: 'Ya, saya faham.' },
    no: { en: 'No, I do not understand. Please explain again.', bm: 'Tidak, saya tidak faham. Sila terangkan sekali lagi.' },
  },
}

const YES_WORDS = new Set(['yes', 'correct'])
const FILLER = new Set(['thank_you'])

/**
 * The sentence for a yes / no answer to a known nurse question, or null when nothing can be said for sure
 * (unknown question, no yes / no sign, both yes and no, or other words mixed in).
 */
export function answerToQuestion(questionEn, words) {
  const qa = QA[questionEn]
  if (!qa) return null
  const core = (words ?? []).filter((w) => !FILLER.has(w))
  if (core.length === 0) return null
  if (!core.every((w) => YES_WORDS.has(w) || w === 'no')) return null
  const yes = core.some((w) => YES_WORDS.has(w))
  const no = core.includes('no')
  if (yes === no) return null
  return yes ? qa.yes : qa.no
}

export const isYesNoQuestion = (questionEn) => Boolean(QA[questionEn])
