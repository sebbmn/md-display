---
title: Writing in GitHub Flavored Markdown
author: Seb
author_url: https://github.com/sebbmn
updated: 2026-12-10
image: ../assets/cover-gfm.svg
tags: [gfm, markdown]
summary: A tour of tables, task lists, syntax-highlighted code blocks, alerts, and relative links.
---

# Writing in GitHub Flavored Markdown

`md-display` renders standard **GitHub Flavored Markdown** with sanitized HTML and relative link resolution.

## Task Lists & Strikethrough

- [x] Tables with column alignment
- [x] Syntax highlighting with copy button
- [x] Relative images and cross-article links
- [ ] ~~Complex build configs~~ (not needed!)

## Tables

| Convention | Location | Optional |
| :--- | :---: | ---: |
| Entry page | `index.md` | Yes |
| Custom CSS | `style.css` | Yes |
| Section | `<folder>/*.md` | Yes |

## Code Blocks

```typescript
interface Article {
  path: string;
  title: string;
  date?: string;
}

export function formatTitle(article: Article): string {
  return article.date ? `${article.date} — ${article.title}` : article.title;
}
```

## GitHub Alerts

> [!NOTE]
> Relative links like [Minimal Web Apps](../notes/2026-12-01-minimal-web-apps.md) automatically navigate inside the viewer.

> [!WARNING]
> Files nested more than one folder level deep (like `notes/deep/ignored.md`) are intentionally skipped.

## Relative Image

![Pipeline diagram loaded from parent assets folder](../assets/architecture.svg)
