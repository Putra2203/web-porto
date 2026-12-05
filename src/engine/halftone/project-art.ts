/**
 * High-resolution color UI artwork generators for Erdin Purwa Putra's 6 real shipped platforms.
 * If a real image URL is provided via data-image, it loads and draws that image instead.
 */

export type ProjectArtKind = 'marketplace' | 'umrah' | 'wimas' | 'tiktok' | 'retail' | 'rmo';

const imageCache = new Map<string, HTMLImageElement | null>();
const imageListeners = new Map<string, Set<() => void>>();

export function getLoadedProjectImage(src: string | undefined, onReady?: () => void): HTMLImageElement | null {
  if (!src) return null;
  if (imageCache.has(src)) return imageCache.get(src) ?? null;

  let listeners = imageListeners.get(src);
  if (!listeners) {
    listeners = new Set();
    imageListeners.set(src, listeners);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      imageListeners.get(src)?.forEach((fn) => fn());
      imageListeners.delete(src);
    };
    img.onerror = () => {
      imageCache.set(src, null);
      imageListeners.delete(src);
    };
    img.src = src;
  }
  if (onReady) listeners.add(onReady);
  return null;
}

function drawWindowChrome(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: string,
  barBg: string,
  title: string,
  accent: string,
) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const pad = Math.min(w, h) * 0.06;
  const wx = pad;
  const wy = pad;
  const ww = w - pad * 2;
  const wh = h - pad * 2;
  const barH = Math.max(20, wh * 0.1);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(wx, wy, ww, wh);
  ctx.restore();

  ctx.strokeStyle = 'rgba(45,41,38,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(wx, wy, ww, wh);

  // Top browser chrome
  ctx.fillStyle = barBg;
  ctx.fillRect(wx, wy, ww, barH);

  const r = Math.max(2.5, barH * 0.18);
  const cy = wy + barH / 2;
  ['#e06c75', '#e5c07b', '#98c379'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(wx + barH * 0.55 + i * (r * 3.1), cy, r, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `700 ${Math.max(8, Math.round(barH * 0.42))}px "Barlow Condensed", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), wx + barH * 2.3, cy);

  ctx.fillStyle = accent;
  ctx.fillRect(wx + ww - barH * 2.2, wy + barH * 0.28, barH * 1.8, barH * 0.44);

  return { x: wx, y: wy + barH, w: ww, h: wh - barH };
}

export function drawProjectColorArt(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  kind: ProjectArtKind,
  imageSrc?: string,
  onImageReady?: () => void,
): void {
  const img = getLoadedProjectImage(imageSrc, onImageReady);
  if (img && img.naturalWidth > 0) {
    const ir = img.naturalWidth / img.naturalHeight;
    const cr = w / h;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (ir > cr) {
      sw = sh * cr;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = sw / cr;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return;
  }

  ctx.save();
  switch (kind) {
    case 'marketplace': {
      const box = drawWindowChrome(ctx, w, h, '#d7e6ec', '#183642', 'Bigmove · Multi-Storefront Commerce & CRM', '#2295b7');
      const sw = box.w * 0.2;
      // Sidebar
      ctx.fillStyle = '#1f2933';
      ctx.fillRect(box.x, box.y, sw, box.h);
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = i === 1 ? '#2295b7' : 'rgba(255,255,255,0.16)';
        ctx.fillRect(box.x + sw * 0.14, box.y + box.h * (0.09 + i * 0.11), sw * 0.72, box.h * 0.055);
      }
      // Content area
      const cx = box.x + sw + box.w * 0.03;
      const cw = box.w - sw - box.w * 0.06;
      // KPI strip
      const cols = ['#2295b7', '#1e617d', '#c45f86', '#d4c14f'];
      const vals = ['14 STORES', 'CRM ACTIVE', 'AFFILIATE 18%', 'LIVE ORDERS'];
      for (let i = 0; i < 4; i += 1) {
        const kw = (cw - box.w * 0.045) / 4;
        const kx = cx + i * (kw + box.w * 0.015);
        ctx.fillStyle = '#f5f7f8';
        ctx.fillRect(kx, box.y + box.h * 0.06, kw, box.h * 0.2);
        ctx.fillStyle = cols[i];
        ctx.fillRect(kx, box.y + box.h * 0.06, kw, 4);
        ctx.fillStyle = '#183642';
        ctx.font = `700 ${Math.max(8, Math.round(box.h * 0.055))}px "Barlow Condensed", sans-serif`;
        ctx.fillText(vals[i], kx + kw * 0.08, box.y + box.h * 0.17);
      }
      // Product grid
      const py = box.y + box.h * 0.33;
      const ph = box.h * 0.6;
      const cardColors = ['#e8f2f5', '#f7ecee', '#f7f3df', '#e5eef0', '#f0ecf7', '#ebf4ee'];
      for (let i = 0; i < 6; i += 1) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const pw = (cw - box.w * 0.03) / 3;
        const cardH = (ph - box.h * 0.04) / 2;
        const px = cx + col * (pw + box.w * 0.015);
        const cardY = py + row * (cardH + box.h * 0.04);
        ctx.fillStyle = cardColors[i];
        ctx.fillRect(px, cardY, pw, cardH * 0.62);
        ctx.fillStyle = cols[i % 4];
        ctx.beginPath();
        ctx.arc(px + pw * 0.5, cardY + cardH * 0.31, Math.min(pw, cardH) * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2d2926';
        ctx.fillRect(px + 6, cardY + cardH * 0.72, pw * 0.65, 5);
        ctx.fillStyle = '#2295b7';
        ctx.fillRect(px + 6, cardY + cardH * 0.85, pw * 0.36, 4);
      }
      break;
    }

    case 'umrah': {
      const box = drawWindowChrome(ctx, w, h, '#f2ead7', '#26382f', 'Umrah Travel · Packages & Booking Engine', '#d4c14f');
      // Warm architectural hero
      const heroH = box.h * 0.44;
      const grad = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + heroH);
      grad.addColorStop(0, '#1c3a32');
      grad.addColorStop(1, '#3b6a58');
      ctx.fillStyle = grad;
      ctx.fillRect(box.x, box.y, box.w, heroH);
      // Geometric arch motif
      ctx.strokeStyle = 'rgba(212,193,79,0.75)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        const ax = box.x + box.w * (0.68 + i * 0.085);
        ctx.beginPath();
        ctx.arc(ax, box.y + heroH * 0.52, heroH * 0.24, Math.PI, 0);
        ctx.lineTo(ax + heroH * 0.24, box.y + heroH);
        ctx.moveTo(ax - heroH * 0.24, box.y + heroH * 0.52);
        ctx.lineTo(ax - heroH * 0.24, box.y + heroH);
        ctx.stroke();
      }
      ctx.fillStyle = '#f8f3e4';
      ctx.font = `700 ${Math.max(12, Math.round(box.h * 0.11))}px "Playfair Display", Georgia, serif`;
      ctx.fillText('Sacred Journeys, Clear Itineraries', box.x + box.w * 0.05, box.y + heroH * 0.44);
      ctx.fillStyle = '#d4c14f';
      ctx.fillRect(box.x + box.w * 0.05, box.y + heroH * 0.62, box.w * 0.22, heroH * 0.18);

      // 3 Departure Cards
      const cy = box.y + heroH + box.h * 0.08;
      const cw = (box.w * 0.9 - box.w * 0.04) / 3;
      const ch = box.h * 0.4;
      ['9-DAY REGULAR', '12-DAY RAMADAN', '14-DAY VIP'].forEach((lbl, i) => {
        const cx = box.x + box.w * 0.05 + i * (cw + box.w * 0.02);
        ctx.fillStyle = '#faf7f0';
        ctx.fillRect(cx, cy, cw, ch);
        ctx.strokeStyle = '#d4c14f';
        ctx.strokeRect(cx, cy, cw, ch);
        ctx.fillStyle = '#26382f';
        ctx.fillRect(cx, cy, cw, ch * 0.22);
        ctx.fillStyle = '#f8f3e4';
        ctx.font = `700 ${Math.max(7, Math.round(box.h * 0.045))}px "Barlow Condensed", sans-serif`;
        ctx.fillText(lbl, cx + 8, cy + ch * 0.12);
        ctx.fillStyle = '#47564e';
        for (let r = 0; r < 3; r += 1) {
          ctx.fillRect(cx + 8, cy + ch * (0.36 + r * 0.14), cw * (0.78 - r * 0.12), 5);
        }
        ctx.fillStyle = '#2295b7';
        ctx.fillRect(cx + 8, cy + ch * 0.78, cw * 0.45, ch * 0.12);
      });
      break;
    }

    case 'wimas': {
      const box = drawWindowChrome(ctx, w, h, '#dce8ed', '#0e2d3c', 'WIMAS · Komdigi Warehouse Inventory & Audit', '#2295b7');
      const pad = box.w * 0.04;
      // Top Audit Summary
      const labels = ['UNIT TRACKING', 'CHECKED OUT', 'AUDIT PASSED', 'SURVEY GEAR'];
      const tones = ['#0e4f6b', '#d4c14f', '#2e8b57', '#2295b7'];
      for (let i = 0; i < 4; i += 1) {
        const bw = (box.w - pad * 2 - pad * 0.9) / 4;
        const bx = box.x + pad + i * (bw + pad * 0.3);
        ctx.fillStyle = '#f0f5f7';
        ctx.fillRect(bx, box.y + box.h * 0.06, bw, box.h * 0.22);
        ctx.fillStyle = tones[i];
        ctx.fillRect(bx, box.y + box.h * 0.06, 5, box.h * 0.22);
        ctx.fillStyle = '#0e2d3c';
        ctx.font = `700 ${Math.max(8, Math.round(box.h * 0.05))}px "Barlow Condensed", sans-serif`;
        ctx.fillText(labels[i], bx + 11, box.y + box.h * 0.14);
        ctx.font = `700 ${Math.max(11, Math.round(box.h * 0.085))}px "Barlow Condensed", sans-serif`;
        ctx.fillText(['428', '37', '99.4%', '16 KITS'][i], bx + 11, box.y + box.h * 0.23);
      }
      // Inventory Data Table
      const ty = box.y + box.h * 0.35;
      const th = box.h * 0.58;
      ctx.fillStyle = '#0e2d3c';
      ctx.fillRect(box.x + pad, ty, box.w - pad * 2, th * 0.15);
      for (let r = 0; r < 5; r += 1) {
        const ry = ty + th * (0.17 + r * 0.16);
        ctx.fillStyle = r % 2 === 0 ? '#ffffff' : '#f2f6f8';
        ctx.fillRect(box.x + pad, ry, box.w - pad * 2, th * 0.14);
        ctx.fillStyle = '#1d3540';
        ctx.fillRect(box.x + pad + 10, ry + th * 0.05, box.w * 0.14, 5);
        ctx.fillRect(box.x + pad + box.w * 0.22, ry + th * 0.05, box.w * 0.28, 5);
        ctx.fillStyle = r === 2 ? '#d4c14f' : '#2e8b57';
        ctx.fillRect(box.x + pad + box.w * 0.58, ry + th * 0.035, box.w * 0.12, th * 0.07);
        ctx.fillStyle = '#2295b7';
        ctx.fillRect(box.x + pad + box.w * 0.76, ry + th * 0.05, box.w * 0.1, 5);
      }
      break;
    }

    case 'tiktok': {
      const box = drawWindowChrome(ctx, w, h, '#221c22', '#121013', 'TikTok Analytics · Report Aggregator', '#e791ad');
      ctx.fillStyle = '#181519';
      ctx.fillRect(box.x, box.y, box.w, box.h);
      const pad = box.w * 0.05;
      // Glowing dual-tone area chart
      const gx = box.x + pad;
      const gy = box.y + box.h * 0.16;
      const gw = box.w * 0.58;
      const gh = box.h * 0.68;
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i <= 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx, gy + (gh * i) / 4);
        ctx.lineTo(gx + gw, gy + (gh * i) / 4);
        ctx.stroke();
      }
      const pts = [0.72, 0.58, 0.64, 0.36, 0.42, 0.22, 0.28, 0.12];
      ctx.beginPath();
      pts.forEach((p, i) => {
        const px = gx + (gw * i) / (pts.length - 1);
        const py = gy + gh * p;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = '#62bddb';
      ctx.lineWidth = 3;
      ctx.stroke();

      const pts2 = [0.85, 0.75, 0.7, 0.54, 0.48, 0.39, 0.32, 0.26];
      ctx.beginPath();
      pts2.forEach((p, i) => {
        const px = gx + (gw * i) / (pts2.length - 1);
        const py = gy + gh * p;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = '#e791ad';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Right summary cards
      const rx = gx + gw + pad * 0.6;
      const rw = box.x + box.w - rx - pad;
      ['VIEWS · 2.4M', 'ENGAGE · 8.6%', 'REPORTS · AUTO'].forEach((t, i) => {
        const ry = gy + i * (gh * 0.34);
        ctx.fillStyle = '#252028';
        ctx.fillRect(rx, ry, rw, gh * 0.28);
        ctx.fillStyle = i % 2 === 0 ? '#e791ad' : '#62bddb';
        ctx.fillRect(rx, ry, rw, 3);
        ctx.fillStyle = '#f3efe8';
        ctx.font = `700 ${Math.max(8, Math.round(box.h * 0.055))}px "Barlow Condensed", sans-serif`;
        ctx.fillText(t, rx + 10, ry + gh * 0.14);
      });
      break;
    }

    case 'retail': {
      const box = drawWindowChrome(ctx, w, h, '#eee8d5', '#2d2926', 'Retail Analytics · Store Performance', '#d4c14f');
      const pad = box.w * 0.045;
      // Bar chart across branches
      const bars = [0.62, 0.88, 0.51, 0.79, 0.94, 0.68, 0.74, 0.83];
      const by = box.y + box.h * 0.14;
      const bh = box.h * 0.56;
      const bw = (box.w - pad * 2) / bars.length;
      bars.forEach((v, i) => {
        const x = box.x + pad + i * bw + bw * 0.16;
        const wBar = bw * 0.68;
        const hBar = bh * v;
        ctx.fillStyle = i === 4 ? '#c45f86' : i % 2 === 0 ? '#d4c14f' : '#2295b7';
        ctx.fillRect(x, by + bh - hBar, wBar, hBar);
      });
      ctx.strokeStyle = '#2d2926';
      ctx.beginPath();
      ctx.moveTo(box.x + pad, by + bh);
      ctx.lineTo(box.x + box.w - pad, by + bh);
      ctx.stroke();

      // Bottom branch pills
      const py = by + bh + box.h * 0.09;
      for (let i = 0; i < 3; i += 1) {
        const pw = (box.w - pad * 2 - pad * 0.6) / 3;
        const px = box.x + pad + i * (pw + pad * 0.3);
        ctx.fillStyle = '#f4f0e8';
        ctx.fillRect(px, py, pw, box.h * 0.15);
        ctx.fillStyle = '#2d2926';
        ctx.font = `700 ${Math.max(8, Math.round(box.h * 0.048))}px "Barlow Condensed", sans-serif`;
        ctx.fillText(['SEMARANG HQ +14%', 'JAKARTA +22%', 'BANDUNG +9%'][i], px + 10, py + box.h * 0.08);
      }
      break;
    }

    case 'rmo': {
      const box = drawWindowChrome(ctx, w, h, '#f2e0e7', '#4a1d31', 'RMO 2024 · Official Olympiad & Registration', '#c45f86');
      // Split desktop + mobile-first phone frame
      const grad = ctx.createLinearGradient(box.x, box.y, box.x + box.w * 0.65, box.y + box.h);
      grad.addColorStop(0, '#6a2342');
      grad.addColorStop(1, '#c45f86');
      ctx.fillStyle = grad;
      ctx.fillRect(box.x, box.y, box.w * 0.62, box.h);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.max(14, Math.round(box.h * 0.16))}px "Playfair Display", Georgia, serif`;
      ctx.fillText('RMO 2024', box.x + box.w * 0.06, box.y + box.h * 0.36);
      ctx.font = `700 ${Math.max(9, Math.round(box.h * 0.055))}px "Barlow Condensed", sans-serif`;
      ctx.fillText('FK UNIMUS · MEDICAL OLYMPIAD', box.x + box.w * 0.06, box.y + box.h * 0.5);
      ctx.fillStyle = '#e4d265';
      ctx.fillRect(box.x + box.w * 0.06, box.y + box.h * 0.62, box.w * 0.24, box.h * 0.14);

      // Mobile registration card preview on right
      const mx = box.x + box.w * 0.67;
      const my = box.y + box.h * 0.08;
      const mw = box.w * 0.28;
      const mh = box.h * 0.84;
      ctx.fillStyle = '#2d2926';
      ctx.fillRect(mx, my, mw, mh);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx + 6, my + 12, mw - 12, mh - 24);
      ctx.fillStyle = '#c45f86';
      ctx.fillRect(mx + 12, my + 22, mw - 24, mh * 0.14);
      for (let f = 0; f < 4; f += 1) {
        ctx.fillStyle = '#ece8e1';
        ctx.fillRect(mx + 12, my + mh * (0.32 + f * 0.11), mw - 24, mh * 0.07);
      }
      ctx.fillStyle = '#2295b7';
      ctx.fillRect(mx + 12, my + mh * 0.78, mw - 24, mh * 0.1);
      break;
    }
  }
  ctx.restore();
}
