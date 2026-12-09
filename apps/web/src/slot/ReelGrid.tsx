import { symbolView, type ApiSymbol, type SymbolIcon, type SymbolTint } from './symbols'

const TINTS: Record<SymbolTint, string> = {
  a: 'bg-[var(--color-danger-bg)] border-[var(--color-danger)] text-[var(--color-danger)]',
  k: 'bg-[var(--color-info-bg)] border-[var(--color-info)] text-[var(--color-info)]',
  q: 'bg-[var(--color-success-bg)] border-[var(--color-success)] text-[var(--color-success)]',
  j: 'bg-[var(--color-warning-bg)] border-[var(--color-warning)] text-[var(--color-warning)]',
  p1: 'bg-[var(--color-danger)] border-[var(--color-danger)] text-[var(--color-on-primary)]',
  p2: 'bg-[var(--color-success)] border-[var(--color-success)] text-[var(--color-on-primary)]',
  p3: 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--color-on-primary)]',
  p4: 'bg-[var(--color-warning)] border-[var(--color-warning)] text-[var(--color-on-primary)]',
  wild: 'bg-[var(--color-fg)] border-[var(--color-fg)] text-[var(--color-bg)]',
  scatter: 'bg-[var(--color-border-strong)] border-[var(--color-border-strong)] text-[var(--color-on-primary)]',
}

const WIN =
  'bg-[var(--color-success-bg)] border-[var(--color-success)] text-[var(--color-fg)] outline outline-[length:var(--focus-ring-width)] outline-[var(--color-success)]'

const ICON_PATHS: Record<Exclude<SymbolIcon, 'letter'>, string> = {
  picture: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6',
  wild: 'M12 2l3 6.3 7 1-5 4.9 1.2 6.9L12 17.8 5.8 21.1 7 14.2 2 9.3l7-1z',
  scatter: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a2 2 0 0 0 3.4 0',
}

const CELL =
  'relative flex min-h-[72px] flex-col items-center justify-center gap-[var(--space-1)] rounded-[var(--radius-md)] border border-solid p-[var(--space-1)] text-center text-[length:var(--font-size-sm)] leading-[1.15] [overflow-wrap:anywhere]'

function ReelCell({ row, reel, symbol, won }: { row: number; reel: number; symbol: ApiSymbol; won: boolean }) {
  const { label, tint, icon } = symbolView(symbol)
  return (
    <div
      role="img"
      aria-label={`Reel ${reel}, row ${row}: ${label}${won ? ', part of a win' : ''}`}
      className={`${CELL} ${won ? WIN : TINTS[tint]}`}
    >
      {won && (
        <svg
          className="icon absolute right-[var(--space-1)] top-[var(--space-1)] text-[var(--color-success)]"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M5 12l5 5 9-10" />
        </svg>
      )}
      {icon === 'letter' ? (
        <span className="text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)]">{label}</span>
      ) : (
        <>
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d={ICON_PATHS[icon]} />
          </svg>
          <span className="font-[var(--font-weight-medium)]">{label}</span>
        </>
      )}
    </div>
  )
}

interface ReelGridProps {
  /** The server's grid; null shows skeletons (before the first spin, or while the reels spin). */
  grid: ApiSymbol[][] | null
  /** `[row, reel]` cells (0-based) that are part of a payline win. */
  winCells?: [number, number][]
  /** `[row, reel]` cells (0-based) of scatters that pay. */
  scatterCells?: [number, number][]
  spinning?: boolean
}

export function ReelGrid({ grid, winCells = [], scatterCells = [], spinning = false }: ReelGridProps) {
  if (!grid) {
    return (
      <div
        data-wf-id="reel-grid"
        role="img"
        aria-busy={spinning}
        aria-label={spinning ? 'Reels are spinning' : 'Reels are waiting for your first spin'}
        className="grid grid-cols-5 gap-[var(--space-2)]"
      >
        {Array.from({ length: 15 }, (_, i) => (
          <div key={i} className="skeleton min-h-[72px]" />
        ))}
      </div>
    )
  }
  const won = new Set([...winCells, ...scatterCells].map(([r, c]) => `${r},${c}`))
  return (
    <div
      data-wf-id="reel-grid"
      role="group"
      aria-label="Result grid: 5 reels, 3 rows each"
      className="grid grid-cols-5 gap-[var(--space-2)]"
    >
      {grid.flatMap((cells, r) =>
        cells.map((symbol, c) => (
          <ReelCell key={`${r}-${c}`} row={r + 1} reel={c + 1} symbol={symbol} won={won.has(`${r},${c}`)} />
        )),
      )}
    </div>
  )
}
