import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/domain/seed';
import { getPresetElementsForTemplate, getTemplateById } from '../src/domain/cards/templates';
import {
  CARD_FONT_OPTIONS,
  DEFAULT_PHOTO_CROP,
  type CardCustomization,
  type CardElementSchema,
  type GlobalCardIdentity,
} from '../src/domain/cards/types';
import { buildStructuredBiodataRows } from '../src/utils/cardBarcode';
import {
  exportCardsSinglePagePDF,
  recipientFromGlobalIdentity,
  resolveInstitutionProfileFromSettings,
} from '../src/utils/cardPdfExport';
import { SmartAutoText } from '../src/components/cards/SmartAutoText';
import { CardStudioCanvas } from '../src/components/cards/CardStudioCanvas';
import { GlobalIdentityModal } from '../src/components/cards/GlobalIdentityModal';
import { SchoolCardsScreen } from '../src/components/cards/SchoolCardsScreen';

const SAMPLE_GLOBAL_EXAM: GlobalCardIdentity = {
  id: 'gid-exam-test-1',
  cardKind: 'participant',
  fullName: 'Nadia Safira Rahmah',
  gender: 'P',
  primaryIdLabel: 'No. Peserta',
  primaryIdValue: 'UJ-2026-088',
  secondaryIdLabel: 'NISN',
  secondaryIdValue: '0135566778',
  unitOrClass: 'VIII-A · Olimpiade Matematika',
  roleOrPosition: 'Peserta ASAS & OSN',
  birthPlace: 'Depok',
  birthDate: '19 Februari 2012',
  addressShort: 'Jl. Kenanga No. 8, Depok',
  guardianName: 'Drs. Hasanuddin',
  guardianPhone: '081311223344',
  bloodType: 'AB',
  examRoomOrPost: 'Ruang 07 · Gedung Timur',
  sessionOrShift: 'Sesi 2 · 09.30 WIB',
  validUntilOverride: 'Selama Ujian Berlangsung',
  photoDataUrl: '',
  photoCrop: { ...DEFAULT_PHOTO_CROP },
};

const SAMPLE_GLOBAL_COMMITTEE: GlobalCardIdentity = {
  id: 'gid-pan-test-1',
  cardKind: 'committee',
  fullName: 'Ust. Ridwan Kamil, M.Pd',
  gender: 'L',
  primaryIdLabel: 'ID Panitia',
  primaryIdValue: 'PAN-2026-03',
  secondaryIdLabel: 'NPK',
  secondaryIdValue: '19890112004',
  unitOrClass: 'Panitia Haflah Akhirussanah',
  roleOrPosition: 'Koordinator Acara',
  birthPlace: 'Bogor',
  birthDate: '12 Januari 1989',
  addressShort: 'Bogor Selatan',
  guardianName: '',
  guardianPhone: '081200998877',
  bloodType: 'A',
  examRoomOrPost: 'Panggung Utama',
  sessionOrShift: 'Shift Pagi & Siang',
  validUntilOverride: 'Juni 2027',
  photoDataUrl: '',
  photoCrop: { ...DEFAULT_PHOTO_CROP },
};

describe('Phase 27 — Card Studio Canva-Grade Editor & Global Identity System', () => {
  it('1. Koleksi font Card Studio memuat >= 16 Google Fonts terkurasi lintas kategori', () => {
    expect(CARD_FONT_OPTIONS.length).toBeGreaterThanOrEqual(16);
    const names = CARD_FONT_OPTIONS.map((f) => f.value);
    expect(names).toContain('Plus Jakarta Sans');
    expect(names).toContain('Montserrat');
    expect(names).toContain('Bebas Neue');
    expect(names).toContain('Cormorant Garamond');
    expect(names).toContain('Dancing Script');
    expect(names).toContain('JetBrains Mono');
  });

  it('2. GlobalCardIdentity mengonversi pelajar, peserta ujian, panitia, guru & lainnya serta memetakan biodata adaptif', () => {
    const state = createDemoState();
    const tpl = getTemplateById('uploaded-portrait-navy-green');
    const custom: CardCustomization = {
      cardKind: 'participant',
      roleCategory: 'panitia',
      templateId: tpl.id,
      orientation: 'landscape',
      sizePreset: 'cr80',
      paletteId: tpl.defaultPaletteId,
      cardTitle: 'KARTU PESERTA UJIAN',
      eventSubtitle: 'Depok',
      validUntil: 'Juni 2027',
      issuePlaceDate: 'Depok',
      showSignature: true,
      showQrCode: true,
      showBackSide: true,
      backHeading: 'Tata Tertib',
      backRules: tpl.defaultBackRules,
      returnNote: '',
    };

    const examRec = recipientFromGlobalIdentity(SAMPLE_GLOBAL_EXAM, 'MTs Darut Tafsir');
    expect(examRec.cardKind).toBe('participant');
    expect(examRec.examRoomOrPost).toBe('Ruang 07 · Gedung Timur');
    expect(examRec.sessionOrShift).toBe('Sesi 2 · 09.30 WIB');
    expect(examRec.bloodType).toBe('AB');
    expect(examRec.guardianPhone).toBe('081311223344');

    const autoExamRows = buildStructuredBiodataRows({
      variant: 'auto',
      recipient: examRec,
      customization: custom,
      academicYear: state.settings.academicYear,
    });
    expect(autoExamRows.some((r) => r.label === 'Ruang Ujian' && r.value.includes('Ruang 07'))).toBe(
      true
    );
    expect(
      autoExamRows.some((r) => r.label === 'Sesi / Periode' && r.value.includes('Sesi 2'))
    ).toBe(true);

    const panRec = recipientFromGlobalIdentity(SAMPLE_GLOBAL_COMMITTEE, 'MTs Darut Tafsir');
    const autoPanRows = buildStructuredBiodataRows({
      variant: 'auto',
      recipient: panRec,
      customization: custom,
      academicYear: state.settings.academicYear,
    });
    expect(autoPanRows.some((r) => r.label === 'Jabatan' && r.value === 'Koordinator Acara')).toBe(
      true
    );
    expect(autoPanRows.some((r) => r.label === 'Bidang / Pos' && r.value === 'Panggung Utama')).toBe(
      true
    );

    const full7Rows = buildStructuredBiodataRows({
      variant: 'full7',
      recipient: examRec,
      customization: custom,
      academicYear: state.settings.academicYear,
    });
    expect(full7Rows).toHaveLength(7);
    expect(full7Rows[6]!.value).toContain('AB');
    expect(full7Rows[6]!.value).toContain('081311223344');
  });

  it('3. SmartAutoText & CardStudioCanvas merender wrapText, underline, opacity, garis Canva, dan binding identitas global di SSR', () => {
    const state = createDemoState();
    const profile = resolveInstitutionProfileFromSettings(state.settings);
    const tpl = getTemplateById('uploaded-portrait-navy-green');
    const examRec = recipientFromGlobalIdentity(SAMPLE_GLOBAL_EXAM, profile.institutionName);

    const wrapHtml = renderToStaticMarkup(
      React.createElement(SmartAutoText, {
        text: 'Kata Baru Panjang Untuk Wrap Text Otomatis',
        width: 240,
        height: 80,
        style: {
          fontFamily: 'Montserrat',
          fontSize: 20,
          wrapText: true,
          textDecoration: 'underline',
          verticalAlign: 'bottom',
          opacity: 0.85,
        },
      })
    );
    expect(wrapHtml).toContain('pre-wrap');
    expect(wrapHtml).toContain('underline');
    expect(wrapHtml).toContain('Montserrat');

    const extraElements: CardElementSchema[] = [
      ...getPresetElementsForTemplate(tpl.id, 'landscape').frontElements,
      {
        id: 'test-line-divider',
        label: 'Garis Pemisah',
        type: 'shape',
        content: '',
        x: 60,
        y: 300,
        width: 320,
        height: 10,
        rotation: 0,
        zIndex: 30,
        style: { shapeVariant: 'line', backgroundColor: '#064E3B', borderWidth: 3 },
      },
      {
        id: 'test-room-field',
        label: 'Ruang Ujian',
        type: 'text',
        bindingKey: 'examRoomOrPost',
        content: 'Ruang',
        x: 60,
        y: 330,
        width: 300,
        height: 44,
        rotation: 0,
        zIndex: 31,
        style: {
          fontFamily: 'Oswald',
          fontSize: 20,
          wrapText: true,
          color: '#064E3B',
        },
      },
    ];

    const canvasHtml = renderToStaticMarkup(
      React.createElement(CardStudioCanvas, {
        elements: extraElements,
        side: 'front',
        context: {
          recipient: examRec,
          customization: {
            cardKind: 'participant',
            roleCategory: 'panitia',
            templateId: tpl.id,
            orientation: 'landscape',
            sizePreset: 'cr80',
            paletteId: tpl.defaultPaletteId,
            cardTitle: 'KARTU PESERTA UJIAN',
            eventSubtitle: 'Depok',
            validUntil: 'Juni 2027',
            issuePlaceDate: 'Depok',
            showSignature: true,
            showQrCode: true,
            showBackSide: true,
            backHeading: 'Ketentuan',
            backRules: tpl.defaultBackRules,
            returnNote: '',
          },
          institutionProfile: profile,
          academicYear: state.settings.academicYear,
        },
        interactive: true,
        selectedElementId: 'test-room-field',
      })
    );

    expect(canvasHtml).toContain('Ruang 07 · Gedung Timur');
    expect(canvasHtml).toContain('Tarik untuk memutar elemen');
    expect(canvasHtml).toContain('ew-resize');
    expect(canvasHtml).toContain('ns-resize');
  });

  it('4. SchoolCardsScreen & GlobalIdentityModal merender dropdown identitas terpadu & toolbar Canva tanpa kehilangan fitur utama', () => {
    const state = createDemoState();
    const html = renderToStaticMarkup(React.createElement(SchoolCardsScreen, { state }));

    expect(html).toContain('Dropdown Identitas Pemegang Kartu');
    expect(html).toContain('Kartu Pelajar (Neon)');
    expect(html).toContain('Peserta Ujian &amp; Lomba');
    expect(html).toContain('Panitia / Acara');
    expect(html).toContain('Edit Data');
    expect(html).toContain('Identitas Baru');
    expect(html).toContain('+ Kata Baru');
    expect(html).toContain('+ Bentuk');
    expect(html).toContain('+ Garis');
    expect(html).toContain('Identitas Global');
    expect(html).toContain('Elemen &amp; Tambah');
    // Preserve Phase 23/26 assertions
    expect(html).toContain('Guilloche Security Vector');
    expect(html).toContain('Koleksi Template Unggahan Madrasah (6 Desain Resmi)');

    const modalHtml = renderToStaticMarkup(
      React.createElement(GlobalIdentityModal, {
        initialIdentity: SAMPLE_GLOBAL_EXAM,
        onSave: () => undefined,
        onClose: () => undefined,
      })
    );
    expect(modalHtml).toContain('Edit Identitas Kartu Global');
    expect(modalHtml).toContain('Ruang Ujian');
    expect(modalHtml).toContain('Golongan Darah');
    expect(modalHtml).toContain('Nadia Safira Rahmah');
  });

  it('5. Ekspor PDF satuan mendukung GlobalCardIdentity, wrapText, underline & garis bentuk tanpa menulis file ke disk', async () => {
    const state = createDemoState();
    const rootBefore = new Set(fs.readdirSync(process.cwd()));
    const rec = recipientFromGlobalIdentity(SAMPLE_GLOBAL_EXAM, state.settings.schoolName);
    const tpl = getTemplateById('uploaded-portrait-navy-green');
    const custom: CardCustomization = {
      cardKind: 'participant',
      roleCategory: 'panitia',
      templateId: tpl.id,
      orientation: 'landscape',
      sizePreset: 'cr80',
      paletteId: tpl.defaultPaletteId,
      cardTitle: 'KARTU PESERTA UJIAN',
      eventSubtitle: 'Depok',
      validUntil: 'Juni 2027',
      issuePlaceDate: 'Depok',
      showSignature: true,
      showQrCode: true,
      showBackSide: true,
      backHeading: 'Tata Tertib',
      backRules: tpl.defaultBackRules,
      returnNote: '',
    };
    const preset = getPresetElementsForTemplate(tpl.id, 'landscape');
    const frontElements: CardElementSchema[] = [
      ...preset.frontElements,
      {
        id: 'pdf-line',
        type: 'shape',
        content: '',
        x: 50,
        y: 250,
        width: 300,
        height: 8,
        rotation: 0,
        zIndex: 25,
        style: { shapeVariant: 'line', backgroundColor: '#064E3B', borderWidth: 3 },
      },
      {
        id: 'pdf-wrap-text',
        type: 'text',
        content: 'Catatan Khusus Peserta Ujian Madrasah Terpadu',
        x: 50,
        y: 270,
        width: 220,
        height: 60,
        rotation: 0,
        zIndex: 26,
        style: {
          fontFamily: 'Montserrat',
          fontSize: 18,
          wrapText: true,
          textDecoration: 'underline',
          color: '#064E3B',
        },
      },
    ];

    const doc = await exportCardsSinglePagePDF([rec], custom, state.settings, {
      frontElements,
      backElements: preset.backElements,
      skipSave: true,
    });
    const bytes = new Uint8Array(doc.output('arraybuffer'));
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
    expect(doc.getNumberOfPages()).toBe(2);

    const rootAfter = fs.readdirSync(process.cwd());
    expect(rootAfter.filter((f) => !rootBefore.has(f) && f.endsWith('.pdf'))).toEqual([]);
  });
});
