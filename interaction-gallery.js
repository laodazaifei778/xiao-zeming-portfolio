(() => {
  'use strict';
  // 作品按原文件编号排列。正式命名时修改 title 即可。
  const base = 'assets/interaction/works/';
  const items = [
    { title: '作品 01', src: '1.jpg', showcase: 'sai-van', ratio: 4967/3508 },
    { title: '作品 02', src: '2.jpg', showcase: 'iteration', ratio: 3508/4961 },
    { title: '音画交互海报', src: '3.jpg', motion: '3.mp4', ratio: 3/4 },
    { title: '鼠标交互海报', src: '4.jpg', motion: '4.mp4', ratio: 16/9 },
    { title: '动态海报', src: '5.jpg', motion: '5.mp4', ratio: 3/4 },
    { title: '交互拼图游戏', src: '6.jpg', motion: '6.mp4', ratio: 16/9 },
    { title: '音画动态海报', src: '7.jpg', motion: '7.mp4', ratio: 3/4 },
    { title: '其他作品', src: '8.svg', showcase: 'other', ratio: 1 },
  ];
  const panel = document.getElementById('interaction');
  const gallery = panel.querySelector('.project-gallery');
  const canvas = gallery.querySelector('canvas');
  const player = gallery.querySelector('.project-motion');
  const focus = gallery.querySelector('.project-focus');
  const still = gallery.querySelector('.project-still');
  const captionBar = gallery.querySelector('.project-caption');
  const ctx = canvas.getContext('2d', { alpha: false });
  const ribbon = document.createElement('canvas');
  const row = ribbon.getContext('2d', { alpha: false });
  const prism = document.createElement('canvas');
  const tint = prism.getContext('2d', { alpha: false });
  const label = gallery.querySelector('#project-name');
  const count = gallery.querySelector('.project-number');
  const info = gallery.querySelector('.project-info');
  const detail = gallery.querySelector('.project-detail');
  const close = gallery.querySelector('.project-close');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const showDemos = window.bindProjectDemos(gallery, reduce);
  const dark = '#060609';
  const mod = n => (n % items.length + items.length) % items.length;
  const format = n => String(n).padStart(2, '0');
  let w, h, dpr, mid, band, gap, span, boxes = [];
  let selected = 0, pos = 0, goal = 0;
  let previewIndex = window.location?.hash === '#interaction-gallery'
    ? ({ '?work=02': 1, '?work=08': 7 })[window.location.search] : undefined;
  let open = false, zoom = 0, drag = null, frame = 0, last = 0;
  let zoomFrom = 0, zoomStart = null, origin = 0, renderedAt = NaN;
  let videoToken = 0, videoFrame = null, shownImage = null;
  const active = () => !panel.hidden && !panel.inert;
  const wrap = delta => delta - span * Math.round(delta / span);

  function load(item, full = false) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = async () => {
      // Dimensions alone do not guarantee that a frame can be painted.
      try { await img.decode?.(); } catch { return; }
      if (full) item.detailReady = true;
      else { item.ready = true; renderedAt = NaN; }
      request();
    };
    img.onerror = request;
    img.src = base + (full ? item.detailSrc : item.src);
    return img;
  }
  // Keep the same video surface through both directions of the zoom.
  function stopMotion() {
    videoToken++;
    if (videoFrame !== null) player.cancelVideoFrameCallback?.(videoFrame);
    videoFrame = null;
    player.classList.toggle('is-playing', false);
    if (!player.paused) player.pause();
  }
  function canPlay() {
    return active() && !document.hidden && (!reduce.matches || open) &&
      drag?.axis !== 'x' && pos === goal && !!items[selected].motion;
  }
  function syncMotion() {
    if (!canPlay()) return stopMotion();
    const item = items[selected];
    if (player.dataset.clip !== item.motion) {
      stopMotion();
      player.dataset.clip = item.motion;
      player.muted = true;
      player.src = base + item.motion;
    }
    if (player.paused) player.play().catch(() => {});
  }
  player.addEventListener('playing', () => {
    const token = videoToken;
    const show = () => {
      if (token !== videoToken) return;
      videoFrame = null;
      if (canPlay() && !player.paused && player.readyState >= 2 &&
          player.dataset.clip === items[selected].motion) player.classList.toggle('is-playing', true);
    };
    if (player.requestVideoFrameCallback) videoFrame = player.requestVideoFrameCallback(show);
    else requestAnimationFrame(show);
  });
  player.addEventListener('error', stopMotion);
  document.addEventListener('visibilitychange', syncMotion);
  function layout() {
    if (!active()) return;
    drag = null;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(devicePixelRatio || 1, 2, 2600 / w);
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
    renderedAt = NaN;
    origin = 0;
    mid = h * .51;
    band = Math.min(h * (h < 430 ? .38 : .43), w * .585);
    gallery.style.setProperty('--band', band + 'px');
    gap = Math.max(8, Math.min(w * .011, 22));
    ribbon.width = canvas.width;
    ribbon.height = Math.round(band * dpr);
    prism.width = Math.floor(canvas.width * .235);
    prism.height = canvas.height;
    span = 0;
    for (const item of items) {
      if (!item.image) item.image = load(item);
      item.width = Math.min(band * (item.ratio || .75), w * .83);
      item.center = span + item.width / 2;
      span += item.width + gap;
    }
    pos = goal = items[selected].center;
    if (previewIndex !== undefined) {
      select(previewIndex, true);
      previewIndex = undefined;
    }
    request();
  }
  function caption() {
    const item = items[selected];
    label.textContent = item.title;
    count.textContent = format(selected + 1) + ' / ' + format(items.length);
    detail.textContent = open ? item.description || '' : '';
    info.setAttribute('aria-expanded', String(open));
    info.title = open ? '返回作品轮播' : item.showcase ? '查看作品演示' : '查看大图';
    close.hidden = !open;
    gallery.classList.toggle('is-open', open);
    showDemos(open && active() ? item.showcase : null);
  }
  function select(index, expand = false) {
    const changed = selected !== mod(index);
    if (changed) stopMotion();
    selected = mod(index);
    goal = pos + wrap(items[selected].center - pos);
    if (expand !== open) {
      zoomStart = null;
      zoomFrom = zoom;
      if (expand && !zoom) origin = goal - pos;
    }
    if (expand) pos = goal;
    open = expand;
    caption();
    request();
  }
  function nearest(x) {
    let best = Infinity, index = 0;
    items.forEach((item, i) => {
      const d = Math.abs(wrap(item.center - x));
      if (d < best) { index = i; best = d; }
    });
    return index;
  }

  // The two edges of the band bend at different rates. Keep the central
  // portion flat, especially on phones where the poster fills most of it.
  function bounds(x) {
    const u = 2 * x / w - 1, a = Math.abs(u);
    const flat = Math.min(.84, Math.max(.31, items[selected].width / w + .005));
    const t = Math.max(0, (a - flat) / (1 - flat));
    const k = Math.max(0, (t - .56) / .44);
    // Leave the navigation and page counter clear, and soften narrow wings.
    const lift = Math.min(.61 * band, .49 * h - band / 2 - Math.min(72, h * .15), .32 * w * (1 - flat));
    const far = lift * t ** 2.28, near = lift * .48 * k ** 1.8;
    return [mid - band / 2 + (u > 0 ? -far : near),
            mid + band / 2 + (u > 0 ? -near : far)];
  }
  function hit(x, y) {
    const [top, bottom] = bounds(x);
    if (y < top || y > bottom) return -1;
    return boxes.find(box => x >= box.left && x < box.right)?.index ?? -1;
  }
  function drawRow() {
    row.setTransform(dpr, 0, 0, dpr, 0, 0);
    row.fillStyle = dark;
    row.fillRect(0, 0, w + 1, band + 1);
    boxes = [];
    items.forEach((item, index) => {
      const width = item.width;
      const start = w / 2 + wrap(item.center - pos) - width / 2;
      for (let x = start - span; x < w; x += span) {
        if (x + width <= 0) continue;
        boxes.push({left:x, right:x + width, index});
        const img = item.image;
        if (item.ready) {
          const sw = Math.min(img.naturalWidth, img.naturalHeight * width / band);
          row.drawImage(img, (img.naturalWidth - sw) / 2, 0, sw, img.naturalHeight, x, 0, width, band);
        } else {
          row.fillStyle = '#17171b';
          row.fillRect(x, 0, width, band);
          row.fillStyle = '#aaa9b4';
          row.textAlign = 'center';
          row.font = '15px sans-serif';
          row.fillText(item.title, x + width / 2, band / 2);
        }
      }
    });
  }
  // Split off the red channel at the wings without reading pixels. This
  // also works when the portfolio is opened directly from the file system.
  function dispersion(side) {
    const pw = prism.width, ph = prism.height;
    const x = side < 0 ? 0 : canvas.width - pw;
    tint.globalCompositeOperation = 'source-over';
    tint.drawImage(canvas, x, 0, pw, ph, 0, 0, pw, ph);
    const red = tint.createLinearGradient(side < 0 ? pw : 0, 0, side < 0 ? 0 : pw, 0);
    red.addColorStop(0, '#000');
    red.addColorStop(1, '#eb0000');
    tint.globalCompositeOperation = 'multiply';
    tint.fillStyle = red;
    tint.fillRect(0, 0, pw, ph);
    const cyan = ctx.createLinearGradient(side < 0 ? x + pw : x, 0, side < 0 ? x : x + pw, 0);
    cyan.addColorStop(0, '#fff');
    cyan.addColorStop(1, '#14ffff');
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = cyan;
    ctx.fillRect(x, 0, pw, ph);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(prism, x, side * Math.min(5, band * .012) * dpr);
    ctx.globalCompositeOperation = 'source-over';
  }
  function drawBand() {
    drawRow();
    const width = canvas.width;
    const margin = Math.floor(width * (1 - Math.max(.31, items[selected].width / w)) / 2);
    ctx.drawImage(ribbon, margin, 0, width - 2 * margin, ribbon.height,
      margin, Math.round(dpr * (mid - band / 2)), width - 2 * margin, ribbon.height);
    // Sample vertical strips on physical pixel boundaries to avoid seams.
    const step = drag || pos !== goal ? Math.max(2, Math.ceil(width / 650)) : 1;
    for (let i = 0; i < margin; i += step) {
      const size = Math.min(step, margin - i);
      const [a,b] = bounds((i + size / 2) / dpr);
      const length = (b - a) * dpr;
      ctx.drawImage(ribbon, i, 0, size, ribbon.height, i, a * dpr, size, length);
      const j = width - i - size;
      ctx.drawImage(ribbon, j, 0, size, ribbon.height, j, (2 * mid - b) * dpr, size, length);
    }
    dispersion(-1);
    dispersion(1);
  }
  function draw() {
    const item = items[selected];
    // Keep the ribbon intact while the compositor moves the selected work.
    if ((!open || !item.ready) && renderedAt !== pos) {
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      drawBand();
      renderedAt = pos;
    }
    const visible = item.ready && (zoom > 0 || (pos === goal && !!item.motion));
    focus.hidden = !visible;
    canvas.style.opacity = visible ? String(1 - Math.min(1, zoom * 1.35)) : '1';
    const fullHeight = Math.min(w * .9 / item.ratio, h * (h < 550 ? .52 : .60));
    const height = band + (fullHeight - band) * zoom;
    captionBar.style.transform = 'translate3d(0,' + ((height - band) / 2) + 'px,0)';
    if (!visible) return;
    // Do not replace a decoded poster with a pending full-resolution image.
    if (shownImage !== item.image) {
      still.replaceChildren(item.image);
      shownImage = item.image;
    }
    if (item.detailReady && item.full.parentNode !== still) still.append(item.full);
    const fullWidth = fullHeight * item.ratio;
    const crop = Math.max(0, (1 - item.width / (band * item.ratio)) * 50 * (1 - zoom));
    focus.style.width = fullWidth + 'px';
    focus.style.height = fullHeight + 'px';
    focus.style.clipPath = crop > .001 ? 'inset(0 ' + crop + '%)' : 'none';
    focus.style.transform = 'translate(-50%,-50%) translate3d(' + (origin * (1 - zoom)) +
      'px,0,0) scale(' + height / fullHeight + ')';
    if (zoom === 1 && item.detailSrc && !item.full) item.full = load(item, true);
  }
  function request() {
    if (active() && !frame) frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!active() || !w) return;
    const dt = last ? Math.min(32, now - last) : 16;
    last = now;
    if (!drag) {
      pos += (goal - pos) * (reduce.matches ? 1 : 1 - Math.exp(-dt / 86));
      if (Math.abs(goal - pos) < .4) pos = goal;
    }
    const end = Number(open);
    if (zoom !== end && (!open || items[selected].ready)) {
      zoomStart ??= now;
      const duration = (open ? 430 : 340) * Math.max(.35, Math.abs(end - zoomFrom));
      const t = reduce.matches ? 1 : Math.min(1, (now - zoomStart) / duration);
      const eased = t * t * (3 - 2 * t);
      zoom = t === 1 ? end : zoomFrom + (end - zoomFrom) * eased;
      if (zoom === 1 || zoom === 0) origin = 0;
    }
    draw();
    if (!drag && pos === goal) syncMotion();
    if ((!drag && pos !== goal) || (zoom !== end && (!open || items[selected].ready))) request();
    else last = 0;
  }

  // Only direct horizontal gestures select projects. The site handles vertical paging.
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !active()) return;
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, start:pos,
      lastX:event.clientX, time:event.timeStamp, velocity:0, axis:null };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!drag) {
      canvas.style.cursor = open ? 'zoom-out' : hit(event.clientX, event.clientY) >= 0 ? 'grab' : '';
      return;
    }
    if (drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.axis && Math.max(Math.abs(dx),Math.abs(dy)) > 7) drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (drag.axis !== 'x') return;
    stopMotion();
    const elapsed = Math.max(1, event.timeStamp - drag.time);
    drag.velocity = .35 * drag.velocity + .65 * (drag.lastX - event.clientX) / elapsed;
    drag.time = event.timeStamp;
    drag.lastX = event.clientX;
    if (open) return;
    canvas.style.cursor = 'grabbing';
    pos = drag.start - dx;
    const index = nearest(pos);
    if (index !== selected) { selected = index; caption(); }
    request();
  });
  function release(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const start = drag;
    drag = null;
    canvas.style.cursor = '';
    const dx = start.x - event.clientX;
    if (event.type !== 'pointerup' || start.axis === 'y') return select(selected, open);
    if (start.axis === 'x') {
      if (open) return select(selected + (Math.abs(dx) > 34 ? Math.sign(dx) : 0), true);
      const momentum = event.timeStamp - start.time < 90 && !reduce.matches ? start.velocity * 125 : 0;
      let index = nearest(pos + Math.max(-w * .55, Math.min(w * .55, momentum)));
      const origin = nearest(start.start);
      if (index === origin && Math.abs(dx) > Math.min(60, w * .13)) index = origin + Math.sign(dx);
      select(index);
    } else if (open) select(selected);
    else {
      const index = hit(event.clientX, event.clientY);
      if (index >= 0) select(index, true);
      else request();
    }
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type, release);
  for (const button of gallery.querySelectorAll('[data-skip]')) {
    button.addEventListener('click', () => select(selected + Number(button.dataset.skip), open));
  }
  info.addEventListener('click', () => select(selected, !open));
  close.addEventListener('click', () => {
    select(selected);
    canvas.focus({preventScroll:true});
  });
  document.addEventListener('keydown', event => {
    if (!active() || document.fullscreenElement || document.querySelector('.material-view[open]') ||
        (event.key !== 'Escape' && event.target.closest?.('.film-controls')) ||
        event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.isComposing || document.querySelector('.mast-nav .is-open')) return;
    if (event.key === 'ArrowLeft') select(selected - 1, open);
    else if (event.key === 'ArrowRight') select(selected + 1, open);
    else if (event.key === 'Enter' && event.target === canvas) select(selected, !open);
    else if (event.key === 'Escape' && open) select(selected);
    else return;
    event.preventDefault();
  });
  new MutationObserver(() => {
    if (active()) layout();
    else { stopMotion(); showDemos(null); }
    if (panel.hidden) {
      drag = null;
      open = false;
      zoom = 0;
      canvas.style.cursor = '';
      caption();
    }
  }).observe(panel, { attributes:true, attributeFilter:['hidden','inert'] });
  window.addEventListener('resize', layout);
  caption();
  layout();
})();
