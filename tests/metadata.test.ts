import { beforeEach, describe, expect, it, vi } from 'vitest';
import { collectAllTags, enrichRepoMetadata } from '../src/content/metadata';
import { buildRepoIndex } from '../src/content/tree';
import type { RepoSource } from '../src/types';

describe('enrichRepoMetadata', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('enriches title, author, updated, tags from frontmatter, re-sorts newest first, and caches by blob SHA', async () => {
    const files: Record<string, string> = {
      'guides/01-start.md': `---
title: Getting Started Properly
author: Seb
updated: 2026-12-15
tags: [guide, markdown]
---

# Getting Started Properly`,
      'README.md': `# Plain README without frontmatter`,
    };

    const loadFile = vi.fn(async (path: string) => files[path]);
    const source: RepoSource = {
      target: { kind: 'local', fixture: 'test', rawParam: 'local/test' },
      async loadIndex() {
        throw new Error('unused');
      },
      loadFile,
      resolveAssetUrl: (p) => p,
    };

    const index = buildRepoIndex(['guides/01-start.md', 'README.md'], {
      name: 'test',
      fileShas: {
        'guides/01-start.md': 'sha-guide-1',
        'README.md': 'sha-readme-1',
      },
    });

    // Before enrichment, display metadata is strictly absent
    expect(index.allArticles[0].author).toBeUndefined();
    expect(index.allArticles[0].updated).toBeUndefined();

    const changed1 = await enrichRepoMetadata(index, source);
    expect(changed1).toBe(true);
    expect(loadFile).toHaveBeenCalledTimes(2);

    // Enriched article sorted first with frontmatter fields populated
    expect(index.allArticles[0]).toMatchObject({
      path: 'guides/01-start.md',
      title: 'Getting Started Properly',
      author: 'Seb',
      updated: '2026-12-15',
      tags: ['guide', 'markdown'],
    });
    // File without frontmatter still displays nothing for author/updated/tags
    expect(index.allArticles[1].author).toBeUndefined();
    expect(index.allArticles[1].updated).toBeUndefined();
    expect(index.allArticles[1].tags).toBeUndefined();

    expect(collectAllTags(index)).toEqual([
      { tag: 'guide', count: 1 },
      { tag: 'markdown', count: 1 },
    ]);

    // Second index with same SHAs hits localStorage cache with 0 network calls
    const index2 = buildRepoIndex(['guides/01-start.md', 'README.md'], {
      name: 'test',
      fileShas: {
        'guides/01-start.md': 'sha-guide-1',
        'README.md': 'sha-readme-1',
      },
    });
    await enrichRepoMetadata(index2, source);
    expect(loadFile).toHaveBeenCalledTimes(2);
    expect(index2.allArticles[0].title).toBe('Getting Started Properly');
  });
});
