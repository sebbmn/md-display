import type { FrontmatterData, FrontmatterResult } from '../types';

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
  }
  return trimmed;
}

function parseScalar(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return unquote(trimmed);
  }

  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null' || trimmed === '~') return null;

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(',').map((item) => unquote(item));
  }

  return trimmed;
}

export function parseFrontmatter(raw: string): FrontmatterResult {
  const match = raw.match(FRONTMATTER_RE);
  if (!match) {
    return { data: {}, body: raw };
  }

  const yamlBlock = match[1];
  const body = raw.slice(match[0].length);
  const data: FrontmatterData = {};
  const lines = yamlBlock.split(/\r?\n/);

  let currentArrayKey: string | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    if (currentArrayKey && /^\s*-\s+/.test(line)) {
      const item = unquote(line.replace(/^\s*-\s+/, ''));
      const existing = data[currentArrayKey];
      if (Array.isArray(existing)) {
        existing.push(item);
      }
      continue;
    }

    currentArrayKey = null;

    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;

    const key = line.slice(0, colonIdx).trim();
    if (!/^[A-Za-z0-9_-]+$/.test(key)) continue;

    const rawVal = line.slice(colonIdx + 1).trim();
    if (!rawVal) {
      data[key] = [];
      currentArrayKey = key;
      continue;
    }

    data[key] = parseScalar(rawVal);
  }

  // Normalize known strongly-typed fields
  if (data.title !== undefined) {
    data.title = String(data.title);
  }
  if (data.date !== undefined) {
    data.date = String(data.date);
  }
  if (data.summary !== undefined) {
    data.summary = String(data.summary);
  }
  if (data.order !== undefined) {
    const num = Number(data.order);
    data.order = Number.isFinite(num) ? num : undefined;
  }
  if (data.draft !== undefined) {
    data.draft = data.draft === true || String(data.draft).toLowerCase() === 'true';
  }

  return { data, body };
}
