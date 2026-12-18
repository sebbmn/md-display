import type { RenderedMarkdown } from '../content/markdown';
import type { RepoIndex, RepoSource, RouteState } from '../types';
import { escapeHtml } from './format';
import { renderPostCards } from './list';

export function renderHomeView(opts: {
  repoIndex: RepoIndex;
  route: RouteState;
  source: RepoSource;
  renderedIndex?: RenderedMarkdown | null;
}): string {
  const { repoIndex, route, source, renderedIndex } = opts;
  const hasArticles = repoIndex.allArticles.length > 0;
  const hasIndex = Boolean(renderedIndex);

  if (!hasIndex && !hasArticles) {
    return `
      <div class="index-container">
        <div class="state-box state-box-centered" role="status">
          <h1 class="state-title">No Markdown articles found</h1>
          <p class="state-message">
            No <code>.md</code> files were discovered at the repository root or one folder level down.
          </p>
        </div>
      </div>
    `;
  }

  const headerBlock = renderedIndex
    ? `<div class="index-intro"><article class="md-prose">${renderedIndex.html}</article></div>`
    : `
      <header class="index-header">
        <h1 class="index-title">${escapeHtml(repoIndex.displayName)}</h1>
        ${repoIndex.description ? `<p class="index-subtitle">${escapeHtml(repoIndex.description)}</p>` : ''}
      </header>
    `;

  const feedBlock = hasArticles
    ? `<section aria-label="Posts">${renderPostCards(repoIndex.allArticles, route, source)}</section>`
    : '';

  return `
    <div class="index-container">
      ${headerBlock}
      ${feedBlock}
    </div>
  `;
}
