import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { CardElementStyle } from '../../domain/cards/types';
import {
  resolveBorderStyleCss,
  resolveElementBackgroundCss,
  resolveElementFilterCss,
  resolveElementShadowCss,
  resolveTextEffectConfig,
} from './CardStyleHelpers';

export interface SmartAutoTextProps {
  text: string;
  width: number;
  height: number;
  style: CardElementStyle;
  className?: string;
}

export function normalizeLetterSpacingCss(
  value: CardElementStyle['letterSpacing'] | number | null
): string {
  if (value === undefined || value === null || value === '') return 'normal';
  if (typeof value === 'number') return Number.isFinite(value) ? `${value}em` : 'normal';
  const trimmed = String(value).trim();
  if (!trimmed) return 'normal';
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return `${trimmed}em`;
  return trimmed;
}

/**
 * SmartAutoText waits for `document.fonts.ready` and runs Binary Search over
 * font size `[minFontSize, baseFontSize]` so long names (e.g. 40+ characters)
 * automatically shrink cleanly inside their bounding box across at most `maxLines`
 * (default 2) with CSS `text-wrap: balance`, never truncating with `...`.
 */
export function SmartAutoText({
  text,
  width,
  height,
  style,
  className,
}: SmartAutoTextProps) {
  const baseFont = Math.max(10, style.fontSize ?? 24);
  const minFont = Math.max(9, Math.min(baseFont, style.minFontSize ?? Math.round(baseFont * 0.52)));
  const isWrapEnabled = style.wrapText === true;
  const isSingleLine = style.wrapText === false;
  const maxLines = isSingleLine ? 1 : isWrapEnabled ? Math.max(10, style.maxLines ?? 14) : Math.max(1, style.maxLines ?? 2);
  const padX = style.paddingX ?? 0;
  const padY = style.paddingY ?? 0;
  const resolvedLetterSpacing = normalizeLetterSpacingCss(style.letterSpacing);
  const resolvedWhiteSpace: CSSProperties['whiteSpace'] = isSingleLine
    ? 'nowrap'
    : isWrapEnabled
    ? 'pre-wrap'
    : 'pre-line';

  // Deterministic SSR initial heuristic before client Binary Search refines
  const initialHeuristic = (() => {
    if (!text) return baseFont;
    if (isWrapEnabled) return baseFont;
    if (text.length > 42 && maxLines <= 2) return Math.max(minFont, Math.round(baseFont * 0.66));
    if (text.length > 28 && maxLines <= 2) return Math.max(minFont, Math.round(baseFont * 0.8));
    return baseFont;
  })();

  const [computedSize, setComputedSize] = useState<number>(initialHeuristic);
  const [fontsTick, setFontsTick] = useState<number>(0);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) setFontsTick((t) => t + 1);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || typeof document === 'undefined') return;
    const availW = Math.max(24, width - padX * 2);
    const availH = Math.max(14, height - padY * 2);
    const lineHeightRatio = style.lineHeight ?? (maxLines > 2 ? 1.42 : 1.18);

    // Build hidden off-screen clone for exact DOM Binary Search measurement without layout jitter
    const probe = document.createElement('div');
    probe.style.position = 'fixed';
    probe.style.left = '-9999px';
    probe.style.top = '-9999px';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.style.width = `${availW}px`;
    probe.style.fontFamily = style.fontFamily ? `"${style.fontFamily}", sans-serif` : '"Plus Jakarta Sans", sans-serif';
    probe.style.fontWeight = String(style.fontWeight ?? 700);
    probe.style.fontStyle = style.fontStyle ?? 'normal';
    probe.style.letterSpacing = resolvedLetterSpacing;
    probe.style.textTransform = style.textTransform ?? 'none';
    probe.style.lineHeight = String(lineHeightRatio);
    probe.style.whiteSpace = resolvedWhiteSpace;
    probe.style.wordBreak = 'break-word';
    if (!isWrapEnabled) {
      probe.style.setProperty('text-wrap', 'balance');
    }
    probe.textContent = text;
    document.body.appendChild(probe);

    try {
      let lo = minFont;
      let hi = baseFont;
      let best = minFont;

      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        probe.style.fontSize = `${mid}px`;
        const measuredW = probe.scrollWidth;
        const measuredH = probe.scrollHeight;
        const maxAllowedLinesH =
          maxLines >= 4 || isWrapEnabled
            ? availH + 2
            : Math.min(availH + 2, mid * lineHeightRatio * maxLines + 4);

        const fits = measuredW <= availW + 1 && measuredH <= maxAllowedLinesH;
        if (fits) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      setComputedSize(best);
    } finally {
      probe.remove();
    }
  }, [
    text,
    width,
    height,
    padX,
    padY,
    baseFont,
    minFont,
    maxLines,
    isWrapEnabled,
    resolvedLetterSpacing,
    resolvedWhiteSpace,
    style.fontFamily,
    style.fontWeight,
    style.fontStyle,
    style.textTransform,
    style.lineHeight,
    fontsTick,
  ]);

  const verticalAlignCss =
    style.verticalAlign === 'top'
      ? 'flex-start'
      : style.verticalAlign === 'bottom'
      ? 'flex-end'
      : style.verticalAlign === 'middle'
      ? 'center'
      : maxLines <= 2
      ? 'center'
      : 'flex-start';

  const fx = resolveTextEffectConfig(style);

  const inlineStyle: CSSProperties = {
    width: '100%',
    height: '100%',
    display: 'flex',
    alignItems: verticalAlignCss,
    justifyContent:
      style.textAlign === 'center'
        ? 'center'
        : style.textAlign === 'right'
        ? 'flex-end'
        : 'flex-start',
    padding: `${padY}px ${padX}px`,
    boxSizing: 'border-box',
    ...resolveElementBackgroundCss(style, 'transparent'),
    borderColor: style.borderColor ?? 'transparent',
    borderWidth: style.borderWidth ? `${style.borderWidth}px` : undefined,
    borderStyle: resolveBorderStyleCss(style),
    borderRadius:
      typeof style.borderRadius === 'number'
        ? `${style.borderRadius}px`
        : style.borderRadius ?? undefined,
    boxShadow: resolveElementShadowCss(style),
    filter: resolveElementFilterCss(style),
    mixBlendMode: style.mixBlendMode ?? undefined,
    opacity: style.opacity ?? 1,
    overflow: 'visible',
  };

  const textStyle: CSSProperties = {
    fontFamily: style.fontFamily
      ? `"${style.fontFamily}", "Plus Jakarta Sans", sans-serif`
      : '"Plus Jakarta Sans", sans-serif',
    fontSize: `${computedSize}px`,
    fontWeight: style.fontWeight ?? 700,
    fontStyle: style.fontStyle ?? 'normal',
    textDecoration: style.textDecoration && style.textDecoration !== 'none' ? style.textDecoration : undefined,
    color: fx.textColor,
    textShadow: fx.textShadow,
    WebkitTextStroke: fx.webkitTextStroke,
    paintOrder: fx.paintOrder as CSSProperties['paintOrder'],
    textAlign: style.textAlign ?? 'left',
    letterSpacing: resolvedLetterSpacing,
    textTransform: style.textTransform ?? 'none',
    lineHeight: style.lineHeight ?? (maxLines > 2 ? 1.42 : 1.18),
    margin: 0,
    width: fx.pillBackground ? undefined : '100%',
    maxWidth: '100%',
    backgroundColor: fx.pillBackground || undefined,
    borderRadius: fx.pillBackground ? `${fx.pillRadius ?? 999}px` : undefined,
    padding: fx.pillBackground
      ? `${Math.max(2, Math.round((fx.pillPadding ?? 8) * 0.45))}px ${fx.pillPadding ?? 8}px`
      : undefined,
    whiteSpace: resolvedWhiteSpace,
    wordBreak: 'break-word',
    // Anti-widow balanced wrapping, never ellipsis-truncated
    textWrap: isWrapEnabled ? 'pretty' : 'balance',
  };

  return (
    <div ref={boxRef} style={inlineStyle} className={className}>
      <span style={textStyle}>{text}</span>
    </div>
  );
}
