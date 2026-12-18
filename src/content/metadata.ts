import { ENRICH_CONCURRENCY, MAX_ENRICH_ARTICLES, STORAGE_KEYS } from '../config';
import type { ArticleEntry, FrontmatterData, RepoIndex, RepoSource } from '../types';
import { parseFrontmatter } from './frontmatter';
import { sortRepoIndexArticles } from './tree';

const META_CACHE_PREFIX = STORAGE_KEYS.metadataCachePrefix;
const CONCURRENCY = ENRICH_CONCURRENCY;

export interface CachedFrontmatterMeta {
  title?: string;
  author?: string;
  authorUrl?: string;
  updated?: string;
  image?: string;
  tags?: string[];
  summary?: string;
  order?: number;
  draft?: boolean;
}

function readCachedMeta(sha: string): CachedFrontmatterMeta | null {
  try {
    const raw = localStorage.getItem(`${META_CACHE_PREFIX}${sha}`);
    if (!raw) return null;
    return JSON.parse(raw) as CachedFrontmatterMeta;
  } catch {
    return null;
  }
}

function writeCachedMeta(sha: string, meta: CachedFrontmatterMeta): void {
  try {
    localStorage.setItem(`${META_CACHE_PREFIX}${sha}`, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export function extractFrontmatterMeta(fm: FrontmatterData): CachedFrontmatterMeta {
  const meta: CachedFrontmatterMeta = {};
  if (fm.title) meta.title = fm.title;
  if (fm.author) meta.author = fm.author;
  if (fm.authorUrl) meta.authorUrl = fm.authorUrl;
  if (fm.updated) meta.updated = fm.updated;
  if (fm.image) meta.image = fm.image;
  if (fm.tags && fm.tags.length > 0) meta.tags = fm.tags;
  if (fm.summary) meta.summary = fm.summary;
  if (fm.order !== undefined) meta.order = fm.order;
  if (fm.draft !== undefined) meta.draft = fm.draft;
  return meta;
}

export function applyFrontmatterMeta(entry: ArticleEntry, meta: CachedFrontmatterMeta): boolean {
  let changed = false;

  if (meta.title && entry.title !== meta.title) {
    entry.title = meta.title;
    changed = true;
  }
  if (meta.author !== entry.author) {
    entry.author = meta.author;
    changed = true;
  }
  if (meta.authorUrl !== entry.authorUrl) {
    entry.authorUrl = meta.authorUrl;
    changed = true;
  }
  if (meta.updated !== entry.updated) {
    entry.updated = meta.updated;
    changed = true;
  }
  if (meta.image !== entry.image) {
    entry.image = meta.image;
    changed = true;
  }
  if (JSON.stringify(meta.tags ?? []) !== JSON.stringify(entry.tags ?? [])) {
    entry.tags = meta.tags;
    changed = true;
  }
  if (meta.summary !== entry.summary) {
    entry.summary = meta.summary;
    changed = true;
  }
  if (meta.order !== undefined && entry.order !== meta.order) {
    entry.order = meta.order;
    changed = true;
  }
  if (meta.draft !== undefined && entry.draft !== meta.draft) {
    entry.draft = meta.draft;
    changed = true;
  }

  return changed;
}

/**
 * Enriches an index's articles with YAML frontmatter metadata (`title`, `author`, `updated`, `tags`).
 * Uses blob SHA keying in localStorage so unchanged files require 0 network requests on repeat visits.
 * Reads raw Markdown via `source.loadFile` (raw.githubusercontent.com — no REST API rate limit).
 */
export async function enrichRepoMetadata(
  index: RepoIndex,
  source: RepoSource,
  options: { bypassCache?: boolean; isCancelled?: () => boolean } = {},
): Promise<boolean> {
  const candidates = index.allArticles.slice(0, MAX_ENRICH_ARTICLES);
  const toFetch: ArticleEntry[] = [];
  let anyChanged = false;

  for (const entry of candidates) {
    if (!options.bypassCache && entry.sha) {
      const cached = readCachedMeta(entry.sha);
      if (cached) {
        if (applyFrontmatterMeta(entry, cached)) {
          anyChanged = true;
        }
        continue;
      }
    }
    toFetch.push(entry);
  }

  if (toFetch.length > 0) {
    let cursor = 0;

    async function worker(): Promise<void> {
      while (cursor < toFetch.length) {
        if (options.isCancelled?.()) return;
        const entry = toFetch[cursor++];
        try {
          const raw = await source.loadFile(entry.path, { bypassCache: options.bypassCache });
          if (options.isCancelled?.()) return;
          const { data } = parseFrontmatter(raw);
          const meta = extractFrontmatterMeta(data);
          if (entry.sha) {
            writeCachedMeta(entry.sha, meta);
          }
          if (applyFrontmatterMeta(entry, meta)) {
            anyChanged = true;
          }
        } catch {
          // Ignore individual file read failures; filename fallback remains intact
        }
      }
    }

    const workers = Array.from({ length: Math.min(CONCURRENCY, toFetch.length) }, () => worker());
    await Promise.all(workers);
  }

  if (anyChanged && !options.isCancelled?.()) {
    sortRepoIndexArticles(index);
  }

  return anyChanged;
}

export function collectAllTags(index: RepoIndex): Array<{ tag: string; count: number }> {
  const map = new Map<string, { tag: string; count: number }>();

  for (const article of index.allArticles) {
    if (!article.tags) continue;
    for (const tag of article.tags) {
      const key = tag.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { tag, count: 1 });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.tag.localeCompare(b.tag, undefined, { sensitivity: 'base' });
  });
}
