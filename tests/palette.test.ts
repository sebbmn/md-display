import { describe, expect, it } from 'vitest';
import { buildRepoIndex } from '../src/content/tree';
import { buildPaletteItems } from '../src/ui/palette';

describe('buildPaletteItems', () => {
  const index = buildRepoIndex(['guides/01-gfm.md', 'notes/post.md'], {
    name: 'octo/blog',
    displayName: 'blog',
  });
  index.allArticles[0].title = 'Writing in GFM';
  index.allArticles[0].tags = ['gfm', 'markdown'];
  index.allArticles[0].author = 'Seb';

  const baseCtx = {
    route: {
      repo: 'octo/blog',
      ref: null,
      section: null,
      article: null,
      tag: null,
      hash: '',
    },
    repoIndex: index,
    theme: 'light' as const,
  };

  it('filters articles, categories, and tags by query', () => {
    const items = buildPaletteItems('gfm', baseCtx);
    expect(items.some((i) => i.group === 'Articles' && i.label === 'Writing in GFM')).toBe(true);
    expect(items.some((i) => i.group === 'Tags' && i.label === '#gfm')).toBe(true);
    expect(items.some((i) => i.label === 'Post')).toBe(false);
  });

  it('offers direct repo open when typing owner/repo or a GitHub URL', () => {
    const items = buildPaletteItems('markedjs/marked', baseCtx);
    expect(items[0]).toMatchObject({
      group: 'Open',
      label: 'Open markedjs/marked',
      action: { type: 'navigate', route: { repo: 'markedjs/marked', ref: null } },
    });
  });
});
