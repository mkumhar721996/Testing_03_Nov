import { act, renderHook, waitFor } from '@testing-library/react'
import type { Organization } from './organizationApi'
import { useOrganization } from './useOrganization'

const org = (name: string): Organization => ({
  id: 'id',
  name,
  address: 'addr',
  admin: { name: 'A', email: 'a@x.org' },
  createdBy: 'C',
  financeContact: { role: 'Fundraising Consultant', name: 'F', email: null, phone: null },
})

describe('useOrganization', () => {
  it('loads the organization', async () => {
    const fetcher = vi.fn().mockResolvedValue(org('One'))
    const { result } = renderHook(() => useOrganization('id', fetcher))
    expect(result.current.state).toEqual({ status: 'loading' })
    await waitFor(() => expect(result.current.state).toEqual({ status: 'loaded', organization: org('One') }))
  })

  it('reports an error, then recovers on retry', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(org('One'))
    const { result } = renderHook(() => useOrganization('id', fetcher))
    await waitFor(() => expect(result.current.state).toEqual({ status: 'error' }))
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.state.status).toBe('loaded'))
  })

  it('refetches when the id changes', async () => {
    const fetcher = vi.fn().mockImplementation(async (id: string) => org(id))
    const { result, rerender } = renderHook(({ id }) => useOrganization(id, fetcher), { initialProps: { id: 'a' } })
    await waitFor(() => expect(result.current.state).toEqual({ status: 'loaded', organization: org('a') }))
    rerender({ id: 'b' })
    await waitFor(() => expect(result.current.state).toEqual({ status: 'loaded', organization: org('b') }))
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
