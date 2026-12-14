summary: |
  Make Collect a real, once-only server payout. Today a spin's win is added to the balance by the web hook the moment the spin returns (useSlotGame.settle), and the API has no notion of a pending or collected win. This plan (1) records on each spin record whether its win was collected (migration 006, column collected_at), (2) adds POST /spin/:spinId/collect, which atomically marks the win collected and credits the server-held player balance in one transaction, so a repeat or concurrent request credits nothing more, (3) returns the spin id from POST /spin, and (4) changes the web slot game so a winning spin leaves a pending win (Spin disabled, warning banner, Collect button) and credits the balance only after the collect request succeeds, with the collected banner on success and the danger alert plus a re-offered Collect on failure. Bet debit (wallet story) and free-games totals are out of scope.
scope:
  - description: |
      Migration 006: add `collected_at timestamptz` to spin_records. Existing rows must not become collectable (their wins were already credited client-side), so add the column with `NOT NULL DEFAULT now()` (existing rows get now), then `DROP DEFAULT` and `DROP NOT NULL`; new inserts leave it NULL = pending. Idempotent on re-run (ADD COLUMN IF NOT EXISTS; DROP DEFAULT / DROP NOT NULL are no-ops the second time).
    files:
      - services/api/migrations/006_spin_collected.sql
    rationale: |
      Persists the collected state server-side so it survives restarts and is the single source of truth for "already collected" (AC3). Follows the existing tool-neutral SQL migration style (001-003).
  - description: |
      API repository contract. Add to SpinRepository
      `collectWin(playerId: string, spinId: string): Promise<CollectResult>` with
      `type CollectResult = { status: 'credited'; credited: number; balance: number } | { status: 'already-collected'; balance: number } | { status: 'not-found' }`.
      Pg implementation, one transaction: `UPDATE spin_records SET collected_at = now() WHERE id = $1 AND player_id = $2 AND collected_at IS NULL AND total_win > 0 RETURNING total_win`; if a row came back, `INSERT INTO players (id, balance) VALUES ($2, STARTING_BALANCE + $win) ON CONFLICT (id) DO UPDATE SET balance = players.balance + $win RETURNING balance`, COMMIT, status credited. If no row, SELECT the spin (scoped by player_id): missing or total_win = 0 gives not-found; collected_at set gives already-collected with the current balance (STARTING_BALANCE when no players row). The conditional UPDATE takes the row lock, so two concurrent requests serialise and only the first matches (answers the deferred duplicate question). Add `collectedAt` is NOT added to SpinRecord; the repository owns it.
    files:
      - services/api/src/spin/spin.repository.ts
      - services/api/src/spin/pg-spin.repository.ts
    rationale: |
      Unchanged: services/api/src/app.module.ts constructs `new PgSpinRepository(pool)` and binds SPIN_REPOSITORY; the constructor is not changed and the new method is additive, so the module wiring stays correct. Credit and the collected mark must commit together or not at all (AC2); PgSpinRepository already owns multi-statement transactions (saveWithJackpot) and the players table is in the same database. Player id comes from the guest session header, never the body (ADR-0016, ADR-0019 pattern).
  - description: |
      Service and controller. `SpinService.collect(playerId, spinId): Promise<{ credited: number; balance: number; alreadyCollected: boolean }>` maps not-found to NotFoundException('There is no win to collect for that spin.'). `SpinOutcome` gains `spinId: string` (the id already generated in `spin()` is returned). Controller adds `@Post(':spinId/collect')` reading `x-guest-id` via assertGuestId; a malformed spinId (not a UUID) is a 404, not a database error. Repeat requests answer 200 with credited 0 and alreadyCollected true.
    files:
      - services/api/src/spin/spin.service.ts
      - services/api/src/spin/spin.controller.ts
    rationale: |
      Unchanged: app.module.ts registers SpinController, SpinService and SPIN_REPOSITORY by token and the SpinService constructor does not change; the new route and the extra `spinId` response field are additive. Business rule and permission check live in the Application API (ADR-0016). Returning 200 on a repeat makes the client retry-safe after a lost response (AC3, AC9).
  - description: |
      Update the in-memory SpinRepository fakes in existing API specs to implement collectWin (service and controller specs), and extend the pg spec's beforeAll to also apply 003_players.sql and 006_spin_collected.sql.
    files:
      - services/api/src/spin/spin.service.spec.ts
      - services/api/src/spin/spin.controller.spec.ts
      - services/api/src/spin/pg-spin.repository.spec.ts
    rationale: |
      Interface change must not break existing tests.
  - description: |
      Web API client. `SpinOutcome` gains `spinId: string`. Add
      `postCollect(spinId: string, guestId: string, signal?: AbortSignal): Promise<{ credited: number; balance: number; alreadyCollected: boolean }>` calling `POST ${base}/spin/${spinId}/collect` with the x-guest-id header; non-2xx throws Error(`Collect failed: ${status}`).
    files:
      - apps/web/src/slot/spinApi.ts
      - apps/web/src/slot/spinApi.test.ts
    rationale: |
      Mirrors postSpin; the client never decides an outcome (ADR-0016). Unchanged callers: apps/web/src/balance/playerBalance.ts only imports `getGuestId`, which is re-exported untouched.
  - description: |
      Hook change in useSlotGame. Signature: `useSlotGame(spin = postSpin, { startBalance, freeGamesActive, collect = postCollect })`. A spin now debits the stake as before but no longer adds the win: if the win is above 0 it sets `pendingWin = { spinId, cents }` and `lastWin`; a win of 0 leaves no pending win. New state `collecting`, `collectError`, `collected` (last collected amount, for the banner). `collect()` returns early if no pendingWin or already collecting; on success it adds the server-confirmed `credited` amount to the balance, clears pendingWin, sets collected and clears the error; on failure it leaves balance and pendingWin untouched and sets collectError. `canSpin` becomes `!spinning && !collecting && !pendingWin && cents >= toCents(bet)`; bet steppers are also locked while a win is pending. Starting a new spin clears the collected banner.
    files:
      - apps/web/src/slot/useSlotGame.ts
      - apps/web/src/slot/useSlotGame.test.tsx
    rationale: |
      AC1-AC9 behaviour lives here. Using the server's `credited` value (not the client's own win figure) means a repeat collect adds 0. The existing test that expects the win to be credited at spin time (balance 1024) is changed to expect 999 plus a pending win.
  - description: |
      SlotGamePage gains an optional prop `collect?: (spinId: string, guestId: string) => Promise<CollectOutcome>` passed to the hook (for tests). SlotGamePage UI, taken from the approved Reels prototype (win-pending, collected and error states) and added inside the existing page; the page keeps its current TopBar, ReelGrid and BetControl. When pendingWin is set, below the bet card: `.alert .alert-warning` role=status (data-wf-id win-banner) "You won {win}. Collect it before you spin again.", then a row with `.btn .btn-primary` "Collect {win}" (data-wf-id collect; disabled with a `.spinner` and label "Collecting" while the request runs) and the hint "Spin is off until you collect." The plain Spin button stays rendered but disabled (existing disabled={!game.canSpin}). On collect failure, `.alert .alert-danger` role=alert (data-wf-id collect-error): "The win could not be collected. Your win is still waiting. Try again." and the Collect button is relabelled "Try again" (retry-collect), hint "Your balance is still {balance}. Spin stays off until the {win} win is collected." After success, `.alert .alert-success` role=status (data-wf-id collected-banner) "{win} added to your balance." with the hint "This win is collected. Collecting it again will not add credits." and the Spin button enabled. The existing "Choose a bet, then press Spin." hint shows only when nothing is pending or collected. Reuse BetControl unchanged. Styling uses only classes already loaded through index.css (design-system/prototype-utils.css: .alert, .alert-warning, .alert-success, .alert-danger, .btn, .btn-primary, .btn-lg, .spinner, .stack) and tokens --space-2, --space-3, --font-size-sm, --color-fg-muted via the same Tailwind arbitrary-value pattern the page already uses.
    files:
      - apps/web/src/slot/SlotGamePage.tsx
      - apps/web/src/slot/SlotGamePage.test.tsx
    rationale: |
      Unchanged callers: apps/web/src/App.tsx renders SlotGamePage with its existing props only; the new `collect` prop is optional and defaults to postCollect, so App.tsx needs no change. Builds the prototype's three collect states; no new component is needed (alerts and buttons are design-system classes, BetControl is unchanged). The prototype's separate disabled "Spin again" button is not duplicated: the page already has one Spin button, and AC4 asks for that plain Spin to be disabled.
  - description: |
      Playwright e2e for the collect path against the stubbed API, added to the existing app.spec.ts.
    files:
      - apps/web/e2e/app.spec.ts
    rationale: |
      End-to-end check of AC1, AC4-AC6 in a browser.
tests:
  - |
    AC3 API service/repo (services/api/src/spin/spin.service.spec.ts), written first:
    ```ts
    const first = await service.collect('guest-1', out.spinId);
    const again = await service.collect('guest-1', out.spinId);
    expect(first).toMatchObject({ credited: out.evaluation.totalWin, alreadyCollected: false });
    expect(again).toEqual({ credited: 0, balance: first.balance, alreadyCollected: true });
    ```
  - |
    AC1 API (services/api/src/spin/pg-spin.repository.spec.ts, runs when TEST_DATABASE_URL is set): a stored record with totalWin 10 for a player with balance 120 collects to 130.
    ```ts
    const r = await repo.collectWin(playerId, rec.id);
    expect(r).toEqual({ status: 'credited', credited: 10, balance: 130 });
    ```
  - |
    AC3 concurrent (same pg spec): two simultaneous requests credit once.
    ```ts
    const rs = await Promise.all([repo.collectWin(p, id), repo.collectWin(p, id)]);
    expect(rs.filter((r) => r.status === 'credited')).toHaveLength(1);
    expect((await players.getBalance(p))).toBe(130);
    ```
  - |
    AC2 API: when the credit statement fails the transaction rolls back and the win stays collectable.
    ```ts
    await expect(failingRepo.collectWin(p, id)).rejects.toThrow();
    expect(await repo.collectWin(p, id)).toMatchObject({ status: 'credited' });
    ```
  - |
    Scoping and unknown ids (controller spec): a guest other than the spinner, an unknown id, a non-UUID id and a zero-win spin all answer 404 and change no balance.
    ```ts
    await expect(controller.collect(OTHER_GUEST, spinId)).rejects.toBeInstanceOf(NotFoundException);
    ```
  - |
    Existing data (pg spec): after applying 006 to a table holding a pre-migration winning row, that row is not collectable and stays readable.
    ```ts
    expect(await repo.collectWin(p, oldId)).toEqual({ status: 'already-collected', balance: 120 });
    expect((await repo.findByPlayer(p))[0].totalWin).toBe(10);
    ```
  - |
    AC1 web hook (useSlotGame.test.tsx): after a winning spin the balance is not credited until collect.
    ```ts
    await act(() => result.current.spin());
    expect(result.current.balance).toBe(999);
    await act(() => result.current.collect());
    expect(result.current.balance).toBe(1009); // 1000 - 1 stake + credited 10
    ```
  - |
    AC2 and AC7 web hook: a rejected collect changes nothing.
    ```ts
    const collect = vi.fn().mockRejectedValue(new Error('boom'));
    await act(() => result.current.collect());
    expect(result.current.balance).toBe(999);
    expect(result.current.pendingWin).not.toBeNull();
    expect(result.current.collectError).not.toBeNull();
    ```
  - |
    AC3 web hook: after a successful collect, a second collect() makes no request and the balance is unchanged; a server reply of credited 0 adds nothing.
    ```ts
    await act(() => result.current.collect());
    await act(() => result.current.collect());
    expect(collect).toHaveBeenCalledTimes(1);
    expect(result.current.balance).toBe(1009);
    ```
  - |
    AC4 web (SlotGamePage.test.tsx): with a pending win the plain Spin button is disabled.
    ```ts
    expect(screen.getByRole('button', { name: 'Spin' })).toBeDisabled();
    ```
  - |
    AC5 and AC6 web page: after a successful collect Collect is gone and the banner shows.
    ```ts
    fireEvent.click(screen.getByRole('button', { name: /Collect/ }));
    expect(await screen.findByText(/added to your balance/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Collect|Try again/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spin' })).toBeEnabled();
    ```
  - |
    AC7 and AC8 web page: after a failed collect an alert is shown and the win is still collectable.
    ```ts
    expect(await screen.findByRole('alert')).toHaveTextContent('The win could not be collected');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Spin' })).toBeDisabled();
    ```
  - |
    AC9 web page: collect fails, then succeeds; the balance rises by the win once.
    ```ts
    collect.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce({ credited: 10, balance: 130, alreadyCollected: false });
    fireEvent.click(screen.getByRole('button', { name: /Collect/ }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText(/added to your balance/);
    expect(balanceText()).toHaveTextContent('1009.00');
    ```
  - |
    spinApi.test.ts: postCollect sends POST to /spin/<id>/collect with x-guest-id and throws on a non-ok status; postSpin's result carries spinId.
    ```ts
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/spin\/abc\/collect$/), expect.objectContaining({ method: 'POST' }));
    ```
  - |
    e2e (apps/web/e2e/app.spec.ts): a spin that wins shows a disabled Spin and a Collect button; pressing Collect shows the collected banner and re-enables Spin.
assumptions_or_open_questions:
  - |
    The server has no debit yet (the wallet story owns it) while the web hook still debits the stake locally. So the web balance after Collect is the local balance plus the server-confirmed credited amount, not the server's stored balance, and the two will differ until the wallet story lands. The API still returns the server balance in the collect response so the wallet story can switch the client to it. Please confirm this interim behaviour.
  - |
    A pending win is held only in the page session on the client (the server knows the win from the spin record but offers no "list my uncollected wins" read). A reload during a pending win therefore loses the Collect button, and that win can no longer be collected from the UI. Restoring it needs a read endpoint and is not in the acceptance criteria; treat it as a follow-up unless you want it in this story.
  - |
    The prototype shows amounts as pounds with a currency sign (£10.00); the existing page and TopBar show bare numbers with two decimals. The plan follows the existing page (no currency sign).
  - |
    The prototype's separate disabled "Spin again" button is dropped in favour of the page's single existing Spin button, which is disabled while a win is pending (AC4).
  - |
    Wins credited by the old client-side behaviour were never stored server-side; migration 006 marks every existing spin record as already collected so none can be paid out again.
decisions:
  - decision: Make a repeated or concurrent collect a no-op that answers 200 with credited 0
    rationale: |
      The collected mark and the credit commit in one transaction guarded by `collected_at IS NULL`, so the database, not the client, decides duplicates, and a retry after a lost response is safe.
    alternatives:
      - Client-generated idempotency key stored per request
      - Return 409 on a repeat
    durable: true
    evidence:
      - services/api/src/spin/pg-spin.repository.ts
    scope: api
    status: follows
    follows_adr:
      - ADR-0016
  - decision: Identify the win to collect by the spin record id in the path, scoped to the guest session player
    rationale: |
      The spin record already holds the server-computed win, so the client sends no amount and cannot collect another player's win.
    alternatives:
      - POST /collect with an amount in the body
      - A separate pending_wins table
    durable: true
    evidence:
      - services/api/src/spin/spin.service.ts
      - services/api/src/spin/spin.controller.ts
    scope: api
    status: follows
    follows_adr:
      - ADR-0016
      - ADR-0020
  - decision: Mark all pre-existing spin records as collected in migration 006
    rationale: |
      Their wins were already credited by the old client-side logic; leaving them uncollected would let old wins be paid again.
    alternatives:
      - Leave them NULL and rely on a cutoff date
    durable: false
    evidence: []
    scope: api
    status: proposed
open_questions: []
estimated_points: 5
package_dependencies: []
notes: |
  ### Data & rollout

  - **Existing data**: migration `services/api/migrations/006_spin_collected.sql` adds a nullable `collected_at` column. Existing rows are filled with the migration time (add with NOT NULL DEFAULT now(), then drop the default and the NOT NULL) so they read as already collected and cannot be paid out; they stay fully readable by `findByPlayer`.
  - **Backfill / seed**: the backfill is the column default above; no separate script. Safe to re-run: ADD COLUMN IF NOT EXISTS, and the two DROPs are no-ops the second time, so it never re-marks new pending wins.
  - **Settings**: none new (DATABASE_URL already required).
  - **Provisioning**: none; the players table (003) must already exist, as the balance read already requires it.
  - **Order and rollback**: apply 006 before deploying the new API (the new insert/collect code reads the column). Rollback: redeploy the old API; the extra nullable column is harmless and can stay.

  Mirrors the existing spin transaction pattern in PgSpinRepository.saveWithJackpot. The bet debit (wallet story) and free-games totals are untouched.

  ```mermaid
  flowchart TD
    Page[SlotGamePage] --> Hook[useSlotGame]
    Hook --> SpinApi[spinApi postSpin/postCollect]
    SpinApi --> Ctrl[SpinController]
    Ctrl --> Svc[SpinService]
    Svc --> Repo[PgSpinRepository]
    Repo --> DB[(spin_records, players)]
    Page --> Bet[BetControl]
    classDef touched fill:#f96,color:#000
    class Page,Hook,SpinApi,Ctrl,Svc,Repo touched
  ```
review_focus: |
  IN: the collect endpoint, the collected_at migration, the pending/collect/error/collected UI on the existing slot page, and the hook change that stops crediting wins at spin time. OUT: bet debit (wallet story), free-games totals, restoring a pending win after reload. Riskiest part is the PgSpinRepository.collectWin transaction (once-only credit under concurrency, rollback on failure) and the migration's treatment of existing rows. The web balance deliberately adds the server's credited amount to the local balance until the wallet story makes the server balance authoritative.
