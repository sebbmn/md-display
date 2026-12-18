import type { RenderedMarkdown } from '../content/markdown';
import type { RepoIndex, RouteState, SectionEntry } from '../types';
import { renderArticleRows } from './list';

export function renderHomeView(opts: {
  repoIndex: RepoIndex;
  route: RouteState;
  sectionMap: Map<string, SectionEntry>;
  renderedIndex?: RenderedMarkdown | null;
}): string {
  const { repoIndex, route, sectionMap, renderedIndex } = opts;
  const hasArticles = repoIndex.allArticles.length > 0;
  const hasIndex = Boolean(renderedIndex);

  if (!hasIndex && !hasArticles) {
    return `
      <div class="content-column">
        <div class="state-box" role="status">
          <h1 class="state-title">No Markdown articles found</h1>
          <p class="state-message">
            No <code>.md</code> files were discovered at the repository root or one folder level down.
          </p>
        </div>
      </div>
    `;
  }

  const parts: string[] = [];

  if (renderedIndex) {
    parts.push(`<article class="md-prose">${renderedIndex.html}</article>`);
  }

  if (hasArticles) {
    parts.push(`
      <section class="${hasIndex ? 'home-articles-spaced' : ''}" aria-label="Articles">
        ${renderArticleRows(
          repoIndex.allArticles,
          route,
          sectionMap,
          repoIndex.sections.length > 0,
        )}
      </section>
    `);
  }

  return `<div class="content-column">${parts.join('')}</div>`;
}
