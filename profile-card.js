// React Bits Profile Card interaction, implemented for the local static site.
// https://www.reactbits.dev/components/profile-card
(() => {
  'use strict';
  window.startAtProfile = /^#(?:profile-card|card-gold|card-violet)$/.test(location.hash);
  const panel = document.querySelector('#profile');
  const card = panel.querySelector('.profile-card');
  // Use the untransformed height so pointer tilt never shifts the education table.
  const profileText = panel.querySelector('.profile-text');
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(([entry]) => {
      const height = entry.contentRect.height;
      if (height) profileText.style.setProperty('--card-rest-height', height + 'px');
    }).observe(card);
  }
  const copy = card.querySelector('.pc-copy');
  const label = copy.querySelector('.pc-status');
  const address = copy.querySelector('.pc-address');
  let notice;
  copy.addEventListener('click', async () => {
    clearTimeout(notice);
    try {
      await navigator.clipboard.writeText(address.textContent);
      label.textContent = '已复制';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(address);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      let copied = false;
      try { copied = document.execCommand('copy'); } catch {}
      if (copied) selection.removeAllRanges();
      label.textContent = copied ? '已复制' : '请手动复制';
    }
    notice = setTimeout(() => { label.textContent = '复制邮箱'; }, 1900);
  });

  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = n => Math.max(-1, Math.min(1, n));
  let x = 0, y = 0, goalX = 0, goalY = 0, lit = 0, goalLit = 0;
  let time = 0, raf = 0, intro = false;
  function draw() {
    const css = card.style;
    css.setProperty('--rx', y * 12 + 'deg');
    css.setProperty('--ry', -x * 12 + 'deg');
    css.setProperty('--sx', x * 8 + 'px');
    css.setProperty('--sy', y * 8 + 'px');
    css.setProperty('--px', (50 + x * 50) + '%');
    css.setProperty('--py', (50 + y * 50) + '%');
    css.setProperty('--band', (50 + x * 17) + '%');
    css.setProperty('--sweep', (50 + y * 17) + '%');
    css.setProperty('--shine', lit);
  }
  function tick(now) {
    const dt = Math.min(60, now - time);
    time = now;
    const follow = 1 - Math.exp(-dt / (intro ? 360 : goalLit ? 84 : 132));
    x += (goalX - x) * follow;
    y += (goalY - y) * follow;
    lit += (goalLit - lit) * (1 - Math.exp(-dt / (intro ? 400 : goalLit ? 155 : 225)));
    raf = 0;
    if (Math.abs(goalX - x) + Math.abs(goalY - y) + Math.abs(goalLit - lit) > .002) {
      raf = requestAnimationFrame(tick);
    } else {
      x = goalX; y = goalY; lit = goalLit;
      intro = false;
    }
    draw();
  }
  function animate() {
    if (raf || quiet.matches || panel.inert) return;
    time = performance.now();
    raf = requestAnimationFrame(tick);
  }
  function track(event) {
    if (!event.isPrimary || quiet.matches || panel.inert) return;
    // Measure the stationary parent so that tilt never feeds back into the pointer.
    const rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    intro = false;
    goalX = clamp(2 * (event.clientX - rect.left) / rect.width - 1);
    goalY = clamp(2 * (event.clientY - rect.top) / rect.height - 1);
    goalLit = 1;
    animate();
  }
  function release() {
    intro = false;
    goalLit = goalX = goalY = 0;
    animate();
  }
  function reset() {
    cancelAnimationFrame(raf);
    raf = x = y = goalX = goalY = lit = goalLit = 0;
    intro = false;
    draw();
  }
  function entered() {
    reset();
    if (panel.inert || quiet.matches || document.hidden) return;
    intro = true;
    x = .55; y = -.42; lit = 1;
    draw();
    animate();
  }
  for (const name of ['pointerenter','pointermove','pointerdown']) {
    card.addEventListener(name, track, {passive:true});
  }
  card.addEventListener('pointerleave', release);
  card.addEventListener('pointercancel', release);
  card.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') release(); });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', reset);
  quiet.addEventListener('change', reset);
  new MutationObserver(entered).observe(panel, {attributeFilter:['inert']});
  entered();
})();
