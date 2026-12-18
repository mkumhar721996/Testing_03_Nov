import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { TripItineraryPage } from './TripItineraryPage'
import type { Trip, TripsApi } from './tripsApi'

const act = (id: string, name: string, time: string, kind: Trip['days'][number]['activities'][number]['kind']) => ({
  id,
  name,
  time,
  kind,
})

const trip4Days: Trip = {
  id: 't1',
  name: 'Lisbon and Porto',
  startDate: '2026-05-12',
  endDate: '2026-05-15',
  days: [
    {
      label: 'Day 1',
      date: '2026-05-12',
      activities: [
        act('1', 'Land at Humberto Delgado airport', '09:40', 'Flight'),
        act('2', 'Check in at Casa do Alfama', '12:00', 'Stay'),
        act('3', 'Walk through Alfama to the Miradouro', '16:00', 'Sight'),
      ],
    },
    {
      label: 'Day 2',
      date: '2026-05-13',
      activities: [
        act('4', 'Belém Tower and pastéis de Belém', '10:00', 'Sight'),
        act('5', 'Dinner at Time Out Market', '20:00', 'Food'),
      ],
    },
    {
      label: 'Day 3',
      date: '2026-05-14',
      activities: [
        act('6', 'Train to Porto from Santa Apolónia', '08:15', 'Transport'),
        act('7', "Port tasting at Graham's", '15:30', 'Food'),
      ],
    },
    { label: 'Day 4', date: '2026-05-15', activities: [] },
  ],
}

const emptyTrip: Trip = { ...trip4Days, days: trip4Days.days.map((d) => ({ ...d, activities: [] })) }

function fakeApi(over: Partial<TripsApi> = {}, trip: Trip = trip4Days): TripsApi {
  return {
    fetchTrip: vi.fn().mockResolvedValue(trip),
    addActivity: vi.fn().mockResolvedValue(act('new', 'x', '10:00', 'Food')),
    ...over,
  }
}

const renderPage = (api: TripsApi) => render(<TripItineraryPage id="t1" api={api} />)
const openDialog = async () => {
  await screen.findByRole('region', { name: 'Day 1' })
  fireEvent.click(screen.getByRole('button', { name: 'Add activity' }))
  return screen.getByRole('dialog', { name: 'Add activity' })
}

describe('TripItineraryPage', () => {
  it('shows each day as its own column with label and date (AC1)', async () => {
    renderPage(fakeApi())
    const day2 = await screen.findByRole('region', { name: 'Day 2' })
    expect(within(day2).getByRole('heading', { name: 'Day 2' })).toBeInTheDocument()
    expect(within(day2).getByText('Wed 13 May')).toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: /^Day \d/ })).toHaveLength(4)
  })

  it('shows the empty state when the trip has no activities (AC2)', async () => {
    renderPage(fakeApi({}, emptyTrip))
    expect(await screen.findByRole('heading', { name: 'No activities planned yet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add an activity' })).toBeInTheDocument()
  })

  it('says so in a day with nothing planned (AC3)', async () => {
    renderPage(fakeApi())
    const day4 = await screen.findByRole('region', { name: 'Day 4' })
    expect(within(day4).getByText('Nothing planned. Add an activity for this day.')).toBeInTheDocument()
  })

  it('opens the dialog with focus on the Activity field (AC4)', async () => {
    renderPage(fakeApi())
    await openDialog()
    expect(screen.getByLabelText('Activity')).toHaveFocus()
  })

  it('refuses an empty name and marks the field invalid (AC5)', async () => {
    const api = fakeApi()
    renderPage(api)
    const dialog = await openDialog()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add activity' }))
    expect(screen.getByText('Enter a name for this activity.')).toBeInTheDocument()
    expect(screen.getByLabelText('Activity')).toHaveAttribute('aria-invalid', 'true')
    expect(api.addActivity).not.toHaveBeenCalled()
  })

  it('adds the activity, closes the dialog and shows it in its day (AC6)', async () => {
    const added = trip4Days.days.map((d) =>
      d.label === 'Day 2' ? { ...d, activities: [...d.activities, act('n', 'Fado dinner', '20:30', 'Food')] } : d,
    )
    const api = fakeApi()
    ;(api.fetchTrip as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(trip4Days)
      .mockResolvedValue({ ...trip4Days, days: added })
    renderPage(api)
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByLabelText('Activity'), { target: { value: 'Fado dinner' } })
    fireEvent.change(within(dialog).getByLabelText('Day'), { target: { value: '2026-05-13' } })
    fireEvent.change(within(dialog).getByLabelText('Time'), { target: { value: '20:30' } })
    fireEvent.change(within(dialog).getByLabelText('Type'), { target: { value: 'Food' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add activity' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.addActivity).toHaveBeenCalledWith('t1', {
      name: 'Fado dinner',
      day: '2026-05-13',
      time: '20:30',
      kind: 'Food',
    })
    expect(within(screen.getByRole('region', { name: 'Day 2' })).getByText('Fado dinner')).toBeInTheDocument()
  })

  it('closes on Cancel without adding (AC7)', async () => {
    const api = fakeApi()
    renderPage(api)
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByLabelText('Activity'), { target: { value: 'Something' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.addActivity).not.toHaveBeenCalled()
  })

  it('filters by type with the chips (AC8)', async () => {
    renderPage(fakeApi())
    await screen.findByRole('region', { name: 'Day 1' })
    fireEvent.click(screen.getByRole('button', { name: 'Food' }))
    expect(screen.queryByText('Belém Tower and pastéis de Belém')).toBeNull()
    expect(screen.getByText('Dinner at Time Out Market')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Food' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Sights' }))
    expect(screen.getByText('Belém Tower and pastéis de Belém')).toBeInTheDocument()
    expect(screen.queryByText('Dinner at Time Out Market')).toBeNull()
  })

  it('counts the visible activities (AC9)', async () => {
    renderPage(fakeApi())
    await screen.findByRole('region', { name: 'Day 1' })
    expect(screen.getByRole('status')).toHaveTextContent('7 activities')
    fireEvent.click(screen.getByRole('button', { name: 'Food' }))
    expect(screen.getByRole('status')).toHaveTextContent('2 activities')
    fireEvent.click(screen.getByRole('button', { name: 'Transport' }))
    expect(screen.getByRole('status')).toHaveTextContent('1 activity')
  })

  it('shows an alert with Try again when loading fails (AC10)', async () => {
    const api = fakeApi()
    ;(api.fetchTrip as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('boom')).mockResolvedValue(trip4Days)
    renderPage(api)
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load this trip')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'Day 1' })).toBeInTheDocument()
    expect(api.fetchTrip).toHaveBeenCalledTimes(2)
  })

  it('shows skeleton day columns while loading (AC11)', () => {
    renderPage(fakeApi({ fetchTrip: vi.fn().mockReturnValue(new Promise(() => {})) }))
    expect(document.querySelectorAll('.skeleton').length).toBeGreaterThan(0)
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.queryByRole('region', { name: /^Day \d/ })).toBeNull()
  })

  it('copies the link and confirms (AC12)', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    renderPage(fakeApi())
    await screen.findByRole('region', { name: 'Day 1' })
    fireEvent.click(screen.getByRole('button', { name: 'Share trip' }))
    expect(writeText).toHaveBeenCalledWith(window.location.href)
    expect(await screen.findByText('Link to Lisbon and Porto copied')).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('tells the user when the link cannot be copied', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    renderPage(fakeApi())
    await screen.findByRole('region', { name: 'Day 1' })
    fireEvent.click(screen.getByRole('button', { name: 'Share trip' }))
    expect(await screen.findByText('Could not copy the link')).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('keeps the itinerary when the refetch after a successful add fails', async () => {
    const api = fakeApi()
    renderPage(api)
    await screen.findByRole('region', { name: 'Day 1' })
    ;(api.fetchTrip as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('boom'))
    fireEvent.click(screen.getByRole('button', { name: 'Add activity' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Activity'), { target: { value: 'Something' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add activity' }))
    await waitFor(() => expect(api.addActivity).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('region', { name: 'Day 1' })).toBeInTheDocument()
    expect(await screen.findByText('Saved, but the itinerary could not be refreshed')).toBeInTheDocument()
  })

  it('clears the toast timer on unmount', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    const clear = vi.spyOn(window, 'clearTimeout')
    const view = renderPage(fakeApi())
    await screen.findByRole('region', { name: 'Day 1' })
    fireEvent.click(screen.getByRole('button', { name: 'Share trip' }))
    await screen.findByText('Link to Lisbon and Porto copied')
    clear.mockClear()
    view.unmount()
    expect(clear).toHaveBeenCalled()
    clear.mockRestore()
    vi.unstubAllGlobals()
  })
})
