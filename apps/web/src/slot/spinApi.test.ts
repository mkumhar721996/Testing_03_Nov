import {
  BetRejectedError,
  NetworkError,
  fetchSpin,
  fetchSpinConfig,
  fetchSpinHistory,
  getGuestId,
  postSpin,
} from './spinApi'

const SPIN_ID = '11111111-1111-4111-8111-111111111111'

beforeEach(() => vi.stubEnv('VITE_API_BASE_URL', ''))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('spinApi', () => {
  it('POSTs the bet and spin id with the guest id header (AC13)', async () => {
    const outcome = { spinId: SPIN_ID, grid: [], bet: 1, balance: 99, payout: 0 }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => outcome }))
    const guestId = getGuestId()
    expect(getGuestId()).toBe(guestId)
    await expect(postSpin(1, guestId, SPIN_ID)).resolves.toEqual(outcome)
    expect(fetch).toHaveBeenCalledWith(
      '/spin',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ bet: 1, spinId: SPIN_ID }),
        headers: expect.objectContaining({ 'x-guest-id': guestId }),
      }),
    )
  })

  it('rejects when the server answers an error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(postSpin(1, 'g', SPIN_ID)).rejects.toThrow('500')
  })

  it('throws BetRejectedError with the server message on a 400 (AC9)', async () => {
    const message = 'Bet of 10 is more than your balance of 7.'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ message }) }))
    const err = await postSpin(10, 'g', SPIN_ID).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(BetRejectedError)
    expect((err as Error).message).toBe(message)
  })

  it('throws NetworkError when the connection drops (AC13)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(postSpin(1, 'g', SPIN_ID)).rejects.toBeInstanceOf(NetworkError)
  })

  it('reads the config, history and a stored spin for the guest', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ steps: [2, 3, 5], balance: 20 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ spinId: SPIN_ID }) })
      .mockResolvedValueOnce({ ok: false, status: 404 })
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchSpinConfig('g')).resolves.toEqual({ steps: [2, 3, 5], balance: 20 })
    await expect(fetchSpinHistory('g')).resolves.toEqual([])
    await expect(fetchSpin(SPIN_ID, 'g')).resolves.toEqual({ spinId: SPIN_ID })
    await expect(fetchSpin(SPIN_ID, 'g')).resolves.toBeNull()
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      '/spin/config',
      '/spin/history',
      `/spin/${SPIN_ID}`,
      `/spin/${SPIN_ID}`,
    ])
  })
})
