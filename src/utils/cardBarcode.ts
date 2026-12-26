import type {
  BiodataFieldConfig,
  BiodataFieldKey,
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
  key?: BiodataFieldKey;
}

export const BIODATA_FIELD_CATALOG: ReadonlyArray<{
  key: BiodataFieldKey;
  defaultLabel: string;
  icon: BiodataIconKind;
}> = [
  { key: 'fullName', defaultLabel: 'Nama', icon: 'user' },
  { key: 'birthPlace', defaultLabel: 'Tempat Lahir', icon: 'pin' },
  { key: 'birthDate', defaultLabel: 'Tanggal Lahir', icon: 'calendar' },
  { key: 'birthCombined', defaultLabel: 'Tempat, Tgl. Lahir', icon: 'pin' },
  { key: 'primaryId', defaultLabel: 'NIS / NISN', icon: 'card' },
  { key: 'secondaryId', defaultLabel: 'ID Sekunder', icon: 'card' },
  { key: 'className', defaultLabel: 'Kelas', icon: 'grad' },
  { key: 'address', defaultLabel: 'Alamat', icon: 'home' },
  { key: 'guardianName', defaultLabel: 'Nama Wali', icon: 'user' },
  { key: 'guardianPhone', defaultLabel: 'No. HP Wali', icon: 'card' },
  { key: 'bloodType', defaultLabel: 'Gol. Darah', icon: 'user' },
  { key: 'examRoom', defaultLabel: 'Ruang / Pos', icon: 'pin' },
  { key: 'session', defaultLabel: 'Sesi / Shift', icon: 'calendar' },
  { key: 'role', defaultLabel: 'Jabatan / Peran', icon: 'grad' },
  { key: 'academicYear', defaultLabel: 'Tahun Ajaran', icon: 'calendar' },
  { key: 'validUntil', defaultLabel: 'Berlaku Hingga', icon: 'calendar' },
];

export type BiodataVariantOption =
  | 'auto'
  | 'full6'
  | 'full7'
  | 'portrait5'
  | 'exam5'
  | 'committee4'
  | 'teacher5'
  | 'compact4'
  | 'compact3'
  | 'combined5';

export function resolveBiodataVariant(
  variant: BiodataVariantOption,
  activeKind?: string,
  recipient?: Pick<CardRecipient, 'guardianPhone' | 'bloodType'>
): Exclude<BiodataVariantOption, 'auto'> {
  if (variant !== 'auto') return variant;
  if (activeKind === 'participant') return 'exam5';
  if (activeKind === 'committee') return 'committee4';
  if (activeKind === 'teacher') return 'teacher5';
  return recipient?.guardianPhone || recipient?.bloodType ? 'full7' : 'full6';
}

export function getDefaultBiodataFieldsForVariant(
  variant: BiodataVariantOption,
  activeKind?: string,
  recipient?: Pick<CardRecipient, 'guardianPhone' | 'bloodType'>
): BiodataFieldConfig[] {
  const resolved = resolveBiodataVariant(variant, activeKind, recipient);
  let enabledKeys: BiodataFieldKey[];
  switch (resolved) {
    case 'compact3':
      enabledKeys = ['primaryId', 'className', 'academicYear'];
      break;
    case 'compact4':
      enabledKeys = ['fullName', 'primaryId', 'className', 'academicYear'];
      break;
    case 'portrait5':
      enabledKeys = ['birthPlace', 'birthDate', 'primaryId', 'className', 'address'];
      break;
    case 'combined5':
      enabledKeys = ['fullName', 'birthCombined', 'primaryId', 'className', 'address'];
      break;
    case 'exam5':
      enabledKeys = ['fullName', 'primaryId', 'className', 'examRoom', 'session'];
      break;
    case 'committee4':
      enabledKeys = ['fullName', 'primaryId', 'role', 'examRoom'];
      break;
    case 'teacher5':
      enabledKeys = ['fullName', 'primaryId', 'className', 'role', 'guardianPhone'];
      break;
    case 'full7':
      enabledKeys = [
        'fullName',
        'birthPlace',
        'birthDate',
        'primaryId',
        'className',
        'address',
        'guardianPhone',
      ];
      break;
    default:
      enabledKeys = ['fullName', 'birthPlace', 'birthDate', 'primaryId', 'className', 'address'];
  }

  const ordered: BiodataFieldConfig[] = enabledKeys.map((key) => ({
    key,
    enabled: true,
    label: BIODATA_FIELD_CATALOG.find((c) => c.key === key)?.defaultLabel,
  }));
  for (const item of BIODATA_FIELD_CATALOG) {
    if (!enabledKeys.includes(item.key)) {
      ordered.push({ key: item.key, enabled: false, label: item.defaultLabel });
    }
  }
  return ordered;
}

export function buildStructuredBiodataRows(params: {
  variant: BiodataVariantOption;
  recipient: CardRecipient;
  customization: CardCustomization;
  academicYear: string;
  customFields?: BiodataFieldConfig[];
}): StructuredBiodataRow[] {
  const { variant, recipient, customization, academicYear, customFields } = params;
  const activeKind = recipient.cardKind ?? customization.cardKind;

  const resolvedVariant = resolveBiodataVariant(variant, activeKind, recipient);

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

  // Custom user-selected & reordered biodata fields take priority
  if (customFields && customFields.length > 0) {
    const enabled = customFields.filter((f) => f.enabled);
    const catalogMap = new Map(BIODATA_FIELD_CATALOG.map((c) => [c.key, c]));
    return enabled.map((cfg) => {
      const meta = catalogMap.get(cfg.key);
      let label = cfg.label?.trim() || meta?.defaultLabel || cfg.key;
      let value = '—';
      const icon: BiodataIconKind = meta?.icon || 'card';
      switch (cfg.key) {
        case 'fullName':
          value = recipient.fullName || '—';
          break;
        case 'birthPlace':
          value = birthPlace;
          break;
        case 'birthDate':
          value = birthDate;
          break;
        case 'birthCombined':
          value = combinedBirth;
          break;
        case 'primaryId':
          if (!cfg.label?.trim()) label = idLabel;
          value = idValue;
          break;
        case 'secondaryId':
          if (!cfg.label?.trim()) label = recipient.secondaryLabel || 'ID Sekunder';
          value = recipient.secondaryValue || recipient.nis || '—';
          break;
        case 'className':
          value = classVal;
          break;
        case 'address':
          value = addressVal;
          break;
        case 'guardianName':
          value = recipient.guardianLine || '—';
          break;
        case 'guardianPhone':
          value = recipient.guardianPhone || '—';
          break;
        case 'bloodType':
          value = recipient.bloodType ? `Gol. ${recipient.bloodType}` : '—';
          break;
        case 'examRoom':
          value = recipient.examRoomOrPost || '—';
          break;
        case 'session':
          value = recipient.sessionOrShift || '—';
          break;
        case 'role':
          value = recipient.roleOrPosition || recipient.badgeText || '—';
          break;
        case 'academicYear':
          value = academicYear || '2026/2027';
          break;
        case 'validUntil':
          value = recipient.validUntilOverride || customization.validUntil || '—';
          break;
      }
      return { key: cfg.key, label, value, icon };
    });
  }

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

  if (resolvedVariant === 'portrait5') {
    return [
      { label: 'Tempat Lahir', value: birthPlace, icon: 'user' },
      { label: 'Tanggal Lahir', value: birthDate, icon: 'calendar' },
      { label: idLabel, value: idValue, icon: 'card' },
      { label: 'Kelas', value: classVal, icon: 'grad' },
      { label: 'Alamat', value: addressVal, icon: 'home' },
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
    if (!hasThemeRole) return el;
    nextStyle.accentColor = palette.primary;
    nextStyle.secondaryColor = palette.accent;
    nextStyle.tertiaryColor = palette.secondary;
    nextStyle.surfaceColor = palette.surface;
    return { ...el, style: nextStyle };
  }

  if (el.type === 'biodata_list' || el.type === 'rules_list') {
    if (!hasThemeRole) return el;
    nextStyle.accentColor =
      el.style.themeRole === 'secondary' ? palette.secondary : palette.primary;
    nextStyle.secondaryColor = palette.accent;
    nextStyle.color =
      el.style.themeRole === 'ink' || el.style.themeRole === 'secondary'
        ? palette.ink
        : el.style.color || palette.ink;
    return { ...el, style: nextStyle };
  }

  switch (el.style.themeRole) {
    case 'primary':
      if (el.type === 'badge' || el.type === 'shape') {
        nextStyle.backgroundColor = palette.primary;
      } else {
        nextStyle.color = palette.primary;
      }
      if (el.style.borderColor && el.style.borderColor !== '#FFFFFF' && !el.style.borderColor.startsWith('rgba(255,255,255')) {
        nextStyle.borderColor = palette.accent;
      }
      break;
    case 'secondary':
      if (el.type === 'badge' || el.type === 'shape') {
        nextStyle.backgroundColor = palette.secondary;
      } else {
        nextStyle.color = palette.secondary;
      }
      if (el.style.borderColor && el.style.borderColor !== '#FFFFFF' && !el.style.borderColor.startsWith('rgba(255,255,255')) {
        nextStyle.borderColor = palette.accent;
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
  return `www.${slug || 'madrasah'}.sch.id`;
}
