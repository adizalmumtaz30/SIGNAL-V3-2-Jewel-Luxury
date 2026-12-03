import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { getCanvasDimensionsPx, getTemplateById } from '../../domain/cards/templates';
import type {
  CardCustomization,
  CardElementSchema,
  CardRecipient,
  InstitutionProfile,
} from '../../domain/cards/types';
import { CardSvgDecor } from './CardSvgDecor';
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
    case 'validUntil':
      return customization.validUntil
        ? customization.validUntil.toLowerCase().includes('berlaku')
          ? customization.validUntil
          : `Berlaku s.d. ${customization.validUntil}`
        : el.content;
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

interface SnapGuideLine {
  axis: 'x' | 'y';
  pos: number;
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
      corner: 'nw' | 'ne' | 'sw' | 'se';
      elementId: string;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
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
  maxStageHeightPx?: number;
  exportDomId?: string;
  hidePlaceholdersForExport?: boolean;
  onSelectElement?: (elementId: string | null) => void;
  onLiveElementsChange?: (elements: CardElementSchema[]) => void;
  onCommitElementsBeforeChange?: (previousElements: CardElementSchema[]) => void;
}

const SNAP_THRESHOLD = 7;

export function CardStudioCanvas({
  elements,
  side,
  context,
  backgroundUrl,
  interactive = true,
  selectedElementId = null,
  fixedScale,
  maxStageHeightPx,
  exportDomId,
  hidePlaceholdersForExport = false,
  onSelectElement,
  onLiveElementsChange,
  onCommitElementsBeforeChange,
}: CardStudioCanvasProps) {
  const orientation = context.customization.orientation;
  const dims = getCanvasDimensionsPx(orientation);
  const template = getTemplateById(context.customization.templateId);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const latestElementsRef = useRef<CardElementSchema[]>(elements);
  latestElementsRef.current = elements;

  const [autoScale, setAutoScale] = useState<number>(() =>
    fixedScale ?? (orientation === 'portrait' ? 0.44 : 0.44)
  );
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);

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
      setAutoScale(Math.max(0.18, Math.min(1, nextScale)));
    };

    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [dims.width, dims.height, fixedScale, maxStageHeightPx]);

  const effectiveScale = fixedScale ?? autoScale;
  const surfaceBg =
    side === 'back'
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
        .sort((a, b) => a.zIndex - b.zIndex),
    [elements, context.customization.showQrCode, context.customization.showSignature]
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

      const xTargets: number[] = [0, 24, dims.width / 2, dims.width - 24, dims.width];
      const yTargets: number[] = [0, 24, dims.height / 2, dims.height - 24, dims.height];

      for (const other of latestElementsRef.current) {
        if (other.id === movingEl.id || other.hidden || other.locked) continue;
        xTargets.push(other.x, other.x + other.width / 2, other.x + other.width);
        yTargets.push(other.y, other.y + other.height / 2, other.y + other.height);
      }

      const anchorsX = [
        { offset: 0, val: candidateX },
        { offset: movingEl.width / 2, val: candidateX + movingEl.width / 2 },
        { offset: movingEl.width, val: candidateX + movingEl.width },
      ];
      let bestDx = SNAP_THRESHOLD + 1;
      let snapGuideX: number | null = null;
      for (const anchor of anchorsX) {
        for (const t of xTargets) {
          const diff = Math.abs(anchor.val - t);
          if (diff < bestDx) {
            bestDx = diff;
            snappedX = Math.round(t - anchor.offset);
            snapGuideX = t;
          }
        }
      }
      if (snapGuideX !== null && bestDx <= SNAP_THRESHOLD) {
        guides.push({ axis: 'x', pos: snapGuideX });
      }

      const anchorsY = [
        { offset: 0, val: candidateY },
        { offset: movingEl.height / 2, val: candidateY + movingEl.height / 2 },
        { offset: movingEl.height, val: candidateY + movingEl.height },
      ];
      let bestDy = SNAP_THRESHOLD + 1;
      let snapGuideY: number | null = null;
      for (const anchor of anchorsY) {
        for (const t of yTargets) {
          const diff = Math.abs(anchor.val - t);
          if (diff < bestDy) {
            bestDy = diff;
            snappedY = Math.round(t - anchor.offset);
            snapGuideY = t;
          }
        }
      }
      if (snapGuideY !== null && bestDy <= SNAP_THRESHOLD) {
        guides.push({ axis: 'y', pos: snapGuideY });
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
        const nextElements = session.origElements.map((item) =>
          item.id === session.elementId ? { ...item, x: clampedX, y: clampedY } : item
        );
        onLiveElementsChange?.(nextElements);
      } else {
        const targetEl = session.origElements.find((item) => item.id === session.elementId);
        if (!targetEl) return;

        const minSize = targetEl.type === 'qrcode' ? 90 : 28;
        let nextX = session.origX;
        let nextY = session.origY;
        let nextW = session.origW;
        let nextH = session.origH;

        if (session.corner.includes('e')) {
          nextW = Math.max(minSize, Math.round(session.origW + dx));
        }
        if (session.corner.includes('w')) {
          const proposedW = Math.max(minSize, Math.round(session.origW - dx));
          nextX = Math.round(session.origX + (session.origW - proposedW));
          nextW = proposedW;
        }
        if (session.corner.includes('s')) {
          nextH = Math.max(minSize, Math.round(session.origH + dy));
        }
        if (session.corner.includes('n')) {
          const proposedH = Math.max(minSize, Math.round(session.origH - dy));
          nextY = Math.round(session.origY + (session.origH - proposedH));
          nextH = proposedH;
        }

        if (targetEl.type === 'qrcode' || targetEl.style.lockedAspect) {
          const square = Math.max(minSize, Math.max(nextW, nextH));
          if (session.corner.includes('w')) {
            nextX = Math.round(session.origX + (session.origW - square));
          }
          if (session.corner.includes('n')) {
            nextY = Math.round(session.origY + (session.origH - square));
          }
          nextW = square;
          nextH = square;
        }

        const nextElements = session.origElements.map((item) =>
          item.id === session.elementId
            ? { ...item, x: nextX, y: nextY, width: nextW, height: nextH }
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
    if (!interactive) return;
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
    corner: 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    if (!interactive || el.locked) return;
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = {
      mode: 'resize',
      corner,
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
      return <CardSvgDecor width={el.width} height={el.height} style={el.style} />;
    }

    if (el.type === 'shape') {
      const shapeRadius =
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
            backgroundColor: el.style.backgroundColor ?? 'transparent',
            borderColor: el.style.borderColor ?? 'transparent',
            borderWidth: el.style.borderWidth ? `${el.style.borderWidth}px` : undefined,
            borderStyle: el.style.borderWidth ? 'solid' : undefined,
            borderRadius: shapeRadius,
            boxShadow: el.style.boxShadow,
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
            borderStyle: el.style.borderWidth ? 'solid' : undefined,
            borderRadius:
              typeof el.style.borderRadius === 'number'
                ? `${el.style.borderRadius}px`
                : el.style.borderRadius ?? '10px',
            boxShadow: el.style.boxShadow,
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
            backgroundColor: el.style.backgroundColor ?? '#064E3B',
            borderColor: el.style.borderColor ?? 'transparent',
            borderWidth: el.style.borderWidth ? `${el.style.borderWidth}px` : undefined,
            borderStyle: el.style.borderWidth ? 'solid' : undefined,
            borderRadius:
              typeof el.style.borderRadius === 'number'
                ? `${el.style.borderRadius}px`
                : el.style.borderRadius ?? '8px',
            boxShadow: el.style.boxShadow,
          }}
        >
          <SmartAutoText
            text={label}
            width={Math.max(40, el.width - (el.style.paddingX ?? 14) * 2)}
            height={Math.max(18, el.height - (el.style.paddingY ?? 4) * 2)}
            style={{
              ...el.style,
              backgroundColor: 'transparent',
              borderWidth: 0,
              boxShadow: undefined,
              textAlign: 'center',
              maxLines: 1,
            }}
          />
        </div>
      );
    }

    // Default: 'text'
    const textVal = resolveElementBoundText(el, context);
    return <SmartAutoText text={textVal} width={el.width} height={el.height} style={el.style} />;
  };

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
        if (interactive) onSelectElement?.(null);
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
        <div id={exportDomId} style={surfaceStyle}>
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
            return (
              <div
                key={el.id}
                data-element-id={el.id}
                onPointerDown={(e) => startMove(e, el)}
                style={{
                  position: 'absolute',
                  left: `${el.x}px`,
                  top: `${el.y}px`,
                  width: `${el.width}px`,
                  height: `${el.height}px`,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  transformOrigin: 'center center',
                  zIndex: isSelected ? Math.max(el.zIndex, 40) : el.zIndex,
                  cursor: canDrag ? 'move' : interactive ? 'pointer' : 'default',
                  pointerEvents: el.locked && !interactive ? 'none' : el.locked ? 'none' : 'auto',
                  outline: isSelected ? '2.5px solid #10B981' : undefined,
                  outlineOffset: isSelected ? '2px' : undefined,
                  touchAction: interactive ? 'none' : undefined,
                }}
              >
                {renderElementInner(el)}

                {isSelected && !el.locked && (
                  <>
                    {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                      <div
                        key={corner}
                        onPointerDown={(e) => startResize(e, el, corner)}
                        title="Tarik untuk mengubah ukuran"
                        style={{
                          position: 'absolute',
                          width: '18px',
                          height: '18px',
                          borderRadius: '4px',
                          backgroundColor: '#FFFFFF',
                          border: '2.5px solid #064E3B',
                          boxShadow: '0 2px 6px rgba(0,0,0,0.22)',
                          zIndex: 99,
                          top: corner.includes('n') ? '-9px' : undefined,
                          bottom: corner.includes('s') ? '-9px' : undefined,
                          left: corner.includes('w') ? '-9px' : undefined,
                          right: corner.includes('e') ? '-9px' : undefined,
                          cursor:
                            corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize',
                          touchAction: 'none',
                        }}
                      />
                    ))}
                  </>
                )}
              </div>
            );
          })}

          {/* Magnetic Snap Guides during interactive drag */}
          {interactive &&
            snapGuides.map((g, idx) =>
              g.axis === 'x' ? (
                <div
                  key={`gx_${idx}`}
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: `${g.pos}px`,
                    top: 0,
                    bottom: 0,
                    width: '2px',
                    backgroundColor: '#10B981',
                    boxShadow: '0 0 6px rgba(16, 185, 129, 0.7)',
                    zIndex: 90,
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
                    left: 0,
                    right: 0,
                    height: '2px',
                    backgroundColor: '#10B981',
                    boxShadow: '0 0 6px rgba(16, 185, 129, 0.7)',
                    zIndex: 90,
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
