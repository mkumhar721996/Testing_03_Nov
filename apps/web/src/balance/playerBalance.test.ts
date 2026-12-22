import { getGuestId } from './guestId'
import { claimReset, fetchBalance } from './playerBalance'

afterEach(() => vi.unstubAllGlobals())

describe('fetchBalance', () => {
  it('sends the guest id header and returns the server balance', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ balance: 37 }) })
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchBalance()).toBe(37)
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/balance$/),
      expect.objectContaining({ headers: { 'x-guest-id': getGuestId() } }),
    )
  })

  it('throws on a non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(fetchBalance()).rejects.toThrow()
  })
})

describe('claimReset', () => {
  it('posts to /balance/reset with the guest id and returns the new balance (AC5)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ balance: 100 }) })
    vi.stubGlobal('fetch', fetchMock)
    expect(await claimReset()).toBe(100)
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/balance\/reset$/),
      expect.objectContaining({ method: 'POST', headers: { 'x-guest-id': getGuestId() } }),
    )
  })

  it('throws on a non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400 }))
    await expect(claimReset()).rejects.toThrow()
  })
})
