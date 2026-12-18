import { describe, expect, it } from 'vitest';
import { renderMarkdown, resolveRelativeRepoPath } from '../src/content/markdown';
import { buildRepoIndex } from '../src/content/tree';
import type { RepoSource } from '../src/types';

function createMockSource(): RepoSource {
  return {
    target: { kind: 'github', owner: 'octo', repo: 'blog', ref: 'main', rawParam: 'octo/blog' },
    async loadIndex() {
      throw new Error('not needed');
    },
    async loadFile() {
      throw new Error('not needed');
    },
    resolveAssetUrl(path) {
      return `https://raw.githubusercontent.com/octo/blog/main/${path}`;
    },
    getSourceUrl(path) {
      return path
        ? `https://github.com/octo/blog/blob/main/${path}`
        : 'https://github.com/octo/blog';
    },
  };
}

describe('resolveRelativeRepoPath', () => {
  it('resolves sibling, parent, and root-relative paths', () => {
    expect(resolveRelativeRepoPath('guides/01-intro.md', './02-next.md')).toBe('guides/02-next.md');
    expect(resolveRelativeRepoPath('guides/01-intro.md', '../assets/pic.png')).toBe(
      'assets/pic.png',
    );
    expect(resolveRelativeRepoPath('guides/01-intro.md', '/README.md')).toBe('README.md');
    expect(resolveRelativeRepoPath('README.md', '../outside.md')).toBeNull();
  });
});

describe('renderMarkdown', () => {
  const repoIndex = buildRepoIndex(
    [
      'index.md',
      'README.md',
      'guides/index.md',
      'guides/01-intro.md',
      'notes/post.md',
      'assets/diagram.svg',
    ],
    { name: 'octo/blog', branch: 'main' },
  );

  const ctx = {
    currentFilePath: 'guides/01-intro.md',
    repoIndex,
    source: createMockSource(),
    route: {
      repo: 'octo/blog',
      ref: 'main',
      section: 'guides',
      article: '01-intro.md',
      tag: null,
      hash: '',
    },
  };

  it('renders GFM tables, task lists, alerts, and syntax-highlighted code', () => {
    const md = `---
title: Custom Title
---

# Intro

- [x] Done
- [ ] Todo

| Col A | Col B |
| --- | ---: |
| 1 | 2 |

> [!TIP]
> Useful hint.

\`\`\`ts
const x: number = 42;
\`\`\`
`;

    const rendered = renderMarkdown(md, ctx);
    expect(rendered.frontmatter.title).toBe('Custom Title');
    expect(rendered.firstHeading).toBe('Intro');
    expect(rendered.html).toContain('id="intro"');
    expect(rendered.html).toContain('<div class="md-table-wrap"><table>');
    expect(rendered.html).toContain('type="checkbox"');
    expect(rendered.html).toContain('class="md-alert md-alert-tip"');
    expect(rendered.html).toContain('class="md-code-block"');
    expect(rendered.html).toContain('data-copy-code="true"');
  });

  it('rewrites relative .md links to internal SPA routes and images to raw URLs', () => {
    const md = `
See [Post](../notes/post.md#top), [README](../README.md), [Guides](./index.md), [Source](../src/app.ts), and [Home](../index.md).

![Diagram](../assets/diagram.svg)
`;
    const rendered = renderMarkdown(md, ctx);
    expect(rendered.html).toContain(
      'href="/?repo=octo/blog&amp;ref=main&amp;section=notes&amp;article=post.md#top"',
    );
    expect(rendered.html).toContain('data-internal-nav="true"');
    expect(rendered.html).toContain('href="/?repo=octo/blog&amp;ref=main&amp;article=README.md"');
    expect(rendered.html).toContain('href="/?repo=octo/blog&amp;ref=main&amp;section=guides"');
    expect(rendered.html).toContain(
      'href="https://github.com/octo/blog/blob/main/src/app.ts"',
    );
    expect(rendered.html).toContain(
      'src="https://raw.githubusercontent.com/octo/blog/main/assets/diagram.svg"',
    );
  });

  it('sanitizes dangerous raw HTML and scripts via DOMPurify', () => {
    const md = `Hello <script>alert("xss")</script><img src="x" onerror="alert(1)" />`;
    const rendered = renderMarkdown(md, ctx);
    expect(rendered.html).not.toContain('<script');
    expect(rendered.html).not.toContain('onerror');
  });

  it('strips leading H1 when promoteTitleHeader is enabled with frontmatter', () => {
    const md = `---
title: My Article
author: Seb
updated: 2026-12-10
---

# My Article

First paragraph.`;
    const rendered = renderMarkdown(md, { ...ctx, promoteTitleHeader: true });
    expect(rendered.leadingH1Stripped).toBe(true);
    expect(rendered.html).not.toContain('<h1');
    expect(rendered.html).toContain('First paragraph.');
    expect(rendered.rawMarkdown).toBe(md);
    expect(rendered.headings).toEqual([{ id: 'my-article', text: 'My Article', depth: 1 }]);
  });

  it('decodes HTML entities in extracted heading text and slugs', () => {
    const rendered = renderMarkdown('## Task Lists & Strikethrough', ctx);
    expect(rendered.headings).toEqual([
      { id: 'task-lists-strikethrough', text: 'Task Lists & Strikethrough', depth: 2 },
    ]);
  });
});
