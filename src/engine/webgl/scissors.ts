/**
 * WebGL2 Engine #2 — 3D Metallic Editor's Scissors
 * Procedural beveled steel blades + torus black-enamel handles + pivot screw
 * with environment reflections (overhead lamp, side window, under-paper bounce, brushed grain).
 */
import { colorToRgb01, getCssVar } from '../core/motion';
import { compileProgram } from './math';

const SCISSORS_VERT = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in float aKind;
uniform float uTurn;
uniform mat3 uTilt;
uniform vec2 uScale;
uniform vec2 uScrew;
uniform float uOff;
out vec3 vNormal;
out vec3 vPlace;
out vec3 vOwn;
out float vKind;
void main() {
  float c = cos(uTurn);
  float s = sin(uTurn);
  vec3 place = vec3(c * aPosition.x - s * aPosition.y, s * aPosition.x + c * aPosition.y, aPosition.z);
  vec3 normal = vec3(c * aNormal.x - s * aNormal.y, s * aNormal.x + c * aNormal.y, aNormal.z);
  vPlace = uTilt * place;
  vNormal = uTilt * normal;
  vOwn = aPosition;
  vKind = aKind;
  float w = 1.0 - vPlace.z / uOff;
  gl_Position = vec4((vPlace.xy * uScale + uScrew * w), -vPlace.z * 0.5 * w, w);
}`;

const SCISSORS_FRAG = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vPlace;
in vec3 vOwn;
in float vKind;
uniform float uOff;
uniform vec3 uPaper;
uniform vec3 uInk;
out vec4 colour;

float grain(vec2 at) {
  return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec3 normal = normalize(vNormal);
  if (!gl_FrontFacing) normal = -normal;
  vec3 toEye = normalize(vec3(0.0, 0.0, uOff) - vPlace);
  vec3 seen = reflect(-toEye, normal);
  float lamp = smoothstep(0.62, 0.97, dot(seen, normalize(vec3(-0.22, 0.38, 0.9))));
  float win = smoothstep(0.16, 0.0, abs(seen.y + 0.34)) * smoothstep(-0.1, 0.5, seen.z);
  float under = smoothstep(0.2, -0.6, seen.z);
  float edge = pow(1.0 - clamp(dot(normal, toEye), 0.0, 1.0), 3.0);
  vec3 shade;
  if (vKind < 0.5) {
    float brushed = (grain(vec2(floor(vOwn.y * 900.0), 3.0)) - 0.5) * 0.05;
    shade = vec3(0.4, 0.4, 0.42) + lamp * vec3(1.0, 0.97, 0.9) * 0.7 + win * 0.34 + under * uPaper * 0.3 + edge * 0.14 + brushed;
  } else {
    float glint = smoothstep(0.86, 0.99, dot(seen, normalize(vec3(-0.22, 0.38, 0.9))));
    shade = uInk * (0.75 + 0.5 * clamp(normal.z, 0.0, 1.0)) + glint * vec3(1.0, 0.97, 0.9) * 0.85 + win * 0.1 + edge * 0.1;
  }
  colour = vec4(shade, 1.0);
}`;

function buildBladeHalf(sign: 1 | -1, zBase: number): Float32Array {
  const out: number[] = [];
  const thick = 0.016;
  const emit = (p: [number, number, number], n: [number, number, number], k: number) =>
    out.push(p[0], p[1] * sign, p[2], n[0], n[1] * sign, n[2], k);
  const tri = (
    a: [[number, number, number], [number, number, number]],
    b: [[number, number, number], [number, number, number]],
    c: [[number, number, number], [number, number, number]],
    k: number,
  ) => {
    const seq = sign === 1 ? [a, b, c] : [a, c, b];
    seq.forEach(([p, n]) => emit(p, n, k));
  };

  const extrude = (poly: Array<[number, number]>, norms: Array<[number, number, number]>) => {
    const zTop = zBase + thick;
    for (let i = 1; i < poly.length - 1; i += 1) {
      const idx = [0, i, i + 1];
      const top = idx.map((j) => [[poly[j][0], poly[j][1], zTop], norms[j]] as [[number, number, number], [number, number, number]]);
      tri(top[0], top[1], top[2], 0);
      const bot = idx.map((j) => [[poly[j][0], poly[j][1], zBase], [0, 0, -1]] as [[number, number, number], [number, number, number]]);
      tri(bot[0], bot[2], bot[1], 0);
    }
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const sideN: [number, number, number] = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len, 0];
      const mk = (pt: [number, number], z: number): [[number, number, number], [number, number, number]] => [[pt[0], pt[1], z], sideN];
      tri(mk(p, zBase), mk(q, zBase), mk(q, zTop), 0);
      tri(mk(p, zBase), mk(q, zTop), mk(p, zTop), 0);
    });
  };

  const flatN: [number, number, number] = [0, 0, 1];
  const bevelN: [number, number, number] = [0, -0.55, 0.835];
  extrude([[-0.06, 0], [0.64, 0], [0.3, 0.06], [-0.06, 0.075]], [bevelN, bevelN, flatN, flatN]);
  extrude([[-0.06, 0], [-0.06, 0.075], [-0.3, -0.045], [-0.3, -0.105]], [flatN, flatN, flatN, flatN]);

  // Black enamel oval handle ring (torus)
  const center: [number, number, number] = [-0.395, -0.105, zBase + thick / 2];
  const R = 0.098;
  const r = 0.029;
  const ringPt = (u: number, v: number): [[number, number, number], [number, number, number]] => {
    const a = (u / 28) * Math.PI * 2;
    const b = (v / 10) * Math.PI * 2;
    const n: [number, number, number] = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)];
    return [
      [center[0] + Math.cos(a) * (R * 1.12 + r * Math.cos(b)), center[1] + Math.sin(a) * (R + r * Math.cos(b)), center[2] + r * Math.sin(b)],
      n,
    ];
  };
  for (let u = 0; u < 28; u += 1) {
    for (let v = 0; v < 10; v += 1) {
      tri(ringPt(u, v), ringPt(u + 1, v), ringPt(u + 1, v + 1), 1);
      tri(ringPt(u, v), ringPt(u + 1, v + 1), ringPt(u, v + 1), 1);
    }
  }
  return new Float32Array(out);
}

function buildScrew(): Float32Array {
  const out: number[] = [];
  const r = 0.024;
  const zTop = 0.03;
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2;
    const b = ((i + 1) / 20) * Math.PI * 2;
    const p: [number, number] = [Math.cos(a) * r, Math.sin(a) * r];
    const q: [number, number] = [Math.cos(b) * r, Math.sin(b) * r];
    out.push(
      0, 0, 0.034, 0, 0, 1, 0,
      p[0], p[1], zTop, p[0] * 8, p[1] * 8, 0.98, 0,
      q[0], q[1], zTop, q[0] * 8, q[1] * 8, 0.98, 0,
    );
  }
  return new Float32Array(out);
}

export interface ScissorsEngine {
  canvas: HTMLCanvasElement;
  long: number;
  screw: { x: number; y: number };
  draw: (openRad: number, yawRad?: number, pitchRad?: number) => void;
  destroy: () => void;
}

export function createScissors3D(sizePx: number): ScissorsEngine | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
  });
  if (!gl) return null;

  const w = Math.round(sizePx * 1.7);
  const h = Math.round(sizePx * 1.15);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.setAttribute('aria-hidden', 'true');

  const prog = compileProgram(gl, SCISSORS_VERT, SCISSORS_FRAG, 'scissors');
  if (!prog) return null;

  const makeVao = (data: Float32Array) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [name, sz, off] of [
      ['aPosition', 3, 0],
      ['aNormal', 3, 12],
      ['aKind', 1, 24],
    ] as const) {
      const loc = gl.getAttribLocation(prog.program, name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, sz, gl.FLOAT, false, 28, off);
      }
    }
    return { vao, count: data.length / 7 };
  };

  const upper = makeVao(buildBladeHalf(1, 0.004));
  const lower = makeVao(buildBladeHalf(-1, -0.02));
  const screw = makeVao(buildScrew());

  const screwNdcX = -0.06;
  const screwNdcY = 0.0;
  const screwPx = { x: (screwNdcX * 0.5 + 0.5) * w, y: (0.5 - screwNdcY * 0.5) * h };
  const scaleX = (sizePx * 1.18) / (w * 0.5);
  const scaleY = (sizePx * 1.18) / (h * 0.5);

  return {
    canvas,
    long: sizePx,
    screw: screwPx,
    draw(openRad: number, rollRad = 0, pitchRad = 0.16) {
      const paper = colorToRgb01(getCssVar('--paper') || '#eeeae3');
      const ink = colorToRgb01(getCssVar('--ink') || '#2d2926');
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(prog.program);

      const cr = Math.cos(rollRad);
      const sr = Math.sin(rollRad);
      const cp = Math.cos(pitchRad);
      const sp = Math.sin(pitchRad);
      const cy = Math.cos(-0.14);
      const sy = Math.sin(-0.14);

      // Combined rotation mat3 (column-major)
      const tilt = new Float32Array([
        cr * cy, sr * cy, -sy,
        cr * sy * sp - sr * cp, sr * sy * sp + cr * cp, cy * sp,
        cr * sy * cp + sr * sp, sr * sy * cp - cr * sp, cy * cp,
      ]);

      gl.uniformMatrix3fv(prog.at('uTilt'), false, tilt);
      gl.uniform2f(prog.at('uScale'), scaleX, scaleY);
      gl.uniform2f(prog.at('uScrew'), screwNdcX, screwNdcY);
      gl.uniform1f(prog.at('uOff'), 3.2);
      gl.uniform3fv(prog.at('uPaper'), paper);
      gl.uniform3fv(prog.at('uInk'), ink);

      gl.uniform1f(prog.at('uTurn'), openRad);
      gl.bindVertexArray(upper.vao);
      gl.drawArrays(gl.TRIANGLES, 0, upper.count);

      gl.uniform1f(prog.at('uTurn'), -openRad);
      gl.bindVertexArray(lower.vao);
      gl.drawArrays(gl.TRIANGLES, 0, lower.count);

      gl.uniform1f(prog.at('uTurn'), 0);
      gl.bindVertexArray(screw.vao);
      gl.drawArrays(gl.TRIANGLES, 0, screw.count);
    },
    destroy() {
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
