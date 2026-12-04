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
import { substituteOfficialDocumentNumberInContent } from '../src/domain/persuratan/finalization/pdfRenderer';
import { TemplateGallery } from '../src/components/persuratan/TemplateGallery';
import { DocumentIntakeForm } from '../src/components/persuratan/DocumentIntakeForm';
import { DocumentStudio } from '../src/components/persuratan/DocumentStudio';
import { DocumentPreviewFinalize } from '../src/components/persuratan/DocumentPreviewFinalize';
import { DocumentArchiveDetail } from '../src/components/persuratan/DocumentArchiveDetail';
import { CorrespondenceCenter } from '../src/components/persuratan/CorrespondenceCenter';
import {
  buildSmartVariableCatalog,
  hydrateMentionNodesInContent,
  normalizeStudioContentForPersistence,
} from '../src/components/persuratan/persuratanStudioTools';
import type { TipTapJSONContent } from '../src/domain/persuratan/types';

function createCleanSampleIntakeValues(teacherId: string) {
  return {
    documentTitle: 'Surat Tugas Olimpiade Sains',
    documentDate: '2026-11-17',
    peserta: [teacherId],
    nama_kegiatan: 'Pembinaan Olimpiade Madrasah',
    penyelenggara: 'Kemenag Kab. Malang',
    tanggal_mulai: '2026-11-20',
    tanggal_selesai: '2026-11-22',
    lokasi: 'Aula Kemenag',
    dasar_surat: 'Undangan Resmi 01/2026',
  };
}

describe('Phase 25 — Zero-Code Preview & Simplified Persuratan UX', () => {
  it('1. TemplateGallery & DocumentIntakeForm previews never expose raw {{tokens}}, [BRACKET] codes, or <code> tags', () => {
    const state = createDemoState();
    const tpl01 = SYSTEM_DOCUMENT_TEMPLATES.find((t) => t.id === 'SYS-TPL-01')!;

    const galleryHtml = renderToStaticMarkup(
      React.createElement(TemplateGallery, {
        state,
        onUseTemplate: () => {},
        onBackToCenter: () => {},
      }),
    );

    expect(galleryHtml).not.toContain('{{');
    expect(galleryHtml).not.toContain('}}');
    expect(galleryHtml).not.toContain('<code');
    expect(galleryHtml).not.toContain('[Nomor Surat]');
    expect(galleryHtml).toContain('Paling Sering Dibutuhkan Madrasah');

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

    expect(intakeHtml).not.toContain('{{');
    expect(intakeHtml).not.toContain('}}');
    expect(intakeHtml).not.toContain('<code');
    expect(intakeHtml).toContain('Lampiran Berkas Pendukung');
    expect(intakeHtml).toContain('s03-legal-disclosure');
    expect(intakeHtml).toContain('Pratinjau Surat Live');
  });

  it('2. DocumentStudio resolves mention & {{...}} tokens cleanly on paper and wraps secondary inspector boxes in collapsible disclosures', () => {
    const demo = createDemoState();
    const tpl01 = SYSTEM_DOCUMENT_TEMPLATES.find((t) => t.id === 'SYS-TPL-01')!;
    const savedS03 = saveIntakeDraftToState(
      demo,
      tpl01,
      createCleanSampleIntakeValues(demo.teachers[0].id),
      { timestamp: '2026-11-17T08:00:00Z' },
    );
    const initialStudio = buildInitialStudioContentFromDraft(savedS03.draft);

    const contentWithVars: TipTapJSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Nomor: {{NOMOR_SURAT}} — Kepala: ' },
            { type: 'mention', attrs: { id: 'nama_kepala_madrasah', label: '{{nama_kepala_madrasah}}' } },
            { type: 'text', text: ' ({{TUJUAN_KHUSUS}})' },
          ],
        },
      ],
    };

    const persistedContent = normalizeStudioContentForPersistence(contentWithVars);

    const savedS04 = saveStudioDraftToState(savedS03.state, savedS03.draft.id, {
      schemaVersion: 1,
      editorStatus: 'IN_PROGRESS',
      content: persistedContent,
      pageSettings: initialStudio.pageSettings,
      updatedAt: '2026-11-17T08:10:00Z',
    });

    const studioHtml = renderToStaticMarkup(
      React.createElement(DocumentStudio, {
        state: savedS04.state,
        draft: savedS04.draft,
        onPersistStudioState: async () => {},
        onPersistState: async () => {},
        onFinalizedToArchive: () => {},
        onBackToIntake: () => {},
        onBackToCenter: () => {},
      }),
    );

    expect(studioHtml).not.toContain('{{');
    expect(studioHtml).not.toContain('}}');
    expect(studioHtml).not.toContain('<code');
    expect(studioHtml).toContain('s04-drawer-disclosure');
    expect(studioHtml).toContain('Asisten Nomor Surat &amp; Romawi');
    expect(studioHtml).toContain('Audit Tata Naskah Dinas');
    expect(studioHtml).toContain('Sahkan &amp; Terbitkan');
  });

  it('3. DocumentPreviewFinalize, DocumentArchiveDetail, and CorrespondenceCenter hide raw {{tokens}}, <code>, and internal DOC-* IDs', async () => {
    const demo = createDemoState();
    const tpl01 = SYSTEM_DOCUMENT_TEMPLATES.find((t) => t.id === 'SYS-TPL-01')!;
    const savedS03 = saveIntakeDraftToState(
      demo,
      tpl01,
      createCleanSampleIntakeValues(demo.teachers[0].id),
      { timestamp: '2026-11-17T08:00:00Z' },
    );
    const initialStudio = buildInitialStudioContentFromDraft(savedS03.draft);
    const savedS04 = saveStudioDraftToState(savedS03.state, savedS03.draft.id, {
      schemaVersion: 1,
      editorStatus: 'IN_PROGRESS',
      content: initialStudio.content,
      pageSettings: initialStudio.pageSettings,
      updatedAt: '2026-11-17T08:15:00Z',
    });

    const previewDraftHtml = renderToStaticMarkup(
      React.createElement(DocumentPreviewFinalize, {
        state: savedS04.state,
        draft: savedS04.draft,
        onPersistState: async () => {},
        onBackToCenter: () => {},
      }),
    );

    expect(previewDraftHtml).not.toContain('{{');
    expect(previewDraftHtml).not.toContain('}}');
    expect(previewDraftHtml).not.toContain('<code');

    const candidate = computeNextSequentialNumber({
      state: savedS04.state,
      kind: 'SURAT_TUGAS',
      documentDate: savedS04.draft.documentDate,
    });

    const finalized = await finalizeDocumentTransaction({
      state: savedS04.state,
      draft: savedS04.draft,
      content: savedS04.draft.studio!.content,
      pageSettings: savedS04.draft.studio!.pageSettings,
      documentNumber: candidate.suggestedNumber,
      numberingMode: 'AUTO',
      demoAcknowledged: true,
      timestamp: '2026-11-17T09:00:00Z',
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
    expect(archiveHtml).not.toContain('<code');
    expect(archiveHtml).not.toContain(finalized.documentRecord.id);

    const centerHtml = renderToStaticMarkup(
      React.createElement(CorrespondenceCenter, {
        state: finalized.state,
        onPersistState: async () => {},
        onOpenTemplateGallery: () => {},
        onEditIntakeDraft: () => {},
        onOpenStudio: () => {},
        onOpenPreview: () => {},
        onOpenArchiveDetail: () => {},
      }),
    );

    expect(centerHtml).not.toContain('{{');
    expect(centerHtml).not.toContain('}}');
    expect(centerHtml).not.toContain('<code');
    expect(centerHtml).not.toContain(finalized.documentRecord.id);
  });

  it('4. Smart variable catalog keeps canonical labels for persistence while exposing clean human displayName', () => {
    const demo = createDemoState();
    const catalog = buildSmartVariableCatalog(demo);
    const headItem = catalog.find((item) => item.key === 'nama_kepala_madrasah')!;
    expect(headItem.label).toBe('{{nama_kepala_madrasah}}');
    expect(headItem.displayName).toBe('Nama Kepala Madrasah');

    const rawDoc: TipTapJSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Nomor: {{NOMOR_SURAT}} · {{nama_kepala_madrasah}}' }],
        },
      ],
    };

    const hydrated = hydrateMentionNodesInContent(rawDoc);
    const mentionNode = hydrated.content[0].content?.[1];
    expect(mentionNode?.type).toBe('mention');
    expect(mentionNode?.attrs?.label).toBe('Nama Kepala Madrasah');

    const persisted = normalizeStudioContentForPersistence(hydrated);
    const substituted = substituteOfficialDocumentNumberInContent(persisted, '042/MTs.01/PP.00/07/2026');
    const serialized = JSON.stringify(substituted);
    expect(serialized).toContain('042/MTs.01/PP.00/07/2026');
    expect(serialized).toContain('{{nama_kepala_madrasah}}');
  });
});
