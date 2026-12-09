summary: |
  Finish "Bet and spin with base wins" on top of the slot code already in the repo. The API already has a server-side CSPRNG grid, a payline/wild evaluator, bet-step validation and a spin record, and the web app has SlotGamePage, BetControl and ReelGrid. What is missing for the 16 ACs: (1) the spin never touches the balance - the web hook debits and credits a client-held balance, which breaks ADR-0016; (2) there are no operator bet limits, so the bet selector cannot be filtered; (3) scatter symbols never pay; (4) there is no recovery of a spin after a dropped connection; (5) the page shows no payout, winning payline, history or play-money badge and no loading/error/refused/reconnecting states from the approved "Slot game" design. The plan settles each spin atomically in one Postgres transaction (debit bet, credit win, store the record, write an audit entry), makes POST /spin idempotent on a client-generated spin id so a reconnecting client gets the stored result, adds GET /spin/config and GET /spin/history, and rebuilds SlotGamePage on the server balance and server limits.

scope:
  - description: |
      Operator bet limits read port. New migration `006_bet_limits.sql` creates a single-row `bet_limits (min_bet numeric(10,2) NULL, max_bet numeric(10,2) NULL)`; no row or NULLs means no restriction. New `BetLimitsRepository` (read only, token `BET_LIMITS_REPOSITORY`) with `PgBetLimitsRepository`. Pure helper in `bet.limits.ts`:
      ```ts
      export function allowedBetSteps(limits: { min: number | null; max: number | null }): number[]
      // ALLOWED_BETS.filter(s => (min === null || s >= min) && (max === null || s <= max))
      ```
      `validateBet(bet, balance, allowed = ALLOWED_BETS)` also rejects a bet outside `allowed`. The Operator Back Office story owns writing this table; this story only reads it.
    files:
      - services/api/migrations/006_bet_limits.sql
      - services/api/src/spin/bet.limits.ts
      - services/api/src/spin/bet.limits.spec.ts
      - services/api/src/spin/bet-limits.repository.ts
      - services/api/src/spin/pg-bet-limits.repository.ts
      - services/api/src/spin/pg-bet-limits.repository.spec.ts
      - services/api/src/spin/bet.validator.ts
      - services/api/src/spin/bet.validator.spec.ts
    rationale: |
      AC1 and AC2. The server decides what is offered (ADR-0016); the client only renders the list.
  - description: |
      Scatter pay in base play. In `spin.constants.ts` add a placeholder `SCATTER_PAYTABLE_MILLI: Record<3 | 4 | 5, number>` as a multiple of the TOTAL bet (placeholder 3 = 2000, 4 = 10000, 5 = 50000 thousandths, marked PLACEHOLDER like the existing tables). In `spin.evaluator.ts` count SCATTER cells anywhere on the grid, and extend the result:
      ```ts
      export interface PaylineWin { payline: number; symbol: RegularSymbol; count: 3|4|5; win: number; positions: [number, number][] }
      export interface ScatterWin { count: 3|4|5; win: number; positions: [number, number][] }
      export interface SpinResult { stakePerLine: number; wins: PaylineWin[]; scatterWin: ScatterWin | null; totalWin: number }
      ```
      `payline` becomes 1-based (1..10) so payline 10 is `PAYLINES[9]`; `positions` are `[row, reel]` cells of the winning run. `totalWin` includes the scatter win and is rounded half-up to cents once, from the exact milli-cent sum, as today. Wild substitution (AC15) already exists in `runLength`; the spec pins it. Wild never substitutes for SCATTER.
    files:
      - services/api/src/spin/spin.constants.ts
      - services/api/src/spin/spin.evaluator.ts
      - services/api/src/spin/spin.evaluator.spec.ts
      - services/api/src/spin/pg-spin.repository.ts
    rationale: |
      AC4, AC5, AC15, AC16. The web page needs which cells won and which payline number, so the evaluator returns them instead of the client re-deriving the win (ADR-0016). `pg-spin.repository.ts` recomputes old rows through `evaluateSpin`, so it only needs to keep compiling.
  - description: |
      Atomic settlement, idempotency and audit. New migration `007_spin_settlement.sql`: `ALTER TABLE spin_records ADD COLUMN IF NOT EXISTS payout numeric(10,2)` and `result jsonb` (both NULL for old rows, which keep being recomputed from grid and bet), plus `CREATE TABLE IF NOT EXISTS audit_entries (id uuid PRIMARY KEY, actor text NOT NULL, entity text NOT NULL, entity_id uuid NOT NULL, before jsonb, after jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now())` with no UPDATE/DELETE grant used by the app. Replace `saveWithJackpot` use in `SpinService.spin` with one repository call:
      ```ts
      // SpinRepository
      settle(input: { spinId: string; playerId: string; bet: number; grid: Grid; evaluation: SpinResult; handoff: JackpotHandoff; spunAt: Date }):
        Promise<{ outcome: StoredSpin; replayed: boolean }>
      findById(playerId: string, spinId: string): Promise<StoredSpin | null>
      ```
      `PgSpinRepository.settle` runs in one transaction: return the stored row if `spinId` exists for that player (replayed = true); otherwise `INSERT INTO players (id, balance) VALUES ($1, STARTING_BALANCE) ON CONFLICT DO NOTHING`, `SELECT balance ... FOR UPDATE`, throw `InsufficientBalanceError` when `balance < bet` (no write), `UPDATE players SET balance = balance - bet + win`, insert the spin record with `payout` and `result`, bump the jackpot pool as today, insert the audit entry with before/after balance, COMMIT. Because debit and credit are one transaction, a dropped connection can never leave a debited spin without its win (AC13, AC14). `SpinService.spin(playerId, bet, spinId)` validates, generates the grid once, evaluates once, calls `settle`. The controller takes `{ bet, spinId }` (spinId must be a UUID, else 400) and ignores any other property. `SpinOutcome` gains `balance` (after settlement), `payout`, `spinId`. `PlayerRepository` stays read-only.
    files:
      - services/api/migrations/007_spin_settlement.sql
      - services/api/src/spin/spin.repository.ts
      - services/api/src/spin/pg-spin.repository.ts
      - services/api/src/spin/pg-spin.repository.spec.ts
      - services/api/src/spin/spin.record.ts
      - services/api/src/spin/spin.service.ts
      - services/api/src/spin/spin.service.spec.ts
      - services/api/src/spin/spin.controller.ts
      - services/api/src/spin/spin.controller.spec.ts
    rationale: |
      AC6, AC7, AC9-AC14 and ADR-0016 (all balance writes on the server), ADR-0021 (append-only audit entry for the balance change). Row lock plus single transaction stops two concurrent spins from overdrawing.
  - description: |
      Read endpoints. `GET /spin/config` returns `{ steps: number[], balance: number }` (steps from `allowedBetSteps`, balance from the player repository). `GET /spin/history` returns the player's last 20 spins `{ id, spunAt, bet, result summary, payout }` newest first. `GET /spin/:id` returns the stored outcome for that player (used on reconnect after a reload). All identify the player from `x-guest-id` via `assertGuestId`, never from the body or query (ADR-0019/0020). Register `BET_LIMITS_REPOSITORY` in `app.module.ts`.
    files:
      - services/api/src/spin/spin.controller.ts
      - services/api/src/spin/spin.controller.spec.ts
      - services/api/src/app.module.ts
    rationale: |
      AC1, AC2, AC7, AC13. The screen needs these numbers from the server instead of the prototype's sample data.
      Unchanged consumer: `services/api/src/main.ts` only bootstraps `AppModule`; adding one provider does not change that, so it needs no change.
  - description: |
      Web data layer. `spinApi.ts`: `postSpin(bet, guestId, spinId, signal)` sends `{ bet, spinId }`; add `fetchSpinConfig`, `fetchSpinHistory`, `fetchSpin(spinId)`. Replace the client-held `START_BALANCE` and the local debit/credit in `useSlotGame.ts`:
      ```ts
      useSlotGame(deps?: { api?: SpinApi }): {
        status: 'loading' | 'error' | 'ready' | 'spinning' | 'reconnecting';
        steps: number[]; bet: number; setBet(n: number): void;
        balance: number; outcome: SpinOutcome | null; history: HistoryRow[]; refused: string | null;
        canSpin: boolean; spin(): Promise<void>; retry(): void;
      }
      ```
      Behaviour: load config and history together; `balance` is only ever set from a server response; on spin start show `balance - bet` optimistically (AC12) and restore the server balance if the spin is refused or fails (AC10). The spin id is generated once per spin and kept in `sessionStorage`; on a network error or the `online` event the hook enters `reconnecting` and re-posts the SAME spin id until it gets the stored outcome (AC13, AC14), then refreshes the balance. A bet no longer in `steps` falls back to the nearest allowed step. `canSpin` is `balance >= bet` and not busy (AC11).
    files:
      - apps/web/src/slot/spinApi.ts
      - apps/web/src/slot/spinApi.test.ts
      - apps/web/src/slot/useSlotGame.ts
      - apps/web/src/slot/useSlotGame.test.tsx
    rationale: |
      ADR-0016 and ADR-0015: the web app calls only the Application API and never decides a balance. The TODO(rebase) in useSlotGame.ts about client-held balance is resolved here.
      Unchanged consumer: `apps/web/src/balance/playerBalance.ts` uses only the re-exported `getGuestId` (from balance/guestId); that re-export is kept as is, so it needs no change.
  - description: |
      Slot game screen, built to the approved "Slot game" prototype. Tokens are already loaded: `apps/web/src/index.css` line 2 imports `design-system/tokens.css` and line 3 `prototype-utils.css` (which defines the `.card`, `.btn*`, `.alert*`, `.badge*`, `.table`, `.empty-state`, `.skeleton`, `.spinner` classes the page uses). No new CSS import is needed. Changes to existing components:
      - `BetControl.tsx` (reuse, extend): keep the decrease/increase buttons and add an optional `steps`/`onSelect` so the bet-step chip group from the prototype (`fieldset.steps` with `legend` "Bet steps offered (operator limits)", 44px min-size buttons, `aria-pressed`) renders only the steps from the server. Chip styling uses `--color-border-strong`, `--radius-md`, `--color-info-bg`, `--color-primary`, `--color-info`, `--color-focus`, `--focus-ring-width`, `--space-2`, `--space-3`.
      - `ReelGrid.tsx`: add `winCells` and `scatterCells` props that mark winning cells (`--color-success-bg`, `--color-success`, tick icon, aria-label "part of a win"), render 15 `.skeleton` cells when loading, and drop the invented START_GRID (show an empty-state row of skeletons until the first spin instead of sample symbols).
      - `SlotGamePage.tsx`: header `h1` "Slot game" with a `.badge` "Play money only" (AC8; no deposit or withdrawal control anywhere); balance label "Balance (play money)" with `aria-live="polite"`; limit note; result `.alert-success` with `.badge-success` "Winning payline 10" (payline number from the server) and "You won N credits" (AC4, AC5); scatter variant "3 Scatters" (AC16); `.alert` "No win this spin"; `.alert-danger` "Spin refused" naming balance, bet and "Your balance is unchanged" (AC9, AC10) wired via `aria-describedby` to the Spin button; reconnecting `.alert-warning` with `.spinner` and recovered `.alert-success` "Your spin finished while you were offline" (AC13, AC14); load failure `.alert-danger` with "Try again" `.btn-secondary` that disables spinning; "Recent spins" `.table` (Spin, Time, Bet, Result, Payout) with an `.empty-state` "No spins yet." for a new player (AC7). One `.btn-primary` (Spin). Sentence-case copy, no exclamation marks.
      - `TopBar.tsx` shows the server balance and last payout.
    files:
      - apps/web/src/components/BetControl.tsx
      - apps/web/src/components/BetControl.test.tsx
      - apps/web/src/slot/ReelGrid.tsx
      - apps/web/src/slot/ReelGrid.test.tsx
      - apps/web/src/slot/SlotGamePage.tsx
      - apps/web/src/slot/SlotGamePage.test.tsx
      - apps/web/src/slot/TopBar.tsx
      - apps/web/src/slot/TopBar.test.tsx
      - apps/web/src/slot/symbols.ts
      - apps/web/src/slot/symbols.test.ts
    rationale: |
      Matches the approved prototype states: default, limited-bets, loading, error, new-player, spinning, win, scatter-win, no-win, exact-balance, refused, reconnecting, recovered. Reuses BetControl as the catalogue requires; the chip group is an extension of it, not a new catalogue component.
      Unchanged consumers: `apps/web/src/App.tsx` renders `<SlotGamePage />` with no props at route `#/slot`; the export name and the no-prop call stay valid (the `spin` prop stays optional for tests), so App.tsx needs no change. The new BetControl props (`steps`, `onSelect`) are optional, so any other caller keeps the old two-button look.
  - description: |
      End-to-end Playwright check of the happy path and the refusal path against the real API (guest session, balance 20, bet 5 shows 15 while spinning, result grid is 5 x 3, no deposit/withdraw control), in the existing e2e spec.
    files:
      - apps/web/e2e/app.spec.ts
    rationale: |
      Covers AC3, AC8, AC12 through the real stack; unit tests cover the rest.

tests:
  - |
    AC1 (api, bet.limits.spec.ts) - limits cut the steps:
    expect(allowedBetSteps({ min: 2, max: 5 })).toEqual([2, 3, 5])
    (api, spin.controller.spec.ts) GET /spin/config with limits 2..5 returns steps [2, 3, 5]. (web, SlotGamePage.test.tsx) with config steps [2,3,5] there is no button named "1" or "10" in the "Bet steps offered" group.
  - |
    AC2 (api) expect(allowedBetSteps({ min: null, max: null })).toEqual([1, 2, 3, 5, 10]); (web) the chip group renders exactly buttons 1, 2, 3, 5, 10 in order.
  - |
    AC3 (web, ReelGrid.test.tsx) after a spin the group "Result grid" holds 15 cells: expect(screen.getAllByRole('img', { name: /^Reel \d, row \d/ })).toHaveLength(15); (api, reel.generator.spec.ts) the grid has 3 rows of 5 (already covered, keep).
  - |
    AC4 (api, spin.evaluator.spec.ts) a grid whose PAYLINES[9] row pattern holds five S3 returns expect(result.wins.map(w => w.payline)).toContain(10); (web) the result alert shows the badge text "Winning payline 10" and the winning cells carry "part of a win".
  - |
    AC5 (web) after a win outcome with payout 20: expect(screen.getByText('You won 20 credits')).toBeInTheDocument(); (api) the controller response has payout equal to evaluation.totalWin.
  - |
    AC6 (api, spin.service.spec.ts with an in-memory SpinRepository, and pg-spin.repository.spec.ts for the real SQL) balance 20, bet 5, win 10 -> expect(out.balance).toBe(25) and the stored players.balance is 25, in one transaction (a forced failure on the record insert leaves balance 20).
  - |
    AC7 (api, pg-spin.repository.spec.ts) after settle, the stored row has bet, grid, result and payout: expect(await repo.findById(p, id)).toMatchObject({ bet: 5, payout: 10 }); an audit_entries row exists with before 20 and after 25. (web) history table lists Spin, Time, Bet, Result, Payout; a new player sees "No spins yet."
  - |
    AC8 (web) expect(screen.queryByRole('button', { name: /deposit|withdraw/i })).not.toBeInTheDocument(); expect(screen.getByText('Play money only')).toBeInTheDocument().
  - |
    AC9 (api, spin.service.spec.ts) balance 3, bet 5: await expect(service.spin('p', 5, id)).rejects.toThrow(BadRequestException) and nothing is saved; (api controller) responds 400 with message mentioning the balance.
  - |
    AC10 (api) after the refusal expect(await players.getBalance('p')).toBe(3); (web) the refused spin keeps the balance text at "3 credits" and shows "Your balance is unchanged".
  - |
    AC11 (api) balance 5, bet 5: expect(out.balance).toBeGreaterThanOrEqual(0) and the spin is saved (boundary, validateBet(5, 5) is ok); (web) exact-balance: the Spin button is enabled.
  - |
    AC12 (web, useSlotGame.test.tsx) balance 20, bet 5, spin promise held open: expect(screen.getByLabelText('Balance (play money)')).toHaveTextContent('15 credits'); (Playwright) the same through the real API.
  - |
    AC13 (api) posting the same spinId twice returns the same grid and expect(saved).toHaveLength(1); (web, useSlotGame.test.tsx) first postSpin rejects with a network error, hook status becomes 'reconnecting', the retry posts the SAME spinId and the result is shown.
  - |
    AC14 (api) replay of a winning spinId leaves the balance at 25, not 30 (win credited exactly once); (web) after the recovered outcome the balance text is "25 credits".
  - |
    AC15 (api, spin.evaluator.spec.ts) line S3 WILD S3 S3 S4 pays as 4 x S3: expect(win).toMatchObject({ symbol: 'S3', count: 4 }); a WILD does not extend a run of SCATTER.
  - |
    AC16 (api, spin.evaluator.spec.ts) three SCATTER anywhere: expect(result.scatterWin).toMatchObject({ count: 3 }) and expect(result.totalWin).toBeGreaterThan(0); (service) the scatter win is part of out.balance; (web) the scatter alert reads "3 Scatters".
  - |
    Existing rows (api, pg-spin.repository.spec.ts) a spin_records row inserted without payout/result (pre-007) is still returned by findByPlayer with totalWin recomputed from its grid.

assumptions_or_open_questions:
  - |
    Operator Back Office has no bet-limit storage or endpoint in this repository (searched services/api and apps/web for bet limit, min bet, max bet, operator: no matches). The plan reads a `bet_limits` table with min and max that the Back Office story must write. If that story chose another shape, only `PgBetLimitsRepository` changes.
  - |
    Payline 10 conflict between the prototype and the code. The prototype draws payline 10 as rows [3,2,1,2,3] (V shape, 1-based rows) which equals the code's current PAYLINES[4]. The code's tenth line is [0,1,1,1,0]. PAYLINES is marked PLACEHOLDER and awaits the game designer, so the plan keeps the code's layout and numbers lines 1..10 in array order. The designer must confirm the layout and numbering.
  - |
    Pay values, scatter pay (placeholder 3 scatters = 2 x total bet, matching the prototype's note) and reel strips are placeholders. The 96.00% +/-0.10 simulation (ADR-0018) belongs to the epic's sign-off, not this story; it will fail or pass only once the designer supplies final values.
  - |
    Prototype symbol names (Bar, Cherry, Bell, Star, Seven) differ from the API's S1..S10, WILD, SCATTER and the labels in symbols.ts. The plan keeps symbols.ts labels; please confirm which set the designer wants.
  - |
    The prototype shows "credits" with whole numbers; the API stores numeric(10,2). The plan shows credits to up to 2 decimals (trailing zeros dropped) because a win can include cents.
  - |
    Deferred question on spin randomness: answered here, no code assumption left open. The grid comes only from `crypto.randomInt` on the server (reel.generator.ts), the client sends only bet and a spin id, and the stored record keeps the grid so a result cannot be changed afterwards. Full tamper-evidence (hash-chained records or signed results) is not in the ACs and is left out.
  - |
    Open and not answerable from the repo: how long spin records, spin history and audit entries are kept (epic and chore questions), and the first-release concurrency target. ADR-0004 says under 100 users, which the single-row lock design easily meets. No purge or archive job is planned until retention is decided.
  - |
    ADR-0017/0019/0021 mention a tenant ID, but no tenant column or concept exists anywhere in services/api (searched src and migrations for tenant and audit: no matches). The plan follows the existing code (players and spin_records have no tenant) and writes the audit entry without one. Whoever owns the tenancy decision should say whether guest players carry a tenant and where it comes from.
  - |
    The Wallet story is described as owning the balance, but PlayerRepository is read-only and has no debit/credit today ("the debit belongs to the wallet story" in spin.service.ts). Settlement is therefore done inside the spin transaction against the same players table. If the Wallet story later adds its own debit/credit API, settle should call it in the same transaction.
  - |
    Free games and the jackpot are out of scope (other stories in the epic). The jackpot hand-off and the freeGamesActive prop are left as they are.

decisions:
  - decision: Settle each spin (debit, credit, record, audit) in one Postgres transaction with a row lock on the player.
    rationale: One atomic write means a dropped connection cannot leave a debit without its win, and concurrent spins cannot overdraw.
    alternatives:
      - Separate debit and credit calls from the service (can strand a debit on failure)
      - Optimistic version column with retries (more code for a tiny player count)
    durable: true
    evidence:
      - services/api/src/spin/pg-spin.repository.ts
    scope: api
    status: follows
    follows_adr: [ADR-0016]
  - decision: Make POST /spin idempotent on a client-generated spin id (UUID in the body).
    rationale: Lets a reconnecting client re-ask for the same spin and get the stored result with the win counted once (AC13, AC14).
    alternatives:
      - Poll GET /spin/latest only (cannot tell a lost request from one never sent)
      - WebSocket push of the result (new infrastructure for a play-money MVP)
    durable: true
    evidence:
      - services/api/src/spin/spin.controller.ts
    scope: api
    status: proposed
  - decision: Number paylines 1..10 in the API response and return the winning cell positions with each win.
    rationale: The screen must say "payline 10" and highlight cells without re-deriving the win on the client.
    alternatives:
      - Keep 0-based numbers and add 1 in the web app (two meanings of the same number)
    durable: true
    evidence:
      - services/api/src/spin/spin.evaluator.ts
    scope: api
    status: proposed
  - decision: Filter bet steps on the server and serve them with the balance from GET /spin/config.
    rationale: The client never decides what is allowed; one request supplies the loading state's two inputs (balance and limits).
    alternatives:
      - Hard-code the five steps in the web app and only hide by the balance
    durable: true
    evidence:
      - services/api/src/spin/bet.limits.ts
    scope: api
    status: follows
    follows_adr: [ADR-0016]
  - decision: Write an append-only audit_entries row for every balance change made by a spin.
    rationale: The balance is a business record; ADR-0021 requires actor, time and before/after values.
    alternatives:
      - Rely on spin_records alone (no before/after balance)
    durable: true
    evidence:
      - services/api/migrations/007_spin_settlement.sql
    scope: api
    status: follows
    follows_adr: [ADR-0021]
  - decision: Extend BetControl with a bet-step chip group instead of adding a new component.
    rationale: The catalogue already has BetControl, and the prototype marks the chips as part of the bet selector.
    alternatives:
      - New BetStepGroup component
    durable: false
    evidence: []
    scope: web
    status: proposed

open_questions:
  - question: Who owns writing the operator bet limits, and may this story read a new `bet_limits` table until that story lands?
    options:
      - Read a new bet_limits table (min and max)
      - Wait for the Operator Back Office story
    recommendation: Read a new bet_limits table (min and max)
    rationale: Nothing in the repo stores limits today, and AC1/AC2 cannot be built or tested without a source. A one-row table is easy to swap out.
    durable: true

estimated_points: 8

package_dependencies: []

notes: |
  ### Data & rollout

  - **Existing data**: `006_bet_limits.sql` creates a new table only. `007_spin_settlement.sql` adds two NULLable columns to `spin_records` and a new `audit_entries` table, so existing spin rows stay valid; `PgSpinRepository.findByPlayer` already recomputes a missing win from grid and bet, and the new columns fall back the same way. Existing `players` rows are unchanged. Test: a pre-007 row is still returned by `findByPlayer`.
  - **Backfill / seed**: none. An empty or missing `bet_limits` row means all five steps are offered, so no seed is required. The migrations use `IF NOT EXISTS`, so they are safe to re-run.
  - **Settings**: no new env var. `DATABASE_URL` is already required by `app.module.ts`.
  - **Provisioning**: the Operator Back Office story must be able to write `bet_limits`; until then all steps are offered.
  - **Order and rollback**: run 006 and 007 before deploying the new API (the new code selects `payout` and `result`). Rollback: redeploy the old API; the added columns and tables are ignored by it, so no down migration is needed. Note the old API did not touch balances, so balances changed by new spins stay as written.

  Existing code this plan builds on (all read this session): `services/api/src/spin/{spin.service,spin.controller,spin.evaluator,reel.generator,bet.validator,spin.constants,pg-spin.repository}.ts`, `services/api/src/player/*`, `apps/web/src/slot/*`, `apps/web/src/components/BetControl.tsx`, `apps/web/src/index.css` (tokens import on line 2).

  Test commands (narrow forms of the project command): `cd services/api && pnpm test spin` and `cd apps/web && pnpm test slot`. The Playwright spec runs via the web app's configured e2e script.

  ```mermaid
  flowchart TD
    Page[SlotGamePage] --> Hook[useSlotGame]
    Page --> Bet[BetControl]
    Page --> Reels[ReelGrid]
    Hook --> Api[spinApi.ts]
    Api -->|POST /spin, GET /spin/config, GET /spin/history| Ctl[SpinController]
    Ctl --> Svc[SpinService]
    Svc --> Val[bet.validator + bet.limits]
    Svc --> Gen[reel.generator]
    Svc --> Eval[spin.evaluator]
    Svc --> Repo[PgSpinRepository.settle]
    Ctl --> Lim[PgBetLimitsRepository]
    Repo --> DB[(players, spin_records, audit_entries, jackpot_pools)]
    Lim --> DB2[(bet_limits)]
    classDef touched fill:#f96,color:#000
    class Page,Hook,Bet,Reels,Api,Ctl,Svc,Val,Eval,Repo,Lim touched
  ```
  Orange nodes are changed or created; the reel generator is read-only context.

review_focus: |
  Hold the change to the 16 ACs: free games, jackpot, the RTP simulation and the Back Office screens that set limits are out. The riskiest part is `PgSpinRepository.settle` (one transaction: row lock, balance check, debit, credit, record, audit, idempotent replay), where a double credit on replay or a missed rollback would be a real bug. Placeholder pay tables, paylines and reel strips are deliberate and flagged for the game designer; the payline 10 layout differs from the prototype on purpose (see open items). Client-side balance maths was removed on purpose (ADR-0016); only the optimistic "balance minus bet" display remains.
