import type { FreeLogRow } from './useSlotGame'

const NUM = 'text-right tabular-nums'

export function FreeSpinLog({ rows }: { rows: FreeLogRow[] }) {
  return (
    <section aria-labelledby="free-log-heading" className="flex flex-col gap-[var(--space-2)]">
      <h2 id="free-log-heading" className="text-lg">
        Free spins played
      </h2>
      {rows.length === 0 ? (
        <div className="empty-state">
          <p>
            <strong>No free spins played yet.</strong>
          </p>
          <p className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
            Each free spin you play is listed here with its win, the multiplier and the amount paid. Free spins cost
            no bet.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
              Each free spin shows its win, the multiplier and the amount paid. No bet is charged.
            </caption>
            <thead>
              <tr>
                <th scope="col">Free spin</th>
                <th scope="col" className={NUM}>Bet charged</th>
                <th scope="col" className={NUM}>Win</th>
                <th scope="col" className={NUM}>Multiplier</th>
                <th scope="col" className={NUM}>Paid</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.index}>
                  <th scope="row">
                    Free spin {r.index} of {r.total}
                  </th>
                  <td className={NUM}>0</td>
                  <td className={NUM}>{r.win}</td>
                  <td className={NUM}>x{r.multiplier}</td>
                  <td className={NUM}>{r.paid}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
