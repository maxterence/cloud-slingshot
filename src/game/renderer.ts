import {
  CLOUDS_PER_SKY_PHASE,
  PHYSICS,
  SKY_PHASES,
  VIEWPORT,
} from './constants';
import { drawMochiHero } from './drawHero';
import type { CloudSlingshotEngine } from './engine';
import type { CloudIsland, FloatingStar, MushroomBumper, Particle } from './types';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function drawSkyBackground(
  ctx: CanvasRenderingContext2D,
  cloudCount: number,
  timeMs: number,
  cameraX: number,
): void {
  const { width, height } = VIEWPORT;
  const total = SKY_PHASES.length;
  const phaseFloat = (cloudCount / CLOUDS_PER_SKY_PHASE) % total;
  const idxA = Math.floor(phaseFloat);
  const idxB = (idxA + 1) % total;
  const blend = phaseFloat - idxA;

  const pA = SKY_PHASES[idxA];
  const pB = SKY_PHASES[idxB];
  const topColor = lerpColor(pA.top, pB.top, blend);
  const bottomColor = lerpColor(pA.bottom, pB.bottom, blend);

  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Twinkling stars & crescent moon during Lavender Starlight phase
  const starWeight =
    (pA.isStarry ? 1 - blend : 0) + (pB.isStarry ? blend : 0);
  if (starWeight > 0.05) {
    ctx.save();
    ctx.globalAlpha = starWeight * 0.9;
    // Crescent moon
    ctx.fillStyle = '#FFF6CF';
    ctx.beginPath();
    ctx.arc(width - 62, 118, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = topColor;
    ctx.beginPath();
    ctx.arc(width - 52, 111, 19, 0, Math.PI * 2);
    ctx.fill();

    // Soft twinkling stars
    const stars = [
      [38, 120, 2.2], [95, 92, 1.8], [154, 142, 2.6],
      [212, 86, 1.9], [280, 178, 2.1], [62, 210, 1.6],
      [325, 240, 2.0], [185, 255, 1.5], [120, 310, 1.8],
    ];
    stars.forEach(([sx, sy, sr], i) => {
      const twinkle = 0.45 + 0.55 * Math.sin(timeMs * 0.003 + i * 1.9);
      ctx.globalAlpha = starWeight * twinkle;
      ctx.fillStyle = '#FFF9DC';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  // Soft dreamy pastel sun glow (smoothly fades out as stars fade in)
  if (starWeight < 0.98) {
    ctx.save();
    ctx.globalAlpha = 0.36 * (1 - starWeight);
    const sunGrad = ctx.createRadialGradient(width - 70, 128, 6, width - 70, 128, 72);
    sunGrad.addColorStop(0, '#FFFFFF');
    sunGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(width - 70, 128, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Slow parallax distant cloud silhouettes (single clean union path, no double-opacity seam)
  ctx.save();
  ctx.fillStyle = `rgba(255, 255, 255, ${(0.46 - starWeight * 0.18).toFixed(2)})`;
  const bgClouds = [
    { baseX: 70, y: 185, s: 1.0 },
    { baseX: 255, y: 145, s: 0.78 },
    { baseX: 165, y: 315, s: 0.65 },
    { baseX: 330, y: 385, s: 0.9 },
    { baseX: 35, y: 505, s: 0.85 },
  ];
  for (const bc of bgClouds) {
    const wrappedX = (((bc.baseX - cameraX * 0.12) % (width + 140)) + (width + 140)) % (width + 140) - 70;
    ctx.save();
    ctx.translate(wrappedX, bc.y);
    ctx.scale(bc.s, bc.s);
    ctx.beginPath();
    ctx.moveTo(-36, 18);
    ctx.quadraticCurveTo(-48, 18, -44, 4);
    ctx.quadraticCurveTo(-38, -8, -22, -6);
    ctx.quadraticCurveTo(-14, -26, 4, -22);
    ctx.quadraticCurveTo(22, -20, 22, -2);
    ctx.quadraticCurveTo(38, -4, 40, 8);
    ctx.quadraticCurveTo(42, 18, 28, 18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawWindRibbons(
  ctx: CanvasRenderingContext2D,
  windAccel: number,
  timeMs: number,
): void {
  if (Math.abs(windAccel) < 5) return;
  const dir = Math.sign(windAccel);
  const strength = Math.min(1, Math.abs(windAccel) / PHYSICS.maxWindAccel);
  const speed = 0.08 + strength * 0.16;

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i += 1) {
    const rowY = 120 + i * 74;
    const rawX = (timeMs * speed * dir + i * 117) % (VIEWPORT.width + 120);
    const x = rawX < -60 ? rawX + VIEWPORT.width + 120 : rawX - 60;
    const len = 34 + (i % 3) * 14;
    ctx.globalAlpha = 0.25 + strength * 0.35;
    ctx.beginPath();
    ctx.moveTo(x, rowY);
    ctx.bezierCurveTo(x + len * 0.35 * dir, rowY - 5, x + len * 0.7 * dir, rowY + 5, x + len * dir, rowY);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCloudIsland(
  ctx: CanvasRenderingContext2D,
  cloud: CloudIsland,
  isTarget: boolean,
  timeMs: number,
): void {
  const { x, y, halfWidth, kind } = cloud;
  const isIce = kind === 'ice';
  const topFill = isIce ? '#F2FBFF' : '#FFFFFF';
  const shadeFill = isIce ? '#BEE6F7' : '#EFE5DC';
  const outline = isIce ? '#6DA2BD' : '#B9A493';

  ctx.save();
  ctx.translate(x, y + cloud.bounceY);

  // Soft floating shadow underneath
  ctx.fillStyle = 'rgba(130, 110, 100, 0.12)';
  ctx.beginPath();
  ctx.ellipse(0, 38, halfWidth * 0.85, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute drifting wing ribbons for drifting clouds
  if (kind === 'drifting') {
    const flap = Math.sin(timeMs * 0.008) * 3;
    ctx.fillStyle = '#FFE3A8';
    ctx.strokeStyle = '#C99B5E';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-10, 26);
    ctx.lineTo(0, 36 + flap * 0.5);
    ctx.lineTo(10, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Main cloud puff silhouette
  const drawPuffShape = () => {
    ctx.beginPath();
    ctx.roundRect(-halfWidth, -2, halfWidth * 2, 26, 13);
    ctx.arc(-halfWidth * 0.62, 16, 18, 0, Math.PI * 2);
    ctx.arc(0, 19, 22, 0, Math.PI * 2);
    ctx.arc(halfWidth * 0.62, 16, 18, 0, Math.PI * 2);
  };

  // Soft lower belly shadow
  ctx.fillStyle = shadeFill;
  drawPuffShape();
  ctx.fill();

  // Crisp upper cushion body
  ctx.save();
  ctx.translate(0, -3);
  ctx.fillStyle = topFill;
  ctx.beginPath();
  ctx.roundRect(-halfWidth, 0, halfWidth * 2, 20, 10);
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();

  // Cozy top highlight streak
  ctx.fillStyle = isIce ? 'rgba(255,255,255,0.9)' : 'rgba(255, 250, 240, 0.8)';
  ctx.beginPath();
  ctx.roundRect(-halfWidth * 0.78, -1, halfWidth * 1.56, 5, 3);
  ctx.fill();

  // Crisp vector snowflake accent for ice clouds
  if (isIce) {
    ctx.strokeStyle = '#6DA2BD';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const a = (Math.PI * i) / 3;
      const sx = Math.cos(a) * 4.2;
      const sy = Math.sin(a) * 4.2;
      ctx.moveTo(-sx, 8 - sy);
      ctx.lineTo(sx, 8 + sy);
    }
    ctx.stroke();
    ctx.fillStyle = '#89C8E4';
    for (const dx of [-halfWidth * 0.52, halfWidth * 0.52]) {
      ctx.beginPath();
      ctx.arc(dx, 8, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cozy Center Nest Zone on target cloud for Perfect!
  if (isTarget) {
    const nw = PHYSICS.nestHalfWidth;
    const pulse = 0.75 + 0.25 * Math.sin(timeMs * 0.006);
    ctx.save();
    ctx.fillStyle = isIce ? '#D9F5FF' : '#FFE4B8';
    ctx.strokeStyle = isIce ? '#77B9D9' : '#E0A45A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-nw, -5, nw * 2, 7, 4);
    ctx.fill();
    ctx.stroke();

    // Subtle tiny twinkle diamond above nest
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#FFB84D';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(3.5, -12);
    ctx.lineTo(0, -8);
    ctx.lineTo(-3.5, -12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawMushroom(
  ctx: CanvasRenderingContext2D,
  m: MushroomBumper,
  timeMs: number,
): void {
  const wobble = m.wobbleSec > 0 ? Math.sin(timeMs * 0.05) * (m.wobbleSec / PHYSICS.mushroomWobbleSec) * 0.25 : 0;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.scale(1 + wobble, 1 - wobble);

  // Tiny cloud puff base
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.ellipse(0, m.radius * 0.85, m.radius * 1.15, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stalk
  ctx.fillStyle = '#FFF4E2';
  ctx.strokeStyle = '#6D5240';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-7, 2, 14, 15, 5);
  ctx.fill();
  ctx.stroke();

  // Spotted pink mushroom cap
  ctx.fillStyle = '#FF8FA8';
  ctx.beginPath();
  ctx.arc(0, 4, m.radius, Math.PI, 0);
  ctx.quadraticCurveTo(m.radius, 10, 0, 10);
  ctx.quadraticCurveTo(-m.radius, 10, -m.radius, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cream polka dots
  ctx.fillStyle = '#FFF7F0';
  ctx.beginPath();
  ctx.arc(-8, -5, 3.6, 0, Math.PI * 2);
  ctx.arc(7, -3, 3.1, 0, Math.PI * 2);
  ctx.arc(0, -10, 2.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawFloatingStar(
  ctx: CanvasRenderingContext2D,
  star: FloatingStar,
  timeMs: number,
): void {
  if (star.collected) return;
  const bob = Math.sin(timeMs * 0.0045 + star.phase) * 5;
  const rot = Math.sin(timeMs * 0.0025 + star.phase) * 0.16;

  ctx.save();
  ctx.translate(star.x, star.y + bob);
  ctx.rotate(rot);

  // Soft golden aura
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, star.radius * 1.9);
  glow.addColorStop(0, 'rgba(255, 224, 102, 0.55)');
  glow.addColorStop(1, 'rgba(255, 224, 102, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, star.radius * 1.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? star.radius : star.radius * 0.48;
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#FFE066';
  ctx.fill();
  ctx.strokeStyle = '#C98A28';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle): void {
  const alpha = Math.max(0, 1 - p.lifeSec / p.maxLifeSec);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.fillStyle = p.color;

  if (p.kind === 'puff' || p.kind === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, p.size * (p.kind === 'puff' ? 0.8 + (1 - alpha) * 0.6 : 1), 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? p.size * 1.2 : p.size * 0.5;
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (p.kind === 'heart') {
    const s = p.size * 1.1;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(-s, -s * 0.25, -s * 0.55, -s * 1.05, 0, -s * 0.35);
    ctx.bezierCurveTo(s * 0.55, -s * 1.05, s, -s * 0.25, 0, s * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function renderSlingshotFrame(
  ctx: CanvasRenderingContext2D,
  engine: CloudSlingshotEngine,
  view: { dpr: number; timeMs: number },
): void {
  const { width, height } = VIEWPORT;
  const dpr = Math.max(1, Math.min(3, view.dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const hud = engine.getHudSnapshot();
  const cam = engine.getCamera();
  const stage = engine.getStage();
  const retiring = engine.getRetiringCloud();
  const hero = engine.getHero();
  const aim = engine.getAimPull();

  // === SKY BACKDROP ===
  drawSkyBackground(ctx, hud.cloudCount, view.timeMs, cam.x);
  drawWindRibbons(ctx, stage.windAccel, view.timeMs);

  // === WORLD LAYER ===
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // Retiring cloud drifting away during glide
  if (retiring) {
    drawCloudIsland(ctx, retiring, false, view.timeMs);
  }

  // Current & Target clouds
  drawCloudIsland(ctx, stage.currentCloud, false, view.timeMs);
  drawCloudIsland(ctx, stage.targetCloud, true, view.timeMs);

  if (stage.mushroom) {
    drawMushroom(ctx, stage.mushroom, view.timeMs);
  }
  if (stage.star) {
    drawFloatingStar(ctx, stage.star, view.timeMs);
  }

  // Pastel rainbow flight trail
  for (const tp of engine.getTrail()) {
    const a = 1 - tp.lifeSec / tp.maxLifeSec;
    ctx.save();
    ctx.globalAlpha = a * 0.65;
    ctx.fillStyle = tp.color;
    ctx.beginPath();
    ctx.arc(tp.x, tp.y, 4 + a * 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Elastic pull-back sling indicator + exact preview dots
  if (aim.isAiming && aim.canLaunch && hud.phase === 'aiming') {
    const dots = engine.getPreviewDots();
    const pullEndX = hero.x - aim.pull.x * 0.56;
    const pullEndY = hero.y - aim.pull.y * 0.56;

    // Dual warm pastel elastic bands anchored around the cloud center
    ctx.save();
    ctx.strokeStyle = 'rgba(242, 142, 89, 0.85)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hero.x - 14, hero.y + 8);
    ctx.lineTo(pullEndX, pullEndY);
    ctx.moveTo(hero.x + 14, hero.y + 8);
    ctx.lineTo(pullEndX, pullEndY);
    ctx.stroke();

    ctx.fillStyle = '#FF9C6B';
    ctx.strokeStyle = '#6D5240';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pullEndX, pullEndY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    dots.forEach((dot, i) => {
      const ratio = 1 - i / dots.length;
      ctx.save();
      ctx.globalAlpha = 0.35 + ratio * 0.6;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = 'rgba(109, 82, 64, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, 2.8 + ratio * 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  // Hero (hidden while respawning)
  if (hud.phase !== 'respawning') {
    const power = aim.isAiming
      ? Math.hypot(aim.pull.x, aim.pull.y) / PHYSICS.maxPull
      : 0;
    const quiverX =
      aim.isAiming && power > 0.72
        ? Math.sin(view.timeMs * 0.065) * 1.4
        : 0;
    const cloudOffsetY =
      hud.phase === 'aiming' || hud.phase === 'gliding'
        ? stage.currentCloud.bounceY
        : hud.phase === 'sliding'
          ? stage.targetCloud.bounceY
          : 0;
    const drawX =
      (aim.isAiming && aim.canLaunch ? hero.x - aim.pull.x * 0.14 : hero.x) +
      quiverX;
    const drawY =
      (aim.isAiming && aim.canLaunch ? hero.y - aim.pull.y * 0.14 : hero.y) +
      cloudOffsetY;
    drawMochiHero(ctx, {
      skin: hero.skin,
      x: drawX,
      y: drawY,
      radius: hero.radius,
      squashX: hero.squashX,
      squashY: hero.squashY,
      angle: hero.angle,
      mood: hero.mood,
      isBlinking: hero.isBlinking,
      anchorBottom: hero.anchorBottom,
    });
  }

  // Particles
  for (const p of engine.getParticles()) {
    drawParticle(ctx, p);
  }

  // Floating popups
  for (const t of engine.getFloatingTexts()) {
    const progress = t.lifeSec / t.maxLifeSec;
    const alpha = progress < 0.7 ? 1 : (1 - progress) / 0.3;
    const pop = progress < 0.15 ? 0.7 + (progress / 0.15) * 0.42 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(t.x, t.y);
    ctx.scale(t.scale * pop, t.scale * pop);
    ctx.font = '700 18px "Fredoka", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.strokeText(t.text, 0, 0);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, 0, 0);
    ctx.restore();
  }

  ctx.restore();

  // High-contrast cozy pill for first-jump hint
  if (!hud.hasLaunchedOnce && hud.phase === 'aiming' && !aim.isAiming) {
    const pulse = 0.85 + 0.15 * Math.sin(view.timeMs * 0.004);
    const text = '按住任意位置向后拉，松手弹射！';
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.font = '700 13px "Fredoka", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pillW = ctx.measureText(text).width + 28;
    const pillX = (width - pillW) / 2;
    const pillY = height - 80;
    ctx.fillStyle = 'rgba(255, 253, 249, 0.92)';
    ctx.strokeStyle = 'rgba(218, 190, 162, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY - 15, pillW, 30, 15);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6D5240';
    ctx.fillText(text, width / 2, pillY + 0.5);
    ctx.restore();
  }
}
