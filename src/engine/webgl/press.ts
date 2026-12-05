/**
 * WebGL2 Engine #1 — The Web Printing Press
 * Shaders:
 *  1) Scene Vertex + 4-Material Fragment (0 paper with 16-tap shutter motion blur,
 *     1 polished steel roller with dual overhead lamps & rotating seam, 2 frame, 3 floor)
 *  2) Post-Process Vertex + Fragment (20-tap Fibonacci golden-angle spiral bokeh DoF,
 *     film S-curve grading, cold/warm split-toning, vignette & animated grain)
 */
import { colorToRgb01, getCssVar } from '../core/motion';
import { buildViewMatrix, compileProgram, vSub, type Vec3 } from './math';

const PRESS_VERT = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aWeb;
uniform mat4 uView;
out vec3 vNormal;
out vec2 vWeb;
out vec3 vPlace;
void main() {
  vNormal = aNormal;
  vWeb = aWeb;
  vPlace = aPosition;
  gl_Position = uView * vec4(aPosition, 1.0);
}`;

const PRESS_FRAG = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec2 vWeb;
in vec3 vPlace;
uniform sampler2D uPlate;
uniform int uKind;        // 0 paper, 1 roller, 2 frame, 3 floor
uniform float uCopies;    // pages stacked vertically on plate
uniform float uOffset;    // web travel in copies
uniform float uOld;       // index of old page when uCopies == 2
uniform float uSmear;     // shutter blur distance in copies
uniform float uSoft;      // mip bias during high-speed travel
uniform float uInk;       // ink strength 0..1
uniform float uFlat;      // 0 press room, 1 flat facing page (matches DOM 1:1)
uniform float uDepth;
uniform float uReach;
uniform float uSpin;
uniform float uLoose;     // 1 for cut copy whose bare back may show
uniform vec3 uPaper;
uniform vec3 uRoom;
uniform vec3 uEye;
uniform vec3 uLamp;       // x, z, radius
out vec4 colour;

const vec3 LIGHT = normalize(vec3(0.3, 0.8, 0.52));

float grain(vec2 at) {
  return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec3 normal = normalize(vNormal);
  vec3 toEye = normalize(uEye - vPlace);
  float away = smoothstep(uDepth * 0.5, uDepth, -vPlace.z) * (1.0 - uFlat);
  vec2 fromLamp = (vPlace.xz - uLamp.xy) / uLamp.z;
  float pool = mix(0.2 + 0.8 * exp(-dot(fromLamp, fromLamp)), 1.0, uFlat);
  vec3 shade;

  if (uKind == 0) {
    vec3 sampled;
    if (uSmear < 0.0005) {
      float copy = vWeb.y + uOffset;
      float down = uCopies < 1.5 ? copy
        : uCopies > 2.5 ? (mod(-floor(copy), uCopies) + fract(copy)) / uCopies
        : (floor(copy) == uOld ? 0.5 + fract(copy) * 0.5 : fract(copy) * 0.5);
      sampled = texture(uPlate, vec2(vWeb.x, down), uSoft).rgb;
    } else {
      float jitter = grain(gl_FragCoord.xy) - 0.5;
      vec3 sum = vec3(0.0);
      for (int tap = 0; tap < 16; tap++) {
        float along = (float(tap) + 0.5 + jitter) / 16.0 - 0.5;
        float copy = vWeb.y + uOffset + along * uSmear;
        float down = uCopies < 1.5 ? copy
          : uCopies > 2.5 ? (mod(-floor(copy), uCopies) + fract(copy)) / uCopies
          : (floor(copy) == uOld ? 0.5 + fract(copy) * 0.5 : fract(copy) * 0.5);
        sum += texture(uPlate, vec2(vWeb.x, down), uSoft).rgb;
      }
      sampled = sum / 16.0;
    }
    vec3 printed = mix(uPaper, sampled, uInk);
    if (uLoose > 0.5 && dot(normal, toEye) < 0.0) {
      printed = uPaper * 0.7;
      normal = -normal;
    }
    float lit = 0.34 + 0.66 * clamp(dot(normal, LIGHT), 0.0, 1.0);
    float sheen = pow(clamp(dot(normal, normalize(LIGHT + toEye)), 0.0, 1.0), 36.0) * 0.16;
    shade = printed * mix(lit * pool, 1.0, uFlat) + sheen * pool * (1.0 - uFlat);
  } else if (uKind == 1) {
    vec3 seen = reflect(-toEye, normal);
    float lamps = smoothstep(0.5, 0.82, seen.y) * (0.55 + 0.45 * smoothstep(0.25, -0.25, abs(seen.x) - 0.45));
    lamps += 0.3 * smoothstep(0.07, 0.0, abs(seen.y - 0.28));
    float below = smoothstep(0.15, -0.7, seen.y) * 0.2;
    float edge = pow(1.0 - clamp(dot(normal, toEye), 0.0, 1.0), 3.0);
    float brushed = (grain(vec2(floor(vPlace.x * 0.8), 7.0)) - 0.5) * 0.045;
    float round_ = fract(atan(normal.y, normal.z) / 6.2831853 + uSpin);
    float seam = smoothstep(0.012, 0.0, abs(round_ - 0.5)) * 0.1 * (1.0 - abs(normal.x));
    shade = vec3(0.04, 0.04, 0.043) + lamps * vec3(1.0, 0.95, 0.88) * 0.9 + below * uPaper + edge * 0.1 + brushed - seam;
    shade *= 0.35 + 0.65 * pool;
  } else if (uKind == 2) {
    float lit = 0.55 + 0.45 * clamp(dot(normal, LIGHT), 0.0, 1.0);
    shade = vec3(0.085, 0.08, 0.076) * lit * (0.7 + 0.6 * vWeb.y) * (0.3 + 0.7 * pool);
  } else {
    shade = uRoom * 1.3 + vec3(0.07, 0.062, 0.052) * exp(-dot(fromLamp, fromLamp) * 0.7);
    away = max(away, smoothstep(uDepth * 0.6, uDepth * 1.4, length(vPlace.xz)) * (1.0 - uFlat));
  }
  colour = vec4(mix(shade, uRoom, away), clamp(length(uEye - vPlace) / uReach, 0.0, 1.0));
}`;

const POST_VERT = `#version 300 es
in vec2 aCorner;
void main() {
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

const POST_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec2 uSize;
uniform float uFocus;
uniform float uAperture;
uniform float uFlat;
uniform float uTime;
out vec4 colour;

float grain(vec2 at) {
  return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  ivec2 here = ivec2(gl_FragCoord.xy);
  vec4 sharp = texelFetch(uScene, here, 0);
  if (uFlat >= 1.0) {
    colour = vec4(sharp.rgb, 1.0);
    return;
  }
  float look = 1.0 - uFlat;
  float blur = min(abs(sharp.a - uFocus) * uAperture, 18.0) * look;
  vec3 sum = sharp.rgb;
  float count = 1.0;
  if (blur > 0.6) {
    float turn = grain(gl_FragCoord.xy) * 6.2831853;
    int taps = blur > 5.0 ? 16 : 8;
    float invTaps = 1.0 / float(taps);
    for (int tap = 1; tap <= 16; tap++) {
      if (tap > taps) break;
      float radius = sqrt(float(tap) * invTaps) * blur;
      float angle = float(tap) * 2.3999632 + turn;
      sum += texture(uScene, (gl_FragCoord.xy + radius * vec2(cos(angle), sin(angle))) / uSize).rgb;
      count += 1.0;
    }
  }
  vec3 seen = sum / count;
  vec2 centre = gl_FragCoord.xy / uSize - 0.5;
  float corner = 1.0 - smoothstep(0.35, 0.95, length(centre * vec2(1.0, 0.85))) * 0.75 * look;
  vec3 graded = mix(seen, seen * seen * (3.0 - 2.0 * seen), 0.35 * look);
  graded *= mix(vec3(1.0), mix(vec3(0.92, 0.98, 1.06), vec3(1.05, 1.0, 0.93), dot(seen, vec3(0.333))), look);
  graded += (grain(gl_FragCoord.xy + uTime) - 0.5) * 0.05 * look;
  colour = vec4(graded * corner, 1.0);
}`;

export interface PressRenderParams {
  eye: Vec3;
  target: Vec3;
  roll: number;
  fov: number;
  offset: number;
  old?: number;
  speed: number;
  shutter: number;
  ink: number;
  flat: number;
  light?: number;
  cut?: number;
  fold?: number;
  focus: Vec3;
  aperture: number;
  lamp?: number;
  time: number;
}

export interface PressEngine {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  gap: number;
  copy: number;
  fov: number;
  facing: number;
  machine: {
    unit: number;
    deck: number;
    far: number;
    radius: number;
    second?: { y: number; z: number; copies: number };
  };
  cameraMatrix: (params: Pick<PressRenderParams, 'eye' | 'target' | 'roll' | 'fov'>) => Float32Array;
  plateScale: (copies: number, maxDim?: number) => number;
  mount: (plateCanvas: HTMLCanvasElement, copies: number) => void;
  patch: (patchCanvas: HTMLCanvasElement, x: number, y: number) => void;
  render: (params: PressRenderParams) => void;
  destroy: () => void;
}

function buildMachineGeometry(width: number, height: number, copyH: number, pitch: number, extraDeckCopies: number) {
  const verts: number[] = [];
  const parts: Array<{ kind: number; first: number; count: number }> = [];
  let start = 0;

  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => {
    verts.push(x, y, z, nx, ny, nz, u, v);
  };
  const closePart = (kind: number) => {
    const end = verts.length / 8;
    if (end > start) {
      parts.push({ kind, first: start, count: end - start });
      start = end;
    }
  };

  const over = height * 0.2;
  const r = Math.max(34, height * 0.075);
  const unit = Math.min(height, width * 1.3);
  const depth = unit * 4;
  const far = unit * 2.5;
  const botY = -copyH / 2 - over;
  const topY = copyH / 2 + over;
  const deckY = topY + r;
  const arcLen = (Math.PI / 2) * r;
  const farRise = unit * 4;

  // Build continuous web spline points from far back tower -> horizontal deck -> front facing sheet -> bottom roller (and optional second lower deck)
  const webPts: Array<{ y: number; z: number; ny: number; nz: number; along: number }> = [];
  const frontTopAlong = -over / pitch;
  const deckStartAlong = frontTopAlong - (arcLen + (far - r * 2)) / pitch;

  webPts.push({ y: deckY + r + farRise, z: -far, ny: 0, nz: 1, along: deckStartAlong - (arcLen + farRise) / pitch });
  for (let i = 0; i <= 16; i += 1) {
    const a = Math.PI + (Math.PI / 2) * (i / 16);
    webPts.push({
      y: deckY + r + r * Math.sin(a),
      z: -far + r + r * Math.cos(a),
      ny: -Math.sin(a),
      nz: -Math.cos(a),
      along: deckStartAlong - (arcLen * (1 - i / 16)) / pitch,
    });
  }
  for (let i = 0; i <= 16; i += 1) {
    const a = (Math.PI / 2) * (1 - i / 16);
    webPts.push({
      y: topY + r * Math.sin(a),
      z: -r + r * Math.cos(a),
      ny: Math.sin(a),
      nz: Math.cos(a),
      along: frontTopAlong - (arcLen * (1 - i / 16)) / pitch,
    });
  }

  const botAlong = (copyH + over) / pitch;
  let lowestY = botY;
  let second: { y: number; z: number; copies: number } | undefined;
  let deckOut = 0;

  if (extraDeckCopies > 0) {
    deckOut = Math.max(r * 2.5, extraDeckCopies * pitch - copyH - over * 2 - arcLen * 2);
    const secondZ = deckOut + r * 2;
    for (let i = 0; i <= 16; i += 1) {
      const a = (Math.PI / 2) * (i / 16);
      webPts.push({
        y: botY - r * Math.sin(a),
        z: r - r * Math.cos(a),
        ny: Math.sin(a),
        nz: Math.cos(a),
        along: botAlong + ((i / 16) * arcLen) / pitch,
      });
    }
    for (let i = 0; i <= 16; i += 1) {
      const a = (Math.PI / 2) * (1 - i / 16);
      webPts.push({
        y: botY - r * 2 + r * Math.sin(a),
        z: r + deckOut + r * Math.cos(a),
        ny: Math.sin(a),
        nz: Math.cos(a),
        along: botAlong + (arcLen + deckOut + (i / 16) * arcLen) / pitch,
      });
    }
    lowestY = botY - r * 2 - over * 2 - copyH;
    const secondBotAlong = botAlong + (arcLen * 2 + deckOut + over * 2 + copyH) / pitch;
    for (let i = 0; i <= 16; i += 1) {
      const a = (i / 16) * -(Math.PI / 2);
      webPts.push({
        y: lowestY + r * Math.sin(a),
        z: secondZ - r + r * Math.cos(a),
        ny: Math.sin(a),
        nz: Math.cos(a),
        along: secondBotAlong + ((i / 16) * arcLen) / pitch,
      });
    }
    webPts.push({
      y: lowestY - r,
      z: secondZ - height * 1.2,
      ny: -1,
      nz: 0,
      along: secondBotAlong + (arcLen + height * 1.2 - r) / pitch,
    });
    second = { y: botY - r * 2 - over - copyH / 2, z: secondZ, copies: extraDeckCopies };
  } else {
    for (let i = 0; i <= 16; i += 1) {
      const a = (i / 16) * -(Math.PI / 2);
      webPts.push({
        y: botY + r * Math.sin(a),
        z: -r + r * Math.cos(a),
        ny: Math.sin(a),
        nz: Math.cos(a),
        along: botAlong + ((i / 16) * arcLen) / pitch,
      });
    }
    webPts.push({
      y: botY - r,
      z: -height * 1.2,
      ny: -1,
      nz: 0,
      along: botAlong + (arcLen + height * 1.2 - r) / pitch,
    });
  }

  for (const pt of webPts) {
    push(-width / 2, pt.y, pt.z, 0, pt.ny, pt.nz, 0, pt.along);
    push(width / 2, pt.y, pt.z, 0, pt.ny, pt.nz, 1, pt.along);
  }
  closePart(0);

  // Polished steel rollers
  const halfRoller = width / 2 + Math.max(40, width * 0.09);
  const addRoller = (cy: number, cz: number, rad: number) => {
    for (let i = 0; i <= 40; i += 1) {
      const a = (i / 40) * Math.PI * 2;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      push(-halfRoller, cy + rad * sa, cz + rad * ca, 0, sa, ca, 0, 0);
      push(halfRoller, cy + rad * sa, cz + rad * ca, 0, sa, ca, 1, 0);
    }
    closePart(1);
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 20; i += 1) {
        for (const k of [i, 40 - i]) {
          const a = (k / 40) * Math.PI * 2;
          push(side * halfRoller, cy + rad * Math.sin(a), cz + rad * Math.cos(a), side, 0, 0, 0, 0);
        }
      }
      closePart(1);
    }
  };

  addRoller(topY, -r, r - 1.5);
  if (second) {
    addRoller(botY, r, r - 1.5);
    addRoller(botY - r * 2, r + deckOut, r - 1.5);
    addRoller(lowestY, second.z - r, r - 1.5);
    addRoller(botY - r * 2.62, r + deckOut * 0.5, r * 0.6);
  } else {
    addRoller(botY, -r, r - 1.5);
  }
  addRoller(deckY + r, -far + r, r - 1.5);
  addRoller(deckY - r * 0.62, -far * 0.36, r * 0.6);
  addRoller(deckY - r * 0.62, -far * 0.68, r * 0.6);

  // Side steel frames
  const addQuad = (pts: Vec3[], nx: number, ny: number, nz: number, kind = 2) => {
    pts.forEach(([x, y, z], i) => push(x, y, z, nx, ny, nz, i < 2 ? 0 : 1, i % 2));
    closePart(kind);
  };
  const frameThick = Math.max(60, width * 0.12);
  const floorY = lowestY - r * 3;
  for (const s of [-1, 1]) {
    const x0 = s * halfRoller;
    const x1 = s * (halfRoller + frameThick);
    const towerTop = deckY + r + farRise;
    if (second) {
      addQuad([[x0, floorY, second.z - r * 0.2], [x0, botY - r * 1.3, second.z - r * 0.2], [x0, floorY, -r * 0.2], [x0, botY - r * 1.3, -r * 0.2]], -s, 0, 0);
    }
    addQuad([[x0, floorY, -r * 0.2], [x0, deckY - r * 0.3, -r * 0.2], [x0, floorY, -depth], [x0, deckY - r * 0.3, -depth]], -s, 0, 0);
    addQuad([[x0, floorY, -far + r * 2.4], [x0, towerTop, -far + r * 2.4], [x1, floorY, -far + r * 2.4], [x1, towerTop, -far + r * 2.4]], 0, 0, 1);
  }

  // Dark floor with lamp pool
  const span = depth * 3;
  addQuad([[-span, floorY, span], [span, floorY, span], [-span, floorY, -span], [span, floorY, -span]], 0, 1, 0, 3);

  return {
    data: new Float32Array(verts),
    parts,
    depth,
    over,
    dims: { unit, deck: deckY, far, radius: r, second },
  };
}

const FOLD_SEGS = 24;

export function createPressEngine(doubleHeight = false, customHeight?: number, extraDeckCopies = 0): PressEngine | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const width = window.innerWidth;
  const height = customHeight ?? window.innerHeight;
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  const gap = 40;
  const copy = doubleHeight ? height * 2 : height;
  const pitch = copy + gap;

  canvas.className = 'press';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const sceneProg = compileProgram(gl, PRESS_VERT, PRESS_FRAG, 'press-scene');
  const postProg = compileProgram(gl, POST_VERT, POST_FRAG, 'press-post');
  if (!sceneProg || !postProg) return null;

  const geom = buildMachineGeometry(width, height, copy, pitch, extraDeckCopies);
  const bindLayout = () => {
    for (const [name, size, off] of [
      ['aPosition', 3, 0],
      ['aNormal', 3, 12],
      ['aWeb', 2, 24],
    ] as const) {
      const loc = gl.getAttribLocation(sceneProg.program, name);
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 32, off);
      }
    }
  };

  const machineVao = gl.createVertexArray();
  gl.bindVertexArray(machineVao);
  const machineBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, machineBuf);
  gl.bufferData(gl.ARRAY_BUFFER, geom.data, gl.STATIC_DRAW);
  bindLayout();

  // Dynamic cut/folded sheet geometry
  const looseVerts = new Float32Array((12 + (FOLD_SEGS + 1) * 2) * 8);
  const looseVao = gl.createVertexArray();
  gl.bindVertexArray(looseVao);
  const looseBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, looseBuf);
  gl.bufferData(gl.ARRAY_BUFFER, looseVerts.byteLength, gl.DYNAMIC_DRAW);
  bindLayout();

  const updateLoose = (cut: number, foldRad: number) => {
    let ptr = 0;
    const put = (x: number, y: number, z: number, ny: number, nz: number, u: number, vPx: number) => {
      looseVerts.set([x, y, z, 0, ny, nz, u, vPx / pitch], ptr);
      ptr += 8;
    };
    const half = copy / 2;
    const quad = (y0: number, y1: number, v0: number, v1: number) => {
      put(-width / 2, y0, 0, 0, 1, 0, v0);
      put(width / 2, y0, 0, 0, 1, 1, v0);
      put(-width / 2, y1, 0, 0, 1, 0, v1);
      put(width / 2, y1, 0, 0, 1, 1, v1);
    };
    quad(half, 0, 0, half);
    quad(half + geom.over, half + geom.over * cut, -geom.over, -geom.over * cut);
    quad(-half - gap - geom.over * cut, -half - geom.over, copy + gap + geom.over * cut, copy + geom.over);

    let y = 0;
    let z = 0;
    const segLen = half / FOLD_SEGS;
    for (let i = 0; i <= FOLD_SEGS; i += 1) {
      const f = i / FOLD_SEGS;
      const a = foldRad * (0.9 + 0.2 * f);
      if (i > 0) {
        const midA = foldRad * (0.9 + 0.2 * (f - 0.5 / FOLD_SEGS));
        y -= segLen * Math.cos(midA);
        z -= segLen * Math.sin(midA);
      }
      put(-width / 2, y, z, -Math.sin(a), Math.cos(a), 0, half + half * f);
      put(width / 2, y, z, -Math.sin(a), Math.cos(a), 1, half + half * f);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, looseBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, looseVerts);
  };

  // Full-screen triangle for DoF post-process
  const postVao = gl.createVertexArray();
  gl.bindVertexArray(postVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const cornerLoc = gl.getAttribLocation(postProg.program, 'aCorner');
  gl.enableVertexAttribArray(cornerLoc);
  gl.vertexAttribPointer(cornerLoc, 2, gl.FLOAT, false, 0, 0);

  // Offscreen FBO
  const sceneTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, sceneTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const depthRb = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depthRb);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, canvas.width, canvas.height);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRb);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;

  const paperRgb = colorToRgb01(getCssVar('--paper') || '#eeeae3');
  const roomRgb: Vec3 = [0.05, 0.047, 0.045];
  const fov = (30 * Math.PI) / 180;
  const facing = height / 2 / Math.tan(fov / 2);
  const reach = facing * 5;

  const plateTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, plateTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([...paperRgb.map((v) => Math.round(v * 255)), 255]),
  );

  let mountedCopies = 1;
  let plateH = 1;
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const mipScratch = new WeakMap<HTMLCanvasElement, HTMLCanvasElement[]>();
  const allScratch = new Set<HTMLCanvasElement>();

  const cameraMatrix = (p: Pick<PressRenderParams, 'eye' | 'target' | 'roll' | 'fov'>) =>
    buildViewMatrix(p.eye, p.target, p.roll, p.fov, width / height, facing * 0.05, facing * 14);

  return {
    canvas,
    width,
    height,
    gap,
    copy,
    fov,
    facing,
    machine: geom.dims,
    cameraMatrix,
    plateScale(copies: number, maxDim = 4096) {
      const cap = Math.min(maxDim, maxTex);
      return Math.min(dpr, cap / width, cap / (copies * pitch));
    },
    mount(plateCanvas: HTMLCanvasElement, copies: number) {
      mountedCopies = copies;
      plateH = plateCanvas.height;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, plateTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, plateCanvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) {
        const maxA = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
        gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxA));
      }
    },
    patch(patchCanvas: HTMLCanvasElement, x: number, y: number) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, plateTex);
      let src = patchCanvas;
      let levels = mipScratch.get(patchCanvas);
      if (!levels) {
        levels = [document.createElement('canvas'), document.createElement('canvas')];
        levels.forEach((c) => allScratch.add(c));
        mipScratch.set(patchCanvas, levels);
      }
      for (let lvl = 0; lvl < 3; lvl += 1) {
        if (lvl > 0) {
          const dst = levels[lvl - 1];
          const w = Math.max(1, patchCanvas.width >> lvl);
          const h = Math.max(1, patchCanvas.height >> lvl);
          if (dst.width !== w) dst.width = w;
          if (dst.height !== h) dst.height = h;
          const dctx = dst.getContext('2d')!;
          dctx.globalCompositeOperation = 'copy';
          dctx.drawImage(src, 0, 0, w, h);
          src = dst;
        }
        gl.texSubImage2D(gl.TEXTURE_2D, lvl, x >> lvl, y >> lvl, gl.RGBA, gl.UNSIGNED_BYTE, src);
      }
    },
    render(p: PressRenderParams) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(roomRgb[0], roomRgb[1], roomRgb[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.useProgram(sceneProg.program);
      gl.bindVertexArray(machineVao);
      gl.uniformMatrix4fv(sceneProg.at('uView'), false, cameraMatrix(p));
      gl.uniform3fv(sceneProg.at('uEye'), p.eye);
      gl.uniform3fv(sceneProg.at('uPaper'), paperRgb);
      gl.uniform3fv(sceneProg.at('uRoom'), roomRgb);
      gl.uniform3f(sceneProg.at('uLamp'), 0, -geom.dims.unit * 0.5 + (p.lamp ?? 0), geom.dims.unit * 2.2);
      gl.uniform1f(sceneProg.at('uDepth'), geom.depth);
      gl.uniform1f(sceneProg.at('uReach'), reach);
      gl.uniform1f(sceneProg.at('uFlat'), p.light ?? p.flat);
      gl.uniform1f(sceneProg.at('uCopies'), mountedCopies);
      gl.uniform1f(sceneProg.at('uOffset'), mountedCopies > 1 ? p.offset : p.offset % 1);
      gl.uniform1f(sceneProg.at('uOld'), p.old ?? -1);
      const smear = p.speed * p.shutter;
      gl.uniform1f(sceneProg.at('uSmear'), smear);
      const tapPx = ((smear / 16) / mountedCopies) * plateH;
      gl.uniform1f(sceneProg.at('uSoft'), tapPx > 1 ? Math.log2(tapPx) * 0.6 : 0);
      gl.uniform1f(sceneProg.at('uInk'), p.ink);
      gl.uniform1f(sceneProg.at('uSpin'), p.time * 0.0004 * p.speed);
      gl.uniform1i(sceneProg.at('uPlate'), 0);
      gl.uniform1f(sceneProg.at('uLoose'), 0);

      for (const part of geom.parts) {
        if (p.cut !== undefined && part.kind === 0) continue;
        gl.uniform1i(sceneProg.at('uKind'), part.kind);
        gl.drawArrays(gl.TRIANGLE_STRIP, part.first, part.count);
      }

      if (p.cut !== undefined) {
        updateLoose(p.cut, p.fold ?? 0);
        gl.bindVertexArray(looseVao);
        gl.uniform1i(sceneProg.at('uKind'), 0);
        gl.uniform1f(sceneProg.at('uLoose'), 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.drawArrays(gl.TRIANGLE_STRIP, 4, 4);
        gl.drawArrays(gl.TRIANGLE_STRIP, 8, 4);
        gl.drawArrays(gl.TRIANGLE_STRIP, 12, (FOLD_SEGS + 1) * 2);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(postProg.program);
      gl.bindVertexArray(postVao);
      gl.uniform1i(postProg.at('uScene'), 1);
      gl.uniform2f(postProg.at('uSize'), canvas.width, canvas.height);
      const dist = Math.hypot(...vSub(p.eye, p.focus));
      gl.uniform1f(postProg.at('uFocus'), Math.min(1, dist / reach));
      gl.uniform1f(postProg.at('uAperture'), p.aperture * dpr);
      gl.uniform1f(postProg.at('uFlat'), p.flat);
      gl.uniform1f(postProg.at('uTime'), (p.time % 1000) * 0.37);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      canvas.remove();
      for (const c of allScratch) {
        c.width = 0;
        c.height = 0;
      }
      allScratch.clear();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
