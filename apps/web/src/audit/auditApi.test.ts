import { NotAllowedError, fetchAuditEntries } from './auditApi'

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', '')
  localStorage.setItem('userId', 'p1')
  localStorage.setItem('userRole', 'platform_owner')
  localStorage.setItem('operatorId', 'opA')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  localStorage.clear()
})

describe('auditApi', () => {
  it('sends the identity headers and builds the filter query (AC2 to AC4)', async () => {
    const body = { scope: 'all', operators: [], entries: [] }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => body }))
    await expect(fetchAuditEntries({ recordType: 'staff_account', operatorId: 'opB' })).resolves.toEqual(body)
    expect(fetch).toHaveBeenCalledWith(
      '/audit-entries?recordType=staff_account&operatorId=opB',
      expect.objectContaining({
        headers: expect.objectContaining({ 'x-user-id': 'p1', 'x-user-role': 'platform_owner', 'x-operator-id': 'opA' }),
      }),
    )
  })

  it('asks for everything without filters', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }))
    await fetchAuditEntries({})
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/audit-entries')
  })

  it('raises NotAllowedError on 403 and Error on other failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403 }))
    await expect(fetchAuditEntries({})).rejects.toBeInstanceOf(NotAllowedError)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(fetchAuditEntries({})).rejects.toThrow('Request failed: 500')
  })
})
