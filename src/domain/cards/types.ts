export type StudentStatus = 'active' | 'graduated' | 'transferred';

export interface PhotoCrop {
  zoom: number;
  posX: number;
  posY: number;
}

export const DEFAULT_PHOTO_CROP: PhotoCrop = {
  zoom: 1,
  posX: 50,
  posY: 20,
};

export interface StudentRecord {
  id: string;
  nis: string;
  nisn: string;
  fullName: string;
  classId: string;
  className: string;
  gender: 'L' | 'P';
  birthPlace: string;
  birthDate: string;
  guardianName: string;
  guardianPhone: string;
  addressShort: string;
  photoDataUrl: string;
  photoCrop?: PhotoCrop;
  status: StudentStatus;
  academicYear: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type RoleCategory = 'pelajar' | 'guru' | 'panitia';

export type CardKind =
  | 'student'
  | 'teacher'
  | 'committee'
  | 'participant'
  | 'library'
  | 'custom';

export type CardOrientation = 'portrait' | 'landscape';

export type CardSizePreset = 'cr80' | 'lanyard_90x125' | 'a6';

export type UploadedMadrasahTemplateId =
  | 'uploaded-landscape-crimson-gold'
  | 'uploaded-portrait-chevron'
  | 'uploaded-portrait-navy-green'
  | 'uploaded-landscape-navy-green';

export type CardTemplateId = UploadedMadrasahTemplateId;

export type CardElementType =
  | 'text'
  | 'photo'
  | 'badge'
  | 'qrcode'
  | 'shape'
  | 'icon'
  | 'svg_decor'
  | 'signature'
  | 'biodata_list'
  | 'rules_list'
  | 'barcode';

export type CardIconName =
  | 'map-pin'
  | 'book-open'
  | 'feather'
  | 'graduation-cap'
  | 'shield-check'
  | 'star'
  | 'award'
  | 'phone'
  | 'mail'
  | 'globe'
  | 'calendar'
  | 'home'
  | 'user'
  | 'id-card'
  | 'school'
  | 'sparkles'
  | 'heart'
  | 'check-circle'
  | 'compass'
  | 'flag'
  | 'bookmark'
  | 'clock'
  | 'info'
  | 'qr-code';

export const CARD_ICON_OPTIONS: ReadonlyArray<{ value: CardIconName; label: string }> = [
  { value: 'map-pin', label: 'Pin Lokasi' },
  { value: 'book-open', label: 'Buku Terbuka' },
  { value: 'feather', label: 'Pena Bulu' },
  { value: 'graduation-cap', label: 'Toga' },
  { value: 'shield-check', label: 'Perisai' },
  { value: 'star', label: 'Bintang' },
  { value: 'award', label: 'Medali' },
  { value: 'phone', label: 'Telepon' },
  { value: 'mail', label: 'Email' },
  { value: 'globe', label: 'Website' },
  { value: 'calendar', label: 'Kalender' },
  { value: 'home', label: 'Rumah' },
  { value: 'user', label: 'Profil' },
  { value: 'id-card', label: 'Kartu ID' },
  { value: 'school', label: 'Sekolah' },
  { value: 'sparkles', label: 'Kilau' },
  { value: 'heart', label: 'Hati' },
  { value: 'check-circle', label: 'Centang' },
  { value: 'compass', label: 'Kompas' },
  { value: 'flag', label: 'Bendera' },
  { value: 'bookmark', label: 'Penanda' },
  { value: 'clock', label: 'Jam' },
  { value: 'info', label: 'Info' },
  { value: 'qr-code', label: 'Kode QR' },
];

export type CardTextEffect =
  | 'none'
  | 'shadow'
  | 'lift'
  | 'glow'
  | 'hollow'
  | 'splice'
  | 'echo'
  | 'background_pill';

export type CardBorderStyle = 'solid' | 'dashed' | 'dotted';

export type CardShadowPreset = 'none' | 'soft' | 'deep' | 'glow' | 'offset';

export type CardShapeVariant =
  | 'rect'
  | 'pill'
  | 'line'
  | 'dashed_line'
  | 'circle'
  | 'diamond'
  | 'frame'
  | 'hexagon_banner';

export type CardBindingKey =
  | 'fullName'
  | 'primaryIdLabel'
  | 'primaryIdValue'
  | 'primaryIdLine'
  | 'secondaryLabel'
  | 'secondaryValue'
  | 'badgeText'
  | 'metaLine'
  | 'birthLine'
  | 'guardianLine'
  | 'className'
  | 'academicYear'
  | 'cardTitle'
  | 'eventSubtitle'
  | 'validUntil'
  | 'issuePlaceDate'
  | 'institutionName'
  | 'subHeader'
  | 'leaderName'
  | 'leaderNip'
  | 'backHeading'
  | 'backRulesText'
  | 'returnNote'
  | 'qrPayload'
  | 'photoDataUrl'
  | 'logoUrl'
  | 'signatureUrl'
  | 'stampUrl'
  | 'mottoText'
  | 'secondaryMotto'
  | 'websiteUrl'
  | 'barcodeCode'
  | 'institutionAddress'
  | 'guardianPhone'
  | 'bloodType'
  | 'examRoomOrPost'
  | 'sessionOrShift'
  | 'roleOrPosition';

export type CardDecorVariant =
  | 'guilloche_wave'
  | 'rosette_seal'
  | 'mesh_aura_grain'
  | 'architectural_planes'
  | 'gold_corners'
  | 'heritage_crest'
  | 'swiss_grid_hairlines'
  | 'brutalist_stripes'
  | 'madrasah_portrait_crest_front'
  | 'madrasah_portrait_crest_back'
  | 'madrasah_landscape_sweep_front'
  | 'madrasah_landscape_sweep_back'
  | 'madrasah_landscape_minimal_front'
  | 'madrasah_landscape_minimal_back'
  | 'madrasah_landscape_split_front'
  | 'madrasah_landscape_split_back'
  | 'madrasah_portrait_chevron_front'
  | 'madrasah_portrait_chevron_back'
  | 'madrasah_landscape_spine_front'
  | 'madrasah_landscape_spine_back'
  | 'madrasah_portrait_navy_green_front'
  | 'madrasah_portrait_navy_green_back'
  | 'madrasah_landscape_navy_green_front'
  | 'madrasah_landscape_navy_green_back'
  | 'madrasah_landscape_crimson_gold_front'
  | 'madrasah_landscape_crimson_gold_back';

export const CARD_DECOR_OPTIONS: ReadonlyArray<{ value: CardDecorVariant; label: string }> = [
  { value: 'madrasah_landscape_crimson_gold_front', label: 'Kampus Merah & Emas (Depan)' },
  { value: 'madrasah_landscape_crimson_gold_back', label: 'Kampus Merah & Emas (Belakang)' },
  { value: 'madrasah_portrait_navy_green_front', label: 'Navy & Hijau Lanyard (Depan)' },
  { value: 'madrasah_portrait_navy_green_back', label: 'Navy & Hijau Lanyard (Belakang)' },
  { value: 'madrasah_landscape_navy_green_front', label: 'Navy & Hijau Kampus (Depan)' },
  { value: 'madrasah_landscape_navy_green_back', label: 'Navy & Hijau Kampus (Belakang)' },
  { value: 'madrasah_portrait_crest_front', label: 'Pita Emas Lanyard (Depan)' },
  { value: 'madrasah_portrait_crest_back', label: 'Pita Emas Lanyard (Belakang)' },
  { value: 'madrasah_landscape_sweep_front', label: 'Sweep Gelombang (Depan)' },
  { value: 'madrasah_landscape_sweep_back', label: 'Sweep Gelombang (Belakang)' },
  { value: 'madrasah_landscape_minimal_front', label: 'Minimalis Elegan (Depan)' },
  { value: 'madrasah_landscape_minimal_back', label: 'Minimalis Elegan (Belakang)' },
  { value: 'madrasah_landscape_split_front', label: 'Split Dua Warna (Depan)' },
  { value: 'madrasah_landscape_split_back', label: 'Split Dua Warna (Belakang)' },
  { value: 'madrasah_portrait_chevron_front', label: 'Chevron Lanyard (Depan)' },
  { value: 'madrasah_portrait_chevron_back', label: 'Chevron Lanyard (Belakang)' },
  { value: 'madrasah_landscape_spine_front', label: 'Garis Samping Spine (Depan)' },
  { value: 'madrasah_landscape_spine_back', label: 'Garis Samping Spine (Belakang)' },
  { value: 'guilloche_wave', label: 'Gelombang Guilloche' },
  { value: 'rosette_seal', label: 'Segel Rosette' },
  { value: 'mesh_aura_grain', label: 'Mesh Aura Halus' },
  { value: 'architectural_planes', label: 'Bidang Arsitektur' },
  { value: 'gold_corners', label: 'Sudut Emas Mewah' },
  { value: 'heritage_crest', label: 'Bingkai Heritage' },
  { value: 'swiss_grid_hairlines', label: 'Garis Swiss Grid' },
  { value: 'brutalist_stripes', label: 'Garis Diagonal Modern' },
];

export const CARD_FONT_OPTIONS = [
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans · Modern Bersih', category: 'Sans' },
  { value: 'Outfit', label: 'Outfit · Geometris Tegas', category: 'Sans' },
  { value: 'Manrope', label: 'Manrope · Korporat Rapi', category: 'Sans' },
  { value: 'DM Sans', label: 'DM Sans · Minimalis Ringan', category: 'Sans' },
  { value: 'Poppins', label: 'Poppins · Bulat Ramah', category: 'Sans' },
  { value: 'Montserrat', label: 'Montserrat · Kartu ID Resmi', category: 'Sans' },
  { value: 'Space Grotesk', label: 'Space Grotesk · Editorial Modern', category: 'Display' },
  { value: 'Bebas Neue', label: 'Bebas Neue · Judul Poster Tinggi', category: 'Display' },
  { value: 'Oswald', label: 'Oswald · Kartu Ujian & Panitia', category: 'Display' },
  { value: 'Playfair Display', label: 'Playfair Display · Serif Mewah', category: 'Serif' },
  { value: 'Cormorant Garamond', label: 'Cormorant Garamond · Serif Klasik', category: 'Serif' },
  { value: 'Lora', label: 'Lora · Serif Akademik', category: 'Serif' },
  { value: 'Fraunces', label: 'Fraunces · Editorial Klasik', category: 'Serif' },
  { value: 'Caveat', label: 'Caveat · Tulisan Tangan Natural', category: 'Skrip' },
  { value: 'Dancing Script', label: 'Dancing Script · Kaligrafi Elegan', category: 'Skrip' },
  { value: 'JetBrains Mono', label: 'JetBrains Mono · Kode & Nomor ID', category: 'Mono' },
] as const;

export type CardFontFamily = (typeof CARD_FONT_OPTIONS)[number]['value'] | string;

export type BiodataFieldKey =
  | 'fullName'
  | 'birthPlace'
  | 'birthDate'
  | 'birthCombined'
  | 'primaryId'
  | 'secondaryId'
  | 'className'
  | 'address'
  | 'guardianName'
  | 'guardianPhone'
  | 'bloodType'
  | 'examRoom'
  | 'session'
  | 'role'
  | 'academicYear'
  | 'validUntil';

export interface BiodataFieldConfig {
  key: BiodataFieldKey;
  enabled: boolean;
  label?: string;
}

export interface CardElementStyle {
  fontFamily?: CardFontFamily;
  fontSize?: number;
  minFontSize?: number;
  fontWeight?: number | string;
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline' | 'line-through';
  wrapText?: boolean;
  verticalAlign?: 'top' | 'middle' | 'bottom';
  color?: string;
  backgroundColor?: string;
  gradientColor?: string;
  gradientAngle?: number;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: CardBorderStyle;
  borderRadius?: number | string;
  textAlign?: 'left' | 'center' | 'right';
  letterSpacing?: string;
  textTransform?: 'none' | 'uppercase' | 'capitalize';
  lineHeight?: number;
  textEffect?: CardTextEffect;
  textStrokeColor?: string;
  textStrokeWidth?: number;
  textShadowColor?: string;
  textShadowBlur?: number;
  textShadowOffsetX?: number;
  textShadowOffsetY?: number;
  textBackgroundColor?: string;
  textBackgroundRadius?: number;
  textBackgroundPadding?: number;
  opacity?: number;
  boxShadow?: string;
  shadowPreset?: CardShadowPreset;
  shadowColor?: string;
  filterBlur?: number;
  backdropFilter?: string;
  mixBlendMode?: 'normal' | 'multiply' | 'screen' | 'overlay';
  paddingX?: number;
  paddingY?: number;
  maxLines?: number;
  decorVariant?: CardDecorVariant;
  hideBakedIcons?: boolean;
  accentColor?: string;
  secondaryColor?: string;
  tertiaryColor?: string;
  surfaceColor?: string;
  themeRole?: 'primary' | 'secondary' | 'accent' | 'surface' | 'ink';
  biodataVariant?:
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
  customBiodataFields?: BiodataFieldConfig[];
  showIcons?: boolean;
  iconName?: CardIconName;
  iconStrokeWidth?: number;
  iconFill?: boolean;
  labelWidth?: number;
  rowGap?: number;
  showBarcodeText?: boolean;
  showLanyardSlot?: boolean;
  isDark?: boolean;
  shapeVariant?: CardShapeVariant;
  qrForeground?: string;
  qrBackground?: string;
  objectFit?: 'cover' | 'contain';
  lockedAspect?: boolean;
}

export interface CardElementSchema {
  id: string;
  label?: string;
  type: CardElementType;
  bindingKey?: CardBindingKey;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
  locked?: boolean;
  hidden?: boolean;
  style: CardElementStyle;
}

export interface CardColorPalette {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  surface: string;
  ink: string;
  isDark?: boolean;
}

export interface CardTemplateDefinition {
  id: CardTemplateId;
  name: string;
  styleTag: string;
  inspirationSource: string;
  category: CardKind;
  roleCategory: RoleCategory;
  supportedKinds: CardKind[];
  supportedOrientations: CardOrientation[];
  defaultOrientation: CardOrientation;
  defaultSize: CardSizePreset;
  defaultTitle: string;
  defaultSubtitle: string;
  defaultPaletteId: string;
  surfaceBackground: string;
  isDark?: boolean;
  description: string;
  defaultBackRules: string[];
  portraitFrontElements: CardElementSchema[];
  portraitBackElements: CardElementSchema[];
  landscapeFrontElements: CardElementSchema[];
  landscapeBackElements: CardElementSchema[];
}

export interface CardTemplateRecord {
  id: string;
  name: string;
  styleTag: string;
  roleCategory: RoleCategory;
  orientation: CardOrientation;
  frontBackgroundUrl: string;
  backBackgroundUrl: string;
  frontElements: CardElementSchema[];
  backElements: CardElementSchema[];
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface InstitutionProfile {
  id: string;
  institutionName: string;
  subHeader: string;
  accentColor: string;
  leaderName: string;
  leaderNip: string;
  logoUrl: string;
  signatureUrl: string;
  stampUrl: string;
  updatedAt?: string | null;
}

export interface CardRecipient {
  id: string;
  cardKind?: CardKind;
  fullName: string;
  primaryIdLabel: string;
  primaryIdValue: string;
  secondaryLabel: string;
  secondaryValue: string;
  badgeText: string;
  metaLine: string;
  className?: string;
  birthLine?: string;
  birthPlace?: string;
  birthDate?: string;
  addressShort?: string;
  nis?: string;
  nisn?: string;
  guardianLine?: string;
  guardianPhone?: string;
  bloodType?: string;
  examRoomOrPost?: string;
  sessionOrShift?: string;
  roleOrPosition?: string;
  validUntilOverride?: string;
  photoDataUrl?: string;
  photoCrop?: PhotoCrop;
  gender?: 'L' | 'P';
  qrPayload: string;
}

export interface GlobalCardIdentity {
  id: string;
  cardKind: CardKind;
  fullName: string;
  gender: 'L' | 'P';
  primaryIdLabel: string;
  primaryIdValue: string;
  secondaryIdLabel: string;
  secondaryIdValue: string;
  unitOrClass: string;
  roleOrPosition: string;
  birthPlace: string;
  birthDate: string;
  addressShort: string;
  guardianName: string;
  guardianPhone: string;
  bloodType: string;
  examRoomOrPost: string;
  sessionOrShift: string;
  validUntilOverride: string;
  photoDataUrl: string;
  photoCrop?: PhotoCrop;
}

export interface CardCustomization {
  cardKind: CardKind;
  roleCategory: RoleCategory;
  templateId: string;
  orientation: CardOrientation;
  sizePreset: CardSizePreset;
  paletteId: string;
  customPrimaryHex?: string;
  cardTitle: string;
  eventSubtitle: string;
  validUntil: string;
  issuePlaceDate: string;
  showSignature: boolean;
  showQrCode: boolean;
  showBackSide: boolean;
  backHeading: string;
  backRules: string[];
  returnNote: string;
  mottoText?: string;
  secondaryMotto?: string;
  websiteUrl?: string;
  showLanyardSlot?: boolean;
  frontBackgroundUrl?: string;
  backBackgroundUrl?: string;
}

export interface CustomRosterMember {
  id: string;
  fullName: string;
  roleOrPosition: string;
  codeOrNumber: string;
  unitOrClass: string;
  roomOrDetail: string;
  gender: 'L' | 'P';
  photoDataUrl?: string;
  photoCrop?: PhotoCrop;
}

export interface CardProjectRecord {
  id: string;
  title: string;
  cardKind: CardKind;
  templateId: string;
  orientation: CardOrientation;
  payload: {
    customization: CardCustomization;
    frontElements?: CardElementSchema[];
    backElements?: CardElementSchema[];
    customMembers?: CustomRosterMember[];
    selectedIds?: string[];
  };
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface RosterParseResultItem {
  fullName: string;
  codeOrId?: string;
  secondaryId?: string;
  className?: string;
  roleOrDetail?: string;
  gender?: string;
  guardianName?: string;
}

export type PreflightSeverity = 'error' | 'warning';

export interface PreflightIssue {
  id: string;
  severity: PreflightSeverity;
  code: 'missing_photo' | 'low_res_photo' | 'empty_field' | 'qr_too_small';
  recipientId?: string;
  recipientName?: string;
  elementId?: string;
  message: string;
}
