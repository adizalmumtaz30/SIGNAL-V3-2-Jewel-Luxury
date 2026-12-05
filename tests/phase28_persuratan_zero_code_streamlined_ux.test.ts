import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createDemoState } from '../src/domain/seed';
import { SYSTEM_DOCUMENT_TEMPLATES } from '../src/domain/persuratan/templates/registry';
import {
  saveIntakeDraftToState,
  saveStudioDraftToState,
} from '../src/domain/persuratan/intake/draftEngine';
import { buildInitialStudioContentFromDraft } from '../src/domain/persuratan/studio/contentGenerator';
import { computeNextSequentialNumber } from '../src/domain/persuratan/finalization/numberingEngine';
import { finalizeDocumentTransaction } from '../src/domain/persuratan/finalization/finalizeEngine';
import { TemplateGallery } from '../src/components/persuratan/TemplateGallery';
import { DocumentIntakeForm } from '../src/components/persuratan/DocumentIntakeForm';
import { DocumentStudio } from '../src/components/persuratan/DocumentStudio';
import { DocumentPreviewFinalize } from '../src/components/persuratan/DocumentPreviewFinalize';
import { DocumentArchiveDetail } from '../src/components/persuratan/DocumentArchiveDetail';
import { CorrespondenceCenter } from '../src/components/persuratan/CorrespondenceCenter';
import {
  hydrateMentionNodesInContent,
  normalizeStudioContentForPersistence,
  splitTextWithHumanTokens,
} from '../src/components/persuratan/persuratanStudioTools';
import type { TipTapJSONContent } from '../src/domain/persuratan/types';

describe('Phase 28 — Zero-Code Preview & Unified Low-Click Persuratan UX', () => {
  it('1. TemplateGallery resolves all template previews cleanly without {{tokens}}, code tags, or technical jargon', () => {
    const state = createDemoState();

    for (const tpl of SYSTEM_DOCUMENT_TEMPLATES.slice(0, 12)) {
      const html = renderToStaticMarkup(
        React.createElement(TemplateGallery, {
          state,
          onUseTemplate: () => {},
          onBackToCenter: () => {},
        }),
      );
      expect(html).not.toContain('{{');
      expect(html).not.toContain('}}');
      expect(html).not.toContain('<code');
      expect(html).not.toContain('s02-paper-token');
      expect(html).not.toContain('Nomor otomatis saat disahkan');
      expect(html).not.toContain('s5-telemetry-pills');
      expect(tpl.id).toBeTruthy();
    }

    const previewSamplesCheck = splitTextWithHumanTokens(
      'Nomor: {{NOMOR_SURAT}} · Kepala {{NAMA_MADRASAH}} · {{NAMA_KEPALA}} · NIP {{NIP_KEPALA}} · Kelas {{KELAS}}',
      {
        state,
        templateKind: 'SURAT_TUGAS',
        documentDate: '2026-12-05',
        includePreviewSamples: true,
      },
    );
    const renderedJoined = previewSamplesCheck.map((s) => s.text).join('');
    expect(renderedJoined).not.toContain('{{');
    expect(renderedJoined).not.toContain('}}');
    expect(renderedJoined).toContain(state.settings.schoolName);
  });

  it('2. DocumentIntakeForm displays Pratinjau Surat Live alongside collapsible Sumber Data Sistem in one unified panel', () => {
    const state = createDemoState();
    const tpl01 = SYSTEM_DOCUMENT_TEMPLATES.find((t) => t.id === 'SYS-TPL-01')!;

    const intakeHtml = renderToStaticMarkup(
      React.createElement(DocumentIntakeForm, {
        state,
        template: tpl01,
        onSaveDraft: () => {},
        onOpenStudio: () => {},
        onBackToTemplates: () => {},
        onOpenCenter: () => {},
      }),
    );

    expect(intakeHtml).toContain('Pratinjau Surat Live');
    expect(intakeHtml).toContain('Sumber Data Sistem');
    expect(intakeHtml).toContain('Sumber Data &amp; Konteks Rujukan');
    expect(intakeHtml).not.toContain('{{');
    expect(intakeHtml).not.toContain('}}');
    expect(intakeHtml).not.toContain('<code');
  });

  it('3. DocumentStudio exposes unified single-scroll inspector, Pratinjau Cetak toggle, zero placeholder jargon, and live number resolution', () => {
    const demo = createDemoState();
    const tpl01 = SYSTEM_DOCUMENT_TEMPLATES.find((t) => t.id === 'SYS-TPL-01')!;
    const savedIntake = saveIntakeDraftToState(
      demo,
      tpl01,
      {
        documentTitle: 'Surat Tugas Pembinaan Olimpiade',
        documentDate: '2026-12-05',
        peserta: [demo.teachers[0].id],
        nama_kegiatan: 'Pembinaan KSM Nasional',
        penyelenggara: 'Kemenag Kab. Bogor',
        tanggal_mulai: '2026-12-08',
        tanggal_selesai: '2026-12-09',
        lokasi: 'Aula Utama Madrasah',
      },
      { timestamp: '2026-12-05T08:00:00Z' },
    );

    const rawDoc: TipTapJSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Nomor: {{NOMOR_SURAT}} · Guru: {{nama_guru}} · Kepala: {{nama_kepala_madrasah}}' },
          ],
        },
      ],
    };

    const hydratedWithNumbers = hydrateMentionNodesInContent(rawDoc, { includeNumberTokens: true });
    expect(
      (hydratedWithNumbers.content[0]?.content ?? []).some(
        (n) => n.type === 'mention' && n.attrs?.id === 'NOMOR_SURAT',
      ),
    ).toBe(true);

    const persisted = normalizeStudioContentForPersistence(hydratedWithNumbers);
    const savedStudio = saveStudioDraftToState(savedIntake.state, savedIntake.draft.id, {
      schemaVersion: 1,
      editorStatus: 'IN_PROGRESS',
      content: persisted,
      pageSettings: buildInitialStudioContentFromDraft(savedIntake.draft).pageSettings,
      updatedAt: '2026-12-05T08:05:00Z',
    });

    const studioHtml = renderToStaticMarkup(
      React.createElement(DocumentStudio, {
        state: savedStudio.state,
        draft: savedStudio.draft,
        onPersistStudioState: async () => {},
        onPersistState: async () => {},
        onFinalizedToArchive: () => {},
        onBackToIntake: () => {},
        onBackToCenter: () => {},
      }),
    );

    // Unified single-scroll inspector renders document details, page setup, number assistant, audit, snapshot, and reset without drawer tabs
    expect(studioHtml).toContain('Detail Dokumen');
    expect(studioHtml).toContain('Pengaturan Halaman');
    expect(studioHtml).toContain('F4 / Folio (215 × 330 mm)');
    expect(studioHtml).toContain('Asisten Nomor Surat &amp; Romawi');
    expect(studioHtml).toContain('Audit Tata Naskah Dinas');
    expect(studioHtml).toContain('Sumber Snapshot Data');
    expect(studioHtml).toContain('Susun Ulang dari Data Awal');
    expect(studioHtml).not.toContain('s04-drawer-tabs-wrap');

    // 1-click mode toggle
    expect(studioHtml).toContain('Sunting Naskah');
    expect(studioHtml).toContain('Pratinjau Cetak');

    // Zero code / zero placeholder leakage
    expect(studioHtml).not.toContain('{{');
    expect(studioHtml).not.toContain('}}');
    expect(studioHtml).not.toContain('placeholder tersisa');
    expect(studioHtml).not.toContain('s04-paper-token-slot');
    expect((studioHtml.match(/Sahkan &amp; Terbitkan/g) ?? []).length).toBe(1);
  });

  it('4. Finalize preview, Archive detail, and CorrespondenceCenter render resolved values without dotted/dashed code slots', async () => {
    const demo = createDemoState();
    const tpl07 = SYSTEM_DOCUMENT_TEMPLATES.find((t) => t.id === 'SYS-TPL-07')!;
    const savedIntake = saveIntakeDraftToState(
      demo,
      tpl07,
      {
        documentTitle: 'Undangan Rapat Komite Madrasah',
        documentDate: '2026-12-05',
        kepada: 'Pengurus Komite Madrasah',
        agenda_rapat: 'Rapat Evaluasi Semester Ganjil',
        waktu_rapat: 'Kamis, 10 Desember 2026 pukul 09.00 WIB',
        tempat_rapat: 'Aula Madrasah',
      },
      { timestamp: '2026-12-05T08:00:00Z' },
    );

    const built = buildInitialStudioContentFromDraft(savedIntake.draft);
    const savedStudio = saveStudioDraftToState(savedIntake.state, savedIntake.draft.id, {
      schemaVersion: 1,
      editorStatus: 'IN_PROGRESS',
      content: built.content,
      pageSettings: built.pageSettings,
      updatedAt: '2026-12-05T08:05:00Z',
    });

    const candidate = computeNextSequentialNumber({
      state: savedStudio.state,
      kind: 'UNDANGAN',
      documentDate: savedStudio.draft.documentDate,
    });

    const previewHtml = renderToStaticMarkup(
      React.createElement(DocumentPreviewFinalize, {
        state: savedStudio.state,
        draft: savedStudio.draft,
        onPersistState: async () => {},
        onBackToCenter: () => {},
      }),
    );
    expect(previewHtml).not.toContain('{{');
    expect(previewHtml).not.toContain('}}');
    expect(previewHtml).not.toContain('border-bottom:1px dashed');

    const finalized = await finalizeDocumentTransaction({
      state: savedStudio.state,
      draft: savedStudio.draft,
      content: savedStudio.draft.studio!.content,
      pageSettings: savedStudio.draft.studio!.pageSettings,
      documentNumber: candidate.suggestedNumber,
      numberingMode: 'AUTO',
      demoAcknowledged: true,
      timestamp: '2026-12-05T09:00:00Z',
    });

    const archiveHtml = renderToStaticMarkup(
      React.createElement(DocumentArchiveDetail, {
        state: finalized.state,
        documentId: finalized.documentRecord.id,
        initialVersionId: finalized.documentVersion.id,
        onPersistState: async () => {},
        onBackToCenter: () => {},
      }),
    );
    expect(archiveHtml).not.toContain('{{');
    expect(archiveHtml).not.toContain('}}');
    expect(archiveHtml).not.toContain('border-bottom:1px dashed');
    expect(archiveHtml).toContain(candidate.suggestedNumber);

    const centerHtml = renderToStaticMarkup(
      React.createElement(CorrespondenceCenter, {
        state: finalized.state,
        onPersistState: async () => {},
      }),
    );
    expect(centerHtml).not.toContain('{{');
    expect(centerHtml).not.toContain('}}');
    expect(centerHtml).not.toContain('Nomor otomatis saat disahkan');
    expect(centerHtml).toContain(candidate.suggestedNumber);
  });
});
