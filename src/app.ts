import { ALL_SECTION_KEY, DEFAULT_PAGE_TITLE, NAVIGATE_EVENT } from './config';
import { applyRepoStyle, clearRepoStyle } from './content/customStyle';
import { renderMarkdown } from './content/markdown';
import { enrichRepoMetadata } from './content/metadata';
import { navigateTo, normalizeRepoInput, parseRoute } from './router';
import { clearRepoCache, setGitHubToken } from './sources/github';
import { listLocalFixtures, type LocalFixtureOption } from './sources/local';
import { createRepoSource, parseRepoTarget, RepoLoadError } from './sources/source';
import type { ArticleEntry, RepoIndex, RepoSource, RouteState, SectionEntry } from './types';
import { renderArticleView } from './ui/article';
import { renderHeader } from './ui/header';
import { renderHomeView } from './ui/home';
import { renderLanding } from './ui/landing';
import { renderArticleListView } from './ui/list';
import { CommandPalette, type PaletteAction } from './ui/palette';
import { renderLeftSidebar, renderMobileDrawer, shouldShowSidebar } from './ui/sidebar';
import { renderErrorState, renderLoadingSkeleton } from './ui/states';
import { getTheme, toggleTheme } from './ui/theme';
import { attachTocSelection } from './ui/toc';

interface LoadedRepoContext {
  cacheKey: string;
  source: RepoSource;
  index: RepoIndex;
  rawStyleCss: string | null;
  metadataEnriched: boolean;
}

export class BlogViewerApp {
  private readonly rootEl: HTMLElement;
  private readonly palette: CommandPalette;
  private loadedRepo: LoadedRepoContext | null = null;
  private localFixtures: LocalFixtureOption[] | null = null;
  private loadVersion = 0;
  private hasRenderedOnce = false;
  private drawerOpen = false;
  private currentRawMarkdown: string | null = null;
  private cleanupTocSpy: (() => void) | null = null;
  private lastShellState: {
    route: RouteState;
    repoIndex?: RepoIndex | null;
    sourceUrl?: string;
    bodyHtml: string;
  } | null = null;
  private lastRouteKey = '';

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

  private setDrawerOpen(open: boolean): void {
    if (this.drawerOpen === open) return;
    this.drawerOpen = open;
    document.body.style.overflow = open ? 'hidden' : '';
    if (this.lastShellState) {
      this.renderShell({ ...this.lastShellState, animate: false });
      this.mountTocSpy();
    }
  }

  private mountTocSpy(): void {
    this.cleanupTocSpy?.();
    this.cleanupTocSpy = attachTocSelection(this.rootEl);
  }

  private handlePaletteAction(action: PaletteAction): void {
    if (action.type === 'toggle-theme') {
      toggleTheme();
      if (this.lastShellState) {
        this.renderShell({ ...this.lastShellState, animate: false });
        this.mountTocSpy();
      } else {
        void this.renderCurrentRoute({ skipScroll: true, animate: false });
      }
      return;
    }
    if (action.type === 'navigate') {
      this.setDrawerOpen(false);
      navigateTo(action.route);
    }
  }

  private bindGlobalEvents(): void {
    window.addEventListener('popstate', () => {
      const nextKey = `${window.location.pathname}${window.location.search}`;
      if (nextKey === this.lastRouteKey && this.hasRenderedOnce) {
        return;
      }
      this.drawerOpen = false;
      document.body.style.overflow = '';
      void this.renderCurrentRoute({ animate: true });
    });

    window.addEventListener(NAVIGATE_EVENT, () => {
      this.drawerOpen = false;
      document.body.style.overflow = '';
      void this.renderCurrentRoute({ animate: true });
    });

    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.drawerOpen) {
        event.preventDefault();
        this.setDrawerOpen(false);
      }
    });

    this.rootEl.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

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

      const actionBtn = target.closest<HTMLElement>('[data-action]');
      if (actionBtn) {
        const action = actionBtn.dataset.action;
        if (action === 'open-palette') {
          this.setDrawerOpen(false);
          this.palette.open();
          return;
        }
        if (action === 'drawer-search') {
          this.setDrawerOpen(false);
          this.palette.open();
          return;
        }
        if (action === 'toggle-drawer') {
          this.setDrawerOpen(!this.drawerOpen);
          return;
        }
        if (action === 'toggle-theme') {
          toggleTheme();
          if (this.lastShellState) {
            this.renderShell({ ...this.lastShellState, animate: false });
            this.mountTocSpy();
          } else {
            void this.renderCurrentRoute({ skipScroll: true, animate: false });
          }
          return;
        }
        if (action === 'copy-page') {
          const text = this.currentRawMarkdown ?? '';
          if (!text) return;
          void navigator.clipboard?.writeText(text).then(() => {
            const label = actionBtn.querySelector('span');
            if (label) {
              label.textContent = 'Copied';
              window.setTimeout(() => {
                label.textContent = 'Copy Page';
              }, 1600);
            }
          });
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
        this.drawerOpen = false;
        document.body.style.overflow = '';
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
    this.lastShellState = {
      route: opts.route,
      repoIndex: opts.repoIndex,
      sourceUrl: opts.sourceUrl,
      bodyHtml: opts.bodyHtml,
    };

    const hasSidebar = shouldShowSidebar(opts.repoIndex, opts.route);

    const headerHtml = renderHeader({
      route: opts.route,
      repoIndex: opts.repoIndex,
      theme: getTheme(),
      sourceUrl: opts.sourceUrl,
      drawerOpen: this.drawerOpen,
      hasSidebar,
    });

    const sidebarHtml = renderLeftSidebar(opts.repoIndex, opts.route);
    const drawerHtml = renderMobileDrawer({
      repoIndex: opts.repoIndex,
      route: opts.route,
      open: this.drawerOpen,
      sourceUrl: opts.sourceUrl,
    });

    const nextHtml = `
      <div class="md-viewer-root${hasSidebar ? ' has-left-sidebar' : ''}">
        <a class="skip-link" href="#main-content">Skip to content</a>
        ${headerHtml}
        ${drawerHtml}
        ${sidebarHtml}
        <main id="main-content" class="app-main">${opts.bodyHtml}</main>
      </div>
    `;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const startViewTransition = (
      document as Document & { startViewTransition?: (cb: () => void) => unknown }
    ).startViewTransition;

    const commit = () => {
      this.rootEl.innerHTML = nextHtml;
      this.lastRouteKey = `${window.location.pathname}${window.location.search}`;
      this.mountTocSpy();
    };

    if (
      opts.animate &&
      this.hasRenderedOnce &&
      !reduceMotion &&
      typeof startViewTransition === 'function'
    ) {
      startViewTransition.call(document, commit);
    } else {
      commit();
    }

    this.hasRenderedOnce = true;
  }

  private async renderLandingPage(initialValue = '', errorMessage = ''): Promise<void> {
    clearRepoStyle();
    this.cleanupTocSpy?.();
    this.cleanupTocSpy = null;
    this.currentRawMarkdown = null;
    this.loadedRepo = null;
    document.title = DEFAULT_PAGE_TITLE;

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
      void this.renderCurrentRoute({ skipScroll: true, animate: false });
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

    const needsSkeleton = !this.loadedRepo || Boolean(options.bypassCache);
    if (needsSkeleton) {
      this.cleanupTocSpy?.();
      this.cleanupTocSpy = null;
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

      if (route.tag && !repoCtx.metadataEnriched) {
        repoCtx.metadataEnriched = true;
        await enrichRepoMetadata(index, source, {
          bypassCache: Boolean(options.bypassCache),
          isCancelled: () => currentVersion !== this.loadVersion,
        });
        if (currentVersion !== this.loadVersion) return;
      }

      if (route.article) {
        await this.renderArticleRoute(route, repoCtx, sectionMap, currentVersion, options);
        return;
      }

      this.currentRawMarkdown = null;
      this.cleanupTocSpy?.();
      this.cleanupTocSpy = null;

      if (route.tag) {
        const targetTag = route.tag.toLowerCase();
        const matching = index.allArticles.filter((article) =>
          article.tags?.some((t) => t.toLowerCase() === targetTag),
        );

        document.title = `${route.tag} — ${index.displayName}`;
        this.renderShell({
          route,
          repoIndex: index,
          sourceUrl: source.getSourceUrl?.(),
          bodyHtml: renderArticleListView({
            title: route.tag,
            articles: matching,
            route,
            source,
            sectionMap,
            emptyMessage: `No articles tagged "${route.tag}" were found.`,
          }),
          animate: options.animate,
        });
        this.scrollAfterRender(route.hash, options.skipScroll);
        return;
      }

      if (route.section && route.section !== ALL_SECTION_KEY) {
        await this.renderSectionRoute(route, repoCtx, sectionMap, currentVersion, options);
        return;
      }

      if (route.section === ALL_SECTION_KEY) {
        document.title = `All posts — ${index.displayName}`;
        this.renderShell({
          route,
          repoIndex: index,
          sourceUrl: source.getSourceUrl?.(),
          bodyHtml: renderArticleListView({
            title: 'All posts',
            articles: index.allArticles,
            route,
            source,
            sectionMap,
          }),
          animate: options.animate,
        });
        this.scrollAfterRender(route.hash, options.skipScroll);
        this.triggerBackgroundMetadataEnrichment(
          repoCtx,
          currentVersion,
          Boolean(options.bypassCache),
        );
        return;
      }

      await this.renderHomeRoute(route, repoCtx, currentVersion, options);
    } catch (err) {
      if (currentVersion !== this.loadVersion) return;
      clearRepoStyle();
      this.cleanupTocSpy?.();
      this.cleanupTocSpy = null;
      this.currentRawMarkdown = null;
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

  private async renderArticleRoute(
    route: RouteState,
    repoCtx: LoadedRepoContext,
    sectionMap: Map<string, SectionEntry>,
    currentVersion: number,
    options: { bypassCache?: boolean; skipScroll?: boolean; animate?: boolean },
  ): Promise<void> {
    const { index, source } = repoCtx;
    const activeSection =
      route.section && route.section !== ALL_SECTION_KEY
        ? sectionMap.get(route.section) ?? null
        : null;

    const targetPath = activeSection ? `${activeSection.slug}/${route.article}` : route.article!;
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
            filename: route.article!,
            title: route.article!,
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

    this.currentRawMarkdown = rendered.rawMarkdown;

    const pageTitle = rendered.frontmatter.title || rendered.firstHeading || articleEntry.title;
    document.title = `${pageTitle} — ${index.displayName}`;

    const prevArticle = articleIdx > 0 ? articleList[articleIdx - 1] : null;
    const nextArticle =
      articleIdx !== -1 && articleIdx < articleList.length - 1 ? articleList[articleIdx + 1] : null;

    this.renderShell({
      route,
      repoIndex: index,
      sourceUrl: source.getSourceUrl?.(articleEntry.path),
      bodyHtml: renderArticleView({
        rendered,
        article: articleEntry,
        section: activeSection,
        source,
        route,
        prevArticle,
        nextArticle,
      }),
      animate: options.animate,
    });
    this.scrollAfterRender(route.hash, options.skipScroll);
    this.triggerBackgroundMetadataEnrichment(repoCtx, currentVersion, Boolean(options.bypassCache));
  }

  private async renderSectionRoute(
    route: RouteState,
    repoCtx: LoadedRepoContext,
    sectionMap: Map<string, SectionEntry>,
    currentVersion: number,
    options: { bypassCache?: boolean; skipScroll?: boolean; animate?: boolean },
  ): Promise<void> {
    const { index, source } = repoCtx;
    const section = sectionMap.get(route.section!);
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
        source,
        sectionMap,
        introHtml,
      }),
      animate: options.animate,
    });
    this.scrollAfterRender(route.hash, options.skipScroll);
    this.triggerBackgroundMetadataEnrichment(repoCtx, currentVersion, Boolean(options.bypassCache));
  }

  private async renderHomeRoute(
    route: RouteState,
    repoCtx: LoadedRepoContext,
    currentVersion: number,
    options: { bypassCache?: boolean; skipScroll?: boolean; animate?: boolean },
  ): Promise<void> {
    const { index, source } = repoCtx;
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
        source,
        renderedIndex,
      }),
      animate: options.animate,
    });
    this.scrollAfterRender(route.hash, options.skipScroll);
    this.triggerBackgroundMetadataEnrichment(repoCtx, currentVersion, Boolean(options.bypassCache));
  }
}
