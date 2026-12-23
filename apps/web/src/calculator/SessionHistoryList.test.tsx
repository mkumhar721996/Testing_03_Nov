import { fireEvent, render, screen, within } from '@testing-library/react'
import { SessionHistoryList } from './SessionHistoryList'
import type { HistoryEntry } from './historyStore'

function entry(i: number): HistoryEntry {
  return { id: `id-${i}`, expression: `${i} + 1`, result: String(i + 1), completedAt: '2026-01-01T10:42:00' }
}

const noop = () => {}

describe('SessionHistoryList', () => {
  it('lists each calculation with expression, result and time (AC1)', () => {
    render(<SessionHistoryList entries={[entry(2), entry(1)]} status="ready" onReuse={noop} onStartTyping={noop} />)
    const list = screen.getByRole('list', { name: 'Calculations in this session' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getByText('2 + 1')).toBeInTheDocument()
    expect(within(list).getByText('= 3')).toBeInTheDocument()
    expect(within(list).getAllByText('at 10:42')).toHaveLength(2)
    expect(screen.getByText('2 of 20 kept')).toBeInTheDocument()
    expect(screen.getByText('Open to everyone, no sign-in needed. Newest first.')).toBeInTheDocument()
  })

  it('hands the past expression to onReuse (AC2)', () => {
    const onReuse = vi.fn()
    render(<SessionHistoryList entries={[entry(2), entry(1)]} status="ready" onReuse={onReuse} onStartTyping={noop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reuse 1 + 1' }))
    expect(onReuse).toHaveBeenCalledWith('1 + 1')
  })

  it('shows the empty state with one action (AC3)', () => {
    const onStartTyping = vi.fn()
    render(<SessionHistoryList entries={[]} status="ready" onReuse={noop} onStartTyping={onStartTyping} />)
    expect(screen.getByRole('heading', { name: 'No calculations in this session' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Type an expression' }))
    expect(onStartTyping).toHaveBeenCalled()
  })

  it('shows skeleton rows while loading', () => {
    const { container } = render(<SessionHistoryList entries={[]} status="loading" onReuse={noop} onStartTyping={noop} />)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(container.querySelectorAll('.skeleton').length).toBeGreaterThan(0)
    expect(screen.queryByText('No calculations in this session')).not.toBeInTheDocument()
  })

  it('names the oldest entry that drops off when full (AC5)', () => {
    const entries = Array.from({ length: 20 }, (_, i) => entry(20 - i))
    render(<SessionHistoryList entries={entries} status="ready" onReuse={noop} onStartTyping={noop} />)
    expect(screen.getByText('20 of 20 kept')).toBeInTheDocument()
    const note = screen.getByText(/Showing the most recent 20/)
    expect(note).toHaveTextContent('1 + 1')
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(20)
  })
})
