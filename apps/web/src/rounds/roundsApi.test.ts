import { getGuestId } from '../balance/guestId'
import { fetchRecentRounds } from './roundsApi'

beforeEach(() => vi.stubEnv('VITE_API_BASE_URL', ''))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('roundsApi', () => {
  it('GETs /rounds with the guest id and returns the rounds', async () => {
    const rounds = [{ id: 'a', bet: 5, result: 'loss', win: 0, balanceAfter: 95, playedAt: '2026-01-01T00:00:00Z' }]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ rounds }) }))
    await expect(fetchRecentRounds()).resolves.toEqual(rounds)
    expect(fetch).toHaveBeenCalledWith(
      '/rounds',
      expect.objectContaining({ headers: { 'x-guest-id': getGuestId() } }),
    )
  })

  it('rejects when the server answers an error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(fetchRecentRounds()).rejects.toThrow('500')
  })
})
