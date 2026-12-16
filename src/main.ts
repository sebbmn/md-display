import '@fontsource-variable/geist';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource-variable/geist-mono';
import './styles/base.css';
import './styles/prose.css';

import { applyRepoStyle, clearRepoStyle } from './content/customStyle';
import { renderMarkdown } from './content/markdown';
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
import {
  renderArticleListView,
  renderArticleView,
  renderErrorState,
  renderFooter,
  renderHeader,
  renderHomeView,
  renderLanding,
  renderLoadingSkeleton,
} from './ui/render';
import { getTheme, toggleTheme } from './ui/theme';

interface LoadedRepoContext {
  cacheKey: string;
  source: RepoSource;
  index: RepoIndex;
  rawStyleCss: string | null;
}

class BlogViewerApp {
  private readonly rootEl: HTMLElement;
  private loadedRepo: LoadedRepoContext | null = null;
  private localFixtures: LocalFixtureOption[] | null = null;
  private loadVersion = 0;

  constructor(rootEl: HTMLElement) {
    this.rootEl = rootEl;
    this.bindGlobalEvents();
    void this.renderCurrentRoute();
  }

  private bindGlobalEvents(): void {
    window.addEventListener('popstate', () => {
      void this.renderCurrentRoute();
    });

    window.addEventListener('md-display:navigate', () => {
      void this.renderCurrentRoute();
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
        if (action === 'toggle-theme') {
          toggleTheme();
          void this.renderCurrentRoute({ skipScroll: true });
          return;
        }
        if (action === 'retry') {
          if (this.loadedRepo) {
            clearRepoCache();
            this.loadedRepo = null;
          }
          void this.renderCurrentRoute({ bypassCache: true });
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
        void this.renderCurrentRoute();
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
          void this.renderCurrentRoute({ bypassCache: true });
        }
      }
    });
  }

  private renderShell(opts: {
    route: RouteState;
    repoIndex?: RepoIndex | null;
    sourceUrl?: string;
    bodyHtml: string;
  }): void {
    const headerHtml = renderHeader({
      route: opts.route,
      repoIndex: opts.repoIndex,
    });

    const footerHtml = renderFooter({
      theme: getTheme(),
      repoIndex: opts.repoIndex ?? null,
      sourceUrl: opts.sourceUrl,
    });

    this.rootEl.innerHTML = `
      <div class="md-viewer-root">
        <a class="skip-link" href="#main-content">Skip to content</a>
        ${headerHtml}
        <main id="main-content" class="main-container">${opts.bodyHtml}</main>
        ${footerHtml}
      </div>
    `;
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
    };

    this.loadedRepo = ctx;
    applyRepoStyle(rawStyleCss, true);
    return ctx;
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
    options: { bypassCache?: boolean; skipScroll?: boolean } = {},
  ): Promise<void> {
    const currentVersion = ++this.loadVersion;
    const route = parseRoute(window.location.search, window.location.hash);

    if (!route.repo) {
      await this.renderLandingPage();
      return;
    }

    this.renderShell({
      route,
      repoIndex: this.loadedRepo?.index ?? null,
      sourceUrl: this.loadedRepo?.source.getSourceUrl?.(),
      bodyHtml: renderLoadingSkeleton(),
    });

    try {
      const repoCtx = await this.ensureRepoLoaded(route, Boolean(options.bypassCache));
      if (currentVersion !== this.loadVersion) return;

      const { index, source } = repoCtx;
      const sectionMap = new Map<string, SectionEntry>(
        index.sections.map((section) => [section.slug, section]),
      );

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
        });
        this.scrollAfterRender(route.hash, options.skipScroll);
        return;
      }

      // 2. Specific folder section view (?section=<slug>)
      if (route.section && route.section !== ALL_SECTION_KEY) {
        const section = sectionMap.get(route.section);
        if (!section) {
          throw new RepoLoadError(
            'NOT_FOUND',
            `Section "${route.section}" was not found in ${index.name}.`,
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
        });
        this.scrollAfterRender(route.hash, options.skipScroll);
        return;
      }

      // 3. Explicit All Articles view (?section=_all)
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
        });
        this.scrollAfterRender(route.hash, options.skipScroll);
        return;
      }

      // 4. Home view (?repo=...): optional index.md + list of categories & root articles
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
      });
      this.scrollAfterRender(route.hash, options.skipScroll);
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
      });
    }
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  new BlogViewerApp(appRoot);
}

export { buildRouteUrl };
