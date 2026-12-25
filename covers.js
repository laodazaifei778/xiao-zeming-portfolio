// Originals for the chapter dividers. Each is drawn once, never as a sample project.
(() => {
  'use strict';
  const { sin, cos, PI, pow } = Math;
  const full = PI * 2;
  const noise = seed => () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  function glow(ctx, x, y, radius, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
  }

  // A folded surface sampled as a point cloud.
  function interaction(ctx) {
    ctx.translate(0, 16);
    ctx.scale(1, .9);
    const random = noise(13);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 432, 314, 300, '#366be036');
    glow(ctx, 660, 251, 164, '#4969d62a');
    const color = ctx.createLinearGradient(69, 430, 794, 190);
    for (const [pos, value] of [[0,'#7679fa'], [.32,'#a49bff'], [.6,'#ceeeff'], [.85,'#70c9ff'], [1,'#b5efff']]) color.addColorStop(pos, value);
    ctx.fillStyle = ctx.strokeStyle = color;
    for (let j = 0; j < 143; j++) {
      const v = j / 142 - .5;
      ctx.beginPath();
      for (let i = 0; i < 218; i++) {
        const t = i / 217;
        const u = t * full;
        const twist = u * 1.15 - v * 1.35;
        const amp = pow(sin(t * PI), .66);
        const depth = cos(twist) * v;
        const x = 55 + t * 785 + 92 * v * cos(twist) + sin(v * 8 + u) * 34;
        const y = 407 - t * 164 + 98 * sin(u * 1.38 - 1.4) +
          amp * (325 * v * sin(twist) + 45 * sin(9 * v - u * 1.45));
        ctx.lineTo(x, y);
        const loose = random() < .098;
        const jitter = loose ? 13 + 95 * random() ** 3 : 1.4;
        const px = x + (random() - .5) * jitter;
        const py = y + (random() - .5) * jitter * 2;
        const s = (.52 + random() ** 3 * 1.5) * (1.25 + depth);
        ctx.globalAlpha = amp * (loose ? .35 : .54 + depth * .66) * (.46 + random() * .54);
        ctx.fillRect(px, py, s, s);
      }
      if (!(j % 5)) {
        ctx.lineWidth = .6;
        ctx.globalAlpha = .12;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Three translucent frames of a landscape. Each depth plane is independent.
  function editing(ctx) {
    const random = noise(21);
    glow(ctx, 515, 315, 320, '#fc724d2a');
    ctx.translate(450, 315);
    ctx.transform(1, -.13, .08, 1, 0, 0);
    for (let n = -2; n <= 0; n++) {
      ctx.save();
      ctx.translate(-203 - 94 * n, -130 + 55 * n);
      ctx.globalAlpha = 1 + n * .29;
      const sky = ctx.createLinearGradient(0, 0, 0, 264);
      ['#171528','#8e4959','#ff915c','#ffcea3','#502635','#110f1e'].forEach((c,i) => sky.addColorStop(i / 5, c));
      ctx.fillStyle = sky;
      ctx.fillRect(-108, 0, 498, 264);
      ctx.save();
      ctx.beginPath(); ctx.rect(-108, 0, 498, 264); ctx.clip();
      glow(ctx, 182, 87, 122, '#ff9e55');
      ctx.fillStyle = '#fff7ce';
      ctx.beginPath(); ctx.arc(182, 85, 38, 0, full); ctx.fill();
      for (let j = 0; j < 8; j++) {
        const ridge = ctx.createLinearGradient(0, 100, 0, 256);
        ridge.addColorStop(0, 'rgb(' + (182 - 18*j) + ',' + (78 - 9*j) + ',' + (74 - 7*j) + ')');
        ridge.addColorStop(1, '#110f20');
        ctx.fillStyle = ridge;
        ctx.beginPath();
        ctx.moveTo(-108, 265);
        let f = 0;
        for (let x = -108; x <= 391; x++) {
          f = .91 * f + (random() - .5) * 2.8;
          const y = 116 + 17 * j - .09 * x * cos(j) + 15 * sin(j * 5 + x / 54) + 5 * sin(j + x / 11) + f;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(391,265); ctx.fill();
      }
      for (let i = 0; i < 15000; i++) {
        ctx.fillStyle = i % 2 ? '#fcd6a217' : '#18031720';
        ctx.fillRect(random() * 498 - 108, random() * 264, 1.2, 1.2);
      }
      ctx.restore();
      ctx.strokeStyle = '#ffd6c187'; ctx.lineWidth = .8;
      ctx.strokeRect(-108, 0, 498, 264);
      ctx.fillStyle = '#ffdfd2cc';
      for (let i = 0; i <= 48; i++) ctx.fillRect(-104 + i * 10.2, 8, 1, i % 4 ? 4 : 10);
      ctx.restore();
    }
    ctx.strokeStyle = '#ffcebf';
    ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.moveTo(12, -258); ctx.lineTo(12, 238); ctx.stroke();
    ctx.fillStyle = '#ffac91';
    ctx.beginPath(); ctx.moveTo(4, -258); ctx.lineTo(20,-258); ctx.lineTo(12,-245); ctx.fill();
    ctx.fillStyle = '#ffac91a6';
    for (let j=0; j<4; j++) {
      for (let i=0; i<5; i++) {
        const size = 35 + random() * 134;
        ctx.fillRect(-333 + 134 * i, 161 + j * 18, Math.min(130, size), 10);
      }
    }
  }

  const covers = { interaction, editing, ...window.chapterForms };
  const rendered = new WeakSet();
  function render(canvas) {
    if (!canvas || rendered.has(canvas) || canvas.previousElementSibling.childElementCount) return;
    const draw = covers[canvas.dataset.cover];
    if (!draw) return;
    const scale = Math.min(1.8, Math.max(1, innerWidth * devicePixelRatio / 1440));
    canvas.width = Math.round(900 * scale);
    canvas.height = Math.round(630 * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(canvas.width / 900, canvas.height / 630);
    draw(ctx);
    rendered.add(canvas);
  }
  window.prepareCover = sheet => render(sheet.querySelector('[data-cover]'));

  // Pre-render one cover at a time while waiting for the first hammer strike.
  const queue = [...document.querySelectorAll('[data-cover]')];
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 200));
  const stage = document.getElementById('stage');
  function preload() {
    if (stage.dataset.phase === 'moving') return;
    render(queue.shift());
    if (queue.length) idle(preload);
  }
  window.addEventListener('load', () => idle(preload), { once: true });
  new MutationObserver(() => {
    if (stage.dataset.phase === 'settled' && queue.length) idle(preload);
  }).observe(stage, { attributes: true, attributeFilter: ['data-phase'] });
})();
