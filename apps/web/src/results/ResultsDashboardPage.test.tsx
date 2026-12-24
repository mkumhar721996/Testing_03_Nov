import { fireEvent, render, screen, within } from '@testing-library/react'
import { couldNotRunRun, finishedRun } from './resultsFixtures'
import { ResultsDashboardPage } from './ResultsDashboardPage'
import type { ResultsApi, RunResult } from './resultsApi'

const apiReturning = (runs: RunResult[] | Error) =>
  ({
    fetchLatestRun: vi.fn(),
    fetchLatestRuns: vi.fn(() => (runs instanceof Error ? Promise.reject(runs) : Promise.resolve(runs))),
  }) as unknown as ResultsApi

const tile = (label: string) => screen.getByText(label).closest('.card')!

describe('ResultsDashboardPage', () => {
  it('shows the latest run of each proposed change with its stories and criteria', async () => {
    render(<ResultsDashboardPage api={apiReturning([finishedRun(), couldNotRunRun()])} />)
    expect(await screen.findByText('Raise maximum bet to 500 and add cooldown')).toBeInTheDocument()
    expect(screen.getByText('Slider and number field stay in sync')).toBeInTheDocument()
    expect(screen.getByText('Stories passing')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Latest run per proposed change' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Raise maximum bet to 500 and add cooldown' })).toHaveAttribute('href', '#/items/142')
  })

  it('counts passing and failing over finished runs only', async () => {
    render(<ResultsDashboardPage api={apiReturning([finishedRun(), couldNotRunRun()])} />)
    await screen.findByText('Stories passing')
    expect(tile('Stories passing')).toHaveTextContent('1 of 2')
    expect(tile('Stories failing')).toHaveTextContent('1')
    expect(tile('Criteria passing')).toHaveTextContent('4 of 5')
    expect(tile('Runs could not run')).toHaveTextContent('1')
  })

  it('shows a Could not run badge and the reason for a run that could not run', async () => {
    render(<ResultsDashboardPage api={apiReturning([couldNotRunRun()])} />)
    const card = (await screen.findByText('Update payout copy')).closest('section')!
    expect(within(card).getByText('Could not run')).toBeInTheDocument()
    expect(within(card).getByText(/install dependencies stopped/)).toBeInTheDocument()
  })

  it('a could-not-run run shows no Failed badge and does not count as failing', async () => {
    render(<ResultsDashboardPage api={apiReturning([couldNotRunRun()])} />)
    await screen.findByText('Update payout copy')
    expect(screen.queryByText('Failed')).toBeNull()
    expect(screen.getAllByText('Not run').length).toBeGreaterThan(0)
    expect(tile('Stories failing')).toHaveTextContent('0')
    expect(tile('Runs could not run')).toHaveTextContent('1')
  })

  it('shows skeletons while loading', () => {
    const { container } = render(<ResultsDashboardPage api={apiReturning([])} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading latest results…')
    expect(container.querySelectorAll('.skeleton')).toHaveLength(3)
  })

  it('shows No runs yet when empty', async () => {
    render(<ResultsDashboardPage api={apiReturning([])} />)
    expect(await screen.findByRole('heading', { name: 'No runs yet' })).toBeInTheDocument()
  })

  it('shows an error with Retry', async () => {
    const api = apiReturning(new Error('down'))
    render(<ResultsDashboardPage api={api} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Results could not be loaded.')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('alert')
    expect(api.fetchLatestRuns).toHaveBeenCalledTimes(2)
  })
})
