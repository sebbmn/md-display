# Security Policy

## Reporting a Vulnerability

If you discover a security issue (for example, an XSS bypass in Markdown rendering or CSS scoping), please report it privately using [GitHub Security Advisories](https://github.com/sebbmn/md-display/security/advisories/new) rather than opening a public issue.

## Security Model

This application is strictly client-side and renders arbitrary public Markdown repositories:

- Rendered HTML is sanitized with [DOMPurify](https://github.com/cure53/DOMPurify).
- Optional repository `style.css` files are stripped of `@import` and unsafe URL/expression values and scoped to `.md-prose` / `.md-viewer-root`.
- No telemetry, analytics, cookies, or third-party scripts are loaded; all fonts and dependencies are self-hosted.
- If a user enters a GitHub personal access token after hitting the unauthenticated API rate limit, it is stored solely in `sessionStorage` for the active browser tab.
