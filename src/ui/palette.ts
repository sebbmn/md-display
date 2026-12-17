import { collectAllTags } from '../content/metadata';
import { normalizeRepoInput } from '../router';
import type { RepoIndex, RouteState } from '../types';
import { escapeHtml, formatDisplayDate } from './render';
import type { ThemeMode } from './theme';

export type PaletteAction =
  | { type: 'navigate'; route: Partial<RouteState> }
  | { type: 'toggle-theme' };

export interface PaletteItem {
  id: string;
  group: 'Open' | 'Articles' | 'Categories' | 'Tags' | 'Actions';
  label: string;
  meta?: string;
  action: PaletteAction;
}

export interface PaletteContext {
  route: RouteState;
  repoIndex: RepoIndex | null;
  theme: ThemeMode;
}

function matchesQuery(query: string, fields: Array<string | undefined>): boolean {
  if (!query) return true;
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  const haystack = fields.filter(Boolean).join(' ').toLowerCase();
  return tokens.every((tok) => haystack.includes(tok));
}

export function buildPaletteItems(rawQuery: string, ctx: PaletteContext): PaletteItem[] {
  const query = rawQuery.trim();
  const items: PaletteItem[] = [];

  // 1. Direct repository open when user types owner/repo, GitHub URL, or local
  const normalizedRepo = query ? normalizeRepoInput(query) : null;
  if (normalizedRepo) {
    items.push({
      id: `open-repo:${normalizedRepo.repo}`,
      group: 'Open',
      label: `Open ${normalizedRepo.repo}${normalizedRepo.ref ? `@${normalizedRepo.ref}` : ''}`,
      meta: 'repo',
      action: {
        type: 'navigate',
        route: { repo: normalizedRepo.repo, ref: normalizedRepo.ref ?? null },
      },
    });
  }

  // 2. Repo-scoped articles, categories, and tags
  if (ctx.repoIndex && ctx.route.repo) {
    const sectionMap = new Map(ctx.repoIndex.sections.map((s) => [s.slug, s.label]));

    for (const article of ctx.repoIndex.allArticles) {
      const sectionLabel = article.section ? sectionMap.get(article.section) ?? article.section : undefined;
      const tagText = article.tags?.map((t) => `#${t}`).join(' ');
      if (
        matchesQuery(query, [
          article.title,
          article.filename,
          article.author,
          sectionLabel,
          tagText,
          article.summary,
        ])
      ) {
        const metaParts = [
          sectionLabel,
          article.updated ? formatDisplayDate(article.updated) : undefined,
        ].filter(Boolean);
        items.push({
          id: `article:${article.path}`,
          group: 'Articles',
          label: article.title,
          meta: metaParts.join(' · ') || undefined,
          action: {
            type: 'navigate',
            route: {
              repo: ctx.route.repo,
              ref: ctx.route.ref,
              section: article.section ?? null,
              article: article.filename,
            },
          },
        });
      }
    }

    for (const section of ctx.repoIndex.sections) {
      if (matchesQuery(query, [section.label, section.slug, 'category', 'section'])) {
        items.push({
          id: `section:${section.slug}`,
          group: 'Categories',
          label: section.label,
          meta: `${section.articles.length}`,
          action: {
            type: 'navigate',
            route: {
              repo: ctx.route.repo,
              ref: ctx.route.ref,
              section: section.slug,
            },
          },
        });
      }
    }

    for (const { tag, count } of collectAllTags(ctx.repoIndex)) {
      if (matchesQuery(query, [tag, `#${tag}`, 'tag'])) {
        items.push({
          id: `tag:${tag}`,
          group: 'Tags',
          label: `#${tag}`,
          meta: `${count}`,
          action: {
            type: 'navigate',
            route: {
              repo: ctx.route.repo,
              ref: ctx.route.ref,
              tag,
            },
          },
        });
      }
    }

    if (
      (ctx.route.section || ctx.route.article || ctx.route.tag) &&
      matchesQuery(query, ['home', 'index', ctx.repoIndex.displayName])
    ) {
      items.push({
        id: 'action:home',
        group: 'Actions',
        label: `Go to ${ctx.repoIndex.displayName}`,
        meta: 'home',
        action: {
          type: 'navigate',
          route: { repo: ctx.route.repo, ref: ctx.route.ref },
        },
      });
    }

    if (matchesQuery(query, ['switch', 'open repo', 'repository', 'landing'])) {
      items.push({
        id: 'action:switch',
        group: 'Actions',
        label: 'Open another repository',
        action: { type: 'navigate', route: {} },
      });
    }
  }

  // 3. Global theme toggle action
  const nextThemeLabel = ctx.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  if (matchesQuery(query, [nextThemeLabel, 'theme', 'dark', 'light', 'appearance'])) {
    items.push({
      id: 'action:theme',
      group: 'Actions',
      label: nextThemeLabel,
      action: { type: 'toggle-theme' },
    });
  }

  return items.slice(0, 14);
}

export class CommandPalette {
  private container: HTMLDivElement | null = null;
  private isOpen = false;
  private query = '';
  private activeIndex = 0;
  private items: PaletteItem[] = [];
  private previousFocus: HTMLElement | null = null;

  private readonly getContext: () => PaletteContext;
  private readonly onExecute: (action: PaletteAction) => void;

  constructor(getContext: () => PaletteContext, onExecute: (action: PaletteAction) => void) {
    this.getContext = getContext;
    this.onExecute = onExecute;
    this.bindShortcut();
  }

  private bindShortcut(): void {
    window.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        this.toggle();
      }
    });
  }

  toggle(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.query = '';
    this.activeIndex = 0;
    this.previousFocus = document.activeElement as HTMLElement | null;

    const el = document.createElement('div');
    el.className = 'palette-backdrop';
    el.setAttribute('role', 'presentation');
    document.body.appendChild(el);
    this.container = el;

    el.addEventListener('mousedown', (event) => {
      if (event.target === el) {
        this.close();
      }
    });

    el.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const option = target?.closest<HTMLElement>('[data-palette-index]');
      if (option) {
        const idx = Number.parseInt(option.dataset.paletteIndex ?? '', 10);
        if (Number.isFinite(idx) && this.items[idx]) {
          this.selectItem(this.items[idx]);
        }
      }
    });

    el.addEventListener('mousemove', (event) => {
      const target = event.target as HTMLElement | null;
      const option = target?.closest<HTMLElement>('[data-palette-index]');
      if (option) {
        const idx = Number.parseInt(option.dataset.paletteIndex ?? '', 10);
        if (Number.isFinite(idx) && idx !== this.activeIndex) {
          this.activeIndex = idx;
          this.syncActiveOption();
        }
      }
    });

    this.renderDialog();
    const input = el.querySelector<HTMLInputElement>('.palette-input');
    input?.focus();
  }

  close(options: { restoreFocus?: boolean } = { restoreFocus: true }): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.container?.remove();
    this.container = null;
    if (options.restoreFocus && this.previousFocus && document.contains(this.previousFocus)) {
      this.previousFocus.focus();
    }
    this.previousFocus = null;
  }

  private selectItem(item: PaletteItem): void {
    this.close({ restoreFocus: false });
    this.onExecute(item.action);
  }

  private renderDialog(): void {
    if (!this.container) return;

    this.container.innerHTML = `
      <div class="palette-dialog" role="dialog" aria-modal="true" aria-label="Command palette">
        <div class="palette-input-wrap">
          <input
            type="text"
            class="palette-input"
            placeholder="Search articles, tags, or type owner/repo…"
            value="${escapeHtml(this.query)}"
            autocomplete="off"
            spellcheck="false"
            aria-label="Search commands and articles"
            aria-controls="palette-listbox"
          />
          <kbd class="palette-esc">esc</kbd>
        </div>
        <div id="palette-listbox" class="palette-list" role="listbox"></div>
      </div>
    `;

    const input = this.container.querySelector<HTMLInputElement>('.palette-input');
    input?.addEventListener('input', () => {
      this.query = input.value;
      this.activeIndex = 0;
      this.renderList();
    });

    input?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.close();
        return;
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (this.items.length > 0) {
          this.activeIndex = (this.activeIndex + 1) % this.items.length;
          this.syncActiveOption();
        }
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (this.items.length > 0) {
          this.activeIndex = (this.activeIndex - 1 + this.items.length) % this.items.length;
          this.syncActiveOption();
        }
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        if (this.items[this.activeIndex]) {
          this.selectItem(this.items[this.activeIndex]);
        }
      }
    });

    this.renderList();
  }

  private renderList(): void {
    if (!this.container) return;
    const listEl = this.container.querySelector<HTMLElement>('#palette-listbox');
    if (!listEl) return;

    this.items = buildPaletteItems(this.query, this.getContext());
    if (this.activeIndex >= this.items.length) {
      this.activeIndex = 0;
    }

    if (this.items.length === 0) {
      listEl.innerHTML = `<div class="palette-empty">No matching results. Type <code>owner/repo</code> to open a GitHub repository.</div>`;
      return;
    }

    let lastGroup = '';
    const htmlParts: string[] = [];

    this.items.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        htmlParts.push(`<div class="palette-group-label">${escapeHtml(item.group)}</div>`);
      }
      const isSelected = idx === this.activeIndex;
      htmlParts.push(`
        <div
          class="palette-item${isSelected ? ' is-selected' : ''}"
          role="option"
          aria-selected="${isSelected ? 'true' : 'false'}"
          data-palette-index="${idx}"
        >
          <span class="palette-item-label">${escapeHtml(item.label)}</span>
          ${item.meta ? `<span class="palette-item-meta">${escapeHtml(item.meta)}</span>` : ''}
        </div>
      `);
    });

    listEl.innerHTML = htmlParts.join('');
  }

  private syncActiveOption(): void {
    if (!this.container) return;
    const options = this.container.querySelectorAll<HTMLElement>('[data-palette-index]');
    options.forEach((opt) => {
      const idx = Number.parseInt(opt.dataset.paletteIndex ?? '', 10);
      const active = idx === this.activeIndex;
      opt.classList.toggle('is-selected', active);
      opt.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) {
        opt.scrollIntoView({ block: 'nearest' });
      }
    });
  }
}
