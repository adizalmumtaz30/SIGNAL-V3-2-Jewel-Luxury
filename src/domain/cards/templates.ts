import type {
  CardColorPalette,
  CardElementSchema,
  CardKind,
  CardOrientation,
  CardSizePreset,
  CardTemplateDefinition,
  CardTemplateId,
  RoleCategory,
} from './types';
import { UPLOADED_MADRASAH_TEMPLATES } from './uploadedMadrasahTemplates';

export { UPLOADED_MADRASAH_TEMPLATES };

// Standard CR80 at 300 DPI
export const CR80_PORTRAIT_PX = { width: 638, height: 1011 } as const;
export const CR80_LANDSCAPE_PX = { width: 1011, height: 638 } as const;

export function getCanvasDimensionsPx(orientation: CardOrientation): {
  width: number;
  height: number;
} {
  return orientation === 'landscape' ? CR80_LANDSCAPE_PX : CR80_PORTRAIT_PX;
}

export const CARD_DIMENSIONS_MM: Record<
  CardSizePreset,
  { label: string; shortLabel: string; widthMm: number; heightMm: number }
> = {
  cr80: {
    label: 'CR-80 Standar Cetak PVC 300 DPI (85,6 × 54 mm)',
    shortLabel: 'CR-80 (85,6 × 54 mm)',
    widthMm: 85.6,
    heightMm: 54,
  },
  lanyard_90x125: {
    label: 'ID Card Lanyard B3 (90 × 125 mm)',
    shortLabel: 'Lanyard (90 × 125 mm)',
    widthMm: 90,
    heightMm: 125,
  },
  a6: {
    label: 'Kartu Acara A6 (105 × 148 mm)',
    shortLabel: 'A6 (105 × 148 mm)',
    widthMm: 105,
    heightMm: 148,
  },
};

export const CARD_COLOR_PALETTES: CardColorPalette[] = [
  {
    id: 'emerald-sakala',
    name: 'SAKALA Deep Emerald',
    primary: '#064E3B',
    secondary: '#047857',
    accent: '#D4AF37',
    surface: '#F8FAF7',
    ink: '#0F2922',
  },
  {
    id: 'editorial-cobalt',
    name: 'Studio Cobalt',
    primary: '#1E3A8A',
    secondary: '#2563EB',
    accent: '#F59E0B',
    surface: '#F8FAFC',
    ink: '#0F172A',
  },
  {
    id: 'executive-obsidian',
    name: 'Executive Gold Noir',
    primary: '#0B1120',
    secondary: '#1E293B',
    accent: '#D4AF37',
    surface: '#0B1120',
    ink: '#F8FAFC',
    isDark: true,
  },
  {
    id: 'swiss-slate',
    name: 'Swiss Porcelain',
    primary: '#0F172A',
    secondary: '#334155',
    accent: '#064E3B',
    surface: '#FFFFFF',
    ink: '#0F172A',
  },
  {
    id: 'brutalist-citrus',
    name: 'Event Ember & Cream',
    primary: '#064E3B',
    secondary: '#115E59',
    accent: '#F59E0B',
    surface: '#FAF8F2',
    ink: '#0F2922',
  },
  {
    id: 'heritage-burgundy',
    name: 'Academic Crimson',
    primary: '#7B0E20',
    secondary: '#9E1328',
    accent: '#D4AF37',
    surface: '#FCF7EE',
    ink: '#291515',
  },
  {
    id: 'navy-madrasah-green',
    name: 'Navy & Hijau Madrasah',
    primary: '#062B54',
    secondary: '#0B8F2D',
    accent: '#6DC41A',
    surface: '#F7FAFD',
    ink: '#0B2542',
  },
];

export const CARD_KIND_META: Record<
  CardKind,
  { label: string; roleCategory: RoleCategory; defaultTitle: string; backHeading: string }
> = {
  student: {
    label: 'Kartu Pelajar',
    roleCategory: 'pelajar',
    defaultTitle: 'KARTU TANDA PELAJAR',
    backHeading: 'Tata Tertib Pemegang Kartu',
  },
  teacher: {
    label: 'Kartu Guru & Tendik',
    roleCategory: 'guru',
    defaultTitle: 'KARTU IDENTITAS PENDIDIK',
    backHeading: 'Keterangan Identitas Resmi',
  },
  committee: {
    label: 'Kartu Panitia',
    roleCategory: 'panitia',
    defaultTitle: 'KARTU PANITIA KEGIATAN',
    backHeading: 'Tugas & Ketentuan Panitia',
  },
  participant: {
    label: 'Kartu Peserta',
    roleCategory: 'pelajar',
    defaultTitle: 'KARTU PESERTA KEGIATAN',
    backHeading: 'Tata Tertib Peserta',
  },
  library: {
    label: 'Kartu Perpustakaan / Izin',
    roleCategory: 'pelajar',
    defaultTitle: 'KARTU ANGGOTA PERPUSTAKAAN',
    backHeading: 'Ketentuan Peminjaman & Akses',
  },
  custom: {
    label: 'Kartu Program Kustom',
    roleCategory: 'panitia',
    defaultTitle: 'KARTU IDENTITAS PROGRAM',
    backHeading: 'Ketentuan Penggunaan Kartu',
  },
};

export const ROLE_DEFAULT_RULES: Record<RoleCategory, string[]> = {
  pelajar: [
    'Kartu ini merupakan identitas resmi peserta didik aktif di lingkungan madrasah/sekolah.',
    'Wajib dibawa dan ditunjukkan saat kegiatan belajar, ujian, dan layanan perpustakaan.',
    'Dilarang meminjamkan, mengubah data, atau menyalahgunakan kartu kepada pihak lain.',
    'Apabila menemukan kartu ini, harap segera mengembalikan ke kantor tata usaha madrasah.',
  ],
  guru: [
    'Kartu identitas resmi Dewan Pendidik & Tenaga Kependidikan madrasah yang bertugas aktif.',
    'Digunakan untuk identifikasi kedinasan, akses ruang guru, dan kegiatan resmi lembaga.',
    'Segera laporkan ke bagian kepegawaian/tata usaha apabila kartu hilang atau rusak.',
    'Penemu kartu di luar lingkungan madrasah dimohon mengembalikan ke alamat lembaga.',
  ],
  panitia: [
    'Wajib dikenakan selama bertugas di area kegiatan berlangsung untuk identifikasi cepat.',
    'Panitia bertugas menjaga kelancaran acara, ketertiban, dan mendampingi peserta dengan santun.',
    'Kartu hanya berlaku selama rangkaian acara pada periode tanggal yang tertera.',
    'Hubungi sekretariat panitia atau pos koordinator apabila memerlukan bantuan darurat.',
  ],
};

export const CARD_TEMPLATES: CardTemplateDefinition[] = [];

export const ALL_CARD_TEMPLATES: CardTemplateDefinition[] = [
  ...UPLOADED_MADRASAH_TEMPLATES,
  ...CARD_TEMPLATES,
];

export function cloneElements(elements: CardElementSchema[]): CardElementSchema[] {
  return elements.map((el) => ({
    ...el,
    style: { ...el.style },
  }));
}

export function getTemplateById(id: CardTemplateId | string): CardTemplateDefinition {
  return ALL_CARD_TEMPLATES.find((t) => t.id === id) ?? ALL_CARD_TEMPLATES[0]!;
}

export function getPresetElementsForTemplate(
  templateId: string,
  orientation: CardOrientation
): {
  template: CardTemplateDefinition;
  frontElements: CardElementSchema[];
  backElements: CardElementSchema[];
} {
  const template = getTemplateById(templateId);
  return {
    template,
    frontElements: cloneElements(
      orientation === 'landscape'
        ? template.landscapeFrontElements
        : template.portraitFrontElements
    ),
    backElements: cloneElements(
      orientation === 'landscape'
        ? template.landscapeBackElements
        : template.portraitBackElements
    ),
  };
}

export function getPaletteById(id: string, customPrimaryHex?: string): CardColorPalette {
  const found = CARD_COLOR_PALETTES.find((p) => p.id === id) ?? CARD_COLOR_PALETTES[0];
  if (customPrimaryHex && /^#[0-9A-Fa-f]{6}$/.test(customPrimaryHex.trim())) {
    return {
      ...found,
      primary: customPrimaryHex.trim(),
      secondary: customPrimaryHex.trim(),
    };
  }
  return found;
}
