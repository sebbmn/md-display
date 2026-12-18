import { type RenderedMarkdown, resolveMediaUrl } from '../content/markdown';
import { buildRouteUrl } from '../router';
import type { ArticleEntry, RepoSource, RouteState, SectionEntry } from '../types';
import { escapeHtml, formatDisplayDate } from './format';
import { renderCopyPageButton, renderRightToc } from './toc';

export function renderArticleView(opts: {
  rendered: RenderedMarkdown;
  article: ArticleEntry;
  section: SectionEntry | null;
  source: RepoSource;
  route: RouteState;
  prevArticle: ArticleEntry | null;
  nextArticle: ArticleEntry | null;
}): string {
  const { rendered, article, section, source, route, prevArticle, nextArticle } = opts;

  const fm = rendered.frontmatter;
  const hasFrontmatterHeader = Boolean(
    fm.title ||
      fm.author ||
      fm.updated ||
      fm.image ||
      (fm.tags && fm.tags.length > 0) ||
      fm.summary,
  );

  let headerBlock = '';
  if (hasFrontmatterHeader) {
    const displayTitle = fm.title || rendered.firstHeading || article.title;

    // Top meta row: Date + Category (or first tag) as plain text
    const metaBits: string[] = [];
    if (fm.updated) {
      metaBits.push(
        `<time class="article-meta-date" datetime="${escapeHtml(fm.updated)}">${escapeHtml(formatDisplayDate(fm.updated))}</time>`,
      );
    }
    if (section) {
      const secHref = buildRouteUrl({
        repo: route.repo,
        ref: route.ref,
        section: section.slug,
      });
      metaBits.push(
        `<a class="article-meta-topic" href="${escapeHtml(secHref)}" data-internal-nav="true">${escapeHtml(section.label)}</a>`,
      );
    } else if (fm.tags && fm.tags.length > 0) {
      const tagHref = buildRouteUrl({
        repo: route.repo,
        ref: route.ref,
        tag: fm.tags[0],
      });
      metaBits.push(
        `<a class="article-meta-topic" href="${escapeHtml(tagHref)}" data-internal-nav="true">${escapeHtml(fm.tags[0])}</a>`,
      );
    }

    const metaRowHtml =
      metaBits.length > 0 ? `<div class="article-meta-row">${metaBits.join('')}</div>` : '';

    // Centered author line (no avatar, optional link)
    let authorHtml = '';
    if (fm.author) {
      const authorName = fm.authorUrl
        ? `<a href="${escapeHtml(fm.authorUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(fm.author)}</a>`
        : escapeHtml(fm.author);
      authorHtml = `<div class="article-author">Author: ${authorName}</div>`;
    }

    // Subtle inline topic links if tags exist
    const tagsHtml =
      fm.tags && fm.tags.length > 0
        ? `<div class="article-tags" aria-label="Topics">${fm.tags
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

    headerBlock = `
      <header class="article-header">
        ${metaRowHtml}
        <h1 class="article-title">${escapeHtml(displayTitle)}</h1>
        ${fm.summary ? `<p class="article-summary">${escapeHtml(fm.summary)}</p>` : ''}
        ${authorHtml}
        ${tagsHtml}
      </header>
    `;
  }

  const heroUrl = resolveMediaUrl(fm.image ?? article.image, article.path, source);
  const heroHtml = heroUrl
    ? `<figure class="article-hero"><img src="${escapeHtml(heroUrl)}" alt="" /></figure>`
    : '';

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
    <div class="article-shell">
      <div class="article-layout">
        <div class="article-main">
          <div class="article-inline-actions">
            ${renderCopyPageButton('inline')}
          </div>
          ${headerBlock}
          ${heroHtml}
          <article class="md-prose">${rendered.html}</article>
          ${pagerHtml}
        </div>
        ${renderRightToc(rendered.headings)}
      </div>
    </div>
  `;
}
