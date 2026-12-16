import { describe, expect, it } from 'vitest';
import { parseFrontmatter } from '../src/content/frontmatter';

describe('parseFrontmatter', () => {
  it('parses standard YAML frontmatter fields and strips the block from body', () => {
    const raw = `---
title: "Hello: World"
date: 2026-12-10
order: 3
draft: false
summary: 'A short intro'
tags: [md, gfm]
---

# Heading

Body text.`;

    const result = parseFrontmatter(raw);
    expect(result.data).toEqual({
      title: 'Hello: World',
      date: '2026-12-10',
      order: 3,
      draft: false,
      summary: 'A short intro',
      tags: ['md', 'gfm'],
    });
    expect(result.body.trimStart()).toBe('# Heading\n\nBody text.');
  });

  it('leaves documents without frontmatter untouched', () => {
    const raw = `# Title\n\n---\n\nSection after hr`;
    const result = parseFrontmatter(raw);
    expect(result.data).toEqual({});
    expect(result.body).toBe(raw);
  });
});
