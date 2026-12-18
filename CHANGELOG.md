# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

- Refactored UI rendering into focused modules (`src/ui/*`), extracted `src/app.ts`, and centralized constants in `src/config.ts`.
- Added FOSS compliance files (`LICENSE`, `THIRD_PARTY_NOTICES.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`) and `package.json` metadata.
- Added borderless editorial layout, `<h1>`-first article header with frontmatter byline (`author`, `updated`, `tags`), SHA-keyed `localStorage` metadata cache, `?tag=` filtering, top-right theme toggle, and `⌘K` command palette.

## [0.1.0] - 2026-12-16

- Initial client-side GitHub Flavored Markdown blog viewer with query-parameter routing, depth 0–1 convention indexing, optional `index.md` and `style.css` support, local fixture testing, and GitHub Pages deployment workflow.
