import { render, screen, within } from '@testing-library/react'
import { criterion, story } from './resultsFixtures'
import { StoryResults } from './StoryResults'

const failedStory = story({
  storyKey: 'STORY-047',
  title: 'Choose a bet within limits',
  criteria: [
    criterion('Above the maximum shows an error', 'passed'),
    criterion('Below the minimum disables Place bet', 'passed'),
    criterion('Slider and number field stay in sync', 'failed', 'Expected field to show 500, found 450'),
  ],
})

describe('StoryResults', () => {
  it('shows the story result badge', () => {
    render(<StoryResults story={failedStory} defaultOpen />)
    const summary = screen.getByText('Choose a bet within limits').closest('summary')!
    expect(within(summary).getByText('Failed')).toBeInTheDocument()
    expect(within(summary).getByText('STORY-047')).toBeInTheDocument()
    expect(within(summary).getByText('2 of 3 criteria passed')).toBeInTheDocument()
  })

  it('lists each criterion with its own result', () => {
    render(<StoryResults story={failedStory} defaultOpen />)
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(within(rows[0]).getByText('Passed')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Passed')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Failed')).toBeInTheDocument()
    expect(within(rows[2]).getByText('Expected field to show 500, found 450')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Acceptance criterion' })).toBeInTheDocument()
  })

  it('shows a Web app badge and its result', () => {
    render(<StoryResults story={story({ storyKey: 'S-1', title: 'A', kind: 'web_app' })} defaultOpen={false} />)
    const summary = screen.getByText('A').closest('summary')!
    expect(within(summary).getByText('Web app')).toBeInTheDocument()
    expect(within(summary).getByText('Passed')).toBeInTheDocument()
  })

  it('shows an API badge and its result', () => {
    const api = story({ storyKey: 'S-2', title: 'B', kind: 'api', criteria: [criterion('x', 'failed')] })
    render(<StoryResults story={api} defaultOpen={false} />)
    const summary = screen.getByText('B').closest('summary')!
    expect(within(summary).getByText('API')).toBeInTheDocument()
    expect(within(summary).getByText('Failed')).toBeInTheDocument()
  })

  it('shows not run stories with a not run count and no failure', () => {
    const s = story({
      storyKey: 'S-3',
      title: 'C',
      outcome: 'not_run',
      criteria: [criterion('a', 'not_run'), criterion('b', 'not_run')],
    })
    render(<StoryResults story={s} defaultOpen={false} />)
    expect(screen.getByText('2 criteria not run')).toBeInTheDocument()
    expect(screen.queryByText('Failed')).toBeNull()
  })

  it('is open or closed by default as told', () => {
    const open = render(<StoryResults story={failedStory} defaultOpen />)
    expect(open.container.querySelector('details')).toHaveAttribute('open')
    open.unmount()
    const closed = render(<StoryResults story={failedStory} defaultOpen={false} />)
    expect(closed.container.querySelector('details')).not.toHaveAttribute('open')
  })
})
