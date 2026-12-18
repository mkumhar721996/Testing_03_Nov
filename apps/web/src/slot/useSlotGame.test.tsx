import { act, renderHook, waitFor } from '@testing-library/react'
import { nearestStep, useSlotGame } from './useSlotGame'
import { BetRejectedError, NetworkError, type SpinApi, type SpinOutcome } from './spinApi'

const grid = [0, 1, 2].map(() => ['S1', 'S2', 'S3', 'S4', 'S5']) as SpinOutcome['grid']
const outcome = (over: Partial<SpinOutcome> = {}): SpinOutcome => ({
  spinId: 'x',
  grid,
  bet: 5,
  evaluation: { totalWin: 0, wins: [], scatterWin: null },
  jackpotTrigger: false,
  balance: 15,
  payout: 0,
  ...over,
})

function fakeApi(over: Partial<SpinApi> = {}, config = { steps: [1, 2, 3, 5, 10], balance: 20 }): SpinApi {
  return {
    postSpin: vi.fn().mockResolvedValue(outcome()),
    fetchSpinConfig: vi.fn().mockResolvedValue(config),
    fetchSpinHistory: vi.fn().mockResolvedValue([]),
    fetchSpin: vi.fn().mockResolvedValue(null),
    ...over,
  }
}

// The first load sees 20; the refresh after a winning spin sees the settled 35.
const afterSpin = () =>
  vi
    .fn()
    .mockResolvedValueOnce({ steps: [1, 2, 3, 5, 10], balance: 20 })
    .mockResolvedValue({ steps: [1, 2, 3, 5, 10], balance: 35 })

async function ready(api: SpinApi) {
  const hook = renderHook(() => useSlotGame({ api }))
  await waitFor(() => expect(hook.result.current.status).toBe('ready'))
  return hook
}

beforeEach(() => sessionStorage.clear())

describe('useSlotGame', () => {
  it('loads the steps and balance from the server (AC1, AC2)', async () => {
    const { result } = await ready(fakeApi({}, { steps: [2, 3, 5], balance: 20 }))
    expect(result.current.steps).toEqual([2, 3, 5])
    expect(result.current.balance).toBe(20)
    expect(result.current.bet).toBe(2)
  })

  it('reports an error when loading fails and spinning stays off', async () => {
    const api = fakeApi({ fetchSpinConfig: vi.fn().mockRejectedValue(new Error('down')) })
    const { result } = renderHook(() => useSlotGame({ api }))
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.canSpin).toBe(false)
  })

  it('falls back to the nearest allowed step', () => {
    expect(nearestStep([2, 3, 5], 10)).toBe(5)
    expect(nearestStep([2, 3, 5], 1)).toBe(2)
  })

  it('shows balance minus bet while the spin is open (AC12)', async () => {
    const api = fakeApi({ postSpin: vi.fn().mockReturnValue(new Promise(() => {})) })
    const { result } = await ready(api)
    act(() => result.current.setBet(5))
    act(() => {
      void result.current.spin()
    })
    expect(result.current.status).toBe('spinning')
    expect(result.current.balance).toBe(15)
    expect(result.current.canSpin).toBe(false)
  })

  it('takes the balance from the server answer, including a win (AC6)', async () => {
    const api = fakeApi({
      postSpin: vi.fn().mockResolvedValue(outcome({ balance: 35, payout: 20 })),
      fetchSpinConfig: afterSpin(),
    })
    const { result } = await ready(api)
    act(() => result.current.setBet(5))
    await act(() => result.current.spin())
    expect(result.current.balance).toBe(35)
    expect(result.current.outcome?.payout).toBe(20)
    expect(result.current.status).toBe('ready')
  })

  it('restores the server balance and keeps the reason when the spin is refused (AC9, AC10)', async () => {
    const api = fakeApi({
      postSpin: vi.fn().mockRejectedValue(new BetRejectedError('Bet is above your balance.')),
    })
    const { result } = await ready(api)
    act(() => result.current.setBet(5))
    await act(() => result.current.spin())
    expect(result.current.refused).toBe('Bet is above your balance.')
    expect(result.current.balance).toBe(20)
    act(() => result.current.setBet(3))
    expect(result.current.refused).toBeNull()
  })

  it('restores the balance on another failure', async () => {
    const api = fakeApi({ postSpin: vi.fn().mockRejectedValue(new Error('boom')) })
    const { result } = await ready(api)
    await act(() => result.current.spin())
    expect(result.current.balance).toBe(20)
    expect(result.current.status).toBe('ready')
    expect(result.current.refused).toMatch(/could not be completed/)
  })

  it('allows a spin when the balance equals the bet (AC11)', async () => {
    const { result } = await ready(fakeApi({}, { steps: [1, 2, 3, 5, 10], balance: 5 }))
    act(() => result.current.setBet(5))
    expect(result.current.canSpin).toBe(true)
  })

  it('does not allow a spin when the balance is below the bet (AC9)', async () => {
    const { result } = await ready(fakeApi({}, { steps: [1, 2, 3, 5, 10], balance: 3 }))
    act(() => result.current.setBet(5))
    expect(result.current.canSpin).toBe(false)
  })

  it('re-posts the same spin id after a dropped connection and shows the result (AC13, AC14)', async () => {
    const postSpin = vi
      .fn()
      .mockRejectedValueOnce(new NetworkError('lost'))
      .mockResolvedValueOnce(outcome({ balance: 35, payout: 20 }))
    const api = fakeApi({ postSpin, fetchSpinConfig: afterSpin() })
    const { result } = await ready(api)
    act(() => result.current.setBet(5))
    let p!: Promise<void>
    act(() => {
      p = result.current.spin()
    })
    await waitFor(() => expect(result.current.status).toBe('reconnecting'))
    expect(result.current.balance).toBe(15)
    await act(async () => {
      window.dispatchEvent(new Event('online'))
      await p
    })
    expect(postSpin).toHaveBeenCalledTimes(2)
    expect(postSpin.mock.calls[1][2]).toBe(postSpin.mock.calls[0][2])
    expect(result.current.status).toBe('ready')
    expect(result.current.recovered).toBe(true)
    expect(result.current.balance).toBe(35)
  })

  it('recovers a spin after a reload from the stored result (AC13)', async () => {
    sessionStorage.setItem('pending-spin', JSON.stringify({ spinId: 'abc', bet: 5 }))
    const fetchSpin = vi.fn().mockResolvedValue(outcome({ balance: 25, payout: 10 }))
    const { result } = await ready(fakeApi({ fetchSpin }))
    expect(fetchSpin).toHaveBeenCalledWith('abc', expect.any(String))
    expect(result.current.recovered).toBe(true)
    expect(result.current.outcome?.payout).toBe(10)
    expect(sessionStorage.getItem('pending-spin')).toBeNull()
  })

  it('drops a pending spin the server never saw', async () => {
    sessionStorage.setItem('pending-spin', JSON.stringify({ spinId: 'abc', bet: 5 }))
    const { result } = await ready(fakeApi())
    expect(result.current.outcome).toBeNull()
    expect(sessionStorage.getItem('pending-spin')).toBeNull()
  })
})
