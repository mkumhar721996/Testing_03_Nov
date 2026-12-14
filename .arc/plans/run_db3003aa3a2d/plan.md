summary: |
  Build the Trip itinerary screen from the attached design (design-v2 (2).html) end to end. The Web App gets a
  `#/trips/:id` page showing one column per trip day, type filter chips with a visible-activity count, an Add activity
  dialog (validation, focus, cancel), Share trip (copies the link and confirms), and the loading, empty and error states.
  The Application API gets the data behind it: `trips` and `trip_activities` tables, `GET /trips/:id` (days derived from
  the trip's date range, activities grouped by day) and `POST /trips/:id/activities`, with an append-only audit entry for
  each new activity. Day columns and activities come from the API, not from the prototype's inline sample JSON.
scope:
  - description: |
      Migration `006_trips.sql` (tool-neutral SQL, same style as 004_technicians.sql). Creates `trips`
      (id uuid pk, name, start_date, end_date, CHECK end_date >= start_date), `trip_activities`
      (id uuid pk, trip_id fk, day date, start_time time, kind text CHECK in Sight/Food/Transport/Stay/Flight,
      name text CHECK btrim(name) <> '', created_at) with an index on (trip_id, day, start_time), and an append-only
      `trip_audit_log` (id, trip_id, activity_id, actor, action, before jsonb, after jsonb, at) per ADR-0021.
    files:
      - services/api/migrations/006_trips.sql
    rationale: |
      The screen needs stored trips and activities; no such tables exist (checked migrations 001-005).
  - description: |
      API trips module: model + validation, repository interface (`TRIP_REPOSITORY` token), `PgTripRepository`,
      `TripsService`, `TripsController` with `GET /trips/:id` and `POST /trips/:id/activities`, registered in AppModule.
      Signatures:
      ```ts
      export interface TripView { id: string; name: string; startDate: string; endDate: string;
        days: { label: string; date: string; activities: ActivityView[] }[] }
      export interface ActivityView { id: string; name: string; time: string; kind: ActivityKind }
      export interface TripRepository {
        getTrip(id: string): Promise<TripRow | null>
        listActivities(tripId: string): Promise<ActivityView[] & { day: string }[]>
        addActivity(tripId: string, a: NewActivity, actor: string): Promise<ActivityView> // inserts row + audit entry in one transaction
      }
      ```
      Day columns are derived server-side from start_date..end_date with label `Day N` (ADR-0016); activities sorted by
      time. POST validates: name trimmed non-empty (400 'Enter a name for this activity.'), day inside the trip's range,
      time HH:MM, kind in the allowed set; unknown trip is 404. Both routes use the existing `CurrentIdentity` decorator.
    files:
      - services/api/src/trips/trip.model.ts
      - services/api/src/trips/trip.validation.ts
      - services/api/src/trips/trip.repository.ts
      - services/api/src/trips/pg-trip.repository.ts
      - services/api/src/trips/trips.service.ts
      - services/api/src/trips/trips.controller.ts
      - services/api/src/app.module.ts
    rationale: |
      Mirrors the technicians and capacity modules (controller + service + repository token + Pg implementation);
      business rules and writes stay in the API (ADR-0015/0016/0017). app.module.ts only gains a controller and
      providers; services/api/src/main.ts just bootstraps `AppModule` and stays unchanged, since existing routes and
      providers are untouched. Like the other repositories, the new provider throws at startup if DATABASE_URL is unset.
  - description: |
      Web data layer: `tripsApi.ts` (`fetchTrip(id)`, `addActivity(id, input)`, a `TripsApi` interface, same
      `request()` shape and `identityHeaders()` as capacityApi.ts) and `useTrip(id, api)` hook returning
      `{ trip, loading, error, retry, add }` (retry sets loading and refetches, like useSlotCapacity).
    files:
      - apps/web/src/trips/tripsApi.ts
      - apps/web/src/trips/useTrip.ts
    rationale: The Web App only calls the Application API (ADR-0015); hook shape follows useSlotCapacity.ts.
  - description: |
      Trip itinerary UI. `TripItineraryPage` (header with name, dates, travellers-free summary; Share trip and Add
      activity buttons; filter chips All/Sights/Food/Transport with aria-pressed; `role="status"` count text
      `N activity|activities` for the filtered set; one `<section aria-label="Day N">` column per day with heading and
      date; per-day empty text 'Nothing planned. Add an activity for this day.'; page empty state heading
      'No activities planned yet' + 'Add an activity' button; error `role="alert"` 'We could not load this trip' with
      'Try again'; loading shows three skeleton day columns with `aria-busy`). `AddActivityDialog` (role=dialog,
      aria-modal; fields Activity, Day, Time, Type; empty name shows 'Enter a name for this activity.' and sets
      aria-invalid; focus starts on the Activity field; Cancel closes without adding; success closes the dialog and the
      new activity shows in its day column). Share trip calls `navigator.clipboard.writeText(window.location.href)` and
      shows a toast `Link to <trip name> copied`. Route added in App.tsx: `#/trips/<id>`.
      Reuse: existing design-system classes `btn`, `btn-primary`, `btn-secondary`, `chip`, `card`, `badge`, `alert`,
      `alert-danger`, `empty-state`, `skeleton`, `modal`, `backdrop`, `toast`, `field`, `field-error`, `input`, `select`,
      `stack`, `cluster`, `text-muted` from design-system/prototype-utils.css (already imported at index.css line 3).
      The BetControl component is unrelated and not reused.
    files:
      - apps/web/src/trips/TripItineraryPage.tsx
      - apps/web/src/trips/AddActivityDialog.tsx
      - apps/web/src/App.tsx
    rationale: |
      One page + one dialog component; no catalogue component covers a board or dialog.
  - description: |
      Trip layout stylesheet `trips.css`, imported by TripItineraryPage. Defines the classes the prototype uses
      that no design-system file defines: `.trip-page`, `.page-header`, `.trip-toolbar`, `.days-scroll`, `.kanban`,
      `.kanban-col`/`.day-col`, `.col-head`, `.activity`, `.activity-meta`, `.skeleton-card`. Tokens only:
      `--space-1/2/3/4`, `--color-bg-muted`, `--color-border`, `--color-fg-muted`, `--radius-lg`, `--radius-md`,
      `--border-width`, `--font-family-mono`. Board is a horizontally scrolling grid (grid-auto-flow column, min column
      width from `--grid-min-column`-style token if present, else open question below).
    files:
      - apps/web/src/trips/trips.css
    rationale: |
      The prototype's own inline `<style>` carries these rules; they must be re-expressed on the app's real tokens
      (design-system/tokens.css differs from the token set inlined in the prototype, e.g. no --density-gap).
tests:
  - |
    AC1 (web, TripItineraryPage.test.tsx) write first:
    `render(<TripItineraryPage id="t1" api={fakeApi(trip4Days)} />)`
    `const day2 = await screen.findByRole('region', { name: 'Day 2' })`
    `expect(within(day2).getByRole('heading', { name: 'Day 2' })).toBeInTheDocument()`
    `expect(within(day2).getByText('Wed 13 May')).toBeInTheDocument()`
    plus `expect(screen.getAllByRole('region', { name: /^Day \d/ })).toHaveLength(4)`.
  - |
    AC2 (web) trip with `days` all empty:
    `expect(await screen.findByRole('heading', { name: 'No activities planned yet' })).toBeInTheDocument()`
    `expect(screen.getByRole('button', { name: 'Add an activity' })).toBeInTheDocument()`
  - |
    AC3 (web) one day has no activities:
    `expect(within(await screen.findByRole('region', { name: 'Day 4' })).getByText('Nothing planned. Add an activity for this day.')).toBeInTheDocument()`
  - |
    AC4 (web) `await user.click(screen.getByRole('button', { name: 'Add activity' }))`
    `expect(screen.getByRole('dialog', { name: 'Add activity' })).toBeInTheDocument()`
    `expect(screen.getByLabelText('Activity')).toHaveFocus()`
  - |
    AC5 (web) open dialog, press the dialog's submit button with empty name:
    `expect(screen.getByText('Enter a name for this activity.')).toBeInTheDocument()`
    `expect(screen.getByLabelText('Activity')).toHaveAttribute('aria-invalid', 'true')`
    `expect(api.addActivity).not.toHaveBeenCalled()`
  - |
    AC6 (web) type 'Fado dinner', choose Day 2, 20:30, Food, submit; api.addActivity resolves and the refetched trip contains it:
    `expect(api.addActivity).toHaveBeenCalledWith('t1', { name: 'Fado dinner', day: '2026-05-13', time: '20:30', kind: 'Food' })`
    `await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())`
    `expect(within(screen.getByRole('region', { name: 'Day 2' })).getByText('Fado dinner')).toBeInTheDocument()`
  - |
    AC6 (api, trips.controller.spec.ts and trips.service.spec.ts, fake repository) POST with a valid body returns the
    activity; empty name returns 400; day outside range returns 400; unknown trip returns 404; the fake records one audit entry:
    `expect(res).toMatchObject({ name: 'Fado dinner', time: '20:30', kind: 'Food' })`
    `await expect(controller.add(id, 't1', { ...body, name: '  ' })).rejects.toBeInstanceOf(BadRequestException)`
    `expect(repo.audit).toHaveLength(1)`
  - |
    AC7 (web) open dialog, type a name, press Cancel:
    `expect(screen.queryByRole('dialog')).toBeNull()`
    `expect(api.addActivity).not.toHaveBeenCalled()`
  - |
    AC8 (web) `await user.click(screen.getByRole('button', { name: 'Food' }))`
    `expect(screen.queryByText('Belém Tower and pastéis de Belém')).toBeNull()`
    `expect(screen.getByText('Dinner at Time Out Market')).toBeInTheDocument()`
    `expect(screen.getByRole('button', { name: 'Food' })).toHaveAttribute('aria-pressed', 'true')`
    Chip labels are All, Sights, Food, Transport; Sights maps to kind Sight. Filter is client-side over the fetched trip.
  - |
    AC9 (web) `expect(screen.getByRole('status')).toHaveTextContent('9 activities')` unfiltered; after the Food chip
    `toHaveTextContent('2 activities')`; with exactly one visible, `'1 activity'`.
  - |
    AC10 (web) `fetchTrip` rejects: `expect(await screen.findByRole('alert')).toHaveTextContent('We could not load this trip')`;
    click 'Try again' and assert `fetchTrip` was called twice and the days then render.
  - |
    AC11 (web) `fetchTrip` returns a never-resolving promise:
    `expect(document.querySelectorAll('.skeleton').length).toBeGreaterThan(0)` and
    `expect(screen.queryByRole('region', { name: /^Day \d/ })).toBeNull()`; skeleton columns carry `aria-busy="true"`.
  - |
    AC12 (web) stub `navigator.clipboard.writeText = vi.fn().mockResolvedValue(undefined)`; click 'Share trip':
    `expect(navigator.clipboard.writeText).toHaveBeenCalledWith(window.location.href)`
    `expect(await screen.findByRole('status', { name: /copied/i }) ...)` or `findByText('Link to Lisbon and Porto copied')`.
  - |
    Repository integration (api, pg-trip.repository.spec.ts, `describe.skipIf(!process.env.TEST_DATABASE_URL)` like the
    technicians spec): loads 006_trips.sql, inserts a trip, `addActivity` stores the row and one trip_audit_log row with
    actor and after-values; `listActivities` returns time-ordered rows; running the migration twice is a no-op.
  - |
    Route (web, App.test.tsx): setting `window.location.hash = '#/trips/t1'` renders the Trip itinerary page.
assumptions_or_open_questions:
  - |
    The attached prototype's text and the ACs differ in small ways; the ACs win. AC4 calls the field 'Activity name'
    while the prototype label is 'Activity'; the plan uses the label 'Activity' with accessible name matching the
    prototype, because the AC's quoted strings only name the field loosely. Confirm if the label must read 'Activity name'.
  - |
    The prototype also shows a summary strip (Days, Activities, Spent of budget), travellers and a budget/cost per
    activity and a 'Done' badge. No AC covers cost, budget, travellers or done state, so they are left out (no data model
    for them). Only name, dates, Days and activity count are shown.
  - |
    The `design-v9 (1).html` attachment on the linked tracker issue BNTS-22 could not be opened (tracker attachment, not
    a local file); only design-v2 (2).html was read.
  - |
    ADR-0017/0019 want a tenant ID on tenant-owned rows, filtered by the session's tenant. The current Identity
    (identity.ts) carries only userId and role, and no existing table has a tenant column, so the plan follows the
    existing convention and omits tenant_id. If tenancy lands first, trips tables need the column.
  - |
    Trip day label and weekday text: the API returns an ISO date and the label 'Day N'; the web formats the date as
    'Tue 12 May' with `Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' })`.
  - |
    Column minimum width and the modal width token: design-system/prototype-utils.css references --modal-width and
    --grid-min-column; I did not confirm they are defined in tokens.css (the grep for the tokens I checked found
    --space-*, --color-bg-muted, --font-family-mono only). The implementer must read tokens.css and use an existing token;
    if none fits a column width, raise it rather than hard-coding a px value.
decisions:
  - decision: Derive the day columns on the API from the trip's start and end dates and label them 'Day N'
    rationale: Business rules live in the API; the web only renders what it is given, and empty days still get a column (AC3).
    alternatives:
      - Group by distinct activity day on the web, which would drop empty days
    durable: false
    scope: api
    status: follows
    follows_adr: [ADR-0016]
    evidence: []
  - decision: Write an audit entry in the same transaction as each new trip activity
    rationale: ADR-0021 requires an append-only audit entry for every business-record change; no audit table exists yet.
    alternatives:
      - Skip auditing for this story
    durable: false
    scope: api
    status: follows
    follows_adr: [ADR-0021]
    evidence: []
  - decision: Filter by activity type on the client over the fetched trip
    rationale: The whole trip is small and already loaded; AC8/AC9 only need a visible-set count, no query parameter.
    alternatives:
      - A kind query parameter on GET /trips/:id
    durable: false
    scope: web
    status: proposed
    evidence: []
  - decision: Route the page at hash path '#/trips/<id>' in App.tsx
    rationale: App.tsx already uses hash routes as a stand-in until a router lands (see the useRoute comment).
    alternatives:
      - Add a router library
    durable: true
    scope: web
    status: proposed
    evidence:
      - apps/web/src/App.tsx useRoute and the SLOT_CAPACITY / TECHNICIANS hash routes
  - decision: Share trip copies window.location.href via navigator.clipboard and confirms with a toast
    rationale: AC12 asks only for a copied confirmation; there is no share-link endpoint or token in the story.
    alternatives:
      - A server-issued share link
    durable: false
    scope: web
    status: proposed
    evidence: []
open_questions:
  - question: Where do trips come from, given no story here creates them?
    options:
      - Tables only; later story adds trip creation
      - Include a minimal POST /trips in this story
      - Seed one sample trip
    recommendation: Tables only; later story adds trip creation
    rationale: |
      The ACs cover viewing and adding activities only. Creating trips is a separate piece of work, and a seeded sample
      trip would be invented data on a production screen. Tests insert their own trips; an empty database shows the
      not-found error state.
    durable: false
estimated_points: 8
package_dependencies: []
notes: |
  ### Data & rollout

  - **Existing data**: Additive only. `006_trips.sql` creates three new tables with `IF NOT EXISTS`; it touches no existing table or row.
  - **Backfill / seed**: None. No trip is seeded (see the open question); the migration is idempotent and safe to re-run.
  - **Settings**: None new. The API uses the existing `DATABASE_URL`; the Web App uses the existing `VITE_API_BASE_URL`.
  - **Provisioning**: The migration must be applied to the database. The project's migration tool is still undecided (see the header of 004_technicians.sql), so it is run by hand like 001-005.
  - **Order and rollback**: Run the migration before deploying the API (the Pg repository reads the new tables). Rollback: deploy the previous API; the new tables are unused and can stay, or be dropped with `DROP TABLE trip_audit_log, trip_activities, trips`.

  Design system: tokens load through `apps/web/src/index.css` line 2 (`@import "../../../design-system/tokens.css"`) and the standard components through line 3 (`prototype-utils.css`); nothing new to import. New layout classes go in `apps/web/src/trips/trips.css` on those tokens only, with no colour or px literals.

  Missing-AC note: loading state is the `skeleton` class from prototype-utils.css; `skeleton-card` height must be a token-based value (use `--space-*` multiples), not the prototype's 88px.

  ```mermaid
  flowchart TD
    App[apps/web App.tsx hash route]:::touched --> Page[TripItineraryPage]:::touched
    Page --> Dlg[AddActivityDialog]:::touched
    Page --> Hook[useTrip]:::touched
    Hook --> WApi[tripsApi.ts]:::touched
    WApi -->|HTTP| Ctl[TripsController]:::touched
    Ctl --> Svc[TripsService]:::touched
    Svc --> Repo[PgTripRepository]:::touched
    Repo --> Mig[006_trips.sql]:::touched
    Ctl --> Id[capacity/identity.ts CurrentIdentity]
    AppMod[app.module.ts]:::touched --> Ctl
    classDef touched fill:#f96,color:#000
  ```
review_focus: |
  In scope: the Trip itinerary screen (ACs 1-12), the `GET /trips/:id` and `POST /trips/:id/activities` endpoints, the
  trips migration and the audit entry per new activity. Out of scope: creating or editing trips, activity cost, budget,
  travellers, done state, editing or deleting activities, real share links. Riskiest part is the day derivation and day
  validation (dates must be handled as plain ISO dates, not local-time Dates) and the AC wording of labels and messages,
  which tests match literally. No tenant_id is added because the app has no tenant in its session yet (noted as an assumption).
