import { fetchLatestRun, fetchLatestRuns } from './resultsApi'

beforeEach(() => vi.stubEnv('VITE_API_BASE_URL', 'http://api.test/'))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const respond = (status: number, body?: unknown) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }))

describe('resultsApi', () => {
  it('fetches the latest run of a change from the configured base URL', async () => {
    respond(200, { id: 'r1' })
    expect(await fetchLatestRun('a b')).toEqual({ id: 'r1' })
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('http://api.test/proposed-changes/a%20b/runs/latest')
  })

  it('returns null when the change has no run (404)', async () => {
    respond(404)
    expect(await fetchLatestRun('1')).toBeNull()
  })

  it('raises on a server failure', async () => {
    respond(500)
    await expect(fetchLatestRun('1')).rejects.toThrow('Request failed: 500')
    await expect(fetchLatestRuns()).rejects.toThrow('Request failed: 500')
  })

  it('fetches the latest run per change', async () => {
    respond(200, [{ id: 'r1' }])
    expect(await fetchLatestRuns()).toEqual([{ id: 'r1' }])
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('http://api.test/run-results/latest')
  })
})
