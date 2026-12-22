import { setGuestId } from './guestId'
import { enterGuestSession, InvalidLinkError } from './guestSession'

const entry = { guestId: '33333333-3333-4333-8333-333333333333', balance: 100, operator: { slug: 'acme', name: 'Acme' } }

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

function stubFetch(response: object) {
  const fetchMock = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('enterGuestSession', () => {
  it('posts the operator without a guest id header when the browser has none, and stores the issued id (AC1, AC12, AC17)', async () => {
    const fetchMock = stubFetch({ ok: true, json: async () => entry })
    expect(await enterGuestSession('acme')).toEqual(entry)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/guest-sessions$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ operator: 'acme' })
    expect(init.headers['x-guest-id']).toBeUndefined()
    expect(localStorage.getItem('guest-id')).toBe(entry.guestId)
  })

  it('sends the stored guest id so the same wallet comes back (AC10)', async () => {
    setGuestId('44444444-4444-4444-8444-444444444444')
    const fetchMock = stubFetch({ ok: true, json: async () => entry })
    await enterGuestSession('acme')
    expect(fetchMock.mock.calls[0][1].headers['x-guest-id']).toBe('44444444-4444-4444-8444-444444444444')
  })

  it('maps 404 to InvalidLinkError and stores nothing (AC15)', async () => {
    stubFetch({ ok: false, status: 404 })
    await expect(enterGuestSession('nope')).rejects.toBeInstanceOf(InvalidLinkError)
    expect(localStorage.getItem('guest-id')).toBeNull()
  })

  it('throws a plain error on other failures', async () => {
    stubFetch({ ok: false, status: 500 })
    const err = await enterGuestSession('acme').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect(err).not.toBeInstanceOf(InvalidLinkError)
  })
})
