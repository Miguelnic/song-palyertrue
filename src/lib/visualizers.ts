import type { VisualizerMode } from '../types';

/** Reads the theme's visualizer RGB triplet from the CSS variable --viz. */
export function getVizColor(): string {
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue('--viz')
    .trim();
  return /^\d{1,3},\s*\d{1,3},\s*\d{1,3}$/.test(v) ? v : '235, 235, 245';
}

export function drawBars(
  ctx: CanvasRenderingContext2D,
  freq: Uint8Array,
  w: number,
  h: number,
  t: number,
  color: string,
) {
  const count = 64;
  const step = Math.floor((freq.length * 0.72) / count);
  const gap = 3;
  const bw = (w - gap * (count - 1)) / count;

  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let j = 0; j < step; j++) sum += freq[i * step + j];
    const v = sum / step / 255;
    const bh = Math.max(2, Math.pow(v, 1.6) * h * 0.92);
    const x = i * (bw + gap);
    const y = h - bh;

    ctx.fillStyle = `rgba(${color}, ${0.45 + v * 0.45})`;
    roundRect(ctx, x, y, bw, bh, Math.min(2, bw / 2));
    ctx.fill();
  }
  void t;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export interface CircularState {
  rot: number;
}

export function drawCircular(
  ctx: CanvasRenderingContext2D,
  freq: Uint8Array,
  w: number,
  h: number,
  state: CircularState,
  color: string,
) {
  const cx = w / 2;
  const cy = h / 2;
  const baseR = Math.min(w, h) * 0.22;

  let bass = 0;
  for (let i = 0; i < 24; i++) bass += freq[i];
  bass /= 24 * 255;

  const count = 180;
  const points: { x: number; y: number }[] = [];
  state.rot += 0.0035 + bass * 0.012;

  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const idx = Math.floor((i / count) * freq.length * 0.7);
    const v = freq[idx] / 255;
    const a = (i / count) * Math.PI * 2 + state.rot;
    const r = baseR * (1 + bass * 0.45) + v * Math.min(w, h) * 0.24;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    points.push({ x, y });

    ctx.strokeStyle = `rgba(${color}, ${0.18 + v * 0.55})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * baseR, cy + Math.sin(a) * baseR);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = `rgba(${color}, ${0.14 + bass * 0.3})`;
  ctx.lineWidth = 1;
  ctx.stroke();

  const coreR = baseR * 0.55 * (0.85 + bass * 0.8);
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
  core.addColorStop(0, `rgba(${color}, ${0.08 + bass * 0.14})`);
  core.addColorStop(1, 'transparent');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
  ctx.fill();
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
}

export function spawnParticles(
  particles: Particle[],
  freq: Uint8Array,
  w: number,
  h: number,
) {
  let energy = 0;
  for (let i = 0; i < 64; i++) energy += freq[i];
  energy /= 64 * 255;

  const spawn = 1 + Math.round(energy * 7);
  for (let i = 0; i < spawn && particles.length < 320; i++) {
    const side = Math.random();
    let x: number, y: number, vx: number, vy: number;
    if (side < 0.5) {
      x = Math.random() * w;
      y = h + 12;
      vx = (Math.random() - 0.5) * 0.7;
      vy = -(0.7 + Math.random() * 1.7);
    } else {
      x = side < 0.75 ? -12 : w + 12;
      y = Math.random() * h;
      vx = side < 0.75 ? 0.6 + Math.random() * 1.4 : -(0.6 + Math.random() * 1.4);
      vy = (Math.random() - 0.5) * 0.7;
    }
    const maxLife = 130 + Math.random() * 160;
    particles.push({
      x, y, vx, vy,
      size: 1.2 + Math.random() * 2.2,
      life: 0,
      maxLife,
    });
  }
}

export function drawAndUpdateParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  freq: Uint8Array,
  w: number,
  h: number,
  dt: number,
  color: string,
) {
  let bass = 0;
  for (let i = 0; i < 24; i++) bass += freq[i];
  bass /= 24 * 255;

  const boost = 1 + bass * 2.4;

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * boost * dt;
    p.y += p.vy * boost * dt;

    const fade = 1 - p.life / p.maxLife;
    const s = p.size * (0.6 + boost * 0.4) * fade;
    ctx.fillStyle = `rgba(${color}, ${0.5 * fade})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0.3, s), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Gentle drifting concentric ellipses for the paused state. Radii are clamped
 * to stay positive even on tiny canvases (avoids IndexSizeError). */
export function drawIdleRing(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const cx = w / 2;
  const cy = h / 2;
  const base = Math.max(4, Math.min(w, h) * 0.26 + Math.sin(t / 900) * 6);
  for (let i = 0; i < 3; i++) {
    const rx = Math.max(2, base + i * 20);
    const ry = Math.max(2, (base + i * 20) * 0.62);
    ctx.beginPath();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.12 - i * 0.035})`;
    ctx.lineWidth = 1;
    ctx.ellipse(cx, cy, rx, ry, t / 4000 + i, 0, Math.PI * 2);
    ctx.stroke();
  }
}
