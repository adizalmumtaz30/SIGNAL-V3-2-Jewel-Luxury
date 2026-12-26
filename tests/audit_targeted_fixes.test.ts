import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardStudioCanvas } from '../src/components/cards/CardStudioCanvas';
import { normalizeLetterSpacingCss, SmartAutoText } from '../src/components/cards/SmartAutoText';
import { createDemoState } from '../src/domain/seed';
import { getPresetElementsForTemplate } from '../src/domain/cards/templates';
import { resolveInstitutionProfileFromSettings } from '../src/utils/cardPdfExport';
import { fetchStudentsFromNeon } from '../src/storage/studentsApi';

describe('Audit Stage 2/3 Targeted Fixes Regression Suite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes numeric and string letterSpacing consistently to em units in SmartAutoText', () => {
    expect(normalizeLetterSpacingCss(undefined)).toBe('normal');
    expect(normalizeLetterSpacingCss('')).toBe('normal');
    expect(normalizeLetterSpacingCss(0.08)).toBe('0.08em');
    expect(normalizeLetterSpacingCss('0.12')).toBe('0.12em');
    expect(normalizeLetterSpacingCss('1.5px')).toBe('1.5px');

    const html = renderToStaticMarkup(
      createElement(SmartAutoText, {
        text: 'Baris Pertama\nBaris Kedua',
        width: 280,
        height: 80,
        style: {
          fontSize: 22,
          letterSpacing: '0.06',
          maxLines: 2,
        },
      })
    );
    expect(html).toContain('letter-spacing:0.06em');
    expect(html).toContain('white-space:pre-line');
  });

  it('renders keyboard-accessible role="button", tabIndex=0, and aria-label on CardStudioCanvas resize & rotation handles', () => {
    const state = createDemoState();
    const preset = getPresetElementsForTemplate('uploaded-landscape-navy-green', 'landscape');
    const selectedEl = preset.frontElements.find((el) => !el.locked) ?? preset.frontElements[0]!;
    const institutionProfile = resolveInstitutionProfileFromSettings(
      state.settings,
      null,
      'Madrasah Tsanawiyah'
    );

    const html = renderToStaticMarkup(
      createElement(CardStudioCanvas, {
        elements: preset.frontElements,
        side: 'front',
        interactive: true,
        selectedElementId: selectedEl.id,
        context: {
          recipient: {
            id: 'stu-test',
            cardKind: 'student',
            fullName: 'Ahmad Fauzi',
            primaryIdLabel: 'NISN',
            primaryIdValue: '0091234567',
            secondaryLabel: 'Kelas',
            secondaryValue: 'VII-A',
            badgeText: 'Kelas VII-A',
            metaLine: 'Semarang, 12 Mei 2012',
            photoDataUrl: '',
            qrPayload: '0091234567',
          },
          customization: {
            cardKind: 'student',
            roleCategory: 'pelajar',
            templateId: 'uploaded-landscape-navy-green',
            orientation: 'landscape',
            sizePreset: 'cr80',
            paletteId: 'emerald-gold',
            cardTitle: 'KARTU PELAJAR',
            eventSubtitle: 'MTs Nusantara',
            validUntil: 'Juni 2027',
            issuePlaceDate: 'Semarang, 2026',
            showSignature: true,
            showQrCode: true,
            showBackSide: true,
            backHeading: 'KETENTUAN',
            backRules: ['Jaga kartu dengan baik.'],
            returnNote: 'Kembalikan ke TU.',
          },
          institutionProfile,
          academicYear: '2026/2027',
        },
      })
    );

    expect(html).toContain('class="s5-canvas-handle"');
    expect(html).toContain('class="s5-canvas-handle is-rotate"');
    expect(html).toContain('role="button"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('Ubah ukuran NW elemen');
    expect(html).toContain('Putar elemen');
  });

  it('handles non-JSON error responses cleanly in studentsApi without crashing on res.json()', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('<html>Bad Gateway</html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        })
      )
    );

    await expect(fetchStudentsFromNeon()).rejects.toThrow('Gagal memuat data siswa (502).');
  });

  it('verifies Neon bulk queries use batched UNNEST without per-row N+1 loops and preserve photo_crop', () => {
    const neonSrc = fs.readFileSync(path.resolve(process.cwd(), 'server/neonDb.ts'), 'utf8');
    expect(neonSrc).toContain('FROM UNNEST(');
    expect(neonSrc).toContain('photo_crop = COALESCE(sakala_students.photo_crop, EXCLUDED.photo_crop)');
    expect(neonSrc).toContain('UPDATE sakala_students AS s');
  });

  it('enforces a11y, focus-return, and reduced-motion safeguards across edited UI modules', () => {
    const valSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/screens/ValidationScreen.tsx'),
      'utf8'
    );
    expect(valSrc).not.toContain('tabIndex={-1}\n                      aria-hidden="true"');

    const cardsSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/cards/SchoolCardsScreen.tsx'),
      'utf8'
    );
    expect(cardsSrc).toContain('aria-controls="s5-studio-tabpanel"');
    expect(cardsSrc).toContain('id="s5-studio-tabpanel"');
    expect(cardsSrc).toContain('clearTimeout(cropDebounceRef.current)');

    const studioSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/persuratan/DocumentStudio.tsx'),
      'utf8'
    );
    expect(studioSrc).toContain('canvasMaxBtnRef');
    expect(studioSrc).toContain("window.matchMedia?.('(prefers-reduced-motion: reduce)').matches");

    const previewSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/LivePreviewViewport.tsx'),
      'utf8'
    );
    expect(previewSrc).toContain("window.matchMedia?.('(prefers-reduced-motion: reduce)').matches");

    const cardsCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/styles/sakala-cards.css'),
      'utf8'
    );
    expect(cardsCss).toContain('.s5-canvas-handle:focus-visible');
    expect(cardsCss).toContain('.s5-studio-tab-btn:focus-visible');

    const scheduleCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/styles/schedule-redesign.css'),
      'utf8'
    );
    expect(scheduleCss).toContain('.master-filter-chip,');
    expect(scheduleCss).toContain('.prestige-workload-cell,');
    expect(scheduleCss).toContain('table-layout: fixed;');

    const v5Css = fs.readFileSync(
      path.resolve(process.cwd(), 'src/styles/signal-v5-tokens.css'),
      'utf8'
    );
    expect(v5Css).toContain('.candidate-table-wrap');
    expect(v5Css).toContain('@media (max-width: 640px)');
    expect(v5Css).toContain('overscroll-behavior-x: contain;');

    const corrCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/persuratan/CorrespondenceCenter.css'),
      'utf8'
    );
    expect(corrCss).toContain('@media (max-width: 640px)');
    expect(corrCss).toContain('overscroll-behavior-x: contain;');
  });

  it('batches 600 student upserts into 6 UNNEST SQL queries, deduplicates IDs, and records bulk timing metrics', async () => {
    const prevUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgres://user:pass@localhost:5432/sakala_test';
    vi.resetModules();

    const batchSizes: number[] = [];
    const sqlMock = vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const joined = strings.join(' ');
      if (joined.includes('INSERT INTO sakala_students')) {
        const ids = values[0] as string[];
        batchSizes.push(ids.length);
        return ids.map((id, i) => ({
          id,
          nis: `2026${i}`,
          nisn: `0123${i}`,
          full_name: `Siswa ${id}`,
          class_id: 'c-7a',
          class_name: '7A',
          gender: 'L',
          birth_place: 'Depok',
          birth_date: '2013-01-01',
          guardian_name: 'Wali',
          guardian_phone: '0812',
          address_short: 'Depok',
          photo_data_url: '',
          photo_crop: { zoom: 1, posX: 50, posY: 20 },
          status: 'active',
          academic_year: '2026/2027',
        }));
      }
      return [];
    });

    vi.doMock('@neondatabase/serverless', () => ({
      neon: () => sqlMock,
    }));

    try {
      const { bulkUpsertStudentsWithMetricsInNeon } = await import('../server/neonDb');
      // 600 rows including 2 duplicate IDs -> 598 unique rows -> 6 batches (100x5 + 98)
      const payload = Array.from({ length: 600 }, (_, idx) => ({
        id: idx >= 598 ? `stu-${idx - 598}` : `stu-${idx}`,
        fullName: `Santri Ke-${idx}`,
        className: '7A',
        gender: idx % 2 === 0 ? 'L' : 'P',
      }));

      const { students, metrics } = await bulkUpsertStudentsWithMetricsInNeon(payload);
      expect(batchSizes).toEqual([100, 100, 100, 100, 100, 98]);
      expect(students).toHaveLength(598);
      expect(metrics.operation).toBe('students_bulk_upsert');
      expect(metrics.batchCount).toBe(6);
      expect(metrics.inputCount).toBe(600);
      expect(metrics.uniqueCount).toBe(598);
      expect(metrics.processedCount).toBe(598);
      expect(metrics.durationMs).toBeGreaterThanOrEqual(0);
    } finally {
      vi.doUnmock('@neondatabase/serverless');
      if (prevUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = prevUrl;
      }
    }
  });

  it('batches 150 bulk photo updates into 3 UNNEST queries, rejects unsafe URLs, and warns on slow Neon queries without PII', async () => {
    const prevUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgres://user:pass@localhost:5432/sakala_test';
    vi.resetModules();

    const photoBatchSizes: number[] = [];
    const sqlMock = vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const joined = strings.join(' ');
      if (joined.includes('UPDATE sakala_students AS s')) {
        const ids = values[0] as string[];
        photoBatchSizes.push(ids.length);
        return ids.map((id) => ({ id }));
      }
      return [];
    });

    vi.doMock('@neondatabase/serverless', () => ({
      neon: () => sqlMock,
    }));

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let perfSpy: ReturnType<typeof vi.spyOn> | null = null;

    try {
      const { bulkUpdateStudentPhotosWithMetricsInNeon } = await import('../server/neonDb');
      await expect(
        bulkUpdateStudentPhotosWithMetricsInNeon([
          { id: 'stu-bad', photoDataUrl: 'javascript:alert(1)' },
        ])
      ).rejects.toThrow(/Format foto/);
      expect(photoBatchSizes).toEqual([]);

      let nowCall = 0;
      perfSpy = vi.spyOn(performance, 'now').mockImplementation(() => {
        nowCall += 1;
        return nowCall === 1 ? 100 : 1050; // 950ms > 800ms slow query threshold
      });

      const updates = Array.from({ length: 150 }, (_, idx) => ({
        id: `stu-${idx}`,
        photoDataUrl:
          'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
      }));

      const { updated, metrics } = await bulkUpdateStudentPhotosWithMetricsInNeon(updates);
      expect(photoBatchSizes).toEqual([50, 50, 50]);
      expect(updated).toBe(150);
      expect(metrics.batchCount).toBe(3);
      expect(metrics.uniqueCount).toBe(150);
      expect(metrics.slowQuery).toBe(true);
      expect(metrics.durationMs).toBe(950);
      expect(warnSpy).toHaveBeenCalledTimes(1);
      const warnMsg = String(warnSpy.mock.calls[0]?.[0] ?? '');
      expect(warnMsg).toContain('[Neon Bulk Slow Query]');
      expect(warnMsg).toContain('students_photos_bulk_update');
      expect(warnMsg).not.toContain('data:image/webp');
    } finally {
      perfSpy?.mockRestore();
      warnSpy.mockRestore();
      vi.doUnmock('@neondatabase/serverless');
      if (prevUrl === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = prevUrl;
      }
    }
  });
});
