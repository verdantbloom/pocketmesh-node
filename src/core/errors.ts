/** Error code of the shared fixtures. Every refused document carries it. */
export type ErrorCode = 'E_INVALID';

/** Carries every problem found, not only the first. */
export class MeshError extends Error {
  readonly code: ErrorCode = 'E_INVALID';
  readonly problems: string[];

  constructor(problems: string[]) {
    super(problems.join('\n'));
    this.name = 'MeshError';
    this.problems = problems;
  }
}
