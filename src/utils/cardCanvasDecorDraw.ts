import type {
  CardColorPalette,
  CardCustomization,
  CardElementStyle,
  CardIconName,
  CardRecipient,
} from '../domain/cards/types';
import {
  buildStructuredBiodataRows,
  generateBarcodeBars,
  type BiodataIconKind,
} from './cardBarcode';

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

function drawMosqueSilhouette2d(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;

  // Left minaret
  ctx.fillRect(28, 34, 16, 126);
  ctx.beginPath();
  ctx.moveTo(24, 34);
  ctx.lineTo(36, 12);
  ctx.lineTo(48, 34);
  ctx.closePath();
  ctx.fill();

  // Left dome + body
  ctx.beginPath();
  ctx.arc(72, 96, 20, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(50, 96, 44, 64);

  // Grand central dome + body
  ctx.beginPath();
  ctx.arc(136, 74, 42, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(90, 74, 92, 86);

  // Right dome + body
  ctx.beginPath();
  ctx.arc(204, 96, 20, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(182, 96, 44, 64);

  // Right tall minaret
  ctx.fillRect(234, 20, 18, 140);
  ctx.beginPath();
  ctx.moveTo(230, 20);
  ctx.lineTo(243, -4);
  ctx.lineTo(256, 20);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawCampusFacade2d(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accent: string,
  gold: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#DCEEF8';
  ctx.fillRect(0, 0, w, h);

  // Roof
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(14, h * 0.25);
  ctx.lineTo(w * 0.96, h * 0.12);
  ctx.lineTo(w * 0.98, h * 0.28);
  ctx.lineTo(10, h * 0.36);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = gold;
  ctx.globalAlpha = 0.6;
  ctx.fillRect(16, h * 0.28, w * 0.85, 5);
  ctx.globalAlpha = 1;

  // Walls
  ctx.fillStyle = '#F3E7D3';
  ctx.fillRect(16, h * 0.32, w * 0.88, h * 0.56);

  // Colonnade arches
  ctx.fillStyle = 'rgba(110, 93, 79, 0.72)';
  [0.37, 0.56].forEach((rowFrac) => {
    for (let c = 0; c < 5; c += 1) {
      const cx = 28 + c * (w * 0.165);
      const cy = h * rowFrac;
      ctx.fillRect(cx, cy + 12, 30, 42);
    }
  });

  // Greenery
  ctx.fillStyle = '#2F6B3B';
  [
    [w * 0.24, h * 0.86, 26],
    [w * 0.72, h * 0.84, 30],
    [w * 0.84, h * 0.8, 24],
  ].forEach(([cx, cy, r]) => {
    ctx.beginPath();
    ctx.arc(cx!, cy!, r!, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function drawLanyardSlot2d(ctx: CanvasRenderingContext2D, cx: number, y = 22) {
  ctx.save();
  ctx.fillStyle = '#E8ECEA';
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - 46, y, 92, 22, 11);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawIslamicLatticeOverlay2d(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  strokeColor = 'rgba(255,255,255,0.12)'
) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;
  const step = 62;
  for (let gx = 0; gx < w; gx += step) {
    for (let gy = 0; gy < h; gy += step) {
      const cx = gx + step / 2;
      const cy = gy + step / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 22);
      ctx.lineTo(cx + 8, cy - 8);
      ctx.lineTo(cx + 22, cy);
      ctx.lineTo(cx + 8, cy + 8);
      ctx.lineTo(cx, cy + 22);
      ctx.lineTo(cx - 8, cy + 8);
      ctx.lineTo(cx - 22, cy);
      ctx.lineTo(cx - 8, cy - 8);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawIslamicRosette2d(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius = 96,
  color = '#B8CDE3',
  alpha = 0.42
) {
  const s = radius * 0.72;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-s, -s, s * 2, s * 2, 4);
  ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  ctx.roundRect(-s, -s, s * 2, s * 2, 4);
  ctx.stroke();
  ctx.restore();

  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-s * 0.66, -s * 0.66, s * 1.32, s * 1.32, 2);
  ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  ctx.roundRect(-s * 0.66, -s * 0.66, s * 1.32, s * 1.32, 2);
  ctx.stroke();
  ctx.restore();

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha * 0.45;
  ctx.beginPath();
  ctx.moveTo(-radius * 0.24, 0);
  ctx.lineTo(0, -radius * 0.24);
  ctx.lineTo(radius * 0.24, 0);
  ctx.lineTo(0, radius * 0.24);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLocationPin2d(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  cutout: string
) {
  const s = size / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(12, 2);
  ctx.bezierCurveTo(7.58, 2, 4, 5.58, 4, 10);
  ctx.bezierCurveTo(4, 15.6, 12, 22.2, 12, 22.2);
  ctx.bezierCurveTo(12, 22.2, 20, 15.6, 20, 10);
  ctx.bezierCurveTo(20, 5.58, 16.42, 2, 12, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = cutout;
  ctx.beginPath();
  ctx.arc(12, 9.8, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawOpenBookQuill2d(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  color = '#FFFFFF'
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(4, 18);
  ctx.bezierCurveTo(14, 14, 24, 16, 30, 22);
  ctx.lineTo(30, 42);
  ctx.bezierCurveTo(24, 37, 14, 35, 4, 39);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(56, 18);
  ctx.bezierCurveTo(46, 14, 36, 16, 30, 22);
  ctx.lineTo(30, 42);
  ctx.bezierCurveTo(36, 37, 46, 35, 56, 39);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(2, 43);
  ctx.bezierCurveTo(15, 39, 25, 41, 30, 46);
  ctx.bezierCurveTo(35, 41, 45, 39, 58, 43);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(31, 24);
  ctx.bezierCurveTo(34, 11, 42, 4, 49, 3);
  ctx.bezierCurveTo(46, 11, 40, 18, 32, 23);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBookLeafWatermark2d(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  color = '#B6CCE3'
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = 0.44;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(10, 56);
  ctx.bezierCurveTo(38, 42, 66, 46, 84, 62);
  ctx.lineTo(84, 112);
  ctx.bezierCurveTo(66, 96, 38, 92, 10, 106);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(158, 56);
  ctx.bezierCurveTo(130, 42, 102, 46, 84, 62);
  ctx.lineTo(84, 112);
  ctx.bezierCurveTo(102, 96, 130, 92, 158, 106);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(58, 44);
  ctx.bezierCurveTo(56, 20, 74, 4, 96, 0);
  ctx.bezierCurveTo(96, 24, 80, 42, 58, 44);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawModernCampusBuilding2d(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  primary: string,
  green: string,
  alpha = 1
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#B8D8F5');
  sky.addColorStop(0.55, '#DCECF9');
  sky.addColorStop(1, '#F5F9FD');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft clouds
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(w * 0.25, h * 0.22, w * 0.22, 24, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.52, h * 0.14, w * 0.18, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Grass & walkway
  ctx.fillStyle = '#B8D4B2';
  ctx.fillRect(0, h * 0.84, w, h * 0.16);
  ctx.fillStyle = '#DCE6EE';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.91);
  ctx.lineTo(w, h * 0.86);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Building wall
  ctx.fillStyle = '#EDF3F9';
  ctx.strokeStyle = '#C5D5E6';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.52);
  ctx.lineTo(w * 0.99, h * 0.18);
  ctx.lineTo(w * 0.99, h * 0.85);
  ctx.lineTo(w * 0.08, h * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pitched roof
  ctx.fillStyle = '#2A4C72';
  ctx.beginPath();
  ctx.moveTo(w * 0.03, h * 0.51);
  ctx.lineTo(w * 0.99, h * 0.08);
  ctx.lineTo(w * 0.99, h * 0.2);
  ctx.lineTo(w * 0.07, h * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(w * 0.03, h * 0.51);
  ctx.lineTo(w * 0.99, h * 0.08);
  ctx.lineTo(w * 0.99, h * 0.11);
  ctx.lineTo(w * 0.04, h * 0.52);
  ctx.closePath();
  ctx.fill();

  // Floor ledge
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(w * 0.07, h * 0.64);
  ctx.lineTo(w * 0.99, h * 0.45);
  ctx.lineTo(w * 0.99, h * 0.49);
  ctx.lineTo(w * 0.07, h * 0.665);
  ctx.closePath();
  ctx.fill();

  // Classroom bays & pillars
  [0.16, 0.28, 0.41, 0.55, 0.7, 0.85].forEach((t, idx) => {
    const px = w * t;
    const bw = w * (0.075 + idx * 0.008);
    const topY = h * (0.53 - (t - 0.1) * 0.33);
    const midY = h * (0.65 - (t - 0.1) * 0.19);
    const botY = h * 0.84;
    const upperH = Math.max(18, midY - topY - 12);
    const lowerH = Math.max(22, botY - midY - 16);
    ctx.fillStyle = 'rgba(104, 149, 192, 0.75)';
    ctx.fillRect(px, topY + 6, bw, upperH);
    ctx.fillRect(px, midY + 8, bw, lowerH);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(px + bw / 2 - 0.8, topY + 6, 1.6, upperH);
    ctx.fillRect(px + bw / 2 - 0.8, midY + 8, 1.6, lowerH);
    ctx.fillRect(px - 9, topY - 2, 8, botY - topY + 2);
  });

  // Tree foreground right
  ctx.save();
  ctx.translate(w * 0.81, h * 0.56);
  ctx.fillStyle = 'rgba(90,75,62,0.82)';
  ctx.fillRect(26, 68, 9, 62);
  ctx.fillStyle = '#1E6B38';
  ctx.beginPath();
  ctx.ellipse(30, 48, 44, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#287F43';
  ctx.beginPath();
  ctx.ellipse(14, 54, 28, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3B9B52';
  ctx.beginPath();
  ctx.ellipse(30, 30, 30, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Courtyard bushes
  ctx.fillStyle = green;
  ctx.globalAlpha = alpha * 0.72;
  ctx.beginPath();
  ctx.ellipse(w * 0.54, h * 0.83, 22, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.64, h * 0.83, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawMadrasahDecor2d(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: CardElementStyle
): boolean {
  const variant = style.decorVariant;
  if (!variant || !variant.startsWith('madrasah_')) return false;

  const accent = style.accentColor || '#7B0E20';
  const secondary = style.secondaryColor || '#D4AF37';
  const tertiary = style.tertiaryColor || '#0B8F2D';
  const surface = style.surfaceColor || '#FCF7EE';
  const showSlot = style.showLanyardSlot !== false;

  const goldGrad = ctx.createLinearGradient(0, 0, w, h * 0.45);
  goldGrad.addColorStop(0, '#F5E29C');
  goldGrad.addColorStop(0.5, secondary);
  goldGrad.addColorStop(1, '#A6741D');

  ctx.save();
  ctx.globalAlpha = style.opacity ?? 1;
  ctx.fillStyle = surface;
  ctx.fillRect(0, 0, w, h);

  if (variant === 'madrasah_portrait_navy_green_front' || variant === 'madrasah_portrait_navy_green_back') {
    const isBack = variant === 'madrasah_portrait_navy_green_back';
    if (!isBack) {
      ctx.fillStyle = 'rgba(227,237,247,0.6)';
      ctx.beginPath();
      ctx.moveTo(0, 470);
      ctx.lineTo(w, 310);
      ctx.lineTo(w, 410);
      ctx.lineTo(0, 570);
      ctx.closePath();
      ctx.fill();
      drawIslamicRosette2d(ctx, 28, 520, 104, '#B8CDE3', 0.44);
      drawIslamicRosette2d(ctx, w - 24, 496, 92, '#B8CDE3', 0.4);

      ctx.fillStyle = tertiary;
      ctx.beginPath();
      ctx.moveTo(0, 330);
      ctx.quadraticCurveTo(w * 0.12, 418, w * 0.36, 404);
      ctx.quadraticCurveTo(w * 0.68, 388, w, 290);
      ctx.lineTo(w, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, 314);
      ctx.quadraticCurveTo(w * 0.12, 404, w * 0.36, 392);
      ctx.quadraticCurveTo(w * 0.72, 376, w, 260);
      ctx.lineTo(w, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, 300);
      ctx.quadraticCurveTo(w * 0.14, 388, w * 0.38, 378);
      ctx.quadraticCurveTo(w * 0.74, 364, w, 248);
      ctx.lineTo(w, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, 288);
      ctx.quadraticCurveTo(w * 0.16, 376, w * 0.42, 368);
      ctx.quadraticCurveTo(w * 0.76, 354, w, 236);
      ctx.lineTo(w, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = tertiary;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(132, 0);
      ctx.lineTo(16, 130);
      ctx.lineTo(0, 110);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(0, 104);
      ctx.lineTo(128, 0);
      ctx.lineTo(148, 0);
      ctx.lineTo(0, 124);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(64, 0);
      ctx.lineTo(0, 68);
      ctx.closePath();
      ctx.fill();
      if (!style.hideBakedIcons) drawLocationPin2d(ctx, 88, 292, 24, '#FFFFFF', accent);

      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, h - 156);
      ctx.quadraticCurveTo(w * 0.24, h - 122, w * 0.56, h - 106);
      ctx.quadraticCurveTo(w * 0.84, h - 96, w, h - 134);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = tertiary;
      ctx.beginPath();
      ctx.moveTo(0, h - 132);
      ctx.quadraticCurveTo(w * 0.22, h - 98, w * 0.54, h - 86);
      ctx.quadraticCurveTo(w * 0.82, h - 76, w, h - 118);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(134, h);
      ctx.quadraticCurveTo(258, h - 118, w, h - 100);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(164, h);
      ctx.quadraticCurveTo(272, h - 102, w, h - 86);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, h - 92);
      ctx.quadraticCurveTo(108, h - 80, 152, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      if (!style.hideBakedIcons) drawOpenBookQuill2d(ctx, 34, h - 64, 1.08, '#FFFFFF');
      if (showSlot) drawLanyardSlot2d(ctx, w / 2, 22);
    } else {
      drawModernCampusBuilding2d(ctx, w * 0.28, 380, w * 0.74, 480, accent, tertiary, 0.58);
      const fadeBack = ctx.createLinearGradient(w * 0.26, 0, w, 0);
      fadeBack.addColorStop(0, surface);
      fadeBack.addColorStop(0.32, 'rgba(247,250,253,0.88)');
      fadeBack.addColorStop(1, 'rgba(247,250,253,0.34)');
      ctx.fillStyle = fadeBack;
      ctx.fillRect(w * 0.26, 370, w * 0.76, 500);
      drawIslamicRosette2d(ctx, 34, 692, 98, '#B8CDE3', 0.44);

      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, 66);
      ctx.quadraticCurveTo(w * 0.74, 118, w * 0.48, 102);
      ctx.quadraticCurveTo(w * 0.22, 84, 0, 132);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = tertiary;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, 48);
      ctx.quadraticCurveTo(w * 0.72, 104, w * 0.46, 92);
      ctx.quadraticCurveTo(w * 0.22, 78, 0, 108);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, 36);
      ctx.quadraticCurveTo(w * 0.68, 94, w * 0.44, 84);
      ctx.quadraticCurveTo(w * 0.2, 72, 0, 84);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = tertiary;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(136, 0);
      ctx.lineTo(56, 74);
      ctx.lineTo(0, 74);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(207,220,235,0.72)';
      ctx.lineWidth = 1.2;
      [274, 354, 434].forEach((ly) => {
        ctx.beginPath();
        ctx.moveTo(126, ly);
        ctx.lineTo(w - 56, ly);
        ctx.stroke();
      });

      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(0, h - 178);
      ctx.quadraticCurveTo(w * 0.34, h - 134, w * 0.68, h - 178);
      ctx.quadraticCurveTo(w * 0.86, h - 204, w, h - 224);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = tertiary;
      ctx.beginPath();
      ctx.moveTo(0, h - 160);
      ctx.quadraticCurveTo(w * 0.34, h - 118, w * 0.68, h - 164);
      ctx.quadraticCurveTo(w * 0.88, h - 190, w, h - 208);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, h - 136);
      ctx.quadraticCurveTo(w * 0.38, h - 106, w * 0.72, h - 148);
      ctx.quadraticCurveTo(w * 0.89, h - 170, w, h - 188);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      if (!style.hideBakedIcons) drawLocationPin2d(ctx, 82, h - 118, 42, '#FFFFFF', accent);
      if (showSlot) drawLanyardSlot2d(ctx, w / 2, 22);
    }
    ctx.restore();
    return true;
  }

  if (
    variant === 'madrasah_landscape_crimson_gold_front' ||
    variant === 'madrasah_landscape_crimson_gold_back'
  ) {
    const isBack = variant === 'madrasah_landscape_crimson_gold_back';
    const crimsonDeep = mixDarkHex(accent);
    const crimsonBright = tertiary || '#A31621';

    const crimsonGrad = ctx.createLinearGradient(0, 0, w, h * 0.28);
    crimsonGrad.addColorStop(0, crimsonDeep);
    crimsonGrad.addColorStop(0.28, accent);
    crimsonGrad.addColorStop(0.68, crimsonBright);
    crimsonGrad.addColorStop(1, crimsonDeep);

    const richGoldGrad = ctx.createLinearGradient(0, 0, w, h * 0.35);
    richGoldGrad.addColorStop(0, '#F6DF9A');
    richGoldGrad.addColorStop(0.28, secondary);
    richGoldGrad.addColorStop(0.56, '#FAEBB8');
    richGoldGrad.addColorStop(0.82, '#C4902F');
    richGoldGrad.addColorStop(1, '#9A6B19');

    ctx.fillStyle = surface;
    ctx.fillRect(0, 0, w, h);

    if (!isBack) {
      drawModernCampusBuilding2d(ctx, 522, 104, 500, 492, accent, '#3A7D32', 1);
      const fadeC = ctx.createLinearGradient(502, 0, 882, 0);
      fadeC.addColorStop(0, surface);
      fadeC.addColorStop(0.3, surface);
      fadeC.addColorStop(0.62, 'rgba(250,244,230,0.32)');
      fadeC.addColorStop(1, 'rgba(250,244,230,0)');
      ctx.fillStyle = fadeC;
      ctx.fillRect(502, 94, 380, 516);

      const topFade = ctx.createLinearGradient(0, 94, 0, 284);
      topFade.addColorStop(0, surface);
      topFade.addColorStop(0.28, 'rgba(250,244,230,0)');
      topFade.addColorStop(1, 'rgba(250,244,230,0)');
      ctx.fillStyle = topFade;
      ctx.fillRect(502, 94, 516, 190);

      // Left gold ribbon behind photo corner
      ctx.fillStyle = 'rgba(239,224,190,0.72)';
      ctx.beginPath();
      ctx.moveTo(0, 60);
      ctx.bezierCurveTo(90, 128, 176, 156, 260, 174);
      ctx.bezierCurveTo(148, 188, 62, 210, 0, 250);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = richGoldGrad;
      ctx.beginPath();
      ctx.moveTo(0, 88);
      ctx.bezierCurveTo(82, 142, 160, 158, 252, 162);
      ctx.bezierCurveTo(154, 176, 62, 178, 0, 198);
      ctx.closePath();
      ctx.fill();

      // Right header sweeping gold ribbons
      ctx.fillStyle = '#F2E2BD';
      ctx.beginPath();
      ctx.moveTo(650, 152);
      ctx.bezierCurveTo(760, 140, 868, 62, w, 22);
      ctx.lineTo(w, 96);
      ctx.bezierCurveTo(906, 142, 796, 174, 650, 164);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = richGoldGrad;
      ctx.beginPath();
      ctx.moveTo(664, 152);
      ctx.bezierCurveTo(774, 128, 882, 34, w, 12);
      ctx.lineTo(w, 68);
      ctx.bezierCurveTo(902, 126, 794, 166, 664, 160);
      ctx.closePath();
      ctx.fill();

      // Deep crimson header sweep + lattice overlay
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, 62);
      ctx.bezierCurveTo(w * 0.9, 134, 790, 166, 650, 156);
      ctx.bezierCurveTo(490, 144, 340, 164, 212, 166);
      ctx.bezierCurveTo(122, 168, 52, 150, 0, 118);
      ctx.closePath();
      ctx.fillStyle = crimsonGrad;
      ctx.fill();
      ctx.clip();
      ctx.globalAlpha = 0.52;
      drawIslamicLatticeOverlay2d(ctx, w, 180);
      ctx.restore();

      ctx.strokeStyle = 'rgba(246,223,154,0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 118);
      ctx.bezierCurveTo(52, 150, 122, 168, 212, 166);
      ctx.bezierCurveTo(282, 165, 368, 156, 466, 152);
      ctx.stroke();

      // Bottom-left fold & sweeping double gold ribbons
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, 476);
      ctx.bezierCurveTo(48, 504, 118, 522, 200, 538);
      ctx.lineTo(0, 562);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = richGoldGrad;
      ctx.beginPath();
      ctx.moveTo(366, 560);
      ctx.bezierCurveTo(522, 586, 650, 584, 796, 534);
      ctx.bezierCurveTo(884, 504, 954, 476, w, 448);
      ctx.lineTo(w, 556);
      ctx.bezierCurveTo(908, 588, 792, 630, 654, 628);
      ctx.bezierCurveTo(534, 626, 456, 592, 366, 560);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(249,235,192,0.75)';
      ctx.beginPath();
      ctx.moveTo(454, 584);
      ctx.bezierCurveTo(584, 606, 706, 594, 838, 544);
      ctx.bezierCurveTo(910, 516, 968, 494, w, 472);
      ctx.lineTo(w, 512);
      ctx.bezierCurveTo(920, 554, 816, 610, 682, 622);
      ctx.bezierCurveTo(572, 632, 502, 604, 454, 584);
      ctx.closePath();
      ctx.fill();

      // Main bottom crimson wave
      ctx.fillStyle = crimsonGrad;
      ctx.beginPath();
      ctx.moveTo(0, 518);
      ctx.bezierCurveTo(118, 552, 240, 538, 360, 558);
      ctx.bezierCurveTo(470, 578, 540, 618, 668, 622);
      ctx.bezierCurveTo(790, 626, 900, 574, w, 532);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#F4D078';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(360, 558);
      ctx.bezierCurveTo(482, 580, 560, 626, 688, 618);
      ctx.bezierCurveTo(804, 610, 910, 564, w, 522);
      ctx.stroke();
    } else {
      // Back side
      drawMosqueSilhouette2d(ctx, 185, 416, 1.32, '#D5BF97', 0.44);

      ctx.fillStyle = '#EFE0BE';
      ctx.beginPath();
      ctx.moveTo(0, 148);
      ctx.bezierCurveTo(98, 168, 224, 176, 392, 162);
      ctx.bezierCurveTo(560, 148, 718, 118, w, 78);
      ctx.lineTo(w, 122);
      ctx.bezierCurveTo(858, 148, 712, 160, 560, 164);
      ctx.bezierCurveTo(378, 168, 200, 182, 0, 168);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = richGoldGrad;
      ctx.beginPath();
      ctx.moveTo(596, 146);
      ctx.bezierCurveTo(728, 134, 838, 72, w, 64);
      ctx.lineTo(w, 118);
      ctx.bezierCurveTo(892, 118, 796, 144, 678, 158);
      ctx.bezierCurveTo(646, 162, 622, 156, 596, 146);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, 78);
      ctx.bezierCurveTo(910, 130, 810, 132, 680, 146);
      ctx.bezierCurveTo(510, 164, 350, 176, 178, 168);
      ctx.bezierCurveTo(94, 164, 38, 158, 0, 148);
      ctx.closePath();
      ctx.fillStyle = crimsonGrad;
      ctx.fill();
      ctx.clip();
      ctx.globalAlpha = 0.52;
      drawIslamicLatticeOverlay2d(ctx, w, 180);
      ctx.restore();

      ctx.fillStyle = richGoldGrad;
      ctx.beginPath();
      ctx.moveTo(0, 510);
      ctx.bezierCurveTo(86, 556, 200, 598, 348, 618);
      ctx.bezierCurveTo(460, 632, 566, 594, 682, 544);
      ctx.bezierCurveTo(790, 498, 902, 478, w, 494);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = crimsonGrad;
      ctx.beginPath();
      ctx.moveTo(0, 528);
      ctx.bezierCurveTo(92, 574, 212, 612, 368, 624);
      ctx.bezierCurveTo(482, 632, 586, 588, 700, 538);
      ctx.bezierCurveTo(804, 494, 908, 482, w, 508);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#F6DF9A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 522);
      ctx.bezierCurveTo(92, 570, 218, 612, 376, 624);
      ctx.bezierCurveTo(500, 632, 620, 578, 738, 532);
      ctx.bezierCurveTo(844, 492, 932, 486, w, 510);
      ctx.stroke();
    }
    ctx.restore();
    return true;
  }

  if (variant === 'madrasah_landscape_navy_green_front' || variant === 'madrasah_landscape_navy_green_back') {
    const isBack = variant === 'madrasah_landscape_navy_green_back';
    if (!isBack) {
      drawModernCampusBuilding2d(ctx, 476, 76, 542, 568, accent, tertiary, 1);
      const fadeLf = ctx.createLinearGradient(466, 0, 846, 0);
      fadeLf.addColorStop(0, surface);
      fadeLf.addColorStop(0.32, 'rgba(247,250,253,0.88)');
      fadeLf.addColorStop(0.68, 'rgba(247,250,253,0.24)');
      fadeLf.addColorStop(1, 'rgba(247,250,253,0)');
      ctx.fillStyle = fadeLf;
      ctx.fillRect(466, 72, 380, 572);
      drawIslamicRosette2d(ctx, 8, 410, 92, '#B8CDE3', 0.34);

      ctx.fillStyle = tertiary;
      ctx.beginPath();
      ctx.moveTo(0, 156);
      ctx.lineTo(122, 156);
      ctx.lineTo(0, 218);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, 68);
      ctx.quadraticCurveTo(w * 0.86, 182, 718, 182);
      ctx.lineTo(266, 182);
      ctx.quadraticCurveTo(194, 182, 134, 166);
      ctx.quadraticCurveTo(58, 148, 0, 162);
      ctx.closePath();
      ctx.fill();

      const drawPoly = (pts: Array<[number, number]>, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(pts[0]![0], pts[0]![1]);
        pts.slice(1).forEach(([px, py]) => ctx.lineTo(px, py));
        ctx.closePath();
        ctx.fill();
      };
      drawPoly([[824, 0], [894, 0], [780, 148], [712, 148]], tertiary);
      drawPoly([[894, 0], [936, 0], [822, 148], [780, 148]], '#FFFFFF');
      drawPoly([[944, 0], [1011, 0], [1011, 96], [878, 162]], accent);
      drawPoly([[952, 72], [1011, 48], [1011, 106], [912, 174], [872, 174]], secondary);
      drawPoly([[818, 128], [872, 128], [836, 178], [782, 178]], 'rgba(109,151,192,0.88)');

      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(202, 24);
      ctx.lineTo(202, 142);
      ctx.stroke();
      if (!style.hideBakedIcons) drawLocationPin2d(ctx, 222, 120, 24, '#FFFFFF', accent);

      drawPoly([[0, h - 86], [418, h - 86], [494, h], [0, h]], tertiary);
      drawPoly([[0, h - 86], [418, h - 86], [432, h - 74], [0, h - 74]], secondary);
      drawPoly([[418, h - 86], [434, h - 86], [510, h], [494, h]], '#FFFFFF');
      drawPoly([[436, h - 86], [454, h - 86], [530, h], [512, h]], tertiary);
      drawPoly([[454, h - 86], [466, h - 86], [542, h], [530, h]], '#FFFFFF');
      drawPoly([[466, h - 86], [498, h - 86], [574, h], [542, h]], accent);

      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(684, h - 26);
      ctx.quadraticCurveTo(802, h - 34, 928, h - 24);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(226,237,247,0.62)';
      ctx.beginPath();
      ctx.moveTo(410, h);
      ctx.lineTo(w, 128);
      ctx.lineTo(w, 248);
      ctx.lineTo(530, h);
      ctx.closePath();
      ctx.fill();
      drawIslamicRosette2d(ctx, 14, 406, 98, '#B8CDE3', 0.42);
      drawBookLeafWatermark2d(ctx, 820, 136, 1.18, '#B6CCE3');

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, 56);
      ctx.lineTo(620, 56);
      ctx.lineTo(560, 98);
      ctx.lineTo(0, 98);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = tertiary;
      ctx.beginPath();
      ctx.moveTo(712, 0);
      ctx.lineTo(956, 0);
      ctx.lineTo(896, 56);
      ctx.lineTo(654, 56);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(824, 0);
      ctx.lineTo(1011, 0);
      ctx.lineTo(1011, 56);
      ctx.lineTo(764, 56);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(56, 408);
      ctx.lineTo(492, 408);
      ctx.stroke();

      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(458, h);
      ctx.quadraticCurveTo(544, h - 134, 724, h - 136);
      ctx.quadraticCurveTo(906, h - 138, w, h - 246);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = tertiary;
      ctx.beginPath();
      ctx.moveTo(476, h);
      ctx.quadraticCurveTo(558, h - 114, 732, h - 114);
      ctx.quadraticCurveTo(912, h - 114, w, h - 220);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(498, h);
      ctx.quadraticCurveTo(574, h - 92, 744, h - 92);
      ctx.quadraticCurveTo(918, h - 92, w, h - 196);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      if (!style.hideBakedIcons) drawLocationPin2d(ctx, 614, h - 98, 42, '#FFFFFF', accent);
    }
    ctx.restore();
    return true;
  }

  if (variant === 'madrasah_portrait_crest_front' || variant === 'madrasah_portrait_crest_back') {
    const isBack = variant === 'madrasah_portrait_crest_back';
    const topEndY = isBack ? 310 : 345;

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(0, topEndY - 35);
    ctx.bezierCurveTo(w * 0.28, topEndY + 110, w * 0.65, topEndY + 120, w, topEndY - 95);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, topEndY - 58);
    ctx.bezierCurveTo(w * 0.28, topEndY + 86, w * 0.66, topEndY + 95, w, topEndY - 120);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.clip();
    drawIslamicLatticeOverlay2d(ctx, w, topEndY + 95);
    ctx.restore();

    drawMosqueSilhouette2d(ctx, w - 255, h - 238, 1, secondary, 0.22);

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(0, h - 180);
    ctx.bezierCurveTo(w * 0.34, h - 76, w * 0.72, h - 68, w, h - 195);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, h - 150);
    ctx.bezierCurveTo(w * 0.34, h - 54, w * 0.72, h - 46, w, h - 168);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    if (showSlot) drawLanyardSlot2d(ctx, w / 2, 22);
    ctx.restore();
    return true;
  }

  if (variant === 'madrasah_portrait_chevron_front' || variant === 'madrasah_portrait_chevron_back') {
    const isBack = variant === 'madrasah_portrait_chevron_back';
    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(0, 238);
    ctx.bezierCurveTo(w * 0.3, 324, w * 0.68, 296, w, 202);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 212);
    ctx.bezierCurveTo(w * 0.32, 290, w * 0.68, 266, w, 174);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.clip();
    drawIslamicLatticeOverlay2d(ctx, w, 290);
    ctx.restore();

    if (!isBack) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(216, 80);
      ctx.lineTo(216, 188);
      ctx.stroke();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(36, 548);
      ctx.lineTo(108, 548);
      ctx.moveTo(w - 108, 548);
      ctx.lineTo(w - 36, 548);
      ctx.moveTo(58, 812);
      ctx.lineTo(146, 812);
      ctx.moveTo(w - 146, 812);
      ctx.lineTo(w - 58, 812);
      ctx.stroke();
    }

    drawMosqueSilhouette2d(ctx, isBack ? w - 250 : 60, h - 240, 1.08, secondary, 0.25);

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(0, h - 134);
    ctx.bezierCurveTo(w * 0.34, h - 32, w * 0.72, h - 26, w, h - 92);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, h - 108);
    ctx.bezierCurveTo(w * 0.34, h - 16, w * 0.72, h - 10, w, h - 64);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    if (showSlot) drawLanyardSlot2d(ctx, w / 2, 22);
    ctx.restore();
    return true;
  }

  if (variant === 'madrasah_landscape_sweep_front' || variant === 'madrasah_landscape_sweep_back') {
    const isBack = variant === 'madrasah_landscape_sweep_back';
    if (isBack) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(w * 0.56, h);
      ctx.bezierCurveTo(w * 0.62, h * 0.58, w * 0.72, h * 0.32, w, h * 0.2);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.clip();
      drawCampusFacade2d(ctx, w * 0.55, h * 0.16, w * 0.46, h * 0.76, accent, secondary);
      ctx.restore();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.534, 188);
      ctx.lineTo(w * 0.534, h - 122);
      ctx.stroke();
    } else {
      drawMosqueSilhouette2d(ctx, w - 338, h - 304, 1.36, secondary, 0.22);
    }

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(0, 164);
    ctx.bezierCurveTo(w * 0.34, 166, w * 0.58, 138, w * 0.74, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(w * 0.62, 102);
    ctx.bezierCurveTo(w * 0.78, 145, w * 0.9, 152, w, 142);
    ctx.lineTo(w, 0);
    ctx.lineTo(w * 0.7, 0);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 148);
    ctx.bezierCurveTo(w * 0.34, 150, w * 0.56, 122, w * 0.71, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.clip();
    drawIslamicLatticeOverlay2d(ctx, w * 0.72, 160);
    ctx.restore();

    if (isBack) {
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(w * 0.39, h);
      ctx.bezierCurveTo(w * 0.54, h - 92, w * 0.76, h - 146, w, h - 94);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.42, h);
      ctx.bezierCurveTo(w * 0.56, h - 78, w * 0.77, h - 128, w, h - 76);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(0, h - 64, w, 64);
      ctx.fillStyle = goldGrad;
      ctx.fillRect(0, h - 66, w, 4);
    }

    ctx.restore();
    return true;
  }

  if (variant === 'madrasah_landscape_minimal_front' || variant === 'madrasah_landscape_minimal_back') {
    const isBack = variant === 'madrasah_landscape_minimal_back';
    drawMosqueSilhouette2d(ctx, isBack ? w * 0.44 : w * 0.56, h - 275, 1.2, secondary, 0.18);

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(w * 0.54, 112);
    ctx.bezierCurveTo(w * 0.72, 148, w * 0.86, 148, w, 140);
    ctx.lineTo(w, 0);
    ctx.lineTo(w * 0.64, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.635, 0);
    ctx.lineTo(w * 0.67, 0);
    ctx.lineTo(w * 0.57, 142);
    ctx.lineTo(w * 0.535, 142);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, 124);
    ctx.bezierCurveTo(w * 0.22, 146, w * 0.42, 148, w * 0.545, 140);
    ctx.lineTo(w * 0.64, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    if (!isBack) {
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(0, h - 76);
      ctx.lineTo(w * 0.41, h - 76);
      ctx.lineTo(w * 0.485, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, h - 76);
      ctx.lineTo(w * 0.375, h - 76);
      ctx.lineTo(w * 0.45, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(w * 0.46, h);
      ctx.lineTo(w * 0.55, h - 74);
      ctx.lineTo(w, h - 74);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.495, h);
      ctx.lineTo(w * 0.58, h - 74);
      ctx.lineTo(w, h - 74);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
    return true;
  }

  if (variant === 'madrasah_landscape_split_front' || variant === 'madrasah_landscape_split_back') {
    const isBack = variant === 'madrasah_landscape_split_back';
    if (!isBack) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(222, 0);
      ctx.lineTo(222, 142);
      ctx.bezierCurveTo(222, 174, 184, 182, 138, 184);
      ctx.bezierCurveTo(72, 186, 26, 200, 0, 226);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.clip();
      drawIslamicLatticeOverlay2d(ctx, 230, 230);
      ctx.restore();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(236, 24, 10, 94, 5);
      ctx.fill();

      drawMosqueSilhouette2d(ctx, w - 332, h - 328, 1.36, secondary, 0.25);

      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(0, 365);
      ctx.bezierCurveTo(28, 486, 86, 575, 165, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, 432);
      ctx.bezierCurveTo(26, 516, 74, 584, 134, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(w * 0.64, h);
      ctx.bezierCurveTo(w * 0.78, h - 54, w * 0.9, h - 102, w, h - 166);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.68, h);
      ctx.bezierCurveTo(w * 0.82, h - 42, w * 0.91, h - 84, w, h - 144);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(344, 0);
      ctx.bezierCurveTo(314, 146, 304, 316, 266, 410);
      ctx.bezierCurveTo(234, 486, 128, 494, 0, 482);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(332, 0);
      ctx.bezierCurveTo(304, 142, 294, 308, 256, 400);
      ctx.bezierCurveTo(224, 474, 122, 480, 0, 468);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.clip();
      drawIslamicLatticeOverlay2d(ctx, 340, 480);
      ctx.restore();

      // Open book icon
      ctx.save();
      ctx.translate(80, 296);
      ctx.strokeStyle = '#F5E29C';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(10, 38);
      ctx.bezierCurveTo(36, 28, 60, 32, 74, 46);
      ctx.bezierCurveTo(88, 32, 112, 28, 138, 38);
      ctx.lineTo(138, 104);
      ctx.bezierCurveTo(112, 94, 88, 98, 74, 112);
      ctx.bezierCurveTo(60, 98, 36, 94, 10, 104);
      ctx.closePath();
      ctx.moveTo(74, 46);
      ctx.lineTo(74, 112);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = secondary;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(696, 92);
      ctx.lineTo(696, 412);
      ctx.stroke();

      ctx.fillStyle = goldGrad;
      ctx.beginPath();
      ctx.moveTo(w * 0.45, h);
      ctx.bezierCurveTo(w * 0.51, h - 76, w * 0.59, h - 108, w * 0.72, h - 104);
      ctx.lineTo(w, h - 104);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(w * 0.47, h);
      ctx.bezierCurveTo(w * 0.53, h - 64, w * 0.6, h - 92, w * 0.72, h - 88);
      ctx.lineTo(w, h - 88);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return true;
  }

  // madrasah_landscape_spine_front / madrasah_landscape_spine_back
  const isBack = variant === 'madrasah_landscape_spine_back';
  if (!isBack) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(210, 0);
    ctx.lineTo(160, 176);
    ctx.bezierCurveTo(122, 162, 54, 176, 0, 242);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.65, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 122);
    ctx.lineTo(w * 0.72, 122);
    ctx.bezierCurveTo(w * 0.64, 122, w * 0.61, 74, w * 0.65, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(w * 0.675, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, 112);
    ctx.lineTo(w * 0.73, 112);
    ctx.bezierCurveTo(w * 0.66, 112, w * 0.645, 66, w * 0.675, 0);
    ctx.closePath();
    ctx.fill();

    drawMosqueSilhouette2d(ctx, w - 330, h - 315, 1.32, secondary, 0.28);

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(0, h - 134);
    ctx.bezierCurveTo(w * 0.28, h - 64, w * 0.66, h - 32, w, h - 146);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, h - 114);
    ctx.bezierCurveTo(w * 0.3, h - 46, w * 0.68, h - 14, w, h - 116);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w * 0.72, h - 64);
    ctx.bezierCurveTo(w * 0.64, h * 0.68, w * 0.68, h * 0.28, w * 0.88, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.clip();
    drawCampusFacade2d(ctx, w * 0.63, 54, w * 0.38, h - 96, accent, secondary);
    ctx.restore();

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.87, 0);
    ctx.bezierCurveTo(w * 0.8, 68, w * 0.72, 122, w * 0.62, 126);
    ctx.lineTo(62, 126);
    ctx.lineTo(82, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.85, 0);
    ctx.bezierCurveTo(w * 0.78, 64, w * 0.7, 114, w * 0.6, 118);
    ctx.lineTo(52, 118);
    ctx.lineTo(74, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.clip();
    drawIslamicLatticeOverlay2d(ctx, w * 0.86, h);
    ctx.restore();

    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.42, h);
    ctx.bezierCurveTo(w * 0.56, h - 76, w * 0.78, h - 134, w, h - 96);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(w * 0.45, h);
    ctx.bezierCurveTo(w * 0.58, h - 62, w * 0.79, h - 118, w, h - 80);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
  return true;
}

export function drawBarcode2d(
  ctx: CanvasRenderingContext2D,
  code: string,
  x: number,
  y: number,
  w: number,
  h: number,
  style: CardElementStyle
) {
  const showText = style.showBarcodeText !== false;
  const barH = showText ? Math.max(24, h - 26) : h;
  const { totalUnits, bars } = generateBarcodeBars(code);
  const scaleX = w / Math.max(1, totalUnits);
  ctx.save();
  ctx.fillStyle = style.color || '#0F172A';
  for (const bar of bars) {
    ctx.fillRect(x + bar.x * scaleX, y, Math.max(0.8, bar.width * scaleX), barH);
  }
  if (showText) {
    ctx.font = `600 ${style.fontSize ?? 16}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(code, x + w / 2, y + barH + 5);
  }
  ctx.restore();
}

function drawBadgeGlyph2d(
  ctx: CanvasRenderingContext2D,
  kind: BiodataIconKind,
  cx: number,
  cy: number,
  color: string,
  cutoutColor = '#062B54'
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 'user') {
    ctx.beginPath();
    ctx.arc(cx, cy - 3.2, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy + 5.2, 5.2, Math.PI, 0);
    ctx.fill();
  } else if (kind === 'pin') {
    ctx.beginPath();
    ctx.moveTo(cx, cy + 6);
    ctx.quadraticCurveTo(cx - 5, cy + 1, cx - 5, cy - 1.5);
    ctx.arc(cx, cy - 1.5, 5, Math.PI, 0);
    ctx.quadraticCurveTo(cx + 5, cy + 1, cx, cy + 6);
    ctx.fill();
    ctx.fillStyle = cutoutColor;
    ctx.beginPath();
    ctx.arc(cx, cy - 1.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'calendar') {
    ctx.strokeRect(cx - 5, cy - 3.5, 10, 8.5);
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 0.5);
    ctx.lineTo(cx + 5, cy - 0.5);
    ctx.moveTo(cx - 2.6, cy - 5.5);
    ctx.lineTo(cx - 2.6, cy - 2.5);
    ctx.moveTo(cx + 2.6, cy - 5.5);
    ctx.lineTo(cx + 2.6, cy - 2.5);
    ctx.stroke();
  } else if (kind === 'card') {
    ctx.strokeRect(cx - 5.5, cy - 3.8, 11, 7.6);
    ctx.fillRect(cx - 3.8, cy - 1.6, 2.8, 2.8);
    ctx.beginPath();
    ctx.moveTo(cx + 0.5, cy - 1.2);
    ctx.lineTo(cx + 3.8, cy - 1.2);
    ctx.moveTo(cx + 0.5, cy + 1.4);
    ctx.lineTo(cx + 3.4, cy + 1.4);
    ctx.stroke();
  } else if (kind === 'grad') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 4.8);
    ctx.lineTo(cx + 6.4, cy - 1.4);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 6.4, cy - 1.4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 3.6, cy + 0.8);
    ctx.lineTo(cx - 3.6, cy + 4.4);
    ctx.quadraticCurveTo(cx, cy + 6.2, cx + 3.6, cy + 4.4);
    ctx.lineTo(cx + 3.6, cy + 0.8);
    ctx.stroke();
  } else if (kind === 'home') {
    ctx.beginPath();
    ctx.moveTo(cx - 5.6, cy);
    ctx.lineTo(cx, cy - 5.2);
    ctx.lineTo(cx + 5.6, cy);
    ctx.stroke();
    ctx.strokeRect(cx - 3.8, cy, 7.6, 5.2);
  }
  ctx.restore();
}

export function drawBiodataList2d(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  style: CardElementStyle,
  recipient: CardRecipient,
  customization: CardCustomization,
  academicYear: string,
  palette: CardColorPalette
) {
  const variant = style.biodataVariant ?? 'full6';
  const rows = buildStructuredBiodataRows({
    variant,
    recipient,
    customization,
    academicYear,
    customFields: style.customBiodataFields,
  });
  const showIcons = style.showIcons !== false;
  const accent = style.accentColor || palette.primary;
  const ink = style.color || palette.ink || '#291515';
  const fontSize = style.fontSize ?? 19;
  const labelWidth = style.labelWidth ?? 155;
  const rowGap = style.rowGap ?? 10;
  const isPillCircle = variant !== 'compact3' && variant !== 'compact4';

  ctx.save();
  ctx.font = `600 ${fontSize}px "${style.fontFamily || 'Plus Jakarta Sans'}", sans-serif`;
  ctx.textBaseline = 'top';
  const iconColW = showIcons ? 36 : 0;
  const valX = x + iconColW + labelWidth + 20;
  const maxValW = Math.max(80, x + w - valX);
  let cursorY = y;

  for (const row of rows) {
    if (showIcons) {
      if (isPillCircle) {
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(x + 13, cursorY + 11, 13, 0, Math.PI * 2);
        ctx.fill();
        drawBadgeGlyph2d(ctx, row.icon, x + 13, cursorY + 11, '#FFFFFF', accent);
      } else {
        drawBadgeGlyph2d(ctx, row.icon, x + 12, cursorY + 11, ink, '#FFFFFF');
      }
    }
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.fillText(row.label, x + iconColW, cursorY);
    ctx.fillText(':', x + iconColW + labelWidth + 4, cursorY);

    // Simple wrap up to 2 lines if long
    const words = row.value.split(/\s+/);
    let line1 = '';
    let line2 = '';
    for (const word of words) {
      const cand = line1 ? `${line1} ${word}` : word;
      if (!line2 && ctx.measureText(cand).width <= maxValW) {
        line1 = cand;
      } else {
        line2 = line2 ? `${line2} ${word}` : word;
      }
    }
    ctx.fillText(line1, valX, cursorY);
    if (line2) {
      cursorY += fontSize * 1.24;
      ctx.fillText(line2, valX, cursorY);
    }
    cursorY += fontSize * 1.28 + rowGap;
  }
  ctx.restore();
}

export function drawRulesList2d(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  style: CardElementStyle,
  customization: CardCustomization,
  palette: CardColorPalette
) {
  const rules = customization.backRules.filter((r) => r.trim().length > 0).slice(0, 4);
  const showCircle = style.showIcons !== false;
  const accent = style.accentColor || palette.primary;
  const ink = style.color || palette.ink || '#291515';
  const fontSize = style.fontSize ?? 18;
  const rowGap = style.rowGap ?? 14;

  ctx.save();
  ctx.textBaseline = 'top';
  let cursorY = y;
  const textX = x + (showCircle ? 36 : 24);
  const maxTextW = Math.max(100, x + w - textX);

  rules.forEach((rule, idx) => {
    if (showCircle) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(x + 13, cursorY + 11, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${Math.max(11, fontSize - 4)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(idx + 1), x + 13, cursorY + 4);
    } else {
      ctx.fillStyle = ink;
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(`${idx + 1}.`, x, cursorY);
    }

    ctx.fillStyle = ink;
    ctx.font = `500 ${fontSize}px "${style.fontFamily || 'Plus Jakarta Sans'}", sans-serif`;
    ctx.textAlign = 'left';

    const words = rule.split(/\s+/);
    let line = '';
    for (const word of words) {
      const cand = line ? `${line} ${word}` : word;
      if (ctx.measureText(cand).width <= maxTextW) {
        line = cand;
      } else {
        ctx.fillText(line, textX, cursorY);
        cursorY += fontSize * 1.32;
        line = word;
      }
    }
    if (line) {
      ctx.fillText(line, textX, cursorY);
      cursorY += fontSize * 1.32;
    }
    cursorY += rowGap;
  });

  ctx.restore();
}

export function drawCardIcon2d(
  ctx: CanvasRenderingContext2D,
  name: CardIconName | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  color = '#FFFFFF',
  strokeWidth = 2.1,
  filled = false
) {
  const icon = name ?? 'star';
  const size = Math.min(w, h);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const s = size / 24;

  ctx.save();
  ctx.translate(cx - 12 * s, cy - 12 * s);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.2, strokeWidth);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const strokeOrFill = () => {
    if (filled) ctx.fill();
    ctx.stroke();
  };

  switch (icon) {
    case 'map-pin': {
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.bezierCurveTo(7.8, 2, 4.5, 5.3, 4.5, 9.5);
      ctx.bezierCurveTo(4.5, 14.8, 12, 22, 12, 22);
      ctx.bezierCurveTo(12, 22, 19.5, 14.8, 19.5, 9.5);
      ctx.bezierCurveTo(19.5, 5.3, 16.2, 2, 12, 2);
      ctx.closePath();
      strokeOrFill();
      if (!filled) {
        ctx.beginPath();
        ctx.arc(12, 9.5, 2.8, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(12, 9.5, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'book-open': {
      ctx.beginPath();
      ctx.moveTo(2, 6);
      ctx.quadraticCurveTo(7.5, 4, 12, 7.5);
      ctx.quadraticCurveTo(16.5, 4, 22, 6);
      ctx.lineTo(22, 18.5);
      ctx.quadraticCurveTo(16.5, 16.5, 12, 20);
      ctx.quadraticCurveTo(7.5, 16.5, 2, 18.5);
      ctx.closePath();
      strokeOrFill();
      ctx.beginPath();
      ctx.moveTo(12, 7.5);
      ctx.lineTo(12, 20);
      ctx.stroke();
      break;
    }
    case 'feather': {
      ctx.beginPath();
      ctx.moveTo(20.2, 3.8);
      ctx.quadraticCurveTo(13, 4.5, 8.5, 10.5);
      ctx.lineTo(5, 19);
      ctx.lineTo(13.5, 15.5);
      ctx.quadraticCurveTo(19.5, 11, 20.2, 3.8);
      ctx.closePath();
      strokeOrFill();
      ctx.beginPath();
      ctx.moveTo(3.5, 20.5);
      ctx.lineTo(15, 9);
      ctx.stroke();
      break;
    }
    case 'graduation-cap': {
      ctx.beginPath();
      ctx.moveTo(2, 9.5);
      ctx.lineTo(12, 4.5);
      ctx.lineTo(22, 9.5);
      ctx.lineTo(12, 14.5);
      ctx.closePath();
      strokeOrFill();
      ctx.beginPath();
      ctx.moveTo(6.5, 12);
      ctx.lineTo(6.5, 17);
      ctx.quadraticCurveTo(12, 20.2, 17.5, 17);
      ctx.lineTo(17.5, 12);
      ctx.stroke();
      break;
    }
    case 'shield-check': {
      ctx.beginPath();
      ctx.moveTo(12, 2.5);
      ctx.lineTo(20, 5.5);
      ctx.lineTo(20, 11.5);
      ctx.bezierCurveTo(20, 16.6, 16.4, 20.4, 12, 22);
      ctx.bezierCurveTo(7.6, 20.4, 4, 16.6, 4, 11.5);
      ctx.lineTo(4, 5.5);
      ctx.closePath();
      strokeOrFill();
      if (!filled) {
        ctx.beginPath();
        ctx.moveTo(8.5, 12);
        ctx.lineTo(11, 14.5);
        ctx.lineTo(15.5, 9.5);
        ctx.stroke();
      }
      break;
    }
    case 'award': {
      ctx.beginPath();
      ctx.arc(12, 9, 6, 0, Math.PI * 2);
      strokeOrFill();
      ctx.beginPath();
      ctx.moveTo(8.5, 14);
      ctx.lineTo(7, 22);
      ctx.lineTo(12, 19);
      ctx.lineTo(17, 22);
      ctx.lineTo(15.5, 14);
      ctx.stroke();
      break;
    }
    case 'phone': {
      ctx.beginPath();
      ctx.moveTo(6.5, 3.5);
      ctx.lineTo(9.5, 3.5);
      ctx.lineTo(11, 8.2);
      ctx.lineTo(8.8, 10.2);
      ctx.quadraticCurveTo(11, 13.8, 13.8, 15.2);
      ctx.lineTo(15.8, 13);
      ctx.lineTo(20.5, 14.5);
      ctx.lineTo(20.5, 17.5);
      ctx.quadraticCurveTo(19.5, 21, 15.5, 20.5);
      ctx.quadraticCurveTo(8, 19.2, 4.5, 12);
      ctx.quadraticCurveTo(2.8, 7.5, 6.5, 3.5);
      ctx.closePath();
      strokeOrFill();
      break;
    }
    case 'mail': {
      ctx.beginPath();
      ctx.roundRect(3, 5, 18, 14, 2);
      strokeOrFill();
      if (!filled) {
        ctx.beginPath();
        ctx.moveTo(3.5, 6);
        ctx.lineTo(12, 12.5);
        ctx.lineTo(20.5, 6);
        ctx.stroke();
      }
      break;
    }
    case 'globe': {
      ctx.beginPath();
      ctx.arc(12, 12, 9.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(12, 12, 4.2, 9.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(3, 12);
      ctx.lineTo(21, 12);
      ctx.stroke();
      break;
    }
    case 'calendar': {
      ctx.beginPath();
      ctx.roundRect(3.5, 5, 17, 15.5, 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(3.5, 10);
      ctx.lineTo(20.5, 10);
      ctx.moveTo(8, 3);
      ctx.lineTo(8, 6.5);
      ctx.moveTo(16, 3);
      ctx.lineTo(16, 6.5);
      ctx.stroke();
      break;
    }
    case 'home':
    case 'school': {
      ctx.beginPath();
      ctx.moveTo(3, 10.8);
      ctx.lineTo(12, 3.5);
      ctx.lineTo(21, 10.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(5.5, 10.2);
      ctx.lineTo(5.5, 20);
      ctx.lineTo(18.5, 20);
      ctx.lineTo(18.5, 10.2);
      ctx.closePath();
      strokeOrFill();
      break;
    }
    case 'user': {
      ctx.beginPath();
      ctx.arc(12, 8.2, 3.8, 0, Math.PI * 2);
      strokeOrFill();
      ctx.beginPath();
      ctx.arc(12, 21.5, 7, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      break;
    }
    case 'id-card': {
      ctx.beginPath();
      ctx.roundRect(2.5, 5, 19, 14, 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, 11.2, 2, 0, Math.PI * 2);
      ctx.moveTo(13, 10);
      ctx.lineTo(18.5, 10);
      ctx.moveTo(13, 13.5);
      ctx.lineTo(17.5, 13.5);
      ctx.stroke();
      break;
    }
    case 'heart': {
      ctx.beginPath();
      ctx.moveTo(12, 20.5);
      ctx.bezierCurveTo(5, 15.5, 2.5, 11.2, 2.5, 8);
      ctx.bezierCurveTo(2.5, 5, 4.8, 3, 7.6, 3);
      ctx.bezierCurveTo(9.6, 3, 11.2, 4, 12, 5.5);
      ctx.bezierCurveTo(12.8, 4, 14.4, 3, 16.4, 3);
      ctx.bezierCurveTo(19.2, 3, 21.5, 5, 21.5, 8);
      ctx.bezierCurveTo(21.5, 11.2, 19, 15.5, 12, 20.5);
      ctx.closePath();
      strokeOrFill();
      break;
    }
    case 'check-circle': {
      ctx.beginPath();
      ctx.arc(12, 12, 9.2, 0, Math.PI * 2);
      strokeOrFill();
      if (!filled) {
        ctx.beginPath();
        ctx.moveTo(8, 12.2);
        ctx.lineTo(10.8, 15);
        ctx.lineTo(16.2, 9.2);
        ctx.stroke();
      }
      break;
    }
    case 'compass': {
      ctx.beginPath();
      ctx.arc(12, 12, 9.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(16, 8);
      ctx.lineTo(13.5, 13.5);
      ctx.lineTo(8, 16);
      ctx.lineTo(10.5, 10.5);
      ctx.closePath();
      strokeOrFill();
      break;
    }
    case 'flag': {
      ctx.beginPath();
      ctx.moveTo(5, 21);
      ctx.lineTo(5, 4);
      ctx.lineTo(19, 4);
      ctx.lineTo(16, 9);
      ctx.lineTo(19, 14);
      ctx.lineTo(5, 14);
      ctx.stroke();
      break;
    }
    case 'bookmark': {
      ctx.beginPath();
      ctx.moveTo(6, 3.5);
      ctx.lineTo(18, 3.5);
      ctx.lineTo(18, 20.5);
      ctx.lineTo(12, 16.5);
      ctx.lineTo(6, 20.5);
      ctx.closePath();
      strokeOrFill();
      break;
    }
    case 'clock': {
      ctx.beginPath();
      ctx.arc(12, 12, 9.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 7);
      ctx.lineTo(12, 12.2);
      ctx.lineTo(16, 14.5);
      ctx.stroke();
      break;
    }
    case 'info': {
      ctx.beginPath();
      ctx.arc(12, 12, 9.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 11);
      ctx.lineTo(12, 16.5);
      ctx.moveTo(12, 7.8);
      ctx.lineTo(12, 8);
      ctx.stroke();
      break;
    }
    case 'qr-code': {
      ctx.strokeRect(3.5, 3.5, 6.5, 6.5);
      ctx.strokeRect(14, 3.5, 6.5, 6.5);
      ctx.strokeRect(3.5, 14, 6.5, 6.5);
      ctx.fillRect(14, 14, 3, 3);
      ctx.fillRect(18, 18, 2.5, 2.5);
      ctx.fillRect(18, 14, 2.5, 2.5);
      ctx.fillRect(14, 18, 2.5, 2.5);
      break;
    }
    case 'sparkles': {
      const spark = (sx: number, sy: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.quadraticCurveTo(sx + r * 0.25, sy - r * 0.25, sx + r, sy);
        ctx.quadraticCurveTo(sx + r * 0.25, sy + r * 0.25, sx, sy + r);
        ctx.quadraticCurveTo(sx - r * 0.25, sy + r * 0.25, sx - r, sy);
        ctx.quadraticCurveTo(sx - r * 0.25, sy - r * 0.25, sx, sy - r);
        ctx.closePath();
        strokeOrFill();
      };
      spark(11, 12, 7.5);
      spark(19, 5.5, 2.8);
      break;
    }
    case 'star':
    default: {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 9.5 : 4.2;
        const px = 12 + Math.cos(ang) * r;
        const py = 12 + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      strokeOrFill();
      break;
    }
  }

  ctx.restore();
}

