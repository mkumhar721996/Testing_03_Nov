import { fireEvent, render, screen } from '@testing-library/react'
import { OrganizationPage } from './OrganizationPage'
import type { Organization } from './organizationApi'

const base: Organization = {
  id: 'id',
  name: 'Alain Leroy Locke College Prep Academy',
  address: '325 E 111th St, Los Angeles CA 90061',
  admin: { name: 'Karishmah', email: 'karishmah@gmail.com' },
  createdBy: 'Daniel Gonzalez Bermudez',
  financeContact: { role: 'Fundraising Consultant', name: 'Morgan Gould', email: 'mgould@wfchocolate.com', phone: '(555) 218-4400' },
}

const open = (org: Organization = base) => {
  const fetcher = vi.fn().mockResolvedValue(org)
  render(<OrganizationPage organizationId="id" fetcher={fetcher} />)
  return fetcher
}

describe('OrganizationPage', () => {
  it('shows name, address, admin, creator and finance contact (AC1-6)', async () => {
    open()
    expect(await screen.findByRole('heading', { name: base.name })).toBeInTheDocument()
    expect(screen.getByText(base.address)).toBeInTheDocument()
    expect(screen.getByText('Karishmah')).toBeInTheDocument()
    expect(screen.getByText('karishmah@gmail.com')).toBeInTheDocument()
    expect(screen.getByText('Daniel Gonzalez Bermudez')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'mgould@wfchocolate.com' })).toHaveAttribute('href', 'mailto:mgould@wfchocolate.com')
    expect(screen.getByRole('link', { name: '(555) 218-4400' })).toHaveAttribute('href', 'tel:+15552184400')
  })

  it('shows title, caption, labels in order, then Edit (AC7, AC16)', async () => {
    open()
    await screen.findByRole('heading', { name: base.name })
    expect(screen.getByRole('heading', { level: 1, name: 'Organization' })).toBeInTheDocument()
    expect(screen.getByText('UI REFERENCE — VIEW PANEL WITH FC SECTION')).toBeInTheDocument()
    const order = ['Organization', 'Address', 'Admin', 'Created by', 'Fundraising Consultant'].map((t) =>
      screen.getAllByText(t).find((el) => el.tagName !== 'H1')!,
    )
    const edit = screen.getByRole('button', { name: 'Edit' })
    const seq = [...order, edit, screen.getByRole('button', { name: 'Delete' })]
    for (let i = 0; i < seq.length - 1; i++) {
      expect(seq[i].compareDocumentPosition(seq[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })

  it('shows Edit as primary and Delete as secondary using tokens (AC8, AC9)', async () => {
    open()
    await screen.findByRole('heading', { name: base.name })
    expect(screen.getByRole('button', { name: 'Edit' })).toHaveClass('btn-primary')
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass('btn-secondary')
    expect(screen.getByRole('button', { name: 'Edit' }).className).toContain('var(--button-edit-background)')
    expect(screen.getByRole('button', { name: 'Delete' }).className).toContain('var(--button-delete-background)')
  })

  it.each(['Edit', 'Delete'])('%s changes nothing when clicked (AC10, AC11)', async (label) => {
    const fetcher = open()
    await screen.findByRole('heading', { name: base.name })
    const before = window.location.hash
    fireEvent.click(screen.getByRole('button', { name: label }))
    expect(window.location.hash).toBe(before)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(screen.getByText(base.address)).toBeInTheDocument()
  })

  it('shows dashes for a missing finance email and phone (AC12, AC13)', async () => {
    open({ ...base, financeContact: { ...base.financeContact, email: null, phone: null } })
    expect(await screen.findByRole('img', { name: 'No finance contact email' })).toHaveTextContent('—')
    expect(screen.getByRole('img', { name: 'No finance contact phone' })).toHaveTextContent('—')
  })

  it('shows a long name and address in full with a wrap class (AC14, AC15)', async () => {
    const longName = 'N'.repeat(120)
    const longAddress = 'A'.repeat(120)
    open({ ...base, name: longName, address: longAddress })
    expect(await screen.findByRole('heading', { name: longName })).toHaveClass('[overflow-wrap:anywhere]')
    expect(screen.getByText(longAddress)).toHaveClass('[overflow-wrap:anywhere]')
  })

  it('shows a loading status, then an error with Try again that refetches', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(base)
    render(<OrganizationPage organizationId="id" fetcher={fetcher} />)
    expect(screen.getByRole('status', { name: 'Loading organization details' })).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t load this organization.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: base.name })).toBeInTheDocument()
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
