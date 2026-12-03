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

export type CardTemplateId =
  | 'guilloche-security'
  | 'bento-modular'
  | 'mesh-glass'
  | 'neo-brutalist'
  | 'architectural-vector'
  | 'executive-gold'
  | 'academic-heritage'
  | 'swiss-grid';

export type CardElementType =
  | 'text'
  | 'photo'
  | 'badge'
  | 'qrcode'
  | 'shape'
  | 'svg_decor'
  | 'signature';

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
  | 'stampUrl';

export interface CardElementStyle {
  fontFamily?: 'Plus Jakarta Sans' | 'Space Grotesk' | 'Playfair Display' | 'JetBrains Mono';
  fontSize?: number;
  minFontSize?: number;
  fontWeight?: number | string;
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number | string;
  textAlign?: 'left' | 'center' | 'right';
  letterSpacing?: string;
  textTransform?: 'none' | 'uppercase' | 'capitalize';
  lineHeight?: number;
  opacity?: number;
  boxShadow?: string;
  backdropFilter?: string;
  mixBlendMode?: 'normal' | 'multiply';
  paddingX?: number;
  paddingY?: number;
  maxLines?: number;
  decorVariant?:
    | 'guilloche_wave'
    | 'rosette_seal'
    | 'mesh_aura_grain'
    | 'architectural_planes'
    | 'gold_corners'
    | 'heritage_crest'
    | 'swiss_grid_hairlines'
    | 'brutalist_stripes';
  accentColor?: string;
  secondaryColor?: string;
  isDark?: boolean;
  shapeVariant?: 'rect' | 'pill' | 'line' | 'circle';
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
  fullName: string;
  primaryIdLabel: string;
  primaryIdValue: string;
  secondaryLabel: string;
  secondaryValue: string;
  badgeText: string;
  metaLine: string;
  className?: string;
  birthLine?: string;
  guardianLine?: string;
  photoDataUrl?: string;
  photoCrop?: PhotoCrop;
  gender?: 'L' | 'P';
  qrPayload: string;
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
