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

/**
 * Crisp designer-grade SVG artwork layers:
 * - Original 8 Studio presets (guilloche, rosette, mesh, architectural, gold corners, heritage, swiss, brutalist)
 * - 6 Uploaded Madrasah Designer Pro themes (front & back vectors with Islamic geometric lattice,
 *   metallic gold double S-waves, mosque silhouettes, architectural campus facade, open-book emblem,
 *   and optional die-cut lanyard slot).
 */
export function CardSvgDecor({ width, height, style }: CardSvgDecorProps) {
  const uid = useId().replace(/:/g, '_');
  const variant = style.decorVariant ?? 'guilloche_wave';
  const accent = style.accentColor || '#064E3B';
  const darkAccent = mixDarkHex(accent);
  const secondary = style.secondaryColor || '#D4AF37';
  const surface = style.surfaceColor || '#FCF7EE';
  const opacity = style.opacity ?? 1;
  const showSlot = style.showLanyardSlot !== false;

  const goldGradId = `goldGrad_${uid}`;
  const headerGradId = `headGrad_${uid}`;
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
