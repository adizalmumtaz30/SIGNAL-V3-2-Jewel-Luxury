import type {
  CardColorPalette,
  CardCustomization,
  CardElementSchema,
  CardRecipient,
  InstitutionProfile,
} from '../domain/cards/types';

export interface BarcodeBar {
  x: number;
  width: number;
}

/**
 * Generates deterministic high-contrast vertical bar geometry (Code-128 visual rhythm
 * with quiet zones + start/stop guard bars) so barcode SVG & PDF canvas render identically.
 */
export function generateBarcodeBars(rawValue: string): {
  totalUnits: number;
  bars: BarcodeBar[];
} {
  const clean = (rawValue || 'SAKALA-2026').trim().slice(0, 28) || 'SAKALA-2026';
  const widths: number[] = [];

  // Start Code-B guard pattern
  widths.push(2, 1, 1, 2, 1, 4);

  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    // Produce balanced 3-bar + 3-space sequence totaling 11 modules per character
    const b1 = ((code >> 0) % 3) + 1;
    const s1 = ((code >> 2) % 2) + 1;
    const b2 = ((code >> 3) % 3) + 1;
    const s2 = ((code >> 5) % 2) + 1;
    const b3 = Math.max(1, 11 - (b1 + s1 + b2 + s2 + 1));
    const s3 = 1;
    widths.push(b1, s1, b2, s2, b3, s3);
  }

  // Check digit + Stop guard pattern
  const sum = clean.split('').reduce((acc, ch, idx) => acc + ch.charCodeAt(0) * (idx + 1), 0);
  widths.push(((sum % 3) + 1), 1, 2, 1, 2, 2, 2, 1, 1, 2, 2);

  const bars: BarcodeBar[] = [];
  let cursor = 0;
  for (let idx = 0; idx < widths.length; idx += 1) {
    const w = widths[idx]!;
    if (idx % 2 === 0) {
      bars.push({ x: cursor, width: w });
    }
    cursor += w;
  }

  return { totalUnits: cursor, bars };
}

export type BiodataIconKind =
  | 'user'
  | 'pin'
  | 'calendar'
  | 'card'
  | 'grad'
  | 'home';

export interface StructuredBiodataRow {
  label: string;
  value: string;
  icon: BiodataIconKind;
}

export function buildStructuredBiodataRows(params: {
  variant:
    | 'auto'
    | 'full6'
    | 'full7'
    | 'exam5'
    | 'committee4'
    | 'teacher5'
    | 'compact4'
    | 'compact3'
    | 'combined5';
  recipient: CardRecipient;
  customization: CardCustomization;
  academicYear: string;
}): StructuredBiodataRow[] {
  const { variant, recipient, customization, academicYear } = params;
  const activeKind = recipient.cardKind ?? customization.cardKind;

  const resolvedVariant =
    variant === 'auto'
      ? activeKind === 'participant'
        ? 'exam5'
        : activeKind === 'committee'
        ? 'committee4'
        : activeKind === 'teacher'
        ? 'teacher5'
        : recipient.guardianPhone || recipient.bloodType
        ? 'full7'
        : 'full6'
      : variant;

  const birthPlace =
    recipient.birthPlace?.trim() ||
    recipient.birthLine?.split(',')[0]?.trim() ||
    'Depok';
  const birthDate =
    recipient.birthDate?.trim() ||
    (recipient.birthLine?.includes(',')
      ? recipient.birthLine.split(',').slice(1).join(',').trim()
      : '—');
  const combinedBirth =
    recipient.birthLine?.trim() ||
    [birthPlace, birthDate].filter((s) => s && s !== '—').join(', ') ||
    '—';

  const idLabel =
    recipient.nis && recipient.nisn
      ? 'NIS / NISN'
      : recipient.primaryIdLabel || 'NIS / NISN';
  const idValue =
    recipient.nis && recipient.nisn
      ? `${recipient.nis} / ${recipient.nisn}`
      : recipient.primaryIdValue || '—';

  const classVal =
    recipient.className?.trim() ||
    recipient.badgeText?.replace(/^Kelas\s+/i, '').trim() ||
    recipient.secondaryValue ||
    '—';
  const addressVal =
    recipient.addressShort?.trim() ||
    recipient.metaLine?.replace(/\s*·\s*Wali:.*$/i, '').trim() ||
    'Depok, Jawa Barat';

  if (resolvedVariant === 'compact3') {
    return [
      { label: recipient.primaryIdLabel || 'NISN', value: recipient.primaryIdValue || '—', icon: 'user' },
      { label: 'Kelas', value: classVal, icon: 'grad' },
      { label: 'Tahun Ajaran', value: academicYear || '2025 / 2026', icon: 'calendar' },
    ];
  }

  if (resolvedVariant === 'compact4') {
    return [
      { label: 'Nama', value: recipient.fullName || '—', icon: 'user' },
      { label: recipient.primaryIdLabel || 'NISN', value: recipient.primaryIdValue || '—', icon: 'card' },
      { label: 'Kelas', value: classVal, icon: 'grad' },
      { label: 'Tahun Ajaran', value: academicYear || '2025 / 2026', icon: 'calendar' },
    ];
  }

  if (resolvedVariant === 'combined5') {
    return [
      { label: 'Nama', value: recipient.fullName || '—', icon: 'user' },
      { label: 'Tempat, Tgl. Lahir', value: combinedBirth, icon: 'pin' },
      { label: idLabel, value: idValue, icon: 'card' },
      { label: 'Kelas', value: classVal, icon: 'grad' },
      { label: 'Alamat', value: addressVal, icon: 'home' },
    ];
  }

  if (resolvedVariant === 'exam5') {
    return [
      { label: 'Nama Peserta', value: recipient.fullName || '—', icon: 'user' },
      { label: recipient.primaryIdLabel || 'No. Peserta', value: recipient.primaryIdValue || '—', icon: 'card' },
      { label: 'Kelas / Unit', value: classVal, icon: 'grad' },
      { label: 'Ruang Ujian', value: recipient.examRoomOrPost || recipient.secondaryValue || 'Ruang 01', icon: 'pin' },
      { label: 'Sesi / Periode', value: recipient.sessionOrShift || academicYear || '2025 / 2026', icon: 'calendar' },
    ];
  }

  if (resolvedVariant === 'committee4') {
    return [
      { label: 'Nama Lengkap', value: recipient.fullName || '—', icon: 'user' },
      { label: recipient.primaryIdLabel || 'ID Panitia', value: recipient.primaryIdValue || '—', icon: 'card' },
      { label: 'Jabatan', value: recipient.roleOrPosition || recipient.badgeText || 'Panitia', icon: 'grad' },
      { label: 'Bidang / Pos', value: recipient.examRoomOrPost || classVal || 'Sekretariat', icon: 'pin' },
    ];
  }

  if (resolvedVariant === 'teacher5') {
    return [
      { label: 'Nama Guru', value: recipient.fullName || '—', icon: 'user' },
      { label: recipient.primaryIdLabel || 'NIP / NPK', value: recipient.primaryIdValue || '—', icon: 'card' },
      { label: 'Kode / Mapel', value: classVal, icon: 'grad' },
      { label: 'Jabatan', value: recipient.roleOrPosition || recipient.badgeText || 'Dewan Guru', icon: 'pin' },
      { label: 'Kontak', value: recipient.guardianPhone || academicYear || 'Pendidik Aktif', icon: 'home' },
    ];
  }

  if (resolvedVariant === 'full7') {
    const extraLabel = recipient.bloodType ? 'Gol. Darah / HP' : 'Wali / Kontak';
    const extraVal = [
      recipient.bloodType ? `Gol. ${recipient.bloodType}` : '',
      recipient.guardianLine ? recipient.guardianLine : '',
      recipient.guardianPhone ? recipient.guardianPhone : '',
    ]
      .filter(Boolean)
      .join(' · ') || '—';
    return [
      { label: 'Nama', value: recipient.fullName || '—', icon: 'user' },
      { label: 'Tempat Lahir', value: birthPlace, icon: 'pin' },
      { label: 'Tanggal Lahir', value: birthDate, icon: 'calendar' },
      { label: idLabel, value: idValue, icon: 'card' },
      { label: 'Kelas', value: classVal, icon: 'grad' },
      { label: 'Alamat', value: addressVal, icon: 'home' },
      { label: extraLabel, value: extraVal, icon: 'card' },
    ];
  }

  // full6
  return [
    { label: 'Nama', value: recipient.fullName || '—', icon: 'user' },
    { label: 'Tempat Lahir', value: birthPlace, icon: 'pin' },
    { label: 'Tanggal Lahir', value: birthDate, icon: 'calendar' },
    { label: idLabel, value: idValue, icon: 'card' },
    { label: 'Kelas', value: classVal, icon: 'grad' },
    { label: 'Alamat', value: addressVal, icon: 'home' },
  ];
}

export function resolveElementWithPalette(
  el: CardElementSchema,
  palette: CardColorPalette,
  templateId: string
): CardElementSchema {
  const isUploadedTemplate = templateId.startsWith('uploaded-');
  const hasThemeRole = Boolean(el.style.themeRole);
  if (!isUploadedTemplate && !hasThemeRole) {
    return el;
  }

  const nextStyle = { ...el.style };
  if (el.type === 'svg_decor') {
    nextStyle.accentColor = palette.primary;
    nextStyle.secondaryColor = palette.accent;
    nextStyle.surfaceColor = palette.surface;
    return { ...el, style: nextStyle };
  }

  if (el.type === 'biodata_list' || el.type === 'rules_list') {
    nextStyle.accentColor = palette.primary;
    nextStyle.secondaryColor = palette.accent;
    nextStyle.color = el.style.themeRole === 'ink' ? palette.ink : el.style.color || palette.ink;
    return { ...el, style: nextStyle };
  }

  switch (el.style.themeRole) {
    case 'primary':
      if (el.type === 'badge' || el.type === 'shape') {
        nextStyle.backgroundColor = palette.primary;
      } else {
        nextStyle.color = palette.primary;
      }
      if (el.style.borderColor) {
        nextStyle.borderColor = palette.accent;
      }
      break;
    case 'secondary':
      if (el.type === 'badge' || el.type === 'shape') {
        nextStyle.backgroundColor = palette.secondary;
      } else {
        nextStyle.color = palette.secondary;
      }
      break;
    case 'accent':
      if (el.type === 'shape') {
        nextStyle.backgroundColor = palette.accent;
      } else if (el.type === 'photo' || el.type === 'qrcode') {
        nextStyle.borderColor = palette.accent;
      } else {
        nextStyle.color = palette.accent;
      }
      break;
    case 'surface':
      nextStyle.backgroundColor = palette.surface;
      break;
    case 'ink':
      nextStyle.color = palette.ink;
      break;
  }

  return { ...el, style: nextStyle };
}

export function resolveWebsiteDisplay(
  customization: CardCustomization,
  institutionProfile: InstitutionProfile
): string {
  if (customization.websiteUrl?.trim()) return customization.websiteUrl.trim();
  const slug = institutionProfile.institutionName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  if (slug.includes('darut') || slug.includes('husaini')) {
    return 'www.mts-daruttafsir.sch.id';
  }
  return `www.${slug || 'madrasah'}.sch.id`;
}
