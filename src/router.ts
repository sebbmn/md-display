import { ALL_SECTION_KEY, NAVIGATE_EVENT } from './config';
import type { RouteState } from './types';

export { ALL_SECTION_KEY };

const GITHUB_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;
const FIXTURE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

export interface NormalizedRepo {
  repo: string;
  ref?: string;
}

/**
 * Accepts:
 * - "owner/repo"
 * - "owner/repo@branch"
 * - "https://github.com/owner/repo"
 * - "https://github.com/owner/repo/tree/branch"
 * - "github.com/owner/repo"
 * - "local" or "local/fixture-name"
 */
export function normalizeRepoInput(rawInput: string): NormalizedRepo | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (trimmed === 'local') {
    return { repo: 'local' };
  }

  if (trimmed.startsWith('local/')) {
    const fixture = trimmed.slice('local/'.length).replace(/\/+$/, '');
    if (fixture && FIXTURE_SEGMENT_RE.test(fixture) && fixture !== '.' && fixture !== '..') {
      return { repo: `local/${fixture}` };
    }
    return null;
  }

  let candidate = trimmed;

  // Handle full or protocol-less GitHub URLs
  if (/^(https?:\/\/)?(www\.)?github\.com\//i.test(candidate)) {
    const withProtocol = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    try {
      const url = new URL(withProtocol);
      const parts = url.pathname
        .replace(/^\/+|\/+$/g, '')
        .split('/')
        .filter(Boolean);
      if (parts.length < 2) return null;
      const owner = parts[0];
      const repoName = parts[1].replace(/\.git$/i, '');
      if (!isValidGitHubSegment(owner) || !isValidGitHubSegment(repoName)) {
        return null;
      }
      let ref: string | undefined;
      if ((parts[2] === 'tree' || parts[2] === 'blob') && parts[3]) {
        ref = decodeURIComponent(parts[3]);
      }
      return { repo: `${owner}/${repoName}`, ...(ref ? { ref } : {}) };
    } catch {
      return null;
    }
  }

  // Handle owner/repo or owner/repo@ref
  let ref: string | undefined;
  const atIdx = candidate.indexOf('@');
  if (atIdx !== -1) {
    ref = candidate.slice(atIdx + 1).trim() || undefined;
    candidate = candidate.slice(0, atIdx).trim();
  }

  const parts = candidate.replace(/^\/+|\/+$/g, '').split('/');
  if (parts.length !== 2) return null;

  const owner = parts[0];
  const repoName = parts[1].replace(/\.git$/i, '');
  if (!isValidGitHubSegment(owner) || !isValidGitHubSegment(repoName)) {
    return null;
  }

  return { repo: `${owner}/${repoName}`, ...(ref ? { ref } : {}) };
}

function isValidGitHubSegment(segment: string): boolean {
  return (
    segment.length > 0 &&
    segment !== '.' &&
    segment !== '..' &&
    GITHUB_SEGMENT_RE.test(segment)
  );
}

export function parseRoute(search: string, hash = ''): RouteState {
  const params = new URLSearchParams(search);
  const rawRepo = params.get('repo')?.trim() || null;
  const rawRef = params.get('ref')?.trim() || null;
  const rawSection = params.get('section')?.trim() || null;
  const rawArticle = params.get('article')?.trim() || null;
  const rawTag = params.get('tag')?.trim() || null;

  let repo: string | null = rawRepo;
  let ref: string | null = rawRef;

  if (rawRepo) {
    const normalized = normalizeRepoInput(rawRepo);
    if (normalized) {
      repo = normalized.repo;
      if (!ref && normalized.ref) {
        ref = normalized.ref;
      }
    }
  }

  return {
    repo,
    ref,
    section: rawSection,
    article: rawArticle,
    tag: rawTag,
    hash: hash ? (hash.startsWith('#') ? hash : `#${hash}`) : '',
  };
}

function encodeQueryValuePreserveSlash(value: string): string {
  return encodeURIComponent(value).replace(/%2F/gi, '/');
}

export function buildRouteUrl(route: Partial<RouteState>, basePath = ''): string {
  const pairs: string[] = [];

  if (route.repo) {
    pairs.push(`repo=${encodeQueryValuePreserveSlash(route.repo)}`);
  }
  if (route.ref) {
    pairs.push(`ref=${encodeQueryValuePreserveSlash(route.ref)}`);
  }
  if (route.section) {
    pairs.push(`section=${encodeURIComponent(route.section)}`);
  }
  if (route.tag) {
    pairs.push(`tag=${encodeURIComponent(route.tag)}`);
  }
  if (route.article) {
    pairs.push(`article=${encodeURIComponent(route.article)}`);
  }

  const query = pairs.length > 0 ? `?${pairs.join('&')}` : '';
  const hash = route.hash ? (route.hash.startsWith('#') ? route.hash : `#${route.hash}`) : '';
  const prefix = basePath || window.location.pathname || '/';

  return `${prefix}${query}${hash}`;
}

export function navigateTo(
  route: Partial<RouteState>,
  options: { replace?: boolean } = {},
): void {
  const url = buildRouteUrl(route, window.location.pathname);
  if (options.replace) {
    window.history.replaceState(null, '', url);
  } else {
    window.history.pushState(null, '', url);
  }
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}
