import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function readFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function fileExists(relPath: string): boolean {
  return fs.existsSync(path.join(ROOT, relPath));
}

describe('P2: Brand Unification (SAKALA), Asset Cleanup & Quality Pipeline', () => {
  it('1. Standardizes user-facing branding to SAKALA across HTML, server, UI, and package description', () => {
    const html = readFile('index.html');
    const pkg = JSON.parse(readFile('package.json')) as {
      description?: string;
      scripts?: Record<string, string>;
    };
    const serverSrc = readFile('server.ts');
    const studioSrc = readFile('src/components/persuratan/DocumentStudio.tsx');
    const errBoundarySrc = readFile('src/components/AppErrorBoundary.tsx');

    expect(html).toContain('SAKALA');
    expect(html).toContain('content="SAKALA"');
    expect(html).not.toMatch(/\bSIGNAL\b/);

    expect(pkg.description).toContain('SAKALA');
    expect(pkg.description).not.toMatch(/\bSIGNAL\b/);

    expect(serverSrc).toContain("app: 'SAKALA'");
    expect(serverSrc).not.toMatch(/\bSIGNAL\b/);

    expect(studioSrc).toContain('aktif dari SAKALA');
    expect(studioSrc).not.toContain('aktif dari SIGNAL');

    expect(errBoundarySrc).toContain('SAKALA');
    expect(errBoundarySrc).not.toMatch(/\bSIGNAL\b/);
  });

  it('2. Removes duplicate public/illustrations and legacy SIGNAL logo assets while keeping required SAKALA & Kop assets', () => {
    expect(fileExists('public/sakala-mark.png')).toBe(true);
    expect(fileExists('public/sakala-mark-light.png')).toBe(true);
    expect(fileExists('public/favicon.svg')).toBe(true);
    expect(fileExists('public/assets/aistudio/336186599-KOP_MTS_TERBARU_82f9023d.png')).toBe(true);

    // Duplicate & legacy SIGNAL files removed
    expect(fileExists('favicon.ico')).toBe(false);
    expect(fileExists('public/signal-logo.png')).toBe(false);
    expect(fileExists('public/signal-logo.svg')).toBe(false);
    expect(fileExists('public/signal-mark.png')).toBe(false);
    expect(fileExists('public/illustrations/signal-campus-detail.svg')).toBe(false);
    expect(fileExists('public/assets/signal-campus-detail.svg')).toBe(false);
  });

  it('3. Replaces oversized JPEG-disguised favicon.ico with valid compact ICO (< 15 KB)', () => {
    const icoPath = path.join(ROOT, 'public/favicon.ico');
    const buf = fs.readFileSync(icoPath);

    expect(buf.length).toBeGreaterThan(100);
    expect(buf.length).toBeLessThan(15_000);
    // Standard ICO header: reserved=0 (2 bytes), type=1 (2 bytes)
    expect(buf.readUInt16LE(0)).toBe(0);
    expect(buf.readUInt16LE(2)).toBe(1);
    expect(buf.readUInt16LE(4)).toBeGreaterThanOrEqual(2);
  });

  it('4. Configures ESLint pipeline with react-hooks & jsx-a11y and integrates into npm run lint', () => {
    const pkg = JSON.parse(readFile('package.json')) as {
      scripts?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    expect(fileExists('eslint.config.mjs')).toBe(true);
    const eslintCfg = readFile('eslint.config.mjs');

    expect(eslintCfg).toContain('react-hooks/rules-of-hooks');
    expect(eslintCfg).toContain('jsx-a11y');
    expect(eslintCfg).toContain('typescript-eslint');
    expect(pkg.scripts?.lint).toContain('tsc -b');
    expect(pkg.scripts?.lint).toContain('eslint');
    expect(pkg.devDependencies?.eslint).toBeTruthy();
  });
});
