/**
 * 16 Procedural Editorial Halftone Drawings (zero static PNG assets required!)
 * Each painter draws grayscale ink density onto plate 'k' (45°) and optional 'second' (75°).
 */
import { clamp, smoothstep } from '../core/motion';
import { drawProjectColorArt, type ProjectArtKind } from './project-art';

export interface HalftonePose {
  turn: number;
  open: number;
  tilt: number;
  seed?: number;
}

export type HalftonePainter = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plate: 'k' | 'second',
  pose?: HalftonePose,
  extra?: { image?: string; onReady?: () => void },
) => void;

const tone = (density: number) => {
  const v = Math.round(255 * (1 - clamp(density, 0, 1)));
  return `rgb(${v},${v},${v})`;
};

function makeGrad(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: Array<[number, number]>,
) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [pos, d] of stops) g.addColorStop(pos, tone(d));
  return g;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function setShadow(ctx: CanvasRenderingContext2D, a: number, blur: number, ox: number, oy: number) {
  ctx.shadowColor = `rgba(0,0,0,${a})`;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = ox;
  ctx.shadowOffsetY = oy;
}

function clearShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

function drawTypeLines(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ys: number[],
  seed: number,
  density: number,
  lineH = 0.055,
) {
  const rand = rng(seed);
  const unit = Math.min(w, h * 2.4);
  ctx.fillStyle = tone(density);
  for (const y of ys) {
    let x = w * 0.06;
    while (x < w * 0.94) {
      const len = unit * (0.04 + rand() * 0.09);
      if (x + len > w * 0.94) break;
      ctx.fillRect(x, h * y, len, h * lineH);
      x += len + unit * 0.02;
    }
  }
}

function drawLineWithGap(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  lh: number,
  unit: number,
  seed: number,
  skip?: [number, number],
) {
  const rand = rng(seed);
  let x = x0;
  while (x < x1) {
    const len = unit * (0.05 + rand() * 0.09);
    if (x + len > x1) break;
    if (!skip || x + len < skip[0] || x > skip[1]) {
      ctx.fillRect(x, y, len, lh);
    }
    x += len + unit * 0.022;
  }
}

function projectToPlate(kind: ProjectArtKind): HalftonePainter {
  return (ctx, w, h, plate, _pose, extra) => {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(w));
    off.height = Math.max(1, Math.round(h));
    const octx = off.getContext('2d');
    if (!octx) return;
    drawProjectColorArt(octx, off.width, off.height, kind, extra?.image, extra?.onReady);
    const img = octx.getImageData(0, 0, off.width, off.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255;
      const g = d[i + 1] / 255;
      const b = d[i + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const val = plate === 'k' ? Math.round(clamp(lum * 1.06) * 255) : Math.round(clamp(1 - sat * (1 - lum * 0.45) * 0.95) * 255);
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
      d[i + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    ctx.drawImage(off, 0, 0, w, h);
    off.width = 0;
    off.height = 0;
  };
}

export const DEFAULT_FRONT_POSE: HalftonePose = { turn: -0.44, open: 0, tilt: 0 };

export const HALFTONE_PAINTERS: Record<string, HalftonePainter> = {
  // 1. Hero Front Page — Folded copy of Erdin Putra rotating & opening with scroll + mouse parallax
  front(ctx, w, h, plate, pose = DEFAULT_FRONT_POSE) {
    const turn = pose.turn;
    const open = clamp(pose.open, 0, 1);
    const tilt = pose.tilt;

    if (plate === 'k') {
      ctx.fillStyle = makeGrad(ctx, 0, 0, 0, h, [
        [0, 0.14],
        [1, 0.34],
      ]);
      ctx.fillRect(0, 0, w, h);
    }

    const pw = Math.min(w * 0.62, h * 1.28);
    const ph = pw * 0.48;
    const cx = w * 0.5 + turn * w * 0.04;
    const cy = h * (0.48 - open * 0.14) + tilt * h * 0.05;
    const rot = turn * 0.22;
    const skewX = -turn * 0.18;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.transform(1, tilt * 0.12, skewX, 1, 0, 0);
    ctx.rotate(rot);

    // Underlying stack copy
    if (plate === 'k') {
      setShadow(ctx, 0.52, h * 0.08, h * 0.03, h * 0.07);
      ctx.fillStyle = tone(0.18);
      ctx.fillRect(-pw / 2 + pw * 0.025, -ph / 2 + ph * 0.08, pw, ph * (1 + open * 0.68));
      clearShadow(ctx);
    }

    // Lower half swinging open below the fold
    if (open > 0.01) {
      const lowerH = ph * (0.12 + 0.88 * open);
      if (plate === 'k') {
        const shade = 0.28 * (1 - open);
        ctx.fillStyle = makeGrad(ctx, 0, ph / 2, 0, ph / 2 + lowerH, [
          [0, 0.22 + shade],
          [0.25, 0.06 + shade * 0.5],
          [1, 0.04],
        ]);
        ctx.fillRect(-pw / 2, ph / 2, pw, lowerH);
        ctx.strokeStyle = tone(0.6);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-pw / 2, ph / 2, pw, lowerH);
        // 3 columns below fold
        for (let c = 0; c < 3; c += 1) {
          const lx = -pw / 2 + pw * (0.05 + c * 0.31);
          ctx.fillStyle = tone(0.75 * open);
          ctx.fillRect(lx, ph / 2 + lowerH * 0.12, pw * 0.26, lowerH * 0.1);
          ctx.fillStyle = tone(0.36 * open);
          for (let r = 0; r < 5; r += 1) {
            ctx.fillRect(lx, ph / 2 + lowerH * (0.29 + r * 0.12), pw * (r === 4 ? 0.18 : 0.26), lowerH * 0.045);
          }
        }
      } else {
        ctx.fillStyle = tone(0.65 * open);
        ctx.fillRect(-pw / 2 + pw * 0.05, ph / 2 + lowerH * 0.06, pw * 0.26, lowerH * 0.04);
      }
    }

    // Upper half (above the fold)
    if (plate === 'k') {
      ctx.fillStyle = makeGrad(ctx, 0, -ph / 2, 0, ph / 2, [
        [0, 0.02],
        [0.82, 0.03],
        [1, 0.16],
      ]);
      ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
      ctx.strokeStyle = tone(0.78);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);

      const m = pw * 0.05;
      const inner = pw - m * 2;
      // Masthead block ("Erdin Putra")
      ctx.fillStyle = tone(0.95);
      ctx.font = `700 ${Math.round(ph * 0.2)}px "Playfair Display", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Erdin Putra', 0, -ph / 2 + ph * 0.18);
      ctx.textAlign = 'left';
      // Double rules
      ctx.fillStyle = tone(0.8);
      ctx.fillRect(-pw / 2 + m, -ph / 2 + ph * 0.31, inner, 2.5);
      ctx.fillRect(-pw / 2 + m, -ph / 2 + ph * 0.34, inner, 1);
      // Giant Banner lines
      ctx.fillStyle = tone(0.9);
      ctx.fillRect(-pw / 2 + m, -ph / 2 + ph * 0.41, inner * 0.68, ph * 0.13);
      ctx.fillRect(-pw / 2 + m, -ph / 2 + ph * 0.58, inner * 0.54, ph * 0.13);
      // Right mini column
      ctx.fillStyle = tone(0.45);
      for (let i = 0; i < 6; i += 1) {
        ctx.fillRect(pw / 2 - m - inner * 0.24, -ph / 2 + ph * (0.41 + i * 0.075), inner * 0.24, ph * 0.03);
      }
      // Mini folded paper photo inside photo (Droste effect!)
      ctx.fillStyle = tone(0.25);
      ctx.fillRect(-pw / 2 + m, -ph / 2 + ph * 0.76, inner * 0.66, ph * 0.18);
    } else {
      // Yellow duotone accent bar across colour bar & banner highlight
      const m = pw * 0.05;
      const inner = pw - m * 2;
      ctx.fillStyle = tone(0.88);
      ctx.fillRect(-pw / 2 + m, -ph / 2 + ph * 0.04, inner * 0.38, ph * 0.04);
      ctx.fillStyle = tone(0.55);
      ctx.fillRect(-pw / 2 + m, -ph / 2 + ph * 0.56, inner * 0.58, ph * 0.17);
    }

    ctx.restore();
  },

  // 2. Continuous Paper Reel (Page 2 Web/Works)
  web(ctx, w, h, plate, pose) {
    if (plate !== 'k') return;
    const t = pose?.open ?? 0.35;
    ctx.fillStyle = makeGrad(ctx, 0, 0, 0, h, [
      [0, 0.12],
      [1, 0.32],
    ]);
    ctx.fillRect(0, 0, w, h);

    const r = Math.min(w * 0.24, h * 0.42);
    const rx = w * 0.34;
    const ry = h * 0.52;
    const rollerX = w * 0.72;
    const rollerY = h * 0.34;
    const rr = r * 0.32;

    // Continuous paper web leaving the reel over the roller
    ctx.fillStyle = makeGrad(ctx, rx, ry - r, rollerX, h, [
      [0, 0.04],
      [0.5, 0.12],
      [1, 0.24],
    ]);
    ctx.beginPath();
    ctx.moveTo(rx, ry - r);
    ctx.lineTo(rollerX, rollerY - rr);
    ctx.arc(rollerX, rollerY, rr, -Math.PI / 2, 0);
    ctx.lineTo(rollerX + rr, h);
    ctx.lineTo(rollerX - rr * 0.4, h);
    ctx.lineTo(rollerX - rr * 0.4, rollerY);
    ctx.lineTo(rx, ry - r * 0.65);
    ctx.closePath();
    ctx.fill();

    // Moving printed marks on the descending paper
    ctx.fillStyle = tone(0.75);
    for (let i = 0; i < 6; i += 1) {
      const py = rollerY + (((i / 6 + t) % 1) * (h - rollerY));
      ctx.fillRect(rollerX - rr * 0.15, py, rr * 0.9, 4);
    }

    // Main paper reel
    setShadow(ctx, 0.5, r * 0.35, r * 0.08, r * 0.12);
    ctx.fillStyle = tone(0.08);
    ctx.beginPath();
    ctx.arc(rx, ry, r, 0, Math.PI * 2);
    ctx.fill();
    clearShadow(ctx);

    ctx.strokeStyle = tone(0.65);
    ctx.lineWidth = 2;
    for (let k = 1; k <= 5; k += 1) {
      ctx.beginPath();
      ctx.arc(rx, ry, r * (k / 5), 0, Math.PI * 2);
      ctx.stroke();
    }
    // Rotating hub spoke
    ctx.strokeStyle = tone(0.95);
    ctx.lineWidth = r * 0.08;
    const ang = t * Math.PI * 4;
    ctx.beginPath();
    ctx.moveTo(rx - Math.cos(ang) * r * 0.55, ry - Math.sin(ang) * r * 0.55);
    ctx.lineTo(rx + Math.cos(ang) * r * 0.55, ry + Math.sin(ang) * r * 0.55);
    ctx.stroke();
    ctx.fillStyle = tone(0.96);
    ctx.beginPath();
    ctx.arc(rx, ry, r * 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Steel roller
    ctx.fillStyle = makeGrad(ctx, rollerX - rr, rollerY - rr, rollerX + rr, rollerY + rr, [
      [0, 0.92],
      [0.45, 0.35],
      [1, 0.95],
    ]);
    ctx.beginPath();
    ctx.arc(rollerX, rollerY, rr, 0, Math.PI * 2);
    ctx.fill();
  },

  // 3. Blue Pencil across Manuscript (Page 3 Craft/Markup)
  markup(ctx, w, h, plate, pose) {
    const p = smoothstep(pose?.open ?? 0.6);
    if (plate === 'k') {
      ctx.fillStyle = tone(0.06);
      ctx.fillRect(0, 0, w, h);
      drawTypeLines(ctx, w, h, [0.16, 0.3, 0.44, 0.58, 0.72, 0.84], 13, 0.42, 0.055);
      // Pencil wood tip
      const px = w * (0.22 + p * 0.46);
      const py = h * 0.48;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.52);
      setShadow(ctx, 0.45, h * 0.08, h * 0.04, h * 0.06);
      ctx.fillStyle = tone(0.85);
      ctx.fillRect(h * 0.22, -h * 0.06, w * 0.48, h * 0.12);
      clearShadow(ctx);
      ctx.fillStyle = tone(0.28);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(h * 0.22, -h * 0.06);
      ctx.lineTo(h * 0.22, h * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      // Drawn cyan underline & pencil body
      const px = w * (0.22 + p * 0.46);
      const py = h * 0.48;
      ctx.strokeStyle = tone(0.95);
      ctx.lineWidth = Math.max(3, h * 0.032);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.14, h * 0.48);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.52);
      ctx.fillStyle = tone(0.95);
      ctx.fillRect(h * 0.22, -h * 0.06, w * 0.48, h * 0.12);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(h * 0.08, -h * 0.022);
      ctx.lineTo(h * 0.08, h * 0.022);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  },

  // 4. Metal Type + Sliding Lead Strips (Page 4 Career/Leading)
  leading(ctx, w, h, plate, pose) {
    const p = smoothstep(pose?.open ?? 0.5);
    const barH = h * 0.12;
    const gap = h * (0.04 + p * 0.075);
    const total = barH * 4 + gap * 3;
    const startY = (h - total) / 2;

    if (plate === 'k') {
      ctx.fillStyle = tone(0.08);
      ctx.fillRect(0, 0, w, h);
    }

    for (let i = 0; i < 4; i += 1) {
      const y = startY + i * (barH + gap);
      if (plate === 'k') {
        setShadow(ctx, 0.38, 6, 0, 3);
        ctx.fillStyle = makeGrad(ctx, 0, y, 0, y + barH, [
          [0, 0.92],
          [0.5, 0.72],
          [1, 0.96],
        ]);
        ctx.fillRect(w * 0.08, y, w * 0.84, barH);
        clearShadow(ctx);
      }
      if (i < 3) {
        const slide = i === 1 ? 0.35 + 0.5 * p : p;
        const sx = w * (0.08 - (1 - slide) * 0.5);
        const sy = y + barH + gap * 0.24;
        const sh = Math.max(3, gap * 0.52);
        ctx.fillStyle = plate === 'k' ? tone(0.35) : tone(0.95);
        ctx.fillRect(sx, sy, w * 0.72, sh);
      }
    }
  },

  // 5. Open Editor's Scissors (Page 5 Cut & Paste)
  cut(ctx, w, h, plate, pose) {
    if (plate !== 'k') return;
    const p = smoothstep(pose?.open ?? 0.35);
    const spread = 0.08 + (1 - p) * 0.34;
    ctx.fillStyle = tone(0.06);
    ctx.fillRect(0, 0, w, h);

    // Dashed cut line
    ctx.strokeStyle = tone(0.75);
    ctx.lineWidth = Math.max(2, h * 0.014);
    ctx.setLineDash([w * 0.025, w * 0.02]);
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h * 0.5);
    ctx.lineTo(w * 0.94, h * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    const sx = w * (0.4 + p * 0.18);
    const sy = h * 0.5;
    const unit = Math.min(w * 0.32, h * 0.78);

    const drawHalf = (sign: 1 | -1) => {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(sign * spread);
      setShadow(ctx, 0.42, unit * 0.14, 4, 8);
      ctx.fillStyle = makeGrad(ctx, 0, -unit * 0.08, 0, unit * 0.08, [
        [0, 0.25],
        [0.5, 0.55],
        [1, 0.85],
      ]);
      ctx.beginPath();
      ctx.moveTo(-unit * 0.1, -sign * unit * 0.055);
      ctx.lineTo(unit * 1.02, sign * unit * 0.005);
      ctx.lineTo(-unit * 0.1, sign * unit * 0.075);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = tone(0.92);
      ctx.lineWidth = unit * 0.075;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-unit * 0.08, sign * unit * 0.01);
      ctx.lineTo(-unit * 0.42, -sign * unit * 0.02);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-unit * 0.64, -sign * unit * 0.045, unit * 0.2, unit * 0.135, sign * 0.1, 0, Math.PI * 2);
      ctx.stroke();
      clearShadow(ctx);
      ctx.restore();
    };

    drawHalf(1);
    drawHalf(-1);
    ctx.fillStyle = tone(0.96);
    ctx.beginPath();
    ctx.arc(sx, sy, unit * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tone(0.2);
    ctx.beginPath();
    ctx.arc(sx, sy, unit * 0.018, 0, Math.PI * 2);
    ctx.fill();
  },

  // 6. Clock over Type Column (Loop 24s)
  clock(ctx, w, h, plate, pose) {
    if (plate !== 'k') return;
    const t = pose ? pose.open : 0.847;
    ctx.fillStyle = tone(0.03);
    ctx.fillRect(0, 0, w, h);
    drawTypeLines(ctx, w, h, [0.12, 0.28, 0.44, 0.6, 0.76], 11, 0.26);
    const r = Math.min(h * 0.41, w * 0.32);
    const cx = w / 2;
    const cy = h / 2;
    setShadow(ctx, 0.5, r * 0.3, r * 0.06, r * 0.14);
    ctx.fillStyle = tone(0.96);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    clearShadow(ctx);
    ctx.fillStyle = tone(0);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tone(0.9);
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const inn = i % 3 === 0 ? 0.58 : 0.68;
      ctx.lineWidth = r * (i % 3 === 0 ? 0.09 : 0.05);
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * r * inn, cy - Math.cos(a) * r * inn);
      ctx.lineTo(cx + Math.sin(a) * r * 0.78, cy - Math.cos(a) * r * 0.78);
      ctx.stroke();
    }
    const hand = (frac: number, len: number, width: number) => {
      const a = frac * Math.PI * 2;
      ctx.lineWidth = r * width;
      ctx.beginPath();
      ctx.moveTo(cx - Math.sin(a) * r * 0.1, cy + Math.cos(a) * r * 0.1);
      ctx.lineTo(cx + Math.sin(a) * r * len, cy - Math.cos(a) * r * len);
      ctx.stroke();
    };
    ctx.strokeStyle = tone(0.97);
    ctx.lineCap = 'round';
    hand(t, 0.4, 0.15);
    hand((t * 12) % 1, 0.64, 0.1);
    ctx.fillStyle = tone(0.97);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  },

  // 7. Correction Blue Pencil (Loop 5s)
  correct(ctx, w, h, plate, pose) {
    const t = pose ? pose.open : 0.8;
    const strike = clamp(t / 0.26);
    const write = clamp((t - 0.34) / 0.3);
    const u = Math.min(w, h * 2.2);
    const wl = u * 0.3;
    const wx = w / 2 - wl * 0.62;
    const wy = h * 0.56;
    const wh = h * 0.075;
    if (plate === 'k') {
      ctx.fillStyle = tone(0.03);
      ctx.fillRect(0, 0, w, h);
      drawTypeLines(ctx, w, h, [0.1, 0.24, 0.56, 0.72, 0.86], 17, 0.28, 0.075);
      ctx.fillStyle = tone(0);
      ctx.fillRect(wx - u * 0.03, wy - h * 0.02, wl + u * 0.06, wh + h * 0.04);
      ctx.fillStyle = tone(0.72);
      ctx.fillRect(wx, wy, wl, wh);
      return;
    }
    ctx.fillStyle = tone(0.96);
    ctx.strokeStyle = tone(0.96);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (strike > 0) ctx.fillRect(wx - u * 0.035, wy + wh / 2 - h * 0.022, (wl + u * 0.07) * strike, h * 0.044);
    if (write <= 0) return;
    const cx = wx + wl + u * 0.06;
    ctx.lineWidth = h * 0.036;
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.035, wy + wh + h * 0.07);
    ctx.lineTo(cx, wy + wh * 0.2);
    ctx.lineTo(cx + u * 0.035, wy + wh + h * 0.07);
    ctx.stroke();
    const mx = wx + wl * 0.35;
    const mw = u * 0.36 * write;
    ctx.lineWidth = h * 0.04;
    ctx.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const dx = (i / 40) * mw;
      const yy = h * 0.42 - Math.sin((dx / u) * 58) * h * 0.045 - Math.sin((dx / u) * 21) * h * 0.012;
      if (i === 0) ctx.moveTo(mx + dx, yy);
      else ctx.lineTo(mx + dx, yy);
    }
    ctx.stroke();
  },

  // 8. Flickering Candle (Loop 6s)
  candle(ctx, w, h, plate, pose) {
    const t = pose ? pose.open : 0.1;
    const a = Math.PI * 2 * t;
    const sway = 0.12 * Math.sin(a * 3) + 0.06 * Math.sin(a * 7 + 1);
    const stretch = 1 + 0.1 * Math.sin(a * 5 + 0.6) + 0.05 * Math.sin(a * 11);
    const u = Math.min(h, w * 0.8);
    const cx = w / 2;
    const base = h * 0.9;
    const cw = u * 0.17;
    const ch = u * 0.34;
    const top = base - ch;
    const wickTop = top - u * 0.04;
    const fh = u * 0.3 * stretch;
    const fw = u * 0.085;
    const tipX = sway * fh;
    const flamePath = () => {
      ctx.beginPath();
      ctx.moveTo(cx, wickTop + fw * 0.3);
      ctx.bezierCurveTo(cx + fw * 1.6, wickTop - fh * 0.12, cx + fw * 0.7 + tipX * 0.6, wickTop - fh * 0.6, cx + tipX, wickTop - fh);
      ctx.bezierCurveTo(cx - fw * 0.7 + tipX * 0.6, wickTop - fh * 0.6, cx - fw * 1.6, wickTop - fh * 0.12, cx, wickTop + fw * 0.3);
      ctx.closePath();
    };
    if (plate === 'k') {
      const rad = Math.max(w * 0.5, h * 0.8) * (1 + 0.05 * Math.sin(a * 5 + 0.6));
      const rg = ctx.createRadialGradient(cx + tipX * 0.4, wickTop - fh * 0.4, u * 0.04, cx, wickTop - fh * 0.4, rad);
      rg.addColorStop(0, tone(0.1));
      rg.addColorStop(0.3, tone(0.5));
      rg.addColorStop(1, tone(0.94));
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = tone(0.3);
      ctx.beginPath();
      ctx.ellipse(cx, base, u * 0.24, u * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = makeGrad(ctx, 0, top, 0, base, [
        [0, 0],
        [0.5, 0.12],
        [1, 0.42],
      ]);
      ctx.fillRect(cx - cw / 2, top, cw, ch);
      ctx.fillStyle = tone(0);
      ctx.beginPath();
      ctx.ellipse(cx, top, cw / 2, u * 0.022, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = tone(0.97);
      ctx.lineWidth = u * 0.022;
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.lineTo(cx + tipX * 0.08, wickTop - u * 0.01);
      ctx.stroke();
      ctx.fillStyle = tone(0);
      flamePath();
      ctx.fill();
      return;
    }
    const glow = ctx.createRadialGradient(cx + tipX * 0.4, wickTop - fh * 0.45, 0, cx + tipX * 0.4, wickTop - fh * 0.45, u * 0.42);
    glow.addColorStop(0, tone(0.55));
    glow.addColorStop(1, tone(0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = tone(0.97);
    flamePath();
    ctx.fill();
  },

  // 9. Reading Glass sweeping across type (Loop 7s)
  glass(ctx, w, h, plate, pose) {
    if (plate !== 'k') return;
    const t = pose ? pose.open : 0.12;
    const a = Math.PI * 2 * t;
    const ys = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85];
    ctx.fillStyle = tone(0.03);
    ctx.fillRect(0, 0, w, h);
    drawTypeLines(ctx, w, h, ys, 5, 0.3, 0.065);
    const r = Math.min(h * 0.29, w * 0.2);
    const gx = w * 0.47 + Math.max(0, w * 0.4 - r * 1.3) * Math.sin(a);
    const gy = h * (0.42 + 0.07 * Math.sin(a * 2));
    setShadow(ctx, 0.45, r * 0.3, r * 0.1, r * 0.18);
    ctx.strokeStyle = tone(0.95);
    ctx.lineWidth = r * 0.32;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx + r * 0.8, gy + r * 0.8);
    ctx.lineTo(gx + r * 1.7, gy + r * 1.7);
    ctx.stroke();
    ctx.fillStyle = tone(0.96);
    ctx.beginPath();
    ctx.arc(gx, gy, r * 1.16, 0, Math.PI * 2);
    ctx.fill();
    clearShadow(ctx);
    ctx.save();
    ctx.beginPath();
    ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = tone(0);
    ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
    ctx.translate(gx, gy);
    ctx.scale(2, 2);
    ctx.translate(-gx, -gy);
    drawTypeLines(ctx, w, h, ys, 5, 0.85, 0.065);
    ctx.restore();
  },

  // 10. Swinging Handbell + Radiating Sound Waves (Loop 4s)
  bell(ctx, w, h, plate, pose) {
    const t = pose ? pose.open : 0.06;
    const a = Math.PI * 2 * t;
    const swing = 0.4 * Math.sin(a * 2);
    const clapper = 0.6 * Math.sin(a * 2 - 1.1);
    const u = Math.min(h * 0.9, w * 0.7);
    const cx = w / 2;
    const top = h * 0.07;
    if (plate === 'k') {
      ctx.fillStyle = tone(0.03);
      ctx.fillRect(0, 0, w, h);
      const step = u * 0.2;
      const phase = (t * 4) % 1;
      ctx.strokeStyle = tone(0.55);
      ctx.lineWidth = u * 0.04;
      ctx.lineCap = 'round';
      for (let i = 0; i < 16; i += 1) {
        const rad = u * 0.52 + (i + phase) * step;
        if (rad > w / 2 + u * 0.1) break;
        for (const side of [0, Math.PI]) {
          ctx.beginPath();
          ctx.arc(cx, h * 0.55, rad, side - 0.48, side + 0.48);
          ctx.stroke();
        }
      }
    }
    ctx.save();
    ctx.translate(cx, top);
    ctx.rotate(swing);
    const body = () => {
      ctx.beginPath();
      ctx.moveTo(-u * 0.08, u * 0.25);
      ctx.bezierCurveTo(-u * 0.22, u * 0.3, -u * 0.2, u * 0.58, -u * 0.36, u * 0.72);
      ctx.lineTo(u * 0.36, u * 0.72);
      ctx.bezierCurveTo(u * 0.2, u * 0.58, u * 0.22, u * 0.3, u * 0.08, u * 0.25);
      ctx.closePath();
    };
    if (plate === 'k') {
      ctx.save();
      ctx.translate(0, u * 0.4);
      ctx.rotate(clapper - swing * 0.4);
      ctx.strokeStyle = tone(0.97);
      ctx.lineWidth = u * 0.045;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, u * 0.4);
      ctx.stroke();
      ctx.fillStyle = tone(0.97);
      ctx.beginPath();
      ctx.arc(0, u * 0.44, u * 0.085, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      setShadow(ctx, 0.4, u * 0.08, u * 0.02, u * 0.05);
      ctx.fillStyle = makeGrad(ctx, -u * 0.36, 0, u * 0.36, 0, [
        [0, 0.82],
        [0.3, 0.3],
        [0.52, 0.08],
        [0.75, 0.4],
        [1, 0.9],
      ]);
      body();
      ctx.fill();
      clearShadow(ctx);
      ctx.fillStyle = tone(0.93);
      ctx.fillRect(-u * 0.39, u * 0.69, u * 0.78, u * 0.055);
      ctx.fillRect(-u * 0.05, 0, u * 0.1, u * 0.27);
    } else {
      ctx.fillStyle = tone(0.9);
      body();
      ctx.fill();
    }
    ctx.restore();
  },

  // 11. Connected Web Graph of 5 Mini Pages (Loop 7s)
  links(ctx, w, h, plate, pose) {
    const t = pose ? pose.open : 0.7;
    const pts: Array<[number, number]> = [
      [0.11, 0.33],
      [0.32, 0.7],
      [0.5, 0.28],
      [0.69, 0.69],
      [0.89, 0.36],
    ];
    const edges: Array<[number, number]> = [
      [0, 1], [0, 2], [1, 2], [2, 3], [1, 3], [2, 4], [3, 4],
    ];
    const arrived = [-1, 0, 1, 3, 5];
    const pw = Math.min(w * 0.125, h * 0.3);
    const ph = pw * 1.3;
    const edgeProg = (i: number) => clamp(i < 0 ? (t - 0.02) / 0.02 : (t - 0.05 - i * 0.085) / 0.1);
    const fadeOut = clamp((t - 0.84) / 0.13);
    const pos = (i: number): [number, number] => [w * pts[i][0] - pw / 2, h * pts[i][1] - ph / 2];

    if (plate === 'k') {
      ctx.fillStyle = tone(0.03);
      ctx.fillRect(0, 0, w, h);
      pts.forEach((_, i) => {
        const [x, y] = pos(i);
        setShadow(ctx, 0.45, pw * 0.22, pw * 0.05, pw * 0.1);
        ctx.fillStyle = tone(0.9);
        ctx.fillRect(x - 1.5, y - 1.5, pw + 3, ph + 3);
        clearShadow(ctx);
        ctx.fillStyle = tone(0);
        ctx.fillRect(x, y, pw, ph);
        ctx.fillStyle = tone(0.9);
        ctx.fillRect(x + pw * 0.14, y + ph * 0.13, pw * 0.56, ph * 0.13);
        ctx.fillStyle = tone(0.4);
        for (const r of [0.38, 0.52, 0.8]) {
          ctx.fillRect(x + pw * 0.14, y + ph * r, pw * (r === 0.8 ? 0.5 : 0.72), ph * 0.07);
        }
        ctx.fillRect(x + pw * 0.14, y + ph * 0.66, pw * 0.2, ph * 0.07);
      });
    } else {
      ctx.strokeStyle = tone(0.96);
      ctx.fillStyle = tone(0.96);
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2, h * 0.026);
      edges.forEach(([a, b], i) => {
        const s = edgeProg(i);
        if (s <= fadeOut) return;
        const p0 = [w * pts[a][0], h * pts[a][1]];
        const p1 = [w * pts[b][0], h * pts[b][1]];
        ctx.beginPath();
        ctx.moveTo(p0[0] + (p1[0] - p0[0]) * fadeOut, p0[1] + (p1[1] - p0[1]) * fadeOut);
        ctx.lineTo(p0[0] + (p1[0] - p0[0]) * s, p0[1] + (p1[1] - p0[1]) * s);
        ctx.stroke();
      });
      pts.forEach((_, i) => {
        const [x, y] = pos(i);
        ctx.fillStyle = tone(0);
        ctx.fillRect(x - 2, y - 2, pw + 4, ph + 4);
        if (edgeProg(arrived[i]) < 1 || fadeOut > 0.92) return;
        ctx.fillStyle = tone(0.96);
        ctx.fillRect(x + pw * 0.4, y + ph * 0.65, pw * 0.42, ph * 0.08);
        ctx.fillRect(x + pw * 0.4, y + ph * 0.75, pw * 0.42, Math.max(1, ph * 0.025));
      });
    }
  },

  // 12. Markup Underline morphing into < > Angle Brackets + Italic Slant
  tag(ctx, w, h, plate, pose) {
    const t = pose ? pose.open : 0.72;
    const out = 1 - clamp((t - 0.9) / 0.08);
    const draw = clamp(t / 0.16);
    const br = smoothstep((t - 0.26) / 0.16) * out;
    const slant = smoothstep((t - 0.48) / 0.16) * out;
    const u = Math.min(w, h * 2.2);
    const dw = u * 0.25;
    const lh = h * 0.1;
    const px = w / 2 - dw / 2;
    const py = h * 0.44;
    const pad = u * 0.1;
    if (plate === 'k') {
      ctx.fillStyle = tone(0.03);
      ctx.fillRect(0, 0, w, h);
      drawTypeLines(ctx, w, h, [0.09, 0.24, 0.71, 0.86], 23, 0.28, 0.075);
      ctx.fillStyle = tone(0.28);
      drawLineWithGap(ctx, w * 0.06, w * 0.94, py + lh * 0.12, h * 0.075, Math.min(w, h * 2.4), 29, [px - pad, px + dw + pad]);
      const sh = lh * 0.42 * slant;
      ctx.fillStyle = tone(0.9);
      ctx.beginPath();
      ctx.moveTo(px + sh, py);
      ctx.lineTo(px + dw + sh, py);
      ctx.lineTo(px + dw, py + lh);
      ctx.lineTo(px, py + lh);
      ctx.closePath();
      ctx.fill();
      return;
    }
    ctx.fillStyle = tone(0.96);
    ctx.strokeStyle = tone(0.96);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const ul = draw * (1 - br) * out;
    if (ul > 0.02) ctx.fillRect(px, py + lh + h * 0.045, dw * ul, h * 0.04);
    if (br <= 0.02) return;
    ctx.lineWidth = Math.max(2, h * 0.04);
    const bh = lh * 0.78 * br;
    const bw = u * 0.034 * br;
    const my = py + lh / 2;
    for (const s of [-1, 1]) {
      const bx = (s < 0 ? px : px + dw + lh * 0.42 * slant) + s * u * 0.062;
      ctx.beginPath();
      ctx.moveTo(bx - s * bw, my - bh);
      ctx.lineTo(bx, my);
      ctx.lineTo(bx - s * bw, my + bh);
      ctx.stroke();
    }
  },

  // 13. Sliding Lead Strips between 5 lines (Loop)
  leads(ctx, w, h, plate, pose) {
    const t = pose ? pose.open : 0.5;
    const lh = h * 0.092;
    const step = h * 0.112;
    const extra = h * 0.068;
    const x0 = w * 0.07;
    const uw = w * 0.86;
    const strips = Array.from({ length: 4 }, (_, i) => {
      const a = (t - 0.04 - i * 0.085) / 0.15;
      const b = (t - 0.56 - i * 0.085) / 0.15;
      return {
        inn: smoothstep((a - 0.25) / 0.75),
        out: smoothstep(b / 0.75),
        gap: smoothstep(a / 0.5) - smoothstep((b - 0.55) / 0.45),
      };
    });
    let y = (h - (5 * step - (step - lh) + strips.reduce((acc, s) => acc + extra * s.gap, 0))) / 2;
    if (plate === 'k') {
      ctx.fillStyle = tone(0.03);
      ctx.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 5; i += 1) {
      if (plate === 'k') {
        ctx.fillStyle = tone(0.88);
        drawLineWithGap(ctx, x0, x0 + uw * (i === 4 ? 0.62 : 1), y, lh, Math.min(w, h * 2.4), 31 + i * 7);
      }
      y += step;
      const st = strips[i];
      if (!st) continue;
      const g = extra * st.gap;
      const lx = x0 + uw * st.out;
      const rx = x0 + uw * st.inn;
      if (rx - lx > 1) {
        const sh = extra * 0.58;
        const sy = y - (step - lh) / 2 + g / 2 - sh / 2;
        ctx.fillStyle = tone(plate === 'k' ? 0.4 : 0.96);
        ctx.fillRect(lx, sy, rx - lx, sh);
        if (plate === 'k') {
          ctx.fillStyle = tone(0.12);
          ctx.fillRect(lx, sy, rx - lx, Math.max(1, sh * 0.22));
        }
      }
      y += g;
    }
  },

  // 14. Word lifted & pasted between paragraphs (Loop)
  paste(ctx, w, h, plate, pose) {
    const t = pose ? pose.open : 0.3;
    const rev = t >= 0.5;
    const s = (t - (rev ? 0.5 : 0)) / 0.5;
    const outline = clamp(s / 0.16);
    const lift = smoothstep((s - 0.18) / 0.12) * (1 - smoothstep((s - 0.74) / 0.1));
    const move = smoothstep((s - 0.3) / 0.44);
    const u = Math.min(w, h * 2.2);
    const pw = u * 0.2;
    const ph = h * 0.085;
    const gap = u * 0.022;
    const a: [number, number] = [w / 2 - u * 0.3, h * 0.235];
    const b: [number, number] = [w / 2 + u * 0.12, h * 0.735];
    const from = rev ? b : a;
    const to = rev ? a : b;
    const bx = from[0] + (to[0] - from[0]) * move;
    const by = from[1] + (to[1] - from[1]) * move - h * 0.035 * lift - Math.sin(Math.PI * move) * h * 0.05;

    if (plate === 'k') {
      ctx.fillStyle = tone(0.03);
      ctx.fillRect(0, 0, w, h);
      drawTypeLines(ctx, w, h, [0.09, 0.38, 0.59, 0.88], 41, 0.3, 0.085);
      ctx.fillStyle = tone(0.3);
      drawLineWithGap(ctx, w * 0.06, w * 0.94, a[1], ph, Math.min(w, h * 2.4), 43, [a[0] - gap, a[0] + pw + gap]);
      drawLineWithGap(ctx, w * 0.06, w * 0.94, b[1], ph, Math.min(w, h * 2.4), 47, [b[0] - gap, b[0] + pw + gap]);
      setShadow(ctx, 0.5 * lift, h * 0.06 * lift, h * 0.012 * lift, h * 0.05 * lift);
      ctx.fillStyle = tone(0.9);
      ctx.fillRect(bx, by, pw, ph);
      clearShadow(ctx);
      return;
    }
    ctx.strokeStyle = tone(0.96);
    ctx.fillStyle = tone(0.96);
    ctx.lineWidth = Math.max(1.5, h * 0.022);
    if (s > 0.16 && s < 0.8) {
      ctx.fillRect(to[0] - gap * 0.2, to[1] - ph * 0.3, Math.max(2, h * 0.024), ph * 1.6);
    }
    if (s >= 0.84) return;
    const pad = gap * 0.9;
    const pts: Array<[number, number]> = [
      [bx - pad, by - pad],
      [bx + pw + pad, by - pad],
      [bx + pw + pad, by + ph + pad],
      [bx - pad, by + ph + pad],
      [bx - pad, by - pad],
    ];
    let rem = 2 * (pw + ph + pad * 4) * outline;
    ctx.setLineDash([h * 0.04, h * 0.03]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length && rem > 0; i += 1) {
      const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const frac = Math.min(1, rem / seg);
      ctx.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * frac, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * frac);
      rem -= seg;
    }
    ctx.stroke();
    ctx.setLineDash([]);
  },

  // 15. Crumpled paper ball morphing to flat broadsheet (404 fallback)
  spiked(ctx, w, h, plate, pose) {
    if (plate !== 'k') return;
    const o = smoothstep(pose?.open ?? 0);
    const rand = rng((pose?.seed ?? 1) * 7919 + 13);
    ctx.fillStyle = makeGrad(ctx, 0, 0, 0, h, [
      [0, 0.24],
      [1, 0.4],
    ]);
    ctx.fillRect(0, 0, w, h);
    const sh = h * 0.86;
    const sw = Math.min(w * 0.82, sh * 0.74);
    const cx = w / 2;
    const cy = h / 2;
    const rad = Math.min(w, h) * 0.3;
    const spin = (rand() - 0.5) * 0.5 * (1 - o);
    const mesh: Array<[number, number]> = [];
    for (let r = 0; r <= 7; r += 1) {
      for (let c = 0; c <= 6; c += 1) {
        const fx = (c / 6 - 0.5) * sw;
        const fy = (r / 7 - 0.5) * sh;
        const dist = Math.min(1, Math.hypot(fx / (sw / 2), fy / (sh / 2)));
        const ang = Math.atan2(fy, fx) + (rand() - 0.5) * 1.1;
        const rr = rad * dist * (0.62 + rand() * 0.5);
        const bx = Math.cos(ang) * rr;
        const by = Math.sin(ang) * rr * 0.88 + h * 0.05;
        const mx = bx + (fx - bx) * o;
        const my = by + (fy - by) * o;
        mesh.push([cx + mx * Math.cos(spin) - my * Math.sin(spin), cy + mx * Math.sin(spin) + my * Math.cos(spin)]);
      }
    }
    const at = (c: number, r: number) => mesh[r * 7 + c];
    const contrast = 0.62 * (1 - o) + 0.06;
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 6; c += 1) {
        const quad = [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)];
        for (const tri of [
          [0, 1, 2],
          [0, 2, 3],
        ]) {
          const n = rand();
          ctx.fillStyle = tone(0.012 + n * n * contrast);
          ctx.beginPath();
          ctx.moveTo(quad[tri[0]][0], quad[tri[0]][1]);
          ctx.lineTo(quad[tri[1]][0], quad[tri[1]][1]);
          ctx.lineTo(quad[tri[2]][0], quad[tri[2]][1]);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  },

  // 16. Tone Ramp (for /design/ dot-gain demonstration)
  ramp(ctx, w, h, plate) {
    if (plate !== 'k') return;
    ctx.fillStyle = makeGrad(ctx, 0, 0, w, 0, [
      [0, 0],
      [1, 1],
    ]);
    ctx.fillRect(0, 0, w, h);
  },

  // Project Hybrid Halftone Painters
  'proj-marketplace': projectToPlate('marketplace'),
  'proj-umrah': projectToPlate('umrah'),
  'proj-wimas': projectToPlate('wimas'),
  'proj-tiktok': projectToPlate('tiktok'),
  'proj-retail': projectToPlate('retail'),
  'proj-rmo': projectToPlate('rmo'),
};
