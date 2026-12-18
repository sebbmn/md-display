import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import { Marked, type Tokens } from 'marked';
import { buildRouteUrl } from '../router';
import type { FrontmatterData, HeadingItem, RepoIndex, RepoSource, RouteState } from '../types';
import { escapeHtml } from '../ui/format';
import { parseFrontmatter } from './frontmatter';
import { isMarkdownFile } from './tree';

export interface RenderMarkdownContext {
  currentFilePath: string;
  repoIndex: RepoIndex;
  source: RepoSource;
  route: RouteState;
  /** When true and frontmatter supplies header metadata, strip a leading H1 from body HTML so it renders once above the byline */
  promoteTitleHeader?: boolean;
}

export interface RenderedMarkdown {
  html: string;
  rawMarkdown: string;
  frontmatter: FrontmatterData;
  firstHeading: string | null;
  headings: HeadingItem[];
  leadingH1Stripped: boolean;
}

const EXTERNAL_PROTOCOL_RE = /^(https?:|mailto:|tel:|data:|\/\/)/i;
const ALERT_RE =
  /^<p>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>|\r?\n)?([\s\S]*?)<\/p>/i;

const ALERT_LABELS: Record<string, string> = {
  note: 'Note',
  tip: 'Tip',
  important: 'Important',
  warning: 'Warning',
  caution: 'Caution',
};

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function slugifyHeading(text: string, used: Map<string, number>): string {
  const plain = text
    .replace(/<[^>]+>/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');

  const base = plain || 'section';
  const count = used.get(base) ?? 0;
  used.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

/**
 * Resolves a relative href against the current file's POSIX path inside the repo.
 * Returns null if the link escapes above the repository root.
 */
export function resolveRelativeRepoPath(currentFilePath: string, rawHref: string): string | null {
  const cleanHref = rawHref.split('#')[0].split('?')[0].trim();
  if (!cleanHref) return null;

  let decodedHref = cleanHref;
  try {
    decodedHref = decodeURIComponent(cleanHref);
  } catch {
    decodedHref = cleanHref;
  }

  const baseSegments = decodedHref.startsWith('/')
    ? []
    : currentFilePath.split('/').slice(0, -1);

  const relSegments = decodedHref.replace(/^\/+/, '').split('/');
  const resolved: string[] = [...baseSegments];

  for (const seg of relSegments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (resolved.length === 0) return null;
      resolved.pop();
    } else {
      resolved.push(seg);
    }
  }

  return resolved.join('/');
}

function findMatchingMarkdownPath(candidate: string, repoIndex: RepoIndex): string | null {
  if (repoIndex.allMarkdownPaths.has(candidate)) {
    return candidate;
  }
  const lower = candidate.toLowerCase();
  for (const path of repoIndex.allMarkdownPaths) {
    if (path.toLowerCase() === lower) {
      return path;
    }
  }
  return null;
}

function resolveLinkTarget(
  href: string,
  ctx: RenderMarkdownContext,
): { url: string; internal: boolean; external: boolean } {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#')) {
    return { url: trimmed || '#', internal: false, external: false };
  }

  if (EXTERNAL_PROTOCOL_RE.test(trimmed)) {
    return { url: trimmed, internal: false, external: true };
  }

  const hashIdx = trimmed.indexOf('#');
  const hash = hashIdx !== -1 ? trimmed.slice(hashIdx) : '';
  const resolvedPath = resolveRelativeRepoPath(ctx.currentFilePath, trimmed);

  if (resolvedPath === null) {
    return { url: trimmed, internal: false, external: false };
  }

  // Case 1: Link to a markdown file inside depth 0 or 1
  if (isMarkdownFile(resolvedPath)) {
    const matched = findMatchingMarkdownPath(resolvedPath, ctx.repoIndex);
    if (matched) {
      const segments = matched.split('/');
      if (segments.length === 1) {
        if (ctx.repoIndex.rootIndexPath && matched === ctx.repoIndex.rootIndexPath) {
          return {
            url: buildRouteUrl({ repo: ctx.route.repo, ref: ctx.route.ref, hash }),
            internal: true,
            external: false,
          };
        }
        return {
          url: buildRouteUrl({
            repo: ctx.route.repo,
            ref: ctx.route.ref,
            article: segments[0],
            hash,
          }),
          internal: true,
          external: false,
        };
      }
      if (segments.length === 2) {
        const [sectionSlug, filename] = segments;
        if (filename.toLowerCase() === 'index.md') {
          return {
            url: buildRouteUrl({
              repo: ctx.route.repo,
              ref: ctx.route.ref,
              section: sectionSlug,
              hash,
            }),
            internal: true,
            external: false,
          };
        }
        return {
          url: buildRouteUrl({
            repo: ctx.route.repo,
            ref: ctx.route.ref,
            section: sectionSlug,
            article: filename,
            hash,
          }),
          internal: true,
          external: false,
        };
      }
    }
  }

  // Case 2: Link to a section directory (e.g. "./guides" or "./guides/")
  const cleanDir = resolvedPath.replace(/\/+$/, '');
  const matchingSection = ctx.repoIndex.sections.find(
    (s) => s.slug.toLowerCase() === cleanDir.toLowerCase(),
  );
  if (matchingSection) {
    return {
      url: buildRouteUrl({
        repo: ctx.route.repo,
        ref: ctx.route.ref,
        section: matchingSection.slug,
        hash,
      }),
      internal: true,
      external: false,
    };
  }

  // Case 3: Any other repo-relative file (e.g. source code or deeper doc) -> link to source URL
  if (ctx.source.getSourceUrl) {
    return {
      url: `${ctx.source.getSourceUrl(resolvedPath)}${hash}`,
      internal: false,
      external: true,
    };
  }

  return {
    url: `${ctx.source.resolveAssetUrl(resolvedPath)}${hash}`,
    internal: false,
    external: false,
  };
}

export function resolveMediaUrl(
  rawHref: string | undefined,
  currentFilePath: string,
  source: RepoSource,
): string | null {
  const trimmed = (rawHref ?? '').trim();
  if (!trimmed) return null;
  if (/^javascript:/i.test(trimmed) || /^vbscript:/i.test(trimmed)) return null;
  if (EXTERNAL_PROTOCOL_RE.test(trimmed)) return trimmed;
  const resolvedPath = resolveRelativeRepoPath(currentFilePath, trimmed);
  if (!resolvedPath) return null;
  return source.resolveAssetUrl(resolvedPath);
}

export function renderMarkdown(rawMarkdown: string, ctx: RenderMarkdownContext): RenderedMarkdown {
  const { data: frontmatter, body } = parseFrontmatter(rawMarkdown);
  const usedHeadingIds = new Map<string, number>();
  const headings: HeadingItem[] = [];
  let firstHeading: string | null = null;

  const marked = new Marked({
    gfm: true,
    breaks: false,
  });

  marked.use({
    renderer: {
      heading({ tokens, depth }: Tokens.Heading): string {
        const innerHtml = this.parser.parseInline(tokens);
        const plainText = decodeBasicEntities(
          DOMPurify.sanitize(innerHtml, { ALLOWED_TAGS: [], ALLOWED_ATTR: [] }).trim(),
        );
        if (depth === 1 && firstHeading === null && plainText) {
          firstHeading = plainText;
        }
        const id = slugifyHeading(plainText, usedHeadingIds);
        if (plainText) {
          headings.push({ id, text: plainText, depth });
        }
        return `<h${depth} id="${escapeHtml(id)}">${innerHtml}<a class="md-heading-anchor" href="#${escapeHtml(id)}" aria-label="Link to ${escapeHtml(plainText)}">#</a></h${depth}>\n`;
      },

      code({ text, lang }: Tokens.Code): string {
        const language = (lang ?? '').trim().split(/\s+/)[0].toLowerCase();
        let highlighted: string;
        let resolvedLang = language;

        if (language && hljs.getLanguage(language)) {
          highlighted = hljs.highlight(text, { language, ignoreIllegals: true }).value;
        } else {
          const auto = hljs.highlightAuto(text);
          highlighted = auto.value;
          resolvedLang = language || auto.language || 'text';
        }

        const safeLang = escapeHtml(resolvedLang);
        return [
          `<div class="md-code-block" data-code-lang="${safeLang}">`,
          `<div class="md-code-header">`,
          `<span class="md-code-lang">${safeLang}</span>`,
          `<button type="button" class="md-code-copy" data-copy-code="true" aria-label="Copy code">Copy</button>`,
          `</div>`,
          `<pre><code class="hljs language-${safeLang}">${highlighted}</code></pre>`,
          `</div>\n`,
        ].join('');
      },

      link({ href, title, tokens }: Tokens.Link): string {
        const label = this.parser.parseInline(tokens);
        const resolved = resolveLinkTarget(href ?? '', ctx);
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        const navAttr = resolved.internal ? ' data-internal-nav="true"' : '';
        const extAttr = resolved.external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${escapeHtml(resolved.url)}"${titleAttr}${navAttr}${extAttr}>${label}</a>`;
      },

      image({ href, title, text }: Tokens.Image): string {
        const rawHref = (href ?? '').trim();
        let src = rawHref;
        if (rawHref && !EXTERNAL_PROTOCOL_RE.test(rawHref)) {
          const resolvedPath = resolveRelativeRepoPath(ctx.currentFilePath, rawHref);
          if (resolvedPath) {
            src = ctx.source.resolveAssetUrl(resolvedPath);
          }
        }
        const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
        return `<img src="${escapeHtml(src)}" alt="${escapeHtml(text ?? '')}" loading="lazy"${titleAttr} />`;
      },

      blockquote({ tokens }: Tokens.Blockquote): string {
        const inner = this.parser.parse(tokens).trim();
        const alertMatch = inner.match(ALERT_RE);
        if (alertMatch) {
          const kind = alertMatch[1].toLowerCase();
          const firstParaRest = alertMatch[2].trim();
          const remaining = inner.slice(alertMatch[0].length).trim();
          const contentHtml = [
            firstParaRest ? `<p>${firstParaRest}</p>` : '',
            remaining,
          ]
            .filter(Boolean)
            .join('\n');

          return `<div class="md-alert md-alert-${kind}" role="note"><div class="md-alert-title">${ALERT_LABELS[kind]}</div><div class="md-alert-body">${contentHtml}</div></div>\n`;
        }
        return `<blockquote>\n${inner}\n</blockquote>\n`;
      },

      table(token: Tokens.Table): string {
        const headerCells = token.header
          .map((cell, idx) => {
            const align = token.align[idx];
            const alignAttr = align ? ` style="text-align:${align}"` : '';
            return `<th${alignAttr}>${this.parser.parseInline(cell.tokens)}</th>`;
          })
          .join('');

        const bodyRows = token.rows
          .map((row) => {
            const cells = row
              .map((cell, idx) => {
                const align = token.align[idx];
                const alignAttr = align ? ` style="text-align:${align}"` : '';
                return `<td${alignAttr}>${this.parser.parseInline(cell.tokens)}</td>`;
              })
              .join('');
            return `<tr>${cells}</tr>`;
          })
          .join('\n');

        return `<div class="md-table-wrap"><table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>\n`;
      },
    },
  });

  const rawHtml = marked.parse(body, { async: false }) as string;

  let cleanHtml = DOMPurify.sanitize(rawHtml, {
    ADD_TAGS: ['input'],
    ADD_ATTR: [
      'id',
      'class',
      'target',
      'rel',
      'loading',
      'type',
      'checked',
      'disabled',
      'aria-label',
      'role',
      'data-internal-nav',
      'data-code-lang',
      'data-copy-code',
      'style',
    ],
  });

  const hasFrontmatterHeader = Boolean(
    frontmatter.title ||
      frontmatter.author ||
      frontmatter.updated ||
      frontmatter.image ||
      (frontmatter.tags && frontmatter.tags.length > 0) ||
      frontmatter.summary,
  );

  let leadingH1Stripped = false;
  if (ctx.promoteTitleHeader && hasFrontmatterHeader) {
    const leadingH1Re = /^\s*<h1\b[^>]*>[\s\S]*?<\/h1>\s*/i;
    if (leadingH1Re.test(cleanHtml)) {
      cleanHtml = cleanHtml.replace(leadingH1Re, '');
      leadingH1Stripped = true;
    }
  }

  return {
    html: cleanHtml,
    rawMarkdown,
    frontmatter,
    firstHeading,
    headings,
    leadingH1Stripped,
  };
}
