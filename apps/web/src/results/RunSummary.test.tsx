import { render, screen } from '@testing-library/react'
import { finishedRun } from './resultsFixtures'
import { RunSummary } from './RunSummary'

describe('RunSummary', () => {
  it('shows four tiles from the run counts', () => {
    render(<RunSummary run={finishedRun()} />)
    const tile = (label: string) => screen.getByText(label).closest('.card')!
    expect(tile('Stories passed')).toHaveTextContent('1 of 2')
    expect(tile('Stories failed')).toHaveTextContent('1')
    expect(tile('Criteria passed')).toHaveTextContent('4 of 5')
    expect(tile('Criteria failed')).toHaveTextContent('1')
  })
})
