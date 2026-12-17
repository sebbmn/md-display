import type { RenderedMarkdown } from '../content/markdown';
import { ALL_SECTION_KEY, buildRouteUrl } from '../router';
import type { LocalFixtureOption } from '../sources/local';
import type { RepoLoadError } from '../sources/source';
import type { ArticleEntry, RepoIndex, RouteState, SectionEntry } from '../types';
import type { ThemeMode } from './theme';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDisplayDate(raw: string): string {
  const isoMatch = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!isoMatch) return raw.trim();
  const year = Number.parseInt(isoMatch[1], 10);
  const monthIdx = Number.parseInt(isoMatch[2], 10) - 1;
  const day = Number.parseInt(isoMatch[3], 10);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) {
    return raw.trim();
  }
  return `${MONTHS[monthIdx]} ${day}, ${year}`;
}

const EXAMPLE_REPOS = [
  { id: 'markedjs/marked', label: 'markedjs/marked', tag: 'GFM + docs/' },
  { id: 'honojs/hono', label: 'honojs/hono', tag: 'README + docs/' },
];

export interface HeaderOptions {
  route: RouteState;
  repoIndex?: RepoIndex | null;
}

export function renderHeader(opts: HeaderOptions): string {
  const { route, repoIndex } = opts;
  if (!route.repo) {
    return '';
  }

  const rootLabel = repoIndex ? repoIndex.displayName : route.repo;
  const homeHref = buildRouteUrl({ repo: route.repo, ref: route.ref });
  const crumbs: string[] = [];

  const isRootCurrent = !route.section && !route.article && !route.tag;

  if (isRootCurrent) {
    crumbs.push(
      `<li><span class="crumb-current" aria-current="page">${escapeHtml(rootLabel)}</span></li>`,
    );
  } else {
    crumbs.push(
      `<li><a class="crumb-root" href="${escapeHtml(homeHref)}" data-internal-nav="true">${escapeHtml(rootLabel)}</a></li>`,
    );
  }

  if (route.tag && !route.article) {
    crumbs.push(`<li class="crumb-sep" aria-hidden="true">/</li>`);
    crumbs.push(
      `<li><span class="crumb-current crumb-tag" aria-current="page">#${escapeHtml(route.tag)}</span></li>`,
    );
  } else if (route.section === ALL_SECTION_KEY && !route.article) {
    crumbs.push(`<li class="crumb-sep" aria-hidden="true">/</li>`);
    crumbs.push(`<li><span class="crumb-current" aria-current="page">All</span></li>`);
  } else if (route.section && route.section !== ALL_SECTION_KEY) {
    const matchedSection = repoIndex?.sections.find((s) => s.slug === route.section);
    const sectionLabel = matchedSection?.label ?? route.section;
    crumbs.push(`<li class="crumb-sep" aria-hidden="true">/</li>`);
    if (route.article) {
      const secHref = buildRouteUrl({
        repo: route.repo,
        ref: route.ref,
        section: route.section,
      });
      crumbs.push(
        `<li><a href="${escapeHtml(secHref)}" data-internal-nav="true">${escapeHtml(sectionLabel)}</a></li>`,
      );
    } else {
      crumbs.push(
        `<li><span class="crumb-current" aria-current="page">${escapeHtml(sectionLabel)}</span></li>`,
      );
    }
  }

  const categoryNavHtml =
    isRootCurrent && repoIndex && repoIndex.sections.length > 0
      ? `
        <nav class="header-categories" aria-label="Categories">
          ${repoIndex.sections
            .map((section) => {
              const href = buildRouteUrl({
                repo: route.repo,
                ref: route.ref,
                section: section.slug,
              });
              return `<a class="header-category-link" href="${escapeHtml(href)}" data-internal-nav="true">${escapeHtml(section.label)}</a>`;
            })
            .join('')}
        </nav>
      `
      : '';

  return `
    <header class="site-header">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <ol class="breadcrumb-list">${crumbs.join('')}</ol>
      </nav>
      ${categoryNavHtml}
    </header>
  `;
}

export function renderLanding(
  localFixtures: LocalFixtureOption[],
  initialValue = '',
  errorMessage = '',
): string {
  const localBlock =
    localFixtures.length > 0
      ? `
        <section class="landing-section">
          <h2 class="landing-section-title">Local fixtures</h2>
          <ul class="quick-list">
            ${localFixtures
              .map((fix) => {
                const href = buildRouteUrl({ repo: fix.id });
                return `<li><a class="quick-link" href="${escapeHtml(href)}" data-internal-nav="true"><span class="quick-link-name">${escapeHtml(fix.label)}</span><span class="quick-link-tag">local</span></a></li>`;
              })
              .join('')}
          </ul>
        </section>
      `
      : '';

  return `
    <div class="landing-shell">
      <h1 class="landing-title">Read any public GitHub repo as a <em>quiet</em> blog.</h1>
      <p class="landing-subtitle">
        Markdown files become articles, subfolders become categories, optional
        <code>index.md</code> sets the entry page, and optional <code>style.css</code> customizes how prose renders.
      </p>

      <form class="repo-form" data-repo-form="true" novalidate>
        <label class="sr-only" for="repo-input">GitHub repository</label>
        <input
          id="repo-input"
          name="repo"
          type="text"
          class="repo-input"
          placeholder="owner/repo or https://github.com/owner/repo"
          value="${escapeHtml(initialValue)}"
          autocomplete="off"
          spellcheck="false"
        />
        <button type="submit" class="btn-primary">Open</button>
      </form>
      ${errorMessage ? `<p class="form-error" role="alert">${escapeHtml(errorMessage)}</p>` : ''}

      ${localBlock}

      <section class="landing-section">
        <h2 class="landing-section-title">Public repositories</h2>
        <ul class="quick-list">
          ${EXAMPLE_REPOS.map((ex) => {
            const href = buildRouteUrl({ repo: ex.id });
            return `<li><a class="quick-link" href="${escapeHtml(href)}" data-internal-nav="true"><span class="quick-link-name">${escapeHtml(ex.label)}</span><span class="quick-link-tag">${escapeHtml(ex.tag)}</span></a></li>`;
          }).join('')}
        </ul>
      </section>

      <section class="landing-section">
        <h2 class="landing-section-title">Conventions</h2>
        <ul class="conventions-list">
          <li>Root <code>.md</code> files and one folder level down are indexed as articles.</li>
          <li>Direct subfolders appear as categories on the index bar.</li>
          <li>Optional frontmatter supports <code>title</code>, <code>author</code>, <code>updated</code>, <code>tags</code>, and <code>summary</code>.</li>
          <li>Optional <code>index.md</code> and <code>style.css</code> customize the entry page and styling.</li>
        </ul>
      </section>
    </div>
  `;
}

function renderArticleRows(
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

const THEME_ICONS = {
  sun: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"/></svg>`,
};

export function renderThemeToggle(theme: ThemeMode): string {
  const icon = theme === 'dark' ? THEME_ICONS.sun : THEME_ICONS.moon;
  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  return `<button type="button" class="theme-corner-btn" data-action="toggle-theme" aria-label="${label}" title="${label}">${icon}</button>`;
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
