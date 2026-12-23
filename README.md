# Testing_03_Nov

## Local development

The slot capacity endpoints use a temporary header-based identity (`x-user-id`, `x-user-role`) and return 401 unless `ALLOW_INSECURE_HEADER_IDENTITY=true` is set. Copy `services/api/.env.example` to `services/api/.env` (or export the variable) for development and tests. Never enable it where the API is reachable by untrusted callers.

## Test maintenance

Both Playwright suites (`apps/web` and `services/api`) write a JSON report to `test-results/report.json` and keep a trace and screenshot for each failing test. With `CI` set they retry a failing test twice, so a test that fails and then passes is reported as unstable.

Post that report and a description of the product change (`{ ref, productChanged, changedFiles }`) to `POST /test-maintenance/runs`. Each failing test comes back as `test needs updating` (with a proposed one-line fix) or `possible product bug`, or as unstable, with its evidence. Only the admin role can call these routes. A proposed fix stays pending, and no test file changes, until an admin approves it at `POST /test-maintenance/fixes/:id/approve` (or rejects it at `.../reject`). Approval is refused with 409 when the line was edited since. The request body is limited to 100kb.

Settings: `TEST_MAINTENANCE_REPO_ROOT` is the repository root where approved fixes are written (default: the repository root; only `*.spec.ts` files under `services/api/test/e2e`, `services/api/src` and `apps/web/e2e` are changed). `TEST_ARTIFACTS_BASE_URL` is the prefix of the trace and screenshot links (default empty, so links are the report's relative paths). The module also needs `DATABASE_URL` and migration `006_test_fix_proposals.sql`.
