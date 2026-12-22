import { getGuestId, peekGuestId, setGuestId } from './guestId'

beforeEach(() => localStorage.clear())

describe('getGuestId', () => {
  it('stores a UUID on first call and returns the same one after (AC3)', () => {
    const first = getGuestId()
    expect(first).toMatch(/^[0-9a-f-]{36}$/i)
    expect(getGuestId()).toBe(first)
  })

  it('creates a new id once storage is cleared (AC5)', () => {
    const first = getGuestId()
    localStorage.clear()
    expect(getGuestId()).not.toBe(first)
  })

  it('still returns an id when localStorage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(getGuestId()).toMatch(/^[0-9a-f-]{36}$/i)
    spy.mockRestore()
  })
})

describe('peekGuestId and setGuestId', () => {
  it('peek never generates an id', () => {
    expect(peekGuestId()).toBeNull()
    expect(localStorage.getItem('guest-id')).toBeNull()
  })

  it('stores the id the server issued, which getGuestId then returns (AC12, AC17)', () => {
    setGuestId('11111111-1111-4111-8111-111111111111')
    expect(peekGuestId()).toBe('11111111-1111-4111-8111-111111111111')
    expect(getGuestId()).toBe('11111111-1111-4111-8111-111111111111')
    localStorage.clear()
    expect(peekGuestId()).toBeNull()
  })

  it('falls back to memory when localStorage is unavailable', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    setGuestId('22222222-2222-4222-8222-222222222222')
    expect(peekGuestId()).toBe('22222222-2222-4222-8222-222222222222')
    expect(getGuestId()).toBe('22222222-2222-4222-8222-222222222222')
    get.mockRestore()
    set.mockRestore()
  })
})
