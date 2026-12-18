# md-display

Minimalist client-side blog viewer that turns any public GitHub repository of Markdown files into a quiet, readable site.

```text
https://sebbmn.github.io/md-display/?repo=<owner>/<repo>
```

## Conventions

- `.md` files at the root and one folder level down become articles. Deeper paths and dotfiles are ignored.
- Direct subfolders appear as categories in the centered sticky header bar (and in the mobile drawer below `1024px`).
- Frontmatter `tags` automatically populate **Topics** in the left navigation sidebar alongside **All posts** and **Recent** (5 newest).
- Optional `index.md` at the root (or inside a category) renders above the post feed. `README.md` is treated as a regular article.
- Optional root `style.css` overrides default typography, colors, or Markdown rules (sanitized and scoped automatically).
- Optional YAML frontmatter supports `title`, `author`, `author_url`, `updated` (or `last_edited` / `date`), `image` (or `cover`), `tags`, and `summary`. Omitted fields are not displayed.
- Article pages display a centered header, a sticky right-hand `<h2>` table of contents (`>=1280px`) with scroll-spy, and a **Copy Page** button.
- Press `⌘K` / `Ctrl+K` (or click the search icon in the header) to search articles, filter topics, or open another repository.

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
