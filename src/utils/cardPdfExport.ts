import { toPng } from 'html-to-image';
import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import {
  CARD_DIMENSIONS_MM,
  getCanvasDimensionsPx,
  getPaletteById,
  getPresetElementsForTemplate,
  getTemplateById,
} from '../domain/cards/templates';
import {
  DEFAULT_PHOTO_CROP,
  type CardCustomization,
  type CardElementSchema,
  type CardElementStyle,
  type CardRecipient,
  type CustomRosterMember,
  type GlobalCardIdentity,
  type InstitutionProfile,
  type PreflightIssue,
  type StudentRecord,
} from '../domain/cards/types';
import type { AppSettings, Teacher } from '../domain/types';
import { resolveElementBoundText } from '../components/cards/CardStudioCanvas';
import {
  resolveCanvasShadowParams,
  resolveTextEffectConfig,
} from '../components/cards/CardStyleHelpers';
import { resolveElementWithPalette } from './cardBarcode';
import {
  drawBarcode2d,
  drawBiodataList2d,
  drawCardIcon2d,
  drawMadrasahDecor2d,
  drawRulesList2d,
} from './cardCanvasDecorDraw';
import { getDefaultMadrasahLogo } from './madrasahLogo';

export function recipientFromStudent(student: StudentRecord): CardRecipient {
  const birthLine =
    student.birthPlace || student.birthDate
      ? [student.birthPlace, student.birthDate].filter(Boolean).join(', ')
      : undefined;
  const metaParts = [
    student.addressShort,
    student.guardianName ? `Wali: ${student.guardianName}` : '',
  ].filter(Boolean);
  return {
    id: student.id,
    cardKind: 'student',
    fullName: student.fullName,
    primaryIdLabel: student.nisn ? 'NISN' : 'NIS',
    primaryIdValue: student.nisn || student.nis || '—',
    secondaryLabel: student.nisn && student.nis ? 'NIS' : 'Kelas',
    secondaryValue:
      student.nisn && student.nis
        ? `${student.nis} · Kls ${student.className || '—'}`
        : student.className || '—',
    badgeText: student.className ? `Kelas ${student.className}` : 'Siswa Aktif',
    metaLine: metaParts.join(' · '),
    className: student.className || '',
    birthLine,
    birthPlace: student.birthPlace || '',
    birthDate: student.birthDate || '',
    addressShort: student.addressShort || '',
    nis: student.nis || '',
    nisn: student.nisn || '',
    guardianLine: student.guardianName,
    guardianPhone: student.guardianPhone || '',
    roleOrPosition: 'Siswa Aktif',
    photoDataUrl: student.photoDataUrl || '',
    photoCrop: student.photoCrop ?? DEFAULT_PHOTO_CROP,
    gender: student.gender,
    qrPayload: `SAKALA-STUDENT|${student.nisn || student.nis || student.id}|${student.fullName}|${
      student.className || ''
    }`,
  };
}

export function recipientFromTeacher(teacher: Teacher): CardRecipient {
  return {
    id: teacher.id,
    cardKind: 'teacher',
    fullName: teacher.name,
    primaryIdLabel: teacher.nip ? 'NIP/NPK' : 'Kode Guru',
    primaryIdValue: teacher.nip || teacher.code || '—',
    secondaryLabel: 'Kode / Jabatan',
    secondaryValue: [teacher.code, teacher.roleTitle || 'Guru Mapel'].filter(Boolean).join(' · '),
    badgeText: teacher.roleTitle || 'Dewan Guru',
    metaLine: teacher.isActive ? 'Pendidik Aktif Madrasah' : 'Nonaktif',
    className: teacher.code || 'GURU',
    roleOrPosition: teacher.roleTitle || 'Dewan Guru',
    photoDataUrl: '',
    photoCrop: DEFAULT_PHOTO_CROP,
    gender: teacher.gender === 'female' ? 'P' : 'L',
    qrPayload: `SAKALA-STAFF|${teacher.code}|${teacher.name}|${teacher.roleTitle || 'Guru'}`,
  };
}

export function recipientFromCustomMember(
  member: CustomRosterMember,
  schoolName = 'Madrasah'
): CardRecipient {
  return {
    id: member.id,
    cardKind: 'committee',
    fullName: member.fullName,
    primaryIdLabel: 'No. Kartu',
    primaryIdValue: member.codeOrNumber || '—',
    secondaryLabel: 'Jabatan / Peran',
    secondaryValue: member.roleOrPosition || 'Panitia',
    badgeText: member.roleOrPosition || 'Panitia',
    metaLine: [member.unitOrClass, member.roomOrDetail].filter(Boolean).join(' · '),
    className: member.unitOrClass || member.roleOrPosition || '',
    examRoomOrPost: member.roomOrDetail || '',
    roleOrPosition: member.roleOrPosition || 'Panitia',
    photoDataUrl: member.photoDataUrl || '',
    photoCrop: member.photoCrop ?? DEFAULT_PHOTO_CROP,
    gender: member.gender,
    qrPayload: `SAKALA-EVENT|${member.codeOrNumber || member.id}|${member.fullName}|${
      member.roleOrPosition
    }|${schoolName}`,
  };
}

export function recipientFromGlobalIdentity(
  identity: GlobalCardIdentity,
  schoolName = 'Madrasah'
): CardRecipient {
  const birthLine =
    identity.birthPlace || identity.birthDate
      ? [identity.birthPlace, identity.birthDate].filter(Boolean).join(', ')
      : undefined;
  const metaParts = [
    identity.addressShort,
    identity.examRoomOrPost,
    identity.guardianName ? `Wali: ${identity.guardianName}` : '',
  ].filter(Boolean);

  return {
    id: identity.id,
    cardKind: identity.cardKind,
    fullName: identity.fullName,
    primaryIdLabel: identity.primaryIdLabel || 'ID',
    primaryIdValue: identity.primaryIdValue || '—',
    secondaryLabel: identity.secondaryIdLabel || 'Kelas / Unit',
    secondaryValue:
      identity.secondaryIdValue || identity.unitOrClass || identity.roleOrPosition || '—',
    badgeText: identity.roleOrPosition || identity.unitOrClass || 'Pemegang Kartu',
    metaLine: metaParts.join(' · '),
    className: identity.unitOrClass || '',
    birthLine,
    birthPlace: identity.birthPlace || '',
    birthDate: identity.birthDate || '',
    addressShort: identity.addressShort || '',
    nis: identity.secondaryIdLabel === 'NIS' ? identity.secondaryIdValue : '',
    nisn: identity.primaryIdLabel === 'NISN' ? identity.primaryIdValue : '',
    guardianLine: identity.guardianName || '',
    guardianPhone: identity.guardianPhone || '',
    bloodType: identity.bloodType || '',
    examRoomOrPost: identity.examRoomOrPost || '',
    sessionOrShift: identity.sessionOrShift || '',
    roleOrPosition: identity.roleOrPosition || '',
    validUntilOverride: identity.validUntilOverride || '',
    photoDataUrl: identity.photoDataUrl || '',
    photoCrop: identity.photoCrop ?? DEFAULT_PHOTO_CROP,
    gender: identity.gender,
    qrPayload: `SAKALA-${identity.cardKind.toUpperCase()}|${
      identity.primaryIdValue || identity.id
    }|${identity.fullName}|${identity.unitOrClass || identity.roleOrPosition}|${schoolName}`,
  };
}

export function resolveInstitutionProfileFromSettings(
  settings: AppSettings,
  profile?: InstitutionProfile | null,
  fallbackSubtitle = 'Identitas Resmi Lembaga Pendidikan'
): InstitutionProfile {
  return {
    id: profile?.id ?? 'default',
    institutionName:
      profile?.institutionName?.trim() || settings.schoolName?.trim() || 'Madrasah',
    subHeader:
      profile?.subHeader?.trim() ||
      [settings.address, settings.city].filter(Boolean).join(', ') ||
      fallbackSubtitle,
    accentColor: profile?.accentColor?.trim() || '#064E3B',
    leaderName: profile?.leaderName?.trim() || settings.headmasterName?.trim() || 'Kepala Madrasah',
    leaderNip: profile?.leaderNip?.trim() || settings.headmasterNip?.trim() || '',
    logoUrl: profile?.logoUrl?.trim() || settings.logoUrl?.trim() || getDefaultMadrasahLogo(),
    signatureUrl: profile?.signatureUrl?.trim() || '',
    stampUrl: profile?.stampUrl?.trim() || '',
    updatedAt: profile?.updatedAt ?? null,
  };
}

export function runPreflightChecks(params: {
  recipients: CardRecipient[];
  frontElements: CardElementSchema[];
  backElements: CardElementSchema[];
  customization: CardCustomization;
  institutionProfile: InstitutionProfile;
  imageDimsMap?: Record<string, { width: number; height: number }>;
}): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const {
    recipients,
    frontElements,
    backElements,
    customization,
    institutionProfile,
    imageDimsMap = {},
  } = params;

  const activeElements = [
    ...frontElements.filter((el) => !el.hidden),
    ...(customization.showBackSide ? backElements.filter((el) => !el.hidden) : []),
  ];

  // 1. QR minimum size lock check (>= 90x90 px)
  if (customization.showQrCode) {
    for (const el of activeElements) {
      if (el.type === 'qrcode' && (el.width < 90 || el.height < 90)) {
        issues.push({
          id: `qr_small_${el.id}`,
          severity: 'error',
          code: 'qr_too_small',
          elementId: el.id,
          message: `Ukuran QR Code "${el.label || el.id}" (${Math.round(el.width)}×${Math.round(
            el.height
          )} px) kurang dari batas minimum scan 90×90 px.`,
        });
      }
    }
  }

  // 2. Institution logo / custom background low-res check
  if (customization.frontBackgroundUrl && imageDimsMap[customization.frontBackgroundUrl]) {
    const dim = imageDimsMap[customization.frontBackgroundUrl]!;
    if (Math.min(dim.width, dim.height) < 300) {
      issues.push({
        id: 'bg_front_lowres',
        severity: 'warning',
        code: 'low_res_photo',
        message: `Background depan kustom beresolusi rendah (${dim.width}×${dim.height} px < 300 px), hasil cetak berpotensi pecah.`,
      });
    }
  }

  // 3. Per-recipient checks: missing photo, low-res photo, empty critical field
  const usesPortrait = frontElements.some(
    (el) => !el.hidden && el.type === 'photo' && el.bindingKey === 'photoDataUrl'
  );
  const checksPrimaryId = frontElements.some(
    (el) =>
      !el.hidden &&
      (el.bindingKey === 'primaryIdValue' || el.bindingKey === 'primaryIdLine')
  );

  for (const r of recipients) {
    if (usesPortrait && !r.photoDataUrl) {
      issues.push({
        id: `missing_photo_${r.id}`,
        severity: 'warning',
        code: 'missing_photo',
        recipientId: r.id,
        recipientName: r.fullName,
        message: `${r.fullName}: belum memiliki foto profil (akan dirender sebagai avatar inisial).`,
      });
    } else if (r.photoDataUrl && imageDimsMap[r.photoDataUrl]) {
      const dim = imageDimsMap[r.photoDataUrl]!;
      if (Math.min(dim.width, dim.height) < 300) {
        issues.push({
          id: `lowres_photo_${r.id}`,
          severity: 'warning',
          code: 'low_res_photo',
          recipientId: r.id,
          recipientName: r.fullName,
          message: `${r.fullName}: resolusi foto rendah (${dim.width}×${dim.height} px < 300 px).`,
        });
      }
    }

    if (!r.fullName.trim()) {
      issues.push({
        id: `empty_name_${r.id}`,
        severity: 'error',
        code: 'empty_field',
        recipientId: r.id,
        message: `Entri penerima (${r.id}) tidak memiliki Nama Lengkap.`,
      });
    }

    if (checksPrimaryId && (!r.primaryIdValue || r.primaryIdValue === '—')) {
      issues.push({
        id: `empty_id_${r.id}`,
        severity: 'warning',
        code: 'empty_field',
        recipientId: r.id,
        recipientName: r.fullName,
        message: `${r.fullName}: kolom ${r.primaryIdLabel || 'NISN/ID'} masih kosong.`,
      });
    }
  }

  if (!institutionProfile.institutionName.trim()) {
    issues.push({
      id: 'empty_inst_name',
      severity: 'error',
      code: 'empty_field',
      message: 'Nama lembaga pada Profil Lembaga masih kosong.',
    });
  }

  return issues;
}

function resolveCardMm(customization: CardCustomization): { widthMm: number; heightMm: number } {
  const dims = CARD_DIMENSIONS_MM[customization.sizePreset] ?? CARD_DIMENSIONS_MM.cr80;
  const widthMm =
    customization.orientation === 'landscape'
      ? Math.max(dims.widthMm, dims.heightMm)
      : Math.min(dims.widthMm, dims.heightMm);
  const heightMm =
    customization.orientation === 'landscape'
      ? Math.min(dims.widthMm, dims.heightMm)
      : Math.max(dims.widthMm, dims.heightMm);
  return { widthMm, heightMm };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function hexToRgbTuple(hex: string): [number, number, number] {
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [6, 78, 59];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function sanitizeFileSlug(raw: string): string {
  return (
    raw
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'Kartu_Sekolah'
  );
}

async function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function resolveNumericRadius(
  raw: number | string | undefined,
  w: number,
  h: number,
  shapeVariant?: string
): number {
  if (shapeVariant === 'circle' || shapeVariant === 'pill' || raw === '999px') {
    return Math.min(w, h) / 2;
  }
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string') {
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

function canvasFontString(style: CardElementStyle, sizePx: number): string {
  const fStyle = style.fontStyle === 'italic' ? 'italic ' : '';
  const weight = style.fontWeight ?? 600;
  const family = style.fontFamily ?? 'Plus Jakarta Sans';
  return `${fStyle}${weight} ${sizePx}px "${family}", "Plus Jakarta Sans", sans-serif`;
}

function wrapWordsIntoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const normalizedLines: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      normalizedLines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        normalizedLines.push(current);
        current = word;
      }
    }
    if (current) normalizedLines.push(current);
  }
  return normalizedLines;
}

function drawFittedTextElement(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  x: number,
  y: number,
  width: number,
  height: number,
  style: CardElementStyle
) {
  const displayText =
    style.textTransform === 'uppercase'
      ? rawText.toUpperCase()
      : style.textTransform === 'capitalize'
      ? rawText
      : rawText;

  if (!displayText.trim()) return;

  const isWrapEnabled = style.wrapText === true;
  const isSingleLine = style.wrapText === false;
  const maxLines = isSingleLine ? 1 : isWrapEnabled ? Math.max(10, style.maxLines ?? 14) : style.maxLines ?? 2;
  const maxFont = style.fontSize ?? 24;
  const minFont = Math.min(style.minFontSize ?? 11, maxFont);
  const lineHeightRatio = style.lineHeight ?? (maxLines > 2 ? 1.4 : 1.24);

  // Binary search best fitting font size without truncating with ellipsis
  let lo = Math.max(8, minFont - 2);
  let hi = maxFont;
  let chosenSize = lo;

  for (let iter = 0; iter < 12 && lo <= hi; iter += 1) {
    const mid = Math.floor((lo + hi) / 2);
    ctx.font = canvasFontString(style, mid);
    const lines = isSingleLine
      ? [displayText]
      : wrapWordsIntoLines(ctx, displayText, Math.max(20, width - 4));
    const totalHeight = lines.length * mid * lineHeightRatio;
    const anyWordOverflow = lines.some((l) => ctx.measureText(l).width > width + 2);

    if (lines.length <= maxLines && totalHeight <= height + 2 && !anyWordOverflow) {
      chosenSize = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  // Final measure pass
  ctx.font = canvasFontString(style, chosenSize);
  const chosenLines = isSingleLine
    ? [displayText]
    : wrapWordsIntoLines(ctx, displayText, Math.max(20, width - 4)).slice(0, maxLines);
  ctx.save();
  ctx.globalAlpha = (ctx.globalAlpha ?? 1) * (style.opacity ?? 1);
  if (style.filterBlur && style.filterBlur > 0) {
    ctx.filter = `blur(${style.filterBlur}px)`;
  }
  const fx = resolveTextEffectConfig(style);
  ctx.textBaseline = 'top';

  const align = style.textAlign ?? 'left';
  ctx.textAlign = align;
  const drawX =
    align === 'center' ? x + width / 2 : align === 'right' ? x + width : x;

  const stepY = chosenSize * lineHeightRatio;
  const blockH = chosenLines.length * stepY;
  let drawY =
    style.verticalAlign === 'top'
      ? y
      : style.verticalAlign === 'bottom'
      ? y + Math.max(0, height - blockH)
      : y + Math.max(0, (height - blockH) / 2);

  // Optional background pill behind text lines
  if (fx.pillBackground) {
    const padPill = fx.pillPadding ?? 8;
    const maxLineW = chosenLines.reduce(
      (acc, l) => Math.max(acc, ctx.measureText(l).width),
      0
    );
    const pillW = Math.min(width + padPill * 2, maxLineW + padPill * 2);
    const pillH = blockH + Math.max(4, padPill * 0.8);
    const pillX =
      align === 'center'
        ? drawX - pillW / 2
        : align === 'right'
        ? drawX - pillW + padPill * 0.4
        : drawX - padPill * 0.4;
    ctx.save();
    ctx.fillStyle = fx.pillBackground;
    drawRoundedRectPath(
      ctx,
      pillX,
      drawY - Math.max(2, padPill * 0.4),
      pillW,
      pillH,
      fx.pillRadius ?? 999
    );
    ctx.fill();
    ctx.restore();
  }

  for (const line of chosenLines) {
    // Echo second layer
    if (style.textEffect === 'echo') {
      const ox = fx.shadowOffsetX ?? 3;
      const oy = fx.shadowOffsetY ?? 2;
      ctx.save();
      ctx.fillStyle = fx.shadowColor || fx.textColor;
      ctx.globalAlpha *= 0.24;
      ctx.fillText(line, drawX + ox * 2, drawY + oy * 2);
      ctx.globalAlpha *= 2;
      ctx.fillText(line, drawX + ox, drawY + oy);
      ctx.restore();
    } else if (style.textEffect === 'splice') {
      ctx.save();
      ctx.fillStyle = fx.shadowColor || '#0B8F2D';
      ctx.fillText(line, drawX + (fx.shadowOffsetX ?? 3), drawY + (fx.shadowOffsetY ?? 3));
      ctx.restore();
    } else if (
      style.textEffect === 'shadow' ||
      style.textEffect === 'lift' ||
      style.textEffect === 'glow' ||
      (style.textShadowBlur && style.textShadowBlur > 0) ||
      style.textShadowOffsetX ||
      style.textShadowOffsetY
    ) {
      ctx.save();
      ctx.shadowColor = fx.shadowColor || 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = fx.shadowBlur ?? 8;
      ctx.shadowOffsetX = fx.shadowOffsetX ?? 0;
      ctx.shadowOffsetY = fx.shadowOffsetY ?? 2;
      if (!fx.isHollow) {
        ctx.fillStyle = style.color ?? '#0F2922';
        ctx.fillText(line, drawX, drawY);
      } else {
        ctx.strokeStyle = fx.strokeColor;
        ctx.lineWidth = fx.strokeWidth * 2;
        ctx.strokeText(line, drawX, drawY);
      }
      ctx.restore();
    }

    // Stroke/outline rendered behind fill for crisp paint-order
    if (fx.strokeWidth > 0) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.strokeStyle = fx.strokeColor;
      ctx.lineWidth = fx.strokeWidth * 2;
      ctx.strokeText(line, drawX, drawY);
      ctx.restore();
    }

    if (!fx.isHollow) {
      ctx.fillStyle = style.color ?? '#0F2922';
      ctx.fillText(line, drawX, drawY);
    }

    if (style.textDecoration === 'underline' || style.textDecoration === 'line-through') {
      const lw = ctx.measureText(line).width;
      const lineStartX =
        align === 'center' ? drawX - lw / 2 : align === 'right' ? drawX - lw : drawX;
      const decY =
        style.textDecoration === 'underline' ? drawY + chosenSize * 1.05 : drawY + chosenSize * 0.56;
      ctx.strokeStyle = style.color ?? '#0F2922';
      ctx.lineWidth = Math.max(1, chosenSize * 0.065);
      ctx.beginPath();
      ctx.moveTo(lineStartX, decY);
      ctx.lineTo(lineStartX + lw, decY);
      ctx.stroke();
    }
    drawY += stepY;
  }
  ctx.restore();
}

function drawCanvasSvgDecor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  style: CardElementStyle
) {
  if (drawMadrasahDecor2d(ctx, w, h, style)) {
    return;
  }

  const variant = style.decorVariant ?? 'guilloche_wave';
  const accent = style.accentColor || '#064E3B';
  const secondary = style.secondaryColor || '#D4AF37';

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = style.opacity ?? 1;

  if (variant === 'guilloche_wave') {
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 16; i += 1) {
      const yOffset = (h / 15) * i;
      const amp = 26 + (i % 4) * 10;
      ctx.strokeStyle = i % 3 === 0 ? secondary : accent;
      ctx.beginPath();
      ctx.moveTo(-20, yOffset);
      ctx.bezierCurveTo(
        w * 0.25,
        yOffset - amp,
        w * 0.5,
        yOffset + amp,
        w * 0.75,
        yOffset - amp
      );
      ctx.bezierCurveTo(w, yOffset + amp, w + 20, yOffset - amp, w + 40, yOffset);
      ctx.stroke();
    }
    ctx.strokeStyle = accent;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(w * 0.84, h * 0.78, Math.min(w, h) * 0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (variant === 'rosette_seal') {
    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.min(w, h) * 0.45;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * outerR * 0.35, cy + Math.sin(rad) * outerR * 0.35);
      ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
      ctx.stroke();
    }
    [0.92, 0.78, 0.62].forEach((scale, idx) => {
      ctx.strokeStyle = idx % 2 === 0 ? accent : secondary;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR * scale, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else if (variant === 'mesh_aura_grain') {
    ctx.fillStyle = '#EAF3EF';
    ctx.fillRect(0, 0, w, h);
    const g1 = ctx.createRadialGradient(w * 0.18, h * 0.14, 10, w * 0.18, h * 0.14, w * 0.7);
    g1.addColorStop(0, 'rgba(16, 185, 129, 0.42)');
    g1.addColorStop(0.65, 'rgba(6, 78, 59, 0.14)');
    g1.addColorStop(1, 'rgba(248, 250, 247, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(w * 0.88, h * 0.84, 10, w * 0.88, h * 0.84, w * 0.65);
    g2.addColorStop(0, 'rgba(212, 175, 55, 0.30)');
    g2.addColorStop(0.6, 'rgba(5, 150, 105, 0.14)');
    g2.addColorStop(1, 'rgba(248, 250, 247, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);
  } else if (variant === 'architectural_planes') {
    const isPortrait = h > w;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.beginPath();
    if (isPortrait) {
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h * 0.34);
      ctx.lineTo(0, h * 0.45);
    } else {
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.38, 0);
      ctx.lineTo(w * 0.28, h);
      ctx.lineTo(0, h);
    }
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#D4AF37';
    ctx.beginPath();
    if (isPortrait) {
      ctx.moveTo(0, h * 0.42);
      ctx.lineTo(w, h * 0.31);
      ctx.lineTo(w, h * 0.36);
      ctx.lineTo(0, h * 0.47);
    } else {
      ctx.moveTo(w * 0.355, 0);
      ctx.lineTo(w * 0.39, 0);
      ctx.lineTo(w * 0.29, h);
      ctx.lineTo(w * 0.255, h);
    }
    ctx.closePath();
    ctx.fill();
  } else if (variant === 'gold_corners') {
    ctx.fillStyle = '#0B1120';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.36)';
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, 22, 22, w - 44, h - 44, 14);
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(22, 68);
    ctx.lineTo(22, 22);
    ctx.lineTo(68, 22);
    ctx.moveTo(w - 68, 22);
    ctx.lineTo(w - 22, 22);
    ctx.lineTo(w - 22, 68);
    ctx.moveTo(22, h - 68);
    ctx.lineTo(22, h - 22);
    ctx.lineTo(68, h - 22);
    ctx.moveTo(w - 68, h - 22);
    ctx.lineTo(w - 22, h - 22);
    ctx.lineTo(w - 22, h - 68);
    ctx.stroke();
  } else if (variant === 'heritage_crest') {
    const cx = w * 0.8;
    const cy = h * 0.56;
    const r = Math.min(w, h) * 0.34;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
    ctx.stroke();
  } else if (variant === 'swiss_grid_hairlines') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.52, 0);
    ctx.lineTo(w * 0.52, h);
    ctx.moveTo(0, h * 0.78);
    ctx.lineTo(w, h * 0.78);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(w - 42, 42, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // brutalist_stripes
    ctx.fillStyle = '#FAF8F2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = (style.opacity ?? 1) * 0.09;
    ctx.lineWidth = 10;
    for (let idx = 0; idx < 18; idx += 1) {
      const offset = idx * 44 - 160;
      ctx.beginPath();
      ctx.moveTo(offset, h);
      ctx.lineTo(offset + 220, h - 220);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export async function renderElementsToCanvasDataUrl(params: {
  elements: CardElementSchema[];
  side: 'front' | 'back';
  recipient: CardRecipient;
  customization: CardCustomization;
  institutionProfile: InstitutionProfile;
  academicYear: string;
  backgroundUrl?: string;
  scale?: number;
}): Promise<string | null> {
  if (typeof document === 'undefined') return null;

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
  } catch {
    // proceed with available fonts
  }

  const dims = getCanvasDimensionsPx(params.customization.orientation);
  const scale = params.scale ?? 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(dims.width * scale);
  canvas.height = Math.round(dims.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const template = getTemplateById(params.customization.templateId);
  const activePalette = getPaletteById(
    params.customization.paletteId || template.defaultPaletteId,
    params.customization.customPrimaryHex
  );
  const isUploadedTemplate = params.customization.templateId.startsWith('uploaded-');
  const isDarkFront = params.side === 'front' && Boolean(template.isDark);
  const surfaceBg = isUploadedTemplate
    ? activePalette.surface || '#FCF7EE'
    : params.side === 'back'
    ? '#FFFFFF'
    : params.customization.customPrimaryHex && template.isDark
    ? params.customization.customPrimaryHex
    : template.surfaceBackground;

  ctx.save();
  ctx.scale(scale, scale);

  // Outer card clip + base surface
  drawRoundedRectPath(ctx, 0, 0, dims.width, dims.height, 20);
  ctx.clip();
  ctx.fillStyle = surfaceBg;
  ctx.fillRect(0, 0, dims.width, dims.height);

  // Optional custom designer background upload
  if (params.backgroundUrl) {
    const bgImg = await loadImageSafe(params.backgroundUrl);
    if (bgImg) {
      const imgRatio = bgImg.width / Math.max(1, bgImg.height);
      const cardRatio = dims.width / dims.height;
      let dw: number;
      let dh: number;
      let dx = 0;
      let dy = 0;
      if (imgRatio > cardRatio) {
        dh = dims.height;
        dw = dh * imgRatio;
        dx = (dims.width - dw) / 2;
      } else {
        dw = dims.width;
        dh = dw / imgRatio;
        dy = (dims.height - dh) / 2;
      }
      ctx.drawImage(bgImg, dx, dy, dw, dh);
    }
  }

  const bindingCtx = {
    recipient: params.recipient,
    customization: params.customization,
    institutionProfile: params.institutionProfile,
    academicYear: params.academicYear,
  };

  const ordered = [...params.elements]
    .filter((el) => !el.hidden)
    .filter((el) => {
      if (el.type === 'qrcode' && !params.customization.showQrCode) return false;
      if (el.type === 'signature' && !params.customization.showSignature) return false;
      return true;
    })
    .map((el) => resolveElementWithPalette(el, activePalette, params.customization.templateId))
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const el of ordered) {
    ctx.save();
    if (el.rotation) {
      const cx = el.x + el.width / 2;
      const cy = el.y + el.height / 2;
      ctx.translate(cx, cy);
      ctx.rotate((el.rotation * Math.PI) / 180);
      ctx.translate(-cx, -cy);
    }

    if (el.type === 'svg_decor') {
      drawCanvasSvgDecor(ctx, el.x, el.y, el.width, el.height, {
        ...el.style,
        showLanyardSlot: params.customization.showLanyardSlot !== false,
      });
      ctx.restore();
      continue;
    }

    if (el.type === 'barcode') {
      const code = resolveElementBoundText(el, bindingCtx);
      drawBarcode2d(ctx, code, el.x, el.y, el.width, el.height, el.style);
      ctx.restore();
      continue;
    }

    if (el.type === 'biodata_list') {
      drawBiodataList2d(
        ctx,
        el.x,
        el.y,
        el.width,
        el.style,
        params.recipient,
        params.customization,
        params.academicYear,
        activePalette
      );
      ctx.restore();
      continue;
    }

    if (el.type === 'rules_list') {
      drawRulesList2d(
        ctx,
        el.x,
        el.y,
        el.width,
        el.style,
        params.customization,
        activePalette
      );
      ctx.restore();
      continue;
    }

    if (el.type === 'icon') {
      const pad = el.style.paddingX ?? 0;
      const radius = resolveNumericRadius(
        el.style.borderRadius,
        el.width,
        el.height,
        el.style.shapeVariant
      );
      ctx.globalAlpha = el.style.opacity ?? 1;
      if (el.style.filterBlur && el.style.filterBlur > 0) {
        ctx.filter = `blur(${el.style.filterBlur}px)`;
      }
      const shadow = resolveCanvasShadowParams(el.style);
      if (shadow) {
        ctx.shadowColor = shadow.color;
        ctx.shadowBlur = shadow.blur;
        ctx.shadowOffsetX = shadow.offsetX;
        ctx.shadowOffsetY = shadow.offsetY;
      }
      if (
        (el.style.backgroundColor && el.style.backgroundColor !== 'transparent') ||
        (el.style.borderWidth && el.style.borderColor)
      ) {
        drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
        if (el.style.backgroundColor && el.style.backgroundColor !== 'transparent') {
          if (el.style.gradientColor) {
            const grad = ctx.createLinearGradient(el.x, el.y, el.x + el.width, el.y + el.height);
            grad.addColorStop(0, el.style.backgroundColor);
            grad.addColorStop(1, el.style.gradientColor);
            ctx.fillStyle = grad;
          } else {
            ctx.fillStyle = el.style.backgroundColor;
          }
          ctx.fill();
        }
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        if (el.style.borderWidth && el.style.borderColor) {
          ctx.lineWidth = el.style.borderWidth;
          ctx.strokeStyle = el.style.borderColor;
          ctx.setLineDash(
            el.style.borderStyle === 'dashed'
              ? [10, 6]
              : el.style.borderStyle === 'dotted'
              ? [2, 5]
              : []
          );
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      drawCardIcon2d(
        ctx,
        el.style.iconName,
        el.x + pad,
        el.y + pad,
        Math.max(10, el.width - pad * 2),
        Math.max(10, el.height - pad * 2),
        el.style.color || activePalette.primary || '#FFFFFF',
        el.style.iconStrokeWidth ?? 2.1,
        Boolean(el.style.iconFill)
      );
      ctx.restore();
      continue;
    }

    if (el.type === 'shape') {
      ctx.globalAlpha = el.style.opacity ?? 1;
      if (el.style.filterBlur && el.style.filterBlur > 0) {
        ctx.filter = `blur(${el.style.filterBlur}px)`;
      }
      const shadow = resolveCanvasShadowParams(el.style);
      if (shadow) {
        ctx.shadowColor = shadow.color;
        ctx.shadowBlur = shadow.blur;
        ctx.shadowOffsetX = shadow.offsetX;
        ctx.shadowOffsetY = shadow.offsetY;
      }

      if (el.style.shapeVariant === 'line' || el.style.shapeVariant === 'dashed_line') {
        const thickness = Math.max(1, Math.min(el.height, el.style.borderWidth ?? 4));
        const col =
          el.style.borderColor || el.style.backgroundColor || activePalette.accent || '#064E3B';
        const dashMode =
          el.style.shapeVariant === 'dashed_line' ? 'dashed' : el.style.borderStyle || 'solid';
        ctx.strokeStyle = col;
        ctx.lineWidth = thickness;
        ctx.lineCap = dashMode === 'solid' ? 'round' : 'butt';
        ctx.setLineDash(
          dashMode === 'dashed' ? [12, 8] : dashMode === 'dotted' ? [2, 7] : []
        );
        ctx.beginPath();
        ctx.moveTo(el.x, el.y + el.height / 2);
        ctx.lineTo(el.x + el.width, el.y + el.height / 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }

      if (el.style.shapeVariant === 'diamond') {
        const sw = el.style.borderWidth ?? 0;
        ctx.beginPath();
        ctx.moveTo(el.x + el.width / 2, el.y + sw);
        ctx.lineTo(el.x + el.width - sw, el.y + el.height / 2);
        ctx.lineTo(el.x + el.width / 2, el.y + el.height - sw);
        ctx.lineTo(el.x + sw, el.y + el.height / 2);
        ctx.closePath();
        if (el.style.backgroundColor && el.style.backgroundColor !== 'transparent') {
          if (el.style.gradientColor) {
            const grad = ctx.createLinearGradient(el.x, el.y, el.x + el.width, el.y + el.height);
            grad.addColorStop(0, el.style.backgroundColor);
            grad.addColorStop(1, el.style.gradientColor);
            ctx.fillStyle = grad;
          } else {
            ctx.fillStyle = el.style.backgroundColor;
          }
          ctx.fill();
        }
        if (sw && el.style.borderColor) {
          ctx.shadowColor = 'transparent';
          ctx.lineWidth = sw;
          ctx.strokeStyle = el.style.borderColor;
          ctx.setLineDash(
            el.style.borderStyle === 'dashed'
              ? [10, 6]
              : el.style.borderStyle === 'dotted'
              ? [2, 6]
              : []
          );
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
        continue;
      }

      const isFrame = el.style.shapeVariant === 'frame';
      const radius = resolveNumericRadius(
        el.style.borderRadius,
        el.width,
        el.height,
        el.style.shapeVariant
      );
      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
      if (!isFrame && el.style.backgroundColor && el.style.backgroundColor !== 'transparent') {
        if (el.style.gradientColor) {
          const rad = ((el.style.gradientAngle ?? 135) * Math.PI) / 180;
          const dx = Math.cos(rad) * (el.width / 2);
          const dy = Math.sin(rad) * (el.height / 2);
          const cx = el.x + el.width / 2;
          const cy = el.y + el.height / 2;
          const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
          grad.addColorStop(0, el.style.backgroundColor);
          grad.addColorStop(1, el.style.gradientColor);
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = el.style.backgroundColor;
        }
        ctx.fill();
      }
      const bw = isFrame ? el.style.borderWidth ?? 4 : el.style.borderWidth;
      const bc = el.style.borderColor ?? (isFrame ? activePalette.primary : undefined);
      if (bw && bc) {
        ctx.shadowColor = 'transparent';
        ctx.lineWidth = bw;
        ctx.strokeStyle = bc;
        ctx.setLineDash(
          el.style.borderStyle === 'dashed'
            ? [12, 8]
            : el.style.borderStyle === 'dotted'
            ? [2, 7]
            : []
        );
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
      continue;
    }

    if (el.type === 'qrcode') {
      const radius = resolveNumericRadius(el.style.borderRadius, el.width, el.height);
      const pad = el.style.paddingX ?? 8;
      const shadow = resolveCanvasShadowParams(el.style);
      if (shadow) {
        ctx.shadowColor = shadow.color;
        ctx.shadowBlur = shadow.blur;
        ctx.shadowOffsetX = shadow.offsetX;
        ctx.shadowOffsetY = shadow.offsetY;
      }
      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
      ctx.fillStyle = el.style.backgroundColor ?? '#FFFFFF';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      if (el.style.borderWidth && el.style.borderColor) {
        ctx.lineWidth = el.style.borderWidth;
        ctx.strokeStyle = el.style.borderColor;
        ctx.setLineDash(
          el.style.borderStyle === 'dashed'
            ? [10, 6]
            : el.style.borderStyle === 'dotted'
            ? [2, 5]
            : []
        );
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const payload = resolveElementBoundText(el, bindingCtx);
      try {
        const qrUrl = await QRCode.toDataURL(payload, {
          width: Math.max(120, Math.round(el.width - pad * 2)),
          margin: 0,
          color: {
            dark: el.style.qrForeground ?? '#0B2923',
            light: el.style.qrBackground ?? '#FFFFFF',
          },
        });
        const qrImg = await loadImageSafe(qrUrl);
        if (qrImg) {
          ctx.drawImage(
            qrImg,
            el.x + pad,
            el.y + pad,
            el.width - pad * 2,
            el.height - pad * 2
          );
        }
      } catch {
        // skip QR if payload invalid
      }
      ctx.restore();
      continue;
    }

    if (el.type === 'photo' || el.type === 'signature') {
      const src =
        el.bindingKey === 'photoDataUrl'
          ? params.recipient.photoDataUrl
          : el.bindingKey === 'logoUrl'
          ? params.institutionProfile.logoUrl
          : el.bindingKey === 'signatureUrl'
          ? params.institutionProfile.signatureUrl
          : el.bindingKey === 'stampUrl'
          ? params.institutionProfile.stampUrl
          : el.content;

      const isSig = el.type === 'signature';
      const isLogo = el.bindingKey === 'logoUrl';
      const radius = resolveNumericRadius(el.style.borderRadius, el.width, el.height);
      const padX = el.style.paddingX ?? 0;
      const padY = el.style.paddingY ?? padX;

      if (isSig && !src) {
        // Never print placeholder boxes for missing signature/stamp
        ctx.restore();
        continue;
      }

      ctx.save();
      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
      if (el.style.backgroundColor && el.style.backgroundColor !== 'transparent') {
        ctx.fillStyle = el.style.backgroundColor;
        ctx.fill();
      }
      ctx.clip();

      if (src) {
        const img = await loadImageSafe(src);
        if (img) {
          if (isSig && (el.style.mixBlendMode ?? 'multiply') === 'multiply') {
            ctx.globalCompositeOperation = 'multiply';
          }
          const innerX = el.x + padX;
          const innerY = el.y + padY;
          const innerW = Math.max(8, el.width - padX * 2);
          const innerH = Math.max(8, el.height - padY * 2);

          if (!isSig && !isLogo && (el.style.objectFit ?? 'cover') === 'cover') {
            const crop =
              el.bindingKey === 'photoDataUrl'
                ? params.recipient.photoCrop ?? DEFAULT_PHOTO_CROP
                : DEFAULT_PHOTO_CROP;
            const srcRatio = img.width / Math.max(1, img.height);
            const dstRatio = innerW / innerH;
            let baseW: number;
            let baseH: number;
            if (srcRatio > dstRatio) {
              baseH = innerH;
              baseW = baseH * srcRatio;
            } else {
              baseW = innerW;
              baseH = baseW / srcRatio;
            }
            const zoom = Math.max(1, Math.min(3, crop.zoom || 1));
            const drawW = baseW * zoom;
            const drawH = baseH * zoom;
            const posX = Math.max(0, Math.min(100, crop.posX ?? 50)) / 100;
            const posY = Math.max(0, Math.min(100, crop.posY ?? 20)) / 100;
            const drawX = innerX - (drawW - innerW) * posX;
            const drawY = innerY - (drawH - innerH) * posY;
            ctx.drawImage(img, drawX, drawY, drawW, drawH);
          } else {
            // contain
            const ratio = Math.min(innerW / Math.max(1, img.width), innerH / Math.max(1, img.height));
            const drawW = img.width * ratio;
            const drawH = img.height * ratio;
            const drawX = innerX + (innerW - drawW) / 2;
            const drawY = innerY + (innerH - drawH) / 2;
            ctx.drawImage(img, drawX, drawY, drawW, drawH);
          }
        }
      } else if (el.bindingKey === 'photoDataUrl') {
        // Aesthetic initial avatar fallback
        ctx.fillStyle = isDarkFront
          ? '#122621'
          : params.recipient.gender === 'P'
          ? '#F5EFE6'
          : '#E6F2ED';
        ctx.fillRect(el.x, el.y, el.width, el.height);
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2 - 12;
        const circleR = Math.min(el.width, el.height) * 0.23;
        ctx.fillStyle = isDarkFront ? 'rgba(212, 175, 55, 0.16)' : 'rgba(6, 78, 59, 0.1)';
        ctx.beginPath();
        ctx.arc(cx, cy, circleR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isDarkFront ? 'rgba(212, 175, 55, 0.45)' : 'rgba(6, 78, 59, 0.24)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = isDarkFront
          ? '#FDE68A'
          : params.recipient.gender === 'P'
          ? '#7C4D25'
          : '#064E3B';
        ctx.font = `700 ${Math.round(circleR * 0.85)}px "Space Grotesk", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(getInitials(params.recipient.fullName), cx, cy + 2);
      }

      ctx.restore();

      if (el.style.borderWidth && el.style.borderColor) {
        drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
        ctx.lineWidth = el.style.borderWidth;
        ctx.strokeStyle = el.style.borderColor;
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }

    if (el.type === 'badge') {
      const label = resolveElementBoundText(el, bindingCtx);
      if (el.style.shapeVariant === 'hexagon_banner') {
        const tip = 24;
        ctx.beginPath();
        ctx.moveTo(el.x + tip, el.y + 2);
        ctx.lineTo(el.x + el.width - tip, el.y + 2);
        ctx.lineTo(el.x + el.width - 2, el.y + el.height / 2);
        ctx.lineTo(el.x + el.width - tip, el.y + el.height - 2);
        ctx.lineTo(el.x + tip, el.y + el.height - 2);
        ctx.lineTo(el.x + 2, el.y + el.height / 2);
        ctx.closePath();
        ctx.fillStyle = el.style.backgroundColor ?? activePalette.primary;
        ctx.fill();
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = el.style.borderColor ?? activePalette.accent ?? '#D4AF37';
        ctx.stroke();
      } else {
        const radius = resolveNumericRadius(el.style.borderRadius, el.width, el.height);
        const shadow = resolveCanvasShadowParams(el.style);
        if (shadow) {
          ctx.shadowColor = shadow.color;
          ctx.shadowBlur = shadow.blur;
          ctx.shadowOffsetX = shadow.offsetX;
          ctx.shadowOffsetY = shadow.offsetY;
        }
        drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
        if (el.style.gradientColor && el.style.backgroundColor) {
          const grad = ctx.createLinearGradient(el.x, el.y, el.x + el.width, el.y + el.height);
          grad.addColorStop(0, el.style.backgroundColor);
          grad.addColorStop(1, el.style.gradientColor);
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = el.style.backgroundColor ?? '#064E3B';
        }
        ctx.fill();
        ctx.shadowColor = 'transparent';
        if (el.style.borderWidth && el.style.borderColor) {
          ctx.lineWidth = el.style.borderWidth;
          ctx.strokeStyle = el.style.borderColor;
          ctx.setLineDash(
            el.style.borderStyle === 'dashed'
              ? [10, 6]
              : el.style.borderStyle === 'dotted'
              ? [2, 5]
              : []
          );
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      const padX = el.style.paddingX ?? 12;
      const padY = el.style.paddingY ?? 4;
      drawFittedTextElement(
        ctx,
        label,
        el.x + padX,
        el.y + padY,
        Math.max(30, el.width - padX * 2),
        Math.max(16, el.height - padY * 2),
        { ...el.style, textAlign: 'center', maxLines: el.style.maxLines ?? 1 }
      );
      ctx.restore();
      continue;
    }

    // Default: text element
    const textVal = resolveElementBoundText(el, bindingCtx);
    drawFittedTextElement(ctx, textVal, el.x, el.y, el.width, el.height, el.style);
    ctx.restore();
  }

  ctx.restore();
  return canvas.toDataURL('image/png');
}

function drawVectorCardFallback(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  recipient: CardRecipient,
  customization: CardCustomization,
  settings: AppSettings,
  side: 'front' | 'back',
  institutionProfile?: InstitutionProfile | null
) {
  const tpl = getTemplateById(customization.templateId);
  const profile = resolveInstitutionProfileFromSettings(
    settings,
    institutionProfile,
    tpl.defaultSubtitle
  );
  const [pR, pG, pB] = hexToRgbTuple(
    customization.customPrimaryHex || profile.accentColor || '#064E3B'
  );

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, w, h, 3, 3, 'FD');

  doc.setFillColor(pR, pG, pB);
  doc.rect(x, y, w, Math.min(13, h * 0.22), 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(7.5);
  doc.text(profile.institutionName.slice(0, 42), x + 3, y + 6);
  doc.setFontSize(5.5);
  doc.text(
    side === 'back' ? customization.backHeading : customization.cardTitle || tpl.defaultTitle,
    x + 3,
    y + 10.5
  );

  doc.setTextColor(20, 45, 38);
  if (side === 'front') {
    doc.setFontSize(8.5);
    doc.text(recipient.fullName.slice(0, 32), x + 3, y + 22);
    doc.setFontSize(6.5);
    doc.text(
      `${recipient.primaryIdLabel}: ${recipient.primaryIdValue}`,
      x + 3,
      y + 27.5
    );
    doc.text(recipient.badgeText.slice(0, 34), x + 3, y + 32.5);
  } else {
    doc.setFontSize(6);
    customization.backRules.slice(0, 4).forEach((rule, idx) => {
      doc.text(`${idx + 1}. ${rule.slice(0, 44)}`, x + 3, y + 20 + idx * 5);
    });
  }
}

function drawCropMarks(doc: jsPDF, x: number, y: number, w: number, h: number) {
  const len = 2.6;
  const gap = 0.8;
  doc.setDrawColor(120, 130, 126);
  doc.setLineWidth(0.2);

  // Top-left
  doc.line(x - gap - len, y, x - gap, y);
  doc.line(x, y - gap - len, x, y - gap);
  // Top-right
  doc.line(x + w + gap, y, x + w + gap + len, y);
  doc.line(x + w, y - gap - len, x + w, y - gap);
  // Bottom-left
  doc.line(x - gap - len, y + h, x - gap, y + h);
  doc.line(x, y + h + gap, x, y + h + gap + len);
  // Bottom-right
  doc.line(x + w + gap, y + h, x + w + gap + len, y + h);
  doc.line(x + w, y + h + gap, x + w, y + h + gap + len);
}

export async function downloadSingleCardPng(
  recipient: CardRecipient,
  customization: CardCustomization,
  settings: AppSettings,
  side: 'front' | 'back' = 'front',
  options?: {
    elements?: CardElementSchema[];
    institutionProfile?: InstitutionProfile | null;
    exportDomElement?: HTMLElement | null;
  }
): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const dims = getCanvasDimensionsPx(customization.orientation);
  const preset = getPresetElementsForTemplate(
    customization.templateId,
    customization.orientation
  );
  const elements =
    options?.elements ?? (side === 'back' ? preset.backElements : preset.frontElements);
  const profile = resolveInstitutionProfileFromSettings(
    settings,
    options?.institutionProfile,
    preset.template.defaultSubtitle
  );

  let dataUrl: string | null = null;
  if (options?.exportDomElement) {
    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      dataUrl = await toPng(options.exportDomElement, {
        cacheBust: true,
        pixelRatio: 1,
        canvasWidth: dims.width,
        canvasHeight: dims.height,
      });
    } catch {
      dataUrl = null;
    }
  }

  if (!dataUrl) {
    dataUrl = await renderElementsToCanvasDataUrl({
      elements,
      side,
      recipient,
      customization,
      institutionProfile: profile,
      academicYear: settings.academicYear || '2026/2027',
      backgroundUrl:
        side === 'back' ? customization.backBackgroundUrl : customization.frontBackgroundUrl,
      scale: 1,
    });
  }

  if (!dataUrl) return false;
  const link = document.createElement('a');
  const slug = sanitizeFileSlug(`${customization.cardTitle}_${recipient.fullName}_${side}`);
  link.href = dataUrl;
  link.download = `SAKALA_${slug}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  return true;
}

export async function exportCardsSinglePagePDF(
  recipients: CardRecipient[],
  customization: CardCustomization,
  settings: AppSettings,
  options?: {
    frontElements?: CardElementSchema[];
    backElements?: CardElementSchema[];
    institutionProfile?: InstitutionProfile | null;
    frontDomElement?: HTMLElement | null;
    backDomElement?: HTMLElement | null;
    skipSave?: boolean;
  }
): Promise<jsPDF> {
  const { widthMm: cardW, heightMm: cardH } = resolveCardMm(customization);
  const orientation = customization.orientation === 'landscape' ? 'landscape' : 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: [cardW, cardH],
  });

  const preset = getPresetElementsForTemplate(
    customization.templateId,
    customization.orientation
  );
  const frontElements = options?.frontElements ?? preset.frontElements;
  const backElements = options?.backElements ?? preset.backElements;
  const profile = resolveInstitutionProfileFromSettings(
    settings,
    options?.institutionProfile,
    preset.template.defaultSubtitle
  );
  const dims = getCanvasDimensionsPx(customization.orientation);

  let pageCreated = false;
  for (let idx = 0; idx < recipients.length; idx += 1) {
    const recipient = recipients[idx]!;
    if (pageCreated) {
      doc.addPage([cardW, cardH], orientation);
    }
    pageCreated = true;

    let frontImg: string | null = null;
    if (idx === 0 && recipients.length === 1 && options?.frontDomElement && typeof document !== 'undefined') {
      try {
        if (document.fonts?.ready) await document.fonts.ready;
        frontImg = await toPng(options.frontDomElement, {
          cacheBust: true,
          pixelRatio: 1,
          canvasWidth: dims.width,
          canvasHeight: dims.height,
        });
      } catch {
        frontImg = null;
      }
    }
    if (!frontImg) {
      frontImg = await renderElementsToCanvasDataUrl({
        elements: frontElements,
        side: 'front',
        recipient,
        customization,
        institutionProfile: profile,
        academicYear: settings.academicYear || '2026/2027',
        backgroundUrl: customization.frontBackgroundUrl,
        scale: 1,
      });
    }

    if (frontImg) {
      doc.addImage(frontImg, 'PNG', 0, 0, cardW, cardH);
    } else {
      drawVectorCardFallback(
        doc,
        0,
        0,
        cardW,
        cardH,
        recipient,
        customization,
        settings,
        'front',
        profile
      );
    }

    if (customization.showBackSide) {
      doc.addPage([cardW, cardH], orientation);
      let backImg: string | null = null;
      if (idx === 0 && recipients.length === 1 && options?.backDomElement && typeof document !== 'undefined') {
        try {
          if (document.fonts?.ready) await document.fonts.ready;
          backImg = await toPng(options.backDomElement, {
            cacheBust: true,
            pixelRatio: 1,
            canvasWidth: dims.width,
            canvasHeight: dims.height,
          });
        } catch {
          backImg = null;
        }
      }
      if (!backImg) {
        backImg = await renderElementsToCanvasDataUrl({
          elements: backElements,
          side: 'back',
          recipient,
          customization,
          institutionProfile: profile,
          academicYear: settings.academicYear || '2026/2027',
          backgroundUrl: customization.backBackgroundUrl,
          scale: 1,
        });
      }

      if (backImg) {
        doc.addImage(backImg, 'PNG', 0, 0, cardW, cardH);
      } else {
        drawVectorCardFallback(
          doc,
          0,
          0,
          cardW,
          cardH,
          recipient,
          customization,
          settings,
          'back',
          profile
        );
      }
    }
  }

  if (typeof document !== 'undefined' && !options?.skipSave) {
    const firstSlug =
      recipients.length === 1
        ? sanitizeFileSlug(recipients[0]!.fullName)
        : `${recipients.length}kartu`;
    const slug = sanitizeFileSlug(customization.cardTitle || 'Kartu_Sekolah');
    doc.save(`SAKALA_${slug}_Satuan_${firstSlug}.pdf`);
  }
  return doc;
}

export interface ExportA4Options {
  frontElements?: CardElementSchema[];
  backElements?: CardElementSchema[];
  institutionProfile?: InstitutionProfile | null;
  sampleOnly?: boolean;
  offsetXMm?: number;
  offsetYMm?: number;
  onProgress?: (done: number, total: number, label: string) => void;
  skipSave?: boolean;
}

export async function exportCardsA4MultiUpPDF(
  recipients: CardRecipient[],
  customization: CardCustomization,
  settings: AppSettings,
  options?: ExportA4Options
): Promise<jsPDF> {
  const { widthMm: cardW, heightMm: cardH } = resolveCardMm(customization);

  // CR80 Portrait (54x85.6mm) => 8 cards/page on A4 Landscape (4 cols x 2 rows)
  // CR80 Landscape (85.6x54mm) => 10 cards/page on A4 Portrait (2 cols x 5 rows)
  const useLandscapeSheet =
    customization.sizePreset === 'cr80' && customization.orientation === 'portrait';
  const sheetOrientation: 'portrait' | 'landscape' = useLandscapeSheet ? 'landscape' : 'portrait';
  const pageW = useLandscapeSheet ? 297 : 210;
  const pageH = useLandscapeSheet ? 210 : 297;

  const doc = new jsPDF({
    orientation: sheetOrientation,
    unit: 'mm',
    format: 'a4',
  });

  const gapX = useLandscapeSheet ? 6 : 5;
  const gapY = useLandscapeSheet ? 6 : 3.2;
  const marginX = 10;
  const marginY = useLandscapeSheet ? 10 : 5.5;

  const cols = useLandscapeSheet
    ? 4
    : customization.sizePreset === 'cr80' && customization.orientation === 'landscape'
    ? 2
    : Math.max(1, Math.floor((pageW - marginX * 2 + gapX) / (cardW + gapX)));
  const rows = useLandscapeSheet
    ? 2
    : customization.sizePreset === 'cr80' && customization.orientation === 'landscape'
    ? 5
    : Math.max(1, Math.floor((pageH - marginY * 2 + gapY) / (cardH + gapY)));
  const perPage = cols * rows;

  const gridW = cols * cardW + (cols - 1) * gapX;
  const gridH = rows * cardH + (rows - 1) * gapY;
  const startX = (pageW - gridW) / 2;
  const startY = (pageH - gridH) / 2;

  const preset = getPresetElementsForTemplate(
    customization.templateId,
    customization.orientation
  );
  const frontElements = options?.frontElements ?? preset.frontElements;
  const backElements = options?.backElements ?? preset.backElements;
  const profile = resolveInstitutionProfileFromSettings(
    settings,
    options?.institutionProfile,
    preset.template.defaultSubtitle
  );

  const offsetX = options?.offsetXMm ?? 0;
  const offsetY = options?.offsetYMm ?? 0;
  const list = options?.sampleOnly ? recipients.slice(0, perPage) : recipients;
  const totalSteps = list.length * (customization.showBackSide ? 2 : 1);
  let completedSteps = 0;
  let pageCreated = false;

  for (let start = 0; start < list.length; start += perPage) {
    const batch = list.slice(start, start + perPage);
    if (pageCreated) doc.addPage('a4', sheetOrientation);
    pageCreated = true;

    doc.setFontSize(7);
    doc.setTextColor(85, 100, 95);
    doc.text(
      `${customization.cardTitle || 'Kartu Sekolah'} · Depan (${start + 1}–${
        start + batch.length
      } dari ${list.length})`,
      startX,
      Math.max(4.2, startY - 2.4)
    );

    for (let i = 0; i < batch.length; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);

      const frontImg = await renderElementsToCanvasDataUrl({
        elements: frontElements,
        side: 'front',
        recipient: batch[i]!,
        customization,
        institutionProfile: profile,
        academicYear: settings.academicYear || '2026/2027',
        backgroundUrl: customization.frontBackgroundUrl,
        scale: 1,
      });

      if (frontImg) {
        doc.addImage(frontImg, 'PNG', x, y, cardW, cardH);
      } else {
        drawVectorCardFallback(
          doc,
          x,
          y,
          cardW,
          cardH,
          batch[i]!,
          customization,
          settings,
          'front',
          profile
        );
      }
      drawCropMarks(doc, x, y, cardW, cardH);
      completedSteps += 1;
      options?.onProgress?.(completedSteps, totalSteps, `Merender depan: ${batch[i]!.fullName}`);
    }

    // Yield main thread between pages so UI stays responsive on large batches
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    if (customization.showBackSide) {
      doc.addPage('a4', sheetOrientation);
      doc.setFontSize(7);
      doc.setTextColor(85, 100, 95);
      doc.text(
        `${customization.cardTitle || 'Kartu Sekolah'} · Belakang Dupleks (${start + 1}–${
          start + batch.length
        })${offsetX || offsetY ? ` · Kalibrasi (${offsetX}mm, ${offsetY}mm)` : ''}`,
        startX,
        Math.max(4.2, startY - 2.4)
      );

      for (let i = 0; i < batch.length; i += 1) {
        const col = i % cols;
        const mirroredCol = cols - 1 - col;
        const row = Math.floor(i / cols);
        const x = startX + mirroredCol * (cardW + gapX) + offsetX;
        const y = startY + row * (cardH + gapY) + offsetY;

        const backImg = await renderElementsToCanvasDataUrl({
          elements: backElements,
          side: 'back',
          recipient: batch[i]!,
          customization,
          institutionProfile: profile,
          academicYear: settings.academicYear || '2026/2027',
          backgroundUrl: customization.backBackgroundUrl,
          scale: 1,
        });

        if (backImg) {
          doc.addImage(backImg, 'PNG', x, y, cardW, cardH);
        } else {
          drawVectorCardFallback(
            doc,
            x,
            y,
            cardW,
            cardH,
            batch[i]!,
            customization,
            settings,
            'back',
            profile
          );
        }
        drawCropMarks(doc, x, y, cardW, cardH);
        completedSteps += 1;
        options?.onProgress?.(
          completedSteps,
          totalSteps,
          `Merender belakang: ${batch[i]!.fullName}`
        );
      }

      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  if (typeof document !== 'undefined' && !options?.skipSave) {
    const slug = sanitizeFileSlug(customization.cardTitle || 'Kartu_Sekolah');
    const suffix = options?.sampleOnly ? 'Sampel_1Halaman' : `${list.length}kartu`;
    doc.save(`SAKALA_${slug}_A4_${suffix}.pdf`);
  }
  return doc;
}
