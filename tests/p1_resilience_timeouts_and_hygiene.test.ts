import fs from 'node:fs';
import path from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { extractJsonFromGeminiText } from '../server/aiJson';
import { retryDynamicImport } from '../src/utils/lazyWithRetry';
import { LazyRouteErrorBoundary } from '../src/components/LazyRouteErrorBoundary';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

describe('P1 Resilience, Network Timeouts, Error Recovery & Code Hygiene', () => {
  it('1. retryDynamicImport pulih dari kegagalan chunk sementara dan melempar error akhir bila seluruh retry habis', async () => {
    let attempts = 0;
    const immediate = await retryDynamicImport(
      async () => {
        attempts += 1;
        return { default: 'ok' };
      },
      { retries: 2, delayMs: 1 },
    );
    expect(immediate).toEqual({ default: 'ok' });
    expect(attempts).toBe(1);

    let flakyAttempts = 0;
    const recovered = await retryDynamicImport(
      async () => {
        flakyAttempts += 1;
        if (flakyAttempts < 3) {
          throw new TypeError('Failed to fetch dynamically imported module');
        }
        return { default: 'recovered' };
      },
      { retries: 2, delayMs: 1 },
    );
    expect(recovered).toEqual({ default: 'recovered' });
    expect(flakyAttempts).toBe(3);

    let exhaustedAttempts = 0;
    await expect(
      retryDynamicImport(
        async () => {
          exhaustedAttempts += 1;
          throw new Error(`chunk-fail-${exhaustedAttempts}`);
        },
        { retries: 2, delayMs: 1 },
      ),
    ).rejects.toThrow('chunk-fail-3');
    expect(exhaustedAttempts).toBe(3);
  });

  it('2. LazyRouteErrorBoundary merender children normal, memetakan pesan chunk error, mereset saat routeKey berubah, dan menampilkan UI pemulihan', () => {
    const html = renderToStaticMarkup(
      createElement(LazyRouteErrorBoundary, {
        routeKey: 'attendance',
        children: createElement('div', { 'data-testid': 'child-ok' }, 'Konten Siap'),
      }),
    );
    expect(html).toContain('Konten Siap');

    const chunkState = LazyRouteErrorBoundary.getDerivedStateFromError(
      new Error('Failed to fetch dynamically imported module: /assets/SettingsScreen.js'),
    );
    expect(chunkState.hasError).toBe(true);
    expect(chunkState.message).toContain('Modul halaman gagal diunduh');

    const genericState = LazyRouteErrorBoundary.getDerivedStateFromError(new Error('Galat komponen'));
    expect(genericState).toEqual({ hasError: true, message: 'Galat komponen' });

    const resetOnRouteChange = LazyRouteErrorBoundary.getDerivedStateFromProps(
      { routeKey: 'settings', children: null },
      { hasError: true, message: 'err', retryKey: 0, prevRouteKey: 'attendance' },
    );
    expect(resetOnRouteChange).toEqual({
      hasError: false,
      message: '',
      prevRouteKey: 'settings',
    });

    const boundary = new LazyRouteErrorBoundary({
      routeKey: 'persuratan',
      onNavigateHome: vi.fn(),
      children: createElement('span', null, 'OK'),
    });
    boundary.state = {
      hasError: true,
      message: 'Modul gagal dimuat sementara.',
      retryKey: 0,
      prevRouteKey: 'persuratan',
    };
    const fallbackHtml = renderToStaticMarkup(boundary.render() as ReactElement);
    expect(fallbackHtml).toContain('role="alert"');
    expect(fallbackHtml).toContain('Coba Muat Lagi');
    expect(fallbackHtml).toContain('Kembali ke Beranda');

    const compactBoundary = new LazyRouteErrorBoundary({
      routeKey: 'overlays',
      compact: true,
      children: null,
    });
    compactBoundary.state = {
      hasError: true,
      message: 'Panel gagal dimuat.',
      retryKey: 0,
      prevRouteKey: 'overlays',
    };
    const compactHtml = renderToStaticMarkup(compactBoundary.render() as ReactElement);
    expect(compactHtml).toContain('Muat Ulang Panel');
  });

  it('3. extractJsonFromGeminiText membersihkan markdown code fence dan prosa pembungkus dengan aman', () => {
    expect(extractJsonFromGeminiText('[{"fullName":"Ahmad"}]')).toEqual([{ fullName: 'Ahmad' }]);

    expect(
      extractJsonFromGeminiText('```json\n[{"fullName":"Siti Aminah","className":"VII-A"}]\n```'),
    ).toEqual([{ fullName: 'Siti Aminah', className: 'VII-A' }]);

    expect(
      extractJsonFromGeminiText('```\n["Tata tertib 1","Tata tertib 2"]\n```'),
    ).toEqual(['Tata tertib 1', 'Tata tertib 2']);

    expect(
      extractJsonFromGeminiText('Berikut hasilnya:\n[{"fullName":"Budi"}]\nSemoga membantu.'),
    ).toEqual([{ fullName: 'Budi' }]);

    expect(() => extractJsonFromGeminiText('bukan json sama sekali')).toThrow(SyntaxError);
  });

  it('4. Timeout jaringan, error cause, write queue Neon, dan kebersihan server.ts & App.tsx terjaga', () => {
    const appSrc = readProjectFile('src/App.tsx');
    expect(appSrc.split('\n').length).toBeLessThan(2500);
    expect(appSrc).toContain('lazyWithRetry');
    expect(appSrc).toContain('<LazyRouteErrorBoundary');
    expect(appSrc).toContain('neonWriteQueueRef');

    const neonSyncSrc = readProjectFile('src/storage/neonSync.ts');
    expect(neonSyncSrc).toContain('NEON_WRITE_TIMEOUT_MS');
    expect((neonSyncSrc.match(/new AbortController\(\)/g) ?? []).length).toBeGreaterThanOrEqual(3);

    const studentsApiSrc = readProjectFile('src/storage/studentsApi.ts');
    expect(studentsApiSrc).toContain('{ cause: err }');

    const aiHelperSrc = readProjectFile('src/components/AiConflictHelper.tsx');
    expect(aiHelperSrc).toContain('askAbortRef');
    expect((aiHelperSrc.match(/new AbortController\(\)/g) ?? []).length).toBeGreaterThanOrEqual(2);

    const serverSrc = readProjectFile('server.ts');
    expect(serverSrc).toContain('extractJsonFromGeminiText');
    expect(serverSrc).not.toMatch(/\bSIGNAL\b/);
  });

  it('5. Seluruh ResizeObserver menunda update state ke requestAnimationFrame dan memiliki cleanup + guard event', () => {
    for (const file of [
      'src/components/ScheduleClassViewport.tsx',
      'src/components/LivePreviewViewport.tsx',
      'src/components/persuratan/DocumentStudio.tsx',
      'src/components/cards/CardStudioCanvas.tsx',
      'src/components/ui/JewelSegmentedControl.tsx',
    ]) {
      const src = readProjectFile(file);
      expect(src).toContain('new ResizeObserver');
      expect(src).toContain('requestAnimationFrame');
      expect(src).toContain('cancelAnimationFrame');
    }

    const mainSrc = readProjectFile('src/main.tsx');
    expect(mainSrc).toContain('ResizeObserver loop completed with undelivered notifications.');
  });

  it('6. Kolom JP/WAKTU terkendali dari overflow ke Senin dan guliran Jadwal bebas hover-rerender & trap vertikal', () => {
    const schedCss = readProjectFile('src/styles/schedule-redesign.css');
    expect(schedCss).toContain('width: 104px;');
    expect(schedCss).toContain('white-space: normal;');
    expect(schedCss).toContain('overflow: hidden;');
    expect(schedCss).toContain('overflow-x: auto;\n  overflow-y: clip;');
    expect(schedCss).toContain('html.lenis-scrolling .master-slot-btn:hover');
    expect(schedCss).toContain('content-visibility: auto;');
    expect(schedCss).not.toContain('repeating-linear-gradient');

    const schedSrc = readProjectFile('src/screens/ScheduleScreen.tsx');
    expect(schedSrc).not.toContain('setHoveredCoordinate');
    expect(schedSrc).not.toContain('<div className="unplaced-bank-dock" data-lenis-prevent>');

    const viewportSrc = readProjectFile('src/components/ScheduleClassViewport.tsx');
    expect(viewportSrc).not.toContain('data-lenis-inline-scroll');
    expect(viewportSrc).toContain('Math.ceil(naturalHeight * scale)');

    const tokensCss = readProjectFile('src/styles/signal-v5-tokens.css');
    expect(tokensCss).toContain(
      'html.lenis [data-lenis-prevent-horizontal]:not([data-lenis-prevent]):not([data-lenis-prevent-vertical])',
    );
    expect(tokensCss).toContain('background: #FFFFFE;');
    expect(tokensCss).toContain('background-size: 100% 420px;');

    const lenisSrc = readProjectFile('src/components/scroll/LenisProvider.tsx');
    expect(lenisSrc).toContain('pendingResizeFrameRef');
    expect(lenisSrc).toContain('isDirectLenisPreventElement');
    expect(lenisSrc).toContain('node.matches(LENIS_PREVENT_SELECTORS)');
    expect(lenisSrc).toContain('autoRaf: true');
    expect(lenisSrc).toContain('content: rootEl');
  });
});

