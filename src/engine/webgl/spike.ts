/**
 * WebGL2 Engine #4 — 3D Crumpled Paper Balls & Steel Spike (404 Page + Colophon Throw Handoff)
 * Features:
 *  - Vertex shader morphing (uOpen: 0 crumpled ball -> 1 flattened sheet), unfolding edges/corners FIRST and center LAST
 *  - Fragment shader Delaunay-like faceted flat triangular creases (flatAt) + hand-flattened swell
 *  - Inter-ball soft ambient shadowing (uBalls[8]) + brushed steel copy spike
 *  - 20-tap Fibonacci spiral bokeh DoF post-processing
 *  - Interactive drag, throw, bounce, collision, and tap-to-flatten-and-read!
 */
import { ROLL_PAGES } from '../../data/pages';
import { clamp, colorToRgb01, degToRad, getCssVar, isMotionOn, isNightEdition } from '../core/motion';
import { setHalftonePose } from '../halftone/renderer';
import { buildViewMatrix, compileProgram, qFromAxisAngle, qMul, qNorm, qSlerp, vSub, type Quat, type Vec3 } from './math';

export interface PendingThrowPayload {
  print: HTMLCanvasElement;
  box: { left: number; top: number; width: number; height: number };
}

let pendingThrow: PendingThrowPayload | null = null;
export function setPendingThrow(payload: PendingThrowPayload | null): void {
  pendingThrow = payload;
}

const BALL_R = 0.28;

const SPIKE_VERT = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aUV;
uniform mat4 uView;
uniform highp int uKind;   // 0 floor, 1 steel, 2 paper
uniform vec3 uPlace;
uniform highp vec4 uTurn;
uniform highp float uOpen; // 0 crumpled ball, 1 smoothed flat sheet
uniform highp float uSeed;
uniform vec2 uShape;
out vec3 vPlace;
out vec3 vNormal;
out vec2 vUV;

vec3 hash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}

float cells(vec3 p) {
  vec3 n = floor(p);
  vec3 f = fract(p);
  float d = 8.0;
  for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++)
      for (int z = -1; z <= 1; z++) {
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 o = hash3(n + g);
        vec3 r = g + o - f;
        d = min(d, dot(r, r));
      }
  return sqrt(d);
}

vec3 turned(vec3 v, vec4 q) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

void main() {
  vUV = aUV;
  if (uKind != 2) {
    vPlace = aPosition;
    vNormal = aNormal;
    gl_Position = uView * vec4(vPlace, 1.0);
    return;
  }

  vec2 across = aUV - 0.5;
  vec3 lying = vec3(across.x * 0.92 * uShape.x, -across.y * 1.18 * uShape.y, 0.0);

  // Fold UV plane into octahedral sphere direction for realistic crumpled paper ball
  vec2 oct = across * 2.0;
  vec3 way = vec3(oct.x, -oct.y, 1.0 - abs(oct.x) - abs(oct.y));
  if (way.z < 0.0) {
    way.xy = (1.0 - abs(way.yx)) * vec2(way.x < 0.0 ? -1.0 : 1.0, way.y < 0.0 ? -1.0 : 1.0);
  }
  way = normalize(way);
  float dent = cells(way * 2.7 + uSeed * 7.31);
  float small = cells(way * 6.3 + uSeed * 3.17);
  vec3 ball = way * ${BALL_R.toFixed(3)} * (1.06 - 0.36 * dent - 0.1 * small);

  // Edges/corners unfold first, middle unfolds last!
  float late = 0.4 * (1.0 - min(1.0, length(across) * 1.7)) + 0.1 * dent;
  float share = clamp(uOpen * 1.5 - late, 0.0, 1.0);
  share = share * share * (3.0 - 2.0 * share);

  vec3 local = mix(ball, lying, share);
  vPlace = uPlace + turned(local, uTurn);
  vNormal = turned(mix(way, vec3(0.0, 0.0, 1.0), share), uTurn);
  gl_Position = uView * vec4(vPlace, 1.0);
}`;

const SPIKE_FRAG = `#version 300 es
precision highp float;
in vec3 vPlace;
in vec3 vNormal;
in vec2 vUV;
uniform sampler2D uPrint;
uniform highp int uKind;
uniform int uSelf;
uniform highp float uOpen;
uniform highp float uSeed;
uniform highp vec4 uTurn;
uniform vec2 uShape;
uniform vec3 uEye;
uniform vec3 uGround;
uniform float uNight;
uniform float uHeld;
uniform float uReach;
uniform vec4 uBalls[8];
uniform int uCount;
out vec4 colour;

const vec3 LIGHT = normalize(vec3(0.22, 0.86, 0.42));

float grain(vec2 at) {
  return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
}
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float hash1(vec2 p) {
  return fract(sin(dot(p, vec2(41.37, 289.13))) * 43758.5453);
}
vec3 turned(vec3 v, vec4 q) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}

// Smooth unevenness left in a sheet flattened by hand
float swell(vec2 p) {
  vec2 w = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash2(w).x, hash2(w + vec2(1.0, 0.0)).x, f.x),
    mix(hash2(w + vec2(0.0, 1.0)).x, hash2(w + vec2(1.0, 1.0)).x, f.x),
    f.y
  );
}

// Triangular net of creases (straight folds meeting at knots with flat tilted triangles between)
struct Flat { vec2 slope; float edge; };
vec3 knot(vec2 g, float seed) {
  vec2 j = hash2(g + seed * 13.7);
  return vec3(g + (j - 0.5) * 0.78, hash1(g + seed * 7.1) - 0.5);
}
bool onFlat(vec2 p, vec3 a, vec3 b, vec3 c, inout Flat f) {
  vec2 e0 = b.xy - a.xy;
  vec2 e1 = c.xy - b.xy;
  vec2 e2 = a.xy - c.xy;
  float s = sign(e0.x * (c.y - a.y) - e0.y * (c.x - a.x));
  float w0 = (e0.x * (p.y - a.y) - e0.y * (p.x - a.x)) * s;
  float w1 = (e1.x * (p.y - b.y) - e1.y * (p.x - b.x)) * s;
  float w2 = (e2.x * (p.y - c.y) - e2.y * (p.x - c.x)) * s;
  if (min(w0, min(w1, w2)) < -1e-4) return false;
  vec2 u = b.xy - a.xy;
  vec2 v = c.xy - a.xy;
  float det = u.x * v.y - u.y * v.x;
  f.slope = abs(det) > 1e-5 ? vec2((b.z - a.z) * v.y - (c.z - a.z) * u.y, (c.z - a.z) * u.x - (b.z - a.z) * v.x) / det : vec2(0.0);
  float st = length(f.slope);
  if (st > 1.0) f.slope /= st;
  f.edge = min(w0 / length(e0), min(w1 / length(e1), w2 / length(e2)));
  return true;
}

Flat flatAt(vec2 p, float seed) {
  vec2 c = floor(p);
  Flat res;
  res.slope = vec2(0.0);
  res.edge = 1.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 g = c + vec2(float(dx), float(dy));
      vec3 k00 = knot(g, seed);
      vec3 k10 = knot(g + vec2(1.0, 0.0), seed);
      vec3 k01 = knot(g + vec2(0.0, 1.0), seed);
      vec3 k11 = knot(g + vec2(1.0, 1.0), seed);
      if (onFlat(p, k00, k10, k11, res)) return res;
      if (onFlat(p, k00, k11, k01, res)) return res;
    }
  }
  return res;
}

void main() {
  vec3 toEye = normalize(uEye - vPlace);
  vec3 shade;

  if (uKind == 0) {
    // Desk floor with radial lamp pool + soft AO from every crumpled ball
    float pool = 0.25 + 0.75 * exp(-dot(vPlace.xz, vPlace.xz) * 0.24);
    float shadow = 1.0;
    for (int i = 0; i < 8; i++) {
      if (i >= uCount) break;
      vec3 bp = uBalls[i].xyz;
      float d = length(vPlace.xz - bp.xz);
      float h = max(0.0, bp.y - ${BALL_R.toFixed(3)});
      float r = (${BALL_R.toFixed(3)} + h * 0.45) * (1.0 + uBalls[i].w * 0.35);
      shadow *= 1.0 - (0.58 * exp(-h * 1.4)) * smoothstep(r * 1.45, 0.0, d);
    }
    // Spike base shadow
    shadow *= 1.0 - 0.52 * smoothstep(0.55, 0.0, length(vPlace.xz));
    vec3 base = mix(vec3(0.11, 0.105, 0.098), uGround * 0.34, 1.0 - uNight * 0.4);
    shade = base * pool * shadow * (1.0 - uHeld * 0.55);
  } else if (uKind == 1) {
    // Polished steel editor's copy spike
    vec3 n = normalize(vNormal);
    vec3 refl = reflect(-toEye, n);
    float lamp = smoothstep(0.45, 0.92, refl.y);
    float fres = pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 3.0);
    shade = (vec3(0.08, 0.08, 0.085) + lamp * vec3(1.0, 0.96, 0.9) * 0.85 + fres * 0.18) * (1.0 - uHeld * 0.55);
  } else {
    // Paper sheet with procedural faceted creases!
    vec2 cp = vUV * vec2(4.6, 5.8) * uShape;
    Flat fl = flatAt(cp, uSeed);
    float sw = (swell(cp * 0.55) - 0.5) * 0.3;
    float creaseAmt = mix(1.0, 0.26, uOpen);
    vec3 localN = normalize(vec3(fl.slope.x * creaseAmt + sw * 0.25, fl.slope.y * creaseAmt + sw * 0.25, 1.0));
    vec3 n = normalize(mix(normalize(vNormal), turned(localN, uTurn), 0.72));
    if (!gl_FrontFacing) n = -n;

    vec3 inkTex = texture(uPrint, vUV).rgb;
    if (!gl_FrontFacing) inkTex = mix(inkTex, uGround * 0.84, 0.72);
    float lit = 0.42 + 0.58 * clamp(dot(n, LIGHT), 0.0, 1.0);
    float foldLine = smoothstep(0.045, 0.0, fl.edge) * mix(0.22, 0.09, uOpen);
    float fibre = (grain(vUV * 420.0) - 0.5) * 0.025;
    shade = (inkTex - foldLine + fibre) * mix(lit, 0.72 + 0.28 * lit, uOpen);
  }

  float dist = clamp(length(uEye - vPlace) / uReach, 0.0, 1.0);
  colour = vec4(shade, dist);
}`;

const SPIKE_POST_VERT = `#version 300 es
in vec2 aCorner;
void main() {
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

const SPIKE_POST_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec2 uSize;
uniform float uFocus;
uniform float uAperture;
uniform float uTime;
out vec4 colour;

float grain(vec2 at) {
  return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec4 sharp = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0);
  float blur = min(abs(sharp.a - uFocus) * uAperture, 16.0);
  vec3 sum = sharp.rgb;
  float count = 1.0;
  if (blur > 0.6) {
    float turn = grain(gl_FragCoord.xy) * 6.2831853;
    for (int tap = 1; tap <= 18; tap++) {
      float radius = sqrt(float(tap) / 18.0) * blur;
      float angle = float(tap) * 2.3999632 + turn;
      sum += texture(uScene, (gl_FragCoord.xy + radius * vec2(cos(angle), sin(angle))) / uSize).rgb;
      count += 1.0;
    }
  }
  vec3 seen = sum / count;
  vec2 c = gl_FragCoord.xy / uSize - 0.5;
  float vig = 1.0 - smoothstep(0.4, 0.98, length(c)) * 0.45;
  seen += (grain(gl_FragCoord.xy + uTime) - 0.5) * 0.03;
  colour = vec4(seen * vig, 1.0);
}`;

function buildSheetMesh(cols = 22, rows = 26): Float32Array {
  const out: number[] = [];
  const push = (u: number, v: number) => out.push(0, 0, 0, 0, 0, 1, u, v);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const u0 = c / cols;
      const u1 = (c + 1) / cols;
      const v0 = r / rows;
      const v1 = (r + 1) / rows;
      push(u0, v0); push(u1, v0); push(u1, v1);
      push(u0, v0); push(u1, v1); push(u0, v1);
    }
  }
  return new Float32Array(out);
}

function buildSpikeMesh(): Float32Array {
  const out: number[] = [];
  const segs = 28;
  const addCone = (y0: number, r0: number, y1: number, r1: number) => {
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const b = ((i + 1) / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const cb = Math.cos(b), sb = Math.sin(b);
      const slope = (r0 - r1) / Math.max(0.001, y1 - y0);
      const nl = Math.hypot(1, slope);
      const ny = slope / nl;
      const nr = 1 / nl;
      out.push(
        ca * r0, y0, sa * r0, ca * nr, ny, sa * nr, 0, 0,
        cb * r0, y0, sb * r0, cb * nr, ny, sb * nr, 1, 0,
        cb * r1, y1, sb * r1, cb * nr, ny, sb * nr, 1, 1,
        ca * r0, y0, sa * r0, ca * nr, ny, sa * nr, 0, 0,
        cb * r1, y1, sb * r1, cb * nr, ny, sb * nr, 1, 1,
        ca * r1, y1, sa * r1, ca * nr, ny, sa * nr, 0, 1,
      );
    }
  };
  // Weighted metal base + needle spike
  addCone(0, 0.34, 0.08, 0.28);
  addCone(0.08, 0.28, 0.12, 0.04);
  addCone(0.12, 0.032, 0.92, 0.004);
  return new Float32Array(out);
}

function makeMiniSheetTexture(gl: WebGL2RenderingContext, title: string, pageLabel: string, accent: string, customCanvas?: HTMLCanvasElement): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  let src = customCanvas;
  if (!src) {
    src = document.createElement('canvas');
    src.width = 512;
    src.height = 640;
    const ctx = src.getContext('2d')!;
    const paper = getCssVar('--paper') || '#eeeae3';
    const ink = getCssVar('--ink') || '#2d2926';
    const soft = getCssVar('--ink-soft') || '#58544e';
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 512, 640);
    ctx.fillStyle = accent;
    ctx.fillRect(36, 36, 150, 22);
    ctx.fillStyle = ink;
    ctx.font = '700 28px "Playfair Display", Georgia, serif';
    ctx.fillText('Erdin Putra', 36, 102);
    ctx.font = '700 18px "Barlow Condensed", sans-serif';
    ctx.fillStyle = soft;
    ctx.fillText(pageLabel.toUpperCase(), 36, 134);
    ctx.fillStyle = ink;
    ctx.fillRect(36, 150, 440, 4);
    ctx.fillRect(36, 158, 440, 1.5);
    ctx.font = '400 44px "Instrument Serif", Georgia, serif';
    const words = title.split(' ');
    let line = '';
    let y = 220;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 436 && line) {
        ctx.fillText(line, 36, y);
        line = w;
        y += 48;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, 36, y);

    // Simulated newsprint body columns
    ctx.fillStyle = soft;
    for (let col = 0; col < 2; col += 1) {
      const cx = 36 + col * 228;
      for (let r = 0; r < 14; r += 1) {
        const len = r % 5 === 4 ? 140 : 204;
        ctx.fillRect(cx, 370 + r * 16, len, 6);
      }
    }
    ctx.strokeStyle = ink;
    ctx.strokeRect(20, 20, 472, 600);
  }

  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (!customCanvas) {
    src.width = 0;
    src.height = 0;
  }
  return tex;
}

export function initSpike404(scope: ParentNode = document, onRead?: (href: string) => void): () => void {
  const host = scope.querySelector<HTMLElement>('[data-spike]');
  const basket = scope.querySelector<HTMLElement>('[data-basket]');
  if (!host) return () => {};

  // Non-WebGL / reduced-motion fallback (halftone crumpled sheets in basket)
  const runFallback = () => {
    if (!basket) return () => {};
    basket.setAttribute('data-live', '');
    const items = [...basket.querySelectorAll<HTMLElement>('[data-spiked]')].map((el, i) => ({
      el,
      canvas: el.querySelector<HTMLCanvasElement>('canvas[data-halftone="spiked"]'),
      btn: el.querySelector<HTMLButtonElement>('.basket__ball'),
      seed: i + 1,
      flat: 0,
      to: 0,
      raf: 0,
    }));
    items.forEach((it) => {
      if (it.canvas) setHalftonePose(it.canvas, { turn: 0, open: 0, tilt: 0, seed: it.seed });
    });
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest('.basket__ball');
      const it = items.find((x) => x.btn === btn);
      if (!it) return;
      it.to = it.to > 0.5 ? 0 : 1;
      let last = performance.now();
      const step = (now: number) => {
        const dt = Math.min(50, now - last);
        last = now;
        const speed = it.to > it.flat ? dt / 820 : dt / 420;
        it.flat = it.to > it.flat ? Math.min(1, it.flat + speed) : Math.max(0, it.flat - speed);
        if (it.canvas) setHalftonePose(it.canvas, { turn: 0, open: it.flat, tilt: 0, seed: it.seed });
        it.el.toggleAttribute('data-flat', it.flat > 0.86);
        if (it.flat !== it.to) it.raf = requestAnimationFrame(step);
      };
      cancelAnimationFrame(it.raf);
      it.raf = requestAnimationFrame(step);
    };
    basket.addEventListener('click', onClick);
    return () => {
      items.forEach((it) => cancelAnimationFrame(it.raf));
      basket.removeEventListener('click', onClick);
    };
  };

  if (!isMotionOn()) return runFallback();

  const canvas = document.createElement('canvas');
  canvas.className = 'spike__scene';
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return runFallback();

  const prog = compileProgram(gl, SPIKE_VERT, SPIKE_FRAG, 'spike');
  const post = compileProgram(gl, SPIKE_POST_VERT, SPIKE_POST_FRAG, 'spike-post');
  if (!prog || !post) return runFallback();

  host.prepend(canvas);
  host.setAttribute('data-live', '');

  const makeVao = (data: Float32Array) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [name, sz, off] of [
      ['aPosition', 3, 0],
      ['aNormal', 3, 12],
      ['aUV', 2, 24],
    ] as const) {
      const loc = gl.getAttribLocation(prog.program, name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, sz, gl.FLOAT, false, 32, off);
      }
    }
    return { vao, count: data.length / 8 };
  };

  const floorData = new Float32Array([
    -9, 0, 9, 0, 1, 0, 0, 0,
     9, 0, 9, 0, 1, 0, 1, 0,
     9, 0, -9, 0, 1, 0, 1, 1,
    -9, 0, 9, 0, 1, 0, 0, 0,
     9, 0, -9, 0, 1, 0, 1, 1,
    -9, 0, -9, 0, 1, 0, 0, 1,
  ]);
  const floorVao = makeVao(floorData);
  const spikeVao = makeVao(buildSpikeMesh());
  const sheetVao = makeVao(buildSheetMesh(22, 26));

  const postVao = gl.createVertexArray();
  gl.bindVertexArray(postVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const cLoc = gl.getAttribLocation(post.program, 'aCorner');
  gl.enableVertexAttribArray(cLoc);
  gl.vertexAttribPointer(cLoc, 2, gl.FLOAT, false, 0, 0);

  // Offscreen FBO
  const sceneTex = gl.createTexture();
  const depthRb = gl.createRenderbuffer();
  const fbo = gl.createFramebuffer();
  let vw = 1;
  let vh = 1;
  let dpr = 1;

  const resize = () => {
    vw = Math.max(1, host.clientWidth);
    vh = Math.max(1, host.clientHeight);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
  };
  resize();

  const colors = ['#2d2926', '#2295b7', '#c45f86', '#d4c14f', '#2295b7', '#2295b7', '#c45f86'];
  const thrown = pendingThrow;
  pendingThrow = null;

  interface Ball {
    meta: (typeof ROLL_PAGES)[number];
    pos: Vec3;
    vel: Vec3;
    rot: Quat;
    spin: Vec3;
    open: number;
    seed: number;
    tex: WebGLTexture | null;
    shape: [number, number];
  }

  const balls: Ball[] = ROLL_PAGES.map((meta, i) => {
    const angle = (i / ROLL_PAGES.length) * Math.PI * 2 + 0.4;
    const rad = 0.78 + (i % 3) * 0.28;
    const isThrown = thrown && i === ROLL_PAGES.length - 1;
    const tex = makeMiniSheetTexture(
      gl,
      meta.headline,
      meta.pageLabel,
      colors[i],
      isThrown ? thrown.print : undefined,
    );
    return {
      meta,
      pos: isThrown ? [0, 1.5, 1.8] : [Math.cos(angle) * rad, 1.1 + i * 0.25, Math.sin(angle) * rad],
      vel: isThrown ? [0.25, 1.1, -3.2] : [(Math.random() - 0.5) * 0.7, 0, (Math.random() - 0.5) * 0.7],
      rot: qNorm(qFromAxisAngle([Math.random(), Math.random(), Math.random()], Math.random() * 6)),
      spin: [(Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5],
      open: isThrown ? 0.85 : 0,
      seed: i * 1.73 + 0.5,
      tex,
      shape: [1, 1],
    };
  });

  if (thrown) {
    thrown.print.width = 0;
    thrown.print.height = 0;
  }

  const readCard = host.querySelector<HTMLElement>('[data-spike-read]');
  const readPage = readCard?.querySelector<HTMLElement>('[data-spike-page]');
  const readLink = readCard?.querySelector<HTMLAnchorElement>('[data-spike-link]');
  const readBack = readCard?.querySelector<HTMLButtonElement>('[data-spike-back]');

  let selected = -1;
  let heldAmt = 0;
  let dragged = -1;
  let dragStart = { x: 0, y: 0 };
  let dragLast = { x: 0, y: 0 };
  let dragMoved = false;

  const eye: Vec3 = [0, 1.55, 3.05];
  const target: Vec3 = [0, 0.26, 0];
  const fov = degToRad(38);
  const reach = 9.0;

  const projectToScreen = (p: Vec3, mat: Float32Array) => {
    const w = mat[3] * p[0] + mat[7] * p[1] + mat[11] * p[2] + mat[15];
    if (w <= 0) return null;
    const x = ((mat[0] * p[0] + mat[4] * p[1] + mat[8] * p[2] + mat[12]) / w * 0.5 + 0.5) * vw;
    const y = (0.5 - (mat[1] * p[0] + mat[5] * p[1] + mat[9] * p[2] + mat[13]) / w * 0.5) * vh;
    return { x, y, w };
  };

  const pickBall = (clientX: number, clientY: number) => {
    const r = canvas.getBoundingClientRect();
    const mx = clientX - r.left;
    const my = clientY - r.top;
    const mat = buildViewMatrix(eye, target, 0, fov, vw / vh, 0.1, 20);
    let best = -1;
    let bestDist = Infinity;
    balls.forEach((b, i) => {
      const s = projectToScreen(b.pos, mat);
      if (!s) return;
      const radPx = (BALL_R * vh) / (s.w * Math.tan(fov / 2)) * 0.85;
      const d = Math.hypot(mx - s.x, my - s.y);
      if (d <= Math.max(32, radPx) && s.w < bestDist) {
        bestDist = s.w;
        best = i;
      }
    });
    return best;
  };

  const setSelected = (idx: number) => {
    selected = idx;
    const isReading = idx >= 0;
    host.toggleAttribute('data-reading', isReading);
    if (readCard) readCard.hidden = !isReading;
    if (isReading && readPage && readLink) {
      const meta = balls[idx].meta;
      readPage.textContent = meta.pageLabel;
      readLink.textContent = `Read "${meta.headline}" ☞`;
      readLink.href = meta.path;
    }
  };

  readBack?.addEventListener('click', () => setSelected(-1));
  readLink?.addEventListener('click', (e) => {
    if (onRead && selected >= 0) {
      e.preventDefault();
      onRead(balls[selected].meta.path);
    }
  });

  const onDown = (e: PointerEvent) => {
    if (selected >= 0) {
      setSelected(-1);
      return;
    }
    const idx = pickBall(e.clientX, e.clientY);
    if (idx < 0) return;
    dragged = idx;
    dragMoved = false;
    dragStart = { x: e.clientX, y: e.clientY };
    dragLast = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    balls[idx].vel = [0, 0, 0];
  };

  const onMove = (e: PointerEvent) => {
    if (dragged < 0) return;
    const dx = e.clientX - dragLast.x;
    const dy = e.clientY - dragLast.y;
    if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 8) dragMoved = true;
    dragLast = { x: e.clientX, y: e.clientY };
    const b = balls[dragged];
    b.pos[0] = clamp(b.pos[0] + dx * 0.0085, -1.9, 1.9);
    b.pos[2] = clamp(b.pos[2] + dy * 0.0085, -1.5, 1.6);
    b.pos[1] = Math.max(0.55, b.pos[1]);
    b.vel = [clamp(dx * 0.24, -6, 6), 1.4, clamp(dy * 0.24, -6, 6)];
    b.spin = [dy * 0.25, -dx * 0.25, (dx - dy) * 0.12];
  };

  const onUp = () => {
    if (dragged < 0) return;
    const idx = dragged;
    dragged = -1;
    if (!dragMoved) setSelected(idx);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && selected >= 0) setSelected(-1);
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', onKey);

  window.setTimeout(() => host.setAttribute('data-ready', ''), 200);

  let alive = true;
  let raf = 0;
  let lastT = 0;
  const ballUniform = new Float32Array(32);

  // Facing camera quaternion for opened sheet
  const readQuat = qFromAxisAngle([1, 0, 0], -0.34);
  const readPos: Vec3 = [0, 0.96, 1.28];

  const tick = (now: number) => {
    if (!alive) return;
    const dt = Math.min(0.035, lastT ? (now - lastT) / 1000 : 1 / 60);
    lastT = now;

    heldAmt += ((selected >= 0 ? 1 : 0) - heldAmt) * Math.min(1, dt * 6);

    // Integrate 3D ball physics
    balls.forEach((b, i) => {
      if (i === selected) {
        b.open += (1 - b.open) * Math.min(1, dt * 5.2);
        b.pos[0] += (readPos[0] - b.pos[0]) * Math.min(1, dt * 7);
        b.pos[1] += (readPos[1] - b.pos[1]) * Math.min(1, dt * 7);
        b.pos[2] += (readPos[2] - b.pos[2]) * Math.min(1, dt * 7);
        b.rot = qSlerp(b.rot, readQuat, Math.min(1, dt * 7));
        return;
      }

      b.open += (0 - b.open) * Math.min(1, dt * 6.5);
      if (i === dragged) return;

      b.vel[1] -= 7.8 * dt;
      b.pos[0] += b.vel[0] * dt;
      b.pos[1] += b.vel[1] * dt;
      b.pos[2] += b.vel[2] * dt;

      // Floor bounce & rolling friction
      if (b.pos[1] < BALL_R) {
        b.pos[1] = BALL_R;
        if (b.vel[1] < -0.35) b.vel[1] = -b.vel[1] * 0.42;
        else b.vel[1] = 0;
        b.vel[0] *= Math.pow(0.14, dt);
        b.vel[2] *= Math.pow(0.14, dt);
        b.spin[0] *= Math.pow(0.1, dt);
        b.spin[1] *= Math.pow(0.1, dt);
        b.spin[2] *= Math.pow(0.1, dt);
      }

      // Soft table bounds
      if (Math.abs(b.pos[0]) > 1.95) {
        b.pos[0] = Math.sign(b.pos[0]) * 1.95;
        b.vel[0] *= -0.5;
      }
      if (b.pos[2] > 1.65 || b.pos[2] < -1.55) {
        b.pos[2] = clamp(b.pos[2], -1.55, 1.65);
        b.vel[2] *= -0.5;
      }

      // Push away from center steel spike
      const spD = Math.hypot(b.pos[0], b.pos[2]);
      const minSp = BALL_R + 0.18;
      if (spD < minSp && b.pos[1] < 0.85) {
        const nx = spD > 0.001 ? b.pos[0] / spD : 1;
        const nz = spD > 0.001 ? b.pos[2] / spD : 0;
        b.pos[0] = nx * minSp;
        b.pos[2] = nz * minSp;
        b.vel[0] += nx * 0.6;
        b.vel[2] += nz * 0.6;
      }

      const spLen = Math.hypot(b.spin[0], b.spin[1], b.spin[2]);
      if (spLen > 0.01) {
        b.rot = qNorm(qMul(qFromAxisAngle(b.spin, spLen * dt), b.rot));
      }
    });

    // Ball-to-ball elastic separation
    for (let i = 0; i < balls.length; i += 1) {
      if (i === selected) continue;
      for (let j = i + 1; j < balls.length; j += 1) {
        if (j === selected) continue;
        const a = balls[i];
        const b = balls[j];
        const dx = b.pos[0] - a.pos[0];
        const dy = b.pos[1] - a.pos[1];
        const dz = b.pos[2] - a.pos[2];
        const d = Math.hypot(dx, dy, dz);
        const minD = BALL_R * 1.88;
        if (d > 0.001 && d < minD) {
          const push = (minD - d) * 0.5;
          const nx = dx / d, ny = dy / d, nz = dz / d;
          a.pos[0] -= nx * push; a.pos[1] = Math.max(BALL_R, a.pos[1] - ny * push); a.pos[2] -= nz * push;
          b.pos[0] += nx * push; b.pos[1] = Math.max(BALL_R, b.pos[1] + ny * push); b.pos[2] += nz * push;
        }
      }
    }

    balls.forEach((b, i) => {
      ballUniform.set([b.pos[0], b.pos[1], b.pos[2], b.open], i * 4);
    });

    const groundRgb = colorToRgb01(getCssVar('--paper') || '#eeeae3');
    const viewMat = buildViewMatrix(eye, target, 0, fov, vw / vh, 0.1, 20);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.06, 0.056, 0.052, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(prog.program);
    gl.uniformMatrix4fv(prog.at('uView'), false, viewMat);
    gl.uniform3fv(prog.at('uEye'), eye);
    gl.uniform3fv(prog.at('uGround'), groundRgb);
    gl.uniform1f(prog.at('uNight'), isNightEdition() ? 1 : 0);
    gl.uniform1f(prog.at('uHeld'), heldAmt);
    gl.uniform1f(prog.at('uReach'), reach);
    gl.uniform4fv(prog.at('uBalls'), ballUniform);
    gl.uniform1i(prog.at('uCount'), balls.length);
    gl.uniform1i(prog.at('uPrint'), 0);

    // Floor
    gl.uniform1i(prog.at('uKind'), 0);
    gl.bindVertexArray(floorVao.vao);
    gl.drawArrays(gl.TRIANGLES, 0, floorVao.count);

    // Steel spike
    gl.uniform1i(prog.at('uKind'), 1);
    gl.bindVertexArray(spikeVao.vao);
    gl.drawArrays(gl.TRIANGLES, 0, spikeVao.count);

    // Crumpled paper balls / flattened sheet
    gl.uniform1i(prog.at('uKind'), 2);
    gl.bindVertexArray(sheetVao.vao);
    gl.activeTexture(gl.TEXTURE0);
    balls.forEach((b, i) => {
      gl.bindTexture(gl.TEXTURE_2D, b.tex);
      gl.uniform1i(prog.at('uSelf'), i);
      gl.uniform3fv(prog.at('uPlace'), b.pos);
      gl.uniform4fv(prog.at('uTurn'), b.rot);
      gl.uniform1f(prog.at('uOpen'), b.open);
      gl.uniform1f(prog.at('uSeed'), b.seed);
      gl.uniform2fv(prog.at('uShape'), b.shape);
      gl.drawArrays(gl.TRIANGLES, 0, sheetVao.count);
    });

    // Post-process DoF bokeh + vignette + film grain
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(post.program);
    gl.bindVertexArray(postVao);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(post.at('uScene'), 1);
    gl.uniform2f(post.at('uSize'), canvas.width, canvas.height);
    const focusPt = selected >= 0 ? readPos : target;
    gl.uniform1f(post.at('uFocus'), clamp(Math.hypot(...vSub(eye, focusPt)) / reach));
    gl.uniform1f(post.at('uAperture'), (selected >= 0 ? 34 : 18) * dpr);
    gl.uniform1f(post.at('uTime'), (now % 1000) * 0.37);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKey);
    canvas.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
}
