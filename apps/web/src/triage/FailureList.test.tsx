import { render, screen, within } from '@testing-library/react'
import { FailureList } from './FailureList'
import { fetchFailures, type FailureRow } from './triageApi'

vi.mock('./triageApi')

const row = (over: Partial<FailureRow>): FailureRow => ({
  testId: 't1',
  title: 'Spin pays out',
  featureId: 'f1',
  label: 'flaky',
  reruns: 2,
  rerunOutcomes: ['failed', 'passed'],
  reportedAsRealDefect: false,
  ...over,
})

describe('FailureList', () => {
  it.each([
    ['real_defect', 'Real defect'],
    ['flaky', 'Flaky'],
    ['outdated', 'Outdated'],
  ] as const)('shows the %s label beside the failure title (AC6)', async (label, text) => {
    vi.mocked(fetchFailures).mockResolvedValue([row({ label })])
    render(<FailureList runId="r1" />)
    const item = await screen.findByRole('listitem')
    expect(within(item).getByText('Spin pays out')).toBeInTheDocument()
    expect(within(item).getByText(text)).toBeInTheDocument()
  })

  it('shows the test was rerun 2 times (AC5)', async () => {
    vi.mocked(fetchFailures).mockResolvedValue([row({})])
    render(<FailureList runId="r1" />)
    expect(await screen.findByText('Rerun 2 times')).toBeInTheDocument()
  })

  it('shows a skeleton while loading', () => {
    vi.mocked(fetchFailures).mockReturnValue(new Promise(() => {}))
    const { container } = render(<FailureList runId="r1" />)
    expect(container.querySelector('.skeleton')).not.toBeNull()
  })

  it('says there are no failures when the list is empty', async () => {
    vi.mocked(fetchFailures).mockResolvedValue([])
    render(<FailureList runId="r1" />)
    expect(await screen.findByText('No failures')).toBeInTheDocument()
  })

  it('shows an error line when the fetch fails', async () => {
    vi.mocked(fetchFailures).mockRejectedValue(new Error('boom'))
    render(<FailureList runId="r1" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load failures')
  })
})
