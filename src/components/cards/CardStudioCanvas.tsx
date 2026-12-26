import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  CalendarDays,
  GraduationCap,
  Home,
  IdCard,
  MapPin,
  User,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  getCanvasDimensionsPx,
  getPaletteById,
  getTemplateById,
} from '../../domain/cards/templates';
import type {
  CardCustomization,
  CardElementSchema,
  CardRecipient,
  InstitutionProfile,
} from '../../domain/cards/types';
import {
  buildStructuredBiodataRows,
  generateBarcodeBars,
  resolveElementWithPalette,
  resolveWebsiteDisplay,
  type BiodataIconKind,
} from '../../utils/cardBarcode';
import { CardSvgDecor } from './CardSvgDecor';
import { CardIconRenderer } from './CardIconRenderer';
import {
  resolveBorderStyleCss,
  resolveElementBackgroundCss,
  resolveElementFilterCss,
  resolveElementShadowCss,
} from './CardStyleHelpers';
import { SmartAutoText } from './SmartAutoText';
import { SmartPhotoFrame } from './SmartPhotoFrame';

export interface CardStudioBindingContext {
  recipient: CardRecipient;
  customization: CardCustomization;
  institutionProfile: InstitutionProfile;
  academicYear: string;
}

export function resolveElementBoundText(
  el: CardElementSchema,
  ctx: CardStudioBindingContext
): string {
  const { recipient, customization, institutionProfile, academicYear } = ctx;
  switch (el.bindingKey) {
    case 'fullName':
      return recipient.fullName || el.content || 'Nama Pemegang Kartu';
    case 'primaryIdLabel':
      return recipient.primaryIdLabel || 'ID';
    case 'primaryIdValue':
      return recipient.primaryIdValue || '—';
    case 'primaryIdLine':
      return `${recipient.primaryIdLabel || 'ID'} · ${recipient.primaryIdValue || '—'}`;
    case 'secondaryLabel':
      return recipient.secondaryLabel || '';
    case 'secondaryValue':
      return recipient.secondaryValue || '';
    case 'badgeText':
      return recipient.badgeText || el.content || '';
    case 'metaLine':
      return recipient.metaLine || '';
    case 'birthLine':
      return recipient.birthLine || recipient.metaLine || '—';
    case 'guardianLine':
      return recipient.guardianLine || '';
    case 'guardianPhone':
      return recipient.guardianPhone || '—';
    case 'bloodType':
      return recipient.bloodType || '—';
    case 'examRoomOrPost':
      return recipient.examRoomOrPost || recipient.secondaryValue || '—';
    case 'sessionOrShift':
      return recipient.sessionOrShift || '—';
    case 'roleOrPosition':
      return recipient.roleOrPosition || recipient.badgeText || '—';
    case 'className':
      return (
        recipient.className ||
        recipient.badgeText?.replace(/^Kelas\s+/i, '').slice(0, 8) ||
        'VII-A'
      );
    case 'academicYear':
      return academicYear || el.content || '2026/2027';
    case 'cardTitle':
      return customization.cardTitle || el.content;
    case 'eventSubtitle':
      return customization.eventSubtitle || institutionProfile.subHeader || el.content;
    case 'validUntil': {
      const rawValid = recipient.validUntilOverride?.trim() || customization.validUntil;
      return rawValid
        ? rawValid.toLowerCase().includes('berlaku')
          ? rawValid
          : `Berlaku s.d. ${rawValid}`
        : el.content;
    }
    case 'issuePlaceDate':
      return customization.issuePlaceDate || el.content;
    case 'institutionName':
      return institutionProfile.institutionName || el.content;
    case 'subHeader':
      return institutionProfile.subHeader || el.content;
    case 'leaderName':
      return institutionProfile.leaderName || el.content;
    case 'leaderNip':
      return institutionProfile.leaderNip ? `NIP. ${institutionProfile.leaderNip}` : '';
    case 'backHeading':
      return customization.backHeading || el.content;
    case 'backRulesText':
      return customization.backRules
        .filter((r) => r.trim().length > 0)
        .slice(0, 4)
        .map((r, i) => `${i + 1}. ${r}`)
        .join('\n');
    case 'returnNote':
      return customization.returnNote || el.content;
    case 'qrPayload':
      return recipient.qrPayload || recipient.primaryIdValue || recipient.fullName || 'SAKALA';
    case 'mottoText': {
      const rawMotto = customization.mottoText?.trim() || el.content || 'Berilmu\nBerakhlak\nBerprestasi';
      if (el.style.maxLines === 1) {
        return rawMotto.replace(/\s*\n+\s*/g, ', ');
      }
      return rawMotto;
    }
    case 'secondaryMotto':
      return (
        customization.secondaryMotto?.trim() ||
        el.content ||
        'Menuntut Ilmu\nMeraih Masa Depan'
      );
    case 'websiteUrl':
      return resolveWebsiteDisplay(customization, institutionProfile);
    case 'barcodeCode': {
      const idVal = (recipient.nisn || recipient.primaryIdValue || '0123456789')
        .replace(/[^A-Z0-9-]/gi, '')
        .slice(0, 14);
      const words = institutionProfile.institutionName
        .replace(/[^A-Za-z0-9\s]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const prefix =
        words.length > 0
          ? words
              .map((w) => w[0])
              .join('')
              .toUpperCase()
              .slice(0, 7)
          : 'SAKALA';
      return `${prefix}-${idVal || '2026'}`;
    }
    case 'institutionAddress':
      return [institutionProfile.institutionName, institutionProfile.subHeader]
        .filter((part) => Boolean(part && part.trim()))
        .join('\n');
    default:
      return el.content;
  }
}

function resolveElementImageSrc(
  el: CardElementSchema,
  ctx: CardStudioBindingContext
): string {
  switch (el.bindingKey) {
    case 'photoDataUrl':
      return ctx.recipient.photoDataUrl || '';
    case 'logoUrl':
      return ctx.institutionProfile.logoUrl || '';
    case 'signatureUrl':
      return ctx.institutionProfile.signatureUrl || '';
    case 'stampUrl':
      return ctx.institutionProfile.stampUrl || '';
    default:
      return el.content || '';
  }
}

function renderBiodataIconSvg(kind: BiodataIconKind, color: string) {
  switch (kind) {
    case 'user':
      return <User size={13} color={color} strokeWidth={2} aria-hidden="true" />;
    case 'pin':
      return <MapPin size={13} color={color} strokeWidth={2} aria-hidden="true" />;
    case 'calendar':
      return <CalendarDays size={13} color={color} strokeWidth={2} aria-hidden="true" />;
    case 'card':
      return <IdCard size={13} color={color} strokeWidth={2} aria-hidden="true" />;
    case 'grad':
      return <GraduationCap size={13} color={color} strokeWidth={2} aria-hidden="true" />;
    case 'home':
      return <Home size={13} color={color} strokeWidth={2} aria-hidden="true" />;
  }
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface SnapGuideLine {
  axis: 'x' | 'y';
  pos: number;
  start: number;
  end: number;
  isCenter?: boolean;
}

type DragSession =
  | {
      mode: 'move';
      elementId: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origElements: CardElementSchema[];
      moved: boolean;
    }
  | {
      mode: 'resize';
      handle: ResizeHandle;
      elementId: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      origElements: CardElementSchema[];
      moved: boolean;
    }
  | {
      mode: 'rotate';
      elementId: string;
      centerClientX: number;
      centerClientY: number;
      startAngleRad: number;
      origRotation: number;
      origElements: CardElementSchema[];
      moved: boolean;
    };

export interface CardStudioCanvasProps {
  elements: CardElementSchema[];
  side: 'front' | 'back';
  context: CardStudioBindingContext;
  backgroundUrl?: string;
  interactive?: boolean;
  selectedElementId?: string | null;
  fixedScale?: number;
  zoomScaleMultiplier?: number;
  maxStageHeightPx?: number;
  exportDomId?: string;
  hidePlaceholdersForExport?: boolean;
  onSelectElement?: (elementId: string | null) => void;
  onLiveElementsChange?: (elements: CardElementSchema[]) => void;
  onCommitElementsBeforeChange?: (previousElements: CardElementSchema[]) => void;
  onInlineTextCommit?: (element: CardElementSchema, nextText: string) => void;
}

const SNAP_THRESHOLD = 7;
const ROTATION_SNAP_TARGETS = [-180, -135, -90, -45, 0, 45, 90, 135, 180];

export function CardStudioCanvas({
  elements,
  side,
  context,
  backgroundUrl,
  interactive = true,
  selectedElementId = null,
  fixedScale,
  zoomScaleMultiplier = 1,
  maxStageHeightPx,
  exportDomId,
  hidePlaceholdersForExport = false,
  onSelectElement,
  onLiveElementsChange,
  onCommitElementsBeforeChange,
  onInlineTextCommit,
}: CardStudioCanvasProps) {
  const orientation = context.customization.orientation;
  const dims = getCanvasDimensionsPx(orientation);
  const template = getTemplateById(context.customization.templateId);
  const activePalette = useMemo(
    () =>
      getPaletteById(
        context.customization.paletteId || template.defaultPaletteId,
        context.customization.customPrimaryHex
      ),
    [context.customization.paletteId, context.customization.customPrimaryHex, template.defaultPaletteId]
  );

  const wrapperRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const latestElementsRef = useRef<CardElementSchema[]>(elements);
  latestElementsRef.current = elements;

  const [autoScale, setAutoScale] = useState<number>(() =>
    fixedScale ?? (orientation === 'portrait' ? 0.44 : 0.44)
  );
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);
  const [activeInteractionHud, setActiveInteractionHud] = useState<{
    elementId: string;
    label: string;
  } | null>(null);
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');
  const inlineInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editingElementId && selectedElementId !== editingElementId) {
      setEditingElementId(null);
    }
  }, [editingElementId, selectedElementId]);

  useEffect(() => {
    if (editingElementId && inlineInputRef.current) {
      inlineInputRef.current.focus();
      inlineInputRef.current.select();
    }
  }, [editingElementId]);

  useEffect(() => {
    if (fixedScale !== undefined) {
      setAutoScale(fixedScale);
      return;
    }
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const recalc = () => {
      const availW = Math.max(200, el.clientWidth - 16);
      let nextScale = availW / dims.width;
      if (maxStageHeightPx && maxStageHeightPx > 80) {
        nextScale = Math.min(nextScale, (maxStageHeightPx - 12) / dims.height);
      }
      const clamped = Math.max(0.18, Math.min(1, nextScale));
      setAutoScale((prev) => (Math.abs(prev - clamped) < 0.0005 ? prev : clamped));
    };

    recalc();
    let rafId = 0;
    const ro = new ResizeObserver(() => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        recalc();
      });
    });
    ro.observe(el);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [dims.width, dims.height, fixedScale, maxStageHeightPx]);

  const effectiveScale = useMemo(() => {
    const base = fixedScale ?? autoScale;
    if (fixedScale !== undefined) return base;
    return Math.max(0.18, Math.min(1.4, base * zoomScaleMultiplier));
  }, [fixedScale, autoScale, zoomScaleMultiplier]);

  const isUploadedTemplate = context.customization.templateId.startsWith('uploaded-');
  const surfaceBg =
    isUploadedTemplate
      ? activePalette.surface || '#FCF7EE'
      : side === 'back'
      ? '#FFFFFF'
      : context.customization.customPrimaryHex && template.isDark
      ? context.customization.customPrimaryHex
      : template.surfaceBackground;
  const isDarkFront = side === 'front' && Boolean(template.isDark);

  const sortedElements = useMemo(
    () =>
      [...elements]
        .filter((el) => !el.hidden)
        .filter((el) => {
          if (el.type === 'qrcode' && !context.customization.showQrCode) return false;
          if (el.type === 'signature' && !context.customization.showSignature) return false;
          return true;
        })
        .map((el) => resolveElementWithPalette(el, activePalette, context.customization.templateId))
        .sort((a, b) => a.zIndex - b.zIndex),
    [
      elements,
      context.customization.showQrCode,
      context.customization.showSignature,
      context.customization.templateId,
      activePalette,
    ]
  );

  const computeSnapPosition = useCallback(
    (
      movingEl: CardElementSchema,
      candidateX: number,
      candidateY: number
    ): { x: number; y: number; guides: SnapGuideLine[] } => {
      const guides: SnapGuideLine[] = [];
      let snappedX = candidateX;
      let snappedY = candidateY;

      interface TargetCandidate {
        pos: number;
        spanStart: number;
        spanEnd: number;
        isCenter?: boolean;
      }

      const xTargets: TargetCandidate[] = [
        { pos: 0, spanStart: 0, spanEnd: dims.height },
        { pos: 28, spanStart: 0, spanEnd: dims.height },
        { pos: dims.width / 2, spanStart: 0, spanEnd: dims.height, isCenter: true },
        { pos: dims.width - 28, spanStart: 0, spanEnd: dims.height },
        { pos: dims.width, spanStart: 0, spanEnd: dims.height },
      ];
      const yTargets: TargetCandidate[] = [
        { pos: 0, spanStart: 0, spanEnd: dims.width },
        { pos: 28, spanStart: 0, spanEnd: dims.width },
        { pos: dims.height / 2, spanStart: 0, spanEnd: dims.width, isCenter: true },
        { pos: dims.height - 28, spanStart: 0, spanEnd: dims.width },
        { pos: dims.height, spanStart: 0, spanEnd: dims.width },
      ];

      for (const other of latestElementsRef.current) {
        if (other.id === movingEl.id || other.hidden || other.type === 'svg_decor') continue;
        xTargets.push(
          { pos: other.x, spanStart: other.y, spanEnd: other.y + other.height },
          {
            pos: other.x + other.width / 2,
            spanStart: other.y,
            spanEnd: other.y + other.height,
            isCenter: true,
          },
          { pos: other.x + other.width, spanStart: other.y, spanEnd: other.y + other.height }
        );
        yTargets.push(
          { pos: other.y, spanStart: other.x, spanEnd: other.x + other.width },
          {
            pos: other.y + other.height / 2,
            spanStart: other.x,
            spanEnd: other.x + other.width,
            isCenter: true,
          },
          { pos: other.y + other.height, spanStart: other.x, spanEnd: other.x + other.width }
        );
      }

      const anchorsX = [
        { offset: 0, val: candidateX },
        { offset: movingEl.width / 2, val: candidateX + movingEl.width / 2 },
        { offset: movingEl.width, val: candidateX + movingEl.width },
      ];
      let bestDx = SNAP_THRESHOLD + 1;
      let matchedX: TargetCandidate | null = null;
      for (const anchor of anchorsX) {
        for (const t of xTargets) {
          const diff = Math.abs(anchor.val - t.pos);
          if (diff < bestDx) {
            bestDx = diff;
            snappedX = Math.round(t.pos - anchor.offset);
            matchedX = t;
          }
        }
      }

      const anchorsY = [
        { offset: 0, val: candidateY },
        { offset: movingEl.height / 2, val: candidateY + movingEl.height / 2 },
        { offset: movingEl.height, val: candidateY + movingEl.height },
      ];
      let bestDy = SNAP_THRESHOLD + 1;
      let matchedY: TargetCandidate | null = null;
      for (const anchor of anchorsY) {
        for (const t of yTargets) {
          const diff = Math.abs(anchor.val - t.pos);
          if (diff < bestDy) {
            bestDy = diff;
            snappedY = Math.round(t.pos - anchor.offset);
            matchedY = t;
          }
        }
      }

      if (matchedX && bestDx <= SNAP_THRESHOLD) {
        const start = Math.max(0, Math.min(snappedY, matchedX.spanStart) - 8);
        const end = Math.min(dims.height, Math.max(snappedY + movingEl.height, matchedX.spanEnd) + 8);
        guides.push({
          axis: 'x',
          pos: matchedX.pos,
          start: matchedX.isCenter && matchedX.pos === dims.width / 2 ? 0 : start,
          end: matchedX.isCenter && matchedX.pos === dims.width / 2 ? dims.height : end,
          isCenter: matchedX.isCenter,
        });
      }

      if (matchedY && bestDy <= SNAP_THRESHOLD) {
        const start = Math.max(0, Math.min(snappedX, matchedY.spanStart) - 8);
        const end = Math.min(dims.width, Math.max(snappedX + movingEl.width, matchedY.spanEnd) + 8);
        guides.push({
          axis: 'y',
          pos: matchedY.pos,
          start: matchedY.isCenter && matchedY.pos === dims.height / 2 ? 0 : start,
          end: matchedY.isCenter && matchedY.pos === dims.height / 2 ? dims.width : end,
          isCenter: matchedY.isCenter,
        });
      }

      return { x: Math.round(snappedX), y: Math.round(snappedY), guides };
    },
    [dims.width, dims.height]
  );

  useEffect(() => {
    if (!interactive) return;

    const handlePointerMove = (e: globalThis.PointerEvent) => {
      const session = dragRef.current;
      if (!session) return;

      if (session.mode === 'rotate') {
        const currentRad = Math.atan2(
          e.clientY - session.centerClientY,
          e.clientX - session.centerClientX
        );
        const deltaDeg = ((currentRad - session.startAngleRad) * 180) / Math.PI;
        if (Math.abs(deltaDeg) > 0.8) {
          session.moved = true;
        }
        let nextAngle = Math.round(session.origRotation + deltaDeg);
        while (nextAngle > 180) nextAngle -= 360;
        while (nextAngle < -180) nextAngle += 360;

        if (e.shiftKey) {
          nextAngle = Math.round(nextAngle / 15) * 15;
        } else {
          for (const target of ROTATION_SNAP_TARGETS) {
            if (Math.abs(nextAngle - target) <= 4) {
              nextAngle = target;
              break;
            }
          }
        }

        setActiveInteractionHud({
          elementId: session.elementId,
          label: `${nextAngle}°`,
        });
        const nextElements = session.origElements.map((item) =>
          item.id === session.elementId ? { ...item, rotation: nextAngle } : item
        );
        onLiveElementsChange?.(nextElements);
        return;
      }

      const dx = (e.clientX - session.startClientX) / effectiveScale;
      const dy = (e.clientY - session.startClientY) / effectiveScale;

      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        session.moved = true;
      }

      if (session.mode === 'move') {
        const targetEl = session.origElements.find((item) => item.id === session.elementId);
        if (!targetEl) return;

        const rawX = session.origX + dx;
        const rawY = session.origY + dy;
        const { x: snapX, y: snapY, guides } = computeSnapPosition(targetEl, rawX, rawY);
        const clampedX = Math.max(-targetEl.width + 20, Math.min(dims.width - 20, snapX));
        const clampedY = Math.max(-targetEl.height + 20, Math.min(dims.height - 20, snapY));

        setSnapGuides(guides);
        setActiveInteractionHud({
          elementId: session.elementId,
          label: `X:${clampedX} Y:${clampedY}`,
        });
        const nextElements = session.origElements.map((item) =>
          item.id === session.elementId ? { ...item, x: clampedX, y: clampedY } : item
        );
        onLiveElementsChange?.(nextElements);
      } else {
        const targetEl = session.origElements.find((item) => item.id === session.elementId);
        if (!targetEl) return;

        const isLine = targetEl.type === 'shape' && targetEl.style.shapeVariant === 'line';
        const minW = targetEl.type === 'qrcode' ? 90 : isLine ? 24 : 28;
        const minH = targetEl.type === 'qrcode' ? 90 : isLine ? 4 : 20;
        let nextX = session.origX;
        let nextY = session.origY;
        let nextW = session.origW;
        let nextH = session.origH;

        if (session.handle.includes('e')) {
          nextW = Math.max(minW, Math.round(session.origW + dx));
        }
        if (session.handle.includes('w')) {
          const proposedW = Math.max(minW, Math.round(session.origW - dx));
          nextX = Math.round(session.origX + (session.origW - proposedW));
          nextW = proposedW;
        }
        if (session.handle.includes('s')) {
          nextH = Math.max(minH, Math.round(session.origH + dy));
        }
        if (session.handle.includes('n')) {
          const proposedH = Math.max(minH, Math.round(session.origH - dy));
          nextY = Math.round(session.origY + (session.origH - proposedH));
          nextH = proposedH;
        }

        if (targetEl.type === 'qrcode' || targetEl.style.lockedAspect) {
          const square = Math.max(minW, Math.max(nextW, nextH));
          if (session.handle.includes('w')) {
            nextX = Math.round(session.origX + (session.origW - square));
          }
          if (session.handle.includes('n')) {
            nextY = Math.round(session.origY + (session.origH - square));
          }
          nextW = square;
          nextH = square;
        }

        const isSideTextWidthResize =
          targetEl.type === 'text' &&
          (session.handle === 'e' || session.handle === 'w') &&
          targetEl.style.wrapText === undefined;

        setActiveInteractionHud({
          elementId: session.elementId,
          label: `${nextW} × ${nextH}`,
        });
        const nextElements = session.origElements.map((item) =>
          item.id === session.elementId
            ? {
                ...item,
                x: nextX,
                y: nextY,
                width: nextW,
                height: nextH,
                style: isSideTextWidthResize
                  ? { ...item.style, wrapText: true }
                  : item.style,
              }
            : item
        );
        onLiveElementsChange?.(nextElements);
      }
    };

    const handlePointerUp = () => {
      const session = dragRef.current;
      if (!session) return;
      dragRef.current = null;
      setSnapGuides([]);
      setActiveInteractionHud(null);
      if (session.moved) {
        onCommitElementsBeforeChange?.(session.origElements);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [
    interactive,
    effectiveScale,
    dims.width,
    dims.height,
    computeSnapPosition,
    onLiveElementsChange,
    onCommitElementsBeforeChange,
  ]);

  const startMove = (e: ReactPointerEvent<HTMLDivElement>, el: CardElementSchema) => {
    if (!interactive || editingElementId === el.id) return;
    e.stopPropagation();
    onSelectElement?.(el.id);
    if (el.locked) return;

    dragRef.current = {
      mode: 'move',
      elementId: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origElements: latestElementsRef.current,
      moved: false,
    };
  };

  const startResize = (
    e: ReactPointerEvent<HTMLDivElement>,
    el: CardElementSchema,
    handle: ResizeHandle
  ) => {
    if (!interactive || el.locked) return;
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = {
      mode: 'resize',
      handle,
      elementId: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
      origElements: latestElementsRef.current,
      moved: false,
    };
  };

  const startRotate = (e: ReactPointerEvent<HTMLDivElement>, el: CardElementSchema) => {
    if (!interactive || el.locked || !surfaceRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    const surfaceRect = surfaceRef.current.getBoundingClientRect();
    const centerClientX = surfaceRect.left + (el.x + el.width / 2) * effectiveScale;
    const centerClientY = surfaceRect.top + (el.y + el.height / 2) * effectiveScale;
    const startAngleRad = Math.atan2(e.clientY - centerClientY, e.clientX - centerClientX);

    dragRef.current = {
      mode: 'rotate',
      elementId: el.id,
      centerClientX,
      centerClientY,
      startAngleRad,
      origRotation: el.rotation ?? 0,
      origElements: latestElementsRef.current,
      moved: false,
    };
  };

  const handleResizeKeyDown = (
    e: ReactKeyboardEvent<HTMLDivElement>,
    el: CardElementSchema,
    handle: ResizeHandle
  ) => {
    if (!interactive || el.locked) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();

    const step = e.shiftKey ? 10 : 2;
    const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
    const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;

    const isLine = el.type === 'shape' && el.style.shapeVariant === 'line';
    const minW = el.type === 'qrcode' ? 90 : isLine ? 24 : 28;
    const minH = el.type === 'qrcode' ? 90 : isLine ? 4 : 20;

    let nextX = el.x;
    let nextY = el.y;
    let nextW = el.width;
    let nextH = el.height;

    if (handle.includes('e')) {
      nextW = Math.max(minW, el.width + dx);
    }
    if (handle.includes('w')) {
      const proposedW = Math.max(minW, el.width - dx);
      nextX = el.x + (el.width - proposedW);
      nextW = proposedW;
    }
    if (handle.includes('s')) {
      nextH = Math.max(minH, el.height + dy);
    }
    if (handle.includes('n')) {
      const proposedH = Math.max(minH, el.height - dy);
      nextY = el.y + (el.height - proposedH);
      nextH = proposedH;
    }

    if (el.type === 'qrcode' || el.style.lockedAspect) {
      const square = Math.max(minW, Math.max(nextW, nextH));
      if (handle.includes('w')) nextX = el.x + (el.width - square);
      if (handle.includes('n')) nextY = el.y + (el.height - square);
      nextW = square;
      nextH = square;
    }

    const prevElements = latestElementsRef.current;
    onCommitElementsBeforeChange?.(prevElements);
    const nextElements = prevElements.map((item) =>
      item.id === el.id ? { ...item, x: nextX, y: nextY, width: nextW, height: nextH } : item
    );
    onLiveElementsChange?.(nextElements);
  };

  const handleRotateKeyDown = (
    e: ReactKeyboardEvent<HTMLDivElement>,
    el: CardElementSchema
  ) => {
    if (!interactive || el.locked) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();

    const step = e.shiftKey ? 15 : 5;
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? step : -step;
    let nextAngle = (el.rotation ?? 0) + delta;
    while (nextAngle > 180) nextAngle -= 360;
    while (nextAngle < -180) nextAngle += 360;

    const prevElements = latestElementsRef.current;
    onCommitElementsBeforeChange?.(prevElements);
    const nextElements = prevElements.map((item) =>
      item.id === el.id ? { ...item, rotation: nextAngle } : item
    );
    onLiveElementsChange?.(nextElements);
  };

  const beginInlineEdit = (el: CardElementSchema) => {
    if (!interactive || el.locked) return;
    if (el.type !== 'text' && el.type !== 'badge') return;
    const currentText = resolveElementBoundText(el, context);
    setInlineDraft(currentText);
    setEditingElementId(el.id);
    onSelectElement?.(el.id);
  };

  const commitInlineEdit = (el: CardElementSchema) => {
    const nextText = inlineDraft;
    setEditingElementId(null);
    onInlineTextCommit?.(el, nextText);
  };

  const handleInlineKeyDown = (
    e: ReactKeyboardEvent<HTMLTextAreaElement>,
    el: CardElementSchema
  ) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      setEditingElementId(null);
      return;
    }
    if ((e.key === 'Enter' && (e.ctrlKey || e.metaKey)) || (e.key === 'Enter' && el.type === 'badge')) {
      e.preventDefault();
      commitInlineEdit(el);
    }
  };

  const surfaceStyle: CSSProperties = {
    width: `${dims.width}px`,
    height: `${dims.height}px`,
    transform: effectiveScale === 1 ? undefined : `scale(${effectiveScale})`,
    transformOrigin: 'top left',
    backgroundColor: surfaceBg,
    borderRadius: '20px',
    position: 'relative',
    overflow: 'hidden',
    boxShadow: '0 18px 42px rgba(6, 78, 59, 0.16)',
    border: isDarkFront
      ? '2px solid rgba(212, 175, 55, 0.36)'
      : '1.5px solid rgba(6, 78, 59, 0.16)',
    userSelect: 'none',
    touchAction: interactive ? 'none' : undefined,
  };

  const renderElementInner = (el: CardElementSchema) => {
    if (el.type === 'svg_decor') {
      return (
        <CardSvgDecor
          width={el.width}
          height={el.height}
          style={{
            ...el.style,
            showLanyardSlot: context.customization.showLanyardSlot !== false,
          }}
        />
      );
    }

    if (el.type === 'icon') {
      const iconColor = el.style.color || activePalette.primary || '#FFFFFF';
      const pad = el.style.paddingX ?? 0;
      const iconSize = Math.max(12, Math.min(el.width, el.height) - pad * 2);
      const radius =
        el.style.shapeVariant === 'circle' || el.style.shapeVariant === 'pill'
          ? '999px'
          : typeof el.style.borderRadius === 'number'
          ? `${el.style.borderRadius}px`
          : el.style.borderRadius ?? 0;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: `${pad}px`,
            boxSizing: 'border-box',
            ...resolveElementBackgroundCss(el.style, 'transparent'),
            borderColor: el.style.borderColor ?? 'transparent',
            borderWidth: el.style.borderWidth ? `${el.style.borderWidth}px` : undefined,
            borderStyle: resolveBorderStyleCss(el.style),
            borderRadius: radius,
            boxShadow: resolveElementShadowCss(el.style),
            filter: resolveElementFilterCss(el.style),
            mixBlendMode: el.style.mixBlendMode ?? undefined,
            opacity: el.style.opacity ?? 1,
          }}
        >
          <CardIconRenderer
            name={el.style.iconName ?? 'star'}
            size={iconSize}
            color={iconColor}
            strokeWidth={el.style.iconStrokeWidth ?? 2.1}
            filled={Boolean(el.style.iconFill)}
          />
        </div>
      );
    }

    if (el.type === 'shape') {
      if (el.style.shapeVariant === 'line' || el.style.shapeVariant === 'dashed_line') {
        const strokeThickness = Math.max(1, Math.min(el.height, el.style.borderWidth ?? 4));
        const strokeColor =
          el.style.borderColor || el.style.backgroundColor || activePalette.accent || '#064E3B';
        const lineStyle =
          el.style.shapeVariant === 'dashed_line' ? 'dashed' : el.style.borderStyle || 'solid';
        return (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              opacity: el.style.opacity ?? 1,
              filter: resolveElementFilterCss(el.style),
              mixBlendMode: el.style.mixBlendMode ?? undefined,
            }}
          >
            <div
              style={{
                width: '100%',
                height: lineStyle === 'solid' ? `${strokeThickness}px` : 0,
                backgroundColor: lineStyle === 'solid' ? strokeColor : 'transparent',
                borderTop:
                  lineStyle !== 'solid' ? `${strokeThickness}px ${lineStyle} ${strokeColor}` : undefined,
                borderRadius: lineStyle === 'solid' ? '999px' : undefined,
                boxShadow: resolveElementShadowCss(el.style),
              }}
            />
          </div>
        );
      }

      if (el.style.shapeVariant === 'diamond') {
        const bg = el.style.backgroundColor ?? activePalette.accent ?? '#064E3B';
        const strokeCol = el.style.borderColor ?? 'transparent';
        const strokeW = el.style.borderWidth ?? 0;
        const gradId = `diamondGrad_${el.id}`;
        return (
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${Math.max(10, el.width)} ${Math.max(10, el.height)}`}
            preserveAspectRatio="none"
            style={{
              display: 'block',
              opacity: el.style.opacity ?? 1,
              filter: resolveElementFilterCss(el.style),
              mixBlendMode: el.style.mixBlendMode ?? undefined,
            }}
          >
            {el.style.gradientColor && (
              <defs>
                <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={bg} />
                  <stop offset="100%" stopColor={el.style.gradientColor} />
                </linearGradient>
              </defs>
            )}
            <polygon
              points={`${el.width / 2},${strokeW} ${el.width - strokeW},${el.height / 2} ${el.width / 2},${el.height - strokeW} ${strokeW},${el.height / 2}`}
              fill={el.style.gradientColor ? `url(#${gradId})` : bg}
              stroke={strokeW ? strokeCol : 'none'}
              strokeWidth={strokeW || undefined}
              strokeDasharray={
                el.style.borderStyle === 'dashed'
                  ? '10 6'
                  : el.style.borderStyle === 'dotted'
                  ? '2 6'
                  : undefined
              }
            />
          </svg>
        );
      }

      const isFrame = el.style.shapeVariant === 'frame';
      const shapeRadius =
        el.style.shapeVariant === 'circle' || el.style.shapeVariant === 'pill'
          ? '999px'
          : typeof el.style.borderRadius === 'number'
          ? `${el.style.borderRadius}px`
          : el.style.borderRadius ?? 0;
      const frameBorderWidth = isFrame ? el.style.borderWidth ?? 4 : el.style.borderWidth;

      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
            ...(isFrame
              ? { backgroundColor: el.style.backgroundColor ?? 'transparent' }
              : resolveElementBackgroundCss(el.style, 'transparent')),
            borderColor: el.style.borderColor ?? (isFrame ? activePalette.primary : 'transparent'),
            borderWidth: frameBorderWidth ? `${frameBorderWidth}px` : undefined,
            borderStyle: frameBorderWidth ? el.style.borderStyle || 'solid' : undefined,
            borderRadius: shapeRadius,
            boxShadow: resolveElementShadowCss(el.style),
            filter: resolveElementFilterCss(el.style),
            mixBlendMode: el.style.mixBlendMode ?? undefined,
            backdropFilter: el.style.backdropFilter,
            WebkitBackdropFilter: el.style.backdropFilter,
            opacity: el.style.opacity ?? 1,
          }}
        />
      );
    }

    if (el.type === 'qrcode') {
      const payload = resolveElementBoundText(el, context);
      const pad = el.style.paddingX ?? 8;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            padding: `${pad}px`,
            boxSizing: 'border-box',
            backgroundColor: el.style.backgroundColor ?? '#FFFFFF',
            borderColor: el.style.borderColor ?? 'rgba(6, 78, 59, 0.18)',
            borderWidth: el.style.borderWidth ? `${el.style.borderWidth}px` : undefined,
            borderStyle: resolveBorderStyleCss(el.style),
            borderRadius:
              typeof el.style.borderRadius === 'number'
                ? `${el.style.borderRadius}px`
                : el.style.borderRadius ?? '10px',
            boxShadow: resolveElementShadowCss(el.style),
            filter: resolveElementFilterCss(el.style),
            opacity: el.style.opacity ?? 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <QRCodeSVG
            value={payload}
            size={Math.max(48, Math.min(el.width, el.height) - pad * 2)}
            fgColor={el.style.qrForeground ?? '#0B2923'}
            bgColor={el.style.qrBackground ?? '#FFFFFF'}
            level="M"
            style={{ width: '100%', height: '100%', display: 'block' }}
          />
        </div>
      );
    }

    if (el.type === 'barcode') {
      const code = resolveElementBoundText(el, context);
      const showText = el.style.showBarcodeText !== false;
      const barRes = generateBarcodeBars(code);
      const barH = showText ? Math.max(24, el.height - 26) : el.height;
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: el.style.backgroundColor ?? 'transparent',
            borderRadius:
              typeof el.style.borderRadius === 'number'
                ? `${el.style.borderRadius}px`
                : el.style.borderRadius ?? '8px',
            padding: `${el.style.paddingY ?? 4}px ${el.style.paddingX ?? 6}px`,
            boxSizing: 'border-box',
            opacity: el.style.opacity ?? 1,
          }}
        >
          <svg
            width="100%"
            height={barH}
            viewBox={`0 0 ${barRes.totalUnits} 100`}
            preserveAspectRatio="none"
            style={{ display: 'block', flexShrink: 0 }}
            aria-label={`Barcode ${code}`}
          >
            {barRes.bars.map((bar, idx) => (
              <rect
                key={idx}
                x={bar.x}
                y={0}
                width={bar.width}
                height={100}
                fill={el.style.color ?? '#0F172A'}
              />
            ))}
          </svg>
          {showText && (
            <span
              style={{
                fontFamily: '"JetBrains Mono", monospace',
                fontSize: `${el.style.fontSize ?? 16}px`,
                fontWeight: 600,
                color: el.style.color ?? '#1F2937',
                letterSpacing: '0.08em',
                marginTop: '4px',
                lineHeight: 1.1,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {code}
            </span>
          )}
        </div>
      );
    }

    if (el.type === 'biodata_list') {
      const variant = el.style.biodataVariant ?? 'full6';
      const rows = buildStructuredBiodataRows({
        variant,
        recipient: context.recipient,
        customization: context.customization,
        academicYear: context.academicYear,
        customFields: el.style.customBiodataFields,
      });
      const showIcons = el.style.showIcons !== false;
      const accent = el.style.accentColor || activePalette.primary;
      const ink = el.style.color || activePalette.ink || '#291515';
      const fontSize = el.style.fontSize ?? 19;
      const labelWidth = el.style.labelWidth ?? 155;
      const rowGap = el.style.rowGap ?? 10;
      const isPillCircle = variant !== 'compact3' && variant !== 'compact4';

      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-start',
            gap: `${rowGap}px`,
            fontFamily: `"${el.style.fontFamily || 'Plus Jakarta Sans'}", "Plus Jakarta Sans", sans-serif`,
            fontSize: `${fontSize}px`,
            color: ink,
            lineHeight: 1.28,
            opacity: el.style.opacity ?? 1,
          }}
        >
          {rows.map((row, idx) => (
            <div
              key={idx}
              style={{
                display: 'grid',
                gridTemplateColumns: showIcons
                  ? `30px ${labelWidth}px 14px minmax(0, 1fr)`
                  : `${labelWidth}px 14px minmax(0, 1fr)`,
                alignItems: 'start',
                columnGap: '8px',
              }}
            >
              {showIcons && (
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: isPillCircle ? '999px' : '6px',
                    backgroundColor: isPillCircle ? accent : 'transparent',
                    display: 'grid',
                    placeItems: 'center',
                    marginTop: '-1px',
                  }}
                >
                  {renderBiodataIconSvg(row.icon, isPillCircle ? '#FFFFFF' : ink)}
                </div>
              )}
              <span style={{ fontWeight: 600, color: ink }}>{row.label}</span>
              <span style={{ fontWeight: 700, textAlign: 'center', color: ink }}>:</span>
              <span
                style={{
                  fontWeight: 600,
                  color: ink,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>
      );
    }

    if (el.type === 'rules_list') {
      const rules = context.customization.backRules
        .filter((r) => r.trim().length > 0)
        .slice(0, 4);
      const showCircle = el.style.showIcons !== false;
      const accent = el.style.accentColor || activePalette.primary;
      const ink = el.style.color || activePalette.ink || '#291515';
      const fontSize = el.style.fontSize ?? 18;
      const rowGap = el.style.rowGap ?? 14;

      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            gap: `${rowGap}px`,
            fontFamily: `"${el.style.fontFamily || 'Plus Jakarta Sans'}", "Plus Jakarta Sans", sans-serif`,
            fontSize: `${fontSize}px`,
            color: ink,
            lineHeight: 1.36,
            fontWeight: 500,
            opacity: el.style.opacity ?? 1,
          }}
        >
          {rules.map((rule, idx) => (
            <div
              key={idx}
              style={{
                display: 'grid',
                gridTemplateColumns: showCircle ? '28px minmax(0, 1fr)' : '20px minmax(0, 1fr)',
                alignItems: 'start',
                columnGap: '10px',
              }}
            >
              {showCircle ? (
                <div
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '999px',
                    backgroundColor: accent,
                    color: '#FFFFFF',
                    fontSize: `${Math.max(12, fontSize - 4)}px`,
                    fontWeight: 800,
                    display: 'grid',
                    placeItems: 'center',
                    marginTop: '1px',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {idx + 1}
                </div>
              ) : (
                <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {idx + 1}.
                </span>
              )}
              <span style={{ wordBreak: 'break-word' }}>{rule}</span>
            </div>
          ))}
        </div>
      );
    }

    if (el.type === 'photo' || el.type === 'signature') {
      const src = resolveElementImageSrc(el, context);
      const isSig = el.type === 'signature';
      const isLogo = el.bindingKey === 'logoUrl';
      const isRecipientPhoto = el.bindingKey === 'photoDataUrl';
      return (
        <SmartPhotoFrame
          src={src}
          fullName={isLogo ? context.institutionProfile.institutionName : context.recipient.fullName}
          gender={context.recipient.gender}
          photoCrop={isRecipientPhoto ? context.recipient.photoCrop : undefined}
          style={el.style}
          isSignatureOrStamp={isSig}
          isLogo={isLogo}
          placeholderLabel={el.bindingKey === 'stampUrl' ? 'Stempel' : 'TTD Kepala'}
          isDarkSurface={isDarkFront}
          hidePlaceholderInExport={hidePlaceholdersForExport}
        />
      );
    }

    if (el.type === 'badge') {
      const label = resolveElementBoundText(el, context);
      const isInlineEditing = interactive && editingElementId === el.id;

      if (el.style.shapeVariant === 'hexagon_banner') {
        const w = el.width;
        const h = el.height;
        const bg = el.style.backgroundColor ?? activePalette.primary;
        const gold = el.style.borderColor ?? activePalette.accent ?? '#D4AF37';
        const tip = 24;
        return (
          <div style={{ position: 'relative', width: '100%', height: '100%', opacity: el.style.opacity ?? 1 }}>
            <svg
              width="100%"
              height="100%"
              viewBox={`0 0 ${w} ${h}`}
              preserveAspectRatio="none"
              style={{ position: 'absolute', inset: 0, display: 'block' }}
            >
              <polygon
                points={`${tip},2 ${w - tip},2 ${w - 2},${h / 2} ${w - tip},${h - 2} ${tip},${
                  h - 2
                } 2,${h / 2}`}
                fill={bg}
                stroke={gold}
                strokeWidth="3.2"
              />
            </svg>
            <div
              style={{
                position: 'relative',
                zIndex: 1,
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0 28px',
                boxSizing: 'border-box',
              }}
            >
              {isInlineEditing ? (
                <textarea
                  ref={inlineInputRef}
                  value={inlineDraft}
                  onChange={(e) => setInlineDraft(e.target.value)}
                  onBlur={() => commitInlineEdit(el)}
                  onKeyDown={(e) => handleInlineKeyDown(e, el)}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label="Edit teks langsung di kanvas"
                  style={{
                    width: '100%',
                    height: '80%',
                    border: 'none',
                    outline: 'none',
                    resize: 'none',
                    background: 'transparent',
                    textAlign: 'center',
                    fontFamily: `"${el.style.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                    fontSize: `${el.style.fontSize ?? 22}px`,
                    fontWeight: el.style.fontWeight ?? 700,
                    color: el.style.color ?? '#FFFFFF',
                  }}
                />
              ) : (
                <SmartAutoText
                  text={label}
                  width={Math.max(60, w - 56)}
                  height={Math.max(20, h - 8)}
                  style={{
                    ...el.style,
                    backgroundColor: 'transparent',
                    borderWidth: 0,
                    boxShadow: undefined,
                    textAlign: 'center',
                    maxLines: 1,
                  }}
                />
              )}
            </div>
          </div>
        );
      }

      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: `${el.style.paddingY ?? 4}px ${el.style.paddingX ?? 14}px`,
            boxSizing: 'border-box',
            ...resolveElementBackgroundCss(el.style, '#064E3B'),
            borderColor: el.style.borderColor ?? 'transparent',
            borderWidth: el.style.borderWidth ? `${el.style.borderWidth}px` : undefined,
            borderStyle: resolveBorderStyleCss(el.style),
            borderRadius:
              typeof el.style.borderRadius === 'number'
                ? `${el.style.borderRadius}px`
                : el.style.borderRadius ?? '8px',
            boxShadow: resolveElementShadowCss(el.style),
            filter: resolveElementFilterCss(el.style),
            mixBlendMode: el.style.mixBlendMode ?? undefined,
            opacity: el.style.opacity ?? 1,
          }}
        >
          {isInlineEditing ? (
            <textarea
              ref={inlineInputRef}
              value={inlineDraft}
              onChange={(e) => setInlineDraft(e.target.value)}
              onBlur={() => commitInlineEdit(el)}
              onKeyDown={(e) => handleInlineKeyDown(e, el)}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Edit teks langsung di kanvas"
              style={{
                width: '100%',
                height: '100%',
                border: 'none',
                outline: 'none',
                resize: 'none',
                background: 'transparent',
                textAlign: el.style.textAlign ?? 'center',
                fontFamily: `"${el.style.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
                fontSize: `${el.style.fontSize ?? 18}px`,
                fontWeight: el.style.fontWeight ?? 700,
                color: el.style.color ?? '#FFFFFF',
              }}
            />
          ) : (
            <SmartAutoText
              text={label}
              width={Math.max(40, el.width - (el.style.paddingX ?? 14) * 2)}
              height={Math.max(18, el.height - (el.style.paddingY ?? 4) * 2)}
              style={{
                ...el.style,
                backgroundColor: 'transparent',
                borderWidth: 0,
                boxShadow: undefined,
                textAlign: el.style.textAlign ?? 'center',
                maxLines: el.style.maxLines ?? 1,
              }}
            />
          )}
        </div>
      );
    }

    // Default: 'text'
    const textVal = resolveElementBoundText(el, context);
    if (interactive && editingElementId === el.id) {
      return (
        <textarea
          ref={inlineInputRef}
          value={inlineDraft}
          onChange={(e) => setInlineDraft(e.target.value)}
          onBlur={() => commitInlineEdit(el)}
          onKeyDown={(e) => handleInlineKeyDown(e, el)}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Edit teks langsung di kanvas"
          style={{
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
            border: 'none',
            outline: 'none',
            resize: 'none',
            backgroundColor: el.style.backgroundColor ?? 'rgba(255,255,255,0.9)',
            color: el.style.color ?? '#0F2922',
            borderRadius:
              typeof el.style.borderRadius === 'number'
                ? `${el.style.borderRadius}px`
                : el.style.borderRadius,
            padding: `${el.style.paddingY ?? 0}px ${el.style.paddingX ?? 0}px`,
            fontFamily: `"${el.style.fontFamily || 'Plus Jakarta Sans'}", sans-serif`,
            fontSize: `${el.style.fontSize ?? 22}px`,
            fontWeight: el.style.fontWeight ?? 600,
            fontStyle: el.style.fontStyle ?? 'normal',
            textDecoration: el.style.textDecoration ?? 'none',
            textAlign: el.style.textAlign ?? 'left',
            lineHeight: el.style.lineHeight ?? 1.24,
            letterSpacing: el.style.letterSpacing ? `${el.style.letterSpacing}em` : undefined,
          }}
        />
      );
    }

    return <SmartAutoText text={textVal} width={el.width} height={el.height} style={el.style} />;
  };

  const handlePositions: Array<{
    key: ResizeHandle;
    style: CSSProperties;
    cursor: string;
    isEdgePill?: boolean;
  }> = [
    { key: 'nw', style: { top: '-8px', left: '-8px' }, cursor: 'nwse-resize' },
    { key: 'ne', style: { top: '-8px', right: '-8px' }, cursor: 'nesw-resize' },
    { key: 'sw', style: { bottom: '-8px', left: '-8px' }, cursor: 'nesw-resize' },
    { key: 'se', style: { bottom: '-8px', right: '-8px' }, cursor: 'nwse-resize' },
    {
      key: 'n',
      style: { top: '-6px', left: '50%', transform: 'translateX(-50%)', width: '26px', height: '10px' },
      cursor: 'ns-resize',
      isEdgePill: true,
    },
    {
      key: 's',
      style: { bottom: '-6px', left: '50%', transform: 'translateX(-50%)', width: '26px', height: '10px' },
      cursor: 'ns-resize',
      isEdgePill: true,
    },
    {
      key: 'w',
      style: { left: '-6px', top: '50%', transform: 'translateY(-50%)', width: '10px', height: '26px' },
      cursor: 'ew-resize',
      isEdgePill: true,
    },
    {
      key: 'e',
      style: { right: '-6px', top: '50%', transform: 'translateY(-50%)', width: '10px', height: '26px' },
      cursor: 'ew-resize',
      isEdgePill: true,
    },
  ];

  return (
    <div
      ref={wrapperRef}
      className="s5-studio-stage-measure"
      style={{
        width: fixedScale !== undefined ? `${Math.round(dims.width * effectiveScale)}px` : '100%',
        height: `${Math.round(dims.height * effectiveScale)}px`,
        display: 'flex',
        justifyContent: 'center',
        position: 'relative',
      }}
      onPointerDown={() => {
        if (interactive) {
          setEditingElementId(null);
          onSelectElement?.(null);
        }
      }}
    >
      <div
        style={{
          width: `${Math.round(dims.width * effectiveScale)}px`,
          height: `${Math.round(dims.height * effectiveScale)}px`,
          position: 'relative',
          flexShrink: 0,
        }}
      >
        <div ref={surfaceRef} id={exportDomId} style={surfaceStyle}>
          {backgroundUrl && (
            <img
              src={backgroundUrl}
              alt="Custom card design background"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                zIndex: 0,
                pointerEvents: 'none',
              }}
              draggable={false}
            />
          )}

          {sortedElements.map((el) => {
            const isSelected = interactive && selectedElementId === el.id;
            const canDrag = interactive && !el.locked;
            const showRotationAbove = el.y + el.height > dims.height - 64;
            const isTextOrBadge = el.type === 'text' || el.type === 'badge';

            return (
              <div
                key={el.id}
                data-element-id={el.id}
                onPointerDown={(e) => startMove(e, el)}
                onDoubleClick={(e) => {
                  if (!interactive || !isTextOrBadge || el.locked) return;
                  e.stopPropagation();
                  beginInlineEdit(el);
                }}
                style={{
                  position: 'absolute',
                  left: `${el.x}px`,
                  top: `${el.y}px`,
                  width: `${el.width}px`,
                  height: `${el.height}px`,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  transformOrigin: 'center center',
                  zIndex: isSelected ? Math.max(el.zIndex, 40) : el.zIndex,
                  cursor:
                    editingElementId === el.id
                      ? 'text'
                      : canDrag
                      ? 'move'
                      : interactive
                      ? 'pointer'
                      : 'default',
                  pointerEvents: interactive ? 'auto' : 'none',
                  outline: isSelected
                    ? el.locked
                      ? '2.5px dashed #D97706'
                      : '2.5px solid #059669'
                    : undefined,
                  outlineOffset: isSelected ? '2px' : undefined,
                  touchAction: interactive ? 'none' : undefined,
                }}
              >
                {renderElementInner(el)}

                {isSelected && !el.locked && editingElementId !== el.id && (
                  <>
                    {handlePositions.map((h) => (
                      <div
                        key={h.key}
                        role="button"
                        tabIndex={0}
                        className="s5-canvas-handle"
                        aria-label={`Ubah ukuran ${h.key.toUpperCase()} elemen ${el.label || el.type}`}
                        onPointerDown={(e) => startResize(e, el, h.key)}
                        onKeyDown={(e) => handleResizeKeyDown(e, el, h.key)}
                        title="Tarik untuk mengubah ukuran (atau gunakan panah keyboard; Shift = 10px)"
                        style={{
                          position: 'absolute',
                          width: h.isEdgePill ? undefined : '16px',
                          height: h.isEdgePill ? undefined : '16px',
                          borderRadius: h.isEdgePill ? '999px' : '4px',
                          backgroundColor: '#FFFFFF',
                          border: '2.5px solid #064E3B',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.22)',
                          zIndex: 99,
                          cursor: h.cursor,
                          touchAction: 'none',
                          ...h.style,
                        }}
                      />
                    ))}

                    {/* Canva-style Drag Rotation Handle */}
                    <div
                      role="button"
                      tabIndex={0}
                      className="s5-canvas-handle is-rotate"
                      aria-label={`Putar elemen ${el.label || el.type} (${el.rotation ?? 0} derajat)`}
                      onPointerDown={(e) => startRotate(e, el)}
                      onKeyDown={(e) => handleRotateKeyDown(e, el)}
                      title="Tarik untuk memutar elemen (atau gunakan panah keyboard; tahan Shift untuk kelipatan 15°)"
                      style={{
                        position: 'absolute',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        ...(showRotationAbove ? { top: '-36px' } : { bottom: '-36px' }),
                        width: '26px',
                        height: '26px',
                        borderRadius: '999px',
                        backgroundColor: '#FFFFFF',
                        border: '2.5px solid #064E3B',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.22)',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'grab',
                        zIndex: 100,
                        touchAction: 'none',
                        color: '#064E3B',
                      }}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="14"
                        height="14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                        <polyline points="21 3 21 9 15 9" />
                      </svg>
                    </div>

                    {activeInteractionHud?.elementId === el.id && (
                      <div
                        aria-hidden="true"
                        style={{
                          position: 'absolute',
                          left: '50%',
                          transform: 'translateX(-50%)',
                          ...(showRotationAbove ? { top: '-66px' } : { bottom: '-66px' }),
                          backgroundColor: '#0B2923',
                          color: '#FFFFFF',
                          fontFamily: '"JetBrains Mono", monospace',
                          fontSize: '13px',
                          fontWeight: 700,
                          padding: '3px 9px',
                          borderRadius: '6px',
                          whiteSpace: 'nowrap',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.28)',
                          zIndex: 101,
                          pointerEvents: 'none',
                        }}
                      >
                        {activeInteractionHud.label}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}

          {/* Canva-style Magnetic Snap Alignment Guides */}
          {interactive &&
            snapGuides.map((g, idx) =>
              g.axis === 'x' ? (
                <div
                  key={`gx_${idx}`}
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: `${g.pos}px`,
                    top: `${g.start}px`,
                    height: `${Math.max(12, g.end - g.start)}px`,
                    width: g.isCenter ? '2px' : '1.8px',
                    backgroundColor: g.isCenter ? '#E11D48' : '#F43F5E',
                    boxShadow: '0 0 6px rgba(225, 29, 72, 0.5)',
                    zIndex: 95,
                    pointerEvents: 'none',
                  }}
                />
              ) : (
                <div
                  key={`gy_${idx}`}
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: `${g.pos}px`,
                    left: `${g.start}px`,
                    width: `${Math.max(12, g.end - g.start)}px`,
                    height: g.isCenter ? '2px' : '1.8px',
                    backgroundColor: g.isCenter ? '#E11D48' : '#F43F5E',
                    boxShadow: '0 0 6px rgba(225, 29, 72, 0.5)',
                    zIndex: 95,
                    pointerEvents: 'none',
                  }}
                />
              )
            )}
        </div>
      </div>
    </div>
  );
}
