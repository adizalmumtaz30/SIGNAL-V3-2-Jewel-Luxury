import type {
  CardColorPalette,
  CardCustomization,
  CardElementStyle,
  CardRecipient,
} from '../domain/cards/types';
import {
  buildStructuredBiodataRows,
  generateBarcodeBars,
  type BiodataIconKind,
} from './cardBarcode';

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
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  if (kind === 'user') {
    ctx.beginPath();
    ctx.arc(cx, cy - 3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy + 5, 5.5, Math.PI, 0);
    ctx.fill();
  } else if (kind === 'pin') {
    ctx.beginPath();
    ctx.arc(cx, cy - 1.5, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillRect(cx - 4, cy - 4, 8, 8);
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
        drawBadgeGlyph2d(ctx, row.icon, x + 13, cursorY + 11, '#FFFFFF');
      } else {
        drawBadgeGlyph2d(ctx, row.icon, x + 12, cursorY + 11, ink);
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
