import { EXAMPLE_REPOS } from '../config';
import { buildRouteUrl } from '../router';
import type { LocalFixtureOption } from '../sources/local';
import { escapeHtml } from './format';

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
