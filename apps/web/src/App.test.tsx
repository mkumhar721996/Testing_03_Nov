import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from './App'

const profile = { name: 'Jordan Davies', consultancy: 'Northside Heart Clinic', condition: 'Hypertension' }

beforeEach(() => {
  window.location.hash = ''
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => profile }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('shows the health dashboard as the home screen (AC4)', async () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(await screen.findByText('Jordan Davies')).toBeInTheDocument()
  })

  it('opens the Add reading form from the dashboard (AC2)', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Add reading' }))
    expect(window.location.hash).toBe('#/readings/new')
    expect(await screen.findByRole('heading', { name: 'Add reading' })).toBeVisible()
  })

  it('opens the booking form from the dashboard (AC3)', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Book appointment' }))
    expect(window.location.hash).toBe('#/appointments/new')
    expect(await screen.findByRole('heading', { name: 'Book appointment' })).toBeVisible()
  })

  it('routes #/trips/<id> to the Trip itinerary page', async () => {
    window.location.hash = '#/trips/t1'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ id: 't1', name: 'Lisbon and Porto', startDate: '2026-05-12', endDate: '2026-05-12', days: [] }),
      }),
    )
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Lisbon and Porto' })).toBeInTheDocument()
  })

  it('has no bet control on the dashboard', () => {
    render(<App />)
    expect(screen.queryByRole('group', { name: 'Bet' })).not.toBeInTheDocument()
  })

  it('opens the technicians list at #/technicians and a profile at #/technicians/<id>', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] }))
    window.location.hash = '#/technicians'
    const { unmount } = render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Technicians' })).toBeInTheDocument()
    await screen.findByRole('button', { name: 'Create the first technician' })
    unmount()
    window.location.hash = '#/technicians/abc'
    render(<App />)
    expect(screen.getByLabelText('Loading technician')).toBeInTheDocument()
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/technicians\/abc$/), expect.anything()))
  })

  it('opens the slot game at #/slot', () => {
    window.location.hash = '#/slot'
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Wheels Go round Tiger' })).toBeInTheDocument()
  })

  it('opens the slot capacity screen at #/settings/slot-capacity', async () => {
    window.location.hash = '#/settings/slot-capacity'
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})))
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Slot capacity' })).toBeInTheDocument()
    await screen.findByText('Loading visit limits')
  })
})
