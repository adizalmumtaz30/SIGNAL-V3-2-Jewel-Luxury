import type { CSSProperties } from 'react';
import type { CardElementStyle } from '../../domain/cards/types';

export function resolveHexOrDefault(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  return fallback;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function resolveElementBackgroundCss(
  style: CardElementStyle,
  fallback = 'transparent'
): Pick<CSSProperties, 'background' | 'backgroundColor'> {
  const base = style.backgroundColor ?? fallback;
  if (style.gradientColor && base !== 'transparent') {
    const angle = style.gradientAngle ?? 135;
    return {
      background: `linear-gradient(${angle}deg, ${base} 0%, ${style.gradientColor} 100%)`,
    };
  }
  return { backgroundColor: base };
}

export function resolveElementShadowCss(style: CardElementStyle): string | undefined {
  const preset = style.shadowPreset;
  if (preset === 'none') return undefined;
  const color = style.shadowColor || 'rgba(15, 23, 42, 0.28)';
  const isHex = color.startsWith('#');
  if (preset === 'soft') {
    return `0 8px 20px ${isHex ? hexToRgba(color, 0.24) : color}`;
  }
  if (preset === 'deep') {
    return `0 16px 32px ${isHex ? hexToRgba(color, 0.4) : color}`;
  }
  if (preset === 'glow') {
    return `0 0 20px ${isHex ? hexToRgba(color, 0.58) : color}, 0 0 8px ${isHex ? hexToRgba(color, 0.4) : color}`;
  }
  if (preset === 'offset') {
    return `6px 6px 0 ${isHex ? hexToRgba(color, 0.85) : color}`;
  }
  return style.boxShadow;
}

export function resolveBorderStyleCss(style: CardElementStyle): CSSProperties['borderStyle'] {
  if (!style.borderWidth) return undefined;
  return style.borderStyle || 'solid';
}

export function resolveElementFilterCss(style: CardElementStyle): string | undefined {
  if (style.filterBlur && style.filterBlur > 0) {
    return `blur(${style.filterBlur}px)`;
  }
  return undefined;
}

export interface ResolvedTextEffect {
  textColor: string;
  textShadow?: string;
  webkitTextStroke?: string;
  paintOrder?: string;
  pillBackground?: string;
  pillRadius?: number;
  pillPadding?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  shadowBlur?: number;
  shadowColor?: string;
  strokeWidth: number;
  strokeColor: string;
  isHollow: boolean;
}

export function resolveTextEffectConfig(style: CardElementStyle): ResolvedTextEffect {
  const baseColor = style.color ?? '#0F2922';
  const effect = style.textEffect ?? 'none';
  const customStrokeWidth = Math.max(0, style.textStrokeWidth ?? 0);
  const strokeColor = style.textStrokeColor || (effect === 'hollow' ? baseColor : '#FFFFFF');
  const shadowColor = style.textShadowColor || (effect === 'glow' ? '#6DC41A' : '#062B54');
  const isHollow = effect === 'hollow';
  const effectiveStrokeWidth =
    customStrokeWidth > 0 ? customStrokeWidth : isHollow ? 1.8 : effect === 'splice' ? 1.2 : 0;

  let textShadow: string | undefined;
  let shadowOffsetX = style.textShadowOffsetX ?? 0;
  let shadowOffsetY = style.textShadowOffsetY ?? 0;
  let shadowBlur = style.textShadowBlur ?? 0;

  if (effect === 'shadow') {
    shadowOffsetX = style.textShadowOffsetX ?? 2;
    shadowOffsetY = style.textShadowOffsetY ?? 3;
    shadowBlur = style.textShadowBlur ?? 5;
    textShadow = `${shadowOffsetX}px ${shadowOffsetY}px ${shadowBlur}px ${shadowColor.startsWith('#') ? hexToRgba(shadowColor, 0.52) : shadowColor}`;
  } else if (effect === 'lift') {
    shadowOffsetX = 0;
    shadowOffsetY = 4;
    shadowBlur = 12;
    textShadow = `0 4px 12px ${shadowColor.startsWith('#') ? hexToRgba(shadowColor, 0.55) : shadowColor}, 0 2px 4px rgba(0,0,0,0.22)`;
  } else if (effect === 'glow') {
    shadowOffsetX = 0;
    shadowOffsetY = 0;
    shadowBlur = style.textShadowBlur ?? 12;
    const gCol = style.textShadowColor || baseColor;
    textShadow = `0 0 ${shadowBlur}px ${gCol}, 0 0 ${Math.round(shadowBlur * 1.8)}px ${gCol.startsWith('#') ? hexToRgba(gCol, 0.6) : gCol}`;
  } else if (effect === 'splice') {
    shadowOffsetX = style.textShadowOffsetX ?? 3;
    shadowOffsetY = style.textShadowOffsetY ?? 3;
    shadowBlur = 0;
    const spliceCol = style.textShadowColor || '#0B8F2D';
    textShadow = `${shadowOffsetX}px ${shadowOffsetY}px 0 ${spliceCol}`;
  } else if (effect === 'echo') {
    shadowOffsetX = style.textShadowOffsetX ?? 3;
    shadowOffsetY = style.textShadowOffsetY ?? 2;
    shadowBlur = 0;
    const echoCol = style.textShadowColor || baseColor;
    textShadow = `${shadowOffsetX}px ${shadowOffsetY}px 0 ${echoCol.startsWith('#') ? hexToRgba(echoCol, 0.48) : echoCol}, ${shadowOffsetX * 2}px ${shadowOffsetY * 2}px 0 ${echoCol.startsWith('#') ? hexToRgba(echoCol, 0.24) : echoCol}`;
  } else if (
    (style.textShadowBlur && style.textShadowBlur > 0) ||
    style.textShadowOffsetX ||
    style.textShadowOffsetY
  ) {
    textShadow = `${shadowOffsetX}px ${shadowOffsetY}px ${shadowBlur}px ${shadowColor}`;
  }

  return {
    textColor: isHollow ? 'transparent' : baseColor,
    textShadow,
    webkitTextStroke:
      effectiveStrokeWidth > 0 ? `${effectiveStrokeWidth}px ${strokeColor}` : undefined,
    paintOrder: effectiveStrokeWidth > 0 ? 'stroke fill' : undefined,
    pillBackground:
      effect === 'background_pill'
        ? style.textBackgroundColor || 'rgba(6, 43, 84, 0.9)'
        : style.textBackgroundColor,
    pillRadius: style.textBackgroundRadius ?? 999,
    pillPadding: style.textBackgroundPadding ?? 8,
    shadowOffsetX,
    shadowOffsetY,
    shadowBlur,
    shadowColor,
    strokeWidth: effectiveStrokeWidth,
    strokeColor,
    isHollow,
  };
}

export interface CanvasShadowParams {
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

export function resolveCanvasShadowParams(style: CardElementStyle): CanvasShadowParams | null {
  const preset = style.shadowPreset;
  if (!preset || preset === 'none') return null;
  const color = style.shadowColor || '#0F172A';
  const isHex = color.startsWith('#');
  if (preset === 'soft') {
    return { color: isHex ? hexToRgba(color, 0.24) : color, blur: 18, offsetX: 0, offsetY: 7 };
  }
  if (preset === 'deep') {
    return { color: isHex ? hexToRgba(color, 0.4) : color, blur: 28, offsetX: 0, offsetY: 14 };
  }
  if (preset === 'glow') {
    return { color: isHex ? hexToRgba(color, 0.6) : color, blur: 20, offsetX: 0, offsetY: 0 };
  }
  if (preset === 'offset') {
    return { color: isHex ? hexToRgba(color, 0.85) : color, blur: 0, offsetX: 6, offsetY: 6 };
  }
  return null;
}
