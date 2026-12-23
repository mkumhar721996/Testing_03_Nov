import { ResultBadge } from './ResultBadge'
import type { StoryResult } from './resultsApi'

const KIND_LABEL = { web_app: 'Web app', api: 'API' } as const

function countText(story: StoryResult): string {
  return story.outcome === 'not_run' && story.passedCount === 0 && story.criteria.every((c) => c.outcome === 'not_run')
    ? `${story.criteria.length} criteria not run`
    : `${story.passedCount} of ${story.criteria.length} criteria passed`
}

export function StoryResults({ story, defaultOpen }: { story: StoryResult; defaultOpen: boolean }) {
  return (
    <details className="story" open={defaultOpen}>
      <summary>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="icon chev">
          <path d="M6 9l6 6 6-6" />
        </svg>
        <span className="title">
          {story.title} <span className="id">{story.storyKey}</span>
        </span>
        <span className="badge badge-neutral">{KIND_LABEL[story.kind]}</span>
        <ResultBadge outcome={story.outcome} />
        <span className="count">{countText(story)}</span>
      </summary>
      <div className="body">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Acceptance criterion</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {story.criteria.map((c, i) => (
                <tr key={i}>
                  <td>
                    {c.text}
                    {c.outcome === 'failed' && c.failureMessage ? <div className="reason">{c.failureMessage}</div> : null}
                  </td>
                  <td>
                    <ResultBadge outcome={c.outcome} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  )
}
