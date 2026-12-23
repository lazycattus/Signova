import test from 'node:test'
import assert from 'node:assert/strict'
import { answersFromEntries, painProblem, painSentence, summaryAnswers } from './visitSummary.js'

const e = (...words) => ({ words })

test('pain + body + time becomes a pain answer with a region, no score yet', () => {
  const [a] = answersFromEntries([e('saya', 'pain', 'chest', 'sejak', 'last_night')])
  assert.equal(a.kind, 'pain')
  assert.equal(a.pain.site, 'Chest')
  assert.equal(a.pain.score, null)
  assert.deepEqual(a.pain.region, { model_version: 'signova-body-v1', part: 'chest', sub: null, side: null })
  assert.match(a.pain.onset, /last night/i)
})

test('pain without a body sign needs a location from the patient', () => {
  const [a] = answersFromEntries([e('saya', 'pain')])
  assert.equal(a.kind, 'pain')
  assert.equal(painProblem(a.pain), 'place')
})

test('"a little" never becomes a pain score', () => {
  const [a] = answersFromEntries([e('saya', 'pain', 'head', 'a_little')])
  assert.equal(a.pain.score, null)
  assert.equal(painProblem(a.pain), 'score')
})

test('other symptoms are symptoms; a denied symptom is not', () => {
  const out = answersFromEntries([e('saya', 'fever'), e('no', 'dizzy')])
  assert.equal(out[0].kind, 'symptom')
  assert.match(out[0].say.en, /fever/)
  assert.equal(out[1].kind, 'answer')
})

test('needs and the appointment become messages, a lone hello is dropped', () => {
  const out = answersFromEntries([e('hello'), e('saya', 'ada', 'appointment'), e('saya', 'perlu', 'medicine')])
  assert.deepEqual(out.map((a) => a.kind), ['request', 'need'])
})

test('a bare yes to a known question becomes a full sentence', () => {
  const [a] = answersFromEntries([{ words: ['yes'], ask: { en: 'Do you have any allergies?', bm: 'Adakah anda mempunyai alahan?' } }])
  assert.equal(a.kind, 'answer')
  assert.equal(a.say.en, 'Yes, I have allergies.')
})

test('a sentence with a symptom and a need makes both', () => {
  const out = answersFromEntries([e('saya', 'fever', 'perlu', 'doctor')])
  assert.deepEqual(out.map((a) => a.kind), ['symptom', 'need'])
})

test('the same sentence twice is one answer', () => {
  assert.equal(answersFromEntries([e('saya', 'fever'), e('saya', 'fever')]).length, 1)
})

test('limbs need a side; a complete pain answer passes the backend rules', () => {
  const [a] = answersFromEntries([e('saya', 'pain')])
  a.pain.region = { model_version: 'signova-body-v1', part: 'leg', sub: null, side: null }
  a.pain.site = 'Leg'
  a.pain.score = 6
  assert.equal(painProblem(a.pain), 'side')
  a.pain.side = 'l'
  assert.equal(painProblem(a.pain), null)
  const [out] = summaryAnswers([a])
  assert.equal(out.pain.side, 'Left')
  assert.equal(out.pain.region.side, 'l')
  assert.equal(out.pain.score, 6)
  assert.match(painSentence(a.pain).en, /left leg, rated 6 out of 10/)
})

test('an incomplete pain answer cannot be saved', () => {
  const [a] = answersFromEntries([e('saya', 'pain', 'head')])
  assert.throws(() => summaryAnswers([a]), /pain:score/)
})

test('a pain with no place plus a pain with a place is one card', () => {
  const list = answersFromEntries([
    { words: ['saya', 'pain'], ask: null },
    { words: ['pain', 'chest'], ask: null },
  ])
  const pains = list.filter((a) => a.kind === 'pain')
  assert.equal(pains.length, 1)
  assert.equal(pains[0].pain.site, 'Chest')
})

test('"pain", then "chest" in the next message (answering Where is the pain?) fills the place', () => {
  const list = answersFromEntries([
    { words: ['saya', 'pain'], ask: null },
    { words: ['chest'], ask: { en: 'Where is the pain?', bm: 'Di mana sakit?' } },
    { words: ['sejak', 'last_night'], ask: { en: 'Since when?', bm: 'Sejak bila?' } },
  ])
  const pains = list.filter((a) => a.kind === 'pain')
  assert.equal(pains.length, 1)
  assert.equal(pains[0].pain.region.part, 'chest')
  assert.equal(pains[0].pain.onset, 'Since last night')
  assert.equal(list.some((a) => /chest/i.test(a.say.en) && a.kind === 'answer'), false)
})

test('NO to "any other symptoms?" becomes a full sentence from the question', () => {
  const list = answersFromEntries([{ words: ['no'], ask: { en: 'Do you have any other symptoms?', bm: 'Adakah anda ada gejala lain?' } }])
  assert.equal(list.length, 1)
  assert.equal(list[0].say.en, 'No, I do not have any other symptoms.')
  assert.equal(list[0].kind, 'answer')
})

test('YES / NO to an unknown or typed question is not guessed', () => {
  const list = answersFromEntries([{ words: ['no'], ask: { en: 'Is the pain better?', bm: 'Adakah sakit berkurang?' } }])
  assert.match(list[0].say.en, /answering/)
  assert.equal(list[0].kind, 'reply')
})

test('YES and NO together, or extra words, are not turned into an answer', async () => {
  const { answerToQuestion } = await import('./nurseQuestions.js')
  assert.equal(answerToQuestion('Do you have any allergies?', ['yes', 'no']), null)
  assert.equal(answerToQuestion('Do you have any allergies?', ['no', 'fever']), null)
  assert.equal(answerToQuestion('Do you have any allergies?', ['no', 'thank_you']).en, 'No, I do not have any allergies.')
})

test('the real pain sign (painful) also starts a pain answer with its place', () => {
  const [a] = answersFromEntries([e('saya', 'painful', 'chest')])
  assert.equal(a.kind, 'pain')
  assert.equal(a.pain.site, 'Chest')
})
