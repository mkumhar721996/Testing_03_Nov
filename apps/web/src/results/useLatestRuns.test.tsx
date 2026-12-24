import { act, renderHook, waitFor } from '@testing-library/react'
import { couldNotRunRun, finishedRun } from './resultsFixtures'
import type { ResultsApi } from './resultsApi'
import { useLatestRuns } from './useLatestRuns'

const apiWith = (fetchLatestRuns: ResultsApi['fetchLatestRuns']) =>
  ({ fetchLatestRun: vi.fn(), fetchLatestRuns }) as ResultsApi

describe('useLatestRuns', () => {
  it('starts loading, then is ready with the runs', async () => {
    const runs = [finishedRun(), couldNotRunRun()]
    const { result } = renderHook(() => useLatestRuns(apiWith(vi.fn().mockResolvedValue(runs))))
    expect(result.current.state.kind).toBe('loading')
    await waitFor(() => expect(result.current.state).toEqual({ kind: 'ready', runs }))
  })

  it('is empty when there are no runs', async () => {
    const { result } = renderHook(() => useLatestRuns(apiWith(vi.fn().mockResolvedValue([]))))
    await waitFor(() => expect(result.current.state.kind).toBe('empty'))
  })

  it('is an error when the request fails, and retry fetches again', async () => {
    const fetchLatestRuns = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue([finishedRun()])
    const { result } = renderHook(() => useLatestRuns(apiWith(fetchLatestRuns)))
    await waitFor(() => expect(result.current.state.kind).toBe('error'))
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.state.kind).toBe('ready'))
  })
})
