import { act, renderHook, waitFor } from '@testing-library/react'
import { useCalculationHistory } from './useCalculationHistory'

beforeEach(() => sessionStorage.clear())

describe('useCalculationHistory', () => {
  it('starts loading, then ready and empty (AC3)', async () => {
    const { result } = renderHook(() => useCalculationHistory())
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.entries).toEqual([])
  })

  it('records a calculation and keeps it after a remount in the same session (AC1)', async () => {
    const first = renderHook(() => useCalculationHistory())
    await waitFor(() => expect(first.result.current.status).toBe('ready'))
    act(() => first.result.current.record('1 + 1', '2'))
    expect(first.result.current.entries[0]).toMatchObject({ expression: '1 + 1', result: '2' })
    first.unmount()
    const second = renderHook(() => useCalculationHistory())
    await waitFor(() => expect(second.result.current.entries).toHaveLength(1))
  })

  it('keeps only the most recent 20 (AC5)', async () => {
    const { result } = renderHook(() => useCalculationHistory())
    await waitFor(() => expect(result.current.status).toBe('ready'))
    for (let i = 1; i <= 21; i++) act(() => result.current.record(`${i} + 1`, String(i + 1)))
    expect(result.current.entries).toHaveLength(20)
    expect(result.current.entries[0].expression).toBe('21 + 1')
    expect(result.current.entries.map((e) => e.expression)).not.toContain('1 + 1')
  })
})
