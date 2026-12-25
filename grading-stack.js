// Standalone Card Swap for the static portfolio. Reference: https://www.reactbits.dev/components/card-swap
(() => {
  'use strict';
  const sheet = document.getElementById('grading');
  const plate = sheet.querySelector('.grading-plate');
  const deck = plate.querySelector('.grading-deck');
  const viewer = plate.querySelector('.grade-viewer');
  const screen = viewer.querySelector('.grade-screen');
  const player = viewer.querySelector('video');
  const error = viewer.querySelector('[role=alert]');
  const title = viewer.querySelector('strong');
  let origin = null, zoom = null, closing = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const cards = [...deck.children].map(el => ({
    el, x: 0, y: 0, z: 0, angle: 0, vx: 0, vy: 0, vz: 0, vangle: 0
  }));
  let fit = 1, active = false, hovering = false, dx = 0, dy = 0;
  let drag = null, flight = null, ignoreClick = false;
  let timer, frame = 0, last = 0;
  const clamp = n => Math.max(-1, Math.min(1, n));

  new ResizeObserver(([{ contentRect: box }]) => {
    if (!box.width || !box.height) return;
    fit = Math.min(box.width / 652, box.height / 580, 1.55);
    deck.style.setProperty('--fit', fit);
    deck.style.setProperty('--label', Math.min(21, Math.max(14, 11.5 / fit)) + 'px');
  }).observe(plate);

  function schedule() {
    clearTimeout(timer);
    if (active && !viewer.open && !hovering && !drag && !reduced.matches && !deck.querySelector(':focus-visible')) {
      timer = setTimeout(() => swap(), 4000);
    }
  }
  function wake() {
    if (active && !frame) frame = requestAnimationFrame(draw);
  }
  function order() {
    cards.forEach(({ el }, i) => {
      if (i === 0) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
      const name = el.querySelector('b').textContent;
      el.setAttribute('aria-label', (i === 0 ? '播放' : '切换至') + name);
      el.style.zIndex = cards.length - i;
    });
  }

  // A short fixed integration step keeps the spring response similar on 60 and 120 Hz screens.
  function spring(c, axis, end, dt) {
    const v = 'v' + axis;
    if (!reduced.matches) {
      while (dt > 0) {
        const h = Math.min(dt, 1 / 240);
        c[v] += (150 * (end - c[axis]) - 18.4 * c[v]) * h;
        c[axis] += c[v] * h;
        dt -= h;
      }
      if (Math.abs(end - c[axis]) > 0.025 || Math.abs(c[v]) > 0.1) {
        wake();
        return;
      }
    }
    c[axis] = end;
    c[v] = 0;
  }

  function draw(time) {
    frame = 0;
    const dt = last ? Math.min(0.05, (time - last) / 1000) : 1 / 60;
    const spread = hovering && !reduced.matches ? 1.12 : 1;
    cards.forEach((c, i) => {
      const moving = flight?.card === c;
      const held = drag?.card === c && drag.moved;
      if (!held) {
        const x = i * (60 * spread + dx);
        const y = i * (-70 * spread + dy);
        spring(c, 'x', moving ? flight.x : x, dt);
        spring(c, 'y', moving ? flight.y : y, dt);
        spring(c, 'z', moving ? 0 : -90 * i, dt);
        spring(c, 'angle', moving ? flight.angle : 0, dt);
      }
      c.el.style.transform = 'perspective(900px) translate3d(' + c.x + 'px,' + c.y + 'px,' +
        c.z + 'px) rotate(' + c.angle + 'deg) skewY(6deg)';
      c.el.style.setProperty('--shade', Math.max(0, -c.z / 760));
    });
    // Reorder only after the moving tile has cleared the face of the stack.
    if (flight && Math.hypot(flight.card.x - flight.x, flight.card.y - flight.y) < 35) {
      const { card, bringForward } = flight;
      cards.splice(cards.indexOf(card), 1);
      if (bringForward) cards.unshift(card);
      else cards.push(card);
      flight = null;
      order();
      wake();
    }
    last = frame ? time : 0;
  }

  function swap(index = 0, x = 0, y = 1) {
    if (!active || drag || flight || viewer.open) return;
    const card = cards[index];
    const length = Math.hypot(x, y) || 1;
    const reach = (Math.abs(x) * 480 + Math.abs(y) * 370) / length;
    flight = index
      ? { card, bringForward: true, x: 545, y: -70, angle: 6 }
      : { card, x: x / length * reach, y: y / length * reach, angle: 9 * x / length };
    if (reduced.matches) {
      cards.splice(index, 1);
      if (index) cards.unshift(card);
      else cards.push(card);
      flight = null;
      order();
    }
    wake();
    schedule();
  }

  // Scale from the actual poster bounds. The vertical skew adds to its bounding box height.
  function posterTransform() {
    const from = origin.getBoundingClientRect();
    const to = screen.getBoundingClientRect();
    const x = from.left + from.width / 2 - to.left - to.width / 2;
    const y = from.top + from.height / 2 - to.top - to.height / 2;
    return 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + from.width / to.width + ') skewY(6deg)';
  }
  const expanded = 'translate3d(0,0,0) scale(1) skewY(0deg)';
  function playFront() {
    if (!active || viewer.open || flight || drag) return;
    const el = cards[0].el;
    origin = el.querySelector('img');
    title.textContent = el.querySelector('b').textContent;
    error.hidden = true;
    player.poster = origin.src;
    player.src = el.dataset.video;
    viewer.showModal();
    schedule();
    const start = posterTransform();
    viewer.classList.add('is-playing');
    if (!reduced.matches && screen.animate) {
      zoom = screen.animate([{transform: start}, {transform: expanded}], {
        duration: 490, easing: 'cubic-bezier(.22,.75,.22,1)'
      });
    }
    // Keep play in the tap handler so mobile browsers can play the original sound.
    player.play().catch(() => { /* Native controls remain available when autoplay is blocked. */ });
  }
  async function dismiss() {
    if (!viewer.open || closing) return;
    closing = true;
    player.pause();
    viewer.classList.remove('is-playing');
    const start = getComputedStyle(screen).transform;
    zoom?.cancel();
    if (active && !reduced.matches && screen.animate) {
      zoom = screen.animate([
        { transform: start === 'none' ? expanded : start, opacity: 1 },
        { transform: posterTransform(), opacity: 0.12 }
      ], { duration: 345, easing: 'cubic-bezier(.35,0,.17,1)', fill: 'forwards' });
      await zoom.finished.catch(() => {});
    }
    viewer.close();
    zoom?.cancel();
    zoom = origin = null;
    player.removeAttribute('src');
    player.removeAttribute('poster');
    player.load();
    closing = false;
    schedule();
  }
  viewer.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  viewer.querySelector('button').addEventListener('click', dismiss);
  viewer.addEventListener('click', e => { if (e.target === viewer) dismiss(); });
  player.addEventListener('error', () => { if (viewer.open) error.hidden = false; });
  deck.addEventListener('pointerenter', e => {
    if (e.pointerType === 'touch') return;
    hovering = true;
    schedule();
    wake();
  });
  deck.addEventListener('pointerleave', () => {
    hovering = false;
    dx = dy = 0;
    schedule();
    wake();
  });
  deck.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    ignoreClick = false;
    if (!active || flight || drag || e.target !== cards[0].el) return;
    drag = { card: cards[0], id: e.pointerId, x: e.clientX, y: e.clientY, start: e.timeStamp };
    e.target.setPointerCapture(e.pointerId);
    schedule();
  });
  deck.addEventListener('pointermove', e => {
    if (!active || !e.isPrimary) return;
    if (!drag) {
      if (e.pointerType === 'touch' || reduced.matches) return;
      const box = deck.getBoundingClientRect();
      dx = 5 * clamp((e.clientX - box.left) / box.width * 2 - 1);
      dy = 4 * clamp((e.clientY - box.top) / box.height * 2 - 1);
    } else if (drag.id === e.pointerId) {
      const x = e.clientX - drag.x, y = e.clientY - drag.y;
      if (Math.hypot(x, y) < 6 && !drag.moved) return;
      ignoreClick = true;
      // Keep vertical phone gestures available for moving between chapters.
      if (e.pointerType === 'touch' && Math.abs(y) >= Math.abs(x) * 1.3) return;
      drag.moved = true;
      const c = drag.card;
      c.x = x / fit;
      c.y = y / fit;
      c.angle = 9 * clamp(c.x / 240);
      c.vx = c.vy = c.vangle = 0;
    }
    wake();
  });
  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const held = drag;
    drag = null;
    const x = e.clientX - held.x, y = e.clientY - held.y;
    const distance = Math.hypot(x, y);
    const fling = distance > 14 && distance / Math.max(1, e.timeStamp - held.start) > 0.45;
    const vertical = e.pointerType === 'touch' && Math.abs(y) >= Math.abs(x) * 1.3;
    if (e.type === 'pointerup' && held.moved && !vertical && (distance > 78 * fit || fling)) swap(0, x, y);
    else { wake(); schedule(); }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) deck.addEventListener(type, release);
  deck.addEventListener('click', e => {
    if (e.detail && ignoreClick) { ignoreClick = false; return; }
    const i = cards.findIndex(c => c.el === e.target);
    if (i === 0) playFront();
    else if (i > 0) swap(i);
  });
  deck.addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    swap(e.key === 'ArrowLeft' ? cards.length - 1 : 0);
  });
  deck.addEventListener('focusin', schedule);
  deck.addEventListener('focusout', () => queueMicrotask(schedule));

  function sync() {
    active = !sheet.hidden && !sheet.inert && !document.hidden;
    if (!active) {
      if (viewer.open) {
        player.pause();
        if (sheet.inert || sheet.hidden) dismiss();
      }
      cancelAnimationFrame(frame);
      frame = last = dx = dy = 0;
      hovering = ignoreClick = false;
      drag = flight = null;
    } else {
      order();
      wake();
    }
    schedule();
  }
  new MutationObserver(sync).observe(sheet, { attributes: true, attributeFilter: ['inert', 'hidden'] });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  sync();
})();
