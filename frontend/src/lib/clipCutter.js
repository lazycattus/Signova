// Cuts ONE continuous recording of many repeats of a sign into separate clips, live, frame by frame.
// The person signs, puts both hands down for a moment, signs again... A clip is a stretch of frames with a hand
// visible; it ends when no hand has been seen for GAP frames. Same rules as `--split` in ml/extract_sequences.py.
import { FPS, HAND_NUMBERS } from './features.js'

export const GAP_FRAMES = Math.round(0.6 * FPS) // no hand for 0.6 s = the sign is over
export const MIN_FRAMES = Math.round(0.4 * FPS) // shorter than 0.4 s of hand = not a sign (a stray wave)
export const MAX_FRAMES = Math.round(6 * FPS) // a sign that lasts 6 s is not a sign: the hands never went down
export const MARGIN = 2 // frames kept before the first and after the last hand frame

export const hasHand = (features) => {
  let sum = 0
  for (let i = 0; i < HAND_NUMBERS; i++) sum += Math.abs(features[i])
  return sum > 0
}

/** First hand frame to last hand frame, plus a margin. null when no hand was ever seen. (Used for idle clips.) */
export function trimToHands(frames) {
  const idx = []
  frames.forEach((f, i) => { if (hasHand(f)) idx.push(i) })
  if (idx.length === 0) return null
  return frames.slice(Math.max(0, idx[0] - MARGIN), idx[idx.length - 1] + MARGIN + 1)
}

export class ClipCutter {
  constructor({ gap = GAP_FRAMES, minFrames = MIN_FRAMES, maxFrames = MAX_FRAMES, margin = MARGIN } = {}) {
    Object.assign(this, { gap, minFrames, maxFrames, margin })
    this.reset()
  }

  reset() {
    this.before = [] // the last few frames without a hand (they become the margin of the next clip)
    this.run = null // frames of the clip being recorded
    this.first = 0 // index in run of the first hand frame
    this.last = 0 // index in run of the last hand frame
    this.noHand = 0 // frames without a hand since the last hand frame
    this.mustPause = false // after a too-long sign: wait until the hands are down before listening again
  }

  /** 'waiting' (hands down), 'signing' (hand visible while recording), 'pause' (hands just went down). */
  get state() {
    if (!this.run) return 'waiting'
    return this.noHand === 0 ? 'signing' : 'pause'
  }

  /** The recording ended while a clip was still open: return it (like the end of a video in ml/extract_sequences.py). */
  flush() {
    if (!this.run || this.last - this.first + 1 < this.minFrames) return null
    const clip = this.run.slice(0, this.last + 1 + this.margin)
    this.run = null
    this.noHand = 0
    return clip
  }

  /** Feed one frame. Returns { event, clip } where event is null | 'clip' | 'short' | 'long'. */
  push(features) {
    const hand = hasHand(features)
    if (this.mustPause) {
      if (hand) return { event: null }
      this.noHand++
      if (this.noHand >= this.gap) { this.mustPause = false; this.noHand = 0; this.before = [] }
      return { event: null }
    }
    if (!this.run) {
      if (!hand) {
        this.before.push(features)
        if (this.before.length > this.margin) this.before.shift()
        return { event: null }
      }
      this.run = [...this.before, features]
      this.first = this.before.length
      this.last = this.run.length - 1
      this.noHand = 0
      return { event: null }
    }
    this.run.push(features)
    if (hand) {
      this.last = this.run.length - 1
      this.noHand = 0
      if (this.last - this.first + 1 > this.maxFrames) {
        this.run = null
        this.before = []
        this.mustPause = true
        this.noHand = 0
        return { event: 'long' }
      }
      return { event: null }
    }
    this.noHand++
    if (this.noHand < this.gap) return { event: null }
    const clip = this.run.slice(0, this.last + 1 + this.margin)
    const long = this.last - this.first + 1
    this.before = this.run.slice(-this.margin)
    this.run = null
    this.noHand = 0
    return long >= this.minFrames ? { event: 'clip', clip } : { event: 'short' }
  }
}
