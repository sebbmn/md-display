import { REPO_STYLE_ELEMENT_ID } from '../config';

const STYLE_ELEMENT_ID = REPO_STYLE_ELEMENT_ID;

const DANGEROUS_VALUE_RE = /(javascript\s*:|vbscript\s*:|expression\s*\(|-moz-binding|behavior\s*:)/gi;

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function sanitizeDeclarations(body: string): string {
  return body
    .split(';')
    .map((decl) => decl.trim())
    .filter((decl) => {
      if (!decl) return false;
      if (DANGEROUS_VALUE_RE.test(decl)) {
        DANGEROUS_VALUE_RE.lastIndex = 0;
        return false;
      }
      DANGEROUS_VALUE_RE.lastIndex = 0;
      return true;
    })
    .join('; ');
}

function splitSelectors(selectorText: string): string[] {
  const selectors: string[] = [];
  let current = '';
  let parenDepth = 0;
  let bracketDepth = 0;

  for (let i = 0; i < selectorText.length; i += 1) {
    const ch = selectorText[i];
    if (ch === '(') parenDepth += 1;
    else if (ch === ')' && parenDepth > 0) parenDepth -= 1;
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']' && bracketDepth > 0) bracketDepth -= 1;

    if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      if (current.trim()) selectors.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) selectors.push(current.trim());
  return selectors;
}

function scopeSingleSelector(selector: string): string {
  const s = selector.trim();
  if (!s) return '';

  if (s.includes('.md-prose') || s.includes('.md-viewer-root')) {
    return s;
  }

  // Allow :root and [data-theme=...] custom property overrides to theme the viewer
  if (s === ':root') {
    return '.md-viewer-root';
  }
  if (/^:root(\[data-theme[^\]]*\])/.test(s)) {
    return `${s} .md-viewer-root`;
  }
  if (/^\[data-theme[^\]]*\]$/.test(s)) {
    return `${s} .md-viewer-root`;
  }
  if (/^\[data-theme[^\]]*\]\s+/.test(s)) {
    const match = s.match(/^(\[data-theme[^\]]*\])\s+([\s\S]+)$/);
    if (match) {
      return `${match[1]} .md-prose ${match[2]}`;
    }
  }

  // Map html / body selectors to .md-prose so typical blog stylesheets work naturally
  if (/^(html|body)$/i.test(s)) {
    return '.md-prose';
  }
  if (/^(html|body)([\s>+~:#.[]|$)/i.test(s)) {
    return s.replace(/^(html|body)/i, '.md-prose');
  }

  return `.md-prose ${s}`;
}

function scopeSelectorList(selectorText: string): string {
  return splitSelectors(selectorText)
    .map(scopeSingleSelector)
    .filter(Boolean)
    .join(', ');
}

function findMatchingBrace(css: string, openIndex: number): number {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = openIndex; i < css.length; i += 1) {
    const ch = css[i];
    const prev = i > 0 ? css[i - 1] : '';

    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      continue;
    }
    if (inSingle || inDouble) continue;

    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function transformCssBlock(css: string): string {
  let i = 0;
  const output: string[] = [];

  while (i < css.length) {
    // Skip whitespace
    while (i < css.length && /\s/.test(css[i])) i += 1;
    if (i >= css.length) break;

    // Handle at-rules
    if (css[i] === '@') {
      const nextSemi = css.indexOf(';', i);
      const nextBrace = css.indexOf('{', i);

      // Statement at-rule (e.g. @import, @charset, @namespace)
      if (nextSemi !== -1 && (nextBrace === -1 || nextSemi < nextBrace)) {
        const statement = css.slice(i, nextSemi + 1).trim();
        // Drop @import, @charset, @namespace for safety
        if (!/^@(import|charset|namespace)\b/i.test(statement)) {
          output.push(statement);
        }
        i = nextSemi + 1;
        continue;
      }

      if (nextBrace !== -1) {
        const closeBrace = findMatchingBrace(css, nextBrace);
        if (closeBrace === -1) break;

        const prelude = css.slice(i, nextBrace).trim();
        const inner = css.slice(nextBrace + 1, closeBrace);

        if (/^@(media|supports|layer|container)\b/i.test(prelude)) {
          const transformedInner = transformCssBlock(inner);
          if (transformedInner.trim()) {
            output.push(`${prelude} {\n${transformedInner}\n}`);
          }
        } else if (/^@(-webkit-)?keyframes\b/i.test(prelude)) {
          output.push(`${prelude} {${inner}}`);
        } else if (/^@font-face\b/i.test(prelude)) {
          const safeDecls = sanitizeDeclarations(inner);
          if (safeDecls) {
            output.push(`${prelude} { ${safeDecls}; }`);
          }
        }
        i = closeBrace + 1;
        continue;
      }
      break;
    }

    // Standard style rule
    const openBrace = css.indexOf('{', i);
    if (openBrace === -1) break;

    const closeBrace = findMatchingBrace(css, openBrace);
    if (closeBrace === -1) break;

    const selectorText = css.slice(i, openBrace).trim();
    const bodyText = css.slice(openBrace + 1, closeBrace);

    const scopedSelector = scopeSelectorList(selectorText);
    const safeDeclarations = sanitizeDeclarations(bodyText);

    if (scopedSelector && safeDeclarations) {
      output.push(`${scopedSelector} { ${safeDeclarations}; }`);
    }

    i = closeBrace + 1;
  }

  return output.join('\n');
}

/**
 * Sanitizes and scopes repo-provided `style.css` so it can override
 * theme variables and markdown styles safely without breaking app chrome.
 */
export function sanitizeAndScopeRepoCss(rawCss: string): string {
  const cleaned = stripComments(rawCss);
  return transformCssBlock(cleaned).trim();
}

export function applyRepoStyle(rawCss: string | null, enabled = true): void {
  const existing = document.getElementById(STYLE_ELEMENT_ID) as HTMLStyleElement | null;

  if (!rawCss || !enabled) {
    if (existing) existing.remove();
    return;
  }

  const scoped = sanitizeAndScopeRepoCss(rawCss);
  if (!scoped) {
    if (existing) existing.remove();
    return;
  }

  const styleEl = existing ?? document.createElement('style');
  styleEl.id = STYLE_ELEMENT_ID;
  styleEl.setAttribute('data-repo-style', 'true');
  styleEl.textContent = scoped;
  if (!existing) {
    document.head.appendChild(styleEl);
  }
}

export function clearRepoStyle(): void {
  const existing = document.getElementById(STYLE_ELEMENT_ID);
  if (existing) existing.remove();
}
