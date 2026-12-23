import { fireEvent, render, screen } from '@testing-library/react'
import { ChangeResultsPage } from './ChangeResultsPage'
import { couldNotRunRun, finishedRun } from './resultsFixtures'
import type { ResultsApi, RunResult } from './resultsApi'

const apiReturning = (run: RunResult | null | Error) =>
  ({
    fetchLatestRun: vi.fn(() => (run instanceof Error ? Promise.reject(run) : Promise.resolve(run))),
    fetchLatestRuns: vi.fn(),
  }) as unknown as ResultsApi

describe('ChangeResultsPage', () => {
  it('shows the per-story and per-criterion results of the latest run', async () => {
    render(<ChangeResultsPage changeId="142" api={apiReturning(finishedRun())} />)
    expect(await screen.findByRole('heading', { name: 'Stories in this run' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Raise maximum bet to 500 and add cooldown' })).toBeInTheDocument()
    expect(screen.getByText('Proposed change #142 · feature/bet-limit-500')).toBeInTheDocument()
    expect(screen.getByText('Slider and number field stay in sync')).toBeInTheDocument()
    expect(screen.getByText('Stories failed')).toBeInTheDocument()
  })

  it('a run covering web app and API stories shows both', async () => {
    render(<ChangeResultsPage changeId="142" api={apiReturning(finishedRun())} />)
    await screen.findByText('Stories in this run')
    expect(screen.getByText('Web app')).toBeInTheDocument()
    expect(screen.getByText('API')).toBeInTheDocument()
  })

  it('opens failed stories and closes passed ones', async () => {
    const { container } = render(<ChangeResultsPage changeId="142" api={apiReturning(finishedRun())} />)
    await screen.findByText('Stories in this run')
    const details = [...container.querySelectorAll('details')]
    expect(details.map((d) => d.hasAttribute('open'))).toEqual([true, false])
  })

  it('shows Could not run with the reason', async () => {
    render(<ChangeResultsPage changeId="144" api={apiReturning(couldNotRunRun())} />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not run.')
    expect(alert).toHaveTextContent('install dependencies stopped with exit code 1')
    expect(screen.getByText(/none of them failed/)).toBeInTheDocument()
    expect(screen.queryByText('Stories failed')).toBeNull()
  })

  it('a could-not-run run shows no Failed badge', async () => {
    render(<ChangeResultsPage changeId="144" api={apiReturning(couldNotRunRun())} />)
    await screen.findByRole('alert')
    expect(screen.queryByText('Failed')).toBeNull()
    expect(screen.getAllByText('Not run').length).toBeGreaterThan(0)
  })

  it('shows skeletons while loading', () => {
    const { container } = render(<ChangeResultsPage changeId="1" api={apiReturning(finishedRun())} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading results of the latest run…')
    expect(container.querySelectorAll('.skeleton')).toHaveLength(4)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('shows No finished run yet when the API answers 404', async () => {
    render(<ChangeResultsPage changeId="1" api={apiReturning(null)} />)
    expect(await screen.findByRole('heading', { name: 'No finished run yet' })).toBeInTheDocument()
  })

  it('shows Results could not be loaded and Retry refetches', async () => {
    const api = apiReturning(new Error('down'))
    render(<ChangeResultsPage changeId="1" api={api} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Results could not be loaded.')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('alert')
    expect(api.fetchLatestRun).toHaveBeenCalledTimes(2)
  })
})
