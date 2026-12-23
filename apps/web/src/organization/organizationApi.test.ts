import { fetchOrganization } from './organizationApi'

afterEach(() => vi.unstubAllGlobals())

describe('fetchOrganization', () => {
  it('requests the organization by id and returns it', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'x', name: 'N' }) })
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchOrganization('x')).toEqual({ id: 'x', name: 'N' })
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/organizations\/x$/), expect.anything())
  })

  it('throws on a non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }))
    await expect(fetchOrganization('x')).rejects.toThrow()
  })
})
