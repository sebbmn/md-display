import {
  CACHE_TTL_MS,
  MAX_SHALLOW_DIR_REQUESTS,
  STORAGE_KEYS,
} from '../config';
import { buildRepoIndex } from '../content/tree';
import type { RepoIndex, RepoSource, RepoTarget } from '../types';
import { encodeRepoPath, RepoLoadError } from './source';

const TOKEN_STORAGE_KEY = STORAGE_KEYS.githubToken;
const CACHE_PREFIX = STORAGE_KEYS.repoCachePrefix;

interface CachedEntry<T> {
  ts: number;
  value: T;
}

interface SerializedRepoIndex extends Omit<RepoIndex, 'allMarkdownPaths'> {
  allMarkdownPaths: string[];
}

interface GitHubRepoResponse {
  name: string;
  description: string | null;
  default_branch: string;
}

interface GitHubTreeItem {
  path: string;
  type: 'blob' | 'tree' | string;
  sha?: string;
}

interface GitHubTreeResponse {
  tree: GitHubTreeItem[];
  truncated?: boolean;
}

interface GitHubContentItem {
  path: string;
  name: string;
  type: 'file' | 'dir' | string;
  sha?: string;
}

export function getGitHubToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setGitHubToken(token: string | null): void {
  try {
    if (token && token.trim()) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token.trim());
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in private browsing contexts
  }
}

function readCache<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedEntry<T>;
    if (Date.now() - parsed.ts > CACHE_TTL_MS) {
      sessionStorage.removeItem(`${CACHE_PREFIX}${key}`);
      return null;
    }
    return parsed.value;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, value: T): void {
  try {
    const payload: CachedEntry<T> = { ts: Date.now(), value };
    sessionStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Ignore quota exceeded errors
  }
}

export function clearRepoCache(repoKey?: string): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (!key || !key.startsWith(CACHE_PREFIX)) continue;
      if (!repoKey || key.startsWith(`${CACHE_PREFIX}${repoKey}:`)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

export class GitHubSource implements RepoSource {
  readonly target: Extract<RepoTarget, { kind: 'github' }>;
  private resolvedBranch: string;
  private readonly fetchFn: typeof fetch;

  constructor(
    target: Extract<RepoTarget, { kind: 'github' }>,
    fetchFn: typeof fetch = globalThis.fetch.bind(globalThis),
  ) {
    this.target = target;
    this.resolvedBranch = target.ref ?? 'HEAD';
    this.fetchFn = fetchFn;
  }

  private get cachePrefix(): string {
    return `gh:${this.target.owner}/${this.target.repo}@${this.target.ref ?? 'default'}`;
  }

  private buildApiHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
    };
    const token = getGitHubToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  private async fetchApiJson<T>(url: string, notFoundMessage: string): Promise<T> {
    let response: Response;
    try {
      response = await this.fetchFn(url, { headers: this.buildApiHeaders() });
    } catch {
      throw new RepoLoadError(
        'NETWORK',
        'Could not reach GitHub. Check your network connection and try again.',
      );
    }

    if (response.status === 404) {
      throw new RepoLoadError('NOT_FOUND', notFoundMessage, { status: 404 });
    }

    if (response.status === 403 || response.status === 429) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      const resetHeader = response.headers.get('x-ratelimit-reset');
      const resetAt = resetHeader ? Number.parseInt(resetHeader, 10) * 1000 : undefined;
      if (remaining === '0' || response.status === 429) {
        throw new RepoLoadError(
          'RATE_LIMITED',
          'GitHub API rate limit exceeded (60 unauthenticated requests/hour). Wait a moment or add a temporary GitHub token below.',
          { status: response.status, resetAt },
        );
      }
      throw new RepoLoadError(
        'NOT_FOUND',
        `Access denied for ${this.target.owner}/${this.target.repo}. Make sure the repository is public.`,
        { status: response.status },
      );
    }

    if (!response.ok) {
      throw new RepoLoadError(
        'NETWORK',
        `GitHub API returned status ${response.status} while loading ${this.target.owner}/${this.target.repo}.`,
        { status: response.status },
      );
    }

    return (await response.json()) as T;
  }

  private async loadShallowPathsViaContents(
    branch: string,
  ): Promise<{ paths: string[]; fileShas: Record<string, string> }> {
    const { owner, repo } = this.target;
    const rootUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents?ref=${encodeURIComponent(branch)}`;
    const rootItems = await this.fetchApiJson<GitHubContentItem[]>(
      rootUrl,
      `Could not list contents of ${owner}/${repo}.`,
    );

    const paths: string[] = [];
    const fileShas: Record<string, string> = {};
    const dirs: string[] = [];

    for (const item of rootItems) {
      if (item.name.startsWith('.') || item.name === 'node_modules') continue;
      if (item.type === 'file') {
        paths.push(item.path);
        if (item.sha) fileShas[item.path] = item.sha;
      } else if (item.type === 'dir') {
        dirs.push(item.path);
      }
    }

    const dirsToInspect = dirs.slice(0, MAX_SHALLOW_DIR_REQUESTS);
    const dirResults = await Promise.allSettled(
      dirsToInspect.map((dirPath) => {
        const dirUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeRepoPath(dirPath)}?ref=${encodeURIComponent(branch)}`;
        return this.fetchApiJson<GitHubContentItem[]>(dirUrl, `Could not list ${dirPath}.`);
      }),
    );

    for (const result of dirResults) {
      if (result.status !== 'fulfilled') continue;
      for (const item of result.value) {
        if (item.type === 'file') {
          paths.push(item.path);
          if (item.sha) fileShas[item.path] = item.sha;
        }
      }
    }

    return { paths, fileShas };
  }

  async loadIndex(options: { bypassCache?: boolean } = {}): Promise<RepoIndex> {
    const cacheKey = `${this.cachePrefix}:index`;
    if (!options.bypassCache) {
      const cached = readCache<SerializedRepoIndex>(cacheKey);
      if (cached) {
        if (cached.branch) this.resolvedBranch = cached.branch;
        return {
          ...cached,
          allMarkdownPaths: new Set(cached.allMarkdownPaths),
        };
      }
    }

    const { owner, repo, ref } = this.target;
    let branch = ref;
    let description: string | undefined;

    if (!branch) {
      const metaUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
      const repoMeta = await this.fetchApiJson<GitHubRepoResponse>(
        metaUrl,
        `Repository "${owner}/${repo}" was not found or is private.`,
      );
      branch = repoMeta.default_branch;
      description = repoMeta.description ?? undefined;
    }

    this.resolvedBranch = branch;

    const treeUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
    const treeData = await this.fetchApiJson<GitHubTreeResponse>(
      treeUrl,
      `Branch or ref "${branch}" was not found in "${owner}/${repo}".`,
    );

    let filePaths: string[];
    const fileShas: Record<string, string> = {};
    if (treeData.truncated) {
      const shallow = await this.loadShallowPathsViaContents(branch);
      filePaths = shallow.paths;
      Object.assign(fileShas, shallow.fileShas);
    } else {
      filePaths = [];
      for (const item of treeData.tree) {
        if (item.type === 'blob') {
          filePaths.push(item.path);
          if (item.sha) fileShas[item.path] = item.sha;
        }
      }
    }

    const index = buildRepoIndex(filePaths, {
      name: `${owner}/${repo}`,
      displayName: repo,
      description,
      branch,
      fileShas,
    });

    const serializable: SerializedRepoIndex = {
      ...index,
      allMarkdownPaths: Array.from(index.allMarkdownPaths),
    };
    writeCache(cacheKey, serializable);

    return index;
  }

  async loadFile(path: string, options: { bypassCache?: boolean } = {}): Promise<string> {
    const cacheKey = `${this.cachePrefix}:file:${this.resolvedBranch}:${path}`;
    if (!options.bypassCache) {
      const cached = readCache<string>(cacheKey);
      if (cached !== null) return cached;
    }

    const url = this.resolveAssetUrl(path);
    let response: Response;
    try {
      response = await this.fetchFn(url);
    } catch {
      throw new RepoLoadError(
        'NETWORK',
        `Network error while fetching "${path}" from GitHub.`,
      );
    }

    if (response.status === 404) {
      throw new RepoLoadError('FILE_NOT_FOUND', `File "${path}" was not found in this repository.`, {
        status: 404,
      });
    }

    if (!response.ok) {
      throw new RepoLoadError(
        'NETWORK',
        `Failed to load "${path}" (HTTP ${response.status}).`,
        { status: response.status },
      );
    }

    const text = await response.text();
    writeCache(cacheKey, text);
    return text;
  }

  resolveAssetUrl(path: string): string {
    const { owner, repo } = this.target;
    return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeRepoPath(this.resolvedBranch)}/${encodeRepoPath(path)}`;
  }

  getSourceUrl(path?: string): string {
    const { owner, repo } = this.target;
    const base = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    if (!path) return base;
    return `${base}/blob/${encodeRepoPath(this.resolvedBranch)}/${encodeRepoPath(path)}`;
  }
}
