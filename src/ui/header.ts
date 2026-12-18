import { ALL_SECTION_KEY } from '../config';
import { buildRouteUrl } from '../router';
import type { RepoIndex, RouteState } from '../types';
import { escapeHtml } from './format';
import type { ThemeMode } from './theme';

const THEME_ICONS = {
  sun: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"/></svg>`,
};

export interface HeaderOptions {
  route: RouteState;
  repoIndex?: RepoIndex | null;
}

export function renderThemeToggle(theme: ThemeMode): string {
  const icon = theme === 'dark' ? THEME_ICONS.sun : THEME_ICONS.moon;
  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  return `<button type="button" class="theme-corner-btn" data-action="toggle-theme" aria-label="${label}" title="${label}">${icon}</button>`;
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
