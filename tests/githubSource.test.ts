import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRepoCache, GitHubSource } from '../src/sources/github';
import { RepoLoadError } from '../src/sources/source';

function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('GitHubSource', () => {
  beforeEach(() => {
    sessionStorage.clear();
    clearRepoCache();
  });

  it('fetches repo metadata + git tree once, caches index, and loads files from raw.githubusercontent.com', async () => {
    const mockFetch = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === 'https://api.github.com/repos/octo/blog') {
        return jsonResponse({
          name: 'blog',
          description: 'Minimal notes',
          default_branch: 'main',
        });
      }
      if (url === 'https://api.github.com/repos/octo/blog/git/trees/main?recursive=1') {
        return jsonResponse({
          truncated: false,
          tree: [
            { path: 'index.md', type: 'blob' },
            { path: 'notes/hello.md', type: 'blob' },
            { path: 'notes/deep/skip.md', type: 'blob' },
          ],
        });
      }
      if (url === 'https://raw.githubusercontent.com/octo/blog/main/notes/hello.md') {
        return new Response('# Hello', { status: 200 });
      }
      return new Response('not found', { status: 404 });
    });

    const source = new GitHubSource(
      { kind: 'github', owner: 'octo', repo: 'blog', rawParam: 'octo/blog' },
      mockFetch,
    );

    const index1 = await source.loadIndex();
    expect(index1.branch).toBe('main');
    expect(index1.rootIndexPath).toBe('index.md');
    expect(index1.sections).toHaveLength(1);
    expect(index1.sections[0].articles.map((a) => a.path)).toEqual(['notes/hello.md']);

    // Second call hits sessionStorage cache -> no additional fetch calls
    const index2 = await source.loadIndex();
    expect(index2.allMarkdownPaths.has('notes/hello.md')).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(2);

    const content = await source.loadFile('notes/hello.md');
    expect(content).toBe('# Hello');
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it('surfaces RATE_LIMITED error when GitHub returns 403 with remaining=0', async () => {
    const mockFetch = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        { message: 'API rate limit exceeded' },
        403,
        { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1900000000' },
      ),
    );

    const source = new GitHubSource(
      { kind: 'github', owner: 'octo', repo: 'blog', rawParam: 'octo/blog' },
      mockFetch,
    );

    await expect(source.loadIndex()).rejects.toSatisfy(
      (err: unknown) => err instanceof RepoLoadError && err.code === 'RATE_LIMITED',
    );
  });
});
