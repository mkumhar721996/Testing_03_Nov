import { addEntry, HISTORY_LIMIT, loadHistory, saveHistory, type HistoryEntry } from './historyStore'

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => void data.delete(k),
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}

const at = '2026-01-01T10:00:00Z'

describe('historyStore', () => {
  it('lists a completed calculation, newest first (AC1)', () => {
    let entries = addEntry([], { expression: '1 + 1', result: '2', completedAt: at })
    entries = addEntry(entries, { expression: '2 * 3', result: '6', completedAt: at })
    expect(entries.map((e) => e.expression)).toEqual(['2 * 3', '1 + 1'])
    expect(entries[0].result).toBe('6')
  })

  it('gives each entry a distinct id', () => {
    let entries = addEntry([], { expression: '1 + 1', result: '2', completedAt: at })
    entries = addEntry(entries, { expression: '1 + 1', result: '2', completedAt: at })
    expect(new Set(entries.map((e) => e.id)).size).toBe(2)
  })

  it('round-trips through storage', () => {
    const storage = fakeStorage()
    const entries = addEntry([], { expression: '1 + 1', result: '2', completedAt: at })
    saveHistory(entries, storage)
    expect(loadHistory(storage)).toEqual(entries)
  })

  it('starts empty in a new session and when stored data is corrupt (AC3)', () => {
    const sessionA = fakeStorage()
    const sessionB = fakeStorage()
    saveHistory(addEntry([], { expression: '1 + 1', result: '2', completedAt: at }), sessionA)
    expect(loadHistory(sessionB)).toEqual([])
    expect(loadHistory(fakeStorage({ 'calculation-history': '{not json' }))).toEqual([])
    expect(loadHistory(fakeStorage({ 'calculation-history': '{"a":1}' }))).toEqual([])
  })

  it('keeps the most recent 20 and drops the oldest (AC5)', () => {
    let entries: HistoryEntry[] = []
    for (let i = 1; i <= 20; i++) {
      entries = addEntry(entries, { expression: `${i} + 1`, result: String(i + 1), completedAt: at })
    }
    expect(entries).toHaveLength(HISTORY_LIMIT)
    entries = addEntry(entries, { expression: '99 + 1', result: '100', completedAt: at })
    expect(entries).toHaveLength(20)
    expect(entries[0].expression).toBe('99 + 1')
    expect(entries.map((e) => e.expression)).not.toContain('1 + 1')
  })
})
