// Talks to the same Flask backend as the AAC board (Module B). Every POST first asks for a CSRF token.
export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export async function visitApi(path, body) {
  let headers = {}
  if (body !== undefined) {
    const tokenResponse = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' })
    if (!tokenResponse.ok) throw new ApiError('Cannot reach the backend. Check that it is running.', tokenResponse.status)
    const { csrf_token: token } = await tokenResponse.json()
    headers = { 'Content-Type': 'application/json', 'X-CSRFToken': token }
  }
  let response
  try {
    response = await fetch(`/api${path}`, {
      method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store', headers,
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
  } catch {
    throw new ApiError('Cannot reach the backend. Check that it is running.', 0)
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(result.error || 'Could not complete the request. Please try again.', response.status)
  return result
}
