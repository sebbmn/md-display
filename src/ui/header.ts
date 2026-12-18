import { ALL_SECTION_KEY } from '../config';
import { buildRouteUrl } from '../router';
import type { RepoIndex, RouteState } from '../types';
import { escapeHtml } from './format';
import type { ThemeMode } from './theme';

const ICONS = {
  search: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  github: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z"/></svg>`,
  menu: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 8.5h16M4 15.5h16"/></svg>`,
  close: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`,
};

export interface HeaderOptions {
  route: RouteState;
  repoIndex?: RepoIndex | null;
  theme: ThemeMode;
  sourceUrl?: string;
  drawerOpen?: boolean;
  hasSidebar?: boolean;
}

export function renderHeader(opts: HeaderOptions): string {
  const { route, repoIndex, theme, sourceUrl, drawerOpen = false, hasSidebar = false } = opts;

  const homeHref = route.repo
    ? buildRouteUrl({ repo: route.repo, ref: route.ref })
    : buildRouteUrl({});
  const rawBrand = repoIndex ? repoIndex.displayName : route.repo || 'Reader';
  const brandLabel = rawBrand ? rawBrand.charAt(0).toUpperCase() + rawBrand.slice(1) : 'Reader';

  // Center navigation: subfolder categories (desktop >=1024px)
  let centerNavHtml = '<div class="header-center-spacer"></div>';
  if (repoIndex && route.repo && repoIndex.sections.length > 0) {
    const isHomeActive =
      (!route.section || route.section === ALL_SECTION_KEY) && !route.article && !route.tag;

    const links: string[] = [
      `<a class="header-nav-link${isHomeActive ? ' is-active' : ''}" href="${escapeHtml(homeHref)}" data-internal-nav="true"${isHomeActive ? ' aria-current="page"' : ''}>Home</a>`,
    ];

    for (const section of repoIndex.sections) {
      const href = buildRouteUrl({
        repo: route.repo,
        ref: route.ref,
        section: section.slug,
      });
      const isActive = route.section === section.slug;
      links.push(
        `<a class="header-nav-link${isActive ? ' is-active' : ''}" href="${escapeHtml(href)}" data-internal-nav="true"${isActive ? ' aria-current="page"' : ''}>${escapeHtml(section.label)}</a>`,
      );
    }

    centerNavHtml = `<nav class="header-center-nav" aria-label="Categories">${links.join('')}</nav>`;
  }

  const themeIcon = theme === 'dark' ? ICONS.sun : ICONS.moon;
  const themeLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  const githubLinkHtml = sourceUrl
    ? `<a class="header-icon-btn" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer" aria-label="View ${escapeHtml(repoIndex?.name ?? 'repository')} on GitHub" title="View on GitHub">${ICONS.github}</a>`
    : '';

  const showMenuBtn = Boolean(
    hasSidebar || (repoIndex && repoIndex.sections.length > 0),
  );
  const menuBtnHtml = showMenuBtn
    ? `<button type="button" class="header-icon-btn header-menu-btn" data-action="toggle-drawer" aria-expanded="${drawerOpen ? 'true' : 'false'}" aria-controls="mobile-drawer" aria-label="${drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}">${drawerOpen ? ICONS.close : ICONS.menu}</button>`
    : '';

  return `
    <header class="site-header">
      <div class="site-header-inner">
        <div class="header-left">
          <a class="header-brand" href="${escapeHtml(homeHref)}" data-internal-nav="true">${escapeHtml(brandLabel)}</a>
        </div>
        ${centerNavHtml}
        <div class="header-right">
          <button type="button" class="header-icon-btn" data-action="open-palette" aria-label="Search (⌘K)" title="Search (⌘K)">${ICONS.search}</button>
          ${githubLinkHtml}
          <button type="button" class="header-icon-btn" data-action="toggle-theme" aria-label="${themeLabel}" title="${themeLabel}">${themeIcon}</button>
          ${menuBtnHtml}
        </div>
      </div>
    </header>
  `;
}
