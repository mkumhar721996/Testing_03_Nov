export const HISTORY_LIMIT = 20

const KEY = 'calculation-history'

export interface HistoryEntry {
  id: string
  expression: string
  result: string
  completedAt: string
}

/** Newest first, trimmed to the most recent HISTORY_LIMIT entries. */
export function addEntry(entries: HistoryEntry[], e: Omit<HistoryEntry, 'id'>): HistoryEntry[] {
  return [{ ...e, id: crypto.randomUUID() }, ...entries].slice(0, HISTORY_LIMIT)
}

function isEntry(v: unknown): v is HistoryEntry {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  return ['id', 'expression', 'result', 'completedAt'].every((k) => typeof o[k] === 'string')
}

/** sessionStorage lives as long as the browser session, so a new session starts empty. */
export function loadHistory(storage: Storage = sessionStorage): HistoryEntry[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isEntry).slice(0, HISTORY_LIMIT) : []
  } catch {
    return []
  }
}

export function saveHistory(entries: HistoryEntry[], storage: Storage = sessionStorage): void {
  try {
    storage.setItem(KEY, JSON.stringify(entries))
  } catch {
    // Storage unavailable or full: history stays in memory for this page only.
  }
}
