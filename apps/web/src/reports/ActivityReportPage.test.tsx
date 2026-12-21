import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ActivityReportApi } from './activityReportApi'
import { ActivityReportPage } from './ActivityReportPage'

const range = { from: '2026-12-01', to: '2026-12-07' }
const figures = { spins: 8, winsAmount: 12.5, winningSpins: 1, activePlayers: 3, jackpotHits: 2 }
const zero = { spins: 0, winsAmount: 0, winningSpins: 0, activePlayers: 0, jackpotHits: 0 }

function fakeApi(over: Partial<ActivityReportApi> = {}): ActivityReportApi {
  return { fetchActivityReport: vi.fn().mockResolvedValue(figures), ...over }
}

function card(label: string): HTMLElement {
  return screen.getByText(label).closest('.card') as HTMLElement
}

describe('ActivityReportPage', () => {
  it('shows the four figures (AC2, AC3, AC4, AC5)', async () => {
    render(<ActivityReportPage api={fakeApi()} initialRange={range} />)
    await screen.findByText('Spins')
    expect(within(card('Spins')).getByText('8')).toBeInTheDocument()
    expect(within(card('Wins')).getByText('€12.50')).toBeInTheDocument()
    expect(within(card('Wins')).getByText('1 winning spin')).toBeInTheDocument()
    expect(within(card('Active players')).getByText('3')).toBeInTheDocument()
    expect(within(card('Jackpot hits')).getByText('2')).toBeInTheDocument()
  })

  it('shows the range controls (AC6)', async () => {
    render(<ActivityReportPage api={fakeApi()} initialRange={range} />)
    expect(screen.getByLabelText('From')).toBeInTheDocument()
    expect(screen.getByLabelText('To')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Show report' })).toBeInTheDocument()
  })

  it('asks for the chosen days unchanged and says both are included (AC7)', async () => {
    const api = fakeApi()
    render(<ActivityReportPage api={api} initialRange={range} />)
    await screen.findByText('Spins')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-02' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-05' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show report' }))
    await waitFor(() => expect(api.fetchActivityReport).toHaveBeenLastCalledWith('2026-12-02', '2026-12-05'))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Counting spins from 2 Dec 2026 through 5 Dec 2026, both days included.',
    )
  })

  it('shows a validation message when the end is before the start (AC8)', async () => {
    const api = fakeApi()
    render(<ActivityReportPage api={api} initialRange={range} />)
    await screen.findByText('Spins')
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show report' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The end date must be on or after the start date')
    expect(screen.getByLabelText('To')).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows no figures and makes no request for an invalid range (AC9)', async () => {
    const api = fakeApi()
    render(<ActivityReportPage api={api} initialRange={{ from: '2026-12-08', to: '2026-12-01' }} />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(api.fetchActivityReport).not.toHaveBeenCalled()
    expect(screen.queryByText('Spins')).not.toBeInTheDocument()
  })

  it('drops figures already shown when the range becomes invalid (AC9)', async () => {
    render(<ActivityReportPage api={fakeApi()} initialRange={range} />)
    await screen.findByText('Spins')
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show report' }))
    expect(screen.queryByText('Spins')).not.toBeInTheDocument()
  })

  it('shows zero in every card when there was no activity (AC10)', async () => {
    render(<ActivityReportPage api={fakeApi({ fetchActivityReport: vi.fn().mockResolvedValue(zero) })} initialRange={range} />)
    await screen.findByText('Spins')
    expect(within(card('Spins')).getByText('0')).toBeInTheDocument()
    expect(within(card('Wins')).getByText('€0.00')).toBeInTheDocument()
    expect(within(card('Active players')).getByText('0')).toBeInTheDocument()
    expect(within(card('Jackpot hits')).getByText('0')).toBeInTheDocument()
  })

  it('shows busy skeletons while loading', () => {
    const api = fakeApi({ fetchActivityReport: vi.fn().mockReturnValue(new Promise(() => {})) })
    const { container } = render(<ActivityReportPage api={api} initialRange={range} />)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(container.querySelectorAll('.skeleton')).toHaveLength(4)
  })

  it('shows an error and refetches the same range on Try again', async () => {
    const fetchActivityReport = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(figures)
    render(<ActivityReportPage api={fakeApi({ fetchActivityReport })} initialRange={range} />)
    expect(await screen.findByText('We could not load the report.')).toBeInTheDocument()
    expect(screen.getByLabelText('From')).toHaveValue('2026-12-01')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Spins')).toBeInTheDocument()
    expect(fetchActivityReport).toHaveBeenLastCalledWith('2026-12-01', '2026-12-07')
  })
})
