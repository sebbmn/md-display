# md-display

A minimalist, client-side-only Markdown blog viewer that turns any public GitHub repository (or local directory) into a quiet, readable blog using convention over configuration.

## Conventions

- **Articles**: `.md` files at the repository root and one folder level down (`<category>/<file>.md`). Deeper files and dotfiles (`.github/`, `.vscode/`, etc.) are ignored.
- **Categories & Navigation**: Direct subfolders containing `.md` files appear inline on the top breadcrumb line on the home view. Inside a category, tag view, or article, navigation uses the top breadcrumb. Press `⌘K` (or `Ctrl+K`) anywhere to search articles, filter by tags, or open another repository.
- **Entry page (optional)**: Root `index.md` renders on the home page above the unified article list when present; otherwise the home page lists all articles directly (`README.md` is treated as a regular article). Optional `<category>/index.md` renders as an intro above that category's list.
- **Custom styling (optional)**: Root `style.css` overrides default typography, CSS custom properties, or Markdown styles (sanitized and scoped automatically).
- **Optional Frontmatter**: Supports `title`, `author`, `updated` (or `last_edited` / `date`), `tags`, `summary`, and `order`. Nothing is displayed for omitted metadata fields. Articles sort most-recent first and cache parsed frontmatter by blob SHA in `localStorage`.

## URL Parameters

| URL | View |
|---|---|
| `/` | Landing page (enter `owner/repo`, `owner/repo@branch`, or a GitHub URL) |
| `/?repo=owner/name` | Home (`index.md` if present + unified article list, most recent first) |
| `/?repo=owner/name&section=topic` | Category view (optional `topic/index.md` + category articles) |
| `/?repo=owner/name&tag=design` | Tag-filtered article list |
| `/?repo=owner/name&article=README.md` | Root-level article |
| `/?repo=owner/name&section=topic&article=post.md` | Article inside a category |
| `&ref=branch` | Optional branch, tag, or commit ref |

When deployed on GitHub Pages, link directly to any separate public content repository with:

```text
https://<username>.github.io/md-display/?repo=<owner>/<content-repo>
```

## Local Development & Testing

```bash
npm install
npm run dev
```

Try locally:

- `/?repo=local` (or `/?repo=local/demo-blog`) — full fixture with `index.md`, `style.css`, frontmatter metadata, categories, GFM showcase, and relative assets.
- `/?repo=local/bare-repo` — minimal fixture with only `README.md` and `CLAUDE.md` (no frontmatter).
- Preview any local directory on your machine:

```bash
LOCAL_CONTENT_DIR=/path/to/your/markdown-folder npm run dev
```

Run tests and production static build:

```bash
npm test
npm run build
```
