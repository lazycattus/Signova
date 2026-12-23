// Talks to the SEPARATE collector backend (see /collector). Its address is set in Vercel as VITE_COLLECT_API.
const BASE = (import.meta.env.VITE_COLLECT_API || 'http://127.0.0.1:5055').replace(/\/$/, '')

export const collectApiAddress = BASE

async function call(path, { code, method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { 'X-Collect-Code': code, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    const err = new Error('Cannot reach the server. Check the internet and try again.')
    err.network = true
    throw err
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || `Server said ${res.status}`)
    err.status = res.status
    throw err
  }
  return data
}

export const waitForServer = () => fetch(`${BASE}/health`).then((r) => { if (!r.ok) throw new Error('down') })
export const getCounts = (code, participant) => call(`/api/collect/summary?participant=${encodeURIComponent(participant)}`, { code }).then((d) => d.counts)
export const uploadClip = (code, participant, sign, frames) =>
  call('/api/collect/clips', {
    code, method: 'POST',
    body: {
      participant, sign, consent: true,
      device: (navigator.userAgent || '').slice(0, 120),
      frames: frames.map((f) => f.map((v) => Math.round(v * 10000) / 10000)), // 4 decimals is plenty and keeps the upload small
    },
  })
export const deleteClip = (code, participant, id) => call(`/api/collect/clips/${id}?participant=${encodeURIComponent(participant)}`, { code, method: 'DELETE' })
