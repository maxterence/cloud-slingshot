import { SKINS } from './constants';
import type { HeroMood, SkinId } from './types';

const OUTLINE = '#6D5240';
const EYE = '#4E3829';

export interface DrawHeroOptions {
  skin: SkinId;
  x: number;
  y: number;
  radius: number;
  squashX?: number;
  squashY?: number;
  angle?: number;
  mood?: HeroMood;
  isBlinking?: boolean;
  locked?: boolean;
  anchorBottom?: boolean;
}

function drawRoundedTri(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.95);
  ctx.quadraticCurveTo(size * 0.25, -size * 0.9, size * 0.78, size * 0.42);
  ctx.quadraticCurveTo(size * 0.85, size * 0.72, 0, size * 0.58);
  ctx.quadraticCurveTo(-size * 0.85, size * 0.72, -size * 0.78, size * 0.42);
  ctx.quadraticCurveTo(-size * 0.25, -size * 0.9, 0, -size * 0.95);
  ctx.closePath();
  ctx.restore();
}

function drawRoundEar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  outer: string,
  inner: string,
  sw: number,
): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = outer;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = sw;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y + r * 0.08, r * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = inner;
  ctx.fill();
}

function drawMiniHeart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#FF809E';
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s, -s * 0.25, -s * 0.55, -s * 1.05, 0, -s * 0.35);
  ctx.bezierCurveTo(s * 0.55, -s * 1.05, s, -s * 0.25, 0, s * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWMouth(
  ctx: CanvasRenderingContext2D,
  mouthY: number,
  r: number,
): void {
  const mw = r * 0.1;
  ctx.beginPath();
  ctx.arc(-mw * 0.95, mouthY - mw * 0.2, mw * 0.95, 0.15 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mw * 0.95, mouthY - mw * 0.2, mw * 0.95, 0.1 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
}

export function drawMochiHero(
  ctx: CanvasRenderingContext2D,
  opts: DrawHeroOptions,
): void {
  const def = SKINS.find((s) => s.id === opts.skin) ?? SKINS[0];
  const r = opts.radius;
  const sw = Math.max(1.5, Math.min(3.2, r * 0.095));
  const mood = opts.mood ?? 'idle';

  ctx.save();
  if (opts.anchorBottom) {
    // Pivot squash & stretch from the hero's bottom touching the cloud cushion
    ctx.translate(opts.x, opts.y + r);
    ctx.rotate(opts.angle ?? 0);
    ctx.scale(opts.squashX ?? 1, opts.squashY ?? 1);
    ctx.translate(0, -r);
  } else {
    ctx.translate(opts.x, opts.y);
    ctx.rotate(opts.angle ?? 0);
    ctx.scale(opts.squashX ?? 1, opts.squashY ?? 1);
  }

  if (opts.locked) {
    ctx.fillStyle = '#DFD5CA';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#C2B4A5';
    ctx.lineWidth = sw;
    ctx.stroke();
    ctx.fillStyle = '#9D8C7A';
    ctx.font = `700 ${Math.round(r * 0.95)}px "Fredoka", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
    return;
  }

  // === EARS ===
  switch (def.id) {
    case 'cat':
      for (const side of [-1, 1] as const) {
        ctx.fillStyle = def.baseColor;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = sw;
        drawRoundedTri(ctx, side * r * 0.58, -r * 0.68, r * 0.44, side * 0.46);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFD1D9';
        drawRoundedTri(ctx, side * r * 0.56, -r * 0.64, r * 0.22, side * 0.46);
        ctx.fill();
      }
      break;
    case 'bunny':
      for (const side of [-1, 1] as const) {
        ctx.save();
        ctx.translate(side * r * 0.4, -r * 0.85);
        ctx.rotate(side * 0.24);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.1, r * 0.26, r * 0.56, 0, 0, Math.PI * 2);
        ctx.fillStyle = def.baseColor;
        ctx.fill();
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = sw;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.08, r * 0.13, r * 0.35, 0, 0, Math.PI * 2);
        ctx.fillStyle = def.accentColor;
        ctx.fill();
        ctx.restore();
      }
      break;
    case 'capybara':
      drawRoundEar(ctx, -r * 0.62, -r * 0.62, r * 0.23, '#9E7354', '#C9A286', sw);
      drawRoundEar(ctx, r * 0.62, -r * 0.62, r * 0.23, '#9E7354', '#C9A286', sw);
      break;
    case 'shiba':
      for (const side of [-1, 1] as const) {
        ctx.fillStyle = def.baseColor;
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = sw;
        drawRoundedTri(ctx, side * r * 0.62, -r * 0.66, r * 0.45, side * 0.5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFF2DF';
        drawRoundedTri(ctx, side * r * 0.59, -r * 0.62, r * 0.24, side * 0.5);
        ctx.fill();
      }
      break;
  }

  // === BODY ===
  const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.12, 0, 0, r * 1.08);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.28, def.baseColor);
  grad.addColorStop(1, def.baseColor);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Glossy pill highlight
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.42, r * 0.25, r * 0.12, -0.58, 0, Math.PI * 2);
  ctx.fill();

  // Outline
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = sw;
  ctx.stroke();

  // === SKIN MARKINGS ===
  if (def.id === 'cat') {
    ctx.fillStyle = def.accentColor;
    for (const sx of [-0.22, 0, 0.22]) {
      ctx.beginPath();
      ctx.ellipse(sx * r, -r * (sx === 0 ? 0.66 : 0.6), r * 0.06, r * (sx === 0 ? 0.16 : 0.12), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.id === 'shiba') {
    ctx.fillStyle = '#FFF5E4';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.28, r * 0.56, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, -r * 0.3, r * 0.12, r * 0.075, -0.25, 0, Math.PI * 2);
    ctx.ellipse(r * 0.3, -r * 0.3, r * 0.12, r * 0.075, 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.id === 'capybara') {
    ctx.fillStyle = '#9C6D4D';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.22, r * 0.4, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tiny tangerine on head
    const ty = -r * 0.96;
    const tr = r * 0.25;
    ctx.fillStyle = '#FF9429';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = Math.max(1.2, sw * 0.72);
    ctx.beginPath();
    ctx.ellipse(0, ty, tr * 1.15, tr * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6DC36D';
    ctx.beginPath();
    ctx.ellipse(tr * 0.42, ty - tr * 0.9, tr * 0.46, tr * 0.2, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // === CHEEKS ===
  const eyeY = def.id === 'capybara' ? -r * 0.12 : -r * 0.06;
  const eyeSp = r * 0.34;
  ctx.save();
  ctx.fillStyle = def.cheekColor;
  ctx.globalAlpha = mood === 'happy' || mood === 'charging' ? 0.85 : 0.58;
  ctx.beginPath();
  ctx.ellipse(-eyeSp - r * 0.14, eyeY + r * 0.19, r * 0.15, r * 0.088, 0, 0, Math.PI * 2);
  ctx.ellipse(eyeSp + r * 0.14, eyeY + r * 0.19, r * 0.15, r * 0.088, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // === EYES ===
  ctx.strokeStyle = EYE;
  ctx.lineWidth = Math.max(1.5, sw * 0.85);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const er = Math.max(2.3, r * 0.1);

  for (const side of [-1, 1] as const) {
    const ex = side * eyeSp;
    if (mood === 'happy') {
      ctx.beginPath();
      ctx.arc(ex, eyeY + er * 0.45, er * 1.1, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (mood === 'charging') {
      ctx.beginPath();
      if (side === -1) {
        ctx.moveTo(ex - er * 0.85, eyeY - er * 0.65);
        ctx.lineTo(ex + er * 0.65, eyeY);
        ctx.lineTo(ex - er * 0.85, eyeY + er * 0.65);
      } else {
        ctx.moveTo(ex + er * 0.85, eyeY - er * 0.65);
        ctx.lineTo(ex - er * 0.65, eyeY);
        ctx.lineTo(ex + er * 0.85, eyeY + er * 0.65);
      }
      ctx.stroke();
    } else if (mood === 'falling') {
      ctx.beginPath();
      ctx.arc(ex, eyeY, er * 1.05, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = EYE;
      ctx.beginPath();
      ctx.arc(ex, eyeY, er * 0.36, 0, Math.PI * 2);
      ctx.fill();
    } else if (opts.isBlinking) {
      ctx.beginPath();
      ctx.moveTo(ex - er * 1.05, eyeY);
      ctx.quadraticCurveTo(ex, eyeY + er * 0.65, ex + er * 1.05, eyeY);
      ctx.stroke();
    } else if (def.id === 'capybara' && mood === 'idle') {
      ctx.beginPath();
      ctx.moveTo(ex - er * 1.2, eyeY);
      ctx.lineTo(ex + er * 1.2, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = EYE;
      ctx.beginPath();
      ctx.arc(ex, eyeY, er * (mood === 'flying' ? 1.12 : 1), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - er * 0.32, eyeY - er * 0.32, er * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // === MOUTH ===
  const mouthY = def.id === 'capybara' ? r * 0.28 : r * 0.17;
  if (mood === 'flying' || mood === 'falling') {
    ctx.fillStyle = '#F28B99';
    ctx.beginPath();
    ctx.ellipse(0, mouthY, r * 0.1, r * (mood === 'falling' ? 0.14 : 0.11), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'happy') {
    ctx.fillStyle = '#F28B99';
    ctx.beginPath();
    ctx.arc(0, mouthY - r * 0.04, r * 0.12, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'charging') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, mouthY);
    ctx.lineTo(r * 0.1, mouthY);
    ctx.stroke();
  } else {
    drawWMouth(ctx, mouthY, r);
  }

  // Nose dot for cat/bunny/shiba
  if (def.id !== 'capybara') {
    ctx.fillStyle = def.id === 'shiba' ? EYE : '#F28B99';
    ctx.beginPath();
    ctx.ellipse(0, mouthY - r * 0.11, r * 0.08, r * 0.056, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (mood === 'happy') {
    drawMiniHeart(ctx, r * 0.65, -r * 0.68, Math.max(5, r * 0.24));
  }

  ctx.restore();
}

export function drawHeroPreview(
  canvas: HTMLCanvasElement,
  skin: SkinId,
  locked = false,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(36, rect.width || canvas.width || 48);
  const h = Math.max(36, rect.height || canvas.height || 48);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  drawMochiHero(ctx, {
    skin,
    x: w / 2,
    y: h * 0.58,
    radius: Math.min(w, h) * 0.3,
    locked,
  });
}
