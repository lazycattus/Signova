// The healthcare help desk BIM signs (71: the 37 of SRS v2 + saya + help desk words + link words + extra symptoms/body parts) and a simple sentence builder.
// ids and slots match SIGNS_BY_SLOT in ml/collect_data.py, so the classifier output
// (a sign id) can be passed straight into buildSentence() later.

// [id, Malay label, English label]
const RAW = {
  symptom: [
    ['pain', 'sakit', 'pain'], ['dizzy', 'pening', 'dizzy'], ['breathe', 'bernafas', 'breathe'],
    ['headache', 'sakit kepala', 'headache'], ['fever', 'demam', 'fever'], ['allergy', 'alahan', 'allergy'],
    ['hungry', 'lapar', 'hungry'], ['vomit', 'muntah', 'vomit'], ['cough', 'batuk', 'cough'], ['cold', 'selesema', 'cold'],
    ['painful', 'menyakitkan', 'painful'], ['difficult', 'susah', 'difficult'],
    ['diarrhea', 'cirit-birit', 'diarrhoea'], ['rash', 'ruam', 'rash'], ['bleeding', 'berdarah', 'bleeding'],
    ['wound', 'luka', 'wound'], ['swelling', 'bengkak', 'swelling'], ['tired', 'letih', 'tired'], ['faint', 'pengsan', 'faint'],
  ],
  body: [
    ['head', 'kepala', 'head'], ['chest', 'dada', 'chest'], ['stomach', 'perut', 'stomach'],
    ['back', 'belakang', 'back'], ['leg', 'kaki', 'leg'], ['hand', 'tangan', 'hand'],
    ['throat', 'tekak', 'throat'], ['eye', 'mata', 'eye'], ['ear', 'telinga', 'ear'], ['tooth', 'gigi', 'tooth'],
    ['neck', 'leher', 'neck'], ['arm', 'lengan', 'arm'],
  ],
  time: [
    ['today', 'hari ini', 'today'], ['last_night', 'semalam', 'last night'],
    ['morning', 'pagi', 'morning'], ['night', 'malam', 'night'],
    ['afternoon', 'tengah hari', 'afternoon'], ['evening', 'petang', 'evening'], ['tomorrow', 'esok', 'tomorrow'],
  ],
  intensity: [['a_little', 'sedikit', 'a little'], ['very', 'sangat', 'very']],
  need: [
    ['doctor', 'doktor', 'doctor'], ['nurse', 'jururawat', 'nurse'], ['medicine', 'ubat', 'medicine'],
    ['water', 'air', 'water'], ['toilet', 'tandas', 'toilet'],
  ],
  question: [['what', 'apa', 'what'], ['when', 'bila', 'when'], ['where', 'di mana', 'where']],
  reply: [['yes', 'ya', 'yes'], ['no', 'tidak', 'no'], ['repeat', 'ulang', 'repeat'], ['thank_you', 'terima kasih', 'thank you'],
    ['correct', 'betul', 'correct'], ['wrong', 'salah', 'wrong'], ['not_yet', 'belum', 'not yet'], ['never', 'belum pernah', 'never'],
    ['hello', 'helo', 'hello']],
  emergency: [['emergency', 'kecemasan', 'emergency'], ['help', 'tolong', 'help'], ['ambulance', 'ambulans', 'ambulance'], ['stop', 'berhenti', 'stop'], ['accident', 'kemalangan', 'accident']],
  subject: [['saya', 'saya', 'I']], // BIM points to the person (awak and dia were removed from the vocabulary; the code below still understands them)
  link: [['ada', 'ada', 'have'], ['mahu', 'mahu', 'want'], ['perlu', 'perlu', 'need'], ['sejak', 'sejak', 'since']], // BIM signs these word by word
  service: [['appointment', 'temu janji', 'appointment'], ['register', 'daftar', 'register'], ['pharmacy', 'farmasi', 'pharmacy'], ['wait', 'tunggu', 'wait']], // help desk
}

export const SIGNS = {}
for (const [slot, list] of Object.entries(RAW)) {
  for (const [id, bm, en] of list) SIGNS[id] = { id, slot, bm, en }
}

// Chip colours per slot (full class names so Tailwind can see them).
export const SLOT_STYLE = {
  symptom: { label: 'Symptom', ms: 'Gejala', box: 'border-red-400 bg-red-50', tag: 'text-red-600' },
  body: { label: 'Body', ms: 'Badan', box: 'border-purple-400 bg-purple-50', tag: 'text-purple-700' },
  time: { label: 'Time', ms: 'Masa', box: 'border-blue-400 bg-blue-50', tag: 'text-blue-700' },
  intensity: { label: 'Intensity', ms: 'Tahap', box: 'border-orange-400 bg-orange-50', tag: 'text-orange-700' },
  need: { label: 'Need', ms: 'Keperluan', box: 'border-teal-500 bg-teal-50', tag: 'text-teal-700' },
  question: { label: 'Question', ms: 'Soalan', box: 'border-amber-400 bg-amber-50', tag: 'text-amber-700' },
  reply: { label: 'Reply', ms: 'Jawapan', box: 'border-slate-400 bg-slate-50', tag: 'text-slate-600' },
  emergency: { label: 'Emergency', ms: 'Kecemasan', box: 'border-red-600 bg-red-100', tag: 'text-red-700' },
  subject: { label: 'Who', ms: 'Siapa', box: 'border-sky-400 bg-sky-50', tag: 'text-sky-700' },
  link: { label: 'Link word', ms: 'Kata hubung', box: 'border-lime-500 bg-lime-50', tag: 'text-lime-700' },
  service: { label: 'Help desk', ms: 'Kaunter', box: 'border-indigo-400 bg-indigo-50', tag: 'text-indigo-700' },
}

// How each symptom reads in a sentence: Malay after "Saya", English after "I",
// plus the negative form (used when the patient also signs NO).
const SYMPTOM = {
  pain: { bm: 'sakit', en: 'am in pain', nbm: 'tidak sakit', nen: 'am not in pain' },
  dizzy: { bm: 'pening', en: 'feel dizzy', nbm: 'tidak pening', nen: 'do not feel dizzy' },
  breathe: { bm: 'sukar bernafas', en: 'have difficulty breathing', nbm: 'tidak sukar bernafas', nen: 'have no difficulty breathing' },
  headache: { bm: 'sakit kepala', en: 'have a headache', nbm: 'tidak sakit kepala', nen: 'do not have a headache' },
  fever: { bm: 'demam', en: 'have a fever', nbm: 'tidak demam', nen: 'do not have a fever' },
  allergy: { bm: 'ada alahan', en: 'have an allergy', nbm: 'tiada alahan', nen: 'have no allergy' },
  hungry: { bm: 'lapar', en: 'am hungry', nbm: 'tidak lapar', nen: 'am not hungry' },
  vomit: { bm: 'muntah', en: 'am vomiting', nbm: 'tidak muntah', nen: 'am not vomiting' },
  cough: { bm: 'batuk', en: 'have a cough', nbm: 'tidak batuk', nen: 'do not have a cough' },
  cold: { bm: 'selesema', en: 'have a cold', nbm: 'tidak selesema', nen: 'do not have a cold' },
  painful: { bm: 'rasa menyakitkan', en: 'find it painful', nbm: 'tidak rasa menyakitkan', nen: 'do not find it painful' },
  difficult: { bm: 'rasa susah', en: 'find it difficult', nbm: 'tidak rasa susah', nen: 'do not find it difficult' },
  diarrhea: { bm: 'cirit-birit', en: 'have diarrhoea', nbm: 'tidak cirit-birit', nen: 'do not have diarrhoea' },
  rash: { bm: 'ada ruam', en: 'have a rash', nbm: 'tiada ruam', nen: 'do not have a rash' },
  bleeding: { bm: 'berdarah', en: 'am bleeding', nbm: 'tidak berdarah', nen: 'am not bleeding' },
  wound: { bm: 'ada luka', en: 'have a wound', nbm: 'tiada luka', nen: 'have no wound' },
  swelling: { bm: 'ada bengkak', en: 'have swelling', nbm: 'tiada bengkak', nen: 'have no swelling' },
  tired: { bm: 'letih', en: 'am tired', nbm: 'tidak letih', nen: 'am not tired' },
  faint: { bm: 'rasa hendak pengsan', en: 'feel faint', nbm: 'tidak rasa hendak pengsan', nen: 'do not feel faint' },
}

const TIME = {
  today: ['hari ini', 'today'],
  last_night: ['sejak semalam', 'since last night'],
  morning: ['pagi tadi', 'this morning'],
  night: ['pada waktu malam', 'at night'],
  afternoon: ['pada waktu tengah hari', 'in the afternoon'],
  evening: ['pada waktu petang', 'in the evening'],
  tomorrow: ['esok', 'tomorrow'],
}

const NEED = {
  doctor: ['doktor', 'the doctor'], nurse: ['jururawat', 'the nurse'], medicine: ['ubat', 'medicine'],
  water: ['air', 'water'], toilet: ['tandas', 'the toilet'],
}

const REPLY = {
  yes: ['Ya.', 'Yes.'], no: ['Tidak.', 'No.'], repeat: ['Sila ulang.', 'Please repeat.'], thank_you: ['Terima kasih.', 'Thank you.'],
  correct: ['Betul.', 'That is correct.'], wrong: ['Salah.', 'That is wrong.'], not_yet: ['Belum.', 'Not yet.'], never: ['Belum pernah.', 'Never.'], hello: ['Helo.', 'Hello.'],
}

const EMERGENCY = {
  emergency: ['Kecemasan!', 'Emergency!'], help: ['Tolong saya!', 'Help me!'],
  ambulance: ['Panggil ambulans!', 'Call an ambulance!'], stop: ['Berhenti.', 'Stop.'],
  accident: ['Ada kemalangan!', 'There has been an accident!'],
}

// Who the sentence is about. Saya is the default (and is not repeated if signed).
const PERSON = {
  saya: { bm: 'Saya', en: 'I', poss: 'my', about: ['Ini tentang saya.', 'This is about me.'] },
  awak: { bm: 'Awak', en: 'You', poss: 'your', about: ['Ini tentang awak.', 'This is about you.'] },
  dia: { bm: 'Dia', en: 'He or she', poss: 'his or her', about: ['Ini tentang dia.', 'This is about him or her.'] },
}

// "since last night" needs the present perfect: "I am in pain" -> "I have been in pain since last night."
function sincePerfect(text) {
  const rules = [
    [/^am not /, 'have not been '],
    [/^am /, 'have been '],
    [/^do not find /, 'have not found '],
    [/^find /, 'have found '],
    [/^do not feel /, 'have not felt '],
    [/^feel /, 'have felt '],
    [/^do not have /, 'have not had '],
    [/^have no /, 'have had no '],
    [/^have /, 'have had '],
  ]
  for (const [pattern, replacement] of rules) if (pattern.test(text)) return text.replace(pattern, replacement) // first match only
  return text
}

// The English verbs above are written for "I". This changes them for "you" and "he or she".
function agree(text, who) {
  const third = who === 'dia'
  let out = text.replace(/\bmy\b/g, PERSON[who].poss)
  if (who === 'saya') return out
  out = out
    .replace(/^am not /, third ? 'is not ' : 'are not ')
    .replace(/^am /, third ? 'is ' : 'are ')
    .replace(/^do not /, third ? 'does not ' : 'do not ')
    .replace(/^have /, third ? 'has ' : 'have ')
    .replace(/^feel /, third ? 'feels ' : 'feel ')
    .replace(/^find /, third ? 'finds ' : 'find ')
  return out
}

// One line for a need. negative = the person signed NO ("Do you need medicine?" "No.")
function needLine(id, who, negative, want = false) {
  const [nb, ne] = NEED[id]
  const P = PERSON[who]
  if (want && id !== 'toilet') { // "mahu" (want) was signed: "I want water."
    const w = who === 'dia' ? (negative ? 'does not want' : 'wants') : negative ? 'do not want' : 'want'
    return [`${P.bm} ${negative ? 'tidak ' : ''}mahu ${nb}.`, `${P.en} ${w} ${ne}.`]
  }
  const verb = who === 'dia' ? (negative ? 'does not need' : 'needs') : negative ? 'do not need' : 'need'
  const bm = id === 'toilet' ? `${P.bm} ${negative ? 'tidak ' : ''}perlu ke tandas.` : `${P.bm} ${negative ? 'tidak ' : ''}perlukan ${nb}.`
  return [bm, `${P.en} ${verb} ${ne}.`]
}

// A sign alone still has to make a full sentence (supervisor rule: every communication is at least
// one simple sentence). These are used only when nothing else in the message gives the sentence.
const TIME_ALONE = {
  today: ['Ia berlaku hari ini.', 'It is happening today.'],
  last_night: ['Ia bermula sejak semalam.', 'It started last night.'],
  morning: ['Ia bermula pagi tadi.', 'It started this morning.'],
  night: ['Ia berlaku pada waktu malam.', 'It happens at night.'],
  afternoon: ['Ia berlaku pada waktu tengah hari.', 'It happens in the afternoon.'],
  evening: ['Ia berlaku pada waktu petang.', 'It happens in the evening.'],
  tomorrow: ['Ia akan berlaku esok.', 'It will happen tomorrow.'],
}
const INTENSITY_ALONE = {
  very: ['Ia sangat teruk.', 'It is very bad.'],
  a_little: ['Ia sedikit sahaja.', 'It is only a little.'],
}
const QUESTION_ALONE = {
  what: ['Apa maksudnya?', 'What do you mean?'],
  when: ['Bila ia akan berlaku?', 'When will it happen?'],
  where: ['Di mana itu?', 'Where is that?'],
}
const REPLY_ALONE = {
  yes: ['Ya, betul.', 'Yes, that is right.'],
  no: ['Tidak, bukan begitu.', 'No, that is not right.'],
}


// Help desk words: appointment, register, pharmacy, wait.
// "When" a thing happens, used in sentences like "My appointment is in the morning."
const WHEN = {
  morning: ['pada waktu pagi', 'in the morning'],
  afternoon: ['pada waktu tengah hari', 'in the afternoon'],
  evening: ['pada waktu petang', 'in the evening'],
  night: ['pada waktu malam', 'at night'],
  today: ['hari ini', 'today'],
  tomorrow: ['esok', 'tomorrow'],
  last_night: ['semalam', 'last night'],
}
const subjectEn = (who) => (who === 'saya' ? 'I' : PERSON[who].en.toLowerCase()) // "when can I / you / he or she ..."

// One sentence for one help desk sign. question = the what / when / where sign (or undefined),
// negative = the person signed NO, timeSign = a time sign (morning, tomorrow...) or undefined.
function serviceLine(id, who, question, timeSign, negative, want = false) {
  const P = PERSON[who]
  const third = who === 'dia'
  const pbm = P.bm.toLowerCase()
  const subj = subjectEn(who)
  const t = WHEN[timeSign?.id]
  const q = question?.id // 'what' | 'when' | 'where'

  if (id === 'appointment') {
    if (q) {
      return [
        `${q === 'when' ? 'Bila' : q === 'where' ? 'Di mana' : 'Bagaimana dengan'} temu janji ${pbm}?`,
        `${q === 'when' ? 'When is' : q === 'where' ? 'Where is' : 'What about'} ${P.poss} appointment?`,
      ]
    }
    if (t && !negative) {
      return [`Temu janji ${pbm} ${t[0]}.`, `${cap(P.poss)} appointment ${timeSign.id === 'last_night' ? 'was' : 'is'} ${t[1]}.`]
    }
    if (want && !t) {
      const w = third ? (negative ? 'does not want' : 'wants') : negative ? 'do not want' : 'want'
      return [`${P.bm} ${negative ? 'tidak ' : ''}mahu temu janji.`, `${P.en} ${w} an appointment.`]
    }
    const have = third ? (negative ? 'does not have' : 'has') : negative ? 'do not have' : 'have'
    return [
      `${P.bm} ${negative ? 'tidak ' : ''}ada temu janji${t ? ` ${t[0]}` : ''}.`,
      `${P.en} ${have} an appointment${t ? ` ${t[1]}` : ''}.`,
    ]
  }

  if (id === 'register') {
    if (q) {
      return [
        `${q === 'when' ? 'Bila' : q === 'where' ? 'Di mana' : 'Bagaimana'} ${pbm} boleh mendaftar?`,
        `${q === 'when' ? 'When can' : q === 'where' ? 'Where can' : 'How can'} ${subj} register?`,
      ]
    }
    const want = third ? (negative ? 'does not want' : 'wants') : negative ? 'do not want' : 'want'
    return [
      `${P.bm} ${negative ? 'tidak ' : ''}mahu mendaftar${t ? ` ${t[0]}` : ''}.`,
      `${P.en} ${want} to register${t ? ` ${t[1]}` : ''}.`,
    ]
  }

  if (id === 'pharmacy') {
    if (q) {
      return q === 'when' ? ['Bila farmasi dibuka?', 'When does the pharmacy open?']
        : q === 'where' ? ['Di mana farmasi?', 'Where is the pharmacy?']
        : ['Bagaimana dengan farmasi?', 'What about the pharmacy?']
    }
    return [`${P.bm} ${negative ? 'tidak ' : ''}mencari farmasi.`, `${P.en} ${agree(negative ? 'am not looking for the pharmacy' : 'am looking for the pharmacy', who)}.`]
  }

  // wait
  if (q) {
    return [
      q === 'when' ? `Berapa lama ${pbm} perlu menunggu?` : q === 'where' ? `Di mana ${pbm} perlu menunggu?` : `Apa yang perlu ${pbm} tunggu?`,
      q === 'when' ? `How long must ${subj} wait?` : q === 'where' ? `Where should ${subj} wait?` : `What should ${subj} wait for?`,
    ]
  }
  return negative
    ? [`${P.bm} tidak mahu menunggu.`, `${P.en} ${third ? 'does not want' : 'do not want'} to wait.`]
    : [`${P.bm} akan menunggu.`, `${P.en} will wait.`]
}

// "sejak" (since) + a time sign: "I am in pain since this morning."
const SINCE = {
  last_night: ['sejak semalam', 'since last night'],
  morning: ['sejak pagi tadi', 'since this morning'],
  afternoon: ['sejak tengah hari tadi', 'since this afternoon'],
  evening: ['sejak petang tadi', 'since this evening'],
  today: ['sejak hari ini', 'since today'],
}

// A link word (ada = have, mahu = want, perlu = need) signed with nothing to link to: still a full sentence.
function linkAlone(id, who, negative) {
  const P = PERSON[who]
  const third = who === 'dia'
  if (id === 'sejak') return ['Sejak bila?', 'Since when?']
  const word = { ada: ['ada', 'have', 'has'], mahu: ['mahu', 'want', 'wants'], perlu: ['perlukan', 'need', 'needs'] }[id]
  const verb = negative ? (third ? `does not ${word[1]}` : `do not ${word[1]}`) : third ? word[2] : word[1]
  return [
    `${P.bm} ${negative ? 'tidak ' : ''}${id === 'perlu' && negative ? 'perlukan' : word[0]} ${negative ? 'apa-apa' : 'sesuatu'}.`,
    `${P.en} ${verb} ${negative ? 'anything' : 'something'}.`,
  ]
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
// "Saya demam." -> "saya demam." so it can follow "Ya, " ("I ..." keeps its capital)
const lowerFirst = (s) => (/^I[ '’]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))

// ids: the signed word ids in any order. Returns { bm, en } or null if nothing signed.
export function buildSentence(ids) {
  // BIM says "last night" as TWO signs: semalam + malam. So malam next to semalam is part of "last night",
  // not "at night" (and the order does not matter).
  const signs = ids.map((id) => SIGNS[id]).filter(Boolean).filter((sg) => !(sg.id === 'night' && ids.includes('last_night')))
  if (signs.length === 0) return null
  const of = (slot) => signs.filter((s) => s.slot === slot)

  const subjectSign = of('subject')[0]
  const who = subjectSign?.id ?? 'saya'
  const P = PERSON[who]

  const emergency = of('emergency')
  if (emergency.length) {
    const lines = emergency.map((s) => EMERGENCY[s.id])
    if (who === 'dia' && emergency.some((s) => s.id === 'help')) {
      return { bm: 'Tolong dia!', en: 'Help him or her!' } // a carer calling for help for someone else
    }
    return { bm: lines.map((l) => l[0]).join(' '), en: lines.map((l) => l[1]).join(' ') }
  }

  // "painful" next to "pain" and "difficult" next to "breathe" would say the same thing twice
  const allSymptoms = of('symptom')
  const symptoms = allSymptoms.filter((s) => !(s.id === 'painful' && allSymptoms.some((x) => x.id === 'pain')) && !(s.id === 'difficult' && allSymptoms.some((x) => x.id === 'breathe')))
  const needs = of('need')
  const question = of('question')[0]
  const body = of('body')[0]
  const timeSign = of('time')[0]
  const time = ids.includes('sejak') && SINCE[timeSign?.id] ? SINCE[timeSign.id] : TIME[timeSign?.id]
  const intensity = of('intensity')[0]
  const saidYes = ids.includes('yes')
  const saidNo = ids.includes('no')
  const negated = saidNo && symptoms.length > 0
  const bm = []
  const en = []
  let usedPerson = false // did a sentence use the person (I / you / he or she)?

  for (const sym of symptoms) {
    const t = SYMPTOM[sym.id]
    let b = negated ? t.nbm : t.bm
    let e = negated ? t.nen : t.en
    if (sym.id === 'pain' && body) {
      b = `${negated ? 'tidak ' : ''}sakit ${body.bm}`
      e = negated ? `have no pain in my ${body.en}` : `have pain in my ${body.en}`
    }
    if (intensity) { b += ` ${intensity.bm}`; e += intensity.id === 'very' ? ' very much' : ' a little' } // "very much" before the time
    if (time) { b += ` ${time[0]}`; e = (time[1].startsWith('since') ? sincePerfect(e) : e) + ` ${time[1]}` }
    bm.push(`${P.bm} ${b}.`)
    en.push(`${P.en} ${agree(e, who)}.`)
    usedPerson = true
  }

  // body part alone (no symptom): "It hurts in my head."
  if (!symptoms.length && body) {
    let b = `Sakit di bahagian ${body.bm}`
    let e = `It hurts in ${P.poss} ${body.en}`
    if (time) { b += ` ${time[0]}`; e += ` ${time[1]}` }
    if (intensity) { b += ` ${intensity.bm}`; e += intensity.id === 'very' ? ' very much' : ' a little' }
    bm.push(`${b}.`)
    en.push(`${e}.`)
    usedPerson = true
  }

  const negNeeds = saidNo && !question // "no" + a need = "I do not need ..."
  for (const n of needs) {
    const [nb, ne] = NEED[n.id]
    if (question) {
      bm.push(`${cap(nb)} ${question.bm}?`)
      en.push(question.id === 'when' ? `When is ${ne} coming?` : question.id === 'where' ? `Where is ${ne}?` : `What about ${ne}?`)
    } else {
      const [lb, le] = needLine(n.id, who, negNeeds, ids.includes('mahu'))
      bm.push(lb)
      en.push(le)
      usedPerson = true
    }
  }
  // help desk words: "I have an appointment.", "My appointment is in the morning.", "Where can I register?"
  const services = of('service')
  const negServices = saidNo && !question && !symptoms.length
  for (const sv of services) {
    const [lb, le] = serviceLine(sv.id, who, question, timeSign, negServices, ids.includes('mahu'))
    bm.push(lb)
    en.push(le)
    if (!question) usedPerson = true
  }
  const timeUsed = services.some((sv) => sv.id === 'appointment' || sv.id === 'register') // the time is already in that sentence

  if (question && !needs.length && !services.length && !bm.length) {
    bm.push(QUESTION_ALONE[question.id][0])
    en.push(QUESTION_ALONE[question.id][1])
  } else if (question && !needs.length && !services.length) {
    bm.push(`${cap(question.bm)}?`)
    en.push(`${cap(question.en)}?`)
  }

  // time / intensity with nothing to attach to: still say a full sentence
  if (!symptoms.length && !body && !timeUsed) {
    if (timeSign && !bm.length) { bm.push(TIME_ALONE[timeSign.id][0]); en.push(TIME_ALONE[timeSign.id][1]) }
    if (intensity) {
      if (!timeSign || bm.length) { bm.push(INTENSITY_ALONE[intensity.id][0]); en.push(INTENSITY_ALONE[intensity.id][1]) }
    }
  }

  // a link word (ada / mahu / perlu / sejak) with nothing to link to
  const link = of('link')[0]
  let linkUsedNo = false
  if (link && !bm.length) {
    linkUsedNo = saidNo && link.id !== 'sejak'
    const [lb, le] = linkAlone(link.id, who, linkUsedNo)
    bm.push(lb)
    en.push(le)
    if (link.id !== 'sejak') usedPerson = true
  }

  // yes / no: an answer in front of the sentence ("Yes, I have a fever."), a full sentence if alone
  const noUsed = negated || (negNeeds && needs.length > 0) || (services.length > 0 && negServices) || linkUsedNo
  const answer = saidYes ? 'yes' : saidNo && !noUsed ? 'no' : null
  if (answer) {
    if (bm.length) {
      bm[0] = `${answer === 'yes' ? 'Ya' : 'Tidak'}, ${lowerFirst(bm[0])}`
      en[0] = `${answer === 'yes' ? 'Yes' : 'No'}, ${lowerFirst(en[0])}`
    } else {
      bm.push(REPLY_ALONE[answer][0])
      en.push(REPLY_ALONE[answer][1])
    }
  } else if (saidNo && !bm.length) {
    bm.push(REPLY_ALONE.no[0]) // "no" alone after the rules above
    en.push(REPLY_ALONE.no[1])
  }

  for (const r of of('reply')) {
    if (r.id === 'yes' || r.id === 'no') continue // handled above
    if (r.id === 'hello') { bm.unshift(REPLY.hello[0]); en.unshift(REPLY.hello[1]); continue } // a greeting comes first
    bm.push(REPLY[r.id][0])
    en.push(REPLY[r.id][1])
  }

  // The person was signed but no sentence used it: say who it is about (nothing to add for "saya" with other words)
  if (subjectSign && !usedPerson && (!bm.length || who !== 'saya')) {
    bm.unshift(P.about[0])
    en.unshift(P.about[1])
  }

  return { bm: bm.join(' '), en: en.join(' ') }
}
