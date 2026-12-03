import { useId } from 'react';
import type { CardElementStyle } from '../../domain/cards/types';

export interface CardSvgDecorProps {
  width: number;
  height: number;
  style: CardElementStyle;
}

/**
 * Crisp designer-grade SVG artwork layers (CorelDRAW Guilloche waves, rosette seal,
 * Photoshop mesh aura + 3% film grain, Illustrator architectural layered polygons,
 * Executive metallic gold corners, Academic heritage crest watermark, Swiss hairline grid,
 * and Neo-Brutalist diagonal accents).
 */
export function CardSvgDecor({ width, height, style }: CardSvgDecorProps) {
  const uid = useId().replace(/:/g, '_');
  const variant = style.decorVariant ?? 'guilloche_wave';
  const accent = style.accentColor || '#064E3B';
  const secondary = style.secondaryColor || '#D4AF37';
  const opacity = style.opacity ?? 1;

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
        {/* Metallic corner L-brackets */}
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
