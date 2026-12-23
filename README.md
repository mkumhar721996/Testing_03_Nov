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
