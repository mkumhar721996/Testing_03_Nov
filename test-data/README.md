# Test data

`seed.sql` is the only source of data for the Playwright suites. Every test run builds a new
PostgreSQL database from `services/api/migrations/*.sql` and then applies `seed.sql`, so a run
always starts from exactly these rows and never sees what an earlier run changed.

- A suite must not depend on any data other than what `seed.sql` inserts, or on what it creates itself.
- Change the seed in the same change as the specs that rely on it.
- The seed is applied only to throwaway per-run databases, never to the application database.
