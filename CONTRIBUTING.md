# Contributing

Contributions are welcome—keep changes small, sober, and aligned with the project's convention-over-configuration philosophy.

## Setup

Requires Node.js `>=20`.

```bash
npm install
npm run dev
```

Preview local fixtures at `/?repo=local` (`demo-blog`) and `/?repo=local/bare-repo`, or point at any directory with `LOCAL_CONTENT_DIR=/path/to/dir npm run dev`.

## Workflow

1. Create a short-lived branch from `main` (e.g. `feat/short-name`, `fix/short-name`, `chore/short-name`).
2. Keep commits focused and use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`).
3. Run all checks before opening a pull request:
   ```bash
   npm run check
   ```
4. Open a pull request against `main`.

## Toolchain Note

We plan to adopt **Vite+** as the unified toolchain for linting, formatting, building, and testing (avoiding adding separate ESLint/Prettier/Biome packages in the meantime).
