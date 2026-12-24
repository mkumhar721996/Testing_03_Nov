import { fetchFailures } from './triageApi'

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', '')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('triageApi', () => {
  it('GETs the labelled failures of a run (AC6)', async () => {
    const rows = [
      {
        testId: 't1',
        title: 'Spin pays',
        featureId: 'f1',
        label: 'flaky',
        reruns: 2,
        rerunOutcomes: ['failed', 'passed'],
        reportedAsRealDefect: false,
      },
    ]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => rows }))
    await expect(fetchFailures('r 1')).resolves.toEqual(rows)
    expect(fetch).toHaveBeenCalledWith('/runs/r%201/failures', expect.anything())
  })

  it('throws when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(fetchFailures('r1')).rejects.toThrow('Request failed: 500')
  })
})
