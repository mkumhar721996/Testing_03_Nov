import { peekGuestId, setGuestId } from './guestId'

export class InvalidLinkError extends Error {}

export interface GuestSession {
  guestId: string
  balance: number
  operator: { slug: string; name: string }
}

/** Enters through an operator's guest link: resumes this browser's wallet or gets a fresh one. */
export async function enterGuestSession(operator: string, signal?: AbortSignal): Promise<GuestSession> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  const existing = peekGuestId()
  if (existing) headers['x-guest-id'] = existing
  const res = await fetch(`${base}/guest-sessions`, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({ operator }),
  })
  if (res.status === 404) throw new InvalidLinkError('This link is not valid')
  if (!res.ok) throw new Error(`Guest session failed: ${res.status}`)
  const session = (await res.json()) as GuestSession
  setGuestId(session.guestId)
  return session
}
