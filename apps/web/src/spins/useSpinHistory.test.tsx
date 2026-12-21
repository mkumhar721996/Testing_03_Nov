import { act, renderHook, waitFor } from '@testing-library/react'
import type { SpinHistoryApi, SpinHistoryRow } from './spinHistoryApi'
import { useSpinHistory } from './useSpinHistory'

const row: SpinHistoryRow = {
  id: 's1',
  spunAt: '2026-03-09T10:00:00.000Z',
  stake: 1,
  result: 'No win',
  winAmount: 0,
  jackpot: false,
}

describe('useSpinHistory', () => {
  it('starts loading, then holds the rows (AC1)', async () => {
    const api: SpinHistoryApi = { fetchSpinHistory: vi.fn().mockResolvedValue([row]) }
    const { result } = renderHook(() => useSpinHistory(api))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.rows).toEqual([row])
    expect(result.current.error).toBe(false)
  })

  it('sets error on failure and refetches on retry', async () => {
    const fetchSpinHistory = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue([row])
    const api = { fetchSpinHistory }
    const { result } = renderHook(() => useSpinHistory(api))
    await waitFor(() => expect(result.current.error).toBe(true))
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.rows).toEqual([row]))
    expect(result.current.error).toBe(false)
    expect(fetchSpinHistory).toHaveBeenCalledTimes(2)
  })
})
