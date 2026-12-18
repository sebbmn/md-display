import { resolveMediaUrl } from '../content/markdown';
import { buildRouteUrl } from '../router';
import type { ArticleEntry, RepoSource, RouteState, SectionEntry } from '../types';
import { escapeHtml, formatDisplayDate } from './format';

export function renderPostCards(
  articles: ArticleEntry[],
  route: RouteState,
  source: RepoSource,
): string {
  return `
    <div class="post-feed">
      ${articles
        .map((article) => {
          const href = buildRouteUrl({
            repo: route.repo,
            ref: route.ref,
            section: article.section ?? undefined,
            article: article.filename,
          });

          const coverUrl = resolveMediaUrl(article.image, article.path, source);
          const mediaHtml = coverUrl
            ? `<div class="post-card-media"><img src="${escapeHtml(coverUrl)}" alt="" loading="lazy" /></div>`
            : '';

          const dateHtml = article.updated
            ? `<time class="post-card-date" datetime="${escapeHtml(article.updated)}">${escapeHtml(formatDisplayDate(article.updated))}</time>`
            : '';

          const summaryHtml = article.summary
            ? `<p class="post-card-summary">${escapeHtml(article.summary)}</p>`
            : '';

          const topicsHtml =
            article.tags && article.tags.length > 0
              ? `<div class="post-card-topics">${article.tags
                  .map((t) => `<span>${escapeHtml(t)}</span>`)
                  .join('<span class="topic-dot" aria-hidden="true">·</span>')}</div>`
              : '';

          return `
            <article class="post-card${coverUrl ? ' has-media' : ''}">
              <a class="post-card-link" href="${escapeHtml(href)}" data-internal-nav="true">
                ${mediaHtml}
                <div class="post-card-body">
                  ${dateHtml}
                  <h2 class="post-card-title">${escapeHtml(article.title)}</h2>
                  ${summaryHtml}
                  ${topicsHtml}
                </div>
              </a>
            </article>
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderArticleListView(opts: {
  title: string;
  description?: string;
  articles: ArticleEntry[];
  route: RouteState;
  source: RepoSource;
  sectionMap?: Map<string, SectionEntry>;
  introHtml?: string | null;
  emptyMessage?: string;
}): string {
  const { title, description, articles, route, source, introHtml, emptyMessage } = opts;

  const headerBlock = introHtml
    ? `<div class="index-intro"><div class="md-prose">${introHtml}</div></div>`
    : `
      <header class="index-header">
        <h1 class="index-title">${escapeHtml(title)}</h1>
        ${description ? `<p class="index-subtitle">${escapeHtml(description)}</p>` : ''}
      </header>
    `;

  const feedHtml =
    articles.length > 0
      ? renderPostCards(articles, route, source)
      : introHtml
        ? ''
        : `
          <div class="state-box state-box-centered" role="status">
            <h2 class="state-title">No articles found</h2>
            <p class="state-message">
              ${escapeHtml(emptyMessage ?? 'No Markdown files were discovered here.')}
            </p>
          </div>
        `;

  return `
    <div class="index-container">
      ${headerBlock}
      ${feedHtml}
    </div>
  `;
}
