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
  hash: string;
}

export interface FrontmatterData {
  title?: string;
  date?: string;
  order?: number;
  summary?: string;
  draft?: boolean;
  [key: string]: unknown;
}

export interface FrontmatterResult {
  data: FrontmatterData;
  body: string;
}

export interface ArticleEntry {
  path: string;
  section: string | null;
  filename: string;
  title: string;
  date?: string;
  order?: number;
  summary?: string;
  draft?: boolean;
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
