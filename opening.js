(() => {
  "use strict";

  const stage = document.querySelector("#stage");
  const canvas = document.querySelector("#glass");
  const hammer = document.querySelector("#hammer");
  const ctx = canvas.getContext("2d");
  const art = document.querySelector("#art");
  const scene = document.querySelector("#scene");
  let tableau;
  const settings = {
    first: 0.30, second: 0.48, release: 0.45, flightEnd: 1.55,
    lens: 1.1, depth: 0.37, maxDpr: 1.6, glassDepth: 17
  };

  const clamp = value => Math.max(0, Math.min(1, value));
  const mix = (a, b, t) => a + (b - a) * t;
  function smooth(a, b, time) {
    const t = clamp((time - a) / (b - a));
    return t * t * (3 - 2 * t);
  }

  function surface(width, height) {
    const layer = document.createElement("canvas");
    layer.width = Math.max(1, Math.round(width));
    layer.height = Math.max(1, Math.round(height));
    return layer;
  }

  const film = surface(1, 1);
  const damaged = surface(1, 1);
  const offsetFilm = surface(1, 1);
  const stillCracks = surface(1, 1);
  let cachedLevel = 0;
  const highlights = surface(192, 108);
  const cursor = { x: 0.48, y: 0.4, targetX: 0.48, targetY: 0.4, light: 0, active: 0 };
  const clicks = [];
  let width, height, dpr, graph, shards, phase = 0;
  let phaseStart = 0;
  let lastTime = 0;
  let frame = 0;
  let ready = false;
  let pausedAt = 0;
  let glassTime = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  function drawFilm() {
    // Render the actual artwork through two low-resolution diffusion passes.
    const small = surface(48, 27);
    const blur = small.getContext("2d");
    blur.filter = "blur(2.7px) saturate(0.39)";
    blur.drawImage(art, -4, -2, 56, 31);
    film.width = Math.round(width * dpr);
    film.height = Math.round(height * dpr);
    const base = film.getContext("2d");
    base.setTransform(dpr, 0, 0, dpr, 0, 0);
    base.fillStyle = "#090a10";
    base.fillRect(0, 0, width, height);
    const size = Math.max(width, Math.min(width * 1.44, height * 1.77));
    const tall = Math.max(height, size * 9 / 16);
    base.globalAlpha = 0.86;
    base.drawImage(small, (width - size) / 2, (height - tall) / 2, size, tall);
    base.globalAlpha = 1;
    const tint = base.createLinearGradient(width * 0.18, 0, width * 0.77, height);
    for (const [stop, color] of [[0,"#adbed028"],[0.28,"#6a758117"],[0.57,"#181c2488"],[0.84,"#56657624"],[1,"#04070b5c"]]) {
      tint.addColorStop(stop, color);
    }
    base.fillStyle = tint;
    base.fillRect(0, 0, width, height);
    const vignette = base.createRadialGradient(width * 0.52, height * 0.46, 0, width * 0.52, height * 0.46, Math.hypot(width, height) * 0.54);
    vignette.addColorStop(0, "#0a0c1100");
    vignette.addColorStop(0.64, "#05060b26");
    vignette.addColorStop(1, "#020308ad");
    base.fillStyle = vignette;
    base.fillRect(0, 0, width, height);
  }

  function prepareRefraction() {
    offsetFilm.width = film.width;
    offsetFilm.height = film.height;
    const glass = offsetFilm.getContext("2d");
    glass.scale(dpr * width / graph.width, dpr * height / graph.height);
    for (const face of graph.faces()) {
      const angle = 3.7 * face.x + 2.31 * face.y;
      const x = Math.sin(angle) * graph.width * 0.015;
      const y = Math.cos(angle) * graph.height * 0.012;
      glass.save();
      glass.clip(polygon(face.points));
      glass.drawImage(film, x - graph.width * 0.02, y - graph.height * 0.02, graph.width * 1.04, graph.height * 1.04);
      glass.fillStyle = "rgba(208,222,242," + (0.012 + 0.012 * Math.sin(angle)) + ")";
      glass.fillRect(0, 0, graph.width, graph.height);
      glass.restore();
    }
  }

  function reflect(time) {
    const drift = reduced.matches ? 0 : Math.sin(time * 0.19) * 0.028;
    const x = width * (0.072 + drift + (cursor.x - 0.5) * 0.05);
    const y = height * (0.36 + (cursor.y - 0.5) * 0.046);
    const sheet = ctx.createLinearGradient(x - width * 0.3, y + width * 0.22, x + width * 0.76, y - width * 0.58);
    for (const [at, opacity] of [[0,0],[0.17,0.004],[0.244,0.04],[0.259,0.08],[0.264,0.11],[0.268,0.074],[0.28,0.045],[0.325,0.097],[0.37,0.021],[0.45,0.002],[0.76,0.006],[0.9,0.038],[1,0]]) {
      sheet.addColorStop(at, "rgba(212,224,241," + opacity + ")");
    }
    ctx.fillStyle = sheet;
    ctx.fillRect(0, 0, width, height);
    if (cursor.light < 0.005) return;
    const mx = cursor.x * width, my = cursor.y * height;
    const r = Math.min(width, height) * 0.30;
    const zoom = 0.053 * cursor.light;
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = cursor.light * 0.065;
    ctx.drawImage(film, -zoom * mx, -zoom * my, width * (1 + zoom), height * (1 + zoom));
    ctx.restore();
    const glow = ctx.createRadialGradient(mx, my, 0, mx, my, r);
    glow.addColorStop(0, "rgba(222,230,246," + 0.055 * cursor.light + ")");
    glow.addColorStop(1, "rgba(230,240,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(mx - r, my - r, r * 2, r * 2);
  }

  // Cache the stationary cut surfaces while the light behind them moves.
  function strokeCracks(level, progress) {
    if (progress < 1 || level === 3) return paintCracks(ctx, level, progress);
    if (level !== cachedLevel) {
      stillCracks.width = canvas.width;
      stillCracks.height = canvas.height;
      const layer = stillCracks.getContext("2d");
      layer.scale(dpr, dpr);
      paintCracks(layer, level, 1);
      cachedLevel = level;
    }
    ctx.drawImage(stillCracks, 0, 0, width, height);
  }

  function paintCracks(ctx, level, progress) {
    const unit = Math.max(0.75, graph.scale);
    const opening = level === 1 ? 0 : level === 2 ? smooth(0, 0.83, progress) : 1;
    ctx.save();
    ctx.scale(width / graph.width, height / graph.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const path of graph.paths) {
      const { points, length, distances, stage: birth, initial, weight, delay } = path;
      if (birth > level) continue;
      let extent = length;
      if (level === 1) extent = initial * smooth(delay, 1, progress);
      if (level === 2) extent = mix(initial, length, smooth(delay, 1, progress));
      if (level === 3 && birth === 3) extent = length * smooth(delay, 1, progress);
      if (extent <= 0) continue;
      const thickness = unit * weight;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length && distances[i - 1] < extent; i++) {
        const a = points[i - 1], b = points[i];
        const t = clamp((extent - distances[i - 1]) / (distances[i] - distances[i - 1]));
        ctx.lineTo(mix(a.x,b.x,t), mix(a.y,b.y,t));
      }
      ctx.lineWidth = thickness * (2.35 + opening);
      ctx.strokeStyle = "rgba(0,1,6,0.74)";
      ctx.stroke();
      let rear;
      for (let i = 1; i < points.length && distances[i - 1] < extent; i++) {
        const a = points[i - 1], b = points[i];
        const t = clamp((extent - distances[i - 1]) / (distances[i] - distances[i - 1]));
        const taper = 1 - 0.72 * distances[i - 1] / extent;
        const glint = 0.5 + 0.5 * Math.sin(i * 31.1 + a.y * 0.87);
        // Connect the surface crack to a second, receding edge. Each cut
        // twists a little, thinning towards its tip and catching different light.
        const x = mix(a.x,b.x,t), y = mix(a.y,b.y,t);
        const nx = (a.y - b.y) / (distances[i] - distances[i - 1]);
        const ny = (b.x - a.x) / (distances[i] - distances[i - 1]);
        const depth = thickness * (2.65 + opening * 3.25) * (0.74 + glint * 0.46);
        const far = depth * (1 - 0.87 * Math.min(1, distances[i] / extent));
        if (!rear) rear = { x: a.x + nx * depth, y: a.y + ny * depth };
        const endX = x + nx * far, endY = y + ny * far;
        const wall = ctx.createLinearGradient(a.x, a.y, a.x + nx * depth * taper, a.y + ny * depth * taper);
        wall.addColorStop(0, "#0a1019e0");
        wall.addColorStop(0.22, "#111b28f5");
        wall.addColorStop(0.68, "rgba(151,185,205," + (0.08 + glint * 0.35) + ")");
        wall.addColorStop(0.9, "#a4c4d24d");
        wall.addColorStop(1, "#060b17ac");
        ctx.fillStyle = wall;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(x, y);
        ctx.lineTo(endX, endY);
        ctx.lineTo(rear.x, rear.y);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(rear.x, rear.y);
        ctx.lineTo(endX, endY);
        ctx.lineWidth = Math.max(0.4, thickness * 0.85 * taper);
        ctx.strokeStyle = "rgba(197,223,238," + (0.19 + 0.47 * (1 - glint)) + ")";
        ctx.stroke();
        rear = { x: endX, y: endY };
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(x, y);
        ctx.lineWidth = Math.max(0.45, thickness * (0.97 + 0.57 * glint) * taper);
        ctx.strokeStyle = "rgba(234,238,250," + (0.33 + 0.64 * glint) + ")";
        ctx.stroke();
        if (glint > 0.9 && t === 1 && i > 1) {
          ctx.lineTo(b.x + (b.y - a.y) * 0.26, b.y - (b.x - a.x) * 0.29);
          ctx.lineWidth = 0.38 * unit;
          ctx.strokeStyle = "#c5d0e376";
          ctx.stroke();
        }
      }
    }
    for (const point of graph.hits.slice(0, level)) {
      const spot = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, 13 * unit);
      spot.addColorStop(0, "#f2f8ffcc");
      spot.addColorStop(0.18, "#dde3f455");
      spot.addColorStop(1, "#d8dee800");
      ctx.fillStyle = spot;
      ctx.fillRect(point.x - 14 * unit, point.y - 14 * unit, 28 * unit, 28 * unit);
      // Small, uneven facets around the contact point.
      const radius = (4.6 + 2.7 * opening) * unit;
      const chip = Array.from({ length: 9 }, (_, i) => {
        const angle = i * Math.PI * 2 / 9 + point.x;
        const r = radius * (0.81 + 0.26 * Math.sin(i * 11.7 + point.y));
        return { x: point.x + r * Math.cos(angle), y: point.y + r * Math.sin(angle) };
      });
      for (let i = 0; i < chip.length; i++) {
        ctx.fillStyle = ["#d7e3f1d9","#0a1523dd","#8297aabd","#f6f3ebed","#242c39dc"][i % 5];
        ctx.fill(polygon([point, chip[i], chip[(i + 1) % chip.length]]));
      }
    }
    ctx.restore();
  }

  function makeShards() {
    const impact = graph.hits[2];
    return graph.faces().filter(face => face.area > 0.07).map(face => {
      const angle = Math.atan2(face.y - impact.y, face.x - impact.x) + Math.random() * 0.72 - 0.36;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const near = Math.random() < 0.48;
      const depth = near ? 0.58 + Math.random() * 0.66 : -0.06 - Math.random() * 1.25;
      const speed = 0.19 + 0.44 * Math.random();
      return {
        ...face, dx, dy, depth, speed, delay: Math.random() * 0.19,
        bend: Math.random() * 0.58 - 0.29,
        turn: [Math.random() * 2.6 - 1.3, Math.random() * 2.8 - 1.4, Math.random() * 1.25 - 0.62],
        glint: Math.random() * 6.28, reflection: Math.random(),
        leave: near ? 1.65 + Math.random() * 0.84 : 2.8 + Math.random() * 1.27
      };
    }).sort((a, b) => a.depth - b.depth);
  }

  // Rotate actual vertices about each fragment's centroid, then project both
  // faces through the moving camera. All glass is continuous at time zero.
  function project(face, time) {
    const age = Math.max(0, time - 0.075 - face.delay);
    const release = smooth(0, settings.release, age);
    const fly = smooth(0.18, 2.75, age);
    const sweep = smooth(0.22, settings.flightEnd, age);
    const travel = reduced.matches ? 0.1 : 1;
    const lens = Math.max(width, height) * settings.lens;
    const push = smooth(settings.release, 2.15, time) * settings.depth;
    const z = lens * travel * (push + face.depth * (0.013 * release + sweep * 0.64 + fly * 0.38));
    const energy = (0.15 * release + 0.54 * sweep + 1.09 * fly + Math.max(0, age - 0.45) * 0.19) * travel;
    const offset = (0.009 * release + 0.45 * sweep + 0.95 * fly) * face.speed * travel;
    const curve = Math.sin(fly * Math.PI) * face.bend * 0.45 * travel;
    const centerX = (face.x / graph.width - 0.5 + face.dx * offset - face.dy * curve) * width;
    const centerY = (face.y / graph.height - 0.5 + face.dy * offset + face.dx * curve) * height;
    const [ax, ay, az] = face.turn.map(value => value * energy);
    const sx = Math.sin(ax), cx = Math.cos(ax);
    const sy = Math.sin(ay), cy = Math.cos(ay);
    const sz = Math.sin(az), cz = Math.cos(az);
    const thickness = settings.glassDepth * Math.max(0.68, Math.min(1.7, graph.scale))
      * (0.32 + 0.68 * smooth(0, 0.31, age));
    const front = [], back = [];
    const distance = lens - z;
    if (distance < 0.09 * lens) return null;
    const shrink = 1 - 0.015 * release - 0.33 * fly;
    for (const p of face.points) {
      const x = (p.x - face.x) * (width / graph.width) * shrink;
      const y = (p.y - face.y) * (height / graph.height) * shrink;
      const u = x * cy + y * sx * sy;
      const v = y * cx;
      const w = -x * sy + y * sx * cy;
      const dx = centerX + u * cz - v * sz;
      const dy = centerY + u * sz + v * cz;
      const k = lens / Math.max(lens * 0.06, distance - w);
      const kb = lens / Math.max(lens * 0.06, distance - w + thickness * cx * cy);
      front.push({ x: width * 0.5 + dx * k, y: height * 0.5 + dy * k });
      back.push({
        x: width * 0.5 + (dx - thickness * (sy * cx * cz + sx * sz)) * kb,
        y: height * 0.5 + (dy - thickness * (sy * cx * sz - sx * cz)) * kb
      });
    }
    return { front, back, light: Math.sin(ax * 1.7 - ay * 1.1 + face.glint), depth: z / lens, release, sweep, fly };
  }

  function polygon(points) {
    const path = new Path2D();
    path.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) path.lineTo(points[i].x, points[i].y);
    path.closePath();
    return path;
  }

  // A cut edge has a dark core, a narrow internal reflection and two
  // polished lips. Batch similar lighting angles per shard for the canvas.
  function cutEdges(front, back, light, alpha) {
    const shades = ["#0b182bc9", "#223143bc", "#47576a9c", "#8594a68c", "#c0cedb92", "#e5dad090"];
    const walls = shades.map(() => new Path2D());
    const inner = new Path2D(), lip = new Path2D(), core = new Path2D(), gleam = new Path2D();
    const lx = Math.cos(light * 1.16 + 0.85), ly = Math.sin(light * 1.16 + 0.85);
    for (let i = 0; i < front.length; i++) {
      const n = (i + 1) % front.length;
      const a = front[i], b = front[n], c = back[n], d = back[i];
      const vx = b.x - a.x, vy = b.y - a.y;
      const length = Math.hypot(vx, vy);
      if (length < 0.01) continue;
      const span = (vx * (d.y - a.y) - vy * (d.x - a.x)) / length;
      if (Math.abs(span) < 0.22) continue;
      const spec = Math.abs((vy * lx - vx * ly) / length);
      const intensity = Math.min(5, Math.floor(0.6 + 3.25 * spec * spec + 1.65 * spec ** 20));
      const wall = walls[intensity];
      // Consistent winding prevents adjacent facets cancelling at a fold.
      wall.moveTo(a.x, a.y);
      wall.lineTo(span > 0 ? b.x : d.x, span > 0 ? b.y : d.y);
      wall.lineTo(c.x, c.y);
      wall.lineTo(span > 0 ? d.x : b.x, span > 0 ? d.y : b.y);
      wall.closePath();
      if (Math.abs(span) < 1.2) continue;
      const fraction = 0.64 + 0.17 * spec;
      inner.moveTo(mix(a.x,d.x,fraction), mix(a.y,d.y,fraction));
      inner.lineTo(mix(b.x,c.x,fraction), mix(b.y,c.y,fraction));
      // The darker middle of the cut separates the two narrow reflections.
      core.moveTo(mix(a.x,d.x,0.26), mix(a.y,d.y,0.26));
      core.lineTo(mix(b.x,c.x,0.26), mix(b.y,c.y,0.26));
      core.lineTo(mix(b.x,c.x,fraction), mix(b.y,c.y,fraction));
      core.lineTo(mix(a.x,d.x,fraction), mix(a.y,d.y,fraction));
      core.closePath();
      lip.moveTo(a.x, a.y);
      lip.lineTo(b.x, b.y);
      const bevel = 0.08 + 0.14 * spec;
      lip.lineTo(mix(b.x,c.x,bevel), mix(b.y,c.y,bevel));
      lip.lineTo(mix(a.x,d.x,bevel), mix(a.y,d.y,bevel));
      lip.closePath();
      if (intensity >= 4) {
        gleam.moveTo(d.x,d.y);
        gleam.lineTo(c.x,c.y);
        gleam.lineTo(mix(b.x,c.x,0.87), mix(b.y,c.y,0.87));
        gleam.lineTo(mix(a.x,d.x,0.92), mix(a.y,d.y,0.92));
        gleam.closePath();
      }
    }
    ctx.globalAlpha = alpha;
    for (let i = 0; i < walls.length; i++) {
      ctx.fillStyle = shades[i];
      ctx.fill(walls[i]);
    }
    ctx.fillStyle = "#07132663";
    ctx.fill(core);
    ctx.fillStyle = "#e6f0ff5c";
    ctx.fill(lip);
    ctx.fillStyle = "#fff2e5cf";
    ctx.fill(gleam);
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = "#b7e0f69c";
    ctx.stroke(inner);
    ctx.strokeStyle = "#deedf9ca";
    ctx.lineWidth = 1.1;
    ctx.stroke(polygon(back));
  }

  function drawShards(time) {
    for (const face of shards) {
      if (time >= face.leave) continue;
      const projected = project(face, time);
      if (!projected) continue;
      const { front, back, light, depth, release, sweep, fly } = projected;
      const xs = front.map(p => p.x), ys = front.map(p => p.y);
      const left = Math.min(...xs), top = Math.min(...ys), right = Math.max(...xs), bottom = Math.max(...ys);
      if (right < 0 || bottom < 0 || left > width || top > height) continue;
      const fade = (1 - smooth(face.leave - 0.85, face.leave, time)) * (1 - smooth(0.58, 0.91, depth));
      const surfacePath = polygon(front);
      const shine = Math.pow(Math.max(0, 1 - Math.abs(light)), 7);
      ctx.save();
      ctx.globalAlpha = fade;
      if (release > 0.02) cutEdges(front, back, light, fade * smooth(0, 0.78, release));
      ctx.save();
      ctx.clip(surfacePath);
      // Refract a frozen sample of the pane through the rotating surface.
      const opacity = 1 - 0.31 * release - 0.46 * sweep - 0.16 * fly;
      const offset = light * release * (11 + 85 * sweep);
      ctx.globalAlpha = fade * opacity;
      ctx.drawImage(damaged, offset - 0.12 * width * sweep, -0.46 * offset - 0.12 * height * sweep,
        width * (1 + 0.24 * sweep), height * (1 + 0.24 * sweep));
      if (release > 0.15 && right - left > 14) {
        ctx.globalAlpha = fade * release * (0.23 + 0.29 * shine);
        ctx.globalCompositeOperation = "screen";
        const span = Math.max(right - left, bottom - top) * 1.8;
        ctx.drawImage(highlights, left - span * (0.24 + light * 0.17),
          top - span * (0.12 + 0.28 * face.reflection), span, span);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = fade * release;
      const strip = ctx.createLinearGradient(left, top, right, bottom);
      const center = 0.5 + light * 0.36;
      strip.addColorStop(0, "#d5dfed16");
      strip.addColorStop(center - 0.09, "#989eb506");
      strip.addColorStop(center, "rgba(246,239,234," + (0.065 + 0.33 * shine) + ")");
      strip.addColorStop(center + 0.035, "#bdc9db12");
      strip.addColorStop(1, "#100f151f");
      ctx.fillStyle = strip;
      ctx.fillRect(left, top, right - left, bottom - top);
      ctx.restore();
      ctx.globalAlpha = fade * release;
      ctx.strokeStyle = "rgba(202,210,226," + (0.29 + 0.44 * shine) + ")";
      ctx.lineWidth = 0.8 + 0.36 * sweep;
      ctx.stroke(surfacePath);
      ctx.beginPath();
      for (let i = 0; i < front.length; i++) {
        const a = front[i], b = front[(i + 1) % front.length];
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        if (Math.abs(Math.cos(angle + light * 0.8 + 0.45)) > 0.96) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.strokeStyle = "rgba(255,242,231," + (0.32 + 0.55 * shine) + ")";
      ctx.lineWidth = 0.82 + shine * 0.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  function resize() {
    cachedLevel = 0;
    width = stage.clientWidth || innerWidth;
    height = stage.clientHeight || innerHeight;
    dpr = Math.min(devicePixelRatio || 1, settings.maxDpr, Math.sqrt(2650000 / (width * height)));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tableau?.resize();
    if (ready && phase < 4) drawFilm();
    if (phase === 2) prepareRefraction();
    if (phase === 3 && graph) freezeReflection();
  }

  function freezeReflection() {
    ctx.drawImage(film, 0, 0, width, height);
    ctx.drawImage(offsetFilm, 0, 0, width, height);
    reflect(glassTime);
    damaged.width = canvas.width;
    damaged.height = canvas.height;
    damaged.getContext("2d").drawImage(canvas, 0, 0);
  }

  function advance(now) {
    const point = clicks.shift();
    if (!graph) graph = new Fracture(width, height);
    graph.impact(point.x * graph.width, point.y * graph.height);
    phase++;
    phaseStart = now;
    if (phase === 2) prepareRefraction();
    stage.dataset.phase = ["initial", "first", "second", "moving"][phase];
    if (phase < 3) {
      canvas.setAttribute("aria-label", phase === 1 ? "玻璃已出现裂纹，再点击两次" : "再点击一次，进入作品集画面");
    } else {
      stage.classList.remove("has-hammer");
      stillCracks.width = 1;
      freezeReflection();
      shards = makeShards();
      canvas.removeAttribute("role");
      canvas.removeAttribute("tabindex");
      canvas.setAttribute("aria-hidden", "true");
    }
  }

  function requestFrame() {
    if (!frame && ready && !document.hidden && (phase < 4 || (!reduced.matches && !stage.inert))) frame = requestAnimationFrame(render);
  }

  // Resume the finished tableau on return, without replaying the fracture.
  new MutationObserver(requestFrame).observe(stage, { attributes: true, attributeFilter: ["inert"] });

  function render(now) {
    frame = 0;
    const dt = Math.min(0.06, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    glassTime += dt;
    const seconds = (now - phaseStart) / 1000;
    const duration = [0, settings.first, settings.second][phase];
    if (phase < 3 && clicks.length && (phase === 0 || seconds >= duration)) advance(now);
    const elapsed = (now - phaseStart) / 1000;
    if (phase < 3) {
      const smoothing = 1 - Math.exp(-dt * 9);
      cursor.x = mix(cursor.x, cursor.targetX, smoothing);
      cursor.y = mix(cursor.y, cursor.targetY, smoothing);
      cursor.light = mix(cursor.light, cursor.active, smoothing);
      ctx.drawImage(film, 0, 0, width, height);
      if (phase === 2) {
        ctx.globalAlpha = smooth(0.12, settings.second, elapsed);
        ctx.drawImage(offsetFilm, 0, 0, width, height);
        ctx.globalAlpha = 1;
      }
      reflect(glassTime);
      if (phase) strokeCracks(phase, clamp(elapsed / (phase === 1 ? settings.first : settings.second)));
      if (reduced.matches && !clicks.length && elapsed > (duration || 0) && Math.abs(cursor.light - cursor.active) < 0.002) return;
    } else {
      const t = reduced.matches ? Math.min(tableau.duration, elapsed * 4) : elapsed;
      tableau.draw(t, dt, reduced.matches);
      if (phase === 3 && t >= tableau.duration) {
        phase = 4;
        stage.dataset.phase = "settled";
      }
      // The fracture canvas is no longer needed once the last free shard exits.
      if (t >= 4.12) {
        if (graph) {
          graph = shards = null;
          canvas.width = film.width = damaged.width = offsetFilm.width = 1;
          canvas.hidden = true;
        }
        requestFrame();
        return;
      }
      ctx.clearRect(0, 0, width, height);
      if (t < 0.17) {
        ctx.globalAlpha = 1 - smooth(0.085, 0.17, t);
        ctx.drawImage(damaged, 0, 0, width, height);
        ctx.globalAlpha = 1;
      }
      drawShards(t);
      if (t < 0.26) {
        ctx.globalAlpha = 1 - smooth(0.11, 0.26, t);
        strokeCracks(3, clamp(t / 0.15));
        ctx.globalAlpha = 1;
      }
    }
    requestFrame();
  }

  function queueImpact(x, y) {
    if (phase + clicks.length >= 3) return;
    clicks.push({ x, y });
    requestFrame();
  }

  canvas.addEventListener("click", event => {
    if (event.detail === 0) queueImpact(0.5, 0.5);
    else queueImpact(event.clientX / width, event.clientY / height);
  });
  document.addEventListener("keydown", event => {
    if (phase >= 3 || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      queueImpact(0.5, 0.5);
    }
  });
  function positionHammer(event) {
    const show = phase < 3 && event.pointerType === "mouse" && hammer.naturalWidth > 0;
    stage.classList.toggle("has-hammer", show);
    if (!show) return;
    hammer.style.translate = event.clientX + "px " + event.clientY + "px";
    hammer.style.scale = event.clientX > width - 42 ? "-1 1" : "1 1";
  }
  canvas.addEventListener("pointerenter", positionHammer);
  canvas.addEventListener("pointerdown", positionHammer);
  canvas.addEventListener("pointermove", event => {
    positionHammer(event);
    if (phase >= 3 || reduced.matches) return;
    cursor.targetX = event.clientX / width;
    cursor.targetY = event.clientY / height;
    cursor.active = 1;
    requestFrame();
  });
  canvas.addEventListener("pointerleave", () => {
    stage.classList.remove("has-hammer");
    cursor.active = 0;
    cursor.targetX = cursor.targetY = 0.5;
    requestFrame();
  });
  window.addEventListener("resize", () => {
    if (phase >= 3 && !graph) tableau.resize();
    else resize();
    requestFrame();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pausedAt = performance.now();
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      if (pausedAt) phaseStart += performance.now() - pausedAt;
      pausedAt = 0;
      requestFrame();
    }
  });

  resize();
  function initialize() {
    if (ready) return;
    const light = highlights.getContext("2d");
    light.filter = "blur(1.6px) saturate(0.42) brightness(1.6)";
    light.drawImage(art, 0, 0, highlights.width, highlights.height);
    tableau = new Tableau(stage, scene, art);
    ready = true;
    // Direct chapter previews keep the finished opening available on Home.
    if (window.startAtProfile || ['#interaction-gallery', '#unity', '#editing', '#model', '#grading', '#ai', '#finale'].includes(location.hash)) {
      phase = 4;
      phaseStart = performance.now() - tableau.duration * 1000;
      canvas.hidden = true;
      tableau.draw(tableau.duration, 0, reduced.matches);
      stage.dataset.phase = "settled";
      return;
    }
    drawFilm();
    requestFrame();
  }
  function waitForTexture() {
    if (art.complete && art.naturalWidth) initialize();
    else art.addEventListener("load", initialize, { once: true });
  }
  // file: images can be displayed but are not readable by a canvas in Chrome.
  // Load the identical PNG as a data URL only on a local double-click.
  if (location.protocol === "file:") {
    const script = document.createElement("script");
    script.src = "assets/local-texture.js";
    script.onload = waitForTexture;
    document.head.append(script);
  } else waitForTexture();
  reduced.addEventListener("change", () => {
    // Switching motion settings must not rewind past the discarded glass.
    if (phase >= 3) {
      const now = pausedAt || performance.now();
      const oldRate = reduced.matches ? 1 : 4;
      const newRate = reduced.matches ? 4 : 1;
      const elapsed = phase === 4 ? tableau.duration * 1000 : (now - phaseStart) * oldRate;
      phaseStart = now - elapsed / newRate;
    }
    if (phase === 4) tableau.draw(tableau.duration, 0, reduced.matches);
    requestFrame();
  });
})();
