import { describe, expect, it } from 'vitest';
import { parseFrontmatter } from '../src/content/frontmatter';

describe('parseFrontmatter', () => {
  it('parses title, author, updated/date, order, draft, summary, and tags', () => {
    const raw = `---
title: "Hello: World"
author: Seb
last_edited: 2026-12-10
order: 3
draft: false
summary: 'A short intro'
tags: [#md, gfm, MD]
---

# Heading

Body text.`;

    const result = parseFrontmatter(raw);
    expect(result.data).toMatchObject({
      title: 'Hello: World',
      author: 'Seb',
      updated: '2026-12-10',
      order: 3,
      draft: false,
      summary: 'A short intro',
      tags: ['md', 'gfm'],
    });
    expect(result.body.trimStart()).toBe('# Heading\n\nBody text.');
  });

  it('falls back to date when updated/last_edited is omitted and supports multiline YAML tags', () => {
    const raw = `---
date: 2026-11-01
cover: ../assets/hero.png
author_url: https://github.com/sebbmn
tags:
  - design
  - web
---

Body`;
    const result = parseFrontmatter(raw);
    expect(result.data.updated).toBe('2026-11-01');
    expect(result.data.image).toBe('../assets/hero.png');
    expect(result.data.authorUrl).toBe('https://github.com/sebbmn');
    expect(result.data.tags).toEqual(['design', 'web']);
  });

  it('leaves documents without frontmatter untouched', () => {
    const raw = `# Title\n\n---\n\nSection after hr`;
    const result = parseFrontmatter(raw);
    expect(result.data).toEqual({});
    expect(result.body).toBe(raw);
  });
});
