import { describe, expect, it } from 'vitest';
import { sanitizeAndScopeRepoCss } from '../src/content/customStyle';

describe('sanitizeAndScopeRepoCss', () => {
  it('scopes regular selectors to .md-prose and keeps :root theme overrides scoped to .md-viewer-root', () => {
    const input = `
      :root {
        --accent: #9a3412;
      }
      [data-theme="dark"] {
        --accent: #ea9a76;
      }
      body {
        font-family: Georgia, serif;
      }
      h1, h2 {
        letter-spacing: -0.02em;
      }
      blockquote p {
        font-style: italic;
      }
    `;

    const scoped = sanitizeAndScopeRepoCss(input);
    expect(scoped).toContain('.md-viewer-root { --accent: #9a3412; }');
    expect(scoped).toContain('[data-theme="dark"] .md-viewer-root { --accent: #ea9a76; }');
    expect(scoped).toContain('.md-prose { font-family: Georgia, serif; }');
    expect(scoped).toContain('.md-prose h1, .md-prose h2 { letter-spacing: -0.02em; }');
    expect(scoped).toContain('.md-prose blockquote p { font-style: italic; }');
  });

  it('strips @import and dangerous CSS values while preserving @media blocks', () => {
    const input = `
      @import url("https://evil.example/a.css");
      a {
        background: url("javascript:alert(1)");
        color: crimson;
      }
      @media (max-width: 640px) {
        p { font-size: 0.95rem; }
      }
    `;

    const scoped = sanitizeAndScopeRepoCss(input);
    expect(scoped).not.toContain('@import');
    expect(scoped).not.toContain('javascript:');
    expect(scoped).toContain('.md-prose a { color: crimson; }');
    expect(scoped).toContain('@media (max-width: 640px)');
    expect(scoped).toContain('.md-prose p { font-size: 0.95rem; }');
  });
});
