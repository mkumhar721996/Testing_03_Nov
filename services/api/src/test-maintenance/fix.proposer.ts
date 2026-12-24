import type { RunFailure } from './playwright-report';

export interface ProposedFix {
  file: string;
  line: number;
  before: string;
  after: string;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A quoted string literal from the message, or a bare number/boolean literal. */
function pattern(expected: string, received: string): { re: RegExp; replace: (quote: string) => string } | undefined {
  const quoted = /^"(.*)"$/.exec(expected);
  const receivedQuoted = /^"(.*)"$/.exec(received);
  if (quoted && receivedQuoted) {
    const inner = receivedQuoted[1];
    if (/[\\\n]/.test(inner)) return undefined;
    return {
      re: new RegExp(`(['"\`])${escapeRegExp(quoted[1])}\\1`, 'g'),
      replace: (q) => (inner.includes(q) ? '' : `${q}${inner}${q}`),
    };
  }
  if (/^-?\d+(\.\d+)?$|^(true|false)$/.test(expected) && /^-?\d+(\.\d+)?$|^(true|false)$/.test(received)) {
    return { re: new RegExp(`(?<![\\w.])${escapeRegExp(expected)}(?![\\w.])`, 'g'), replace: () => received };
  }
  return undefined;
}

/** A one-line replacement swapping the expected literal for the received one, only when it occurs exactly once. */
export function proposeFix(f: RunFailure, sourceLine: string | undefined): ProposedFix | undefined {
  if (sourceLine === undefined || f.line === undefined || f.expected === undefined || f.received === undefined) {
    return undefined;
  }
  const p = pattern(f.expected, f.received);
  if (!p) return undefined;
  const matches = sourceLine.match(p.re) ?? [];
  if (matches.length !== 1) return undefined;
  const replacement = p.replace(matches[0][0]);
  if (!replacement) return undefined;
  const after = sourceLine.replace(p.re, () => replacement);
  if (after === sourceLine) return undefined;
  return { file: f.file, line: f.line, before: sourceLine, after };
}
