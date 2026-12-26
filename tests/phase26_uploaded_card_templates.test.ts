import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createDemoState } from '../src/domain/seed';
import {
  CARD_TEMPLATES,
  CR80_LANDSCAPE_PX,
  CR80_PORTRAIT_PX,
  UPLOADED_MADRASAH_TEMPLATES,
  getCanvasDimensionsPx,
  getPaletteById,
  getPresetElementsForTemplate,
  getTemplateById,
} from '../src/domain/cards/templates';
import type {
  CardCustomization,
  StudentRecord,
  UploadedMadrasahTemplateId,
} from '../src/domain/cards/types';
import {
  buildStructuredBiodataRows,
  generateBarcodeBars,
  resolveElementWithPalette,
  resolveWebsiteDisplay,
} from '../src/utils/cardBarcode';
import {
  exportCardsA4MultiUpPDF,
  exportCardsSinglePagePDF,
  recipientFromStudent,
  resolveInstitutionProfileFromSettings,
} from '../src/utils/cardPdfExport';
import { CardStudioCanvas } from '../src/components/cards/CardStudioCanvas';
import { CardVisualRenderer } from '../src/components/cards/CardVisualRenderer';
import { SchoolCardsScreen } from '../src/components/cards/SchoolCardsScreen';

const SAMPLE_STUDENT: StudentRecord = {
  id: 'stu-madrasah-1',
  nis: '2026001',
  nisn: '0123456789',
  fullName: 'Sakala Aysar Sakhi Al-mumtaz',
  classId: 'cls-7a',
  className: '7A',
  gender: 'L',
  birthPlace: 'Depok',
  birthDate: '12 Agustus 2013',
  guardianName: 'H. Ahmad',
  guardianPhone: '',
  addressShort: 'Jl. Melati No. 25, Depok, Jawa Barat',
  photoDataUrl: '',
  status: 'active',
  academicYear: '2025 / 2026',
};

const UPLOADED_IDS: UploadedMadrasahTemplateId[] = [
  'uploaded-landscape-crimson-gold',
  'uploaded-portrait-navy-green',
  'uploaded-landscape-navy-green',
  'uploaded-portrait-chevron',
];

describe('4 Template Resmi Madrasah — Card Studio & Ekspor CR-80', () => {
  it('1. 4 template resmi terdaftar lengkap dalam Portrait (638x1011) dan Landscape (1011x638)', () => {
    expect(CARD_TEMPLATES.length).toBe(0);
    expect(UPLOADED_MADRASAH_TEMPLATES.length).toBe(4);
    expect(getCanvasDimensionsPx('portrait')).toEqual(CR80_PORTRAIT_PX);
    expect(getCanvasDimensionsPx('landscape')).toEqual(CR80_LANDSCAPE_PX);

    for (const id of UPLOADED_IDS) {
      const tpl = getTemplateById(id);
      expect(tpl.id).toBe(id);
      expect(tpl.supportedOrientations).toContain('portrait');
      expect(tpl.supportedOrientations).toContain('landscape');
      const expectedPalette = id.endsWith('navy-green')
        ? 'navy-madrasah-green'
        : 'heritage-burgundy';
      expect(tpl.defaultPaletteId).toBe(expectedPalette);

      const portrait = getPresetElementsForTemplate(id, 'portrait');
      const portraitDecor = portrait.frontElements.find((el) => el.type === 'svg_decor');
      expect(portraitDecor?.width).toBe(CR80_PORTRAIT_PX.width);
      expect(portraitDecor?.height).toBe(CR80_PORTRAIT_PX.height);
      expect(portrait.frontElements.some((el) => el.type === 'biodata_list')).toBe(true);
      expect(portrait.backElements.some((el) => el.type === 'rules_list')).toBe(true);
      expect(portrait.backElements.some((el) => el.type === 'qrcode')).toBe(true);

      const landscape = getPresetElementsForTemplate(id, 'landscape');
      const landscapeDecor = landscape.frontElements.find((el) => el.type === 'svg_decor');
      expect(landscapeDecor?.width).toBe(CR80_LANDSCAPE_PX.width);
      expect(landscapeDecor?.height).toBe(CR80_LANDSCAPE_PX.height);
      expect(landscape.frontElements.some((el) => el.type === 'biodata_list')).toBe(true);
      expect(landscape.backElements.some((el) => el.type === 'rules_list')).toBe(true);
      expect(landscape.backElements.some((el) => el.type === 'qrcode')).toBe(true);
    }
  });

  it('2. Pewarnaan dinamis palette (Crimson, Deep Emerald, Gold Noir, dan Custom Hex) mengubah SVG decor, biodata, dan rules secara akurat', () => {
    const preset = getPresetElementsForTemplate('uploaded-portrait-chevron', 'portrait');
    const emerald = getPaletteById('emerald-sakala');
    const obsidian = getPaletteById('executive-obsidian');
    const customHexPalette = getPaletteById('heritage-burgundy', '#1D4ED8');

    const recoloredEmerald = preset.frontElements.map((el) =>
      resolveElementWithPalette(el, emerald, 'uploaded-portrait-chevron')
    );
    const decorEmerald = recoloredEmerald.find((el) => el.type === 'svg_decor');
    expect(decorEmerald?.style.accentColor).toBe('#064E3B');
    expect(decorEmerald?.style.surfaceColor).toBe('#F8FAF7');

    const biodataObsidian = recoloredEmerald
      .filter((el) => el.type === 'biodata_list')
      .map((el) => resolveElementWithPalette(el, obsidian, 'uploaded-portrait-chevron'))[0];
    expect(biodataObsidian?.style.color).toBe('#F8FAFC');

    const customDecor = resolveElementWithPalette(
      preset.frontElements[0]!,
      customHexPalette,
      'uploaded-portrait-chevron'
    );
    expect(customDecor.style.accentColor).toBe('#1D4ED8');
  });

  it('3. Helper biodata terstruktur, generator barcode Code-128, dan fallback website bekerja deterministik', () => {
    const state = createDemoState();
    const recipient = recipientFromStudent(SAMPLE_STUDENT);
    const tpl = getTemplateById('uploaded-landscape-navy-green');
    const custom: CardCustomization = {
      cardKind: 'student',
      roleCategory: 'pelajar',
      templateId: tpl.id,
      orientation: 'landscape',
      sizePreset: 'cr80',
      paletteId: tpl.defaultPaletteId,
      cardTitle: tpl.defaultTitle,
      eventSubtitle: 'Depok - Jawa Barat',
      validUntil: 'Berlaku selama menjadi siswa',
      issuePlaceDate: 'Depok',
      showSignature: true,
      showQrCode: true,
      showBackSide: true,
      backHeading: 'Ketentuan Penggunaan :',
      backRules: tpl.defaultBackRules,
      returnNote: '',
      mottoText: 'Berilmu\nBerakhlak\nBerprestasi',
      websiteUrl: 'www.mts-daruttafsir.sch.id',
      showLanyardSlot: true,
    };

    const full6 = buildStructuredBiodataRows({
      variant: 'full6',
      recipient,
      customization: custom,
      academicYear: '2025 / 2026',
    });
    expect(full6).toHaveLength(6);
    expect(full6[0]!.value).toBe('Sakala Aysar Sakhi Al-mumtaz');
    expect(full6[3]!.label).toBe('NIS / NISN');
    expect(full6[3]!.value).toBe('2026001 / 0123456789');

    const compact3 = buildStructuredBiodataRows({
      variant: 'compact3',
      recipient,
      customization: custom,
      academicYear: '2025 / 2026',
    });
    expect(compact3).toHaveLength(3);
    expect(compact3[2]!.value).toBe('2025 / 2026');

    const portrait5 = buildStructuredBiodataRows({
      variant: 'portrait5',
      recipient,
      customization: custom,
      academicYear: '2025 / 2026',
    });
    expect(portrait5).toHaveLength(5);
    expect(portrait5[0]!.label).toBe('Tempat Lahir');
    expect(portrait5[4]!.label).toBe('Alamat');

    const barcode = generateBarcodeBars('MTSDTAH-0123456789');
    expect(barcode.totalUnits).toBeGreaterThan(80);
    expect(barcode.bars.length).toBeGreaterThan(20);

    const profile = resolveInstitutionProfileFromSettings(state.settings);
    expect(resolveWebsiteDisplay(custom, profile)).toBe('www.mts-daruttafsir.sch.id');
  });

  it('4. Keenam template unggahan & SchoolCardsScreen merender aman di SSR beserta elemen SVG, biodata, rules, QR, dan barcode', () => {
    const state = createDemoState();
    const recipient = recipientFromStudent(SAMPLE_STUDENT);
    const profile = resolveInstitutionProfileFromSettings({
      ...state.settings,
      schoolName: 'MTs Darut Tafsir Al-Husaini',
      address: 'Depok - Jawa Barat',
    });

    for (const id of UPLOADED_IDS) {
      const tpl = getTemplateById(id);
      const custom: CardCustomization = {
        cardKind: 'student',
        roleCategory: 'pelajar',
        templateId: tpl.id,
        orientation: tpl.defaultOrientation,
        sizePreset: 'cr80',
        paletteId: tpl.defaultPaletteId,
        cardTitle: 'KARTU PELAJAR',
        eventSubtitle: 'Depok - Jawa Barat',
        validUntil: 'Berlaku selama menjadi siswa',
        issuePlaceDate: 'Depok',
        showSignature: true,
        showQrCode: true,
        showBackSide: true,
        backHeading: 'Ketentuan Penggunaan :',
        backRules: tpl.defaultBackRules,
        returnNote: '',
        mottoText: 'Berilmu\nBerakhlak\nBerprestasi',
        websiteUrl: 'www.mts-daruttafsir.sch.id',
        showLanyardSlot: true,
      };

      const frontHtml = renderToStaticMarkup(
        React.createElement(CardVisualRenderer, {
          recipient,
          customization: custom,
          settings: state.settings,
          institutionProfile: profile,
          side: 'front',
        })
      );
      expect(frontHtml).toContain('Sakala Aysar Sakhi Al-mumtaz');
      expect(frontHtml).toContain('<svg');

      const backHtml = renderToStaticMarkup(
        React.createElement(CardVisualRenderer, {
          recipient,
          customization: custom,
          settings: state.settings,
          institutionProfile: profile,
          side: 'back',
        })
      );
      expect(backHtml).toContain('Kartu ini hanya berlaku');

      const preset = getPresetElementsForTemplate(tpl.id, tpl.defaultOrientation);
      const canvasBackHtml = renderToStaticMarkup(
        React.createElement(CardStudioCanvas, {
          elements: preset.backElements,
          side: 'back',
          context: {
            recipient,
            customization: custom,
            institutionProfile: profile,
            academicYear: state.settings.academicYear,
          },
          interactive: false,
        })
      );
      expect(canvasBackHtml).toContain('Wajib dibawa setiap saat di lingkungan madrasah.');
      expect(canvasBackHtml).toContain('tabular-nums');
    }

    const studioHtml = renderToStaticMarkup(
      React.createElement(SchoolCardsScreen, {
        state,
      })
    );
    expect(studioHtml).toContain('Koleksi Template Kartu (4 Desain Resmi)');
    expect(studioHtml).toContain('Kampus Merah &amp; Emas');
    expect(studioHtml).toContain('Lanyard Navy &amp; Hijau');
    expect(studioHtml).toContain('Kampus Navy &amp; Hijau');
    expect(studioHtml).toContain('Lanyard Chevron Heksagonal');
    expect(studioHtml).not.toContain('Madrasah Crest &amp; Pita Emas');
    expect(studioHtml).not.toContain('Tab Sudut &amp; Spina Geometris');
  });

  it('5. Ekspor PDF A4 & PDF Satuan pada template unggahan Portrait maupun Landscape menghasilkan PDF valid tanpa menulis file ke disk', async () => {
    const state = createDemoState();
    const recipient = recipientFromStudent(SAMPLE_STUDENT);
    const rootBefore = new Set(fs.readdirSync(process.cwd()));

    for (const templateId of [
      'uploaded-landscape-crimson-gold',
      'uploaded-portrait-chevron',
      'uploaded-landscape-navy-green',
    ] as const) {
      const tpl = getTemplateById(templateId);
      const custom: CardCustomization = {
        cardKind: 'student',
        roleCategory: 'pelajar',
        templateId: tpl.id,
        orientation: tpl.defaultOrientation,
        sizePreset: 'cr80',
        paletteId: 'emerald-sakala',
        cardTitle: 'KARTU PELAJAR',
        eventSubtitle: 'Depok - Jawa Barat',
        validUntil: 'Berlaku selama menjadi siswa',
        issuePlaceDate: 'Depok',
        showSignature: true,
        showQrCode: true,
        showBackSide: true,
        backHeading: 'Ketentuan Penggunaan :',
        backRules: tpl.defaultBackRules,
        returnNote: '',
        mottoText: 'Berilmu\nBerakhlak\nBerprestasi',
        websiteUrl: 'www.mts-daruttafsir.sch.id',
        showLanyardSlot: true,
      };

      const singleDoc = await exportCardsSinglePagePDF([recipient], custom, state.settings, {
        skipSave: true,
      });
      const singleBytes = new Uint8Array(singleDoc.output('arraybuffer'));
      expect(String.fromCharCode(...singleBytes.slice(0, 5))).toBe('%PDF-');
      expect(singleDoc.getNumberOfPages()).toBe(2);

      const multiDoc = await exportCardsA4MultiUpPDF([recipient], custom, state.settings, {
        skipSave: true,
      });
      const multiBytes = new Uint8Array(multiDoc.output('arraybuffer'));
      expect(String.fromCharCode(...multiBytes.slice(0, 5))).toBe('%PDF-');
      expect(multiDoc.getNumberOfPages()).toBe(2);
    }

    const rootAfter = fs.readdirSync(process.cwd());
    expect(rootAfter.filter((f) => !rootBefore.has(f) && f.endsWith('.pdf'))).toEqual([]);
  });
});
