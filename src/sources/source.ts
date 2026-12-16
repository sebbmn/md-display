import { normalizeRepoInput } from '../router';
import type { RepoSource, RepoTarget } from '../types';
import { GitHubSource } from './github';
import { LocalSource } from './local';

export type RepoErrorCode =
  | 'INVALID_REPO'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'FILE_NOT_FOUND'
  | 'NETWORK';

export class RepoLoadError extends Error {
  readonly code: RepoErrorCode;
  readonly status?: number;
  readonly resetAt?: number;

  constructor(
    code: RepoErrorCode,
    message: string,
    options?: { status?: number; resetAt?: number },
  ) {
    super(message);
    this.name = 'RepoLoadError';
    this.code = code;
    this.status = options?.status;
    this.resetAt = options?.resetAt;
  }
}

export function encodeRepoPath(repoPath: string): string {
  return repoPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function parseRepoTarget(repoParam: string, refParam?: string | null): RepoTarget | null {
  const normalized = normalizeRepoInput(repoParam);
  if (!normalized) return null;

  if (normalized.repo === 'local') {
    return {
      kind: 'local',
      fixture: 'default',
      rawParam: 'local',
    };
  }

  if (normalized.repo.startsWith('local/')) {
    return {
      kind: 'local',
      fixture: normalized.repo.slice('local/'.length),
      rawParam: normalized.repo,
    };
  }

  const [owner, repo] = normalized.repo.split('/');
  const ref = refParam?.trim() || normalized.ref;

  return {
    kind: 'github',
    owner,
    repo,
    ...(ref ? { ref } : {}),
    rawParam: `${owner}/${repo}`,
  };
}

export function createRepoSource(target: RepoTarget): RepoSource {
  if (target.kind === 'local') {
    return new LocalSource(target);
  }
  return new GitHubSource(target);
}
