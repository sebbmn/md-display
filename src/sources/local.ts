import { buildRepoIndex } from '../content/tree';
import type { RepoIndex, RepoSource, RepoTarget } from '../types';
import { encodeRepoPath, RepoLoadError } from './source';

interface LocalManifestResponse {
  name: string;
  description?: string;
  files: string[];
  fileShas?: Record<string, string>;
}

export interface LocalFixtureOption {
  id: string;
  label: string;
}

export async function listLocalFixtures(): Promise<LocalFixtureOption[]> {
  try {
    const response = await fetch('/__local/fixtures.json');
    if (!response.ok) return [];
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) return [];
    const data = (await response.json()) as { fixtures?: LocalFixtureOption[] };
    return Array.isArray(data.fixtures) ? data.fixtures : [];
  } catch {
    return [];
  }
}

export class LocalSource implements RepoSource {
  readonly target: Extract<RepoTarget, { kind: 'local' }>;
  private readonly fetchFn: typeof fetch;

  constructor(
    target: Extract<RepoTarget, { kind: 'local' }>,
    fetchFn: typeof fetch = globalThis.fetch.bind(globalThis),
  ) {
    this.target = target;
    this.fetchFn = fetchFn;
  }

  private get baseUrl(): string {
    return `/__local/${encodeURIComponent(this.target.fixture)}`;
  }

  async loadIndex(): Promise<RepoIndex> {
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/manifest.json`);
    } catch {
      throw new RepoLoadError(
        'NETWORK',
        'Could not reach local fixtures server. Make sure you are running `npm run dev` or `npm run preview`.',
      );
    }

    if (response.status === 404) {
      throw new RepoLoadError(
        'NOT_FOUND',
        `Local fixture "${this.target.fixture}" was not found under fixtures/.`,
        { status: 404 },
      );
    }

    if (!response.ok) {
      throw new RepoLoadError(
        'NETWORK',
        `Failed to load local fixture "${this.target.fixture}" (HTTP ${response.status}).`,
        { status: response.status },
      );
    }

    const manifest = (await response.json()) as LocalManifestResponse;
    return buildRepoIndex(manifest.files, {
      name: manifest.name,
      displayName: manifest.name,
      description: manifest.description,
      fileShas: manifest.fileShas,
    });
  }

  async loadFile(path: string): Promise<string> {
    const response = await this.fetchFn(this.resolveAssetUrl(path));
    if (response.status === 404) {
      throw new RepoLoadError('FILE_NOT_FOUND', `Local file "${path}" was not found.`, {
        status: 404,
      });
    }
    if (!response.ok) {
      throw new RepoLoadError(
        'NETWORK',
        `Failed to read local file "${path}" (HTTP ${response.status}).`,
        { status: response.status },
      );
    }
    return response.text();
  }

  resolveAssetUrl(path: string): string {
    return `${this.baseUrl}/${encodeRepoPath(path)}`;
  }
}
