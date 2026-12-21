import { spinHistoryApi } from './spinHistoryApi'

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', '')
  localStorage.setItem('guest-id', 'guest-1')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  localStorage.clear()
})

describe('spinHistoryApi', () => {
  it('GETs /spins with the guest id header (AC1)', async () => {
    const rows = [{ id: 's1', spunAt: '2026-03-09T10:00:00.000Z', stake: 1, result: 'No win', winAmount: 0, jackpot: false }]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => rows }))
    await expect(spinHistoryApi.fetchSpinHistory('guest-1')).resolves.toEqual(rows)
    expect(fetch).toHaveBeenCalledWith(
      '/spins',
      expect.objectContaining({ headers: expect.objectContaining({ 'x-guest-id': 'guest-1' }) }),
    )
  })

  it('rejects on a failed status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(spinHistoryApi.fetchSpinHistory('guest-1')).rejects.toThrow()
  })
})
