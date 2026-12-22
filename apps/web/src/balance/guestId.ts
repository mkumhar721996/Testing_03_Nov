const KEY = 'guest-id'

// Fallback when localStorage is unavailable, so the page still loads (as a new player).
let memoryId: string | null = null

/** The stored guest id, or null when this browser has none. Never generates one. */
export function peekGuestId(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return memoryId
  }
}

/** Keeps the guest id the server issued for this browser. */
export function setGuestId(id: string): void {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    memoryId = id
  }
}

/** Anonymous player identity: generated once, kept in this browser, sent as `x-guest-id`. */
export function getGuestId(): string {
  try {
    const stored = localStorage.getItem(KEY)
    if (stored) return stored
    const id = crypto.randomUUID()
    localStorage.setItem(KEY, id)
    return id
  } catch {
    memoryId ??= crypto.randomUUID()
    return memoryId
  }
}
