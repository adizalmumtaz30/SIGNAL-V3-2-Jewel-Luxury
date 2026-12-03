import type { CSSProperties } from 'react';
import { DEFAULT_PHOTO_CROP, type CardElementStyle, type PhotoCrop } from '../../domain/cards/types';

export interface SmartPhotoFrameProps {
  src?: string;
  fullName: string;
  gender?: 'L' | 'P';
  photoCrop?: PhotoCrop;
  style: CardElementStyle;
  isSignatureOrStamp?: boolean;
  isLogo?: boolean;
  placeholderLabel?: string;
  isDarkSurface?: boolean;
  hidePlaceholderInExport?: boolean;
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function SmartPhotoFrame({
  src,
  fullName,
  gender = 'L',
  photoCrop,
  style,
  isSignatureOrStamp = false,
  isLogo = false,
  placeholderLabel,
  isDarkSurface = false,
  hidePlaceholderInExport = false,
}: SmartPhotoFrameProps) {
  const crop = photoCrop ?? DEFAULT_PHOTO_CROP;
  const padX = style.paddingX ?? 0;
  const padY = style.paddingY ?? padX;

  const containerStyle: CSSProperties = {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
    padding: padX || padY ? `${padY}px ${padX}px` : undefined,
    backgroundColor: isSignatureOrStamp
      ? style.backgroundColor ?? 'transparent'
      : style.backgroundColor ?? (src ? '#FFFFFF' : isDarkSurface ? '#122621' : gender === 'P' ? '#F5EFE6' : '#E6F2ED'),
    borderColor: style.borderColor ?? 'transparent',
    borderWidth: style.borderWidth ? `${style.borderWidth}px` : undefined,
    borderStyle: style.borderWidth ? 'solid' : undefined,
    borderRadius:
      typeof style.borderRadius === 'number'
        ? `${style.borderRadius}px`
        : style.borderRadius ?? '12px',
    boxShadow: style.boxShadow,
    opacity: style.opacity ?? 1,
    mixBlendMode: isSignatureOrStamp ? style.mixBlendMode ?? 'multiply' : undefined,
  };

  if (src) {
    const isCoverPortrait = !isSignatureOrStamp && !isLogo && (style.objectFit ?? 'cover') === 'cover';
    const imgStyle: CSSProperties = isCoverPortrait
      ? {
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: `${crop.posX}% ${crop.posY}%`,
          transform: `scale(${crop.zoom})`,
          transformOrigin: `${crop.posX}% ${crop.posY}%`,
          display: 'block',
          transition: 'transform 120ms ease-out',
        }
      : {
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
          mixBlendMode: isSignatureOrStamp ? style.mixBlendMode ?? 'multiply' : undefined,
        };

    return (
      <div style={containerStyle}>
        <img
          src={src}
          alt={isSignatureOrStamp ? placeholderLabel || 'Pengesahan' : isLogo ? 'Logo Lembaga' : `Foto ${fullName}`}
          style={imgStyle}
          draggable={false}
        />
      </div>
    );
  }

  if (isSignatureOrStamp) {
    if (hidePlaceholderInExport) {
      return <div style={{ ...containerStyle, borderColor: 'transparent', backgroundColor: 'transparent' }} />;
    }
    return (
      <div
        style={{
          ...containerStyle,
          border: '1.5px dashed rgba(6, 78, 59, 0.24)',
          backgroundColor: 'rgba(255,255,255,0.4)',
        }}
      >
        <span
          style={{
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: '12px',
            fontWeight: 600,
            color: 'rgba(6, 78, 59, 0.6)',
            textAlign: 'center',
            padding: '4px 8px',
          }}
        >
          {placeholderLabel || 'Area TTD / Stempel'}
        </span>
      </div>
    );
  }

  // Aesthetic Initial Avatar Fallback when student photo is empty
  const initials = initialsFromName(fullName || 'Siswa');
  return (
    <div
      style={{
        ...containerStyle,
        background: isDarkSurface
          ? 'linear-gradient(145deg, #162E28 0%, #0B1916 100%)'
          : gender === 'P'
          ? 'linear-gradient(145deg, #FBF6EE 0%, #EFE3CE 100%)'
          : 'linear-gradient(145deg, #EEF6F2 0%, #D4EAE0 100%)',
        flexDirection: 'column',
        gap: '6px',
      }}
    >
      <div
        style={{
          width: '44%',
          aspectRatio: '1 / 1',
          borderRadius: '999px',
          display: 'grid',
          placeItems: 'center',
          backgroundColor: isDarkSurface ? 'rgba(212, 175, 55, 0.14)' : 'rgba(6, 78, 59, 0.1)',
          border: `2px solid ${isDarkSurface ? 'rgba(212, 175, 55, 0.45)' : 'rgba(6, 78, 59, 0.22)'}`,
        }}
      >
        <span
          style={{
            fontFamily: '"Space Grotesk", "Plus Jakarta Sans", sans-serif',
            fontSize: '42px',
            fontWeight: 700,
            letterSpacing: '0.03em',
            color: isDarkSurface ? '#FDE68A' : gender === 'P' ? '#7C4D25' : '#064E3B',
            lineHeight: 1,
          }}
        >
          {initials}
        </span>
      </div>
      <span
        style={{
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '12px',
          fontWeight: 600,
          letterSpacing: '0.08em',
          color: isDarkSurface ? 'rgba(255,255,255,0.58)' : 'rgba(6, 78, 59, 0.65)',
          textTransform: 'uppercase',
        }}
      >
        PAS FOTO 3×4
      </span>
    </div>
  );
}
