import { ALL_SECTION_KEY } from '../config';
import { collectAllTags } from '../content/metadata';
import { buildRouteUrl } from '../router';
import type { RepoIndex, RouteState } from '../types';
import { escapeHtml } from './format';

const RECENT_LIMIT = 5;

export function shouldShowSidebar(repoIndex: RepoIndex | null | undefined, route: RouteState): boolean {
  return Boolean(route.repo && repoIndex && repoIndex.allArticles.length > 0);
}

function renderSidebarInner(
  repoIndex: RepoIndex,
  route: RouteState,
  includeCategories: boolean,
): string {
  const homeHref = buildRouteUrl({ repo: route.repo, ref: route.ref });
  const isAllActive =
    (!route.section || route.section === ALL_SECTION_KEY) && !route.article && !route.tag;

  const blocks: string[] = [];

  if (includeCategories && repoIndex.sections.length > 0) {
    const catLinks = repoIndex.sections
      .map((section) => {
        const href = buildRouteUrl({
          repo: route.repo,
          ref: route.ref,
          section: section.slug,
        });
        const isActive = route.section === section.slug && !route.article;
        return `<a class="sidebar-link${isActive ? ' is-active' : ''}" href="${escapeHtml(href)}" data-internal-nav="true"${isActive ? ' aria-current="page"' : ''}>${escapeHtml(section.label)}</a>`;
      })
      .join('');

    blocks.push(`
      <div class="sidebar-group">
        <h3 class="sidebar-heading">Categories</h3>
        <div class="sidebar-links">${catLinks}</div>
      </div>
    `);
  }

  // Standalone "All posts" link
  blocks.push(`
    <div class="sidebar-top-link">
      <a class="sidebar-link${isAllActive ? ' is-active' : ''}" href="${escapeHtml(homeHref)}" data-internal-nav="true"${isAllActive ? ' aria-current="page"' : ''}>All posts</a>
    </div>
  `);

  // Recent 5 posts
  const recent = repoIndex.allArticles.slice(0, RECENT_LIMIT);
  if (recent.length > 0) {
    const recentLinks = recent
      .map((article) => {
        const href = buildRouteUrl({
          repo: route.repo,
          ref: route.ref,
          section: article.section ?? undefined,
          article: article.filename,
        });
        const isActive =
          Boolean(route.article) &&
          route.article!.toLowerCase() === article.filename.toLowerCase() &&
          (route.section ?? null) === (article.section ?? null);
        return `<a class="sidebar-link sidebar-link-recent${isActive ? ' is-active' : ''}" href="${escapeHtml(href)}" data-internal-nav="true"${isActive ? ' aria-current="page"' : ''}>${escapeHtml(article.title)}</a>`;
      })
      .join('');

    blocks.push(`
      <div class="sidebar-group">
        <h3 class="sidebar-heading">Recent</h3>
        <div class="sidebar-links">${recentLinks}</div>
      </div>
    `);
  }

  // Topics (frontmatter tags)
  const tags = collectAllTags(repoIndex);
  if (tags.length > 0) {
    const tagLinks = tags
      .map(({ tag }) => {
        const href = buildRouteUrl({
          repo: route.repo,
          ref: route.ref,
          tag,
        });
        const isActive = Boolean(route.tag) && route.tag!.toLowerCase() === tag.toLowerCase();
        return `<a class="sidebar-link sidebar-link-topic${isActive ? ' is-active' : ''}" href="${escapeHtml(href)}" data-internal-nav="true"${isActive ? ' aria-current="page"' : ''}>${escapeHtml(tag)}</a>`;
      })
      .join('');

    blocks.push(`
      <div class="sidebar-group">
        <h3 class="sidebar-heading">Topics</h3>
        <div class="sidebar-links">${tagLinks}</div>
      </div>
    `);
  }

  return blocks.join('');
}

export function renderLeftSidebar(repoIndex: RepoIndex | null | undefined, route: RouteState): string {
  if (!shouldShowSidebar(repoIndex, route) || !repoIndex) {
    return '';
  }

  return `
    <aside class="left-sidebar" aria-label="Blog navigation">
      <nav class="left-sidebar-nav">
        ${renderSidebarInner(repoIndex, route, false)}
      </nav>
    </aside>
  `;
}

export function renderMobileDrawer(opts: {
  repoIndex?: RepoIndex | null;
  route: RouteState;
  open: boolean;
  sourceUrl?: string;
}): string {
  const { repoIndex, route, open, sourceUrl } = opts;
  if (!open || !repoIndex || !route.repo) {
    return '';
  }

  const ghBlock = sourceUrl
    ? `<div class="drawer-footer"><a class="drawer-gh-link" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">View on GitHub ↗</a></div>`
    : '';

  return `
    <div id="mobile-drawer" class="mobile-drawer" role="dialog" aria-modal="true" aria-label="Navigation menu">
      <div class="mobile-drawer-inner">
        <button type="button" class="drawer-search-btn" data-action="drawer-search">
          <span>Search articles, topics, or repos…</span>
          <kbd>⌘K</kbd>
        </button>
        <nav class="mobile-drawer-nav" aria-label="Mobile navigation">
          ${renderSidebarInner(repoIndex, route, true)}
        </nav>
        ${ghBlock}
      </div>
    </div>
  `;
}
