export type RepoTarget =
  | {
      kind: 'github';
      owner: string;
      repo: string;
      ref?: string;
      rawParam: string;
    }
  | {
      kind: 'local';
      fixture: string;
      rawParam: string;
    };

export interface RouteState {
  repo: string | null;
  ref: string | null;
  section: string | null;
  article: string | null;
  tag: string | null;
  hash: string;
}

export interface FrontmatterData {
  title?: string;
  author?: string;
  authorUrl?: string;
  updated?: string;
  date?: string;
  image?: string;
  order?: number;
  summary?: string;
  tags?: string[];
  draft?: boolean;
  [key: string]: unknown;
}

export interface FrontmatterResult {
  data: FrontmatterData;
  body: string;
}

export interface HeadingItem {
  id: string;
  text: string;
  depth: number;
}

export interface ArticleEntry {
  path: string;
  section: string | null;
  filename: string;
  title: string;
  sha?: string;
  /** Frontmatter-only display fields (omitted when absent in frontmatter) */
  author?: string;
  authorUrl?: string;
  updated?: string;
  image?: string;
  tags?: string[];
  summary?: string;
  draft?: boolean;
  /** Internal sort helpers derived from filename or frontmatter */
  sortDate?: string;
  order?: number;
}

export interface SectionEntry {
  slug: string;
  label: string;
  order?: number;
  indexPath: string | null;
  articles: ArticleEntry[];
}

export interface RepoIndex {
  name: string;
  displayName: string;
  description?: string;
  branch?: string;
  rootIndexPath: string | null;
  stylePath: string | null;
  rootArticles: ArticleEntry[];
  sections: SectionEntry[];
  allArticles: ArticleEntry[];
  allMarkdownPaths: Set<string>;
}

export interface RepoSource {
  readonly target: RepoTarget;
  loadIndex(options?: { bypassCache?: boolean }): Promise<RepoIndex>;
  loadFile(path: string, options?: { bypassCache?: boolean }): Promise<string>;
  resolveAssetUrl(path: string): string;
  getSourceUrl?(path?: string): string;
}
