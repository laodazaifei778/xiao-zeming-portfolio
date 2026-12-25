/*
 * Swarm Cursor — Liquid. React Bits / David Haz
 * https://www.reactbits.dev/animations/swarm-cursor
 * Adapted for this portfolio's settled scene, native pointer events and offline use.
 *
 * MIT + Commons Clause License Condition v1.0
 *
 * Copyright (c) 2026 David Haz
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, and distribute the Software **as part of an application, website, or product**, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * ## Commons Clause Restriction
 *
 * You may use this Software, including for any commercial purpose, **so long as you do not sell, sublicense, or redistribute the components themselves-whether alone, in a bundle, or as a ported version.**
 *
 * The same restriction covers the React Bits tools (Background Studio, Texture Lab, Shape Magic, Center Stage, Sound Lab and any tools added later) and the sounds in the sound library. **You may not sell, sublicense, or redistribute the tools or the sounds themselves, or offer the tools or a substantially similar copy of them as a hosted service-whether alone, in a bundle, or as a ported version.**
 *
 * What you make with the tools is yours to use. You can use exported code, images, videos, and audio files in any personal or commercial application, website, or product, including paid ones. **You may not sell or redistribute the exports on their own, either individually or as the product itself, such as a sound, texture, background, or template pack.**
 *
 * ## No Warranty
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
(() => {
  'use strict';

  // The reference preset, in CSS pixels. A smaller cloud fits phone screens.
  const desktop = { count: 800, size: 2.6, spread: 90 };
  const mobile = { count: 360, size: 2.05, spread: 59 };
  const settings = { ...desktop, speed: 1, swirl: 0.6, tail: 0.5, trail: 0.6, wander: 0.5, depth: 0.7 };
  const MAX_PARTICLES = desktop.count;
  const INTRO_SECONDS = 1.4;
  const CELL = 16;
  const MAX_COLS = 72;
  const MAX_ROWS = 48;
  const PRESSURE_STEPS = 12;
  const stage = document.getElementById('stage');
  const scene = document.getElementById('scene');
  const nav = document.querySelector('.mast-nav');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let canvas = document.getElementById('swarm');

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const random = seed => {
    let state = seed >>> 0 || 1;
    return () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4294967296;
    };
  };

  const rectField = (x, y, hx, hy, r, out) => {
    const sx = x < 0 ? -1 : 1;
    const sy = y < 0 ? -1 : 1;
    const qx = Math.abs(x) - (hx - r);
    const qy = Math.abs(y) - (hy - r);
    if (qx > 0 && qy > 0) {
      const l = Math.hypot(qx, qy) || 1;
      out[0] = l - r;
      out[1] = (qx / l) * sx;
      out[2] = (qy / l) * sy;
    } else if (qx > qy) {
      out[0] = qx - r;
      out[1] = sx;
      out[2] = 0;
    } else {
      out[0] = qy - r;
      out[1] = 0;
      out[2] = sy;
    }
    return out;
  };

  // A single instanced draw. White particles can be composited in any order.
  // Layout: x, y, direction x/y, streak length, diameter, opacity, defocus.
  const particles = new Float32Array(MAX_PARTICLES * 8);
  const VERTEX = `#version 300 es
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aAgent;
layout(location = 2) in vec4 aLook;
uniform vec2 uView;
out vec2 vLocal;
out vec2 vHalf;
out float vAlpha;
out float vSoft;

void main() {
  vec2 dir = aAgent.zw;
  vec2 side = vec2(-dir.y, dir.x);
  vec2 extent = aLook.xy * 0.5;
  vec2 pad = extent + 1.0 + aLook.w * 1.5;
  vec2 local = aCorner * pad;
  vec2 center = aAgent.xy - dir * (extent.x - extent.y);
  vec2 pos = center + dir * local.x + side * local.y;
  vLocal = local;
  vHalf = extent;
  vAlpha = aLook.z;
  vSoft = aLook.w;
  vec2 clip = pos / uView * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

  const FRAGMENT = `#version 300 es
precision highp float;
uniform float uRatio;
in vec2 vLocal;
in vec2 vHalf;
in float vAlpha;
in float vSoft;
out vec4 outColor;

void main() {
  vec2 q = vLocal;
  q.x = max(abs(q.x) - (vHalf.x - vHalf.y), 0.0);
  float d = length(q) - vHalf.y;
  float edge = 0.6 / uRatio + vSoft;
  float cover = 1.0 - smoothstep(-edge, edge, d);
  float stretch = clamp(1.0 - vHalf.y / max(vHalf.x, 0.001), 0.0, 1.0);
  float head = clamp((vLocal.x + vHalf.x) / max(2.0 * vHalf.x, 0.001), 0.0, 1.0);
  cover *= mix(1.0, 0.12 + 0.88 * head * head, stretch);
  float alpha = cover * vAlpha;
  outColor = vec4(alpha);
}`;

  const compile = (gl, type, source) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  };

  const link = gl => {
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) return null;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    const uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
    }
    return { program, uniforms };
  };

  function webglRenderer(gl) {
    const shader = link(gl);
    if (!shader) return null;
    gl.useProgram(shader.program);
    const cornerBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const dataBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, dataBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, particles.byteLength, gl.DYNAMIC_DRAW);
    for (const attribute of [1, 2]) {
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, 32, (attribute - 1) * 16);
      gl.vertexAttribDivisor(attribute, 1);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return (view, count) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(shader.uniforms.uView, view.width, view.height);
      gl.uniform1f(shader.uniforms.uRatio, view.ratio);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, particles, 0, count * 8);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    };
  }

  // Canvas fallback for browsers without WebGL 2. Bake the same rounded,
  // soft-edged streaks at a few lengths and focal depths once at startup.
  function canvasRenderer(ctx) {
    const atlas = document.createElement('canvas');
    const lengths = [1, 1.25, 1.5, 2, 2.75, 4, 6, 9, 12, 15];
    const side = 24, step = 4, stride = 20 * step;
    atlas.width = stride * lengths.length;
    atlas.height = side * 9;
    const brush = atlas.getContext('2d');
    const image = brush.createImageData(atlas.width, atlas.height);
    image.data.fill(255);
    for (let y = 0; y < atlas.height; y++) {
      const edge = ((y / side) | 0) * 0.25 + 0.125;
      const v = (y % side + 0.5 - side / 2) / step;
      for (let x = 0; x < atlas.width; x++) {
        const length = lengths[(x / stride) | 0];
        const u = (x % stride + 0.5) / step - 3 - (length - 1) / 2;
        const d = Math.hypot(Math.max(0, Math.abs(u) - (length - 1) / 2), v) - 0.5;
        const a = clamp(0.5 - d / (2 * edge), 0, 1);
        const head = clamp(0.5 + u / length, 0, 1);
        const falloff = 1 - 0.88 * (1 - head * head) * (1 - 1 / length);
        image.data[(y * atlas.width + x) * 4 + 3] = 255 * a * a * (3 - 2 * a) * falloff;
      }
    }
    brush.putImageData(image, 0, 0);
    return (view, count) => {
      ctx.resetTransform();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const ratio = view.ratio;
      for (let k = 0; k < count * 8; k += 8) {
        const diameter = particles[k + 5];
        const aspect = particles[k + 4] / diameter;
        let col = 0;
        while (col < lengths.length - 1 && aspect > (lengths[col] + lengths[col + 1]) / 2) col++;
        const blur = (particles[k + 7] + 0.6 / ratio) / diameter;
        const row = clamp(Math.round((blur - 0.125) * 4), 0, 8);
        const dx = particles[k + 2] * ratio * diameter;
        const dy = particles[k + 3] * ratio * diameter;
        const len = lengths[col];
        ctx.globalAlpha = particles[k + 6];
        ctx.setTransform(dx, dy, -dy, dx, particles[k] * ratio, particles[k + 1] * ratio);
        ctx.drawImage(atlas, col * stride, row * side, (len + 5) * step, side, -len - 2, -3, len + 5, 6);
      }
    };
  }

  function fallback() {
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas = replacement;
    return canvasRenderer(canvas.getContext('2d'));
  }

  function createRenderer() {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl) return canvasRenderer(canvas.getContext('2d'));
    const render = webglRenderer(gl);
    if (!render) return fallback();
    canvas.addEventListener('webglcontextlost', () => { paint = fallback(); }, { once: true });
    return render;
  }

  // Particle state and velocity grid. The simulation is dormant throughout
  // the hammer, glass, powder and lighting sequences.
  const view = { width: 1, height: 1, ratio: 1 };
  const px = new Float32Array(MAX_PARTICLES);
  const py = new Float32Array(MAX_PARTICLES);
  const pz = new Float32Array(MAX_PARTICLES);
  const vx = new Float32Array(MAX_PARTICLES);
  const vy = new Float32Array(MAX_PARTICLES);
  const vz = new Float32Array(MAX_PARTICLES);
  const home = new Float32Array(MAX_PARTICLES);
  const heft = new Float32Array(MAX_PARTICLES);
  const bob = new Float32Array(MAX_PARTICLES);
  const bobRate = new Float32Array(MAX_PARTICLES);
  const grain = new Float32Array(MAX_PARTICLES);
  const glint = new Float32Array(MAX_PARTICLES);
  const field = [0, 0, 0];
  let cols = 1;
  let rows = 1;
  let cell = CELL;
  let flowX = new Float32Array(1);
  let flowY = new Float32Array(1);
  let lastX = new Float32Array(1);
  let lastY = new Float32Array(1);
  let pressure = new Float32Array(1);
  let divergence = new Float32Array(1);
  let curl = new Float32Array(1);
  const pointer = { x: 0, y: 0, inside: false };
  const anchor = { x: 0, y: 0, lastX: 0, lastY: 0, moveX: 0, moveY: 0 };
  const ring = { active: false, x: 0, y: 0, hx: 0, hy: 0, corner: 0, spin: 1 };
  let paint;
  let running = false;
  let time = 0;
  let introClock = 0;
  let raf = 0;
  let last = 0;
  let presence = 1;

  const allocate = () => {
    const nextCols = clamp(Math.round(view.width / CELL), 8, MAX_COLS);
    const nextRows = clamp(Math.round(view.height / CELL), 8, MAX_ROWS);
    cell = Math.max(view.width / nextCols, view.height / nextRows);
    if (nextCols === cols && nextRows === rows) return;
    cols = nextCols;
    rows = nextRows;
    const total = cols * rows;
    flowX = new Float32Array(total);
    flowY = new Float32Array(total);
    lastX = new Float32Array(total);
    lastY = new Float32Array(total);
    pressure = new Float32Array(total);
    divergence = new Float32Array(total);
    curl = new Float32Array(total);
  };

  const sample = (values, x, y) => {
    let gx = x / cell - 0.5;
    let gy = y / cell - 0.5;
    if (gx < 0) gx = 0;
    else if (gx > cols - 1.001) gx = cols - 1.001;
    if (gy < 0) gy = 0;
    else if (gy > rows - 1.001) gy = rows - 1.001;
    const i = gx | 0;
    const j = gy | 0;
    const fx = gx - i;
    const fy = gy - j;
    const k = i + j * cols;
    return (
      (values[k] * (1 - fx) + values[k + 1] * fx) * (1 - fy) +
      (values[k + cols] * (1 - fx) + values[k + cols + 1] * fx) * fy
    );
  };

  const walls = (values, axis) => {
    for (let j = 1; j < rows - 1; j++) {
      const left = j * cols;
      const right = left + cols - 1;
      values[left] = axis === 1 ? -values[left + 1] : values[left + 1];
      values[right] = axis === 1 ? -values[right - 1] : values[right - 1];
    }
    for (let i = 1; i < cols - 1; i++) {
      const bottom = i + (rows - 1) * cols;
      values[i] = axis === 2 ? -values[i + cols] : values[i + cols];
      values[bottom] = axis === 2 ? -values[bottom - cols] : values[bottom - cols];
    }
    values[0] = 0.5 * (values[1] + values[cols]);
    values[cols - 1] = 0.5 * (values[cols - 2] + values[2 * cols - 1]);
    values[(rows - 1) * cols] = 0.5 * (values[(rows - 2) * cols] + values[(rows - 1) * cols + 1]);
    values[rows * cols - 1] = 0.5 * (values[rows * cols - 2] + values[(rows - 1) * cols - 1]);
  };

  // Stir the velocity field along the pointer and circulate around the
  // rounded boundary of the hovered control.
  const stir = (s, dt, ease) => {
    const radius = s.spread;
    const reach = radius * 2.2;
    const i0 = Math.max(1, Math.floor((anchor.x - reach) / cell));
    const i1 = Math.min(cols - 2, Math.ceil((anchor.x + reach) / cell));
    const j0 = Math.max(1, Math.floor((anchor.y - reach) / cell));
    const j1 = Math.min(rows - 2, Math.ceil((anchor.y + reach) / cell));
    const inv = 1 / (radius * radius * 0.55);
    const moving = Math.hypot(anchor.moveX, anchor.moveY);
    const grab = (1 - Math.exp(-dt * 20)) * clamp(moving / 240, 0, 1) * presence;
    const whirl = ring.active ? 0 : radius * (0.5 + 4 * (1 - ease)) * (0.35 + 0.65 * s.speed);
    const churn = s.wander * radius * 14 * (0.4 + 0.6 * s.speed);
    const fk = 1.4 / radius;
    const ft = time * 0.75 * (0.4 + 0.6 * s.speed);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = i + j * cols;
        const x = (i + 0.5) * cell;
        const y = (j + 0.5) * cell;
        const rx = x - anchor.x;
        const ry = y - anchor.y;
        const d2 = rx * rx + ry * ry;
        const w = Math.exp(-d2 * inv);
        if (w < 0.003) continue;
        const d = Math.sqrt(d2) + 0.001;
        flowX[k] += (anchor.moveX - flowX[k]) * w * grab;
        flowY[k] += (anchor.moveY - flowY[k]) * w * grab;
        const reachOut = Math.min(1, d / (radius * 0.45));
        flowX[k] += (-ry / d) * whirl * reachOut * w * dt;
        flowY[k] += (rx / d) * whirl * reachOut * w * dt;
        const a1 = x * fk + ft;
        const b1 = y * fk * 1.1 - ft * 0.8;
        const a2 = y * fk * 1.7 + ft * 1.2 + 1.3;
        const b2 = x * fk * 1.3 - 0.7;
        const curlX = -Math.sin(a1) * Math.sin(b1) * 1.1 + 1.02 * Math.cos(a2) * Math.cos(b2);
        const curlY = -(Math.cos(a1) * Math.cos(b1) - 0.78 * Math.sin(a2) * Math.sin(b2));
        flowX[k] += curlX * churn * w * dt;
        flowY[k] += curlY * churn * w * dt;
      }
    }
    if (!ring.active) return;
    const band = Math.max(4, radius * 0.16);
    const margin = band + 24;
    const circulate = 230 * (0.4 + 0.6 * s.speed) * ring.spin;
    const r0 = Math.max(1, Math.floor((ring.x - ring.hx - margin) / cell));
    const r1 = Math.min(cols - 2, Math.ceil((ring.x + ring.hx + margin) / cell));
    const c0 = Math.max(1, Math.floor((ring.y - ring.hy - margin) / cell));
    const c1 = Math.min(rows - 2, Math.ceil((ring.y + ring.hy + margin) / cell));
    const rate = 1 - Math.exp(-dt * 6);
    for (let j = c0; j <= c1; j++) {
      for (let i = r0; i <= r1; i++) {
        const k = i + j * cols;
        rectField((i + 0.5) * cell - ring.x, (j + 0.5) * cell - ring.y, ring.hx, ring.hy, ring.corner, field);
        const off = field[0] - (5 + band * 0.5);
        const w = Math.exp(-(off * off) / (margin * margin * 0.35));
        if (w < 0.01) continue;
        flowX[k] += (-field[2] * circulate - flowX[k]) * w * rate;
        flowY[k] += (field[1] * circulate - flowY[k]) * w * rate;
      }
    }
  };

  // Advect and project the field to keep the currents incompressible.
  const flow = (s, dt) => {
    const total = cols * rows;
    for (let j = 1; j < rows - 1; j++) {
      for (let i = 1; i < cols - 1; i++) {
        const k = i + j * cols;
        curl[k] = (flowY[k + 1] - flowY[k - 1] - flowX[k + cols] + flowX[k - cols]) * (0.5 / cell);
      }
    }
    const confine = s.swirl * cell * 9;
    for (let j = 2; j < rows - 2; j++) {
      for (let i = 2; i < cols - 2; i++) {
        const k = i + j * cols;
        const gx = Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]);
        const gy = Math.abs(curl[k + cols]) - Math.abs(curl[k - cols]);
        const len = Math.hypot(gx, gy) + 1e-5;
        flowX[k] += (gy / len) * curl[k] * confine * dt;
        flowY[k] -= (gx / len) * curl[k] * confine * dt;
      }
    }
    lastX.set(flowX);
    lastY.set(flowY);
    const back = dt / cell;
    const fade = Math.exp(-dt / (0.35 + 1.5 * s.swirl));
    for (let j = 1; j < rows - 1; j++) {
      for (let i = 1; i < cols - 1; i++) {
        const k = i + j * cols;
        let x = i - back * lastX[k];
        let y = j - back * lastY[k];
        if (x < 0.5) x = 0.5;
        else if (x > cols - 1.5) x = cols - 1.5;
        if (y < 0.5) y = 0.5;
        else if (y > rows - 1.5) y = rows - 1.5;
        const i0 = x | 0;
        const j0 = y | 0;
        const fx = x - i0;
        const fy = y - j0;
        const a = i0 + j0 * cols;
        flowX[k] =
          ((lastX[a] * (1 - fx) + lastX[a + 1] * fx) * (1 - fy) +
            (lastX[a + cols] * (1 - fx) + lastX[a + cols + 1] * fx) * fy) *
          fade;
        flowY[k] =
          ((lastY[a] * (1 - fx) + lastY[a + 1] * fx) * (1 - fy) +
            (lastY[a + cols] * (1 - fx) + lastY[a + cols + 1] * fx) * fy) *
          fade;
      }
    }
    walls(flowX, 1);
    walls(flowY, 2);
    const h2 = cell * cell;
    for (let j = 1; j < rows - 1; j++) {
      for (let i = 1; i < cols - 1; i++) {
        const k = i + j * cols;
        divergence[k] = (flowX[k + 1] - flowX[k - 1] + flowY[k + cols] - flowY[k - cols]) * (0.5 / cell);
      }
    }
    pressure.fill(0, 0, total);
    walls(divergence, 0);
    for (let step = 0; step < PRESSURE_STEPS; step++) {
      for (let j = 1; j < rows - 1; j++) {
        for (let i = 1; i < cols - 1; i++) {
          const k = i + j * cols;
          pressure[k] =
            (pressure[k - 1] + pressure[k + 1] + pressure[k - cols] + pressure[k + cols] - h2 * divergence[k]) * 0.25;
        }
      }
      walls(pressure, 0);
    }
    for (let j = 1; j < rows - 1; j++) {
      for (let i = 1; i < cols - 1; i++) {
        const k = i + j * cols;
        flowX[k] -= (pressure[k + 1] - pressure[k - 1]) * (0.5 / cell);
        flowY[k] -= (pressure[k + cols] - pressure[k - cols]) * (0.5 / cell);
      }
    }
    walls(flowX, 1);
    walls(flowY, 2);
  };

  // Spatial hash for short-range separation, then two integration steps.
  const crowd = new Int32Array(MAX_PARTICLES);
  let crowdHeads = new Int32Array(1);
  let crowdRows = 1;
  const push = (n, h) => {
    const gc = Math.max(1, Math.ceil(view.width / h) + 2);
    const gr = Math.max(1, Math.ceil(view.height / h) + 2);
    if (crowdHeads.length < gc * gr) crowdHeads = new Int32Array(gc * gr);
    crowdHeads.fill(-1, 0, gc * gr);
    crowdRows = gr;
    for (let i = 0; i < n; i++) {
      const cx = clamp(Math.floor(px[i] / h) + 1, 0, gc - 1);
      const cy = clamp(Math.floor(py[i] / h) + 1, 0, gr - 1);
      const key = cy * gc + cx;
      crowd[i] = crowdHeads[key];
      crowdHeads[key] = i;
    }
    return gc;
  };

  const move = (s, dt, ease) => {
    const n = s.count;
    const radius = s.spread;
    const loose = 1 - 0.6 * s.tail;
    const gather = 12 * loose * (0.2 + 0.8 * ease);
    const pull = 30 * loose * (0.2 + 0.8 * ease);
    const band = Math.max(4, radius * 0.16);
    const w = view.width;
    const h = view.height;
    const gap = radius * Math.sqrt(Math.PI / Math.max(n, 1)) * 1.6;
    const repel = 4000;
    const gc = push(n, gap);
    for (let i = 0; i < n; i++) {
      const x = px[i];
      const y = py[i];
      const k = 10 * (1 - 0.6 * s.tail * heft[i]);
      let ax = (sample(flowX, x, y) - vx[i]) * k;
      let ay = (sample(flowY, x, y) - vy[i]) * k;
      const cx = clamp(Math.floor(x / gap) + 1, 0, gc - 1);
      const cy = clamp(Math.floor(y / gap) + 1, 0, crowdRows - 1);
      for (let oy = -1; oy <= 1; oy++) {
        const row = cy + oy;
        if (row < 0 || row >= crowdRows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const col = cx + ox;
          if (col < 0 || col >= gc) continue;
          for (let j = crowdHeads[row * gc + col]; j !== -1; j = crowd[j]) {
            if (j === i) continue;
            const dx = x - px[j];
            const dy = y - py[j];
            const d2 = dx * dx + dy * dy;
            if (d2 >= gap * gap || d2 < 1e-6) continue;
            const d = Math.sqrt(d2);
            const q = 1 - d / gap;
            ax += (dx / d) * q * q * repel;
            ay += (dy / d) * q * q * repel;
          }
        }
      }
      if (ring.active) {
        rectField(x - ring.x, y - ring.y, ring.hx, ring.hy, ring.corner, field);
        const e = field[0] - (5 + band * home[i] * home[i]);
        const hold = e > 0 ? 70 : 140;
        ax -= field[1] * e * hold;
        ay -= field[2] * e * hold;
      } else {
        const dx = anchor.x - x;
        const dy = anchor.y - y;
        const d = Math.hypot(dx, dy) + 0.001;
        const over = Math.max(0, d - radius);
        ax += (dx / d) * (d * gather + over * pull);
        ay += (dy / d) * (d * gather + over * pull);
      }
      if (introClock >= 1) {
        if (x < 8) ax += (8 - x) * 30;
        else if (x > w - 8) ax -= (x - w + 8) * 30;
        if (y < 8) ay += (8 - y) * 30;
        else if (y > h - 8) ay -= (y - h + 8) * 30;
      }
      const lift = Math.sin(time * bobRate[i] + bob[i]) * radius * (ring.active ? 0.15 : 0.55);
      const az = (lift - pz[i]) * 36 - vz[i] * 9;
      vx[i] += ax * dt;
      vy[i] += ay * dt;
      vz[i] += az * dt;
      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;
    }
  };

  const seed = () => {
    const rand = random(7);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      home[i] = 0.08 + 0.92 * Math.sqrt(rand());
      heft[i] = rand() * rand();
      bob[i] = rand() * Math.PI * 2;
      bobRate[i] = 0.5 + rand() * 1.1;
      grain[i] = 0.55 + rand() * 0.9;
      glint[i] = rand() * 100;
    }
  };

  const place = gathered => {
    const s = settings;
    const rand = random(11);
    const reachOut = Math.hypot(view.width, view.height) * 0.5;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const a = rand() * Math.PI * 2;
      const r = gathered ? home[i] * s.spread : (0.35 + 0.65 * Math.sqrt(rand())) * reachOut;
      px[i] = anchor.x + Math.cos(a) * r;
      py[i] = anchor.y + Math.sin(a) * r;
      pz[i] = Math.sin(bob[i]) * s.spread * 0.55;
      vx[i] = 0;
      vy[i] = 0;
      vz[i] = 0;
    }
  };

  // Keep the full Liquid motion but let the eyes and neighbouring labels
  // show through. The portrait is on the 1672 x 941 artwork plane.
  const face = {};
  let labelY = 0;
  let labels = [];
  function measureArtwork() {
    const image = scene.getBoundingClientRect();
    const scale = image.width / 1672;
    face.x = image.left + 807 * scale;
    face.y = image.top + 379 * scale;
    face.rx = 1 / (116 * scale);
    face.ry = 1 / (128 * scale);
    const bar = nav.getBoundingClientRect();
    labelY = bar.top + bar.height / 2;
    labels = Array.from(nav.querySelectorAll('.nav-list button, .categories-toggle, .mast-title button'),
      button => button.getBoundingClientRect()).filter(box => box.width && box.top < bar.bottom);
  }

  function lightAt(x, y) {
    const dx = (x - face.x) * face.rx;
    const dy = (y - face.y) * face.ry;
    const distance = Math.min(1, dx * dx + dy * dy);
    let light = 1 - 0.81 * (1 - distance) * (1 - distance);
    const offset = Math.abs(y - labelY);
    if (offset < 20) {
      for (const box of labels) {
        const gap = Math.max(box.left - x, x - box.right, 0);
        if (gap < 12) {
          const t = clamp(Math.max(gap / 12, (offset - 7) / 13), 0, 1);
          light *= 0.12 + 0.88 * t * t * (3 - 2 * t);
        }
      }
    }
    return light;
  }

  // Treat the two parts of the purple desktop capsule as a single obstacle.
  // Measure only the hovered target, not the transformed portrait.
  function readTarget() {
    const hit = pointer.inside && pointer.y <= labelY + 24 && document.elementFromPoint(pointer.x, pointer.y);
    const target = hit && (hit.closest('.personal:not(.is-open)') || hit.closest('.mast-nav button'));
    if (!target) {
      ring.active = false;
      return;
    }
    const box = target.getBoundingClientRect();
    ring.hx = box.width / 2;
    ring.hy = box.height / 2;
    ring.x = box.left + ring.hx;
    ring.y = box.top + ring.hy;
    ring.corner = Math.min(parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0, ring.hx, ring.hy);
    if (!ring.active) {
      let turning = 0;
      for (let i = 0; i < settings.count; i++) turning += (px[i] - ring.x) * vy[i] - (py[i] - ring.y) * vx[i];
      ring.spin = turning < 0 ? -1 : 1;
    }
    ring.active = true;
  }

  function updateAnchor(dt) {
    const w = view.width, h = view.height;
    if (pointer.inside) {
      anchor.x = pointer.x;
      anchor.y = pointer.y;
    } else {
      // Liquid's idle motion when the pointer is outside the page.
      anchor.x = w * (0.5 + 0.3 * Math.sin(time * 0.21) + 0.06 * Math.sin(time * 0.53 + 1.7));
      anchor.y = h * (0.5 + 0.24 * Math.sin(time * 0.29 + 0.8) + 0.05 * Math.sin(time * 0.71));
    }
    if (dt > 0) {
      const moveX = clamp((anchor.x - anchor.lastX) / dt, -4000, 4000);
      const moveY = clamp((anchor.y - anchor.lastY) / dt, -4000, 4000);
      const blend = 1 - Math.exp(-dt * 30);
      anchor.moveX += (moveX - anchor.moveX) * blend;
      anchor.moveY += (moveY - anchor.moveY) * blend;
    }
    anchor.lastX = anchor.x;
    anchor.lastY = anchor.y;
    presence += ((pointer.inside ? 1 : 0.75) - presence) * (1 - Math.exp(-dt / 0.25));
  }

  function draw(s, ease) {
    const fade = ease * presence;
    const zr = Math.max(s.spread * 0.55, 10);
    for (let i = 0; i < s.count; i++) {
      const near = clamp(pz[i] / zr, -1, 1);
      const scale = 1 + s.depth * 0.6 * near;
      const body = s.size * grain[i] * scale;
      const soft = s.depth * s.size * 1.4 * Math.pow(Math.abs(near), 1.6);
      const flat = Math.hypot(vx[i], vy[i]);
      const dx = flat > 0.001 ? vx[i] / flat : 1;
      const dy = flat > 0.001 ? vy[i] / flat : 0;
      const length = body + Math.min(flat * s.trail * 0.02, body * 14);
      const twinkle = 0.86 + 0.14 * Math.sin(time * 3.1 + glint[i]);
      const dim = 1 - s.depth * 0.45 * Math.max(0, -near);
      const offset = i * 8;
      particles[offset] = px[i];
      particles[offset + 1] = py[i];
      particles[offset + 2] = dx;
      particles[offset + 3] = dy;
      particles[offset + 4] = length;
      particles[offset + 5] = body;
      particles[offset + 6] = 0.95 * dim * (body / (body + soft)) * twinkle * fade * lightAt(px[i], py[i]);
      particles[offset + 7] = soft;
    }
    paint(view, s.count);
  }

  function burst(x, y) {
    const s = settings;
    const reachOut = s.spread * 2.2;
    const kick = 780;
    for (let i = 0; i < s.count; i++) {
      const dx = px[i] - x;
      const dy = py[i] - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > reachOut) continue;
      const k = (1 - d / reachOut) * kick * (0.6 + 0.4 * grain[i]);
      vx[i] += (dx / d) * k;
      vy[i] += (dy / d) * k;
    }
    const twist = 520 * (time % 2 < 1 ? 1 : -1);
    const inv = 1 / (s.spread * s.spread);
    for (let j = 1; j < rows - 1; j++) {
      for (let i = 1; i < cols - 1; i++) {
        const k = i + j * cols;
        const rx = (i + 0.5) * cell - x;
        const ry = (j + 0.5) * cell - y;
        const d2 = rx * rx + ry * ry;
        const w = (Math.sqrt(d2) / s.spread) * Math.exp(-d2 * inv);
        if (w < 0.003) continue;
        const d = Math.sqrt(d2) + 0.001;
        flowX[k] += (-ry / d) * twist * w;
        flowY[k] += (rx / d) * twist * w;
      }
    }
  }

  function resize() {
    if (!running) return;
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    const compact = Math.min(width, height) < 580;
    const preset = compact ? mobile : desktop;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4500000 / (width * height)));
    const reset = settings.count !== preset.count || Math.abs(width - view.width) > width / 3 ||
      Math.abs(height - view.height) > height / 3;
    Object.assign(settings, preset);
    Object.assign(view, { width, height, ratio });
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    measureArtwork();
    allocate();
    if (pointer.x >= width || pointer.y >= height) pointer.inside = false;
    if (reset || !introClock) {
      ring.active = false;
      anchor.moveX = anchor.moveY = 0;
      updateAnchor(0);
      place(introClock > 0);
    }
  }

  function frame(now) {
    const dt = last ? clamp((now - last) / 1000, 0.001, 1 / 30) : 1 / 60;
    last = now;
    time += dt;
    introClock = Math.min(1, introClock + dt / INTRO_SECONDS);
    const ease = introClock * introClock * (3 - 2 * introClock);
    readTarget();
    updateAnchor(dt);
    stir(settings, dt, ease);
    flow(settings, dt);
    move(settings, dt / 2, ease);
    move(settings, dt / 2, ease);
    draw(settings, ease);
    raf = requestAnimationFrame(frame);
  }

  function track(event) {
    if (!running || !event.isPrimary) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.inside = true;
  }

  function leave() {
    pointer.inside = false;
    ring.active = false;
  }

  function sync() {
    const enabled = stage.dataset.phase === 'settled' && !reduced.matches && !document.hidden;
    if (enabled === running) return;
    running = enabled;
    canvas.hidden = !running;
    if (!running) {
      cancelAnimationFrame(raf);
      leave();
      return;
    }
    if (!paint) {
      paint = createRenderer();
      seed();
    }
    resize();
    last = 0;
    raf = requestAnimationFrame(frame);
  }

  // Keep the camera, disabled navigation items and mobile menu in charge of
  // hit testing. No click or scroll event is consumed by the particle layer.
  const passive = { passive: true, capture: true };
  window.addEventListener('pointermove', track, passive);
  window.addEventListener('pointerdown', event => {
    if (!running || !event.isPrimary || event.button !== 0) return;
    track(event);
    burst(pointer.x, pointer.y);
  }, passive);
  window.addEventListener('pointerup', event => {
    if (event.pointerType !== 'mouse' && event.isPrimary) leave();
  }, passive);
  window.addEventListener('pointercancel', leave, passive);
  document.documentElement.addEventListener('pointerleave', leave);
  window.addEventListener('blur', leave);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  new MutationObserver(sync).observe(stage, { attributes: true, attributeFilter: ['data-phase'] });
  sync();
})();
