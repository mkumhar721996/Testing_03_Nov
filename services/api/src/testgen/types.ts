export interface TrackerCriterion {
  storyId: string;
  storyTitle: string;
  number: number;
  text: string;
  approved: boolean;
}

export type CriterionKind = 'web' | 'api';

export type TestVerdict = { verdict: 'test'; kind: CriterionKind; fileName: string; code: string };

export type Authored = TestVerdict | { verdict: 'flag'; reason: string };

export interface TestAuthor {
  author(c: TrackerCriterion): Promise<Authored>;
}

export interface GenerationRequest {
  release: string;
  requestedBy: string;
  trackerPath: string;
}

export interface GeneratedFile {
  path: string;
  content: string;
}

export interface FlaggedCriterion {
  storyId: string;
  number: number;
  text: string;
  reason: string;
}

export interface GenerationResult {
  runId: string;
  files: GeneratedFile[];
  flagged: FlaggedCriterion[];
  url: string;
}

export interface Proposal {
  branch: string;
  baseBranch: string;
  files: GeneratedFile[];
  title: string;
  body: string;
}

export interface ProposalPublisher {
  publish(p: Proposal): Promise<{ url: string }>;
}

export interface CheckResult {
  ok: boolean;
  output: string;
}

export interface GenerationDeps {
  readTracker(path: string): Promise<TrackerCriterion[]>;
  author: TestAuthor;
  checks(files: GeneratedFile[]): Promise<CheckResult>;
  publisher: ProposalPublisher;
  baseBranch: string;
  newRunId?: () => string;
}
