import type { RepoLoadError } from '../sources/source';
import type { RepoIndex } from '../types';
import { escapeHtml } from './format';

export function renderLoadingSkeleton(): string {
  return `
    <div class="skeleton-stack" aria-busy="true" aria-label="Loading content">
      <div class="skeleton-line skeleton-title"></div>
      <div class="skeleton-line" style="width: 90%"></div>
      <div class="skeleton-line" style="width: 82%"></div>
      <div class="skeleton-line" style="width: 68%"></div>
    </div>
  `;
}

export function renderErrorState(error: RepoLoadError | Error): string {
  const isRateLimit = 'code' in error && error.code === 'RATE_LIMITED';
  const resetNote =
    isRateLimit && 'resetAt' in error && error.resetAt
      ? ` Resets around ${new Date(error.resetAt).toLocaleTimeString()}.`
      : '';

  const tokenForm = isRateLimit
    ? `
      <form class="token-form" data-token-form="true">
        <label for="gh-token-input">Optional GitHub personal access token (stored only in this tab's sessionStorage):</label>
        <div class="token-row">
          <input id="gh-token-input" name="token" type="password" class="repo-input" placeholder="ghp_... or github_pat_..." autocomplete="off" />
          <button type="submit" class="btn-primary">Save & Retry</button>
        </div>
      </form>
    `
    : '';

  return `
    <div class="state-box state-box-error" role="alert">
      <h1 class="state-title">${isRateLimit ? 'GitHub API rate limit reached' : 'Unable to load content'}</h1>
      <p class="state-message">${escapeHtml(error.message + resetNote)}</p>
      <div class="state-actions">
        <button type="button" class="btn-secondary" data-action="retry">Try again</button>
      </div>
      ${tokenForm}
    </div>
  `;
}

export function renderFooter(opts: {
  repoIndex?: RepoIndex | null;
  sourceUrl?: string;
}): string {
  const { repoIndex, sourceUrl } = opts;

  const ghLink = sourceUrl
    ? `<a class="footer-link" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer" aria-label="View ${escapeHtml(repoIndex?.name ?? 'repository')} on GitHub">GitHub</a>`
    : '';

  return `
    <footer class="site-footer">
      ${ghLink}
      <div class="footer-right">
        <button type="button" class="footer-action footer-kbd" data-action="open-palette" aria-label="Open command palette">⌘K</button>
      </div>
    </footer>
  `;
}
