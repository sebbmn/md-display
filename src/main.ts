import '@fontsource-variable/geist';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource-variable/geist-mono';
import './styles/base.css';
import './styles/prose.css';

import { applyRepoStyle, clearRepoStyle } from './content/customStyle';
import { renderMarkdown } from './content/markdown';
import { enrichRepoMetadata } from './content/metadata';
import {
  ALL_SECTION_KEY,
  buildRouteUrl,
  navigateTo,
  normalizeRepoInput,
  parseRoute,
} from './router';
import { clearRepoCache, setGitHubToken } from './sources/github';
import { listLocalFixtures, type LocalFixtureOption } from './sources/local';
import { createRepoSource, parseRepoTarget, RepoLoadError } from './sources/source';
import type { ArticleEntry, RepoIndex, RepoSource, RouteState, SectionEntry } from './types';
import { CommandPalette, type PaletteAction } from './ui/palette';
import {
  renderArticleListView,
  renderArticleView,
  renderErrorState,
  renderFooter,
  renderHeader,
  renderHomeView,
  renderLanding,
  renderLoadingSkeleton,
  renderThemeToggle,
} from './ui/render';
import { getTheme, toggleTheme } from './ui/theme';

interface LoadedRepoContext {
  cacheKey: string;
  source: RepoSource;
  index: RepoIndex;
  rawStyleCss: string | null;
  metadataEnriched: boolean;
}

class BlogViewerApp {
  private readonly rootEl: HTMLElement;
  private readonly palette: CommandPalette;
  private loadedRepo: LoadedRepoContext | null = null;
  private localFixtures: LocalFixtureOption[] | null = null;
  private loadVersion = 0;
  private hasRenderedOnce = false;

  constructor(rootEl: HTMLElement) {
    this.rootEl = rootEl;
    this.palette = new CommandPalette(
      () => ({
        route: parseRoute(window.location.search, window.location.hash),
        repoIndex: this.loadedRepo?.index ?? null,
        theme: getTheme(),
      }),
      (action) => this.handlePaletteAction(action),
    );
    this.bindGlobalEvents();
    void this.renderCurrentRoute();
  }

  private handlePaletteAction(action: PaletteAction): void {
    if (action.type === 'toggle-theme') {
      toggleTheme();
      void this.renderCurrentRoute({ skipScroll: true, animate: false });
      return;
    }
    if (action.type === 'navigate') {
      navigateTo(action.route);
    }
  }

  private bindGlobalEvents(): void {
    window.addEventListener('popstate', () => {
      void this.renderCurrentRoute({ animate: true });
    });

    window.addEventListener('md-display:navigate', () => {
      void this.renderCurrentRoute({ animate: true });
    });

    this.rootEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      // Copy code button inside rendered markdown
      const copyBtn = target.closest<HTMLButtonElement>('[data-copy-code="true"]');
      if (copyBtn) {
        const block = copyBtn.closest('.md-code-block');
        const codeText = block?.querySelector('pre code')?.textContent ?? '';
        void navigator.clipboard?.writeText(codeText).then(() => {
          copyBtn.textContent = 'Copied';
          window.setTimeout(() => {
            copyBtn.textContent = 'Copy';
          }, 1500);
        });
        return;
      }

      // Footer / error recovery actions
      const actionBtn = target.closest<HTMLElement>('[data-action]');
      if (actionBtn) {
        const action = actionBtn.dataset.action;
        if (action === 'open-palette') {
          this.palette.open();
          return;
        }
        if (action === 'toggle-theme') {
          toggleTheme();
          void this.renderCurrentRoute({ skipScroll: true, animate: false });
          return;
        }
        if (action === 'retry') {
          if (this.loadedRepo) {
            clearRepoCache();
            this.loadedRepo = null;
          }
          void this.renderCurrentRoute({ bypassCache: true, animate: false });
          return;
        }
      }

      // SPA internal navigation links
      const link = target.closest<HTMLAnchorElement>('a[data-internal-nav="true"]');
      if (link) {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }
        const href = link.getAttribute('href');
        if (!href) return;
        event.preventDefault();
        const url = new URL(href, window.location.href);
        window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
        void this.renderCurrentRoute({ animate: true });
      }
    });

    this.rootEl.addEventListener('submit', (event) => {
      const form = event.target as HTMLFormElement | null;
      if (!form) return;

      if (form.dataset.repoForm === 'true') {
        event.preventDefault();
        const input = form.querySelector<HTMLInputElement>('input[name="repo"]');
        const raw = input?.value ?? '';
        const normalized = normalizeRepoInput(raw);
        if (!normalized) {
          void this.renderLandingPage(
            raw,
            'Enter a valid repository like "owner/repo", a GitHub URL, or "local".',
          );
          return;
        }
        navigateTo({ repo: normalized.repo, ref: normalized.ref ?? null });
        return;
      }

      if (form.dataset.tokenForm === 'true') {
        event.preventDefault();
        const input = form.querySelector<HTMLInputElement>('input[name="token"]');
        const token = input?.value?.trim() ?? '';
        if (token) {
          setGitHubToken(token);
          this.loadedRepo = null;
          void this.renderCurrentRoute({ bypassCache: true, animate: false });
        }
      }
    });
  }

  private renderShell(opts: {
    route: RouteState;
    repoIndex?: RepoIndex | null;
    sourceUrl?: string;
    bodyHtml: string;
    animate?: boolean;
  }): void {
    const headerHtml = renderHeader({
      route: opts.route,
      repoIndex: opts.repoIndex,
    });

    const themeToggleHtml = renderThemeToggle(getTheme());

    const footerHtml = renderFooter({
      repoIndex: opts.repoIndex ?? null,
      sourceUrl: opts.sourceUrl,
    });

    const nextHtml = `
      <div class="md-viewer-root">
        <a class="skip-link" href="#main-content">Skip to content</a>
        ${themeToggleHtml}
        ${headerHtml}
        <main id="main-content" class="main-container">${opts.bodyHtml}</main>
        ${footerHtml}
      </div>
    `;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const startViewTransition = (
      document as Document & { startViewTransition?: (cb: () => void) => unknown }
    ).startViewTransition;

    if (opts.animate && this.hasRenderedOnce && !reduceMotion && typeof startViewTransition === 'function') {
      startViewTransition.call(document, () => {
        this.rootEl.innerHTML = nextHtml;
      });
    } else {
      this.rootEl.innerHTML = nextHtml;
    }

    this.hasRenderedOnce = true;
  }

  private async renderLandingPage(initialValue = '', errorMessage = ''): Promise<void> {
    clearRepoStyle();
    this.loadedRepo = null;
    document.title = 'Reader';

    if (this.localFixtures === null) {
      this.localFixtures = await listLocalFixtures();
    }

    const route = parseRoute(window.location.search, window.location.hash);
    this.renderShell({
      route: { ...route, repo: null },
      repoIndex: null,
      bodyHtml: renderLanding(this.localFixtures, initialValue, errorMessage),
      animate: false,
    });
  }

  private async ensureRepoLoaded(
    route: RouteState,
    bypassCache: boolean,
  ): Promise<LoadedRepoContext> {
    const target = parseRepoTarget(route.repo ?? '', route.ref);
    if (!target) {
      throw new RepoLoadError(
        'INVALID_REPO',
        `Invalid repository identifier "${route.repo ?? ''}". Expected "owner/repo" or "local".`,
      );
    }

    const cacheKey =
      target.kind === 'local'
        ? `local:${target.fixture}`
        : `gh:${target.owner}/${target.repo}@${target.ref ?? ''}`;

    if (!bypassCache && this.loadedRepo && this.loadedRepo.cacheKey === cacheKey) {
      applyRepoStyle(this.loadedRepo.rawStyleCss, true);
      return this.loadedRepo;
    }

    const source = createRepoSource(target);
    const index = await source.loadIndex({ bypassCache });

    let rawStyleCss: string | null = null;
    if (index.stylePath) {
      try {
        rawStyleCss = await source.loadFile(index.stylePath, { bypassCache });
      } catch {
        rawStyleCss = null;
      }
    }

    const ctx: LoadedRepoContext = {
      cacheKey,
      source,
      index,
      rawStyleCss,
      metadataEnriched: false,
    };

    this.loadedRepo = ctx;
    applyRepoStyle(rawStyleCss, true);
    return ctx;
  }

  private triggerBackgroundMetadataEnrichment(
    repoCtx: LoadedRepoContext,
    expectedVersion: number,
    bypassCache: boolean,
  ): void {
    if (repoCtx.metadataEnriched && !bypassCache) return;
    repoCtx.metadataEnriched = true;

    void enrichRepoMetadata(repoCtx.index, repoCtx.source, {
      bypassCache,
      isCancelled: () => this.loadedRepo !== repoCtx,
    }).then((changed) => {
      if (!changed || this.loadedRepo !== repoCtx || this.loadVersion !== expectedVersion) {
        return;
      }
      // Re-render list/home views cleanly once real titles, authors, dates, and tags are enriched
      const currentRoute = parseRoute(window.location.search, window.location.hash);
      if (!currentRoute.article) {
        void this.renderCurrentRoute({ skipScroll: true, animate: false });
      }
    });
  }

  private scrollAfterRender(hash: string, skipScroll?: boolean): void {
    if (skipScroll) return;
    if (hash) {
      const targetId = decodeURIComponent(hash.replace(/^#/, ''));
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }

  private async renderCurrentRoute(
    options: { bypassCache?: boolean; skipScroll?: boolean; animate?: boolean } = {},
  ): Promise<void> {
    const currentVersion = ++this.loadVersion;
    const route = parseRoute(window.location.search, window.location.hash);

    if (!route.repo) {
      await this.renderLandingPage();
      return;
    }

    // Show loading skeleton only when switching repos or loading uncached content
    const needsSkeleton = !this.loadedRepo || Boolean(options.bypassCache);
    if (needsSkeleton) {
      this.renderShell({
        route,
        repoIndex: this.loadedRepo?.index ?? null,
        sourceUrl: this.loadedRepo?.source.getSourceUrl?.(),
        bodyHtml: renderLoadingSkeleton(),
        animate: false,
      });
    }

    try {
      const repoCtx = await this.ensureRepoLoaded(route, Boolean(options.bypassCache));
      if (currentVersion !== this.loadVersion) return;

      const { index, source } = repoCtx;
      const sectionMap = new Map<string, SectionEntry>(
        index.sections.map((section) => [section.slug, section]),
      );

      // For tag-filtered views, ensure metadata is enriched before filtering so tags are populated
      if (route.tag && !repoCtx.metadataEnriched) {
        repoCtx.metadataEnriched = true;
        await enrichRepoMetadata(index, source, {
          bypassCache: Boolean(options.bypassCache),
          isCancelled: () => currentVersion !== this.loadVersion,
        });
        if (currentVersion !== this.loadVersion) return;
      }

      // 1. Article view (?article=...)
      if (route.article) {
        const activeSection =
          route.section && route.section !== ALL_SECTION_KEY
            ? sectionMap.get(route.section) ?? null
            : null;

        const targetPath = activeSection
          ? `${activeSection.slug}/${route.article}`
          : route.article;

        const articleList = activeSection ? activeSection.articles : index.rootArticles;
        const articleIdx = articleList.findIndex(
          (item) => item.filename.toLowerCase() === route.article!.toLowerCase(),
        );

        const articleEntry: ArticleEntry =
          articleIdx !== -1
            ? articleList[articleIdx]
            : {
                path: targetPath,
                section: activeSection?.slug ?? null,
                filename: route.article,
                title: route.article,
              };

        const rawMd = await source.loadFile(articleEntry.path, {
          bypassCache: options.bypassCache,
        });
        if (currentVersion !== this.loadVersion) return;

        const rendered = renderMarkdown(rawMd, {
          currentFilePath: articleEntry.path,
          repoIndex: index,
          source,
          route,
          promoteTitleHeader: true,
        });

        const pageTitle =
          rendered.frontmatter.title || rendered.firstHeading || articleEntry.title;
        document.title = `${pageTitle} — ${index.displayName}`;

        const prevArticle = articleIdx > 0 ? articleList[articleIdx - 1] : null;
        const nextArticle =
          articleIdx !== -1 && articleIdx < articleList.length - 1
            ? articleList[articleIdx + 1]
            : null;

        this.renderShell({
          route,
          repoIndex: index,
          sourceUrl: source.getSourceUrl?.(articleEntry.path),
          bodyHtml: renderArticleView({
            rendered,
            article: articleEntry,
            route,
            prevArticle,
            nextArticle,
          }),
          animate: options.animate,
        });
        this.scrollAfterRender(route.hash, options.skipScroll);
        this.triggerBackgroundMetadataEnrichment(repoCtx, currentVersion, Boolean(options.bypassCache));
        return;
      }

      // 2. Tag filter view (?tag=...)
      if (route.tag) {
        const targetTag = route.tag.toLowerCase();
        const matching = index.allArticles.filter((article) =>
          article.tags?.some((t) => t.toLowerCase() === targetTag),
        );

        document.title = `#${route.tag} — ${index.displayName}`;
        this.renderShell({
          route,
          repoIndex: index,
          sourceUrl: source.getSourceUrl?.(),
          bodyHtml: renderArticleListView({
            title: `#${route.tag}`,
            articles: matching,
            route,
            showSectionBadge: index.sections.length > 0,
            sectionMap,
            emptyMessage: `No articles tagged #${route.tag} were found.`,
          }),
          animate: options.animate,
        });
        this.scrollAfterRender(route.hash, options.skipScroll);
        return;
      }

      // 3. Specific folder category view (?section=<slug>)
      if (route.section && route.section !== ALL_SECTION_KEY) {
        const section = sectionMap.get(route.section);
        if (!section) {
          throw new RepoLoadError(
            'NOT_FOUND',
            `Category "${route.section}" was not found in ${index.name}.`,
            { status: 404 },
          );
        }

        let introHtml: string | null = null;
        if (section.indexPath) {
          const rawIntro = await source.loadFile(section.indexPath, {
            bypassCache: options.bypassCache,
          });
          if (currentVersion !== this.loadVersion) return;
          introHtml = renderMarkdown(rawIntro, {
            currentFilePath: section.indexPath,
            repoIndex: index,
            source,
            route,
          }).html;
        }

        document.title = `${section.label} — ${index.displayName}`;
        this.renderShell({
          route,
          repoIndex: index,
          sourceUrl: source.getSourceUrl?.(section.indexPath ?? undefined),
          bodyHtml: renderArticleListView({
            title: section.label,
            articles: section.articles,
            route,
            showSectionBadge: false,
            sectionMap,
            introHtml,
          }),
          animate: options.animate,
        });
        this.scrollAfterRender(route.hash, options.skipScroll);
        this.triggerBackgroundMetadataEnrichment(repoCtx, currentVersion, Boolean(options.bypassCache));
        return;
      }

      // 4. Explicit All Articles view (?section=_all)
      if (route.section === ALL_SECTION_KEY) {
        document.title = `All Articles — ${index.displayName}`;
        this.renderShell({
          route,
          repoIndex: index,
          sourceUrl: source.getSourceUrl?.(),
          bodyHtml: renderArticleListView({
            title: 'All Articles',
            articles: index.allArticles,
            route,
            showSectionBadge: index.sections.length > 0,
            sectionMap,
          }),
          animate: options.animate,
        });
        this.scrollAfterRender(route.hash, options.skipScroll);
        this.triggerBackgroundMetadataEnrichment(repoCtx, currentVersion, Boolean(options.bypassCache));
        return;
      }

      // 5. Home view (?repo=...): optional index.md + unified article list (most recent first)
      let renderedIndex = null;
      if (index.rootIndexPath) {
        const rawIndex = await source.loadFile(index.rootIndexPath, {
          bypassCache: options.bypassCache,
        });
        if (currentVersion !== this.loadVersion) return;
        renderedIndex = renderMarkdown(rawIndex, {
          currentFilePath: index.rootIndexPath,
          repoIndex: index,
          source,
          route,
        });
      }

      document.title =
        renderedIndex?.frontmatter.title || renderedIndex?.firstHeading || index.displayName;

      this.renderShell({
        route,
        repoIndex: index,
        sourceUrl: source.getSourceUrl?.(index.rootIndexPath ?? undefined),
        bodyHtml: renderHomeView({
          repoIndex: index,
          route,
          sectionMap,
          renderedIndex,
        }),
        animate: options.animate,
      });
      this.scrollAfterRender(route.hash, options.skipScroll);
      this.triggerBackgroundMetadataEnrichment(repoCtx, currentVersion, Boolean(options.bypassCache));
    } catch (err) {
      if (currentVersion !== this.loadVersion) return;
      clearRepoStyle();
      const error = err instanceof Error ? err : new Error(String(err));
      document.title = 'Error';
      this.renderShell({
        route,
        repoIndex: this.loadedRepo?.index ?? null,
        sourceUrl: this.loadedRepo?.source.getSourceUrl?.(),
        bodyHtml: renderErrorState(error),
        animate: false,
      });
    }
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  new BlogViewerApp(appRoot);
}

export { buildRouteUrl };
