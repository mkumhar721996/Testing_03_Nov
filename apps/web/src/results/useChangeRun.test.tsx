import { act, renderHook, waitFor } from '@testing-library/react'
import { finishedRun } from './resultsFixtures'
import type { ResultsApi } from './resultsApi'
import { useChangeRun } from './useChangeRun'

const apiWith = (fetchLatestRun: ResultsApi['fetchLatestRun']) =>
  ({ fetchLatestRun, fetchLatestRuns: vi.fn() }) as ResultsApi

describe('useChangeRun', () => {
  it('starts loading, then is ready with the run', async () => {
    const run = finishedRun()
    const { result } = renderHook(() => useChangeRun('142', apiWith(vi.fn().mockResolvedValue(run))))
    expect(result.current.state.kind).toBe('loading')
    await waitFor(() => expect(result.current.state).toEqual({ kind: 'ready', run }))
  })

  it('is empty when the change has no run', async () => {
    const { result } = renderHook(() => useChangeRun('142', apiWith(vi.fn().mockResolvedValue(null))))
    await waitFor(() => expect(result.current.state.kind).toBe('empty'))
  })

  it('is an error when the request fails, and retry fetches again', async () => {
    const fetchLatestRun = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(finishedRun())
    const { result } = renderHook(() => useChangeRun('142', apiWith(fetchLatestRun)))
    await waitFor(() => expect(result.current.state.kind).toBe('error'))
    act(() => result.current.retry())
    expect(result.current.state.kind).toBe('loading')
    await waitFor(() => expect(result.current.state.kind).toBe('ready'))
    expect(fetchLatestRun).toHaveBeenCalledTimes(2)
  })
})
