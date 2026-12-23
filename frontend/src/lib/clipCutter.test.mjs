import test from 'node:test'
import assert from 'node:assert/strict'
import { ClipCutter, GAP_FRAMES, MARGIN, MIN_FRAMES, MAX_FRAMES, trimToHands } from './clipCutter.js'
import { FEATURE_COUNT } from './features.js'

const frame = (hand, mark = 0) => { const f = new Array(FEATURE_COUNT).fill(0); if (hand) f[0] = 0.5; f[FEATURE_COUNT - 1] = mark; return f }
const feed = (cutter, spec) => {
  const out = []
  let n = 0
  for (const [hand, count] of spec) for (let i = 0; i < count; i++) { const r = cutter.push(frame(hand, n++)); if (r.event) out.push(r) }
  return out
}

test('ten repeats with pauses give ten clips, each with a margin', () => {
  const spec = [[false, 10]]
  for (let i = 0; i < 10; i++) spec.push([true, 30], [false, 15])
  const events = feed(new ClipCutter(), spec)
  assert.equal(events.length, 10)
  assert.ok(events.every((e) => e.event === 'clip' && e.clip.length === 30 + 2 * MARGIN))
})

test('a short loss of the hand inside a sign does not cut it', () => {
  const events = feed(new ClipCutter(), [[true, 20], [false, GAP_FRAMES - 2], [true, 20], [false, 20]])
  assert.equal(events.length, 1)
  assert.equal(events[0].clip.length, 20 + GAP_FRAMES - 2 + 20 + MARGIN)
})

test('a stray wave is too short and is dropped', () => {
  const events = feed(new ClipCutter(), [[true, MIN_FRAMES - 1], [false, 20]])
  assert.deepEqual(events.map((e) => e.event), ['short'])
})

test('hands that never go down give one "long" and then wait for a pause', () => {
  const c = new ClipCutter()
  const events = feed(c, [[true, MAX_FRAMES + 5], [true, 30], [false, GAP_FRAMES], [true, 25], [false, 20]])
  assert.deepEqual(events.map((e) => e.event), ['long', 'clip'])
})

test('state follows the hands', () => {
  const c = new ClipCutter()
  assert.equal(c.state, 'waiting')
  c.push(frame(true))
  assert.equal(c.state, 'signing')
  c.push(frame(false))
  assert.equal(c.state, 'pause')
})

test('trimToHands keeps the span of hand frames', () => {
  const frames = [frame(false), frame(false), frame(false), frame(true), frame(true), frame(false), frame(false), frame(false), frame(false)]
  assert.equal(trimToHands(frames).length, 2 + 2 * MARGIN)
  assert.equal(trimToHands([frame(false), frame(false)]), null)
})

test('flush returns a clip that was still open at the end', () => {
  const c = new ClipCutter()
  feed(c, [[false, 5], [true, 25]])
  assert.equal(c.flush().length, MARGIN + 25)
  assert.equal(c.flush(), null)
})
