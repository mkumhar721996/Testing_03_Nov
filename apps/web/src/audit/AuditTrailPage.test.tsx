import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NotAllowedError, type AuditApi, type AuditEntry, type AuditTrail } from './auditApi'
import { AuditTrailPage } from './AuditTrailPage'

const entry = (id: string, over: Partial<AuditEntry> = {}): AuditEntry => ({
  id,
  operatorId: 'opA',
  actorId: 'a1',
  actorName: 'Marta Silva',
  actorRole: 'admin',
  recordType: 'operator_setting',
  recordLabel: 'Slot capacity',
  field: 'Visit limit for 2026-11-09',
  before: '5',
  after: '10',
  createdAt: '2026-12-19T16:42:00.000Z',
  ...over,
})

const operatorTrail: AuditTrail = { scope: 'operator', operators: ['opA'], entries: [entry('e1')] }
const ownerTrail: AuditTrail = {
  scope: 'all',
  operators: ['opA', 'Blue Anchor Casino'],
  entries: [
    entry('e2', { operatorId: 'Blue Anchor Casino', recordType: 'operator_record', recordLabel: 'Operator', field: 'Name', before: null, after: 'Blue Anchor' }),
    entry('e1'),
  ],
}

const fakeApi = (trail: AuditTrail | Error): AuditApi => ({
  fetchAuditEntries: vi.fn().mockImplementation(() => (trail instanceof Error ? Promise.reject(trail) : Promise.resolve(trail))),
})

describe('AuditTrailPage', () => {
  it('shows an operator admin only the returned rows, with no Operator column or filter (AC2)', async () => {
    render(<AuditTrailPage api={fakeApi(operatorTrail)} />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Audit trail' })).toBeVisible()
    expect(screen.getByText(/for your operator\. Other operators' entries are never shown/)).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Operator' })).toBeNull()
    expect(screen.queryByLabelText('Operator')).toBeNull()
    expect(screen.getAllByRole('row')).toHaveLength(2)
  })

  it('shows time, who, field, old and new value (AC7, AC8, AC9)', async () => {
    render(<AuditTrailPage api={fakeApi(operatorTrail)} />)
    const row = (await screen.findAllByRole('row'))[1]
    expect(within(row).getByText('Marta Silva')).toBeInTheDocument()
    expect(within(row).getByText('Visit limit for 2026-11-09: 5 to 10')).toBeInTheDocument()
    expect(within(row).getByText(/Dec 2026/)).toBeInTheDocument()
  })

  it('shows the platform owner every operator, with an Operator column and filter (AC3, AC4)', async () => {
    const api = fakeApi(ownerTrail)
    render(<AuditTrailPage api={api} />)
    expect(await screen.findByRole('columnheader', { name: 'Operator' })).toBeInTheDocument()
    expect(screen.getByText('Blue Anchor Casino', { selector: 'td' })).toBeInTheDocument()
    expect(screen.getByText('opA', { selector: 'td' })).toBeInTheDocument()
    expect(screen.getByText('Operator record', { selector: '.badge' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Operator'), { target: { value: 'Blue Anchor Casino' } })
    await waitFor(() =>
      expect(api.fetchAuditEntries).toHaveBeenLastCalledWith({ operatorId: 'Blue Anchor Casino' }),
    )
  })

  it('filters by record type', async () => {
    const api = fakeApi(operatorTrail)
    render(<AuditTrailPage api={api} />)
    await screen.findByRole('table')
    fireEvent.change(screen.getByLabelText('Record type'), { target: { value: 'staff_account' } })
    await waitFor(() => expect(api.fetchAuditEntries).toHaveBeenLastCalledWith({ recordType: 'staff_account' }))
  })

  it('has no edit or delete control, and says entries are permanent (AC5, AC6)', async () => {
    render(<AuditTrailPage api={fakeApi(operatorTrail)} />)
    await screen.findByRole('table')
    expect(screen.queryByRole('button', { name: /edit|delete/i })).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent("Entries are permanent. They can't be edited or deleted in the application.")
  })

  it('opens a read-only drawer, closes on Escape and returns focus (AC5, AC6)', async () => {
    render(<AuditTrailPage api={fakeApi(operatorTrail)} />)
    const trigger = await screen.findByRole('button', { name: 'View entry e1' })
    trigger.focus()
    fireEvent.click(trigger)
    const drawer = screen.getByRole('dialog')
    expect(within(drawer).getByText(/This entry is read-only\. Audit entries can't be edited or deleted/)).toBeInTheDocument()
    expect(within(drawer).queryByRole('button', { name: /edit|delete/i })).toBeNull()
    expect(within(drawer).getByText('Before: Visit limit for 2026-11-09')).toBeInTheDocument()
    fireEvent.keyDown(drawer, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('shows a busy skeleton while loading', () => {
    render(<AuditTrailPage api={{ fetchAuditEntries: () => new Promise(() => undefined) }} />)
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('shows the empty state with a way to settings', async () => {
    render(<AuditTrailPage api={fakeApi({ scope: 'operator', operators: [], entries: [] })} />)
    expect(await screen.findByRole('heading', { name: 'No changes recorded yet' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Go to settings' }))
    expect(window.location.hash).toBe('#/settings/slot-capacity')
  })

  it('shows a failure and refetches on Try again', async () => {
    const api = fakeApi(new Error('boom'))
    render(<AuditTrailPage api={api} />)
    expect(await screen.findByText('We could not load the audit trail.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(api.fetchAuditEntries).toHaveBeenCalledTimes(2))
  })

  it('says so when the user may not view the trail', async () => {
    render(<AuditTrailPage api={fakeApi(new NotAllowedError())} />)
    expect(await screen.findByText('Only admins can view the audit trail.')).toBeInTheDocument()
  })
})
