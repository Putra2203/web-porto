export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number]; // x, y, z, w

export function vSub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vDot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vCross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vNorm(a: Vec3): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

export function buildViewMatrix(
  eye: Vec3,
  target: Vec3,
  roll: number,
  fovRad: number,
  aspect: number,
  near: number,
  far: number,
): Float32Array {
  const f = vNorm(vSub(target, eye));
  const worldUp: Vec3 = [Math.sin(roll), Math.cos(roll), 0];
  const r = vNorm(vCross(f, worldUp));
  const u = vCross(r, f);

  const t = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);

  // Column-major Projection * View
  const px = t / aspect;
  const py = t;
  const pz = (far + near) * nf;
  const pw = 2 * far * near * nf;

  const tx = -vDot(r, eye);
  const ty = -vDot(u, eye);
  const tz = vDot(f, eye);

  return new Float32Array([
    r[0] * px, u[0] * py, -f[0] * pz, f[0],
    r[1] * px, u[1] * py, -f[1] * pz, f[1],
    r[2] * px, u[2] * py, -f[2] * pz, f[2],
    tx * px,   ty * py,   tz * pz + pw, -tz,
  ]);
}

export interface CameraKeyframe {
  at: number;
  eye: Vec3;
  target: Vec3;
  fov: number;
  roll: number;
}

export function smootherstep(v: number): number {
  const t = Math.min(1, Math.max(0, v));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return (
    0.5 *
    (2 * p1 +
      (p2 - p0) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
  );
}

export function sampleCameraPath(keys: CameraKeyframe[], tRaw: number): Omit<CameraKeyframe, 'at'> {
  const t = Math.min(1, Math.max(0, tRaw));
  if (t <= keys[0].at) {
    const k = keys[0];
    return { eye: [...k.eye], target: [...k.target], fov: k.fov, roll: k.roll };
  }
  const last = keys[keys.length - 1];
  if (t >= last.at) {
    return { eye: [...last.eye], target: [...last.target], fov: last.fov, roll: last.roll };
  }
  let i = keys.findIndex((_, idx) => idx < keys.length - 1 && t <= keys[idx + 1].at);
  if (i < 0) i = keys.length - 2;
  const k0 = keys[Math.max(0, i - 1)];
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k3 = keys[Math.min(keys.length - 1, i + 2)];
  const s = (t - k1.at) / Math.max(1e-6, k2.at - k1.at);
  const interpVec = (pick: (k: CameraKeyframe) => Vec3): Vec3 => [
    catmullRom(pick(k0)[0], pick(k1)[0], pick(k2)[0], pick(k3)[0], s),
    catmullRom(pick(k0)[1], pick(k1)[1], pick(k2)[1], pick(k3)[1], s),
    catmullRom(pick(k0)[2], pick(k1)[2], pick(k2)[2], pick(k3)[2], s),
  ];
  return {
    eye: interpVec((k) => k.eye),
    target: interpVec((k) => k.target),
    fov: catmullRom(k0.fov, k1.fov, k2.fov, k3.fov, s),
    roll: catmullRom(k0.roll, k1.roll, k2.roll, k3.roll, s),
  };
}

export function qFromAxisAngle(ax: Vec3, rad: number): Quat {
  const n = vNorm(ax);
  const h = rad * 0.5;
  const s = Math.sin(h);
  return [n[0] * s, n[1] * s, n[2] * s, Math.cos(h)];
}

export function qMul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export function qNorm(q: Quat): Quat {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

export function qSlerp(a: Quat, bIn: Quat, t: number): Quat {
  let dot = a[0] * bIn[0] + a[1] * bIn[1] + a[2] * bIn[2] + a[3] * bIn[3];
  const b: Quat = dot < 0 ? [-bIn[0], -bIn[1], -bIn[2], -bIn[3]] : [...bIn];
  if (dot < 0) dot = -dot;
  if (dot > 0.9995) {
    return qNorm([
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
      a[3] + (b[3] - a[3]) * t,
    ]);
  }
  const theta = Math.acos(Math.min(1, dot));
  const sinT = Math.sin(theta);
  const w0 = Math.sin((1 - t) * theta) / sinT;
  const w1 = Math.sin(t * theta) / sinT;
  return [a[0] * w0 + b[0] * w1, a[1] * w0 + b[1] * w1, a[2] * w0 + b[2] * w1, a[3] * w0 + b[3] * w1];
}

export function compileProgram(
  gl: WebGL2RenderingContext,
  vertSrc: string,
  fragSrc: string,
  label: string,
): { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null } | null {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertSrc],
    [gl.FRAGMENT_SHADER, fragSrc],
  ] as const) {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn(`[WebGL:${label}] shader compile failed:`, gl.getShaderInfoLog(sh));
      return null;
    }
    gl.attachShader(program, sh);
    gl.deleteShader(sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn(`[WebGL:${label}] program link failed:`, gl.getProgramInfoLog(program));
    return null;
  }
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    at(name: string) {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
      return cache.get(name) ?? null;
    },
  };
}
