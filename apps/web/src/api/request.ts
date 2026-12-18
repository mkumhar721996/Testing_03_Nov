import { identityHeaders } from '../capacity/identity'

/** A non-2xx response; `status` lets callers map specific codes to their own errors. */
export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`Request failed: ${status}`)
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...identityHeaders() },
  })
  if (!res.ok) throw new HttpError(res.status)
  return (await res.json()) as T
}
