// @vitest-environment node
/**
 * Guards the production config in vercel.json:
 *  - the Content-Security-Policy allows the inline theme script in index.html by its hash;
 *    if someone edits that script, this test fails until the hash is updated.
 *  - /api is proxied to the backend (same-origin cookie) and every other path serves the SPA.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd(); // tests run from the frontend/ folder
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
const csp = vercel.headers[0].headers.find((h) => h.key === 'Content-Security-Policy').value;

describe('vercel.json', () => {
  it('CSP contains the hash of every inline script in index.html', () => {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(inline.length).toBeGreaterThan(0);
    for (const code of inline) {
      const hash = createHash('sha256').update(code).digest('base64');
      expect(csp, `update vercel.json CSP with 'sha256-${hash}'`).toContain(`'sha256-${hash}'`);
    }
  });

  it('CSP blocks framing, plugins and third-party connections', () => {
    for (const rule of ["frame-ancestors 'none'", "object-src 'none'", "connect-src 'self'", "default-src 'self'"]) {
      expect(csp).toContain(rule);
    }
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });

  it('proxies /api to the backend first, then falls back to the SPA', () => {
    expect(vercel.rewrites[0].source).toBe('/api/:path*');
    expect(vercel.rewrites[0].destination).toMatch(/^https:\/\/.+\/api\/:path\*$/);
    expect(vercel.rewrites.at(-1)).toEqual({ source: '/(.*)', destination: '/index.html' });
  });
});
