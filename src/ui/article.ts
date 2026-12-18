import type { RenderedMarkdown } from '../content/markdown';
import { buildRouteUrl } from '../router';
import type { ArticleEntry, RouteState } from '../types';
import { escapeHtml, formatDisplayDate } from './format';

export function renderArticleView(opts: {
  rendered: RenderedMarkdown;
  article: ArticleEntry;
  route: RouteState;
  prevArticle: ArticleEntry | null;
  nextArticle: ArticleEntry | null;
}): string {
  const { rendered, article, route, prevArticle, nextArticle } = opts;

  const fm = rendered.frontmatter;
  const hasFrontmatterHeader = Boolean(
    fm.title || fm.author || fm.updated || (fm.tags && fm.tags.length > 0) || fm.summary,
  );

  let headerBlock = '';
  if (hasFrontmatterHeader) {
    const displayTitle = fm.title || rendered.firstHeading || article.title;
    const bylineBits: string[] = [];

    if (fm.updated) {
      bylineBits.push(
        `<time datetime="${escapeHtml(fm.updated)}">${escapeHtml(formatDisplayDate(fm.updated))}</time>`,
      );
    }
    if (fm.author) {
      bylineBits.push(`<span class="byline-author">${escapeHtml(fm.author)}</span>`);
    }

    const bylineHtml =
      bylineBits.length > 0
        ? `<div class="article-byline">${bylineBits.join('<span class="byline-sep" aria-hidden="true">·</span>')}</div>`
        : '';

    const tagsHtml =
      fm.tags && fm.tags.length > 0
        ? `<div class="article-tags" aria-label="Tags">${fm.tags
            .map((tag) => {
              const href = buildRouteUrl({
                repo: route.repo,
                ref: route.ref,
                tag,
              });
              return `<a class="tag-link" href="${escapeHtml(href)}" data-internal-nav="true">#${escapeHtml(tag)}</a>`;
            })
            .join('')}</div>`
        : '';

    const metaRow =
      bylineHtml || tagsHtml ? `<div class="article-meta-row">${bylineHtml}${tagsHtml}</div>` : '';

    headerBlock = `
      <header class="article-header">
        <h1 class="article-title">${escapeHtml(displayTitle)}</h1>
        ${metaRow}
        ${fm.summary ? `<p class="article-summary">${escapeHtml(fm.summary)}</p>` : ''}
      </header>
    `;
  }

  const pagerItems: string[] = [];
  if (prevArticle) {
    const prevHref = buildRouteUrl({
      repo: route.repo,
      ref: route.ref,
      section: prevArticle.section ?? undefined,
      article: prevArticle.filename,
    });
    pagerItems.push(`
      <a class="pager-link" href="${escapeHtml(prevHref)}" data-internal-nav="true">
        <span class="pager-dir">← Previous</span>
        <span class="pager-title">${escapeHtml(prevArticle.title)}</span>
      </a>
    `);
  }
  if (nextArticle) {
    const nextHref = buildRouteUrl({
      repo: route.repo,
      ref: route.ref,
      section: nextArticle.section ?? undefined,
      article: nextArticle.filename,
    });
    pagerItems.push(`
      <a class="pager-link pager-link-next" href="${escapeHtml(nextHref)}" data-internal-nav="true">
        <span class="pager-dir">Next →</span>
        <span class="pager-title">${escapeHtml(nextArticle.title)}</span>
      </a>
    `);
  }

  const pagerHtml =
    pagerItems.length > 0
      ? `<nav class="article-pager" aria-label="Adjacent articles">${pagerItems.join('')}</nav>`
      : '';

  return `
    <div class="content-column">
      ${headerBlock}
      <article class="md-prose">${rendered.html}</article>
      ${pagerHtml}
    </div>
  `;
}
