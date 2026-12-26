import { useId } from 'react';
import type { CardElementStyle } from '../../domain/cards/types';

export interface CardSvgDecorProps {
  width: number;
  height: number;
  style: CardElementStyle;
}

function mixDarkHex(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#4A0812';
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * 0.62));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * 0.62));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * 0.62));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}

function MosqueSilhouetteSvg({
  x,
  y,
  scale = 1,
  color,
  opacity = 0.14,
}: {
  x: number;
  y: number;
  scale?: number;
  color: string;
  opacity?: number;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} opacity={opacity} fill={color}>
      {/* Left minaret */}
      <rect x="28" y="34" width="16" height="126" rx="2" />
      <path d="M 24 34 L 36 12 L 48 34 Z" />
      <rect x="25" y="64" width="22" height="6" rx="2" />
      {/* Secondary left dome */}
      <path d="M 52 96 C 52 72, 92 72, 92 96 Z" />
      <rect x="50" y="96" width="44" height="64" rx="2" />
      {/* Main Grand Dome */}
      <path d="M 94 74 C 94 26, 178 26, 178 74 Z" />
      <path d="M 136 10 L 139 26 L 133 26 Z" />
      <rect x="90" y="74" width="92" height="86" rx="3" />
      {/* Arched doorway & windows */}
      <path d="M 122 160 V 118 C 122 104, 150 104, 150 118 V 160 Z" fill="#FCF7EE" opacity="0.55" />
      <path d="M 100 132 V 106 C 100 98, 114 98, 114 106 V 132 Z" fill="#FCF7EE" opacity="0.45" />
      <path d="M 158 132 V 106 C 158 98, 172 98, 172 106 V 132 Z" fill="#FCF7EE" opacity="0.45" />
      {/* Right dome */}
      <path d="M 184 96 C 184 72, 224 72, 224 96 Z" />
      <rect x="182" y="96" width="44" height="64" rx="2" />
      {/* Right tall minaret */}
      <rect x="234" y="20" width="18" height="140" rx="2" />
      <path d="M 230 20 L 243 -4 L 256 20 Z" />
      <rect x="231" y="52" width="24" height="6" rx="2" />
      <rect x="231" y="96" width="24" height="6" rx="2" />
    </g>
  );
}

function CampusFacadeSvg({
  x,
  y,
  width,
  height,
  accent,
  gold,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  accent: string;
  gold: string;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Soft sky backdrop */}
      <rect width={width} height={height} fill="#DCEEF8" />
      <ellipse cx={width * 0.45} cy={height * 0.22} rx={width * 0.25} ry={22} fill="#FFFFFF" opacity="0.65" />
      <ellipse cx={width * 0.72} cy={height * 0.16} rx={width * 0.2} ry={16} fill="#FFFFFF" opacity="0.55" />
      {/* Madrasah slanted red/terracotta roof */}
      <polygon
        points={`14,${height * 0.25} ${width * 0.96},${height * 0.12} ${width * 0.98},${height * 0.28} 10,${height * 0.36}`}
        fill={accent}
      />
      <polygon
        points={`14,${height * 0.25} ${width * 0.96},${height * 0.12} ${width * 0.96},${height * 0.15} 14,${height * 0.28}`}
        fill={gold}
        opacity="0.7"
      />
      {/* Building cream walls */}
      <rect x="16" y={height * 0.32} width={width * 0.88} height={height * 0.56} fill="#F3E7D3" />
      {/* 2-story arched corridor colonnade */}
      {[0.37, 0.56].map((rowFrac, rIdx) => (
        <g key={rIdx}>
          <rect x="22" y={height * (rowFrac + 0.14)} width={width * 0.82} height="8" fill="#E3D2B8" />
          {[0, 1, 2, 3, 4].map((col) => {
            const cx = 30 + col * (width * 0.165);
            const cy = height * rowFrac;
            return (
              <g key={col}>
                <path
                  d={`M ${cx} ${cy + 58} V ${cy + 16} C ${cx} ${cy + 2}, ${cx + 34} ${cy + 2}, ${cx + 34} ${cy + 16} V ${cy + 58} Z`}
                  fill="#6E5D4F"
                  opacity="0.72"
                />
                <rect x={cx + 5} y={cy + 20} width="24" height="32" rx="2" fill="#9BB6C7" opacity="0.6" />
              </g>
            );
          })}
        </g>
      ))}
      {/* Courtyard shrubs & greenery */}
      <g fill="#2F6B3B">
        <circle cx={width * 0.24} cy={height * 0.86} r="28" />
        <circle cx={width * 0.34} cy={height * 0.83} r="24" />
        <circle cx={width * 0.72} cy={height * 0.84} r="32" />
        <circle cx={width * 0.84} cy={height * 0.8} r="26" />
      </g>
      <g fill="#458E4F" opacity="0.7">
        <circle cx={width * 0.26} cy={height * 0.82} r="18" />
        <circle cx={width * 0.75} cy={height * 0.79} r="22" />
      </g>
    </g>
  );
}

function LanyardPunchSlot({ cx, y = 26 }: { cx: number; y?: number }) {
  return (
    <g>
      <rect
        x={cx - 46}
        y={y}
        width="92"
        height="22"
        rx="11"
        fill="#EEF2F0"
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="2"
      />
      <rect
        x={cx - 44}
        y={y + 2}
        width="88"
        height="18"
        rx="9"
        fill="#E5EAE7"
        stroke="rgba(0,0,0,0.16)"
        strokeWidth="1"
      />
    </g>
  );
}

function IslamicRosetteWatermarkSvg({
  cx,
  cy,
  radius = 96,
  color = '#B2C9E2',
  opacity = 0.42,
}: {
  cx: number;
  cy: number;
  radius?: number;
  color?: string;
  opacity?: number;
}) {
  const s = radius * 0.72;
  return (
    <g transform={`translate(${cx}, ${cy})`} opacity={opacity} fill="none" stroke={color} strokeWidth="2.4">
      <rect x={-s} y={-s} width={s * 2} height={s * 2} rx="4" />
      <rect x={-s} y={-s} width={s * 2} height={s * 2} rx="4" transform="rotate(45)" />
      <rect x={-s * 0.66} y={-s * 0.66} width={s * 1.32} height={s * 1.32} rx="2" strokeWidth="1.8" />
      <rect
        x={-s * 0.66}
        y={-s * 0.66}
        width={s * 1.32}
        height={s * 1.32}
        rx="2"
        transform="rotate(45)"
        strokeWidth="1.8"
      />
      <circle r={radius * 0.42} strokeWidth="1.6" />
      <circle r={radius * 0.24} strokeWidth="1.4" />
      <path
        d={`M ${-radius * 0.24} 0 L 0 ${-radius * 0.24} L ${radius * 0.24} 0 L 0 ${radius * 0.24} Z`}
        fill={color}
        fillOpacity="0.18"
      />
      {[0, 45, 90, 135].map((deg) => (
        <line
          key={deg}
          x1={-radius * 0.98}
          y1={0}
          x2={radius * 0.98}
          y2={0}
          transform={`rotate(${deg})`}
          strokeWidth="1.2"
          strokeOpacity="0.6"
        />
      ))}
    </g>
  );
}

function LocationPinIconSvg({
  x,
  y,
  size = 24,
  color = '#FFFFFF',
  cutout = '#062B54',
}: {
  x: number;
  y: number;
  size?: number;
  color?: string;
  cutout?: string;
}) {
  const s = size / 24;
  return (
    <g transform={`translate(${x}, ${y}) scale(${s})`}>
      <path
        d="M12 2C7.58 2 4 5.58 4 10c0 5.6 8 12.2 8 12.2s8-6.6 8-12.2c0-4.42-3.58-8-8-8z"
        fill={color}
      />
      <circle cx="12" cy="9.8" r="3.2" fill={cutout} />
    </g>
  );
}

function OpenBookQuillIconSvg({ x, y, scale = 1, color = '#FFFFFF' }: { x: number; y: number; scale?: number; color?: string }) {
  return (
    <g
      transform={`translate(${x}, ${y}) scale(${scale})`}
      fill="none"
      stroke={color}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Left & right open pages */}
      <path d="M4 18 C14 14, 24 16, 30 22 L30 42 C24 37, 14 35, 4 39 Z" />
      <path d="M56 18 C46 14, 36 16, 30 22 L30 42 C36 37, 46 35, 56 39 Z" />
      <path d="M8 24 C15 22, 22 23, 27 27" strokeWidth="1.5" strokeOpacity="0.85" />
      <path d="M8 30 C15 28, 22 29, 27 33" strokeWidth="1.5" strokeOpacity="0.85" />
      <path d="M52 24 C45 22, 38 23, 33 27" strokeWidth="1.5" strokeOpacity="0.85" />
      <path d="M52 30 C45 28, 38 29, 33 33" strokeWidth="1.5" strokeOpacity="0.85" />
      {/* Cover curve below */}
      <path d="M2 43 C15 39, 25 41, 30 46 C35 41, 45 39, 58 43" strokeWidth="2.2" />
      {/* Quill feather angled diagonally */}
      <path d="M31 24 C34 11, 42 4, 49 3 C46 11, 40 18, 32 23" fill={color} fillOpacity="0.92" />
      <line x1="29" y1="27" x2="43" y2="9" strokeWidth="1.7" />
    </g>
  );
}

function BookLeafWatermarkSvg({ x, y, scale = 1, color = '#B8CCE3' }: { x: number; y: number; scale?: number; color?: string }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} opacity="0.44" fill={color}>
      {/* Open book leaves */}
      <path d="M10 56 C38 42, 66 46, 84 62 L84 112 C66 96, 38 92, 10 106 Z" />
      <path d="M158 56 C130 42, 102 46, 84 62 L84 112 C102 96, 130 92, 158 106 Z" />
      <path d="M24 68 C44 59, 62 62, 76 72" stroke="#F7FAFD" strokeWidth="3.5" fill="none" />
      <path d="M24 84 C44 75, 62 78, 76 88" stroke="#F7FAFD" strokeWidth="3.5" fill="none" />
      <path d="M144 68 C124 59, 106 62, 92 72" stroke="#F7FAFD" strokeWidth="3.5" fill="none" />
      <path d="M144 84 C124 75, 106 78, 92 88" stroke="#F7FAFD" strokeWidth="3.5" fill="none" />
      {/* Subtle rising leaf silhouette */}
      <path d="M58 44 C56 20, 74 4, 96 0 C96 24, 80 42, 58 44 Z" fillOpacity="0.65" />
    </g>
  );
}

function ModernCampusBuildingSvg({
  x,
  y,
  width,
  height,
  uid,
  primary = '#062B54',
  green = '#1E7A38',
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  uid: string;
  primary?: string;
  green?: string;
}) {
  const skyGradId = `modSky_${uid}`;
  const facadeGradId = `modFacade_${uid}`;
  const glassGradId = `modGlass_${uid}`;
  return (
    <g transform={`translate(${x}, ${y})`}>
      <defs>
        <linearGradient id={skyGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#B8D8F5" />
          <stop offset="55%" stopColor="#DCECF9" />
          <stop offset="100%" stopColor="#F5F9FD" />
        </linearGradient>
        <linearGradient id={facadeGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#E6EEF6" />
          <stop offset="100%" stopColor="#CFDFEE" />
        </linearGradient>
        <linearGradient id={glassGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#86B2DA" />
          <stop offset="100%" stopColor="#4F7DA8" />
        </linearGradient>
      </defs>

      {/* Sky & soft clouds */}
      <rect width={width} height={height} fill={`url(#${skyGradId})`} />
      <ellipse cx={width * 0.25} cy={height * 0.22} rx={width * 0.22} ry={24} fill="#FFFFFF" opacity="0.72" />
      <ellipse cx={width * 0.52} cy={height * 0.14} rx={width * 0.18} ry={18} fill="#FFFFFF" opacity="0.58" />
      <ellipse cx={width * 0.78} cy={height * 0.1} rx={width * 0.16} ry={15} fill="#FFFFFF" opacity="0.5" />

      {/* Ground grass & courtyard walkway */}
      <rect x="0" y={height * 0.84} width={width} height={height * 0.16} fill="#B8D4B2" />
      <polygon
        points={`0,${height * 0.91} ${width},${height * 0.86} ${width},${height} 0,${height}`}
        fill="#DCE6EE"
      />
      <rect x="0" y={height * 0.83} width={width} height="6" fill={green} opacity="0.6" />

      {/* Building main wall in clean 1-point perspective angling upward toward right */}
      <polygon
        points={`${width * 0.08},${height * 0.52} ${width * 0.99},${height * 0.18} ${width * 0.99},${height * 0.85} ${width * 0.08},${height * 0.85}`}
        fill={`url(#${facadeGradId})`}
        stroke="#C5D5E6"
        strokeWidth="1.2"
      />

      {/* Pitched slate-navy tiled roof */}
      <polygon
        points={`${width * 0.03},${height * 0.51} ${width * 0.99},${height * 0.08} ${width * 0.99},${height * 0.2} ${width * 0.07},${height * 0.54}`}
        fill="#2A4C72"
      />
      <polygon
        points={`${width * 0.03},${height * 0.51} ${width * 0.99},${height * 0.08} ${width * 0.99},${height * 0.11} ${width * 0.04},${height * 0.52}`}
        fill={primary}
        opacity="0.88"
      />
      {/* Roof rib lines */}
      {[0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9].map((f) => (
        <line
          key={f}
          x1={width * (f - 0.03)}
          y1={height * (0.51 - f * 0.41)}
          x2={width * f}
          y2={height * (0.54 - f * 0.35)}
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="1.2"
        />
      ))}

      {/* Upper & lower floor ledges */}
      <polygon
        points={`${width * 0.07},${height * 0.64} ${width * 0.99},${height * 0.45} ${width * 0.99},${height * 0.49} ${width * 0.07},${height * 0.665}`}
        fill="#FFFFFF"
        stroke="#B8CCE0"
        strokeWidth="0.8"
      />
      <polygon
        points={`${width * 0.07},${height * 0.665} ${width * 0.99},${height * 0.49} ${width * 0.99},${height * 0.52} ${width * 0.07},${height * 0.68}`}
        fill="#AEC4DC"
        opacity="0.55"
      />

      {/* Repeated recessed classroom bays + pillars + blue glass windows */}
      {[0.16, 0.28, 0.41, 0.55, 0.7, 0.85].map((t, idx) => {
        const px = width * t;
        const bw = width * (0.075 + idx * 0.008);
        const topY = height * (0.53 - (t - 0.1) * 0.33);
        const midY = height * (0.65 - (t - 0.1) * 0.19);
        const botY = height * 0.84;
        const upperH = Math.max(18, midY - topY - 12);
        const lowerH = Math.max(22, botY - midY - 16);
        return (
          <g key={t}>
            {/* Recessed shadow bays */}
            <rect x={px} y={topY + 6} width={bw} height={upperH} rx="2" fill={`url(#${glassGradId})`} opacity="0.72" />
            <rect x={px} y={midY + 8} width={bw} height={lowerH} rx="2" fill={`url(#${glassGradId})`} opacity="0.78" />
            {/* Window mullions */}
            <line
              x1={px + bw / 2}
              y1={topY + 6}
              x2={px + bw / 2}
              y2={topY + 6 + upperH}
              stroke="#FFFFFF"
              strokeWidth="1.6"
              opacity="0.8"
            />
            <line
              x1={px + bw / 2}
              y1={midY + 8}
              x2={px + bw / 2}
              y2={midY + 8 + lowerH}
              stroke="#FFFFFF"
              strokeWidth="1.6"
              opacity="0.8"
            />
            {/* Upper balcony railing bars */}
            <line
              x1={px - 4}
              y1={midY - 8}
              x2={px + bw + 4}
              y2={midY - 10}
              stroke="#FFFFFF"
              strokeWidth="2.4"
            />
            {/* Crisp white column */}
            <rect x={px - 9} y={topY - 2} width="8" height={botY - topY + 2} fill="#FFFFFF" stroke="#CFDCEB" strokeWidth="0.6" />
          </g>
        );
      })}

      {/* Lush emerald tree on right foreground */}
      <g transform={`translate(${width * 0.81}, ${height * 0.56})`}>
        <rect x="26" y="68" width="9" height="62" rx="2" fill="#5A4B3E" opacity="0.82" />
        <ellipse cx="30" cy="48" rx="44" ry="38" fill="#1E6B38" opacity="0.9" />
        <ellipse cx="14" cy="54" rx="28" ry="26" fill="#287F43" opacity="0.9" />
        <ellipse cx="48" cy="56" rx="26" ry="24" fill="#18552D" opacity="0.9" />
        <ellipse cx="30" cy="30" rx="30" ry="24" fill="#3B9B52" opacity="0.85" />
        <ellipse cx="24" cy="24" rx="16" ry="12" fill="#5CB96B" opacity="0.65" />
      </g>

      {/* Low courtyard bushes */}
      <g fill={green} opacity="0.72">
        <ellipse cx={width * 0.54} cy={height * 0.83} rx="22" ry="10" />
        <ellipse cx={width * 0.64} cy={height * 0.83} rx="26" ry="12" />
        <ellipse cx={width * 0.94} cy={height * 0.82} rx="20" ry="11" />
      </g>
    </g>
  );
}

/**
 * Crisp designer-grade SVG artwork layers:
 * - Original 8 Studio presets (guilloche, rosette, mesh, architectural, gold corners, heritage, swiss, brutalist)
 * - 8 Uploaded Madrasah Designer Pro themes (6 Crimson & Gold + 2 Navy & Hijau Madrasah with Islamic rosettes,
 *   modern 2-story campus building, diagonal slashes, open-book/quill icon, and optional die-cut lanyard slot).
 */
export function CardSvgDecor({ width, height, style }: CardSvgDecorProps) {
  const uid = useId().replace(/:/g, '_');
  const variant = style.decorVariant ?? 'guilloche_wave';
  const accent = style.accentColor || '#064E3B';
  const darkAccent = mixDarkHex(accent);
  const secondary = style.secondaryColor || '#D4AF37';
  const tertiary = style.tertiaryColor || '#0B8F2D';
  const surface = style.surfaceColor || '#FCF7EE';
  const opacity = style.opacity ?? 1;
  const showSlot = style.showLanyardSlot !== false;

  const goldGradId = `goldGrad_${uid}`;
  const headerGradId = `headGrad_${uid}`;
  const greenGradId = `greenGrad_${uid}`;
  const latticeId = `islamicLattice_${uid}`;
  const subtleLatticeId = `subtleLattice_${uid}`;

  const sharedDefs = (
    <defs>
      <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F5E29C" />
        <stop offset="32%" stopColor={secondary} />
        <stop offset="68%" stopColor="#F8E7A6" />
        <stop offset="100%" stopColor="#A6741D" />
      </linearGradient>
      <linearGradient id={headerGradId} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={accent} />
        <stop offset="55%" stopColor={darkAccent} />
        <stop offset="100%" stopColor={accent} />
      </linearGradient>
      <linearGradient id={greenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={secondary} />
        <stop offset="48%" stopColor={tertiary} />
        <stop offset="100%" stopColor={mixDarkHex(tertiary)} />
      </linearGradient>
      <pattern id={latticeId} width="64" height="64" patternUnits="userSpaceOnUse">
        <path
          d="M 32 4 L 40 24 L 60 32 L 40 40 L 32 60 L 24 40 L 4 32 L 24 24 Z"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1"
          strokeOpacity="0.14"
        />
        <rect
          x="16"
          y="16"
          width="32"
          height="32"
          transform="rotate(45 32 32)"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="0.9"
          strokeOpacity="0.1"
        />
        <circle cx="32" cy="32" r="8" fill="none" stroke="#FFFFFF" strokeWidth="0.8" strokeOpacity="0.12" />
      </pattern>
      <pattern id={subtleLatticeId} width="58" height="58" patternUnits="userSpaceOnUse">
        <path
          d="M 29 3 L 36 22 L 55 29 L 36 36 L 29 55 L 22 36 L 3 29 L 22 22 Z"
          fill="none"
          stroke={secondary}
          strokeWidth="1"
          strokeOpacity="0.12"
        />
        <circle cx="29" cy="29" r="9" fill="none" stroke={accent} strokeWidth="0.8" strokeOpacity="0.06" />
      </pattern>
    </defs>
  );

  // =========================================================================
  // 0A. UPLOADED NAVY & GREEN: PORTRAIT LANYARD (FRONT & BACK)
  // =========================================================================
  if (variant === 'madrasah_portrait_navy_green_front' || variant === 'madrasah_portrait_navy_green_back') {
    const isBack = variant === 'madrasah_portrait_navy_green_back';
    if (!isBack) {
      return (
        <svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          style={{ display: 'block', opacity }}
        >
          {sharedDefs}
          {/* Clean ice-white surface */}
          <rect width={width} height={height} fill={surface} />
          {/* Soft diagonal pale-blue ribbon bands behind photo */}
          <polygon points={`0,470 ${width},310 ${width},410 0,570`} fill="#E3EDF7" opacity="0.6" />
          <polygon points={`0,610 ${width},470 ${width},535 0,675`} fill="#EBF2FA" opacity="0.55" />
          {/* Flanking Islamic 8-point rosette watermarks */}
          <IslamicRosetteWatermarkSvg cx={28} cy={520} radius={104} color="#B8CDE3" opacity={0.44} />
          <IslamicRosetteWatermarkSvg cx={width - 24} cy={496} radius={92} color="#B8CDE3" opacity={0.4} />

          {/* Header outer emerald & lime green swooshes */}
          <path
            d={`M 0 330 Q ${width * 0.12} 418, ${width * 0.36} 404 Q ${width * 0.68} 388, ${width} 290 L ${width} 0 L 0 0 Z`}
            fill={tertiary}
          />
          <path
            d={`M 0 314 Q ${width * 0.12} 404, ${width * 0.36} 392 Q ${width * 0.72} 376, ${width} 260 L ${width} 0 L 0 0 Z`}
            fill={secondary}
          />
          {/* White crisp separating arc */}
          <path
            d={`M 0 300 Q ${width * 0.14} 388, ${width * 0.38} 378 Q ${width * 0.74} 364, ${width} 248 L ${width} 0 L 0 0 Z`}
            fill="#FFFFFF"
          />
          {/* Main deep navy curved header */}
          <path
            d={`M 0 288 Q ${width * 0.16} 376, ${width * 0.42} 368 Q ${width * 0.76} 354, ${width} 236 L ${width} 0 L 0 0 Z`}
            fill={`url(#${headerGradId})`}
          />
          {/* Subtle geometric overlapping navy square facets inside header */}
          <g opacity="0.22" fill="#2A5E94">
            <rect x={width - 210} y="16" width="142" height="142" rx="8" transform={`rotate(36 ${width - 140} 87)`} />
            <rect x={width - 108} y="120" width="110" height="110" rx="8" transform={`rotate(36 ${width - 53} 175)`} />
            <rect x="64" y="-32" width="110" height="110" rx="8" transform="rotate(36 119 23)" />
          </g>
          {/* Upper-left diagonal green + white chevron slash */}
          <polygon points="0,0 132,0 16,130 0,110" fill={tertiary} />
          <polygon points="0,104 128,0 148,0 0,124" fill="#FFFFFF" opacity="0.96" />
          <polygon points="0,0 64,0 0,68" fill={secondary} opacity="0.88" />
          {/* Header subtle pin icon next to address line */}
          {!style.hideBakedIcons && (
            <LocationPinIconSvg x={88} y={292} size={24} color="#FFFFFF" cutout={accent} />
          )}

          {/* Bottom footer sweep: lime + green + white diagonal ribbon + deep navy base */}
          <path
            d={`M 0 ${height - 156} Q ${width * 0.24} ${height - 122}, ${width * 0.56} ${height - 106} Q ${width * 0.84} ${height - 96}, ${width} ${height - 134} L ${width} ${height} L 0 ${height} Z`}
            fill={secondary}
          />
          <path
            d={`M 0 ${height - 132} Q ${width * 0.22} ${height - 98}, ${width * 0.54} ${height - 86} Q ${width * 0.82} ${height - 76}, ${width} ${height - 118} L ${width} ${height} L 0 ${height} Z`}
            fill={tertiary}
          />
          {/* Crisp white diagonal divider swoosh into navy footer */}
          <path
            d={`M 134 ${height} Q 258 ${height - 118}, ${width} ${height - 100} L ${width} ${height} Z`}
            fill="#FFFFFF"
          />
          <path
            d={`M 164 ${height} Q 272 ${height - 102}, ${width} ${height - 86} L ${width} ${height} Z`}
            fill={`url(#${headerGradId})`}
          />
          {/* Bottom-left navy curve under open-book icon */}
          <path
            d={`M 0 ${height - 92} Q 108 ${height - 80}, 152 ${height} L 0 ${height} Z`}
            fill={darkAccent}
          />
          {!style.hideBakedIcons && (
            <OpenBookQuillIconSvg x={34} y={height - 64} scale={1.08} color="#FFFFFF" />
          )}

          {showSlot && <LanyardPunchSlot cx={width / 2} y={22} />}
        </svg>
      );
    }

    // Portrait Back
    const fadeBackId = `pNavyBackFade_${uid}`;
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {sharedDefs}
        <defs>
          <linearGradient id={fadeBackId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={surface} stopOpacity="1" />
            <stop offset="32%" stopColor={surface} stopOpacity="0.88" />
            <stop offset="100%" stopColor={surface} stopOpacity="0.34" />
          </linearGradient>
        </defs>
        <rect width={width} height={height} fill={surface} />
        {/* Faded modern campus building on right side behind rules & QR */}
        <g opacity="0.58">
          <ModernCampusBuildingSvg
            x={width * 0.28}
            y={380}
            width={width * 0.74}
            height={480}
            uid={`${uid}_pb`}
            primary={accent}
            green={tertiary}
          />
        </g>
        <rect x={width * 0.26} y={370} width={width * 0.76} height={500} fill={`url(#${fadeBackId})`} />
        {/* Subtle Islamic rosette watermark lower-left */}
        <IslamicRosetteWatermarkSvg cx={34} cy={692} radius={98} color="#B8CDE3" opacity={0.44} />

        {/* Top curved header bands */}
        <path
          d={`M 0 0 L ${width} 0 L ${width} 66 Q ${width * 0.74} 118, ${width * 0.48} 102 Q ${width * 0.22} 84, 0 132 Z`}
          fill={secondary}
        />
        <path
          d={`M 0 0 L ${width} 0 L ${width} 48 Q ${width * 0.72} 104, ${width * 0.46} 92 Q ${width * 0.22} 78, 0 108 Z`}
          fill={tertiary}
        />
        <path
          d={`M 0 0 L ${width} 0 L ${width} 36 Q ${width * 0.68} 94, ${width * 0.44} 84 Q ${width * 0.2} 72, 0 84 Z`}
          fill={`url(#${headerGradId})`}
        />
        {/* Upper-left green triangle swoosh */}
        <polygon points="0,0 136,0 56,74 0,74" fill={tertiary} opacity="0.92" />

        {/* Faint horizontal divider hairlines between rule items */}
        <g stroke="#CFDCEB" strokeWidth="1.2" opacity="0.72">
          <line x1="126" y1="274" x2={width - 56} y2="274" />
          <line x1="126" y1="354" x2={width - 56} y2="354" />
          <line x1="126" y1="434" x2={width - 56} y2="434" />
        </g>

        {/* Bottom footer sweep: lime + emerald + deep navy */}
        <path
          d={`M 0 ${height - 178} Q ${width * 0.34} ${height - 134}, ${width * 0.68} ${height - 178} Q ${width * 0.86} ${height - 204}, ${width} ${height - 224} L ${width} ${height} L 0 ${height} Z`}
          fill={secondary}
        />
        <path
          d={`M 0 ${height - 160} Q ${width * 0.34} ${height - 118}, ${width * 0.68} ${height - 164} Q ${width * 0.88} ${height - 190}, ${width} ${height - 208} L ${width} ${height} L 0 ${height} Z`}
          fill={tertiary}
        />
        <path
          d={`M 0 ${height - 136} Q ${width * 0.38} ${height - 106}, ${width * 0.72} ${height - 148} Q ${width * 0.89} ${height - 170}, ${width} ${height - 188} L ${width} ${height} L 0 ${height} Z`}
          fill={`url(#${headerGradId})`}
        />
        {/* Footer white location pin icon */}
        {!style.hideBakedIcons && (
          <LocationPinIconSvg x={82} y={height - 118} size={42} color="#FFFFFF" cutout={accent} />
        )}

        {showSlot && <LanyardPunchSlot cx={width / 2} y={22} />}
      </svg>
    );
  }

  // =========================================================================
  // 0C. UPLOADED CRIMSON & GOLD: LANDSCAPE CAMPUS (FRONT & BACK)
  // =========================================================================
  if (
    variant === 'madrasah_landscape_crimson_gold_front' ||
    variant === 'madrasah_landscape_crimson_gold_back'
  ) {
    const isBack = variant === 'madrasah_landscape_crimson_gold_back';
    const richCrimsonId = `cgCrimson_${uid}`;
    const richGoldId = `cgGold_${uid}`;
    const brightGoldId = `cgBrightGold_${uid}`;
    const campusFadeId = `cgCampusFade_${uid}`;
    const campusBottomFadeId = `cgCampusBotFade_${uid}`;
    const latticeFadeMaskId = `cgLatMask_${uid}`;
    const latticeFadeGradId = `cgLatGrad_${uid}`;
    const headerClipId = `cgHeadClip_${uid}`;
    const footerClipId = `cgFootClip_${uid}`;
    const backHeaderClipId = `cgBackHeadClip_${uid}`;

    const crimsonDeep = mixDarkHex(accent);
    const crimsonMid = accent;
    const crimsonBright = tertiary || '#A31621';

    const crimsonDefs = (
      <defs>
        <linearGradient id={richCrimsonId} x1="0%" y1="0%" x2="100%" y2="80%">
          <stop offset="0%" stopColor={crimsonDeep} />
          <stop offset="28%" stopColor={crimsonMid} />
          <stop offset="68%" stopColor={crimsonBright} />
          <stop offset="100%" stopColor={crimsonDeep} />
        </linearGradient>
        <linearGradient id={richGoldId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#F6DF9A" />
          <stop offset="28%" stopColor={secondary} />
          <stop offset="56%" stopColor="#FAEBB8" />
          <stop offset="82%" stopColor="#C4902F" />
          <stop offset="100%" stopColor="#9A6B19" />
        </linearGradient>
        <linearGradient id={brightGoldId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FFF0C2" stopOpacity="0.96" />
          <stop offset="45%" stopColor={secondary} stopOpacity="0.95" />
          <stop offset="100%" stopColor="#9B6B16" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={campusFadeId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={surface} stopOpacity="1" />
          <stop offset="30%" stopColor={surface} stopOpacity="0.94" />
          <stop offset="62%" stopColor={surface} stopOpacity="0.32" />
          <stop offset="100%" stopColor={surface} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={campusBottomFadeId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={surface} stopOpacity="0.88" />
          <stop offset="24%" stopColor={surface} stopOpacity="0" />
          <stop offset="82%" stopColor={surface} stopOpacity="0" />
          <stop offset="100%" stopColor={surface} stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id={latticeFadeGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#000000" />
          <stop offset="58%" stopColor="#000000" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
        <mask id={latticeFadeMaskId}>
          <rect x="0" y="0" width={width} height={height} fill={`url(#${latticeFadeGradId})`} />
        </mask>
        <clipPath id={headerClipId}>
          <path
            d={`M 0 0 L ${width} 0 L ${width} 62 C ${width * 0.9} 134, 790 166, 650 156 C 490 144, 340 164, 212 166 C 122 168, 52 150, 0 118 Z`}
          />
        </clipPath>
        <clipPath id={backHeaderClipId}>
          <path
            d={`M 0 0 L ${width} 0 L ${width} 78 C 910 130, 810 132, 680 146 C 510 164, 350 176, 178 168 C 94 164, 38 158, 0 148 Z`}
          />
        </clipPath>
        <clipPath id={footerClipId}>
          <path
            d={`M 0 518 C 118 552, 240 538, 360 558 C 470 578, 540 618, 668 622 C 790 626, 900 574, ${width} 532 L ${width} ${height} L 0 ${height} Z`}
          />
        </clipPath>
      </defs>
    );

    if (!isBack) {
      return (
        <svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          style={{ display: 'block', opacity }}
        >
          {sharedDefs}
          {crimsonDefs}
          {/* Warm Ivory Cream Base */}
          <rect width={width} height={height} fill={surface} />

          {/* Right Campus Building with soft blue sky & green trees */}
          <ModernCampusBuildingSvg
            x={522}
            y={104}
            width={500}
            height={492}
            uid={`${uid}_cgf`}
            primary={crimsonMid}
            green="#3A7D32"
          />
          <rect x="502" y="94" width="380" height="516" fill={`url(#${campusFadeId})`} />
          <rect x="502" y="94" width="516" height="190" fill={`url(#${campusBottomFadeId})`} />

          {/* Soft translucent cream-gold wave behind photo top-left */}
          <path
            d={`M 0 60 C 90 128, 176 156, 260 174 C 148 188, 62 210, 0 250 Z`}
            fill="#EFE0BE"
            opacity="0.72"
          />
          {/* Left Gold Ribbon Accent sweeping from corner under header */}
          <path
            d={`M 0 88 C 82 142, 160 158, 252 162 C 154 176, 62 178, 0 198 Z`}
            fill={`url(#${richGoldId})`}
          />
          <path
            d={`M 0 102 C 74 146, 134 156, 212 160 C 122 170, 56 172, 0 144 Z`}
            fill={brightGoldId}
            opacity="0.75"
          />

          {/* Right Header Swooping Double Metallic Gold Ribbons */}
          <path
            d={`M 650 152 C 760 140, 868 62, ${width} 22 L ${width} 96 C 906 142, 796 174, 650 164 Z`}
            fill="#F2E2BD"
            opacity="0.92"
          />
          <path
            d={`M 664 152 C 774 128, 882 34, ${width} 12 L ${width} 68 C 902 126, 794 166, 664 160 Z`}
            fill={`url(#${richGoldId})`}
          />
          <path
            d={`M 696 148 C 804 118, 902 48, ${width} 42 L ${width} 66 C 910 108, 816 152, 696 158 Z`}
            fill={crimsonBright}
            opacity="0.34"
          />

          {/* Main Deep Crimson Curved Header */}
          <path
            d={`M 0 0 L ${width} 0 L ${width} 62 C ${width * 0.9} 134, 790 166, 650 156 C 490 144, 340 164, 212 166 C 122 168, 52 150, 0 118 Z`}
            fill={`url(#${richCrimsonId})`}
          />
          {/* Subtle brighter diagonal sheen sweep inside header */}
          <path
            d={`M 0 0 L 290 0 C 204 82, 128 118, 0 108 Z`}
            fill="#FFFFFF"
            opacity="0.06"
            clipPath={`url(#${headerClipId})`}
          />
          <path
            d={`M 590 0 L 840 0 C 780 92, 690 146, 520 154 C 600 94, 610 42, 590 0 Z`}
            fill={crimsonBright}
            opacity="0.45"
            clipPath={`url(#${headerClipId})`}
          />
          {/* Right-side faded 8-point Islamic Geometric Lattice inside Header */}
          <g clipPath={`url(#${headerClipId})`} mask={`url(#${latticeFadeMaskId})`}>
            <rect width={width} height={180} fill={`url(#${latticeId})`} opacity="0.92" />
          </g>
          {/* Crisp metallic top-left highlight edge along header curve */}
          <path
            d={`M 0 118 C 52 150, 122 168, 212 166 C 282 165, 368 156, 466 152`}
            fill="none"
            stroke="#F6DF9A"
            strokeWidth="2.4"
            opacity="0.72"
          />

          {/* Bottom-Left Soft Accent Fold under Motto */}
          <path
            d={`M 0 476 C 48 504, 118 522, 200 538 L 0 562 Z`}
            fill={crimsonMid}
            opacity="0.94"
          />
          <path
            d={`M 0 494 C 54 522, 124 532, 208 542 L 0 534 Z`}
            fill={`url(#${richGoldId})`}
          />

          {/* Bottom Sweeping Double Gold Ribbons (rising dynamically toward right) */}
          <path
            d={`M 366 560 C 522 586, 650 584, 796 534 C 884 504, 954 476, ${width} 448 L ${width} 556 C 908 588, 792 630, 654 628 C 534 626, 456 592, 366 560 Z`}
            fill={`url(#${richGoldId})`}
          />
          <path
            d={`M 454 584 C 584 606, 706 594, 838 544 C 910 516, 968 494, ${width} 472 L ${width} 512 C 920 554, 816 610, 682 622 C 572 632, 502 604, 454 584 Z`}
            fill="#F9EBC0"
            opacity="0.75"
          />
          <path
            d={`M 548 610 C 668 622, 792 590, 916 534 C 958 515, 988 500, ${width} 492 L ${width} 638 L 548 638 Z`}
            fill={`url(#${richCrimsonId})`}
          />
          {/* Deep bottom crimson foundation wave */}
          <path
            d={`M 0 518 C 118 552, 240 538, 360 558 C 470 578, 540 618, 668 622 C 790 626, 900 574, ${width} 532 L ${width} ${height} L 0 ${height} Z`}
            fill={`url(#${richCrimsonId})`}
          />
          {/* Subtle gold highlight stroke threading across footer wave */}
          <path
            d={`M 360 558 C 482 580, 560 626, 688 618 C 804 610, 910 564, ${width} 522`}
            fill="none"
            stroke={`url(#${brightGoldId})`}
            strokeWidth="3.5"
            opacity="0.92"
          />
          <path
            d={`M 0 518 C 118 552, 240 538, 360 558`}
            fill="none"
            stroke="#F4D078"
            strokeWidth="2.6"
            opacity="0.6"
          />
          {/* Subtle bottom shimmer inside crimson wave */}
          <path
            d={`M 650 638 C 756 598, 868 576, ${width} 562 L ${width} ${height} Z`}
            fill="#FFFFFF"
            opacity="0.06"
            clipPath={`url(#${footerClipId})`}
          />
        </svg>
      );
    }

    // Landscape Back (Crimson & Gold)
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {sharedDefs}
        {crimsonDefs}
        <rect width={width} height={height} fill={surface} />

        {/* Subtle warm-beige mosque dome & minaret silhouette resting above bottom wave */}
        <MosqueSilhouetteSvg
          x={185}
          y={416}
          scale={1.32}
          color="#D5BF97"
          opacity={0.44}
        />

        {/* Header layered gold ribbons underneath crimson sweep */}
        <path
          d={`M 0 148 C 98 168, 224 176, 392 162 C 560 148, 718 118, ${width} 78 L ${width} 122 C 858 148, 712 160, 560 164 C 378 168, 200 182, 0 168 Z`}
          fill="#EFE0BE"
          opacity="0.92"
        />
        <path
          d={`M 596 146 C 728 134, 838 72, ${width} 64 L ${width} 118 C 892 118, 796 144, 678 158 C 646 162, 622 156, 596 146 Z`}
          fill={`url(#${richGoldId})`}
        />
        <path
          d={`M 0 142 C 110 162, 240 168, 398 158 C 538 148, 676 118, 780 96 C 656 144, 520 170, 342 174 C 194 176, 86 168, 0 160 Z`}
          fill={`url(#${richGoldId})`}
          opacity="0.88"
        />

        {/* Main Deep Crimson Header Sweep */}
        <path
          d={`M 0 0 L ${width} 0 L ${width} 78 C 910 130, 810 132, 680 146 C 510 164, 350 176, 178 168 C 94 164, 38 158, 0 148 Z`}
          fill={`url(#${richCrimsonId})`}
        />
        <path
          d={`M 590 0 L 820 0 C 760 88, 676 138, 514 156 C 594 94, 610 42, 590 0 Z`}
          fill={crimsonBright}
          opacity="0.4"
          clipPath={`url(#${backHeaderClipId})`}
        />
        <g clipPath={`url(#${backHeaderClipId})`} mask={`url(#${latticeFadeMaskId})`}>
          <rect width={width} height={180} fill={`url(#${latticeId})`} opacity="0.92" />
        </g>

        {/* Bottom-left gold & crimson wave sweep */}
        <path
          d={`M 0 510 C 86 556, 200 598, 348 618 C 460 632, 566 594, 682 544 C 790 498, 902 478, ${width} 494 L ${width} ${height} L 0 ${height} Z`}
          fill={`url(#${richGoldId})`}
        />
        <path
          d={`M 0 528 C 92 574, 212 612, 368 624 C 482 632, 586 588, 700 538 C 804 494, 908 482, ${width} 508 L ${width} ${height} L 0 ${height} Z`}
          fill={`url(#${richCrimsonId})`}
        />
        {/* Inner luminous gold swoosh separating wave layers */}
        <path
          d={`M 0 522 C 92 570, 218 612, 376 624 C 500 632, 620 578, 738 532 C 844 492, 932 486, ${width} 510`}
          fill="none"
          stroke={`url(#${brightGoldId})`}
          strokeWidth="3.2"
          opacity="0.9"
        />
        <path
          d={`M 426 638 C 520 590, 618 548, 728 530 C 836 512, 928 518, ${width} 546 L ${width} ${height} Z`}
          fill={crimsonDeep}
          opacity="0.52"
        />
        <path
          d={`M 468 638 C 570 594, 682 552, 816 532 C 892 520, 956 524, ${width} 542`}
          fill="none"
          stroke="#F6DF9A"
          strokeWidth="2.4"
          opacity="0.65"
        />
      </svg>
    );
  }

  // =========================================================================
  // 0B. UPLOADED NAVY & GREEN: LANDSCAPE CAMPUS (FRONT & BACK)
  // =========================================================================
  if (variant === 'madrasah_landscape_navy_green_front' || variant === 'madrasah_landscape_navy_green_back') {
    const isBack = variant === 'madrasah_landscape_navy_green_back';
    if (!isBack) {
      const fadeCampusId = `lNavyFade_${uid}`;
      return (
        <svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          style={{ display: 'block', opacity }}
        >
          {sharedDefs}
          <defs>
            <linearGradient id={fadeCampusId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={surface} stopOpacity="1" />
              <stop offset="32%" stopColor={surface} stopOpacity="0.88" />
              <stop offset="68%" stopColor={surface} stopOpacity="0.24" />
              <stop offset="100%" stopColor={surface} stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width={width} height={height} fill={surface} />
          {/* Right modern 2-story campus building with blue sky & tree */}
          <ModernCampusBuildingSvg
            x={476}
            y={76}
            width={542}
            height={568}
            uid={`${uid}_lf`}
            primary={accent}
            green={tertiary}
          />
          <rect x="466" y="72" width="380" height="572" fill={`url(#${fadeCampusId})`} />
          {/* Subtle rosette peek on far-left edge */}
          <IslamicRosetteWatermarkSvg cx={8} cy={410} radius={92} color="#B8CDE3" opacity={0.34} />

          {/* Top-left emerald peak underneath navy header */}
          <path d="M 0 156 L 122 156 L 0 218 Z" fill={tertiary} />
          {/* Top-left lime curved corner highlight */}
          <path d="M 0 144 Q 44 170, 92 178 L 0 198 Z" fill={secondary} opacity="0.85" />

          {/* Main deep navy curved header sweep */}
          <path
            d={`M 0 0 L ${width} 0 L ${width} 68 Q ${width * 0.86} 182, 718 182 L 266 182 Q 194 182, 134 166 Q 58 148, 0 162 Z`}
            fill={`url(#${headerGradId})`}
          />
          {/* Subtle geometric diagonal panel tint inside header */}
          <polygon points="560,0 780,0 640,182 470,182" fill="#FFFFFF" opacity="0.045" />
          {/* Dynamic right-edge emerald, white, lime & slate-blue parallelogram slashes */}
          <polygon points="824,0 894,0 780,148 712,148" fill={tertiary} />
          <polygon points="894,0 936,0 822,148 780,148" fill="#FFFFFF" opacity="0.96" />
          <polygon points="944,0 1011,0 1011,96 878,162" fill={accent} />
          <polygon points="952,72 1011,48 1011,106 912,174 872,174" fill={secondary} />
          <polygon points="818,128 872,128 836,178 782,178" fill="#6D97C0" opacity="0.88" />
          {/* White vertical divider between logo and institution title */}
          <line x1="202" y1="24" x2="202" y2="142" stroke="#FFFFFF" strokeWidth="2.4" opacity="0.88" />
          {/* Address location pin icon inside header */}
          {!style.hideBakedIcons && (
            <LocationPinIconSvg x={222} y={120} size={24} color="#FFFFFF" cutout={accent} />
          )}

          {/* Bottom-left green KARTU PELAJAR ribbon + diagonal slashes */}
          <polygon points={`0,${height - 86} 418,${height - 86} 494,${height} 0,${height}`} fill={`url(#${greenGradId})`} />
          <polygon points={`0,${height - 86} 418,${height - 86} 432,${height - 74} 0,${height - 74}`} fill={secondary} />
          <polygon points={`418,${height - 86} 434,${height - 86} 510,${height} 494,${height}`} fill="#FFFFFF" />
          <polygon points={`436,${height - 86} 454,${height - 86} 530,${height} 512,${height}`} fill={tertiary} />
          <polygon points={`454,${height - 86} 466,${height - 86} 542,${height} 530,${height}`} fill="#FFFFFF" />
          <polygon points={`466,${height - 86} 498,${height - 86} 574,${height} 542,${height}`} fill={accent} />

          {/* Bottom-right elegant hand-drawn underline flourish beneath motto */}
          <path
            d={`M 684 ${height - 26} Q 802 ${height - 34}, 928 ${height - 24}`}
            fill="none"
            stroke={accent}
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.88"
          />
        </svg>
      );
    }

    // Landscape Back
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {sharedDefs}
        <rect width={width} height={height} fill={surface} />
        {/* Soft pale-blue diagonal geometric ribbons */}
        <polygon points={`410,${height} ${width},128 ${width},248 530,${height}`} fill="#E2EDF7" opacity="0.62" />
        {/* Left Islamic rosette watermark edge */}
        <IslamicRosetteWatermarkSvg cx={14} cy={406} radius={98} color="#B8CDE3" opacity={0.42} />
        {/* Right open book & leaf watermark behind/next to QR */}
        <BookLeafWatermarkSvg x={820} y={136} scale={1.18} color="#B6CCE3" />

        {/* Top diagonal navy + emerald + lime header bar */}
        <path d={`M 0 0 L ${width} 0 L ${width} 56 L 620 56 L 560 98 L 0 98 Z`} fill={`url(#${headerGradId})`} />
        <polygon points="712,0 956,0 896,56 654,56" fill={tertiary} />
        <polygon points="824,0 1011,0 1011,56 764,56" fill={secondary} opacity="0.96" />
        <polygon points="560,98 620,56 680,56 620,98" fill={tertiary} opacity="0.85" />

        {/* Thin lime-green accent line above navy validity pill */}
        <line x1="56" y1="408" x2="492" y2="408" stroke={secondary} strokeWidth="2.8" strokeLinecap="round" />

        {/* Bottom-right dynamic lime + emerald + deep navy wave */}
        <path
          d={`M 458 ${height} Q 544 ${height - 134}, 724 ${height - 136} Q 906 ${height - 138}, ${width} ${height - 246} L ${width} ${height} Z`}
          fill={secondary}
        />
        <path
          d={`M 476 ${height} Q 558 ${height - 114}, 732 ${height - 114} Q 912 ${height - 114}, ${width} ${height - 220} L ${width} ${height} Z`}
          fill={tertiary}
        />
        <path
          d={`M 498 ${height} Q 574 ${height - 92}, 744 ${height - 92} Q 918 ${height - 92}, ${width} ${height - 196} L ${width} ${height} Z`}
          fill={`url(#${headerGradId})`}
        />
        {/* Footer white location pin icon */}
        {!style.hideBakedIcons && (
          <LocationPinIconSvg x={614} y={height - 98} size={42} color="#FFFFFF" cutout={accent} />
        )}
      </svg>
    );
  }

  // =========================================================================
  // 1. UPLOADED TEMPLATE 1: PORTRAIT CREST & GOLD RIBBON
  // =========================================================================
  if (variant === 'madrasah_portrait_crest_front' || variant === 'madrasah_portrait_crest_back') {
    const isBack = variant === 'madrasah_portrait_crest_back';
    const topEndY = isBack ? 310 : 345;
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {sharedDefs}
        <rect width={width} height={height} fill={surface} />
        <rect width={width} height={height} fill={`url(#${subtleLatticeId})`} opacity="0.55" />

        {/* Gold wave under-ribbon */}
        <path
          d={`M 0 ${topEndY - 35} C ${width * 0.28} ${topEndY + 110}, ${width * 0.65} ${
            topEndY + 120
          }, ${width} ${topEndY - 95} L ${width} 0 L 0 0 Z`}
          fill={`url(#${goldGradId})`}
        />
        {/* Deep Crimson Faceted Header */}
        <path
          d={`M 0 ${topEndY - 58} C ${width * 0.28} ${topEndY + 86}, ${width * 0.66} ${
            topEndY + 95
          }, ${width} ${topEndY - 120} L ${width} 0 L 0 0 Z`}
          fill={`url(#${headerGradId})`}
        />
        <path
          d={`M 0 ${topEndY - 58} C ${width * 0.28} ${topEndY + 86}, ${width * 0.66} ${
            topEndY + 95
          }, ${width} ${topEndY - 120} L ${width} 0 L 0 0 Z`}
          fill={`url(#${latticeId})`}
        />
        {/* Faceted polygon shimmer */}
        <polygon points={`0,0 ${width * 0.32},0 ${width * 0.14},190 0,130`} fill="#FFFFFF" opacity="0.06" />
        <polygon points={`${width},0 ${width * 0.68},0 ${width * 0.85},180 ${width},120`} fill="#000000" opacity="0.14" />

        {/* Mosque watermark */}
        <MosqueSilhouetteSvg
          x={width - 255}
          y={height - 238}
          scale={1.0}
          color={secondary}
          opacity={isBack ? 0.24 : 0.22}
        />

        {/* Bottom Gold & Crimson Wave */}
        <path
          d={`M 0 ${height - 180} C ${width * 0.34} ${height - 76}, ${width * 0.72} ${
            height - 68
          }, ${width} ${height - 195} L ${width} ${height} L 0 ${height} Z`}
          fill={`url(#${goldGradId})`}
        />
        <path
          d={`M 0 ${height - 150} C ${width * 0.34} ${height - 54}, ${width * 0.72} ${
            height - 46
          }, ${width} ${height - 168} L ${width} ${height} L 0 ${height} Z`}
          fill={`url(#${headerGradId})`}
        />
        <path
          d={`M 0 ${height - 150} C ${width * 0.34} ${height - 54}, ${width * 0.72} ${
            height - 46
          }, ${width} ${height - 168} L ${width} ${height} L 0 ${height} Z`}
          fill={`url(#${latticeId})`}
        />

        {/* Thin ornamental hairlines on footer */}
        {!isBack ? (
          <>
            <line x1="74" y1={height - 56} x2="176" y2={height - 56} stroke="#F5E29C" strokeWidth="1.4" opacity="0.85" />
            <line x1={width - 176} y1={height - 56} x2={width - 74} y2={height - 56} stroke="#F5E29C" strokeWidth="1.4" opacity="0.85" />
          </>
        ) : (
          /* Crisp Globe Icon Bottom-Left */
          <g transform={`translate(114, ${height - 64})`} stroke="#FFFFFF" strokeWidth="2" fill="none">
            <circle cx="16" cy="16" r="14" />
            <ellipse cx="16" cy="16" rx="6.5" ry="14" />
            <line x1="2" y1="16" x2="30" y2="16" />
            <path d="M 4 9 Q 16 13 28 9" />
            <path d="M 4 23 Q 16 19 28 23" />
          </g>
        )}

        {showSlot && <LanyardPunchSlot cx={width / 2} y={22} />}
      </svg>
    );
  }

  // =========================================================================
  // 2. UPLOADED TEMPLATE 2: LANDSCAPE CURVED SWEEP & CAMPUS
  // =========================================================================
  if (variant === 'madrasah_landscape_sweep_front' || variant === 'madrasah_landscape_sweep_back') {
    const isBack = variant === 'madrasah_landscape_sweep_back';
    const campusClipId = `campusClip_${uid}`;
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {sharedDefs}
        <defs>
          <clipPath id={campusClipId}>
            <path
              d={`M ${width * 0.56} ${height} C ${width * 0.62} ${height * 0.58}, ${width * 0.72} ${
                height * 0.32
              }, ${width} ${height * 0.2} L ${width} ${height} Z`}
            />
          </clipPath>
          <linearGradient id={`fadeCampus_${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={surface} stopOpacity="0.96" />
            <stop offset="35%" stopColor={surface} stopOpacity="0.45" />
            <stop offset="100%" stopColor={surface} stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width={width} height={height} fill={surface} />
        <rect width={width} height={height} fill={`url(#${subtleLatticeId})`} opacity="0.35" />

        {/* Back campus facade or Front mosque watermark */}
        {isBack ? (
          <g>
            <g clipPath={`url(#${campusClipId})`} opacity="0.88">
              <CampusFacadeSvg
                x={width * 0.55}
                y={height * 0.16}
                width={width * 0.46}
                height={height * 0.76}
                accent={accent}
                gold={secondary}
              />
            </g>
            <rect
              x={width * 0.54}
              y={height * 0.16}
              width={width * 0.28}
              height={height * 0.78}
              fill={`url(#fadeCampus_${uid})`}
            />
            <line x1={width * 0.534} y1={188} x2={width * 0.534} y2={height - 122} stroke={accent} strokeWidth="2.2" />
          </g>
        ) : (
          <MosqueSilhouetteSvg x={width - 338} y={height - 304} scale={1.36} color={secondary} opacity={0.22} />
        )}

        {/* Top Gold Ribbon Curve */}
        <path
          d={`M 0 164 C ${width * 0.34} 166, ${width * 0.58} 138, ${width * 0.74} 0 L 0 0 Z`}
          fill={`url(#${goldGradId})`}
        />
        {/* Secondary right crimson wing under gold */}
        <path
          d={`M ${width * 0.62} 102 C ${width * 0.78} 145, ${width * 0.9} 152, ${width} 142 L ${width} 0 L ${
            width * 0.7
          } 0 Z`}
          fill={darkAccent}
        />
        {/* Top Main Crimson Curve */}
        <path
          d={`M 0 148 C ${width * 0.34} 150, ${width * 0.56} 122, ${width * 0.71} 0 L 0 0 Z`}
          fill={`url(#${headerGradId})`}
        />
        <path
          d={`M 0 148 C ${width * 0.34} 150, ${width * 0.56} 122, ${width * 0.71} 0 L 0 0 Z`}
          fill={`url(#${latticeId})`}
        />

        {/* Vertical hairline divider next to logo */}
        <line x1="178" y1="24" x2="178" y2="122" stroke="#FFFFFF" strokeWidth="2" opacity="0.85" />

        {/* Bottom Accent Sweep */}
        {isBack ? (
          <>
            <path
              d={`M 0 ${height - 46} Q ${width * 0.09} ${height - 14}, ${width * 0.22} ${height} L 0 ${height} Z`}
              fill={`url(#${goldGradId})`}
            />
            <path
              d={`M 0 ${height - 36} Q ${width * 0.08} ${height - 8}, ${width * 0.19} ${height} L 0 ${height} Z`}
              fill={accent}
            />
            <path
              d={`M ${width * 0.39} ${height} C ${width * 0.54} ${height - 92}, ${width * 0.76} ${
                height - 146
              }, ${width} ${height - 94} L ${width} ${height} Z`}
              fill={`url(#${goldGradId})`}
            />
            <path
              d={`M ${width * 0.42} ${height} C ${width * 0.56} ${height - 78}, ${width * 0.77} ${
                height - 128
              }, ${width} ${height - 76} L ${width} ${height} Z`}
              fill={`url(#${headerGradId})`}
            />
            <g transform={`translate(${width * 0.58}, ${height - 54})`} stroke="#FFFFFF" strokeWidth="2" fill="none">
              <circle cx="16" cy="16" r="14" />
              <ellipse cx="16" cy="16" rx="6.5" ry="14" />
              <line x1="2" y1="16" x2="30" y2="16" />
              <path d="M 4 9 Q 16 13 28 9" />
              <path d="M 4 23 Q 16 19 28 23" />
            </g>
          </>
        ) : (
          <>
            <path
              d={`M 0 ${height - 122} L ${width * 0.19} ${height} L 0 ${height} Z`}
              fill={darkAccent}
            />
            <path
              d={`M 0 ${height - 144} L ${width * 0.22} ${height} L ${width * 0.19} ${height} L 0 ${
                height - 118
              } Z`}
              fill={`url(#${goldGradId})`}
            />
            <path
              d={`M 0 ${height - 64} L ${width} ${height - 64} L ${width} ${height} L 0 ${height} Z`}
              fill={`url(#${headerGradId})`}
            />
            <line x1="0" y1={height - 64} x2={width} y2={height - 64} stroke={`url(#${goldGradId})`} strokeWidth="4" />
            <line x1="42" y1={height - 32} x2="292" y2={height - 32} stroke="#F5E29C" strokeWidth="1.8" opacity="0.85" />
            <line x1={width - 292} y1={height - 32} x2={width - 42} y2={height - 32} stroke="#F5E29C" strokeWidth="1.8" opacity="0.85" />
          </>
        )}
      </svg>
    );
  }

  // =========================================================================
  // 3. UPLOADED TEMPLATE 3: LANDSCAPE MINIMALIST ANGLED RIBBON
  // =========================================================================
  if (variant === 'madrasah_landscape_minimal_front' || variant === 'madrasah_landscape_minimal_back') {
    const isBack = variant === 'madrasah_landscape_minimal_back';
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {sharedDefs}
        <rect width={width} height={height} fill={surface} />
        <rect width={width} height={height} fill={`url(#${subtleLatticeId})`} opacity="0.28" />

        {/* Mosque watermark */}
        <MosqueSilhouetteSvg
          x={isBack ? width * 0.44 : width * 0.56}
          y={height - 275}
          scale={1.2}
          color={secondary}
          opacity={0.18}
        />

        {/* Right Crimson Banner behind slash */}
        <path
          d={`M ${width * 0.54} 112 C ${width * 0.72} 148, ${width * 0.86} 148, ${width} 140 L ${width} 0 L ${
            width * 0.64
          } 0 Z`}
          fill={darkAccent}
        />
        {/* Diagonal Gold Slash */}
        <polygon
          points={`${width * 0.635},0 ${width * 0.67},0 ${width * 0.57},142 ${width * 0.535},142`}
          fill={`url(#${goldGradId})`}
        />
        {/* Main Left Crimson Header */}
        <path
          d={`M 0 124 C ${width * 0.22} 146, ${width * 0.42} 148, ${width * 0.545} 140 L ${width * 0.64} 0 L 0 0 Z`}
          fill={`url(#${headerGradId})`}
        />
        <path
          d={`M 0 124 C ${width * 0.22} 146, ${width * 0.42} 148, ${width * 0.545} 140 L ${width * 0.64} 0 L 0 0 Z`}
          fill={`url(#${latticeId})`}
        />

        {/* Photo / Content Divider Line on Front */}
        {!isBack && <line x1="286" y1="184" x2="286" y2="472" stroke={accent} strokeWidth="2.4" opacity="0.72" />}

        {/* Bottom Angled Ribbon */}
        {!isBack ? (
          <>
            <polygon points={`0,${height - 76} ${width * 0.41},${height - 76} ${width * 0.485},${height} 0,${height}`} fill={`url(#${goldGradId})`} />
            <polygon points={`0,${height - 76} ${width * 0.375},${height - 76} ${width * 0.45},${height} 0,${height}`} fill={`url(#${headerGradId})`} />
          </>
        ) : (
          <>
            <polygon points={`${width * 0.46},${height} ${width * 0.55},${height - 74} ${width},${height - 74} ${width},${height}`} fill={`url(#${goldGradId})`} />
            <polygon points={`${width * 0.495},${height} ${width * 0.58},${height - 74} ${width},${height - 74} ${width},${height}`} fill={`url(#${headerGradId})`} />
            <g transform={`translate(${width * 0.585}, ${height - 52})`} stroke="#FFFFFF" strokeWidth="2" fill="none">
              <circle cx="15" cy="15" r="13" />
              <ellipse cx="15" cy="15" rx="6" ry="13" />
              <line x1="2" y1="15" x2="28" y2="15" />
            </g>
          </>
        )}
      </svg>
    );
  }

  // =========================================================================
  // 4. UPLOADED TEMPLATE 4: LANDSCAPE SPLIT-CREST & KITAB SIDEBAR
  // =========================================================================
  if (variant === 'madrasah_landscape_split_front' || variant === 'madrasah_landscape_split_back') {
    const isBack = variant === 'madrasah_landscape_split_back';
    if (!isBack) {
      return (
        <svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          style={{ display: 'block', opacity }}
        >
          {sharedDefs}
          <rect width={width} height={height} fill={surface} />
          <rect width={width} height={height} fill={`url(#${subtleLatticeId})`} opacity="0.45" />

          {/* Left Crimson Crest Corner Shield */}
          <path
            d="M 0 0 L 222 0 L 222 142 C 222 174, 184 182, 138 184 C 72 186, 26 200, 0 226 Z"
            fill={`url(#${headerGradId})`}
          />
          <path
            d="M 0 0 L 222 0 L 222 142 C 222 174, 184 182, 138 184 C 72 186, 26 200, 0 226 Z"
            fill={`url(#${latticeId})`}
          />

          {/* Thick Vertical Crimson Pill Divider + Hairline under Title */}
          <rect x="236" y="24" width="10" height="94" rx="5" fill={accent} />
          <line x1="454" y1="138" x2="690" y2="138" stroke={accent} strokeWidth="2.4" opacity="0.82" />
          <line x1="744" y1="30" x2="744" y2="112" stroke={accent} strokeWidth="2.4" opacity="0.72" />

          {/* Mosque silhouette right */}
          <MosqueSilhouetteSvg x={width - 332} y={height - 328} scale={1.36} color={secondary} opacity={0.26} />

          {/* Left edge sweeping gold/crimson ribbon under photo */}
          <path d={`M 0 365 C 28 486, 86 575, 165 ${height} L 0 ${height} Z`} fill={`url(#${goldGradId})`} />
          <path d={`M 0 432 C 26 516, 74 584, 134 ${height} L 0 ${height} Z`} fill={`url(#${headerGradId})`} />

          {/* Bottom-right sweeping wave */}
          <path
            d={`M ${width * 0.64} ${height} C ${width * 0.78} ${height - 54}, ${width * 0.9} ${
              height - 102
            }, ${width} ${height - 166} L ${width} ${height} Z`}
            fill={`url(#${goldGradId})`}
          />
          <path
            d={`M ${width * 0.68} ${height} C ${width * 0.82} ${height - 42}, ${width * 0.91} ${
              height - 84
            }, ${width} ${height - 144} L ${width} ${height} Z`}
            fill={`url(#${headerGradId})`}
          />

          {/* Flanking hairline beside validity pill */}
          <line x1="168" y1={height - 32} x2="740" y2={height - 32} stroke={accent} strokeWidth="1.5" opacity="0.55" />
        </svg>
      );
    }

    // Backside: Left 30% curved geometric crimson sidebar + open book vector + leaf sprig + pin footer
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {sharedDefs}
        <rect width={width} height={height} fill={surface} />
        <rect width={width} height={height} fill={`url(#${subtleLatticeId})`} opacity="0.4" />

        {/* Left Curved Gold Border + Crimson Sidebar */}
        <path
          d={`M 0 0 L 344 0 C 314 146, 304 316, 266 410 C 234 486, 128 494, 0 482 Z`}
          fill={`url(#${goldGradId})`}
        />
        <path
          d={`M 0 0 L 332 0 C 304 142, 294 308, 256 400 C 224 474, 122 480, 0 468 Z`}
          fill={`url(#${headerGradId})`}
        />
        <path
          d={`M 0 0 L 332 0 C 304 142, 294 308, 256 400 C 224 474, 122 480, 0 468 Z`}
          fill={`url(#${latticeId})`}
        />

        {/* Open Book & Pen Vector Illustration on Left Sidebar */}
        <g transform="translate(80, 296)" stroke="#F5E29C" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 10 38 C 36 28, 60 32, 74 46 C 88 32, 112 28, 138 38 V 104 C 112 94, 88 98, 74 112 C 60 98, 36 94, 10 104 Z" />
          <line x1="74" y1="46" x2="74" y2="112" />
          <path d="M 24 54 Q 46 48 62 58" strokeWidth="2.2" />
          <path d="M 24 72 Q 46 66 62 76" strokeWidth="2.2" />
          <path d="M 86 58 Q 102 48 124 54" strokeWidth="2.2" />
          <path d="M 86 76 Q 102 66 124 72" strokeWidth="2.2" />
          {/* Tilted quill/pen */}
          <path d="M 108 -12 L 122 -2 L 82 54 L 68 58 L 72 44 Z" fill="#F5E29C" fillOpacity="0.28" />
        </g>

        {/* Botanical golden leaf sprig watermark bottom-right */}
        <g transform={`translate(${width - 178}, ${height - 190})`} fill={secondary} opacity="0.34">
          <path d="M 52 94 Q 58 48 64 10" stroke={secondary} strokeWidth="2.5" fill="none" />
          <ellipse cx="42" cy="52" rx="18" ry="8" transform="rotate(-35 42 52)" />
          <ellipse cx="78" cy="48" rx="18" ry="8" transform="rotate(35 78 48)" />
          <ellipse cx="36" cy="76" rx="16" ry="7" transform="rotate(-28 36 76)" />
          <ellipse cx="82" cy="72" rx="16" ry="7" transform="rotate(28 82 72)" />
          <ellipse cx="62" cy="20" rx="10" ry="18" />
        </g>

        {/* Vertical divider before QR */}
        <line x1="696" y1="92" x2="696" y2="412" stroke={secondary} strokeWidth="2.4" opacity="0.8" />

        {/* Bottom-right crimson footer curve */}
        <path
          d={`M ${width * 0.45} ${height} C ${width * 0.51} ${height - 76}, ${width * 0.59} ${
            height - 108
          }, ${width * 0.72} ${height - 104} L ${width} ${height - 104} L ${width} ${height} Z`}
          fill={`url(#${goldGradId})`}
        />
        <path
          d={`M ${width * 0.47} ${height} C ${width * 0.53} ${height - 64}, ${width * 0.6} ${
            height - 92
          }, ${width * 0.72} ${height - 88} L ${width} ${height - 88} L ${width} ${height} Z`}
          fill={`url(#${headerGradId})`}
        />
        {/* Map pin vector icon */}
        <g transform={`translate(${width * 0.56}, ${height - 64})`} fill="#FFFFFF">
          <path d="M 16 2 C 9.4 2 4 7.4 4 14 C 4 22.8 16 34 16 34 C 16 34 28 22.8 28 14 C 28 7.4 22.6 2 16 2 Z M 16 18.5 C 13.5 18.5 11.5 16.5 11.5 14 C 11.5 11.5 13.5 9.5 16 9.5 C 18.5 9.5 20.5 11.5 20.5 14 C 20.5 16.5 18.5 18.5 16 18.5 Z" />
        </g>
      </svg>
    );
  }

  // =========================================================================
  // 5. UPLOADED TEMPLATE 5: PORTRAIT LANYARD CHEVRON BANNER
  // =========================================================================
  if (variant === 'madrasah_portrait_chevron_front' || variant === 'madrasah_portrait_chevron_back') {
    const isBack = variant === 'madrasah_portrait_chevron_back';
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {sharedDefs}
        <rect width={width} height={height} fill={surface} />
        <rect width={width} height={height} fill={`url(#${subtleLatticeId})`} opacity="0.6" />

        {/* Gold wave ribbons cradling photo dock */}
        <path
          d={`M 0 238 C ${width * 0.3} 324, ${width * 0.68} 296, ${width} 202 L ${width} 0 L 0 0 Z`}
          fill={`url(#${goldGradId})`}
        />
        <path
          d={`M 0 212 C ${width * 0.32} 290, ${width * 0.68} 266, ${width} 174 L ${width} 0 L 0 0 Z`}
          fill={`url(#${headerGradId})`}
        />
        <path
          d={`M 0 212 C ${width * 0.32} 290, ${width * 0.68} 266, ${width} 174 L ${width} 0 L 0 0 Z`}
          fill={`url(#${latticeId})`}
        />

        {/* Vertical hairline next to top logo */}
        {!isBack && <line x1="216" y1="80" x2="216" y2="188" stroke="#FFFFFF" strokeWidth="2.4" opacity="0.85" />}

        {/* Hexagonal pointed banner flanking hairlines on front */}
        {!isBack && (
          <>
            <line x1="36" y1="548" x2="108" y2="548" stroke={secondary} strokeWidth="2.6" />
            <line x1={width - 108} y1="548" x2={width - 36} y2="548" stroke={secondary} strokeWidth="2.6" />
            <line x1="58" y1="812" x2="146" y2="812" stroke={secondary} strokeWidth="2.2" />
            <line x1={width - 146} y1="812" x2={width - 58} y2="812" stroke={secondary} strokeWidth="2.2" />
          </>
        )}

        {/* Mosque watermark */}
        <MosqueSilhouetteSvg
          x={isBack ? width - 250 : 60}
          y={height - 240}
          scale={1.08}
          color={secondary}
          opacity={0.25}
        />

        {/* Bottom Wave Ribbon */}
        <path
          d={`M 0 ${height - 134} C ${width * 0.34} ${height - 32}, ${width * 0.72} ${
            height - 26
          }, ${width} ${height - 92} L ${width} ${height} L 0 ${height} Z`}
          fill={`url(#${goldGradId})`}
        />
        <path
          d={`M 0 ${height - 108} C ${width * 0.34} ${height - 16}, ${width * 0.72} ${
            height - 10
          }, ${width} ${height - 64} L ${width} ${height} L 0 ${height} Z`}
          fill={`url(#${headerGradId})`}
        />

        {isBack && (
          <g transform={`translate(114, ${height - 54})`} stroke="#FFFFFF" strokeWidth="2" fill="none">
            <circle cx="15" cy="15" r="13" />
            <ellipse cx="15" cy="15" rx="6" ry="13" />
            <line x1="2" y1="15" x2="28" y2="15" />
          </g>
        )}

        {showSlot && <LanyardPunchSlot cx={width / 2} y={22} />}
      </svg>
    );
  }

  // =========================================================================
  // 6. UPLOADED TEMPLATE 6: LANDSCAPE TOP-RIGHT TAB & ISLAMIC SPINE
  // =========================================================================
  if (variant === 'madrasah_landscape_spine_front' || variant === 'madrasah_landscape_spine_back') {
    const isBack = variant === 'madrasah_landscape_spine_back';
    if (!isBack) {
      return (
        <svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          style={{ display: 'block', opacity }}
        >
          {sharedDefs}
          <rect width={width} height={height} fill={surface} />
          {/* Subtle diagonal sunburst cream rays */}
          <polygon points="180,0 440,0 260,340 80,260" fill="#F2E4CC" opacity="0.32" />
          <polygon points="480,0 690,0 470,380 320,320" fill="#F2E4CC" opacity="0.24" />
          <rect width={width} height={height} fill={`url(#${subtleLatticeId})`} opacity="0.28" />

          {/* Top-left curved crimson shield block */}
          <path d="M 0 0 L 210 0 L 160 176 C 122 162, 54 176, 0 242 Z" fill={`url(#${headerGradId})`} />
          <path d="M 0 0 L 210 0 L 160 176 C 122 162, 54 176, 0 242 Z" fill={`url(#${latticeId})`} />

          {/* Vertical hairline next to title */}
          <line x1="224" y1="36" x2="224" y2="152" stroke={accent} strokeWidth="2.8" />

          {/* Top-right crimson tab + inner gold curl */}
          <path
            d={`M ${width * 0.65} 0 L ${width} 0 L ${width} 122 L ${width * 0.72} 122 C ${width * 0.64} 122, ${
              width * 0.61
            } 74, ${width * 0.65} 0 Z`}
            fill={`url(#${goldGradId})`}
          />
          <path
            d={`M ${width * 0.675} 0 L ${width} 0 L ${width} 112 L ${width * 0.73} 112 C ${width * 0.66} 112, ${
              width * 0.645
            } 66, ${width * 0.675} 0 Z`}
            fill={`url(#${headerGradId})`}
          />

          {/* Mosque silhouette bottom-right */}
          <MosqueSilhouetteSvg x={width - 330} y={height - 315} scale={1.32} color={secondary} opacity={0.28} />

          {/* Bottom sweeping wave */}
          <path
            d={`M 0 ${height - 134} C ${width * 0.28} ${height - 64}, ${width * 0.66} ${
              height - 32
            }, ${width} ${height - 146} L ${width} ${height} L 0 ${height} Z`}
            fill={`url(#${goldGradId})`}
          />
          <path
            d={`M 0 ${height - 114} C ${width * 0.3} ${height - 46}, ${width * 0.68} ${
              height - 14
            }, ${width} ${height - 116} L ${width} ${height} L 0 ${height} Z`}
            fill={`url(#${headerGradId})`}
          />
          {/* White framing hairlines beside footer slogan */}
          <line x1="56" y1={height - 38} x2="122" y2={height - 38} stroke="#FFFFFF" strokeWidth="1.6" opacity="0.85" />
          <line x1="454" y1={height - 38} x2="520" y2={height - 38} stroke="#FFFFFF" strokeWidth="1.6" opacity="0.85" />
        </svg>
      );
    }

    // Backside: Left vertical geometric lattice spine + crisp top bar + curved campus building + globe footer
    const campusClipBack = `campusSpineClip_${uid}`;
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {sharedDefs}
        <defs>
          <clipPath id={campusClipBack}>
            <path
              d={`M ${width * 0.72} ${height - 64} C ${width * 0.64} ${height * 0.68}, ${width * 0.68} ${
                height * 0.28
              }, ${width * 0.88} 0 L ${width} 0 L ${width} ${height} Z`}
            />
          </clipPath>
        </defs>

        <rect width={width} height={height} fill={surface} />
        <rect width={width} height={height} fill={`url(#${subtleLatticeId})`} opacity="0.32" />

        {/* Right curved architectural campus facade */}
        <g clipPath={`url(#${campusClipBack})`}>
          <CampusFacadeSvg
            x={width * 0.63}
            y={54}
            width={width * 0.38}
            height={height - 96}
            accent={accent}
            gold={secondary}
          />
        </g>

        {/* Left vertical lattice spine + curved top bar */}
        <path
          d={`M 0 0 L ${width * 0.87} 0 C ${width * 0.8} 68, ${width * 0.72} 122, ${width * 0.62} 126 L 62 126 C 62 240, 62 470, 82 ${height} L 0 ${height} Z`}
          fill={`url(#${goldGradId})`}
        />
        <path
          d={`M 0 0 L ${width * 0.85} 0 C ${width * 0.78} 64, ${width * 0.7} 114, ${width * 0.6} 118 L 52 118 C 52 240, 52 470, 74 ${height} L 0 ${height} Z`}
          fill={`url(#${headerGradId})`}
        />
        <path
          d={`M 0 0 L ${width * 0.85} 0 C ${width * 0.78} 64, ${width * 0.7} 114, ${width * 0.6} 118 L 52 118 C 52 240, 52 470, 74 ${height} L 0 ${height} Z`}
          fill={`url(#${latticeId})`}
        />

        {/* Vertical divider between rules and QR */}
        <line x1="484" y1="170" x2="484" y2="424" stroke={accent} strokeWidth="2.4" opacity="0.82" />

        {/* Bottom-right wave + globe */}
        <path
          d={`M ${width * 0.42} ${height} C ${width * 0.56} ${height - 76}, ${width * 0.78} ${
            height - 134
          }, ${width} ${height - 96} L ${width} ${height} Z`}
          fill={`url(#${goldGradId})`}
        />
        <path
          d={`M ${width * 0.45} ${height} C ${width * 0.58} ${height - 62}, ${width * 0.79} ${
            height - 118
          }, ${width} ${height - 80} L ${width} ${height} Z`}
          fill={`url(#${headerGradId})`}
        />
        <g transform={`translate(${width * 0.56}, ${height - 52})`} stroke="#FFFFFF" strokeWidth="2" fill="none">
          <circle cx="15" cy="15" r="13" />
          <ellipse cx="15" cy="15" rx="6" ry="13" />
          <line x1="2" y1="15" x2="28" y2="15" />
        </g>
      </svg>
    );
  }

  // =========================================================================
  // EXISTING 8 STUDIO PRESET VECTORS (UNCHANGED VISUAL QUALITY)
  // =========================================================================
  if (variant === 'guilloche_wave') {
    const wavePaths: string[] = [];
    for (let i = 0; i < 16; i += 1) {
      const yOffset = (height / 15) * i;
      const amp = 26 + (i % 4) * 10;
      wavePaths.push(
        `M -20 ${yOffset} C ${width * 0.25} ${yOffset - amp}, ${width * 0.5} ${yOffset + amp}, ${
          width * 0.75
        } ${yOffset - amp} S ${width + 20} ${yOffset + amp}, ${width + 40} ${yOffset}`
      );
    }
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        {wavePaths.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke={idx % 3 === 0 ? secondary : accent}
            strokeWidth={1.3}
          />
        ))}
        <circle cx={width * 0.84} cy={height * 0.78} r={Math.min(width, height) * 0.26} fill="none" stroke={accent} strokeWidth={1.1} strokeDasharray="4 6" />
        <circle cx={width * 0.84} cy={height * 0.78} r={Math.min(width, height) * 0.2} fill="none" stroke={secondary} strokeWidth={1} />
      </svg>
    );
  }

  if (variant === 'rosette_seal') {
    const cx = width / 2;
    const cy = height / 2;
    const outerR = Math.min(width, height) * 0.45;
    const rings = [0.92, 0.78, 0.62, 0.44].map((scale, i) => (
      <circle
        key={i}
        cx={cx}
        cy={cy}
        r={outerR * scale}
        fill="none"
        stroke={i % 2 === 0 ? accent : secondary}
        strokeWidth={i === 0 ? 2 : 1.3}
        strokeDasharray={i === 1 ? '6 4' : undefined}
      />
    ));
    const petals: string[] = [];
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      const x1 = cx + Math.cos(rad) * (outerR * 0.35);
      const y1 = cy + Math.sin(rad) * (outerR * 0.35);
      const x2 = cx + Math.cos(rad) * outerR;
      const y2 = cy + Math.sin(rad) * outerR;
      petals.push(`M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
    }
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ display: 'block', opacity }}
      >
        {petals.map((d, idx) => (
          <path key={idx} d={d} stroke={accent} strokeWidth={1.1} />
        ))}
        {rings}
        <text
          x={cx}
          y={cy + 5}
          textAnchor="middle"
          fontSize={outerR * 0.25}
          fontWeight={800}
          fill={accent}
          fontFamily="Space Grotesk, sans-serif"
        >
          RESMI
        </text>
      </svg>
    );
  }

  if (variant === 'mesh_aura_grain') {
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        <defs>
          <radialGradient id={`aura1_${uid}`} cx="18%" cy="14%" r="68%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.42" />
            <stop offset="65%" stopColor="#064E3B" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#F8FAF7" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`aura2_${uid}`} cx="88%" cy="84%" r="64%">
            <stop offset="0%" stopColor={secondary} stopOpacity="0.32" />
            <stop offset="60%" stopColor="#059669" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#F8FAF7" stopOpacity="0" />
          </radialGradient>
          <filter id={`grain_${uid}`} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
        <rect width={width} height={height} fill="#EAF3EF" />
        <rect width={width} height={height} fill={`url(#aura1_${uid})`} />
        <rect width={width} height={height} fill={`url(#aura2_${uid})`} />
        <rect width={width} height={height} filter={`url(#grain_${uid})`} opacity="0.035" />
      </svg>
    );
  }

  if (variant === 'architectural_planes') {
    const isPortrait = height > width;
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        <defs>
          <filter id={`archShadow_${uid}`} x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="8" stdDeviation="12" floodColor={accent} floodOpacity="0.18" />
          </filter>
        </defs>
        <rect width={width} height={height} fill="#FFFFFF" />
        {isPortrait ? (
          <>
            <polygon
              points={`0,0 ${width},0 ${width},${height * 0.34} 0,${height * 0.45}`}
              fill={accent}
              filter={`url(#archShadow_${uid})`}
            />
            <polygon
              points={`0,${height * 0.42} ${width},${height * 0.31} ${width},${height * 0.36} 0,${height * 0.47}`}
              fill="#D4AF37"
            />
            <polygon
              points={`${width * 0.56},${height} ${width},${height * 0.72} ${width},${height}`}
              fill={secondary}
              opacity="0.09"
            />
          </>
        ) : (
          <>
            <polygon
              points={`0,0 ${width * 0.38},0 ${width * 0.28},${height} 0,${height}`}
              fill={accent}
              filter={`url(#archShadow_${uid})`}
            />
            <polygon
              points={`${width * 0.355},0 ${width * 0.39},0 ${width * 0.29},${height} ${width * 0.255},${height}`}
              fill="#D4AF37"
            />
            <polygon
              points={`${width * 0.76},0 ${width},0 ${width},${height * 0.36}`}
              fill={accent}
              opacity="0.08"
            />
          </>
        )}
      </svg>
    );
  }

  if (variant === 'gold_corners') {
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        <defs>
          <radialGradient id={`goldGlow_${uid}`} cx="85%" cy="12%" r="65%">
            <stop offset="0%" stopColor={accent} stopOpacity="0.22" />
            <stop offset="65%" stopColor="#064E3B" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#0B1120" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={width} height={height} fill="#0B1120" />
        <rect width={width} height={height} fill={`url(#goldGlow_${uid})`} />
        <rect
          x={22}
          y={22}
          width={width - 44}
          height={height - 44}
          rx={14}
          fill="none"
          stroke={accent}
          strokeOpacity="0.34"
          strokeWidth={1.5}
        />
        <path
          d={`M 22 68 L 22 22 L 68 22 M ${width - 68} 22 L ${width - 22} 22 L ${width - 22} 68 M 22 ${height - 68} L 22 ${height - 22} L 68 ${height - 22} M ${width - 68} ${height - 22} L ${width - 22} ${height - 22} L ${width - 22} ${height - 68}`}
          fill="none"
          stroke={accent}
          strokeWidth={3.5}
        />
      </svg>
    );
  }

  if (variant === 'heritage_crest') {
    const cx = width * 0.8;
    const cy = height * 0.56;
    const r = Math.min(width, height) * 0.34;
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ display: 'block', opacity }}
      >
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={accent} strokeWidth={4} />
        <circle cx={cx} cy={cy} r={r * 0.85} fill="none" stroke={secondary} strokeWidth={2} strokeDasharray="8 6" />
        <path
          d={`M ${cx} ${cy - r * 0.55} L ${cx + r * 0.42} ${cy - r * 0.25} V ${cy + r * 0.12} C ${cx + r * 0.42} ${cy + r * 0.42} ${cx} ${cy + r * 0.6} ${cx} ${cy + r * 0.6} C ${cx} ${cy + r * 0.6} ${cx - r * 0.42} ${cy + r * 0.42} ${cx - r * 0.42} ${cy + r * 0.12} V ${cy - r * 0.25} Z`}
          fill="none"
          stroke={accent}
          strokeWidth={3}
        />
        <polygon
          points={`${cx},${cy - r * 0.26} ${cx + r * 0.08},${cy - r * 0.04} ${cx + r * 0.28},${cy - r * 0.04} ${cx + r * 0.12},${cy + r * 0.08} ${cx + r * 0.18},${cy + r * 0.28} ${cx},${cy + r * 0.16} ${cx - r * 0.18},${cy + r * 0.28} ${cx - r * 0.12},${cy + r * 0.08} ${cx - r * 0.28},${cy - r * 0.04} ${cx - r * 0.08},${cy - r * 0.04}`}
          fill={secondary}
        />
      </svg>
    );
  }

  if (variant === 'swiss_grid_hairlines') {
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        style={{ display: 'block', opacity }}
      >
        <rect width={width} height={height} fill="#FFFFFF" />
        <line x1={width * 0.52} y1={0} x2={width * 0.52} y2={height} stroke="#E2E8F0" strokeWidth={1} />
        <line x1={0} y1={height * 0.78} x2={width} y2={height * 0.78} stroke="#E2E8F0" strokeWidth={1} />
        <circle cx={width - 42} cy={42} r={5} fill={accent} />
      </svg>
    );
  }

  // brutalist_stripes
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      style={{ display: 'block', opacity }}
    >
      <rect width={width} height={height} fill="#FAF8F2" />
      <g stroke={accent} strokeOpacity="0.08" strokeWidth="10">
        {Array.from({ length: 18 }).map((_, idx) => {
          const offset = idx * 44 - 160;
          return <line key={idx} x1={offset} y1={height} x2={offset + 220} y2={height - 220} />;
        })}
      </g>
    </svg>
  );
}
