// Supervisor rule: every communication is at least one simple sentence.
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSentence, SIGNS } from './bimSentence.js'

const ids = Object.keys(SIGNS)
const isSentence = (s) => typeof s === 'string' && s.length > 3 && /[.?!]$/.test(s) && /^[A-Z]/.test(s)

test('there are 71 signs', () => assert.equal(ids.length, 71))

test('every sign alone gives a sentence in English and Malay', () => {
  for (const id of ids) {
    const s = buildSentence([id])
    assert.ok(s && isSentence(s.en) && isSentence(s.bm), `${id}: ${JSON.stringify(s)}`)
  }
})

test('every pair of signs gives a sentence in English and Malay', () => {
  for (const a of ids) for (const b of ids) {
    if (a === b) continue
    const s = buildSentence([a, b])
    assert.ok(s && isSentence(s.en) && isSentence(s.bm), `${a}+${b}: ${JSON.stringify(s)}`)
  }
})

test('yes / no answers read correctly', () => {
  assert.equal(buildSentence(['yes', 'doctor']).en, 'Yes, I need the doctor.')
  assert.equal(buildSentence(['yes', 'doctor']).bm, 'Ya, saya perlukan doktor.')
  assert.equal(buildSentence(['no', 'medicine']).en, 'I do not need medicine.')
  assert.equal(buildSentence(['yes', 'fever']).en, 'Yes, I have a fever.')
  assert.equal(buildSentence(['no', 'fever']).en, 'I do not have a fever.')
  assert.equal(buildSentence(['no', 'head']).en, 'No, it hurts in my head.')
})

test('sign order does not matter', () => {
  assert.deepEqual(buildSentence(['last_night', 'head', 'pain']), buildSentence(['pain', 'head', 'last_night']))
  assert.equal(buildSentence(['pain', 'head', 'last_night']).en, 'I have had pain in my head since last night.')
})

test('a time or intensity sign alone is a full sentence', () => {
  assert.equal(buildSentence(['today']).en, 'It is happening today.')
  assert.equal(buildSentence(['very']).en, 'It is very bad.')
})

test('saya / awak / dia change who the sentence is about', () => {
  assert.equal(buildSentence(['saya', 'pain']).en, 'I am in pain.') // saya is not said twice
  assert.equal(buildSentence(['saya', 'fever']).bm, 'Saya demam.')
})

test('a person sign alone, or with a sentence that does not use it, still says something', () => {
  assert.equal(buildSentence(['saya']).en, 'This is about me.')
})

test('help desk sentences', () => {
  const en = (w) => buildSentence(w).en
  const bm = (w) => buildSentence(w).bm
  assert.equal(en(['appointment']), 'I have an appointment.')
  assert.equal(bm(['appointment']), 'Saya ada temu janji.')
  assert.equal(en(['appointment', 'morning']), 'My appointment is in the morning.')
  assert.equal(bm(['appointment', 'morning']), 'Temu janji saya pada waktu pagi.')
  assert.equal(en(['appointment', 'afternoon']), 'My appointment is in the afternoon.')
  assert.equal(en(['appointment', 'evening']), 'My appointment is in the evening.')
  assert.equal(bm(['appointment', 'evening']), 'Temu janji saya pada waktu petang.')
  assert.equal(bm(['appointment', 'afternoon']), 'Temu janji saya pada waktu tengah hari.')
  assert.equal(en(['appointment', 'tomorrow']), 'My appointment is tomorrow.')
  assert.equal(en(['appointment', 'when']), 'When is my appointment?')
  assert.equal(bm(['appointment', 'when']), 'Bila temu janji saya?')
  assert.equal(en(['no', 'appointment']), 'I do not have an appointment.')
  assert.equal(en(['register']), 'I want to register.')
  assert.equal(en(['register', 'where']), 'Where can I register?')
  assert.equal(bm(['register', 'where']), 'Di mana saya boleh mendaftar?')
  assert.equal(en(['pharmacy', 'where']), 'Where is the pharmacy?')
  assert.equal(bm(['pharmacy', 'where']), 'Di mana farmasi?')
  assert.equal(en(['wait']), 'I will wait.')
  assert.equal(en(['wait', 'when']), 'How long must I wait?')
  assert.equal(en(['toilet', 'where']), 'Where is the toilet?')
  assert.equal(bm(['toilet', 'where']), 'Tandas di mana?')
})

test('the examples from the supervisor / patient', () => {
  assert.equal(buildSentence(['pain', 'last_night']).bm, 'Saya sakit sejak semalam.')
  assert.equal(buildSentence(['pain', 'last_night']).en, 'I have been in pain since last night.')
  assert.equal(buildSentence(['fever', 'last_night']).en, 'I have had a fever since last night.')
  assert.equal(buildSentence(['dizzy', 'last_night']).en, 'I have felt dizzy since last night.')
  assert.equal(buildSentence(['no', 'fever', 'last_night']).en, 'I have not had a fever since last night.')
})

test('intensity comes before the time', () => {
  assert.equal(buildSentence(['pain', 'very', 'last_night']).en, 'I have been in pain very much since last night.')
  assert.equal(buildSentence(['pain', 'very', 'last_night']).bm, 'Saya sakit sangat sejak semalam.')
})

test('link words: ada (have), mahu (want), perlu (need), sejak (since)', () => {
  const en = (w) => buildSentence(w).en
  const bm = (w) => buildSentence(w).bm
  assert.equal(en(['saya', 'mahu', 'water']), 'I want water.')
  assert.equal(bm(['saya', 'mahu', 'water']), 'Saya mahu air.')
  assert.equal(en(['saya', 'perlu', 'doctor']), 'I need the doctor.')
  assert.equal(en(['saya', 'ada', 'appointment', 'morning']), 'My appointment is in the morning.')
  assert.equal(en(['pain', 'sejak', 'morning']), 'I have been in pain since this morning.')
  assert.equal(bm(['pain', 'sejak', 'morning']), 'Saya sakit sejak pagi tadi.')
  assert.equal(bm(['pain', 'sejak', 'last_night']), 'Saya sakit sejak semalam.')
  assert.equal(en(['mahu', 'appointment']), 'I want an appointment.')
  assert.equal(en(['sejak']), 'Since when?')
  assert.equal(en(['mahu']), 'I want something.')
  assert.equal(en(['no', 'perlu']), 'I do not need anything.')
})

test('betul / salah / belum / belum pernah / menyakitkan / susah', () => {
  assert.equal(buildSentence(['correct']).en, 'That is correct.')
  assert.equal(buildSentence(['wrong']).bm, 'Salah.')
  assert.equal(buildSentence(['not_yet']).en, 'Not yet.')
  assert.equal(buildSentence(['never']).bm, 'Belum pernah.')
  assert.equal(buildSentence(['painful']).en, 'I find it painful.')
  assert.equal(buildSentence(['breathe', 'difficult']).en, 'I have difficulty breathing.') // not said twice
})

test('"last night" is signed semalam + malam: malam next to semalam does not mean "at night"', () => {
  assert.equal(buildSentence(['saya', 'pain', 'last_night', 'night']).en, 'I have been in pain since last night.')
  assert.equal(buildSentence(['night', 'last_night', 'saya', 'pain']).en, 'I have been in pain since last night.')
  assert.equal(buildSentence(['last_night', 'night']).en, 'It started last night.')
  assert.equal(buildSentence(['saya', 'pain', 'night']).en, 'I am in pain at night.') // malam alone still means night
})

test('hello comes first in the sentence', () => {
  assert.equal(buildSentence(['hello']).en, 'Hello.')
  assert.equal(buildSentence(['saya', 'ada', 'appointment', 'hello']).en, 'Hello. I have an appointment.')
  assert.equal(buildSentence(['hello', 'saya', 'ada', 'appointment']).bm, 'Helo. Saya ada temu janji.')
})

test('new symptoms, body parts and emergencies make sentences', () => {
  assert.equal(buildSentence(['saya', 'diarrhea']).en, 'I have diarrhoea.')
  assert.equal(buildSentence(['saya', 'rash', 'arm']).en.includes('rash'), true)
  assert.equal(buildSentence(['saya', 'pain', 'throat']).en, 'I have pain in my throat.')
  assert.equal(buildSentence(['saya', 'bleeding', 'last_night']).en, 'I have been bleeding since last night.')
  assert.equal(buildSentence(['saya', 'faint']).en, 'I feel faint.')
  assert.equal(buildSentence(['saya', 'tired']).bm, 'Saya letih.')
  assert.equal(buildSentence(['accident']).en, 'There has been an accident!')
  assert.equal(buildSentence(['eye']).en, 'It hurts in my eye.')
})
