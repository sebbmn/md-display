import { buildRouteUrl } from '../router';
import type { ArticleEntry, RouteState, SectionEntry } from '../types';
import { escapeHtml, formatDisplayDate } from './format';

export function renderArticleRows(
  articles: ArticleEntry[],
  route: RouteState,
  sectionMap: Map<string, SectionEntry>,
  showSectionBadge: boolean,
): string {
  return `
    <ul class="article-list" role="list">
      ${articles
        .map((article) => {
          const href = buildRouteUrl({
            repo: route.repo,
            ref: route.ref,
            section: article.section ?? undefined,
            article: article.filename,
          });
          const sectionLabel = article.section
            ? sectionMap.get(article.section)?.label ?? article.section
            : null;

          const metaParts: string[] = [];
          if (showSectionBadge && sectionLabel) {
            metaParts.push(`<span class="row-meta-item">${escapeHtml(sectionLabel)}</span>`);
          }
          if (article.author) {
            metaParts.push(`<span class="row-meta-item">${escapeHtml(article.author)}</span>`);
          }
          if (article.updated) {
            metaParts.push(
              `<time class="article-date" datetime="${escapeHtml(article.updated)}">${escapeHtml(formatDisplayDate(article.updated))}</time>`,
            );
          }

          const tagsHtml =
            article.tags && article.tags.length > 0
              ? `<span class="row-tags">${article.tags
                  .map((t) => `<span class="row-tag">#${escapeHtml(t)}</span>`)
                  .join('')}</span>`
              : '';

          return `
            <li class="article-list-item">
              <a class="article-row" href="${escapeHtml(href)}" data-internal-nav="true">
                <span class="article-row-main">
                  <span class="article-row-title">${escapeHtml(article.title)}</span>
                  ${tagsHtml}
                </span>
                ${metaParts.length > 0 ? `<span class="article-row-meta">${metaParts.join('')}</span>` : ''}
              </a>
            </li>
          `;
        })
        .join('')}
    </ul>
  `;
}

export function renderArticleListView(opts: {
  title: string;
  description?: string;
  articles: ArticleEntry[];
  route: RouteState;
  showSectionBadge: boolean;
  sectionMap: Map<string, SectionEntry>;
  introHtml?: string | null;
  emptyMessage?: string;
}): string {
  const {
    title,
    description,
    articles,
    route,
    showSectionBadge,
    sectionMap,
    introHtml,
    emptyMessage,
  } = opts;

  const introBlock = introHtml
    ? `<div class="section-intro"><div class="md-prose">${introHtml}</div></div>`
    : '';

  const listHtml =
    articles.length > 0
      ? renderArticleRows(articles, route, sectionMap, showSectionBadge)
      : introHtml
        ? ''
        : `
          <div class="state-box" role="status">
            <h2 class="state-title">No articles found</h2>
            <p class="state-message">
              ${escapeHtml(emptyMessage ?? 'No Markdown files were discovered here.')}
            </p>
          </div>
        `;

  return `
    <div class="content-column">
      ${
        !introHtml
          ? `
            <div class="view-header">
              <h1 class="view-title">${escapeHtml(title)}</h1>
              ${description ? `<p class="view-description">${escapeHtml(description)}</p>` : ''}
            </div>
          `
          : ''
      }
      ${introBlock}
      ${listHtml}
    </div>
  `;
}
