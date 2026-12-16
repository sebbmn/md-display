import { describe, expect, it } from 'vitest';
import { buildRepoIndex, humanizeSlug, parseFilenameMeta } from '../src/content/tree';

describe('humanizeSlug & parseFilenameMeta', () => {
  it('preserves uppercase conventions like README and CLAUDE', () => {
    expect(humanizeSlug('README')).toBe('README');
    expect(humanizeSlug('CLAUDE')).toBe('CLAUDE');
    expect(humanizeSlug('my-first-post')).toBe('My First Post');
    expect(humanizeSlug('system_design')).toBe('System Design');
  });

  it('extracts date and numeric order prefixes', () => {
    expect(parseFilenameMeta('2026-12-01-minimal-web-apps.md')).toEqual({
      title: 'Minimal Web Apps',
      date: '2026-12-01',
    });
    expect(parseFilenameMeta('01-getting-started.md')).toEqual({
      title: 'Getting Started',
      order: 1,
    });
    expect(parseFilenameMeta('README.md')).toEqual({
      title: 'README',
    });
  });
});

describe('buildRepoIndex', () => {
  it('includes depth 0 & 1 markdown files, ignores depth 2+ and dotfiles', () => {
    const index = buildRepoIndex(
      [
        'index.md',
        'README.md',
        'CLAUDE.md',
        'style.css',
        'package.json',
        '.github/PULL_REQUEST_TEMPLATE.md',
        'guides/index.md',
        'guides/02-styling.md',
        'guides/01-intro.md',
        'notes/2026-11-01-older.md',
        'notes/2026-12-01-newer.md',
        'notes/deep/ignored.md',
        'src/index.ts',
      ],
      { name: 'user/blog', displayName: 'blog', branch: 'main' },
    );

    expect(index.rootIndexPath).toBe('index.md');
    expect(index.stylePath).toBe('style.css');

    // README and CLAUDE are regular root articles
    expect(index.rootArticles.map((a) => a.filename)).toEqual(['CLAUDE.md', 'README.md']);

    // Only folders containing .md files become sections (src/ and .github/ excluded)
    expect(index.sections.map((s) => s.slug)).toEqual(['guides', 'notes']);

    const guides = index.sections[0];
    expect(guides.indexPath).toBe('guides/index.md');
    expect(guides.articles.map((a) => a.filename)).toEqual(['01-intro.md', '02-styling.md']);

    const notes = index.sections[1];
    expect(notes.indexPath).toBeNull();
    // Dated posts sorted newest first; depth 2 ignored.md excluded
    expect(notes.articles.map((a) => a.filename)).toEqual([
      '2026-12-01-newer.md',
      '2026-11-01-older.md',
    ]);
    // Unified index lists most recent dated articles first, then ordered, then alphabetical
    expect(index.allArticles.map((a) => a.filename)).toEqual([
      '2026-12-01-newer.md',
      '2026-11-01-older.md',
      '01-intro.md',
      '02-styling.md',
      'CLAUDE.md',
      'README.md',
    ]);
    expect(index.allMarkdownPaths.has('notes/deep/ignored.md')).toBe(false);
  });

  it('works cleanly with a bare repo containing only README.md and CLAUDE.md', () => {
    const index = buildRepoIndex(['README.md', 'CLAUDE.md', 'src/app.ts'], {
      name: 'user/bare',
    });

    expect(index.rootIndexPath).toBeNull();
    expect(index.stylePath).toBeNull();
    expect(index.sections).toEqual([]);
    expect(index.allArticles.map((a) => a.filename)).toEqual(['CLAUDE.md', 'README.md']);
  });
});
