// Turns the signed conversation into the same "patient summary" the AAC board saves
// (Module B), so a signed visit shows up on the same nurse dashboard and in the same report.
//
// The report never guesses (Module B rule: "source messages only"). So:
//  - the words come only from signs the patient actually sent;
//  - a pain SCORE is never worked out from signs like "very": the patient taps it in the review step;
//  - a pain LOCATION comes only from a body sign (head, chest) or is picked by the patient.
//
// Answer shape = backend/visits.py summary_answers():
//   { kind, say: { en, bm }, pain?: { score, site, side, type, onset, region } }
import { SIGNS, buildSentence } from './bimSentence.js'
import { answerToQuestion } from './nurseQuestions.js'

// Body places the report understands (backend REPORT_REGIONS). `side` is needed for limbs.
export const PAIN_PLACES = [
  { part: 'head', en: 'Head', bm: 'Kepala', limb: false },
  { part: 'neck', en: 'Neck', bm: 'Leher', limb: false },
  { part: 'chest', en: 'Chest', bm: 'Dada', limb: false },
  { part: 'stomach', en: 'Stomach', bm: 'Perut', limb: false },
  { part: 'upperback', en: 'Upper back', bm: 'Belakang atas', limb: false },
  { part: 'lowerback', en: 'Lower back', bm: 'Belakang bawah', limb: false },
  { part: 'arm', en: 'Arm', bm: 'Lengan', limb: true },
  { part: 'hand', en: 'Hand', bm: 'Tangan', limb: true },
  { part: 'leg', en: 'Leg', bm: 'Kaki', limb: true },
  { part: 'foot', en: 'Foot', bm: 'Tapak kaki', limb: true },
]
export const PAIN_TYPES = ['Sharp', 'Dull', 'Burning', 'Throbbing', 'Cramping']
export const SIDE_LABEL = { l: 'Left', r: 'Right' }

const placeFor = (part) => PAIN_PLACES.find((p) => p.part === part) ?? null

// A sign body word (head / chest) -> report body place.
const BODY_PLACE = { head: 'head', chest: 'chest' }

const IGNORED_ALONE = new Set(['hello', 'saya', 'ada', 'mahu', 'perlu', 'sejak', 'repeat'])
const REPLY_IDS = new Set(['yes', 'no', 'correct', 'not_yet', 'thank_you'])

/** "since last night" style text for the pain onset, from the signed time word. */
function onsetFrom(words) {
  const time = words.find((w) => SIGNS[w]?.slot === 'time')
  if (!time) return null
  const s = buildSentence(['saya', 'pain', ...(words.includes('sejak') ? ['sejak'] : []), time])
  const m = s?.en.match(/(since .*|today|in the .*|at night|tomorrow|last night)\.$/i)
  return m ? m[1].replace(/^./, (c) => c.toUpperCase()) : SIGNS[time].en.replace(/^./, (c) => c.toUpperCase())
}

function say(words) {
  const s = buildSentence(words)
  return s ? { en: s.en, bm: s.bm } : null
}

/**
 * entries: [{ words: string[], ask?: { en, bm } }]  (one per sentence the patient sent;
 *          `ask` = the nurse's question the patient was answering)
 * returns the answers, in the order they were signed.
 */
export function answersFromEntries(entries) {
  const out = []
  // The patient often signs "pain", the nurse asks "Where is the pain?" and the patient signs "chest" in a NEW
  // message. So a body word, and a "since ..." time, also count when they come in a different message.
  const wordsOf = (e) => (e.words ?? []).filter((w) => SIGNS[w])
  const isPain = (w) => w === 'pain' || w === 'painful' // Sakit/Penyakit and Kesakitan both start the pain report
  const painAnywhere = entries.some((e) => wordsOf(e).some(isPain))
  const bodyAnywhere = entries.flatMap(wordsOf).find((w) => SIGNS[w].slot === 'body')
  const sinceEntry = entries.find((e) => wordsOf(e).includes('sejak') && wordsOf(e).some((w) => SIGNS[w].slot === 'time'))
  for (const entry of entries) {
    const words = (entry.words ?? []).filter((w) => SIGNS[w])
    if (words.length === 0) continue
    const slot = (w) => SIGNS[w].slot
    const symptoms = words.filter((w) => slot(w) === 'symptom')
    const body = words.find((w) => slot(w) === 'body') ?? (symptoms.some(isPain) ? bodyAnywhere : undefined)
    const times = words.filter((w) => slot(w) === 'time')
    const intensity = words.filter((w) => slot(w) === 'intensity')
    const polarity = words.filter((w) => w === 'no') // "no pain" must stay "no pain"
    const used = new Set()

    for (const sym of symptoms) {
      used.add(sym)
      const one = [...(polarity.length ? polarity : []), sym, ...(isPain(sym) && body ? [body] : []), ...intensity, ...times,
        ...(words.includes('sejak') ? ['sejak'] : []), 'saya']
      const text = say(one)
      if (!text) continue
      if (isPain(sym) && !polarity.length) {
        const place = placeFor(BODY_PLACE[body])
        out.push({
          kind: 'pain', say: text,
          // score stays null until the patient taps it; site/side may be filled in the review step
          pain: { score: null, site: place?.en ?? null, side: null, type: null, onset: onsetFrom(words) ?? (sinceEntry ? onsetFrom(wordsOf(sinceEntry)) : null),
            region: place ? { model_version: 'signova-body-v1', part: place.part, sub: null, side: null } : null },
        })
      } else {
        // "no" + a symptom ("I am not dizzy") is NOT a reported symptom, so it goes to the other messages
        out.push({ kind: polarity.length ? 'answer' : 'symptom', say: text })
      }
    }
    // A body word alone, answering "Where is the pain?", already went into the pain report.
    if (!symptoms.length && painAnywhere && body) used.add(body)
    if (symptoms.length) {
      used.add(body); intensity.forEach((w) => used.add(w)); times.forEach((w) => used.add(w)); polarity.forEach((w) => used.add(w))
    }

    // Whatever is left (a need, the appointment, yes / no, an emergency...) is one more message.
    const rest = words.filter((w) => !used.has(w))
    const meaningful = rest.filter((w) => !IGNORED_ALONE.has(w) && !(w === 'thank_you' && rest.length > 1))
    if (meaningful.length === 0) continue
    // YES / NO to a nurse question we know: the sentence comes from the question (never guessed).
    const contextual = entry.ask ? answerToQuestion(entry.ask.en, rest) : null
    const text = contextual ?? say(rest)
    if (!text) continue
    const isReply = meaningful.every((w) => REPLY_IDS.has(w))
    const emergency = meaningful.some((w) => slot(w) === 'emergency')
    const service = meaningful.some((w) => slot(w) === 'service')
    const need = meaningful.some((w) => slot(w) === 'need')
    let kind = contextual ? 'answer' : isReply ? 'reply' : emergency || service ? 'request' : need ? 'need' : 'answer'
    let line = text
    // A bare yes / no means nothing alone, so keep the nurse's question it answered.
    if (isReply && entry.ask && !contextual) {
      line = { en: `${text.en} (answering: "${entry.ask.en}")`, bm: `${text.bm} (menjawab: "${entry.ask.bm}")` }
    }
    out.push({ kind, say: line })
  }
  // The same sentence signed twice is one answer.
  const seen = new Set()
  const unique = out.filter((a) => {
    const key = `${a.kind}|${a.say.en}|${a.pain?.site ?? ''}|${a.pain?.onset ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  // A pain with no place ("I have pain") signed before "pain, chest" is the same pain: keep one card.
  const pains = unique.filter((a) => a.kind === 'pain')
  const placed = pains.filter((a) => a.pain.region)
  const dropped = new Set(placed.length ? pains.filter((a) => !a.pain.region) : pains.slice(1))
  for (const a of placed) {
    if (!a.pain.onset) a.pain.onset = pains.find((p) => dropped.has(p) && p.pain.onset)?.pain.onset ?? null
  }
  return unique.filter((a) => !dropped.has(a)).slice(0, 50)
}

/** Why a pain answer cannot be saved yet (null = fine). */
export function painProblem(pain) {
  if (!pain.site || !pain.region) return 'place'
  const place = placeFor(pain.region.part)
  if (place?.limb && !pain.side) return 'side'
  if (!Number.isInteger(pain.score) || pain.score < 0 || pain.score > 10) return 'score'
  return null
}

/** The sentence for a pain answer once the patient has filled it in (what the report prints). */
export function painSentence(pain) {
  const place = placeFor(pain.region?.part)
  const where = place ? `${pain.side ? `${SIDE_LABEL[pain.side].toLowerCase()} ` : ''}${place.en.toLowerCase()}` : pain.site
  const whereBm = place ? `${place.bm.toLowerCase()}${pain.side ? ` ${pain.side === 'l' ? 'kiri' : 'kanan'}` : ''}` : pain.site
  const type = pain.type ? `${pain.type.toLowerCase()} ` : ''
  return {
    en: `I have ${type}pain in my ${where}, rated ${pain.score} out of 10.`,
    bm: `Saya mengalami sakit pada ${whereBm}, tahap ${pain.score} daripada 10.`,
  }
}

/** Payload for POST /api/visits/current/summaries (answers part). Throws if a pain answer is incomplete. */
export function summaryAnswers(answers) {
  return answers.map((a) => {
    if (a.kind !== 'pain') return { kind: a.kind, say: a.say }
    const problem = painProblem(a.pain)
    if (problem) throw new Error(`pain:${problem}`)
    const place = placeFor(a.pain.region.part)
    const side = place.limb ? a.pain.side : null
    return {
      kind: 'pain',
      say: painSentence(a.pain),
      pain: {
        score: a.pain.score,
        site: place.en,
        side: side ? SIDE_LABEL[side] : null,
        type: a.pain.type || null,
        onset: a.pain.onset || null,
        region: { model_version: 'signova-body-v1', part: place.part, sub: null, side },
      },
    }
  })
}
