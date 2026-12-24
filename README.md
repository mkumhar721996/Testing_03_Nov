# Testing_03_Nov

## Local development

The slot capacity endpoints use a temporary header-based identity (`x-user-id`, `x-user-role`) and return 401 unless `ALLOW_INSECURE_HEADER_IDENTITY=true` is set. Copy `services/api/.env.example` to `services/api/.env` (or export the variable) for development and tests. Never enable it where the API is reachable by untrusted callers.

## Test generation

A person starts a run explicitly; nothing schedules it:

```
cd services/api
ANTHROPIC_API_KEY=... pnpm testgen --release <name> --tracker <tracker.xlsx>
```

The tracker path may instead come from `TESTGEN_TRACKER_PATH`. `ANTHROPIC_API_KEY` is the model credential (never commit it); `TESTGEN_MODEL` overrides the model. The machine needs `git` and an authenticated `gh`. The tracker has a `Stories` sheet (`Story ID`, `Title`, `Approval Status`, `Approved By`) and a `Criteria` sheet (`Story ID`, `Criterion #`, `Criterion`); only stories marked `Approved` with an approver are used. Tests are delivered as a pull request from a `testgen/` branch, never to the base branch; ambiguous criteria are listed under "Needs a person".

## Test runs

One request runs both Playwright suites (`apps/web` and `services/api`) in a fresh environment: a checkout of the ref under test and a new PostgreSQL database built from `services/api/migrations` and `test-data/seed.sql` (see `test-data/README.md`), dropped when the run ends. Runs never queue or cancel each other, and a failed test is not re-run. A run ends `passed`, `failed` (a test failed) or `errored` (the environment or a suite could not run, or the time limit passed).

- `POST /test-runs` with `{"ref": "<branch|sha>"}` (default `main`) starts a run and answers `202 {id, status}`; `GET /test-runs/:id` returns its status. Both need `Authorization: Bearer $TEST_RUN_API_TOKEN`.
- `POST /test-runs/changes` takes the GitHub `pull_request` webhook (opened, synchronize, reopened) and starts a run for the head commit; the outcome is posted on it as a commit status named `playwright`.

| Variable | Meaning | When unset |
| --- | --- | --- |
| `TEST_RUN_ADMIN_DATABASE_URL` | PostgreSQL connection whose role may `CREATE DATABASE` and `CREATE ROLE` (each run gets its own role and database) | every run ends `errored` |
| `TEST_RUN_SANDBOX_UID`, `TEST_RUN_SANDBOX_GID` | Unprivileged OS user that installs and suites run as, so the code under test cannot read the API's secrets through `/proc`. The API process must be able to switch to it and `chown` to it (root or `CAP_SETUID`/`CAP_CHOWN`); `TEST_RUN_WORKDIR` must be traversable by it | every run ends `errored` |
| `TEST_RUN_ALLOW_UNSANDBOXED` | `true` runs the code under test as the API user. Local development only: never set it where the API holds real secrets | not allowed |
| `TEST_RUN_WORKDIR` | Where per-run checkouts go | the OS temp directory |
| `TEST_RUN_TIMEOUT_MS` | Time limit per suite | `300000` |
| `TEST_RUN_API_TOKEN` | Bearer token for the run routes | the run routes refuse everything |
| `TEST_RUN_WEBHOOK_SECRET` | Secret that signs the webhook | the webhook answers 503 |
| `GITHUB_TOKEN` | Token allowed to write commit statuses | the outcome is logged, not posted |

The host needs git, pnpm and the Playwright browsers. Apply `services/api/migrations/006_test_runs.sql` before deploying. To configure the GitHub webhook: payload URL `https://<api-host>/test-runs/changes`, content type `application/json`, the same secret as `TEST_RUN_WEBHOOK_SECRET`, event "Pull requests".
