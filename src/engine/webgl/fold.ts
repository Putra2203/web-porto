/**
 * WebGL2 Engine #3 — 3D Over-the-Fold Unfold
 * - Default mode: Pulls camera into the 3D press room (using PressEngine) while the lower half swings
 *   down from behind with a critically-damped spring (ω=13 active, ω=34 settle), live halftone patching,
 *   and 3D ray-plane mouse projection so the printer's loupe works straight through the WebGL canvas!
 * - Plain mode (?fold=plain): Dedicated 24-segment hinged paper shader with exponential crease shadow.
 * - Includes the 7-second idle scroll nudge peeking down to hint the front page can be unfolded!
 */
import {
  clamp,
  degToRad,
  disposeCanvas,
  getCssTime,
  getCssVar,
  getLargeViewportHeight,
  isMotionOn,
  smoothstep,
} from '../core/motion';
import { plateElements } from '../core/plating';
import { getHalftoneVersion, isHalftoneLouped, notifyLoupes, setLoupeProjection } from '../halftone/renderer';
import { buildViewMatrix, compileProgram, smootherstep } from './math';
import { createPressEngine, type PressEngine } from './press';

const PLAIN_VERT = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec2 aPlace;
uniform mat4 uView;
uniform float uShift;
out vec3 vNormal;
out vec2 vPlace;
void main() {
  vNormal = aNormal;
  vPlace = aPlace;
  gl_Position = uView * vec4(aPosition, 1.0);
  gl_Position.y += uShift * gl_Position.w;
}`;

const PLAIN_FRAG = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec2 vPlace;
uniform sampler2D uPlate;
uniform int uKind;
uniform float uBack;
uniform float uDeep;
uniform vec3 uRoom;
out vec4 colour;

const vec3 LIGHT = normalize(vec3(0.0, 0.25, 1.0));

void main() {
  if (uKind == 1) {
    colour = vec4(uRoom * (0.55 + 0.45 * smoothstep(0.0, 0.5, vPlace.y)), 1.0);
    return;
  }
  vec3 printed = texture(uPlate, vPlace).rgb;
  float lit = 0.3 + 0.7 * clamp(dot(normalize(vNormal), LIGHT), 0.0, 1.0);
  float flat_ = 0.3 + 0.7 * LIGHT.z;
  float crease = 1.0 - 0.45 * uBack * exp(-vPlace.y * uDeep / 70.0);
  colour = vec4(printed * min(lit / flat_, 1.1) * crease, 1.0);
}`;

function initPlainFold(scope: ParentNode): () => void {
  const sheet = scope.querySelector<HTMLElement>('.sheet');
  const foldEl = sheet?.querySelector<HTMLElement>(':scope > .fold');
  if (!sheet || !foldEl || !isMotionOn()) return () => {};
  if (location.hash || foldEl.getBoundingClientRect().top < window.innerHeight * 0.5) return () => {};

  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) return () => {};
  const prog = compileProgram(gl, PLAIN_VERT, PLAIN_FRAG, 'fold-plain');
  if (!prog) return () => {};

  gl.useProgram(prog.program);
  const SEGS = 24;
  const MAX_RAD = degToRad(84);
  const verts = new Float32Array((4 + (SEGS + 1) * 2) * 8);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, verts.byteLength, gl.DYNAMIC_DRAW);
  for (const [name, sz, off] of [
    ['aPosition', 3, 0],
    ['aNormal', 3, 12],
    ['aPlace', 2, 24],
  ] as const) {
    const loc = gl.getAttribLocation(prog.program, name);
    if (loc >= 0) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, sz, gl.FLOAT, false, 32, off);
    }
  }

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(prog.at('uPlate'), 0);
  gl.uniform3f(prog.at('uRoom'), 0.05, 0.047, 0.045);

  canvas.className = 'fold-sheet';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.visibility = 'hidden';
  document.body.append(canvas);
  sheet.setAttribute('data-folded', '');

  const fov = degToRad(30);
  const slug = document.querySelector<HTMLElement>('.slug');
  let w = 0;
  let h = 0;
  let dist = 0;
  let topPx = -1;
  let ready = false;
  let alive = true;
  let springPos = 0;
  let springVel = 0;
  let lastT = 0;
  let raf = 0;

  const belowEls = () => {
    const list: Element[] = [];
    for (let el = foldEl.nextElementSibling; el; el = el.nextElementSibling) list.push(el);
    return list;
  };

  const syncTop = () => {
    const t = Math.round(foldEl.getBoundingClientRect().bottom + window.scrollY);
    if (t !== topPx) {
      topPx = t;
      canvas.style.top = `${t}px`;
    }
  };

  const draw = (foldBottom: number) => {
    if (!ready) return;
    const topY = h / 2 - foldBottom;
    const ang = MAX_RAD * (1 - springPos);
    let ptr = 0;
    const put = (x: number, y: number, z: number, ny: number, nz: number, u: number, v: number) => {
      verts.set([x, y, z, 0, ny, nz, u, v], ptr);
      ptr += 8;
    };
    put(-w / 2, topY, 0, 0, 1, 0, 0);
    put(w / 2, topY, 0, 0, 1, 1, 0);
    put(-w / 2, topY - h, 0, 0, 1, 0, 1);
    put(w / 2, topY - h, 0, 0, 1, 1, 1);

    let y = topY;
    let z = 0;
    const step = h / SEGS;
    for (let i = 0; i <= SEGS; i += 1) {
      const f = i / SEGS;
      const a = ang * (0.86 + 0.28 * f);
      if (i > 0) {
        const mid = ang * (0.86 + 0.28 * (f - 0.5 / SEGS));
        y -= step * Math.cos(mid);
        z -= step * Math.sin(mid);
      }
      put(-w / 2, y, z, -Math.sin(a), Math.cos(a), 0, f);
      put(w / 2, y, z, -Math.sin(a), Math.cos(a), 1, f);
    }

    gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts);
    gl.uniform1f(prog.at('uShift'), (2 * foldBottom) / h);
    gl.uniform1i(prog.at('uKind'), 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.uniform1i(prog.at('uKind'), 0);
    gl.uniform1f(prog.at('uBack'), clamp(Math.sin(ang)));
    gl.drawArrays(gl.TRIANGLE_STRIP, 4, (SEGS + 1) * 2);
  };

  const done = () => {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
    sheet.removeAttribute('data-folded');
    canvas
      .animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: getCssTime('--t-snap') || 120,
        easing: 'linear',
        fill: 'forwards',
      })
      .finished.finally(() => {
        canvas.remove();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      });
  };

  const tick = (now: number) => {
    raf = 0;
    if (!alive) return;
    const bot = foldEl.getBoundingClientRect().bottom;
    if (bot < -h * 0.25) {
      done();
      return;
    }
    const visH = window.innerHeight - (slug?.offsetHeight ?? 0);
    const target = clamp((visH - bot) / (h * 0.58));
    const dt = Math.min(0.034, lastT ? (now - lastT) / 1000 : 0.016);
    lastT = now;
    springVel += (95 * (target - springPos) - 13.5 * springVel) * dt;
    springPos += springVel * dt;
    draw(bot);
    const settled = Math.abs(target - springPos) < 0.0015 && Math.abs(springVel) < 0.02;
    if (settled && target >= 1) done();
    else if (settled) lastT = 0;
    else raf = requestAnimationFrame(tick);
  };

  const schedule = () => {
    if (alive && !raf) raf = requestAnimationFrame(tick);
  };

  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = document.documentElement.clientWidth;
    h = getLargeViewportHeight();
    dist = h / 2 / Math.tan(fov / 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniformMatrix4fv(prog.at('uView'), false, buildViewMatrix([0, 0, dist], [0, 0, 0], 0, fov, w / h, dist * 0.05, dist * 6));
    gl.uniform1f(prog.at('uDeep'), h);
    syncTop();
  };

  const capture = () => {
    if (!alive) return;
    syncTop();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const maxT = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    const p = plateElements(belowEls(), w, h, 0, Math.min(dpr, maxT / w, maxT / h), foldEl.getBoundingClientRect().bottom);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p.canvas);
    disposeCanvas(p.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    ready = true;
    draw(foldEl.getBoundingClientRect().bottom);
    canvas.style.visibility = '';
    schedule();
  };

  window.addEventListener('scroll', schedule, { passive: true });
  resize();
  document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(capture)));

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('scroll', schedule);
    sheet.removeAttribute('data-folded');
    canvas.remove();
  };
}

function initPressRoomFold(scope: ParentNode): () => void {
  const sheet = scope.querySelector<HTMLElement>('.sheet');
  const foldEl = sheet?.querySelector<HTMLElement>(':scope > .fold');
  const view = sheet?.closest<HTMLElement>('[data-taxi-view]');
  if (!sheet || !foldEl || !view || !isMotionOn()) return () => {};

  const root = document.documentElement;
  const slug = document.querySelector<HTMLElement>('.slug');
  const MAX_FOLD = Math.PI * 0.985;
  const YAW_MAX = degToRad(26);
  const PITCH_MAX = degToRad(9);
  const FOV_ADD = degToRad(10);
  const OMEGA_ACTIVE = 13;
  const OMEGA_SETTLE = 34;

  let alive = true;
  let press: PressEngine | null = null;
  let initTimer = 0;
  let raf = 0;
  let masterPlate: HTMLCanvasElement | null = null;
  let pScale = 1;
  let patches: Array<{
    from: HTMLCanvasElement;
    patch: HTMLCanvasElement;
    x: number;
    y: number;
    origin: number;
    left: number;
    top: number;
    width: number;
    height: number;
    down: number;
    ground: string;
    lastVer: number;
  }> = [];

  const visH = () => window.innerHeight - (slug?.offsetHeight ?? 0);
  const foldGoal = (bot: number) => smoothstep(clamp((visH() - bot) / Math.max(1, visH())));

  sheet.toggleAttribute('data-folded', foldGoal(foldEl.getBoundingClientRect().bottom) < 1);

  const capturePlate = () => {
    if (!press) return;
    const { width: w, height: h, gap } = press;
    root.dispatchEvent(new CustomEvent('fold:plating', { detail: view }));
    root.setAttribute('data-plating', '');
    const foldBot = foldEl.getBoundingClientRect().bottom;
    const paper = getCssVar('--paper') || '#eeeae3';
    pScale = press.plateScale(1);
    const halfPx = Math.round(h * pScale);
    const out = document.createElement('canvas');
    out.width = Math.round(w * pScale);
    out.height = Math.round((h * 2 + gap) * pScale);
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, out.width, out.height);

    const upper = plateElements([view], w, h, 0, pScale, foldBot - h);
    ctx.drawImage(upper.canvas, 0, 0);
    disposeCanvas(upper.canvas);

    const below: Element[] = [foldEl];
    for (let el = foldEl.nextElementSibling; el; el = el.nextElementSibling) below.push(el);
    const lower = plateElements(below, w, h, 0, pScale, foldBot);
    ctx.drawImage(lower.canvas, 0, halfPx);
    disposeCanvas(lower.canvas);

    press.mount(out, 1);
    disposeCanvas(masterPlate, ...patches.map((p) => p.patch));
    masterPlate = out;
    patches = [];

    const align4 = (v: number, up: boolean) => (up ? Math.ceil(v / 4) : Math.floor(v / 4)) * 4;
    for (const c of sheet.querySelectorAll<HTMLCanvasElement>('canvas[data-halftone]')) {
      const r = c.getBoundingClientRect();
      if (r.width <= 0 || r.bottom <= foldBot - h || r.top >= foldBot + h) continue;
      const isLower = r.top >= foldBot - 1;
      const origin = isLower ? halfPx : 0;
      const topRel = r.top - (isLower ? foldBot : foldBot - h);
      const x0 = clamp(align4(r.left * pScale, false), 0, out.width);
      const y0 = clamp(align4(origin + topRel * pScale, false), align4(origin, true), origin + halfPx);
      const x1 = clamp(align4(r.right * pScale, true), 0, align4(out.width, false));
      const y1 = clamp(align4(origin + (topRel + r.height) * pScale, true), 0, align4(origin + halfPx, false));
      if (x1 - x0 < 4 || y1 - y0 < 4) continue;
      const pCanvas = document.createElement('canvas');
      pCanvas.width = x1 - x0;
      pCanvas.height = y1 - y0;
      patches.push({
        from: c,
        patch: pCanvas,
        x: x0,
        y: y0,
        origin,
        left: r.left,
        top: topRel,
        width: r.width,
        height: r.height,
        down: r.top - (foldBot - h),
        ground: paper,
        lastVer: getHalftoneVersion(c),
      });
    }
    root.removeAttribute('data-plating');
  };

  const syncLiveHalftones = (foldBot: number) => {
    if (!press || !masterPlate) return;
    for (const pt of patches) {
      const sy = foldBot - press.height + pt.down;
      if (sy + pt.height < 0 || sy > window.innerHeight || pt.from.width === 0) continue;
      const ver = getHalftoneVersion(pt.from);
      if (ver === pt.lastVer) continue;
      pt.lastVer = ver;
      const pctx = pt.patch.getContext('2d')!;
      const { width: pw, height: ph } = pt.patch;
      pctx.setTransform(1, 0, 0, 1, 0, 0);
      pctx.drawImage(masterPlate, pt.x, pt.y, pw, ph, 0, 0, pw, ph);
      pctx.setTransform(pScale, 0, 0, pScale, -pt.x, pt.origin - pt.y);
      pctx.fillStyle = pt.ground;
      pctx.fillRect(pt.left, pt.top, pt.width, pt.height);
      pctx.drawImage(pt.from, pt.left, pt.top, pt.width, pt.height);
      press.patch(pt.patch, pt.x, pt.y);
    }
  };

  let lastCam: { camera: Float32Array; line: number; fold: number } | null = null;
  const projectPointer = (clientX: number, clientY: number) => {
    if (!press || !lastCam) return null;
    const m = lastCam.camera;
    const nx = (clientX / press.width) * 2 - 1;
    const ny = 1 - (clientY / press.height) * 2;
    const a = m[0] - nx * m[3];
    const b = m[4] - nx * m[7];
    const c = nx * m[15] - m[12];
    const d = m[1] - ny * m[3];
    const e = m[5] - ny * m[7];
    const f = ny * m[15] - m[13];
    const det = a * e - b * d;
    if (Math.abs(det) < 1e-9) return null;
    const px = (c * e - b * f) / det;
    const py = (a * f - c * d) / det;
    if (m[3] * px + m[7] * py + m[15] <= 0 || Math.abs(px) > press.width / 2 || py > press.height || py < -press.height) {
      return null;
    }
    if (py < 0 && lastCam.fold > 0.02) return null;
    return { x: px + press.width / 2, y: lastCam.line - py };
  };

  let projecting = false;
  const setProject = (on: boolean) => {
    if (on === projecting) return;
    projecting = on;
    setLoupeProjection(on && press ? { element: press.canvas, onPage: projectPointer } : null);
  };

  let cur = 0;
  let vel = 0;
  let lastT = 0;
  let mounted = false;
  let fadeAnim: Animation | null = null;
  let patchBudget = 0;
  let lastScroll = window.scrollY;

  const setMounted = (on: boolean) => {
    if (!press) return;
    const c = press.canvas;
    if (on) {
      if (fadeAnim) {
        fadeAnim.cancel();
        fadeAnim = null;
      }
      if (!mounted) {
        document.body.append(c);
        patchBudget = 32;
      }
      c.style.pointerEvents = '';
      mounted = true;
      setProject(true);
      return;
    }
    if (!mounted || fadeAnim) return;
    setProject(false);
    c.style.pointerEvents = 'none';
    const anim = c.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: getCssTime('--t-snap') || 120,
      easing: 'linear',
      fill: 'forwards',
    });
    fadeAnim = anim;
    anim.finished.then(
      () => {
        if (fadeAnim === anim) {
          fadeAnim = null;
          mounted = false;
          c.remove();
          anim.cancel();
        }
      },
      () => {},
    );
  };

  const drawScene = (now: number, foldBot: number) => {
    if (!press) return;
    const { width: w, height: h, facing } = press;
    const aspect = Math.min(1, w / h);
    const arc = Math.sin(Math.PI * clamp(cur));
    const look = smootherstep(arc / 0.5);
    const lineY = foldBot - h / 2;
    const dist = facing * (1 + (0.16 + 0.12 * aspect) * arc);
    const sway = Math.sin(now * 0.00042) * degToRad(0.7) * arc;
    const yaw = YAW_MAX * arc + sway;
    const pitch = PITCH_MAX * arc;
    const eye: [number, number, number] = [
      Math.sin(yaw) * Math.cos(pitch) * dist,
      lineY - Math.sin(pitch) * dist,
      Math.cos(yaw) * Math.cos(pitch) * dist,
    ];
    const target: [number, number, number] = [0, lineY, 0];
    const roll = 0.035 * arc;
    const fov = press.fov + FOV_ADD * arc;
    const openFrac = smootherstep((clamp(cur) - 0.07) / 0.68);
    const foldRad = MAX_FOLD * (1 - openFrac);

    lastCam = { camera: press.cameraMatrix({ eye, target, roll, fov }), line: foldBot, fold: foldRad };
    press.render({
      eye,
      target,
      roll,
      fov,
      offset: 0,
      speed: 0,
      shutter: 0,
      ink: 1,
      flat: 1 - 0.92 * look,
      light: 1 - 0.6 * look,
      cut: 1,
      fold: foldRad,
      focus: [0, 0, 0],
      aperture: 24 * look,
      time: now,
    });
  };

  const tick = (now: number) => {
    raf = 0;
    if (!alive) return;
    const bot = foldEl.getBoundingClientRect().bottom;
    const goal = foldGoal(bot);

    if (!press || document.querySelector('.pressview') || root.hasAttribute('data-press')) {
      cur = goal;
      vel = 0;
      lastT = 0;
      if (press && mounted) {
        fadeAnim?.cancel();
        fadeAnim = null;
        mounted = false;
        setProject(false);
        press.canvas.remove();
      }
      if (!press && goal > 0 && !root.hasAttribute('data-press') && !document.querySelector('.pressview')) {
        bootPress();
      }
      // Never expose a blank hidden region below the fold while press is not yet initialized
      sheet.toggleAttribute('data-folded', press ? goal < 1 : goal <= 0);
      return;
    }

    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 1 / 60);
    lastT = now;
    const atRest = goal <= 0 || goal >= 1;
    const omega = atRest ? OMEGA_SETTLE : OMEGA_ACTIVE;
    const x = cur - goal;
    const decay = Math.exp(-omega * dt);
    const c2 = vel + omega * x;
    cur = goal + (x + c2 * dt) * decay;
    vel = (vel - omega * c2 * dt) * decay;

    if (Math.abs(cur - goal) < 0.0008 && Math.abs(vel) < 0.01) {
      cur = goal;
      vel = 0;
    }

    if (window.scrollY !== lastScroll) {
      lastScroll = window.scrollY;
      patchBudget = 40;
    }

    if (atRest) {
      sheet.toggleAttribute('data-folded', goal < 1);
      setMounted(false);
      if (!mounted) {
        cur = goal;
        vel = 0;
        lastT = 0;
        return;
      }
    } else {
      setMounted(true);
      sheet.setAttribute('data-folded', '');
    }

    if (mounted && !fadeAnim) notifyLoupes();
    if (patches.some((p) => isHalftoneLouped(p.from))) patchBudget = Math.max(patchBudget, 2);
    if (patchBudget > 0) {
      patchBudget -= 1;
      syncLiveHalftones(bot);
    }
    drawScene(now, bot);
    raf = requestAnimationFrame(tick);
  };

  const schedule = () => {
    if (alive && !raf) raf = requestAnimationFrame(tick);
  };

  const teardown = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    clearTimeout(initTimer);
    fadeAnim = null;
    mounted = false;
    lastCam = null;
    setProject(false);
    press?.destroy();
    press = null;
    disposeCanvas(masterPlate, ...patches.map((p) => p.patch));
    masterPlate = null;
    patches = [];
  };

  const bootPress = () => {
    if (!alive || press) return;
    if (document.querySelector('canvas.press:not(.unfold__press), [data-leaving], .pressview')) {
      initTimer = window.setTimeout(bootPress, 160);
      return;
    }
    const eng = createPressEngine(true, getLargeViewportHeight());
    if (!eng) {
      sheet.removeAttribute('data-folded');
      return;
    }
    eng.canvas.classList.add('unfold__press');
    press = eng;
    capturePlate();
    cur = foldGoal(foldEl.getBoundingClientRect().bottom) < 0.5 ? 0 : 1;
    vel = 0;
    lastT = 0;
    schedule();
  };

  const rebuild = (delay: number) => {
    teardown();
    if (isMotionOn()) {
      sheet.toggleAttribute('data-folded', foldGoal(foldEl.getBoundingClientRect().bottom) < 1);
      initTimer = window.setTimeout(bootPress, delay);
    } else {
      sheet.removeAttribute('data-folded');
    }
  };

  // Free WebGL context when scrolled far below fold; restore when returning
  let slept = false;
  const checkSleep = () => {
    const bot = foldEl.getBoundingClientRect().bottom;
    if (!slept && press && bot < -window.innerHeight * 2.5) {
      slept = true;
      teardown();
      sheet.removeAttribute('data-folded');
    } else if (slept && bot > -window.innerHeight * 1.5) {
      slept = false;
      if (isMotionOn()) initTimer = window.setTimeout(bootPress, 80);
    }
  };

  // 7-second Idle Scroll Nudge (peeks down slightly to invite unfolding!)
  let nudgeRaf = 0;
  const cancelNudge = () => {
    cancelAnimationFrame(nudgeRaf);
    nudgeRaf = 0;
  };
  const runIdleNudge = () => {
    if (!alive || window.scrollY > 2 || foldEl.getBoundingClientRect().top > window.innerHeight) return;
    if (!press || document.querySelector('canvas.press:not(.unfold__press)')) {
      nudgeTimer = window.setTimeout(runIdleNudge, 1500);
      return;
    }
    const t0 = performance.now();
    const peek = Math.min(140, window.innerHeight * 0.16);
    const step = (now: number) => {
      const p = (now - t0) / 1300;
      if (p >= 1) {
        window.scrollTo(0, 0);
        nudgeRaf = 0;
        return;
      }
      const ease = p < 0.4 ? 1 - (1 - p / 0.4) ** 3 : (1 - (p - 0.4) / 0.6) ** 2;
      window.scrollTo(0, peek * ease);
      nudgeRaf = requestAnimationFrame(step);
    };
    nudgeRaf = requestAnimationFrame(step);
  };
  let nudgeTimer = window.setTimeout(runIdleNudge, 7000);
  const stopNudge = () => {
    clearTimeout(nudgeTimer);
    cancelNudge();
  };

  let lastW = window.innerWidth;
  const onResize = () => {
    if (window.innerWidth === lastW) schedule();
    else {
      lastW = window.innerWidth;
      rebuild(420);
    }
  };
  const onProof = () => rebuild(260);
  const onPageReady = () => {
    if (!press && !slept && alive && isMotionOn()) {
      clearTimeout(initTimer);
      initTimer = window.setTimeout(bootPress, 140);
    }
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('scroll', checkSleep, { passive: true });
  window.addEventListener('resize', onResize);
  root.addEventListener('fold:proof', onProof);
  root.addEventListener('fold:page', onPageReady);
  for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) {
    window.addEventListener(ev, stopNudge, { passive: true });
  }

  document.fonts.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(bootPress)));

  return () => {
    alive = false;
    stopNudge();
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('scroll', checkSleep);
    window.removeEventListener('resize', onResize);
    root.removeEventListener('fold:proof', onProof);
    root.removeEventListener('fold:page', onPageReady);
    for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) {
      window.removeEventListener(ev, stopNudge);
    }
    teardown();
    sheet.removeAttribute('data-folded');
  };
}

export function initFold(scope: ParentNode = document): () => void {
  const mode = new URLSearchParams(location.search).get('fold');
  return mode === 'plain' ? initPlainFold(scope) : initPressRoomFold(scope);
}
