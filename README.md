# md-display

Minimalist client-side blog viewer that turns any public GitHub repository of Markdown files into a quiet, readable site.

```text
https://sebbmn.github.io/md-display/?repo=<owner>/<repo>
```

## Conventions

- `.md` files at the root and one folder level down become articles. Deeper paths and dotfiles are ignored.
- Direct subfolders become categories, shown inline on the top breadcrumb bar on the home view.
- Optional `index.md` at the root (or inside a category) renders above the article list. `README.md` is treated as a regular article.
- Optional root `style.css` overrides default typography, colors, or Markdown rules (sanitized and scoped automatically).
- Optional YAML frontmatter supports `title`, `author`, `updated` (or `last_edited` / `date`), `tags`, and `summary`. Omitted fields are not displayed.
- Press `⌘K` / `Ctrl+K` to search articles, filter tags, or open another repository.

## URL Parameters

| Parameter | Purpose |
|---|---|
| `repo` | `owner/repo`, `owner/repo@branch`, full GitHub URL, or `local` |
| `ref` | Optional branch, tag, or commit ref |
| `section` | Category folder name |
| `tag` | Filter articles by frontmatter tag |
| `article` | Markdown filename inside root or `section` |

## Local Development

```bash
npm install
npm run dev
```

Open `/?repo=local` (full fixture), `/?repo=local/bare-repo` (minimal fixture), or preview any local folder:

```bash
LOCAL_CONTENT_DIR=/path/to/folder npm run dev
```

Run checks:

```bash
npm run check
```

## License

[MIT](LICENSE) · See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for bundled dependencies and fonts.
