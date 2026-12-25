// A matte shell over the portrait, and a separate layer for the airborne grains.
// Both are sampled from a single fracture-time map. The animation can be scrubbed.
globalThis.PlasterWind = class PlasterWind {
  constructor(portrait) {
    const {width: w, height: h} = portrait;
    const surface = (width, height) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    };
    this.offsetX = -Math.ceil(w * 0.03);
    this.offsetY = -Math.ceil(h * 0.48);
    this.coat = surface(w, h);
    this.dust = surface(w * 3, h - 2 * this.offsetY);
    this.shell = this.coat.getContext("2d");
    this.air = this.dust.getContext("2d");
    this.scale = Math.sqrt(w * h) / 336;
    this.grains = [];
    this.time = new Float32Array(w * h);
    this.material = portrait.getContext("2d").getImageData(0, 0, w, h);
    this.opacity = new Uint8Array(w * h);
    this.prepare();
    this.render(0);
  }

  prepare() {
    const {width: w, height: h, data} = this.material;
    const scale = this.scale;
    let seed = 0x297c03;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const field = Float32Array.from({length: 4096}, () => random() * 2 - 1);
    const noise = (x, y) => {
      const col = Math.floor(x), row = Math.floor(y);
      const index = (row * 64 + col) & 4095;
      const dx = x - col, dy = y - row;
      const u = dx * dx * (3 - 2 * dx), v = dy * dy * (3 - 2 * dy);
      const top = field[index] * (1 - u) + field[(index + 1) & 4095] * u;
      const bottom = field[(index + 64) & 4095] * (1 - u) + field[(index + 65) & 4095] * u;
      return top + v * (bottom - top);
    };

    // Separate broad shading from fine relief. Alpha-weighted neighbourhoods
    // keep the lighting on fine curls independent of the transparent surround.
    const stride = w + 1;
    const light = new Float32Array(w * h);
    const total = new Float64Array(stride * (h + 1));
    const weight = new Float64Array(total.length);
    let left = w, right = 0, area = 0;
    for (let y = 0; y < h; y++) {
      let row = 0, mass = 0;
      for (let x = 0; x < w; x++) {
        const i = x + y * w, p = i * 4, j = x + 1 + (y + 1) * stride;
        const alpha = this.opacity[i] = data[p + 3];
        if (alpha > 100) {
          area++;
          left = Math.min(left, x);
          right = Math.max(right, x);
        }
        light[i] = 0.28 * data[p] + 0.63 * data[p + 1] + 0.09 * data[p + 2];
        row += light[i] * alpha;
        mass += alpha;
        total[j] = total[j - stride] + row;
        weight[j] = weight[j - stride] + mass;
      }
    }
    const mean = (x, y, radius) => {
      const a = Math.max(0, x - radius), b = Math.min(w, x + radius + 1);
      const c = Math.max(0, y - radius) * stride, d = Math.min(h, y + radius + 1) * stride;
      const sum = table => table[d+b] - table[d+a] - table[c+b] + table[c+a];
      return sum(total) / Math.max(1, sum(weight));
    };
    const fine = Math.max(1, Math.round(2.6 * scale));
    const broad = Math.max(2, Math.round(15 * scale));
    const density = Math.min(0.76, 17000 / Math.max(1, area));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = x + y * w, p = 4 * i;
        if (!this.opacity[i]) continue;
        const u = (x - left) / Math.max(1, right - left), v = y / h;
        const base = light[i], local = mean(x, y, fine), diffuse = mean(x, y, broad);
        const relief = (base - local) * 0.34 + (local - diffuse) * 0.21;
        const shade = 134 + 39 * Math.log1p(base / 20) + relief
          + 19 * (0.72 - u) - 9 * v + (random() - 0.5) * 7;
        const white = Math.min(250, shade);
        data[p] = white + 0.072 * (white - 185);
        data[p+1] = white;
        data[p+2] = white - 0.105 * (white - 195);

        // An irregular edge advances left to right. A fleck leaves the shell
        // at the instant that its own source pixel breaks loose.
        const px = x / scale, py = y / scale;
        const gust = noise(5 + px / 80, py / 56);
        const fissure = 0.09 * gust + 0.051 * noise(px / 18, py / 14)
          + 0.023 * noise(px / 4, py / 5) + 0.021 * (random() - 0.5);
        const birth = this.time[i] = Math.min(0.735, Math.max(0.012, 0.045 + 0.635 * u + fissure));
        if (random() >= density * this.opacity[i] / 255) continue;
        const size = random() ** 4;
        const life = Math.min(0.994 - birth, 0.175 + random() * 0.245);
        this.grains.push({
          x: x - this.offsetX, y: y - this.offsetY, birth, life,
          size: 0.64 + 1.17 * size, alpha: 0.53 + 0.45 * random(),
          range: life * (940 + 630 * random() + 180 * gust - 250 * size),
          lift: -36 + 80 * gust + 84 * (random() - 0.5) + 58 * size,
          roll: py / 32 + px / 84 + gust * 1.4 + random() * 0.67,
          spin: random() * 6.28, speed: 5 + 9 * random()
        });
      }
    }
    this.grains.sort((a, b) => a.birth - b.birth);
  }

  render(progress) {
    const t = Math.min(1, Math.max(0, progress));
    if (t === this.last) return;
    if (t < 0.75) {
      const rgba = this.material.data;
      for (let i = 0; i < this.time.length; i++) {
        const remaining = (this.time[i] - t) * 52 + 0.5;
        rgba[4*i+3] = this.opacity[i] * Math.min(1, Math.max(0, remaining));
      }
      this.shell.putImageData(this.material, 0, 0);
    } else if (!(this.last >= 0.75)) {
      this.shell.clearRect(0, 0, this.coat.width, this.coat.height);
    }
    this.last = t;
    const ctx = this.air, s = this.scale;
    ctx.clearRect(0, 0, this.dust.width, this.dust.height);
    if (t === 0 || t === 1) return;
    ctx.fillStyle = "#fff8ed";
    for (const grain of this.grains) {
      if (grain.birth > t) break;
      const age = (t - grain.birth) / grain.life;
      if (age >= 1) continue;
      const spin = grain.spin + age * grain.speed;
      const curl = grain.roll + age * 4.1 - 3 * t;
      const x = grain.x + s * grain.range * age * (0.31 + 0.69 * age);
      const y = grain.y + s * age * (grain.lift + 46 * Math.sin(curl)
        + 19 * Math.sin(1.86 * curl + age) + 12 * Math.sin(spin));
      const tumble = Math.abs(Math.cos(spin));
      const r = grain.size * s * (1 - 0.32 * age);
      ctx.globalAlpha = grain.alpha * (1 - age * age) * (0.53 + 0.47 * tumble);
      ctx.fillRect(x, y, r * (0.95 + age * 1.4), r * (0.56 + 0.66 * tumble));
    }
    ctx.globalAlpha = 1;
  }
};
