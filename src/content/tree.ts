import type { ArticleEntry, RepoIndex, SectionEntry } from '../types';

const MARKDOWN_EXT_RE = /\.(md|markdown)$/i;
const DATE_PREFIX_RE = /^(\d{4}-\d{2}-\d{2})[-_\s]+(.+)$/;
const ORDER_PREFIX_RE = /^(\d{1,4})[-_\s]+(.+)$/;
const ALL_CAPS_RE = /^[A-Z0-9_-]+$/;

export function isMarkdownFile(filePath: string): boolean {
  return MARKDOWN_EXT_RE.test(filePath);
}

export function stripMarkdownExtension(filename: string): string {
  return filename.replace(MARKDOWN_EXT_RE, '');
}

export function humanizeSlug(slug: string): string {
  const trimmed = slug.trim();
  if (!trimmed) return slug;

  // Preserve conventional all-caps names like README, CLAUDE, API, CHANGELOG
  if (ALL_CAPS_RE.test(trimmed) && /[A-Z]/.test(trimmed)) {
    return trimmed.replace(/[_-]+/g, ' ');
  }

  return trimmed
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word) => {
      if (!word) return '';
      if (ALL_CAPS_RE.test(word) && word.length >= 2) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

export function parseFilenameMeta(filename: string): {
  title: string;
  date?: string;
  order?: number;
} {
  let stem = stripMarkdownExtension(filename);
  let date: string | undefined;
  let order: number | undefined;

  const dateMatch = stem.match(DATE_PREFIX_RE);
  if (dateMatch) {
    date = dateMatch[1];
    stem = dateMatch[2];
  } else {
    const orderMatch = stem.match(ORDER_PREFIX_RE);
    if (orderMatch) {
      order = Number.parseInt(orderMatch[1], 10);
      stem = orderMatch[2];
    }
  }

  return {
    title: humanizeSlug(stem),
    ...(date ? { date } : {}),
    ...(order !== undefined ? { order } : {}),
  };
}

export function parseSectionMeta(folderName: string): {
  label: string;
  order?: number;
} {
  const orderMatch = folderName.match(ORDER_PREFIX_RE);
  if (orderMatch) {
    return {
      order: Number.parseInt(orderMatch[1], 10),
      label: humanizeSlug(orderMatch[2]),
    };
  }
  return { label: humanizeSlug(folderName) };
}

export function compareArticles(a: ArticleEntry, b: ArticleEntry): number {
  const dateA = a.updated ?? a.sortDate;
  const dateB = b.updated ?? b.sortDate;

  // 1. Date descending (most recent first)
  if (dateA && dateB && dateA !== dateB) {
    return dateB.localeCompare(dateA);
  }
  if (dateA && !dateB) return -1;
  if (!dateA && dateB) return 1;

  // 2. Explicit numeric order ascending (e.g. 01-, 02-)
  if (a.order !== undefined && b.order !== undefined && a.order !== b.order) {
    return a.order - b.order;
  }
  if (a.order !== undefined && b.order === undefined) return -1;
  if (a.order === undefined && b.order !== undefined) return 1;

  // 3. Alphabetical by title, then filename
  const titleCmp = a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
  if (titleCmp !== 0) return titleCmp;
  return a.filename.localeCompare(b.filename);
}

export function sortRepoIndexArticles(index: RepoIndex): void {
  index.rootArticles.sort(compareArticles);
  for (const section of index.sections) {
    section.articles.sort(compareArticles);
  }
  index.allArticles.sort(compareArticles);
}

function compareSections(a: SectionEntry, b: SectionEntry): number {
  if (a.order !== undefined && b.order !== undefined && a.order !== b.order) {
    return a.order - b.order;
  }
  if (a.order !== undefined && b.order === undefined) return -1;
  if (a.order === undefined && b.order !== undefined) return 1;
  return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
}

function isHiddenOrIgnored(segments: string[]): boolean {
  return segments.some((seg) => seg.startsWith('.') || seg === 'node_modules');
}

function isIndexMarkdown(filename: string): boolean {
  return filename.toLowerCase() === 'index.md';
}

export interface BuildRepoIndexMeta {
  name: string;
  displayName?: string;
  description?: string;
  branch?: string;
  fileShas?: Record<string, string>;
}

/**
 * Builds a structured blog index from a flat list of repo-relative POSIX file paths.
 * Convention:
 * - Only depth 0 (`file.md`) and depth 1 (`section/file.md`) markdown files are included.
 * - Optional root `index.md` is the home entry point.
 * - Optional root `style.css` overrides default markdown rendering.
 * - Optional `<section>/index.md` serves as that section's intro.
 * - `README.md` is treated as a regular article.
 * - Display metadata (`author`, `updated`, `tags`) comes exclusively from frontmatter.
 */
export function buildRepoIndex(paths: string[], meta: BuildRepoIndexMeta): RepoIndex {
  let rootIndexPath: string | null = null;
  let stylePath: string | null = null;
  const rootArticles: ArticleEntry[] = [];
  const sectionMap = new Map<string, SectionEntry>();
  const allMarkdownPaths = new Set<string>();
  const fileShas = meta.fileShas ?? {};

  for (const rawPath of paths) {
    const normalizedPath = rawPath.replace(/^\/+/, '');
    if (!normalizedPath) continue;

    const segments = normalizedPath.split('/');
    if (isHiddenOrIgnored(segments)) continue;

    // Depth 0: root files
    if (segments.length === 1) {
      const filename = segments[0];

      if (filename.toLowerCase() === 'style.css') {
        if (!stylePath || filename === 'style.css') {
          stylePath = normalizedPath;
        }
        continue;
      }

      if (!isMarkdownFile(filename)) continue;
      allMarkdownPaths.add(normalizedPath);

      if (isIndexMarkdown(filename)) {
        if (!rootIndexPath || filename === 'index.md') {
          rootIndexPath = normalizedPath;
        }
        continue;
      }

      const parsed = parseFilenameMeta(filename);
      rootArticles.push({
        path: normalizedPath,
        section: null,
        filename,
        title: parsed.title,
        ...(fileShas[normalizedPath] ? { sha: fileShas[normalizedPath] } : {}),
        ...(parsed.date ? { sortDate: parsed.date } : {}),
        ...(parsed.order !== undefined ? { order: parsed.order } : {}),
      });
      continue;
    }

    // Depth 1: one folder level down
    if (segments.length === 2) {
      const [folder, filename] = segments;
      if (!isMarkdownFile(filename)) continue;

      allMarkdownPaths.add(normalizedPath);

      let section = sectionMap.get(folder);
      if (!section) {
        const parsedSection = parseSectionMeta(folder);
        section = {
          slug: folder,
          label: parsedSection.label,
          ...(parsedSection.order !== undefined ? { order: parsedSection.order } : {}),
          indexPath: null,
          articles: [],
        };
        sectionMap.set(folder, section);
      }

      if (isIndexMarkdown(filename)) {
        if (!section.indexPath || filename === 'index.md') {
          section.indexPath = normalizedPath;
        }
        continue;
      }

      const parsed = parseFilenameMeta(filename);
      section.articles.push({
        path: normalizedPath,
        section: folder,
        filename,
        title: parsed.title,
        ...(fileShas[normalizedPath] ? { sha: fileShas[normalizedPath] } : {}),
        ...(parsed.date ? { sortDate: parsed.date } : {}),
        ...(parsed.order !== undefined ? { order: parsed.order } : {}),
      });
    }
    // Depth 2+ ignored intentionally
  }

  const sections = Array.from(sectionMap.values()).sort(compareSections);

  const allArticles = [...rootArticles, ...sections.flatMap((section) => section.articles)];

  const index: RepoIndex = {
    name: meta.name,
    displayName: meta.displayName ?? meta.name,
    ...(meta.description ? { description: meta.description } : {}),
    ...(meta.branch ? { branch: meta.branch } : {}),
    rootIndexPath,
    stylePath,
    rootArticles,
    sections,
    allArticles,
    allMarkdownPaths,
  };

  sortRepoIndexArticles(index);
  return index;
}
