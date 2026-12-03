import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  isNeonConfigured,
  loadWorkspaceFromNeon,
  normalizeWorkspaceId,
  validateWorkspacePayload,
} from '../server/neonDb';
import { createDemoState } from '../src/domain/seed';
import { ExpandableSearchBar } from '../src/components/ExpandableSearchBar';
import { SettingsScreen } from '../src/components/SettingsScreen';
import { WorkloadDashboard } from '../src/components/WorkloadDashboard';
import { AttendanceScreen } from '../src/components/AttendanceScreen';
import { CorrespondenceCenter } from '../src/components/persuratan/CorrespondenceCenter';
import { HistoryAndBackupScreen } from '../src/screens/HistoryAndBackupScreen';
import { MasterScreen } from '../src/screens/MasterScreen';
import { ScheduleScreen } from '../src/screens/ScheduleScreen';
import { ValidationScreen } from '../src/screens/ValidationScreen';
import { PdfExportStudioShell } from '../src/components/PdfExportStudioShell';
import { DocumentArchiveDetail } from '../src/components/persuratan/DocumentArchiveDetail';
import { emptyMasterForm } from '../src/components/ScreenPrimitives';
import { validateSchedule } from '../src/domain/validator';

describe('Neon PostgreSQL server persistence helpers & unified UI', () => {
  it('normalizes valid workspace IDs and rejects invalid characters', () => {
    expect(normalizeWorkspaceId(undefined)).toBe('main');
    expect(normalizeWorkspaceId('')).toBe('main');
    expect(normalizeWorkspaceId('mts-darul-hikmah_2026')).toBe('mts-darul-hikmah_2026');
    expect(() => normalizeWorkspaceId('bad id with spaces')).toThrow();
    expect(() => normalizeWorkspaceId('../escape')).toThrow();
  });

  it('validates complete AppState payloads, defaults to Neon-only and Figma Premium off, and rejects malformed payloads', () => {
    const valid = createDemoState();
    expect(valid.settings.databaseMode).toBe('neon');
    expect(valid.settings.figmaPremiumEnabled).toBe(false);
    expect(validateWorkspacePayload(valid)).toBe(valid);

    expect(() => validateWorkspacePayload(null)).toThrow();
    expect(() => validateWorkspacePayload({ ...valid, settings: null })).toThrow();
    expect(() => validateWorkspacePayload({ ...valid, teachers: 'not-an-array' })).toThrow();
  });

  it('falls back gracefully when DATABASE_URL is not configured', async () => {
    const prev = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      expect(isNeonConfigured()).toBe(false);
      const res = await loadWorkspaceFromNeon();
      expect(res).toEqual({
        configured: false,
        exists: false,
        state: null,
        updatedAt: null,
      });
    } finally {
      if (prev !== undefined) {
        process.env.DATABASE_URL = prev;
      }
    }
  });

  it('renders MasterScreen with unified PorcelainTabs and ExpandableSearchBar', () => {
    const state = createDemoState();
    const html = renderToStaticMarkup(
      createElement(MasterScreen, {
        state,
        activeTab: 'classes',
        onTabChange: () => {},
        search: '',
        onSearch: () => {},
        onAdd: () => {},
        addType: null,
        form: emptyMasterForm,
        setForm: () => {},
        onSave: () => {},
        onCancelAdd: () => {},
        onDelete: () => {},
        onEditClass: () => {},
        onEditTeacher: () => {},
        onEditSubject: () => {},
      })
    );

    expect(html).toContain('sakala-porcelain-tabs');
    expect(html).toContain('sakala-porcelain-pill');
    expect(html).toContain('Kelas');
    expect(html).toContain('Dewan Guru');
    expect(html).toContain('Mata Pelajaran');
    expect(html).toContain('s5-exp-search');
    expect(html).toContain('s5-exp-search-trigger');
    expect(html).toContain('type="search"');
  });

  it('renders SettingsScreen in Neon-only mode without local IndexedDB database option and without Figma Premium toggle button', () => {
    const state = createDemoState();
    const html = renderToStaticMarkup(
      createElement(SettingsScreen, {
        state,
        initialTab: 'ai',
        onSettingsChange: () => {},
        onReset: () => {},
        onNotify: () => {},
        saved: true,
      })
    );

    expect(html).toContain('Database Utama: Neon PostgreSQL');
    expect(html).toContain('Aktif · Database Tunggal');
    expect(html).not.toContain('Lokal IndexedDB');
    expect(html).not.toContain('Toggle Figma Premium');
    expect(html).not.toContain('Figma Premium');
  });

  it('renders ExpandableSearchBar collapsed by default and expanded when value is present', () => {
    const collapsedHtml = renderToStaticMarkup(
      createElement(ExpandableSearchBar, {
        value: '',
        onChange: () => {},
        placeholder: 'Cari guru…',
      })
    );
    expect(collapsedHtml).toContain('is-collapsed');
    expect(collapsedHtml).toContain('s5-exp-search-trigger');
    expect(collapsedHtml).toContain('aria-expanded="false"');

    const expandedHtml = renderToStaticMarkup(
      createElement(ExpandableSearchBar, {
        value: 'Ahmad',
        onChange: () => {},
        placeholder: 'Cari guru…',
      })
    );
    expect(expandedHtml).toContain('is-expanded');
    expect(expandedHtml).toContain('aria-expanded="true"');
    expect(expandedHtml).toContain('value="Ahmad"');
  });

  it('calibrates root html font-size to 16px and enforces readable minimum UI font-size floor', () => {
    const modernCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/styles/sakala-modern.css'),
      'utf8'
    );
    const designCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/styles/sakala-design-system.css'),
      'utf8'
    );
    const studioCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/persuratan/DocumentStudio.css'),
      'utf8'
    );

    const galleryCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/persuratan/TemplateGallery.css'),
      'utf8'
    );
    const archiveCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/persuratan/DocumentArchiveDetail.css'),
      'utf8'
    );
    const atelierCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/styles/signal-v3-atelier.css'),
      'utf8'
    );

    expect(modernCss).toContain('html {\n  font-size: 16px;\n}');
    expect(designCss).not.toContain('font-size: 0.6875rem');
    expect(designCss).not.toContain('font-size: 0.71875rem');
    expect(studioCss).not.toContain('font-size: 10px');
    expect(designCss).toContain('min-height: 44px;');
    expect(designCss).toContain('border-radius: 12px;');
    expect(designCss).toContain('height: 34px;');
    expect(designCss).toContain('border-radius: 8px;');
    expect(designCss).not.toContain('.sakala-porcelain-pill::after');
    expect(designCss).not.toContain('.s5-sliding-tab-underline');
    expect(galleryCss).not.toContain('inset 0 -1.5px 0');
    expect(galleryCss).toContain('height: 44px;');
    expect(archiveCss).not.toContain('border-bottom-color: #113b33');
    expect(studioCss).not.toContain('border-bottom: 2px solid transparent');
    expect(atelierCss).not.toContain('.tab.active');
  });

  it('renders unified PorcelainTabs across Workload, Attendance, Persuratan, History & Settings screens', () => {
    const state = createDemoState();

    const workloadHtml = renderToStaticMarkup(
      createElement(WorkloadDashboard, { state })
    );
    expect(workloadHtml).toContain('sakala-porcelain-tabs');
    expect(workloadHtml).toContain('s5-workload-source-tabs');
    expect(workloadHtml).toContain('Jadwal Terbit (Resmi)');
    expect(workloadHtml).toContain('Pratinjau Draf');
    expect(workloadHtml).toContain('Kebutuhan JP (Rencana)');

    const attendanceHtml = renderToStaticMarkup(
      createElement(AttendanceScreen, {
        state,
        onUpdateState: () => {},
        onNotify: () => {},
      })
    );
    expect(attendanceHtml).toContain('sakala-porcelain-tabs');
    expect(attendanceHtml).toContain('s5-tabs-header-row');
    expect(attendanceHtml).toContain('Massal Bulanan');
    expect(attendanceHtml).toContain('Rekap &amp; PDF');

    const correspondenceHtml = renderToStaticMarkup(
      createElement(CorrespondenceCenter, { state })
    );
    expect(correspondenceHtml).toContain('sakala-porcelain-tabs');
    expect(correspondenceHtml).toContain('s01-tablist');
    expect(correspondenceHtml).toContain('Surat Masuk');
    expect(correspondenceHtml).toContain('Surat Keluar');

    const historyHtml = renderToStaticMarkup(
      createElement(HistoryAndBackupScreen, {
        state,
        onRestore: () => {},
        onNavigate: () => {},
        onBackup: () => {},
        onImport: () => {},
        onExportCSV: () => {},
        onExportJSON: () => {},
      })
    );
    expect(historyHtml).toContain('sakala-porcelain-tabs');
    expect(historyHtml).toContain('Linimasa Versi Jadwal');
    expect(historyHtml).toContain('Cadangan &amp; Ekspor Data');

    const settingsHtml = renderToStaticMarkup(
      createElement(SettingsScreen, {
        state,
        onSettingsChange: () => {},
        onReset: () => {},
        onNotify: () => {},
        saved: true,
      })
    );
    expect(settingsHtml).toContain('sakala-porcelain-tabs');
    expect(settingsHtml).toContain('Hari &amp; Jam Kegiatan');
    expect(settingsHtml).toContain('Identitas &amp; Kop Surat');
    expect(settingsHtml).toContain('AI &amp; Sistem');

    const scheduleReport = validateSchedule(state, state.draft ?? state.activeSchedule ?? []);
    const scheduleHtml = renderToStaticMarkup(
      createElement(ScheduleScreen, {
        state,
        selectedClass: state.classes[0]?.id ?? '',
        onSelectClass: () => {},
        onEditSlot: () => {},
        onDropSlot: () => {},
        onGenerate: () => {},
        isGenerating: false,
        onPublish: () => {},
        onExportCSV: () => {},
        onOpenPdfModal: () => {},
        onOpenValidationModal: () => {},
        onNavigate: () => {},
        report: scheduleReport,
        lastMove: null,
        onUndoMove: () => {},
      })
    );
    expect(scheduleHtml).toContain('s5-tabs-header-row');
    expect(scheduleHtml).toContain('s5-segmented-nav');
    expect(scheduleHtml).toContain('sakala-porcelain-tabs');
    expect(scheduleHtml).toContain('Matriks Seluruh Kelas');
    expect(scheduleHtml).toContain('Editor Per-Kelas');

    const validationHtml = renderToStaticMarkup(
      createElement(ValidationScreen, {
        state,
        report: scheduleReport,
        masterIssues: [
          {
            id: 'TEST-1',
            code: 'TEST_ISSUE',
            severity: 'warning',
            title: 'Beban Guru Perlu Ditinjau',
            message: 'Sampel uji tab kategori validasi.',
            targetScreen: 'master',
          },
        ],
        expandedIssue: null,
        setExpandedIssue: () => {},
        onValidate: () => {},
      })
    );
    expect(validationHtml).toContain('sakala-porcelain-tabs');
    expect(validationHtml).toContain('Guru &amp; Beban');

    const studioShellHtml = renderToStaticMarkup(
      createElement(PdfExportStudioShell<'content' | 'layout'>, {
        ariaLabel: 'Studio PDF',
        title: 'Studio PDF',
        subtitle: 'Pratinjau',
        headerIcon: null,
        tabs: [
          { id: 'content', label: 'Konten & Kop', icon: null },
          { id: 'layout', label: 'Tata Letak', icon: null },
        ],
        activeTab: 'content',
        onTabChange: () => {},
        tabAriaLabel: 'Tab Studio PDF',
        leftPaneContent: null,
        rightPaneContent: null,
        footerMeta: 'A4',
        onClose: () => {},
        onExport: () => {},
        isExporting: false,
        exportLabel: 'Unduh PDF',
      })
    );
    expect(studioShellHtml).toContain('sakala-porcelain-tabs');
    expect(studioShellHtml).toContain('Konten &amp; Kop');

    const firstDocId = state.documents?.[0]?.id;
    if (firstDocId) {
      const archiveHtml = renderToStaticMarkup(
        createElement(DocumentArchiveDetail, {
          state,
          documentId: firstDocId,
          onPersistState: async () => {},
          onBackToCenter: () => {},
        })
      );
      expect(archiveHtml).toContain('sakala-porcelain-tabs');
      expect(archiveHtml).toContain('Pratinjau Dokumen');
    }
  });

  it('requires explicit Modal confirmation dialogs before executing MasterScreen bulk delete or toggle active', () => {
    const masterSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/screens/MasterScreen.tsx'),
      'utf8'
    );
    const designCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/styles/sakala-design-system.css'),
      'utf8'
    );

    expect(masterSrc).toContain('openBulkDeleteConfirmModal');
    expect(masterSrc).toContain('openBulkStatusConfirmModal');
    expect(masterSrc).toContain('handleConfirmBulkDelete');
    expect(masterSrc).toContain('handleConfirmBulkToggleActive');
    expect(masterSrc).toContain('Konfirmasi Hapus ${validSelectedIds.length} ${tabEntityLabel} Terpilih');
    expect(masterSrc).toContain('Konfirmasi Ubah Status Aktif (${validSelectedIds.length} ${tabEntityLabel})');
    expect(masterSrc).toContain('<Modal');
    expect(masterSrc).not.toContain('window.confirm');
    expect(designCss).toContain('.s5-bulk-confirm-body');
  });

  it('enforces tactile motion curves, reduced motion support, and confirmation modals on destructive or overwrite actions', () => {
    const kpiMotionSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/KpiMotion.tsx'),
      'utf8'
    );
    const designCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/styles/sakala-design-system.css'),
      'utf8'
    );
    const reqSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/screens/RequirementsScreen.tsx'),
      'utf8'
    );
    const historySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/screens/HistoryAndBackupScreen.tsx'),
      'utf8'
    );
    const templateMgrSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/persuratan/TemplateManager.tsx'),
      'utf8'
    );
    const archiveDetailSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/persuratan/DocumentArchiveDetail.tsx'),
      'utf8'
    );

    expect(kpiMotionSrc).toContain('MICRO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]');
    expect(kpiMotionSrc).toContain('MICRO_EASE_OUT: [number, number, number, number] = [0.4, 0, 1, 1]');
    expect(kpiMotionSrc).toContain('MICRO_DURATION_OUT');
    expect(kpiMotionSrc).toContain('scale: 0.98');
    expect(designCss).toContain('prefers-reduced-motion: reduce');
    expect(designCss).toContain('transform: scale(0.98)');

    expect(reqSrc).toContain('pendingDeleteReq');
    expect(reqSrc).toContain('Konfirmasi Hapus Alokasi JP');
    expect(reqSrc).toContain('<Modal');
    expect(reqSrc).not.toContain('window.confirm');

    expect(historySrc).toContain('pendingRestoreVersion');
    expect(historySrc).toContain('Pulihkan Versi ${pendingRestoreVersion.version} ke Draf?');
    expect(historySrc).toContain('<Modal');
    expect(historySrc).not.toContain('window.confirm');

    expect(templateMgrSrc).toContain('pendingDeleteTemplate');
    expect(templateMgrSrc).toContain('Konfirmasi Hapus Template Madrasah');
    expect(templateMgrSrc).toContain('<Modal');
    expect(templateMgrSrc).not.toContain('window.confirm');

    expect(archiveDetailSrc).toContain('deleteDraftModalOpen');
    expect(archiveDetailSrc).toContain('Konfirmasi Hapus Draft Belum Bernomor');
    expect(archiveDetailSrc).toContain('<Modal');
    expect(archiveDetailSrc).not.toContain('window.confirm');

    const skillDocPath = path.resolve(process.cwd(), 'docs/UI_UX_DESIGN_ENG_SKILL.md');
    expect(fs.existsSync(skillDocPath)).toBe(true);
    const skillDoc = fs.readFileSync(skillDocPath, 'utf8');
    expect(skillDoc).toContain('MASTER SKILL: UI/UX, ANTI-SLOP & DESIGN ENGINEERING');

    const fsdCss = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/persuratan/FinalizationSlideDrawer.css'),
      'utf8'
    );
    expect(fsdCss).toContain('cubic-bezier(0.22, 1, 0.36, 1)');
    expect(fsdCss).toContain('transform: scale(0.98)');
    expect(fsdCss).toContain('prefers-reduced-motion: reduce');

    expect(archiveDetailSrc).toContain('useTransientConfirm');
    expect(archiveDetailSrc).toContain('triggerPdfDownloaded');
    expect(archiveDetailSrc).toContain('Tersalin');
    expect(archiveDetailSrc).toContain('✓ Selesai');

    const ccSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/persuratan/CorrespondenceCenter.tsx'),
      'utf8'
    );
    expect(ccSrc).toContain('useTransientConfirm');
    expect(ccSrc).toContain('Tersalin');
  });
});
