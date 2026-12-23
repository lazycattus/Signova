// The signs the /collect page asks for, in the order of the checklist PDF. Same ids as ml/collect_data.py.
import { SIGNS } from './bimSentence.js'

export const TARGET = 10 // clips per sign and signer
export const DEMO_IDS = ['pain', 'painful', 'chest', 'head', 'fever', 'yes', 'no', 'sejak', 'last_night', 'saya', 'thank_you', 'hello']

const IDLE = { id: 'idle', bm: 'diam', en: 'Not signing', slot: 'idle' }

/** Every sign (and idle at the end); the demo signs first when demoFirst is true. */
export function signList(mode) {
  const all = Object.values(SIGNS)
  const demo = DEMO_IDS.map((id) => SIGNS[id]).filter(Boolean)
  if (mode === 'demo') return [...demo, IDLE]
  const rest = all.filter((s) => !DEMO_IDS.includes(s.id))
  return [...demo, ...rest, IDLE]
}

export const TIPS = {
  idle: 'Do NOT sign. Press the button, then do what people do while waiting: hands in your lap, on the table, touching your hair, hands half up, hands coming down. 10 different ones.',
  painful: 'The shaking fist at the chest, with a pained face.',
  pain: 'One hand on the forehead (sakit / penyakit).',
}
