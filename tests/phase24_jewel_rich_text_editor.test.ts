import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { createDemoState } from '../src/domain/seed';
import { SYSTEM_DOCUMENT_TEMPLATES } from '../src/domain/persuratan/templates/registry';
import { saveIntakeDraftToState } from '../src/domain/persuratan/intake/draftEngine';
import { validateTipTapContent } from '../src/domain/persuratan/studio/contentValidation';
import {
  ExtendedTable,
  ExtendedTableCell,
  ExtendedTableHeader,
  ExtendedTableRow,
} from '../src/domain/persuratan/studio/extensions';
import {
  createJewelRichTextExtensions,
  JewelEditorStatusBar,
  JewelRichTextEditor,
  JewelRichTextToolbar,
} from '../src/components/persuratan/JewelRichTextEditor';
import { DocumentStudio } from '../src/components/persuratan/DocumentStudio';
import {
  applyIndonesianLintFix,
  findIndonesianLintIssuesInText,
} from '../src/components/persuratan/extensions/indonesianLinter';
import {
  buildEventScheduleBlockNodes,
  buildKonsideransSkNodes,
  buildLetterNumberAssistantPreview,
  buildSmartVariableCatalog,
  buildTeacherWorkloadTableNodes,
  buildTembusanYthNodes,
  cleanPastedOfficialHtml,
  computePageFitTelemetry,
  computeTableAutoTotalRow,
  containsRecipientVariables,
  exportOfficialLetterToDocxBytes,
  generateVerificationQrSvg,
  hydrateMentionNodesInContent,
  normalizeStudioContentForPersistence,
  resolveSmartVariablesInContent,
} from '../src/components/persuratan/persuratanStudioTools';
import type { TipTapJSONContent } from '../src/domain/persuratan/types';

describe('Phase 24 — JewelRichTextEditor & DocumentStudio MIT Tiptap Stage 1–4', () => {
  it('1. Registers only MIT open-source Tiptap & document packages with zero paid dependencies and deduplicates Table extensions', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'),
    ) as { dependencies?: Record<string, string> };

    const requiredDeps = [
      '@tiptap/react',
      '@tiptap/pm',
      '@tiptap/starter-kit',
      '@tiptap/extension-underline',
      '@tiptap/extension-text-align',
      '@tiptap/extension-table',
      '@tiptap/extension-table-row',
      '@tiptap/extension-table-cell',
      '@tiptap/extension-table-header',
      '@tiptap/extension-mention',
      '@tiptap/extension-character-count',
      'mammoth',
      'docx',
      'qrcode',
    ];
    for (const dep of requiredDeps) {
      expect(pkg.dependencies?.[dep]).toBeTruthy();
    }

    const depNames = Object.keys(pkg.dependencies ?? {});
    expect(depNames.some((n) => n.includes('tiptap-pro') || n.includes('tiptap/cloud'))).toBe(false);

    const standaloneExts = createJewelRichTextExtensions();
    const names = standaloneExts.map((e) => e.name);
    expect(names).toContain('underline');
    expect(names).toContain('textAlign');
    expect(names).toContain('table');
    expect(names).toContain('mention');
    expect(names).toContain('characterCount');
    expect(names).toContain('indonesianLinter');

    const studioExts = createJewelRichTextExtensions({
      extraExtensions: [ExtendedTable, ExtendedTableRow, ExtendedTableHeader, ExtendedTableCell],
    });
    expect(studioExts.filter((e) => e.name === 'table')).toHaveLength(1);
    expect(studioExts.filter((e) => e.name === 'tableRow')).toHaveLength(1);
  });

  it('2. Renders Minimalist Jewel Luxury Toolbar & Status Bar with aria-pressed states and tabular-nums', () => {
    const toolbarHtml = renderToStaticMarkup(
      React.createElement(JewelRichTextToolbar, {
        editor: null,
        ariaLabel: 'Toolbar Uji Jewel',
        isZenMode: false,
        onToggleZenMode: () => {},
      }),
    );

    expect(toolbarHtml).toContain('role="toolbar"');
    expect(toolbarHtml).toContain('Urungkan (Undo)');
    expect(toolbarHtml).toContain('Ulangi (Redo)');
    expect(toolbarHtml).toContain('Tebal (Bold)');
    expect(toolbarHtml).toContain('Miring (Italic)');
    expect(toolbarHtml).toContain('Garis Bawah (Underline)');
    expect(toolbarHtml).toContain('Daftar Poin (Bullet List)');
    expect(toolbarHtml).toContain('Daftar Bernomor (Ordered List)');
    expect(toolbarHtml).toContain('Rata Kiri');
    expect(toolbarHtml).toContain('Rata Tengah');
    expect(toolbarHtml).toContain('Rata Kanan');
    expect(toolbarHtml).toContain('Rata Kiri-Kanan (Justify)');
    expect(toolbarHtml).toContain('Mode Zen');
    expect(toolbarHtml).toContain('aria-pressed="false"');

    const fitShort = computePageFitTelemetry({
      content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Surat singkat madrasah.' }] }] },
      pageSettings: {
        paperSize: 'a4',
        orientation: 'portrait',
        marginsMm: { top: 20, right: 20, bottom: 20, left: 25 },
      },
    });
    expect(fitShort.fitStatusLabel).toContain('Muat 1 Halaman');

    const longPara = Array.from({ length: 420 }, (_, i) => `kata${i}`).join(' ');
    const fitLong = computePageFitTelemetry({
      content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: longPara }] }] },
      pageSettings: {
        paperSize: 'a4',
        orientation: 'portrait',
        marginsMm: { top: 20, right: 20, bottom: 20, left: 25 },
      },
    });
    expect(fitLong.estimatedPages).toBeGreaterThanOrEqual(2);
    expect(fitLong.fitStatusLabel).toContain('Berpotensi');

    const statusHtml = renderToStaticMarkup(
      React.createElement(JewelEditorStatusBar, {
        editor: null,
        docJson: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Assalamualaikum wr wb' }] }] },
        pageSettings: {
          paperSize: 'a4',
          orientation: 'portrait',
          marginsMm: { top: 20, right: 20, bottom: 20, left: 25 },
        },
        lintIssues: [],
      }),
    );
    expect(statusHtml).toContain('tabular-nums');
    expect(statusHtml).toContain('kata');
    expect(statusHtml).toContain('Muat 1 Halaman');
  });

  it('3. Cleans messy Word/WhatsApp HTML via cleanPastedOfficialHtml while preserving formatting and tables', () => {
    const dirtyWordHtml = `
      <p class="MsoNormal" style="font-family: Calibri, sans-serif; background: yellow; margin-left: 72pt; line-height: 200%">
        <span style="font-size: 16pt; color: rgb(255, 0, 0);"><strong>Pengumuman Resmi</strong> &amp; <em>Jadwal</em></span>
      </p>
      <table style="background-color: #eee; border: 3px solid red;"><tr><td style="font-family: Arial;">Data 1</td></tr></table>
    `;
    const cleaned = cleanPastedOfficialHtml(dirtyWordHtml);
    expect(cleaned).toContain('<strong>Pengumuman Resmi</strong>');
    expect(cleaned).toContain('<em>Jadwal</em>');
    expect(cleaned).toContain('<table>');
    expect(cleaned).not.toContain('Calibri');
    expect(cleaned).not.toContain('MsoNormal');
    expect(cleaned).not.toContain('background');
    expect(cleaned).not.toContain('72pt');
  });

  it('4. Hydrates @mention chips, normalizes back to schema-safe {{key}} persistence, and runs batch Mail-Merge per teacher', () => {
    const demo = createDemoState();
    const catalog = buildSmartVariableCatalog(demo);
    expect(catalog.some((v) => v.label === '{{nama_kepala_madrasah}}')).toBe(true);
    expect(catalog.some((v) => v.label === '{{nama_guru}}')).toBe(true);

    const rawDoc: TipTapJSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Kepala {{nama_madrasah}} menugaskan {{nama_guru}} (NIP {{nip}}) pada TA {{tahun_ajaran}}.' },
          ],
        },
      ],
    };

    const hydrated = hydrateMentionNodesInContent(rawDoc);
    const mentionNodes = (hydrated.content[0]?.content ?? []).filter((n) => n.type === 'mention');
    expect(mentionNodes.length).toBe(4);
    expect(containsRecipientVariables(hydrated)).toBe(true);

    const normalized = normalizeStudioContentForPersistence(hydrated);
    const check = validateTipTapContent(normalized);
    expect(check.valid).toBe(true);

    const teacher2 = demo.teachers[1] ?? demo.teachers[0];
    const mergedForTeacher2 = resolveSmartVariablesInContent(hydrated, demo, teacher2);
    const mergedText = (mergedForTeacher2.content[0]?.content ?? [])
      .map((n) => n.text ?? '')
      .join('');
    expect(mergedText).toContain(teacher2.name);
    expect(mergedText).toContain(demo.settings.schoolName);
    expect(mergedText).not.toContain('{{nama_guru}}');
  });

  it('5. Detects non-standard Indonesian administrative words and word double-spaces cleanly', () => {
    const sample = 'Mohon ijin melaksanakan aktifitas praktek  di madrasah, silahkan hadir :   Tepat waktu.';
    const issues = findIndonesianLintIssuesInText(sample);
    const words = issues.map((i) => i.found.toLowerCase());
    expect(words).toContain('ijin');
    expect(words).toContain('aktifitas');
    expect(words).toContain('praktek');
    expect(words).toContain('silahkan');
    expect(issues.some((i) => i.kind === 'spacing')).toBe(true);

    expect(typeof applyIndonesianLintFix).toBe('function');
    const firstSpelling = issues.find((i) => i.kind === 'spelling')!;
    const fixedSample =
      sample.slice(0, firstSpelling.startOffset) +
      firstSpelling.suggestion +
      sample.slice(firstSpelling.endOffset);
    expect(fixedSample.toLowerCase()).toContain(firstSpelling.suggestion.toLowerCase());
  });

  it('6. Builds schema-valid Teacher Workload Table, Konsiderans SK, Event Schedule, Tembusan, and Table Auto-Total Row', () => {
    const demo = createDemoState();
    const workload = buildTeacherWorkloadTableNodes(demo);
    expect(workload.teacherCount).toBeGreaterThan(0);

    const konsiderans = buildKonsideransSkNodes({
      schoolName: demo.settings.schoolName,
      academicYear: demo.settings.academicYear,
      semester: demo.settings.semester,
    });
    const jadwal = buildEventScheduleBlockNodes({ dateText: 'Senin, 7 Desember 2026', location: 'Aula' });
    const tembusan = buildTembusanYthNodes();

    const combinedDoc: TipTapJSONContent = {
      type: 'doc',
      content: [...konsiderans, ...jadwal, ...workload.nodes, ...tembusan],
    };
    const validResult = validateTipTapContent(combinedDoc);
    expect(validResult.valid).toBe(true);

    const total = computeTableAutoTotalRow([
      ['No', 'Nama Guru', 'Beban JP', 'Honor'],
      ['1', 'Ustadz Ahmad', '18 JP', '150.000'],
      ['2', 'Ustadzah Siti', '12 JP', '200.000'],
    ]);
    expect(total).not.toBeNull();
    expect(total!.dataRowCount).toBe(2);
    expect(total!.rowCells[1]).toBe('Jumlah (2 data)');
    expect(total!.rowCells[2]).toBe('30 JP');
    expect(total!.rowCells[3]).toBe('350000');
  });

  it('7. Generates Verification QR SVG, Letter Number Roman Assistant, and valid .docx OOXML bytes', async () => {
    const demo = createDemoState();
    const svg = await generateVerificationQrSvg({
      nomorSurat: '012/MTs.DA/XII/2026',
      tanggal: '2026-12-03',
      perihal: 'Undangan Rapat Kerja',
      nipPenandatangan: '198001012005011002',
      namaPenandatangan: demo.settings.headmasterName || 'Kepala Madrasah',
      madrasah: demo.settings.schoolName,
    });
    expect(svg).toContain('<svg');

    const numAssist = buildLetterNumberAssistantPreview({
      state: demo,
      kind: 'SK',
      documentDate: '2026-12-03',
      classificationCode: 'SK',
    });
    expect(numAssist.romanMonth).toBe('XII');
    expect(numAssist.year).toBe('2026');
    expect(numAssist.suggestedNumber).toContain('XII');

    const docxBytes = await exportOfficialLetterToDocxBytes({
      state: demo,
      title: 'Surat Undangan Uji',
      documentNumber: numAssist.suggestedNumber,
      documentDate: '2026-12-03',
      includeKopSurat: true,
      content: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Kepala {{nama_madrasah}} mengundang {{nama_guru}}.' }] },
        ],
      },
      pageSettings: {
        paperSize: 'a4',
        orientation: 'portrait',
        marginsMm: { top: 20, right: 20, bottom: 20, left: 25 },
      },
    });
    // PK zip magic header for valid .docx archive
    expect(docxBytes.byteLength).toBeGreaterThan(1500);
    expect(docxBytes[0]).toBe(0x50);
    expect(docxBytes[1]).toBe(0x4b);
  });

  it('8. Renders DocumentStudio SSR with Stage 1–4 controls while preserving Kop, Form Terstruktur, single Sahkan & Terbitkan, and hidden table bar', () => {
    const demo = createDemoState();
    const tpl01 = SYSTEM_DOCUMENT_TEMPLATES.find((t) => t.id === 'SYS-TPL-01')!;
    const saved = saveIntakeDraftToState(
      demo,
      tpl01,
      {
        peserta: [demo.teachers[0].id],
        nama_kegiatan: 'Rapat Koordinasi Semester',
        penyelenggara: 'MTs Daruttafsir Al-Husaini',
        tanggal_mulai: '2026-12-05',
        tanggal_selesai: '2026-12-05',
        lokasi: 'Aula Utama',
        documentDate: '2026-11-25',
      },
      { timestamp: '2026-11-25T08:00:00Z' },
    );

    const studioHtml = renderToStaticMarkup(
      React.createElement(DocumentStudio, {
        state: saved.state,
        draft: saved.draft,
        onPersistStudioState: () => {},
        onBackToIntake: () => {},
        onBackToCenter: () => {},
        onOpenPreview: () => {},
      }),
    );

    expect(studioHtml).toContain('data-jewel-rte="true"');
    expect(studioHtml).toContain('jewel-rte-toolbar');
    expect(studioHtml).toContain('jewel-rte-statusbar');
    expect(studioHtml).toContain('s04-paper-kop-banner');
    expect(studioHtml).toContain('Form Terstruktur');
    expect(studioHtml).toContain('Variabel');
    expect(studioHtml).toContain('Impor .docx');
    expect(studioHtml).toContain('Unduh .docx');
    expect(studioHtml).toContain('s04-section-nav-strip');
    expect(studioHtml).toContain('Asisten Nomor Surat &amp; Romawi');
    expect(studioHtml).toContain('Sertakan QR Verifikasi');
    expect(studioHtml).not.toContain('s04-contextual-table-bar');
    expect((studioHtml.match(/Sahkan &amp; Terbitkan/g) ?? []).length).toBe(1);
  });
});
