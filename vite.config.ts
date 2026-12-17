import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const MIME_TYPES: Record<string, string> = {
  '.md': 'text/markdown; charset=utf-8',
  '.markdown': 'text/markdown; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function walkFiles(rootDir: string, currentDir = rootDir, depth = 0): string[] {
  if (depth > 4) return [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const results: string[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') {
      continue;
    }
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(rootDir, fullPath, depth + 1));
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, fullPath).split(path.sep).join('/');
      results.push(rel);
    }
  }
  return results.sort();
}

function createLocalFixturesMiddleware(projectRoot: string) {
  const fixturesRoot = path.resolve(projectRoot, 'fixtures');
  const customContentDir = process.env.LOCAL_CONTENT_DIR
    ? path.resolve(process.env.LOCAL_CONTENT_DIR)
    : null;

  function listAvailableFixtures(): Array<{ id: string; label: string }> {
    const list: Array<{ id: string; label: string }> = [];
    if (customContentDir && fs.existsSync(customContentDir)) {
      list.push({ id: 'local', label: `Local (${path.basename(customContentDir)})` });
    }
    if (fs.existsSync(fixturesRoot)) {
      for (const entry of fs.readdirSync(fixturesRoot, { withFileTypes: true })) {
        if (entry.isDirectory() && !entry.name.startsWith('.')) {
          list.push({ id: `local/${entry.name}`, label: entry.name });
        }
      }
    }
    return list;
  }

  function resolveFixtureDir(fixtureKey: string): { dir: string; name: string } | null {
    if (fixtureKey === 'default') {
      if (customContentDir && fs.existsSync(customContentDir)) {
        return { dir: customContentDir, name: path.basename(customContentDir) };
      }
      const demoDir = path.join(fixturesRoot, 'demo-blog');
      if (fs.existsSync(demoDir)) {
        return { dir: demoDir, name: 'demo-blog' };
      }
      return null;
    }

    if (!/^[a-zA-Z0-9._-]+$/.test(fixtureKey)) {
      return null;
    }
    const candidate = path.resolve(fixturesRoot, fixtureKey);
    if (!candidate.startsWith(fixturesRoot + path.sep) || !fs.existsSync(candidate)) {
      return null;
    }
    return { dir: candidate, name: fixtureKey };
  }

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url ?? '';
    const pathname = decodeURIComponent(rawUrl.split('?')[0]);

    if (!pathname.startsWith('/__local/')) {
      next();
      return;
    }

    if (pathname === '/__local/fixtures.json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ fixtures: listAvailableFixtures() }));
      return;
    }

    const rest = pathname.slice('/__local/'.length);
    const slashIdx = rest.indexOf('/');
    if (slashIdx === -1) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }

    const fixtureKey = rest.slice(0, slashIdx);
    const fileRel = rest.slice(slashIdx + 1);
    const resolved = resolveFixtureDir(fixtureKey);
    if (!resolved) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: `Local fixture "${fixtureKey}" not found.` }));
      return;
    }

    if (fileRel === 'manifest.json') {
      const files = walkFiles(resolved.dir);
      const fileShas: Record<string, string> = {};
      for (const rel of files) {
        try {
          const st = fs.statSync(path.join(resolved.dir, rel));
          fileShas[rel] = `local:${resolved.name}:${rel}:${Math.floor(st.mtimeMs)}:${st.size}`;
        } catch {
          // ignore
        }
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          name: resolved.name,
          description: `Local directory: ${resolved.name}`,
          files,
          fileShas,
        }),
      );
      return;
    }

    const targetPath = path.resolve(resolved.dir, fileRel);
    if (
      !targetPath.startsWith(resolved.dir + path.sep) ||
      !fs.existsSync(targetPath) ||
      !fs.statSync(targetPath).isFile()
    ) {
      res.statusCode = 404;
      res.end('File not found');
      return;
    }

    const ext = path.extname(targetPath).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(targetPath).pipe(res);
  };
}

function localFixturesPlugin(): Plugin {
  return {
    name: 'local-fixtures-plugin',
    configureServer(server) {
      server.middlewares.use(createLocalFixturesMiddleware(server.config.root));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createLocalFixturesMiddleware(server.config.root));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [localFixturesPlugin()],
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});
