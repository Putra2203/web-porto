/**
 * WebGL2 Engine #5 — 3D Metal Type Composing Stone ("SET IT IN METAL")
 * - Full-screen 4x MSAA WebGL2 scene (renderbufferStorageMultisample -> blitFramebuffer -> DoF)
 * - FLIP clip-path reveal (stone-open) expanding directly from the 2D puzzle board bounds
 * - 6 procedural PBR-inspired material kinds:
 *   0 = granite imposing stone, 1 = brushed steel chase, 2 = metal letterpress type block,
 *   3 = dark spacing quad, 4 = proof paper sheet, 5 = rubber inking roller
 * - Live glyph atlas (uFaces) with drop-in spring animation on every typed letter/digit
 * - Full animated INKING ROLLER + PAPER PROOF PULL when the puzzle is solved!
 */
import { degToRad, isMotionOn, smoothstep } from '../core/motion';
import { buildViewMatrix, compileProgram, type Vec3 } from './math';

const STONE_VERT = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aUV;
uniform mat4 uView;
uniform vec3 uPlace;
uniform vec3 uSize;
uniform highp vec4 uTurn;
out vec3 vPlace;
out vec3 vNormal;
out vec2 vUV;
out vec3 vOwn;
vec3 turned(vec3 v, vec4 q) {
  return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
}
void main() {
  vUV = aUV;
  vOwn = aPosition;
  vPlace = uPlace + turned(aPosition * uSize, uTurn);
  vNormal = turned(aNormal, uTurn);
  gl_Position = uView * vec4(vPlace, 1.0);
}`;

const STONE_FRAG = `#version 300 es
precision highp float;
precision highp int;
in vec3 vPlace;
in vec3 vNormal;
in vec2 vUV;
in vec3 vOwn;
uniform sampler2D uFaces;
uniform sampler2D uPrint;
uniform int uKind;     // 0 stone, 1 steel, 2 type, 3 spacing, 4 paper, 5 roller
uniform vec4 uGlyph;   // atlas rect (u0, v0, du, dv) or x < 0
uniform vec4 uState;   // x: inked, y: wrong, z: selected, w: company
uniform vec3 uEye;
uniform vec3 uRoom;
uniform float uHalf;
out vec4 colour;

const vec3 LIGHT = normalize(vec3(-0.22, 0.9, 0.36));

float grain(vec2 at) {
  return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 toEye = normalize(uEye - vPlace);
  vec3 refl = reflect(-toEye, n);
  float lit = 0.36 + 0.64 * clamp(dot(n, LIGHT), 0.0, 1.0);
  float spec = pow(clamp(dot(n, normalize(LIGHT + toEye)), 0.0, 1.0), 42.0);
  float pool = 0.25 + 0.75 * exp(-dot(vPlace.xz, vPlace.xz) / max(0.5, uHalf * uHalf * 2.8));
  vec3 shade;

  if (uKind == 0) {
    // Dark granite imposing stone
    float g = (grain(floor(vPlace.xz * 120.0)) - 0.5) * 0.05;
    float ao = 1.0 - 0.55 * smoothstep(uHalf * 1.18, uHalf * 0.96, max(abs(vPlace.x), abs(vPlace.z)));
    shade = (vec3(0.16, 0.156, 0.15) + g) * pool * ao;
  } else if (uKind == 1) {
    // Brushed steel chase frame
    float b = (grain(vec2(floor(vPlace.x * 220.0), floor(vPlace.z * 18.0))) - 0.5) * 0.04;
    shade = (vec3(0.56, 0.54, 0.50) + b) * lit + spec * 0.35;
  } else if (uKind == 2) {
    // Raised metal type sort (lead-antimony alloy, or bright silver when given, inked on proof pull)
    float isTop = step(0.45, n.y);
    vec3 metal = vec3(0.79, 0.77, 0.73);
    if (uState.w > 0.5) metal = mix(metal, vec3(0.84, 0.87, 0.89), 0.35);
    if (uState.y > 0.5) metal = mix(metal, vec3(0.92, 0.55, 0.66), 0.55);
    vec3 face = metal;
    if (isTop > 0.5 && uGlyph.x >= 0.0) {
      vec2 uv = uGlyph.xy + vec2(vUV.x, 1.0 - vUV.y) * uGlyph.zw;
      float gMask = texture(uFaces, uv).a;
      vec3 glyphCol = mix(vec3(0.14, 0.13, 0.12), vec3(0.04, 0.04, 0.05), uState.x);
      face = mix(metal, glyphCol, gMask);
    }
    // Thin cyan frame when selected
    if (isTop > 0.5 && uState.z > 0.5) {
      float edge = max(abs(vUV.x - 0.5), abs(vUV.y - 0.5));
      if (edge > 0.42) face = vec3(0.24, 0.72, 0.86);
    }
    float bevel = isTop > 0.5 ? (1.0 - smoothstep(0.44, 0.5, max(abs(vUV.x - 0.5), abs(vUV.y - 0.5))) * 0.25) : 0.68;
    shade = face * lit * bevel + spec * mix(0.28, 0.06, uState.x) * isTop;
  } else if (uKind == 3) {
    // Empty dark furniture / spacing quad
    float isTop = step(0.45, n.y);
    vec3 col = vec3(0.12, 0.125, 0.132);
    if (uState.w > 0.5) col = vec3(0.16, 0.18, 0.20);
    if (isTop > 0.5 && uState.z > 0.5) {
      float edge = max(abs(vUV.x - 0.5), abs(vUV.y - 0.5));
      col = edge > 0.41 ? vec3(0.24, 0.72, 0.86) : vec3(0.14, 0.25, 0.29);
    }
    shade = col * lit;
  } else if (uKind == 4) {
    // Proof sheet paper pulled off the inked metal type
    vec3 tex = texture(uPrint, vec2(vUV.x, 1.0 - vUV.y)).rgb;
    shade = tex * (0.55 + 0.45 * clamp(dot(n, LIGHT), 0.0, 1.0));
  } else {
    // Rubber inking brayer roller
    float lamp = smoothstep(0.45, 0.9, refl.y);
    shade = vec3(0.08, 0.08, 0.09) + lamp * 0.55;
  }

  float farFade = smoothstep(uHalf * 2.2, uHalf * 4.4, length(vPlace.xz));
  colour = vec4(mix(shade * pool, uRoom, farFade), 1.0);
}`;

function buildBoxGeometry(): Float32Array {
  const f: Array<[Vec3, Vec3, Vec3, Vec3, Vec3]> = [
    // top (+Y)
    [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5], [0, 1, 0]],
    // front (+Z)
    [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [0, 0, 1]],
    // back (-Z)
    [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0, 0, -1]],
    // left (-X)
    [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-1, 0, 0]],
    // right (+X)
    [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [1, 0, 0]],
  ];
  const out: number[] = [];
  for (const [a, b, c, d, n] of f) {
    out.push(
      ...a, ...n, 0, 0,
      ...b, ...n, 1, 0,
      ...c, ...n, 1, 1,
      ...a, ...n, 0, 0,
      ...c, ...n, 1, 1,
      ...d, ...n, 0, 1,
    );
  }
  return new Float32Array(out);
}

function buildRollerGeometry(): Float32Array {
  const out: number[] = [];
  const segs = 28;
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const b = ((i + 1) / segs) * Math.PI * 2;
    const sa = Math.sin(a), ca = Math.cos(a);
    const sb = Math.sin(b), cb = Math.cos(b);
    out.push(
      -0.5, sa * 0.5, ca * 0.5, 0, sa, ca, 0, 0,
       0.5, sa * 0.5, ca * 0.5, 0, sa, ca, 1, 0,
       0.5, sb * 0.5, cb * 0.5, 0, sb, cb, 1, 1,
      -0.5, sa * 0.5, ca * 0.5, 0, sa, ca, 0, 0,
       0.5, sb * 0.5, cb * 0.5, 0, sb, cb, 1, 1,
      -0.5, sb * 0.5, cb * 0.5, 0, sb, cb, 0, 1,
    );
  }
  return new Float32Array(out);
}

const ATLAS_CHARS = '123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function buildGlyphAtlas(gl: WebGL2RenderingContext): { tex: WebGLTexture | null; map: Map<string, [number, number, number, number]> } {
  const cols = 6;
  const rows = 6;
  const cell = 128;
  const c = document.createElement('canvas');
  c.width = cols * cell;
  c.height = rows * cell;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#000';
  ctx.font = '700 84px "Newsreader", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const map = new Map<string, [number, number, number, number]>();
  for (let i = 0; i < ATLAS_CHARS.length; i += 1) {
    const ch = ATLAS_CHARS[i];
    const gx = i % cols;
    const gy = Math.floor(i / cols);
    ctx.fillText(ch, gx * cell + cell / 2, gy * cell + cell / 2 + 4);
    map.set(ch, [gx / cols, gy / rows, 1 / cols, 1 / rows]);
  }

  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  c.width = 0;
  c.height = 0;
  return { tex, map };
}

export interface StoneCellState {
  value: string;
  given: boolean;
  block: boolean;
  selected: boolean;
  company: boolean;
  wrong: boolean;
}

export interface OpenStoneOptions {
  title: string;
  size: number;
  boardEl: HTMLElement | null;
  deskEl: HTMLElement;
  getCells: () => StoneCellState[];
  getTime: () => string;
  isSolved: () => boolean;
  onSelectCell: (index: number) => void;
  onClose: () => void;
}

export function openMetalStone(opts: OpenStoneOptions): {
  notifyTileDrop: (index: number) => void;
  triggerProof: () => void;
  close: () => void;
} | null {
  const canvas = document.createElement('canvas');
  canvas.className = 'stone__scene';
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return null;

  const prog = compileProgram(gl, STONE_VERT, STONE_FRAG, 'stone');
  if (!prog) return null;

  const dialog = document.createElement('div');
  dialog.className = 'stone';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', `${opts.title}, set in metal type on the stone`);
  dialog.setAttribute('data-lenis-prevent', '');
  dialog.innerHTML = `
    <header class="stone__bar">
      <p class="label">${opts.title}</p>
      <p class="agate stone__time" data-stone-time>${opts.getTime()}</p>
      <button type="button" class="stone__leave" data-stone-leave>Back to the page</button>
    </header>
    <div class="stone__desk" data-stone-desk></div>
    <div class="stone__proof" data-stone-proof hidden>
      <p class="stone__said agate" aria-live="polite">Passed for press — proof pulled in ${opts.getTime()}.</p>
      <button type="button" class="stone__leave" data-stone-leave>Back to the page</button>
    </div>
  `;
  dialog.prepend(canvas);

  const origParent = opts.deskEl.parentElement;
  const origNext = opts.deskEl.nextSibling;
  const deskSlot = dialog.querySelector<HTMLElement>('[data-stone-desk]')!;
  const timeEl = dialog.querySelector<HTMLElement>('[data-stone-time]')!;
  const proofEl = dialog.querySelector<HTMLElement>('[data-stone-proof]')!;
  const proofSaid = proofEl.querySelector<HTMLElement>('.stone__said')!;

  const bRect = opts.boardEl?.getBoundingClientRect();
  if (isMotionOn() && bRect && bRect.width > 0) {
    dialog.style.setProperty('--from-top', `${Math.max(0, bRect.top).toFixed(0)}px`);
    dialog.style.setProperty('--from-left', `${Math.max(0, bRect.left).toFixed(0)}px`);
    dialog.style.setProperty('--from-right', `${Math.max(0, window.innerWidth - bRect.right).toFixed(0)}px`);
    dialog.style.setProperty('--from-bottom', `${Math.max(0, window.innerHeight - bRect.bottom).toFixed(0)}px`);
    dialog.setAttribute('data-opening', '');
    window.setTimeout(() => dialog.setAttribute('data-set', ''), 240);
  } else {
    dialog.setAttribute('data-set', '');
  }

  deskSlot.append(opts.deskEl);
  document.body.append(dialog);
  document.documentElement.setAttribute('data-stone', '');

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

  const boxVao = makeVao(buildBoxGeometry());
  const rollerVao = makeVao(buildRollerGeometry());
  const atlas = buildGlyphAtlas(gl);

  // Proof sheet texture (generated when solved)
  const proofTex = gl.createTexture();
  const buildProofTexture = () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#eeeae3';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#2d2926';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 464, 464);
    const cells = opts.getCells();
    const step = 464 / opts.size;
    ctx.font = `700 ${Math.round(step * 0.56)}px "Newsreader", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    cells.forEach((cell, i) => {
      const r = Math.floor(i / opts.size);
      const col = i % opts.size;
      const x = 24 + col * step;
      const y = 24 + r * step;
      if (cell.block) {
        ctx.fillStyle = '#2d2926';
        ctx.fillRect(x, y, step, step);
      } else {
        ctx.strokeStyle = '#92908b';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, step, step);
        ctx.fillStyle = '#2d2926';
        ctx.fillText(cell.value, x + step / 2, y + step / 2 + 2);
      }
    });
    // Magenta rubber stamp
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(-0.12);
    ctx.fillStyle = 'rgba(238,234,227,0.92)';
    ctx.fillRect(-145, -36, 290, 72);
    ctx.strokeStyle = '#903d58';
    ctx.lineWidth = 5;
    ctx.strokeRect(-145, -36, 290, 72);
    ctx.fillStyle = '#903d58';
    ctx.font = '700 28px "Barlow Condensed", sans-serif';
    ctx.fillText(`PASSED FOR PRESS · ${opts.getTime()}`, 0, 2);
    ctx.restore();

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, proofTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    c.width = 0;
    c.height = 0;
  };
  buildProofTexture();

  // Render directly into the hardware MSAA backbuffer for cross-GPU compatibility & zero blit mismatch
  let vw = 1;
  let vh = 1;

  const resize = () => {
    vw = Math.max(1, dialog.clientWidth);
    vh = Math.max(1, dialog.clientHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
  };
  resize();

  const half = 1.0;
  const cellSize = (half * 2) / opts.size;
  const dropTimers = new Float32Array(opts.size * opts.size);
  let proofStart = opts.isSolved() ? performance.now() : -1;
  let proofShown = false;

  const getEye = (): Vec3 => {
    const portrait = vw < vh;
    return [0, portrait ? 4.35 : 3.9, portrait ? 2.15 : 1.95];
  };
  const target: Vec3 = [0, 0, 0.2];
  const fov = degToRad(36);

  // Ray-plane click selection directly onto the 3D metal type board!
  const onCanvasClick = (e: MouseEvent) => {
    if (proofStart >= 0) return;
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    const eye = getEye();
    const mat = buildViewMatrix(eye, target, 0, fov, vw / vh, 0.1, 20);
    // Find ray intersection with y = 0.08 plane via solving 2x2 linear system on (x, z)
    const yPlane = 0.08;
    const a = mat[0] - nx * mat[3];
    const b = mat[8] - nx * mat[11];
    const c = nx * (mat[7] * yPlane + mat[15]) - (mat[4] * yPlane + mat[12]);
    const d = mat[1] - ny * mat[3];
    const f = mat[9] - ny * mat[11];
    const g = ny * (mat[7] * yPlane + mat[15]) - (mat[5] * yPlane + mat[13]);
    const det = a * f - b * d;
    if (Math.abs(det) < 1e-6) return;
    const wx = (c * f - b * g) / det;
    const wz = (a * g - c * d) / det;
    if (Math.abs(wx) > half || Math.abs(wz) > half) return;
    const col = Math.floor((wx + half) / cellSize);
    const row = Math.floor((wz + half) / cellSize);
    if (row >= 0 && row < opts.size && col >= 0 && col < opts.size) {
      opts.onSelectCell(row * opts.size + col);
    }
  };

  let alive = true;
  let raf = 0;

  const close = () => {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKey);
    canvas.removeEventListener('click', onCanvasClick);
    if (origParent) {
      if (origNext && origNext.parentNode === origParent) origParent.insertBefore(opts.deskEl, origNext);
      else origParent.append(opts.deskEl);
    }
    dialog.remove();
    document.documentElement.removeAttribute('data-stone');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    opts.onClose();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  dialog.querySelectorAll('[data-stone-leave]').forEach((btn) => btn.addEventListener('click', close));
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', onKey);
  canvas.addEventListener('click', onCanvasClick);

  const identityQ = [0, 0, 0, 1];
  const drawBox = (pos: Vec3, sz: Vec3, kind: number, glyph: [number, number, number, number], state: [number, number, number, number], q = identityQ) => {
    gl.uniform3fv(prog.at('uPlace'), pos);
    gl.uniform3fv(prog.at('uSize'), sz);
    gl.uniform4fv(prog.at('uTurn'), q);
    gl.uniform1i(prog.at('uKind'), kind);
    gl.uniform4fv(prog.at('uGlyph'), glyph);
    gl.uniform4fv(prog.at('uState'), state);
    gl.drawArrays(gl.TRIANGLES, 0, boxVao.count);
  };

  const noGlyph: [number, number, number, number] = [-1, 0, 0, 0];

  const tick = (now: number) => {
    if (!alive) return;
    timeEl.textContent = opts.getTime();
    const eye = getEye();
    const viewMat = buildViewMatrix(eye, target, 0, fov, vw / vh, 0.1, 20);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.05, 0.047, 0.045, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(prog.program);
    gl.uniformMatrix4fv(prog.at('uView'), false, viewMat);
    gl.uniform3fv(prog.at('uEye'), eye);
    gl.uniform3f(prog.at('uRoom'), 0.05, 0.047, 0.045);
    gl.uniform1f(prog.at('uHalf'), half);
    gl.uniform1i(prog.at('uFaces'), 0);
    gl.uniform1i(prog.at('uPrint'), 1);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlas.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, proofTex);

    gl.bindVertexArray(boxVao.vao);

    // 0) Granite imposing stone floor
    drawBox([0, -0.06, 0], [9.5, 0.12, 9.5], 0, noGlyph, [0, 0, 0, 0]);

    // 1) Brushed steel chase frame (4 outer rails)
    const rail = 0.11;
    const span = half * 2 + rail * 2;
    drawBox([0, 0.075, -half - rail / 2], [span, 0.15, rail], 1, noGlyph, [0, 0, 0, 0]);
    drawBox([0, 0.075, half + rail / 2], [span, 0.15, rail], 1, noGlyph, [0, 0, 0, 0]);
    drawBox([-half - rail / 2, 0.075, 0], [rail, 0.15, half * 2], 1, noGlyph, [0, 0, 0, 0]);
    drawBox([half + rail / 2, 0.075, 0], [rail, 0.15, half * 2], 1, noGlyph, [0, 0, 0, 0]);

    // Proof pull animation phase
    let rollerZ = -2.2;
    let showRoller = false;
    let inkedZ = -2.2;
    let paperLift = 0;
    let showPaper = false;
    if (proofStart >= 0) {
      const sec = (now - proofStart) / 1000;
      if (sec < 1.1) {
        showRoller = true;
        const p = smoothstep(sec / 1.1);
        rollerZ = -half - 0.3 + p * (half * 2 + 0.6);
        inkedZ = rollerZ;
      } else {
        inkedZ = half + 1;
        showPaper = true;
        paperLift = smoothstep((sec - 1.1) / 1.1);
        if (sec > 1.75 && !proofShown) {
          proofShown = true;
          dialog.setAttribute('data-proof', '');
          proofSaid.textContent = `Passed for press — proof pulled in ${opts.getTime()}.`;
          proofEl.hidden = false;
        }
      }
    }

    // 2 & 3) Type sorts & empty spacing quads
    const cells = opts.getCells();
    const gap = cellSize * 0.04;
    const tileW = cellSize - gap;

    cells.forEach((cell, i) => {
      const r = Math.floor(i / opts.size);
      const col = i % opts.size;
      const wx = -half + (col + 0.5) * cellSize;
      const wz = -half + (r + 0.5) * cellSize;
      const inked = proofStart >= 0 && wz <= inkedZ ? 1 : 0;

      if (dropTimers[i] > 0) dropTimers[i] = Math.max(0, dropTimers[i] - 0.08);
      const liftY = dropTimers[i] * dropTimers[i] * 0.34;

      if (cell.block) {
        drawBox([wx, 0.025, wz], [tileW, 0.05, tileW], 3, noGlyph, [0, 0, 0, 0]);
      } else if (cell.value) {
        const g = atlas.map.get(cell.value.toUpperCase()) ?? noGlyph;
        drawBox(
          [wx, 0.068 + liftY, wz],
          [tileW, 0.136, tileW],
          2,
          g,
          [inked, cell.wrong ? 1 : 0, cell.selected ? 1 : 0, cell.company ? 1 : 0],
        );
      } else {
        drawBox(
          [wx, 0.032, wz],
          [tileW, 0.064, tileW],
          3,
          noGlyph,
          [0, 0, cell.selected ? 1 : 0, cell.company ? 1 : 0],
        );
      }
    });

    // 4) Proof paper lifting slightly toward camera
    if (showPaper) {
      const py = 0.145 + paperLift * 0.42;
      drawBox([0, py, -0.02 * paperLift], [half * 1.98, 0.012, half * 1.98], 4, noGlyph, [0, 0, 0, 0]);
    }

    // 5) Rubber inking roller rolling over the metal chase
    if (showRoller) {
      gl.bindVertexArray(rollerVao.vao);
      gl.uniform3f(prog.at('uPlace'), 0, 0.25, rollerZ);
      gl.uniform3f(prog.at('uSize'), half * 2.15, 0.22, 0.22);
      gl.uniform4f(prog.at('uTurn'), 0, 0, 0, 1);
      gl.uniform1i(prog.at('uKind'), 5);
      gl.drawArrays(gl.TRIANGLES, 0, rollerVao.count);
    }

    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return {
    notifyTileDrop(index: number) {
      if (index >= 0 && index < dropTimers.length) dropTimers[index] = 1;
    },
    triggerProof() {
      buildProofTexture();
      if (proofStart < 0) proofStart = performance.now();
    },
    close,
  };
}
