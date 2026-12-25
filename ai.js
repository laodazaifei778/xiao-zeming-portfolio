// AI in Practice. Both controls work offline with mouse, pen, touch or keyboard.
(() => {
  'use strict';
  const page = document.getElementById('ai');
  const models = page.querySelector('.ai-models');
  const orbit = models.querySelector('.ai-orbit');
  const cards = [...orbit.querySelectorAll('.ai-card')];
  const caption = models.querySelector('.ai-caption span');
  const wheel = page.querySelector('.ai-wheel');
  const rows = [...wheel.querySelectorAll('.ai-option')];
  const status = wheel.querySelector('[role="status"]');
  const detail = page.querySelector('#ai-detail');
  const dismiss = detail.querySelector('.ai-dismiss');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const visible = () => !page.hidden && !page.inert && !document.hidden;
  const mod = (n, length) => (n % length + length) % length;
  const distance = (n, length) => mod(n + length / 2, length) - length / 2;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  // Position is measured in items. Keep it continuous through the 12→01 seam.
  function track(element, items, horizontal, stride, draw, activate) {
    let position = 0, target = 0, frame = 0, last = 0;
    let drag = null, suppress = false, drift = false;
    function request() {
      if (!frame && visible()) frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      frame = 0;
      if (!visible()) return;
      const dt = last ? clamp(now - last, 1, 48) : 16;
      last = now;
      if (!drag && !reduce.matches) {
        if (drift) target += dt * 14 / 72000;
        position += (target - position) * (1 - Math.exp(-dt / (horizontal ? 103 : 74)));
      } else position = target;
      if (Math.abs(position - target) < .001) position = target;
      draw(position);
      if (position !== target || drift) request();
      else last = 0;
    }
    function snap(value, focus = false) {
      target = Math.round(value);
      if (reduce.matches) draw(position = target);
      else request();
      if (focus) items[mod(target, items.length)].focus({preventScroll:true});
    }
    function step(by, focus = false) {
      snap(Math.round(target) + by, focus);
    }
    function select(index, focus = false) {
      snap(position + distance(index - position, items.length), focus);
    }
    element.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || !visible()) return;
      suppress = false;
      const coord = horizontal ? e.clientX : e.clientY;
      drag = {id:e.pointerId, x:e.clientX, y:e.clientY, origin:position, unit:stride(),
        prev:coord, time:e.timeStamp, speed:0, moved:false};
      // Capture on the pressed face so a tap remains a native button click.
      (e.target.closest('button') || element).setPointerCapture(e.pointerId);
    });
    element.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.max(Math.abs(dx),Math.abs(dy)) < 6) return;
        suppress = true;
        if (Math.abs(horizontal ? dx : dy) < Math.abs(horizontal ? dy : dx)) return;
        drag.moved = true;
        element.classList.add('dragging');
      }
      const coord = horizontal ? e.clientX : e.clientY;
      const speed = (drag.prev - coord) / Math.max(1, e.timeStamp - drag.time);
      drag.speed = .36 * drag.speed + .64 * speed;
      drag.time = e.timeStamp;
      drag.prev = coord;
      target = drag.origin - (horizontal ? dx : dy) / drag.unit;
      draw(position = target);
    });
    function release(e) {
      if (drag?.id !== e.pointerId) return;
      const gesture = drag;
      drag = null;
      element.classList.remove('dragging');
      if (!gesture.moved) return;
      const fling = e.type === 'pointerup' && !reduce.matches && e.timeStamp - gesture.time < 85;
      const extra = fling ? clamp(gesture.speed * 105 / gesture.unit, -1.3, 1.3) : 0;
      let item = Math.round(position + extra);
      const diff = position - gesture.origin;
      if (Math.abs(diff) > .22 && item === Math.round(gesture.origin)) item += Math.sign(diff);
      snap(item, element.contains(document.activeElement));
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, release);
    element.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button || (e.detail && suppress)) return;
      const i = items.indexOf(button);
      select(i);
      activate?.(i);
    });
    element.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === (horizontal ? 'ArrowLeft' : 'ArrowUp')) step(-1, true);
      else if (e.key === (horizontal ? 'ArrowRight' : 'ArrowDown')) step(1, true);
      else if (e.key === 'Home') select(0, true);
      else if (e.key === 'End') select(items.length - 1, true);
      else return;
      e.preventDefault();
    });
    return {
      step,
      drifting(on) {
        if (drift === on) return;
        drift = on;
        if (drift) request();
        else if (!drag) snap(position);
      },
      refresh() {
        if (!visible()) {
          cancelAnimationFrame(frame);
          frame = last = 0;
          drag = null;
          element.classList.remove('dragging');
          position = target = Math.round(target);
        } else draw(position);
      }
    };
  }

  // Project the cards on an elliptical orbit. Keep the rear logos facing the viewer.
  let front = -1;
  function drawOrbit(position) {
    const selected = mod(Math.round(position), cards.length);
    if (selected !== front) {
      front = selected;
      caption.textContent = cards[front].querySelector('img').alt;
      cards.forEach((card, i) => {
        card.tabIndex = i === front ? 0 : -1;
        card.setAttribute('aria-current', String(i === front));
      });
    }
    cards.forEach((card, i) => {
      const angle = (i - position) * Math.PI * 2 / cards.length;
      const x = Math.sin(angle), z = Math.cos(angle);
      const scale = .86 + .14 * z;
      card.style.zIndex = Math.round(100 * (z + 1));
      card.style.transform = 'translate(' + (106 * x - 50) + '%, ' + (33 * z - 57) +
        '%) perspective(560px) rotateX(-7deg) rotateY(' + x * 49 + 'deg) scale(' + scale + ')';
      card.style.filter = 'brightness(' + (.79 + .21 * z) + ')';
      card.style.setProperty('--glint', (50 + 46 * x) + '%');
    });
  }
  const ring = track(orbit, cards, true, () => orbit.clientWidth * .39, drawOrbit);
  let autoTimer = 0, hover = false;
  function autoplay() {
    clearTimeout(autoTimer);
    ring.drifting(false);
    if (!visible() || hover || !detail.hidden || reduce.matches || models.querySelector(':focus-visible')) return;
    autoTimer = setTimeout(() => ring.drifting(true), 2400);
  }
  models.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hover = true; autoplay(); } });
  models.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hover = false; autoplay(); } });
  models.addEventListener('pointerdown', autoplay, true);
  models.addEventListener('pointerup', autoplay);
  models.addEventListener('focusin', autoplay);
  models.addEventListener('focusout', () => queueMicrotask(autoplay));
  for (const button of models.querySelectorAll('[data-tool-step]')) {
    button.addEventListener('click', () => ring.step(Number(button.dataset.toolStep)));
  }

  // Each tick sits on the same arc as the title it points at.
  const dial = wheel.querySelector('.ai-dial');
  const curve = offset => .87 - .81 * offset * offset;
  function tickMark(n) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const y = n * 10, x = curve(y / 360) * 100;
    const length = n === 0 ? 40 : n % 5 ? 5 : 13;
    line.setAttribute('d', 'M' + x + ' ' + y + 'l-' + length + ' ' + length * y / 840);
    line.style.opacity = n === 0 ? 1 : (1 - Math.abs(n / 36)) * (n % 5 ? .65 : 1);
    dial.append(line);
  }
  for (let i = 1; i <= 35; i++) { tickMark(i); tickMark(-i); }
  tickMark(0);

  let current = -1;
  const stride = () => rows[0].offsetHeight * 1.08;
  function markCurrent(next) {
    if (next !== current) {
      current = next;
      rows.forEach((row, i) => {
        row.classList.toggle('is-current', i === current);
        row.tabIndex = i === current ? 0 : -1;
        row.setAttribute('aria-current', String(i === current));
      });
      status.textContent = rows[current].querySelector('.ai-label').textContent;
    }
  }
  function drawWheel(position) {
    if (!opened) markCurrent(mod(Math.round(position), rows.length));
    const height = wheel.clientHeight;
    if (!height) return;
    const step = stride(), width = wheel.clientWidth;
    rows.forEach((row, i) => {
      const d = distance(i - position, rows.length);
      const gap = Math.abs(d);
      const y = step * d;
      const t = 2 * y / height;
      const clipped = Math.abs(t) > 1.25;
      row.style.visibility = clipped ? 'hidden' : '';
      if (clipped) return;
      const x = (curve(t) - curve(0)) * width * .13;
      const angle = Math.atan(.4212 * t * Math.min(1.18, width / height));
      const size = 1 - .21 * Math.min(1,gap) - .045 * Math.max(0,gap - 1);
      row.style.transform = 'translateY(-50%) translate(' + x + 'px,' + y + 'px) rotate(' +
        angle + 'rad) scale(' + size + ')';
      row.style.opacity = Math.pow(.51,gap);
      row.style.filter = gap < .02 ? 'none' : 'blur(' + Math.min(4, .62 * gap ** 1.45) + 'px)';
    });
  }
  const picker = track(wheel, rows, false, stride, drawWheel, showDetail);
  let accumulated = 0, lastWheel = -Infinity;
  wheel.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    if (e.cancelable) e.preventDefault();
    else e.stopPropagation();
    if (e.timeStamp - lastWheel > 170 || e.deltaY * accumulated < 0) accumulated = 0;
    lastWheel = e.timeStamp;
    accumulated += e.deltaY;
    if (!e.deltaMode && Math.abs(accumulated) < 53) return;
    picker.step(Math.sign(accumulated), wheel.contains(document.activeElement));
    accumulated = 0;
  }, {passive:false});
  // A vertical drag between labels belongs to the picker, not page navigation.
  wheel.addEventListener('touchstart', e => e.stopPropagation(), {passive:true});

  let opened = null;
  function showDetail(index) {
    const row = rows[index];
    markCurrent(index);
    opened = row;
    row.setAttribute('aria-expanded', 'true');
    detail.querySelector('.ai-detail-top span').textContent = row.querySelector('.ai-number').textContent;
    detail.querySelector('[lang="en"]').textContent = row.querySelector('.ai-english').textContent;
    detail.querySelector('h3').textContent = row.querySelector('.ai-label').textContent;
    detail.querySelector('p').textContent = row.querySelector('.ai-body').textContent;
    detail.hidden = false;
    detail.querySelector('.ai-paper').scrollTop = 0;
    dismiss.focus({preventScroll:true});
    wheel.inert = true;
    autoplay();
  }
  function closeDetail(returnFocus) {
    if (!opened) return;
    const row = opened;
    opened = null;
    wheel.inert = false;
    detail.hidden = true;
    row.removeAttribute('aria-expanded');
    if (returnFocus && visible()) row.focus({preventScroll:true});
    autoplay();
  }
  dismiss.addEventListener('click', () => closeDetail(true));
  detail.addEventListener('click', e => { if (e.target === detail) closeDetail(true); });
  detail.addEventListener('wheel', e => e.stopPropagation(), {passive:true});
  detail.addEventListener('touchstart', e => e.stopPropagation(), {passive:true});
  document.addEventListener('keydown', e => {
    if (!opened) return;
    if (e.key === 'Escape') { e.preventDefault(); closeDetail(true); }
    else if (['ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(e.key)) e.stopPropagation();
  });
  for (const type of ['pointerdown','focusin']) {
    document.addEventListener(type, e => {
      if (opened && !detail.contains(e.target)) closeDetail(false);
    });
  }
  function sync() {
    if (!visible()) { hover = false; closeDetail(false); }
    autoplay();
    ring.refresh();
    picker.refresh();
  }
  new MutationObserver(sync).observe(page, {attributes:true, attributeFilter:['inert','hidden']});
  new ResizeObserver(() => picker.refresh()).observe(wheel);
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', sync);
  sync();
})();
