import type { HeadingItem } from '../types';
import { escapeHtml } from './format';

const COPY_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;

export function renderCopyPageButton(variant: 'rail' | 'inline'): string {
  return `<button type="button" class="copy-page-btn copy-page-btn-${variant}" data-action="copy-page" aria-label="Copy page Markdown">${COPY_ICON}<span>Copy Page</span></button>`;
}

export function renderRightToc(headings: HeadingItem[]): string {
  const h2s = headings.filter((h) => h.depth === 2);

  const listHtml =
    h2s.length > 0
      ? `
        <nav class="toc-nav" aria-label="Table of contents">
          <div class="toc-track" aria-hidden="true">
            <div class="toc-indicator" data-toc-indicator="true"></div>
          </div>
          <ul class="toc-list" role="list">
            ${h2s
              .map(
                (h, idx) =>
                  `<li><a class="toc-link${idx === 0 ? ' is-active' : ''}" href="#${escapeHtml(h.id)}" data-toc-id="${escapeHtml(h.id)}"${idx === 0 ? ' aria-current="location"' : ''}>${escapeHtml(h.text)}</a></li>`,
              )
              .join('')}
          </ul>
        </nav>
      `
      : '';

  return `
    <aside class="right-toc">
      ${listHtml}
      ${renderCopyPageButton('rail')}
    </aside>
  `;
}

/**
 * Click-only active state and sliding indicator for the right TOC rail.
 * No scroll detection—updates strictly when the user clicks a TOC link (or via URL hash).
 */
export function attachTocSelection(rootEl: HTMLElement): () => void {
  const tocNav = rootEl.querySelector<HTMLElement>('.toc-nav');
  const tocList = rootEl.querySelector<HTMLElement>('.toc-list');
  const indicator = rootEl.querySelector<HTMLElement>('[data-toc-indicator="true"]');
  const tocLinks = Array.from(rootEl.querySelectorAll<HTMLAnchorElement>('.toc-link[data-toc-id]'));

  if (!tocNav || !tocList || tocLinks.length === 0) {
    return () => {};
  }

  let activeId = tocLinks[0].dataset.tocId ?? '';

  const hashId = (() => {
    try {
      return decodeURIComponent(window.location.hash.replace(/^#/, ''));
    } catch {
      return '';
    }
  })();

  if (hashId && tocLinks.some((link) => link.dataset.tocId === hashId)) {
    activeId = hashId;
  }

  const syncIndicator = () => {
    if (!indicator) return;
    const activeLink = tocLinks.find((link) => link.dataset.tocId === activeId) ?? tocLinks[0];
    if (!activeLink) return;
    const offsetTop = activeLink.offsetTop;
    const height = activeLink.offsetHeight;
    if (height > 0) {
      indicator.style.transform = `translateY(${offsetTop}px)`;
      indicator.style.height = `${height}px`;
      indicator.style.opacity = '1';
    }
  };

  const setActive = (id: string) => {
    if (!id) return;
    activeId = id;
    for (const link of tocLinks) {
      const isMatch = link.dataset.tocId === id;
      link.classList.toggle('is-active', isMatch);
      if (isMatch) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    }
    syncIndicator();
  };

  const onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    const link = target?.closest<HTMLAnchorElement>('.toc-link[data-toc-id]');
    if (!link) return;
    const id = link.dataset.tocId ?? '';
    if (!id) return;
    setActive(id);
  };

  const onHashChange = () => {
    let nextId = '';
    try {
      nextId = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    } catch {
      nextId = '';
    }
    if (nextId && tocLinks.some((link) => link.dataset.tocId === nextId)) {
      setActive(nextId);
    }
  };

  const onResize = () => {
    syncIndicator();
  };

  tocNav.addEventListener('click', onClick);
  window.addEventListener('hashchange', onHashChange);
  window.addEventListener('resize', onResize, { passive: true });

  // Apply initial active state and measure after layout/fonts settle
  setActive(activeId);
  window.requestAnimationFrame(() => syncIndicator());
  void document.fonts?.ready.then(() => syncIndicator());

  return () => {
    tocNav.removeEventListener('click', onClick);
    window.removeEventListener('hashchange', onHashChange);
    window.removeEventListener('resize', onResize);
  };
}
