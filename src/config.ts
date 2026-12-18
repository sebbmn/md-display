export const STORAGE_KEYS = {
  theme: 'md-display:theme',
  githubToken: 'md-display:gh-token',
  repoCachePrefix: 'md-display:cache:v1:',
  metadataCachePrefix: 'md-display:meta:v1:',
} as const;

export const NAVIGATE_EVENT = 'md-display:navigate';
export const ALL_SECTION_KEY = '_all';
export const REPO_STYLE_ELEMENT_ID = 'md-display-repo-style';
export const DEFAULT_PAGE_TITLE = 'Reader';

export const CACHE_TTL_MS = 10 * 60 * 1000;
export const MAX_SHALLOW_DIR_REQUESTS = 20;
export const MAX_ENRICH_ARTICLES = 40;
export const ENRICH_CONCURRENCY = 6;

export interface ExampleRepo {
  id: string;
  label: string;
  tag: string;
}

export const EXAMPLE_REPOS: readonly ExampleRepo[] = [
  { id: 'markedjs/marked', label: 'markedjs/marked', tag: 'GFM + docs/' },
  { id: 'honojs/hono', label: 'honojs/hono', tag: 'README + docs/' },
];
