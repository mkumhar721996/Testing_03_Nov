import type { RunResult } from './resultsApi'

/** A run that could not run is a warning with its reason, never a failure. */
export function CouldNotRunAlert({ run }: { run: RunResult }) {
  return (
    <>
      <div className="alert alert-warning" role="alert">
        <strong>Could not run.</strong> {run.reason}
      </div>
      <p className="meta meta-after-alert">
        {formatWhen(run.finishedAt)}. Stories and criteria below were not run, so none of them failed.
      </p>
    </>
  )
}

export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
