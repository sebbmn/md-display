import { describe, expect, it } from 'vitest';
import { buildRouteUrl, normalizeRepoInput, parseRoute } from '../src/router';

describe('normalizeRepoInput', () => {
  it('parses owner/repo and owner/repo@branch', () => {
    expect(normalizeRepoInput('octocat/hello-world')).toEqual({ repo: 'octocat/hello-world' });
    expect(normalizeRepoInput('octocat/hello-world@main')).toEqual({
      repo: 'octocat/hello-world',
      ref: 'main',
    });
    expect(normalizeRepoInput('octocat/hello-world.git')).toEqual({
      repo: 'octocat/hello-world',
    });
  });

  it('parses full GitHub URLs including tree/branch', () => {
    expect(normalizeRepoInput('https://github.com/markedjs/marked')).toEqual({
      repo: 'markedjs/marked',
    });
    expect(normalizeRepoInput('https://github.com/markedjs/marked/tree/master')).toEqual({
      repo: 'markedjs/marked',
      ref: 'master',
    });
    expect(normalizeRepoInput('github.com/honojs/hono/')).toEqual({
      repo: 'honojs/hono',
    });
  });

  it('supports local fixtures and rejects invalid inputs', () => {
    expect(normalizeRepoInput('local')).toEqual({ repo: 'local' });
    expect(normalizeRepoInput('local/bare-repo')).toEqual({ repo: 'local/bare-repo' });
    expect(normalizeRepoInput('local/../secret')).toBeNull();
    expect(normalizeRepoInput('just-one-segment')).toBeNull();
    expect(normalizeRepoInput('')).toBeNull();
  });
});

describe('parseRoute and buildRouteUrl', () => {
  it('round-trips query params cleanly with readable slashes', () => {
    const url = buildRouteUrl(
      {
        repo: 'octocat/blog',
        ref: 'main',
        section: 'notes',
        article: '2026-12-01-hello.md',
        hash: '#intro',
      },
      '/',
    );
    expect(url).toBe('/?repo=octocat/blog&ref=main&section=notes&article=2026-12-01-hello.md#intro');

    const [pathAndSearch, hash = ''] = url.split('#');
    const search = pathAndSearch.slice(pathAndSearch.indexOf('?'));
    expect(parseRoute(search, hash)).toEqual({
      repo: 'octocat/blog',
      ref: 'main',
      section: 'notes',
      article: '2026-12-01-hello.md',
      tag: null,
      hash: '#intro',
    });
  });

  it('round-trips tag query param cleanly', () => {
    const url = buildRouteUrl({ repo: 'octocat/blog', tag: 'design' }, '/');
    expect(url).toBe('/?repo=octocat/blog&tag=design');
    expect(parseRoute('?repo=octocat/blog&tag=design')).toEqual({
      repo: 'octocat/blog',
      ref: null,
      section: null,
      article: null,
      tag: 'design',
      hash: '',
    });
  });

  it('extracts @branch from repo query param when ref is not explicitly set', () => {
    expect(parseRoute('?repo=octocat/blog@v2&section=guides')).toEqual({
      repo: 'octocat/blog',
      ref: 'v2',
      section: 'guides',
      article: null,
      tag: null,
      hash: '',
    });
  });
});
