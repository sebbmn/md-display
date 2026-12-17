---
title: Custom Styling with style.css
author: Seb
updated: 2026-12-08
tags: [css, design]
---

# Custom Styling with `style.css`

Place a `style.css` file at the root of your repository to override default typography, colors, or Markdown element rules.

```css
:root {
  --font-body: Georgia, serif;
  --accent: #9a3412;
  --content-width: 70ch;
}

blockquote {
  font-style: italic;
}
```

All rules are automatically sanitized (`@import` and unsafe URLs are stripped) and scoped to the Markdown content container so the navigation chrome remains intact.
