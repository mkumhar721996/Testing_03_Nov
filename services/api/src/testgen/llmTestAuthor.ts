import type { Authored, TestAuthor, TrackerCriterion } from './types';

const PROMPT = `You write Playwright tests (TypeScript) from one approved acceptance criterion.
Decide the criterion's kind:
- "web": a journey in the web app. Use the { page } fixture, page.goto('/') and a relative baseURL.
- "api": a behaviour of the Application API. Use the { request } fixture with request.get/post/put/patch/delete and relative URLs.
If the criterion is ambiguous or cannot be tested automatically, do not guess: flag it.
The code must start with: import { test, expect } from '@playwright/test';
Reply with ONLY one JSON object, either
{"verdict":"test","kind":"web"|"api","fileName":"<short-name>","code":"<full spec file>"}
or {"verdict":"flag","reason":"<why a person must look at it>"}.`;

/** Model-backed TestAuthor (Anthropic Messages API). The key comes from ANTHROPIC_API_KEY; never committed. */
export class LlmTestAuthor implements TestAuthor {
  constructor(
    private readonly apiKey: string,
    private readonly model = 'claude-sonnet-5-5',
  ) {}

  async author(c: TrackerCriterion): Promise<Authored> {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 4096,
        system: PROMPT,
        messages: [{ role: 'user', content: `Story ${c.storyId} (${c.storyTitle}), criterion ${c.number}:\n${c.text}` }],
      }),
    });
    if (!res.ok) throw new Error(`Model request failed: HTTP ${res.status}`);
    const data = (await res.json()) as { content: { type: string; text?: string }[] };
    const text = data.content.find((b) => b.type === 'text')?.text ?? '';
    return parseAuthored(text);
  }
}

export function parseAuthored(text: string): Authored {
  const match = text.match(/\{[\s\S]*\}/);
  try {
    const v = JSON.parse(match?.[0] ?? '');
    if (v.verdict === 'test' && (v.kind === 'web' || v.kind === 'api') && typeof v.code === 'string') {
      return { verdict: 'test', kind: v.kind, fileName: String(v.fileName ?? ''), code: v.code };
    }
    if (v.verdict === 'flag' && typeof v.reason === 'string') return { verdict: 'flag', reason: v.reason };
  } catch {
    // fall through: an unreadable answer is flagged for a person, never guessed at
  }
  return { verdict: 'flag', reason: 'The model gave no usable answer for this criterion' };
}
