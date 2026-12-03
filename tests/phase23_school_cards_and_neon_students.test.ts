import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/domain/seed';
import {
  CARD_COLOR_PALETTES,
  CARD_TEMPLATES,
  CR80_LANDSCAPE_PX,
  CR80_PORTRAIT_PX,
  getPresetElementsForTemplate,
  getTemplateById,
} from '../src/domain/cards/templates';
import {
  mapAiRosterToCustomMembers,
  mapTabularSheetToStudents,
  matchPhotoFilesToStudents,
  parseDelimitedText,
} from '../src/domain/cards/rosterParser';
import type { CardCustomization, StudentRecord } from '../src/domain/cards/types';
import {
  exportCardsA4MultiUpPDF,
  exportCardsSinglePagePDF,
  recipientFromCustomMember,
  recipientFromStudent,
  recipientFromTeacher,
  resolveInstitutionProfileFromSettings,
  runPreflightChecks,
} from '../src/utils/cardPdfExport';
import {
  normalizeCardTemplateInput,
  normalizeInstitutionProfileInput,
  normalizePhotoCrop,
  normalizeStudentInput,
  sanitizePhotoDataUrl,
} from '../server/neonDb';
import { CardStudioCanvas } from '../src/components/cards/CardStudioCanvas';
import { CardVisualRenderer } from '../src/components/cards/CardVisualRenderer';
import { StudentNeonPanel } from '../src/components/students/StudentNeonPanel';
import { SchoolCardsScreen } from '../src/components/cards/SchoolCardsScreen';
import { MasterScreen } from '../src/screens/MasterScreen';
import { emptyMasterForm } from '../src/components/ScreenPrimitives';

describe('Card Studio Pro & Database Siswa Eksklusif Neon', () => {
  it('1. 8 preset desainer profesional tersedia dalam versi Portrait (638x1011) dan Landscape (1011x638) beserta sisi belakang', () => {
    expect(CARD_TEMPLATES.length).toBe(8);
    expect(CARD_COLOR_PALETTES.length).toBeGreaterThanOrEqual(6);
    expect(CR80_PORTRAIT_PX).toEqual({ width: 638, height: 1011 });
    expect(CR80_LANDSCAPE_PX).toEqual({ width: 1011, height: 638 });

    const expectedIds = [
      'guilloche-security',
      'bento-modular',
      'mesh-glass',
      'neo-brutalist',
      'architectural-vector',
      'executive-gold',
      'academic-heritage',
      'swiss-grid',
    ];
    for (const id of expectedIds) {
      const tpl = getTemplateById(id);
      expect(tpl.id).toBe(id);
      expect(tpl.supportedOrientations).toEqual(['portrait', 'landscape']);
      expect(tpl.portraitFrontElements.length).toBeGreaterThanOrEqual(5);
      expect(tpl.portraitBackElements.length).toBeGreaterThanOrEqual(4);
      expect(tpl.landscapeFrontElements.length).toBeGreaterThanOrEqual(5);
      expect(tpl.landscapeBackElements.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('2. Sanitasi foto, photoCrop, profil lembaga, dan template kustom memblokir URL berbahaya', () => {
    const validWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    expect(sanitizePhotoDataUrl(validWebp)).toBe(validWebp);
    expect(sanitizePhotoDataUrl('')).toBe('');

    expect(() => sanitizePhotoDataUrl('javascript:alert(1)')).toThrow();
    expect(() => sanitizePhotoDataUrl('https://evil.example/photo.png')).toThrow();
    expect(() => sanitizePhotoDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toThrow();

    expect(normalizePhotoCrop({ zoom: 5, posX: -10, posY: 140 })).toEqual({
      zoom: 3,
      posX: 0,
      posY: 100,
    });

    const normalized = normalizeStudentInput({
      fullName: '  Siti Aisyah \n',
      nisn: '0123456789',
      gender: 'Perempuan',
      className: 'VII-A',
      photoCrop: { zoom: 1.4, posX: 48, posY: 18 },
    });
    expect(normalized.fullName).toBe('Siti Aisyah');
    expect(normalized.gender).toBe('P');
    expect(normalized.photoCrop).toEqual({ zoom: 1.4, posX: 48, posY: 18 });

    const prof = normalizeInstitutionProfileInput({
      institutionName: '  MTs Negeri Studio ',
      accentColor: '#064E3B',
      leaderName: 'Drs. H. Ahmad',
    });
    expect(prof.institutionName).toBe('MTs Negeri Studio');
    expect(prof.accentColor).toBe('#064E3B');

    const tpl = normalizeCardTemplateInput({
      name: 'Desain Kustom Osis',
      roleCategory: 'panitia',
      orientation: 'landscape',
      frontElements: [],
      backElements: [],
    });
    expect(tpl.name).toBe('Desain Kustom Osis');
    expect(tpl.roleCategory).toBe('panitia');
    expect(tpl.orientation).toBe('landscape');
  });

  it('3. Parser CSV/TSV & pencocokan foto massal berdasarkan NISN, NIS, dan Nama akurat', () => {
    const state = createDemoState();
    const firstClass = state.classes[0]!;
    const rawCsv = [
      'Nama Lengkap;NISN;NIS;Kelas;JK;Wali',
      `"Ahmad Fauzan, M";0123456781;2026001;${firstClass.name};L;H. Sulaiman`,
      `"Siti Rahmawati";0123456782;2026002;${firstClass.name};P;Ibu Aminah`,
    ].join('\n');

    const sheet = parseDelimitedText(rawCsv);
    expect(sheet.headers.length).toBe(6);
    expect(sheet.rows.length).toBe(2);

    const students = mapTabularSheetToStudents(sheet, state.classes, {
      academicYear: state.settings.academicYear,
    });
    expect(students.length).toBe(2);
    expect(students[0]!.fullName).toBe('Ahmad Fauzan, M');
    expect(students[0]!.classId).toBe(firstClass.id);
    expect(students[1]!.gender).toBe('P');

    const records: StudentRecord[] = students.map((s, idx) => ({
      ...s,
      id: `stu_${idx + 1}`,
    }));
    const files = [
      new File(['a'], '0123456781.jpg', { type: 'image/jpeg' }),
      new File(['b'], '2026002.png', { type: 'image/png' }),
      new File(['c'], 'Siti Rahmawati.jpg', { type: 'image/jpeg' }),
      new File(['d'], 'unknown_photo.jpg', { type: 'image/jpeg' }),
    ];
    const matches = matchPhotoFilesToStudents(files, records);
    expect(matches[0]!.matchedStudentId).toBe('stu_1');
    expect(matches[0]!.matchReason).toBe('nisn');
    expect(matches[1]!.matchedStudentId).toBe('stu_2');
    expect(matches[1]!.matchReason).toBe('nis');
    expect(matches[2]!.matchedStudentId).toBe('stu_2');
    expect(matches[3]!.matchedStudentId).toBeNull();
  });

  it('4. Pre-Flight Checker & Ekspor PDF A4 Multi-Up (8 Portrait / 10 Landscape) serta PDF Satuan valid tanpa menulis file ke disk', async () => {
    const state = createDemoState();
    const tpl = getTemplateById('guilloche-security');
    const custom: CardCustomization = {
      cardKind: 'student',
      roleCategory: 'pelajar',
      templateId: tpl.id,
      orientation: 'landscape',
      sizePreset: 'cr80',
      paletteId: tpl.defaultPaletteId,
      cardTitle: tpl.defaultTitle,
      eventSubtitle: 'MTs Daruttafsir',
      validUntil: 'Juni 2027',
      issuePlaceDate: 'Bogor',
      showSignature: true,
      showQrCode: true,
      showBackSide: true,
      backHeading: 'Tata Tertib',
      backRules: tpl.defaultBackRules,
      returnNote: 'Kembalikan ke TU Madrasah.',
    };

    const recipients = [
      recipientFromStudent({
        id: 's1',
        nis: '2026001',
        nisn: '0123456781',
        fullName: 'Ahmad Fauzan Al-Ghazali Putra Pratama Ramadhan',
        classId: state.classes[0]!.id,
        className: state.classes[0]!.name,
        gender: 'L',
        birthPlace: 'Bogor',
        birthDate: '12 Mei 2012',
        guardianName: 'Sulaiman',
        guardianPhone: '',
        addressShort: 'Bogor',
        photoDataUrl: '',
        status: 'active',
        academicYear: state.settings.academicYear,
      }),
      recipientFromTeacher(state.teachers[0]!),
      recipientFromCustomMember(
        {
          id: 'cm1',
          fullName: 'Ust. Rahman',
          roleOrPosition: 'Ketua Panitia',
          codeOrNumber: 'PAN-001',
          unitOrClass: 'MPLS',
          roomOrDetail: 'Aula',
          gender: 'L',
        },
        state.settings.schoolName
      ),
    ];

    const presetLandscape = getPresetElementsForTemplate('guilloche-security', 'landscape');
    const profile = resolveInstitutionProfileFromSettings(state.settings);
    const brokenQrFront = presetLandscape.frontElements.map((el) =>
      el.type === 'qrcode' ? { ...el, width: 65, height: 65 } : el
    );
    const preflight = runPreflightChecks({
      recipients,
      frontElements: brokenQrFront,
      backElements: presetLandscape.backElements,
      customization: custom,
      institutionProfile: profile,
    });
    expect(preflight.some((i) => i.code === 'qr_too_small')).toBe(true);
    expect(preflight.some((i) => i.code === 'missing_photo')).toBe(true);

    const rootBefore = new Set(fs.readdirSync(process.cwd()));

    // 10 Landscape cards per A4 Portrait sheet -> 3 recipients = 1 front + 1 back = 2 pages
    const a4LandscapeDoc = await exportCardsA4MultiUpPDF(recipients, custom, state.settings, {
      offsetXMm: 0.5,
      offsetYMm: -0.5,
      skipSave: true,
    });
    const a4Bytes = new Uint8Array(a4LandscapeDoc.output('arraybuffer'));
    expect(String.fromCharCode(...a4Bytes.slice(0, 5))).toBe('%PDF-');
    expect(a4LandscapeDoc.getNumberOfPages()).toBe(2);

    // 8 Portrait cards per A4 Landscape sheet -> 9 recipients = 2 sheets * 2 sides = 4 pages
    const nineRecipients = Array.from({ length: 9 }, (_, i) => ({
      ...recipients[0]!,
      id: `s_multi_${i}`,
    }));
    const a4PortraitDoc = await exportCardsA4MultiUpPDF(
      nineRecipients,
      { ...custom, orientation: 'portrait' },
      state.settings,
      { skipSave: true }
    );
    expect(a4PortraitDoc.getNumberOfPages()).toBe(4);

    // Sample only -> strictly 1 front + 1 back = 2 pages even for 9 recipients
    const a4SampleDoc = await exportCardsA4MultiUpPDF(
      nineRecipients,
      { ...custom, orientation: 'portrait' },
      state.settings,
      { sampleOnly: true, skipSave: true }
    );
    expect(a4SampleDoc.getNumberOfPages()).toBe(2);

    const singleDoc = await exportCardsSinglePagePDF(
      recipients.slice(0, 1),
      { ...custom, orientation: 'portrait' },
      state.settings,
      { skipSave: true }
    );
    const singleBytes = new Uint8Array(singleDoc.output('arraybuffer'));
    expect(String.fromCharCode(...singleBytes.slice(0, 5))).toBe('%PDF-');
    expect(singleDoc.getNumberOfPages()).toBe(2);

    const rootAfter = fs.readdirSync(process.cwd());
    expect(rootAfter.filter((f) => !rootBefore.has(f) && f.endsWith('.pdf'))).toEqual([]);
  });

  it('5. CardStudioCanvas, CardVisualRenderer, StudentNeonPanel, SchoolCardsScreen & MasterScreen tab Siswa merender aman di SSR', () => {
    const state = createDemoState();
    const tpl = getTemplateById('bento-modular');
    const custom: CardCustomization = {
      cardKind: 'student',
      roleCategory: 'pelajar',
      templateId: tpl.id,
      orientation: 'portrait',
      sizePreset: 'cr80',
      paletteId: tpl.defaultPaletteId,
      cardTitle: tpl.defaultTitle,
      eventSubtitle: 'Identitas Resmi',
      validUntil: 'Juni 2027',
      issuePlaceDate: 'Bogor',
      showSignature: true,
      showQrCode: true,
      showBackSide: true,
      backHeading: 'Tata Tertib',
      backRules: tpl.defaultBackRules,
      returnNote: 'Kembalikan ke TU.',
    };

    const recipient = recipientFromTeacher(state.teachers[0]!);
    const profile = resolveInstitutionProfileFromSettings(state.settings);
    const preset = getPresetElementsForTemplate('bento-modular', 'portrait');

    const studioCanvasHtml = renderToStaticMarkup(
      React.createElement(CardStudioCanvas, {
        elements: preset.frontElements,
        side: 'front',
        context: {
          recipient,
          customization: custom,
          institutionProfile: profile,
          academicYear: state.settings.academicYear,
        },
        interactive: true,
      })
    );
    expect(studioCanvasHtml).toContain(state.teachers[0]!.name);

    const backHtml = renderToStaticMarkup(
      React.createElement(CardVisualRenderer, {
        recipient,
        customization: custom,
        settings: state.settings,
        side: 'back',
      })
    );
    expect(backHtml).toContain('Tata Tertib');

    const panelHtml = renderToStaticMarkup(
      React.createElement(StudentNeonPanel, {
        classes: state.classes,
        academicYear: state.settings.academicYear,
      })
    );
    expect(panelHtml).toContain('Penyimpanan Eksklusif Neon PostgreSQL');

    const studioHtml = renderToStaticMarkup(
      React.createElement(SchoolCardsScreen, {
        state,
      })
    );
    expect(studioHtml).toContain('Card Studio');
    expect(studioHtml).toContain('Guilloche Security Vector');
    expect(studioHtml).toContain('Bento Grid Modular');
    expect(studioHtml).toContain('Executive Dark &amp; Metallic Gold');
    expect(studioHtml).toContain('Upload Desain Sendiri (Canva / Corel / PS)');
    expect(studioHtml).toContain('aria-pressed="true"');
    expect(studioHtml).toContain('Balik ke Belakang');

    const masterStudentsHtml = renderToStaticMarkup(
      React.createElement(MasterScreen, {
        state,
        activeTab: 'students',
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
    expect(masterStudentsHtml).toContain('Siswa (Neon)');
    expect(masterStudentsHtml).toContain('Penyimpanan Eksklusif Neon PostgreSQL');
  });

  it('6. Modul siswa tidak pernah memakai localStorage, sessionStorage, atau IndexedDB', () => {
    const apiSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/storage/studentsApi.ts'),
      'utf-8'
    );
    const panelSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/students/StudentNeonPanel.tsx'),
      'utf-8'
    );
    for (const src of [apiSource, panelSource]) {
      const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(codeOnly).not.toMatch(/localStorage|sessionStorage|indexedDB/i);
    }

    const aiMembers = mapAiRosterToCustomMembers([
      { fullName: 'Fulan Bin Fulan', roleOrDetail: 'Koordinator', codeOrId: 'PAN-10' },
    ]);
    expect(aiMembers[0]!.codeOrNumber).toBe('PAN-10');
  });
});
