(() => {
  "use strict";
  const nav = document.querySelector(".mast-nav");
  const sheets = [...document.querySelectorAll('[data-sheet]')];
  const stage = sheets[0];
  const controls = document.querySelector('.page-controls');
  const buttons = nav.querySelectorAll('[data-page]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const edges = document.querySelectorAll('.edge-blur');
  const live = controls.querySelector('[role="status"]');
  let current = 1;
  let active = null;
  let transition = null;
  const enabled = () => stage.dataset.phase === 'settled';

  function closeMenu() {
    if (!active) return;
    active.trigger.setAttribute("aria-expanded", "false");
    active.menu.classList.remove("is-open");
    active = null;
  }

  for (const trigger of nav.querySelectorAll(".nav-trigger")) {
    const menu = document.getElementById(trigger.getAttribute("aria-controls"));
    trigger.addEventListener("click", () => {
      const isOpen = active?.trigger === trigger;
      closeMenu();
      if (isOpen) return;
      active = { trigger, menu };
      trigger.setAttribute("aria-expanded", "true");
      menu.classList.add("is-open");
      menu.scrollTop = 0;
    });
  }

  // Exponentially stronger blur as a page crosses either edge of the screen.
  for (const edge of edges) {
    const count = matchMedia('(max-width: 699px)').matches ? 4 : 8;
    let previous = 0;
    for (let i = 0; i < count; i++) {
      const layer = document.createElement('i');
      const radius = 24 * (2 ** (4 * (i + 1) / count) - 1) / 15;
      layer.style.setProperty('--blur', Math.sqrt(radius ** 2 - previous ** 2).toFixed(2) + 'px');
      layer.style.setProperty('--start', i * 100 / count + '%');
      layer.style.setProperty('--end', (i + 1) * 100 / count + '%');
      edge.append(layer);
      previous = radius;
    }
  }

  function reflectPage(focus) {
    root.dataset.view = current;
    const sheet = sheets[current - 1];
    const title = sheet.querySelector('h2')?.textContent || sheet.getAttribute('aria-label');
    live.textContent = '第 ' + current + ' 页，共 ' + sheets.length + ' 页，' + title;
    controls.querySelector('b').textContent = String(current).padStart(2, '0');
    controls.style.setProperty('--progress', current / sheets.length);
    controls.querySelector('[data-step="-1"]').disabled = current === 1;
    controls.querySelector('[data-step="1"]').disabled = current === sheets.length;
    for (const button of buttons) {
      const onPage = Number(button.dataset.page) === current && !button.closest('h1');
      if (onPage && (!button.dataset.focus || button.dataset.focus === focus)) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    const category = nav.querySelector('#categories [aria-current="page"]');
    nav.querySelector('.trigger-label').textContent = category?.textContent || '作品分类';
    const profile = sheets[1];
    if (current === 2) profile.dataset.focus = focus;
    else delete profile.dataset.focus;
  }

  function turn(from, to, sign) {
    const incoming = sheets[to - 1], outgoing = sheets[from - 1];
    const effects = [];
    const travel = percent => 'translate3d(0,' + percent * sign + '%,0)';
    function play(element, frames, duration, delay = 0, easing = 'cubic-bezier(.65,0,.19,1)') {
      effects.push(element.animate(frames, { duration, delay, easing, fill: 'both' }));
    }
    incoming.hidden = false;
    incoming.classList.remove('parked');
    incoming.inert = false;
    outgoing.inert = true;
    incoming.classList.add('entering');
    root.classList.add('turning');

    function finish() {
      if (transition !== finish) return;
      transition = null;
      if (outgoing === stage) stage.classList.add('parked');
      else outgoing.hidden = true;
      incoming.classList.remove('entering');
      for (const animation of effects) animation.cancel();
      root.classList.remove('turning');
    }
    transition = finish;
    if (reduced.matches || !incoming.animate) return finish();

    play(outgoing, [
      { transform: travel(0), opacity: 1 },
      { transform: travel(-44) + ' scale(.965)', opacity: 0.28 }
    ], 800);
    play(incoming, [{ transform: travel(100) }, { transform: travel(0) }], 800);
    const parts = [...incoming.querySelectorAll('[data-rise]')].filter(el => el.hasChildNodes());
    parts.forEach((element, i) => {
      play(element, [
        { transform: 'translateY(' + sign * Math.min(100, innerHeight * 0.14) + 'px)', opacity: 0 },
        { transform: 'translateY(0)', opacity: 1 }
      ], 800, 145 + i * 80, 'cubic-bezier(.165,.84,.2,1)');
    });
    for (const edge of edges) {
      // An opacity on the wrapper would isolate its filters from the page behind it.
      const away = edge.classList.contains('upper') ? 'translateY(-102%)' : 'translateY(102%)';
      play(edge, [
        { transform: away }, { transform: 'translateY(0)', offset: .38 },
        { transform: 'translateY(0)', offset: .55 }, { transform: away }
      ], 880, 0, 'ease-in-out');
    }
    // Only the 800 ms page motion locks wheel input. Captions may finish
    // easing in while the next deliberate gesture starts.
    effects[1].onfinish = () => { finish.unlocked = true; };
    Promise.allSettled(effects.map(animation => animation.finished)).then(finish);
  }

  function go(page, focus = 'bio', direct = false) {
    if (!enabled() || !sheets[page - 1]) return false;
    if (page === current) {
      if (page === 2) reflectPage(focus);
      return false;
    }
    if (transition && !transition.unlocked && !direct) return false;
    transition?.();
    window.prepareCover?.(sheets[page - 1]);
    const before = current;
    current = page;
    reflectPage(focus);
    turn(before, page, Math.sign(page - before));
    return true;
  }

  const step = direction => go(current + direction);
  const home = controls.querySelector('.finale-home');
  const goHome = () => go(1, 'bio', true);
  home.addEventListener('click', goHome);
  // Some touch browsers drop the synthetic click directly after a page swipe.
  let homeTap;
  home.addEventListener('touchstart', event => {
    homeTap = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  home.addEventListener('touchcancel', () => { homeTap = null; });
  home.addEventListener('touchend', event => {
    const first = homeTap, last = event.changedTouches[0];
    homeTap = null;
    if (!first || !last || first.identifier !== last.identifier || event.touches.length) return;
    if (Math.hypot(first.clientX-last.clientX,first.clientY-last.clientY) > 10) return;
    if (event.cancelable) event.preventDefault();
    goHome();
  }, {passive:false});
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const returnTo = active?.menu.contains(button) ? active.trigger : null;
      closeMenu();
      returnTo?.focus({ preventScroll: true });
      go(Number(button.dataset.page), button.dataset.focus, true);
    });
  }
  for (const button of controls.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => step(Number(button.dataset.step)));
  }
  window.bindPageInput({ enabled, step, go, menuOpen: () => !!active });

  const watchOpening = new MutationObserver(reveal);
  function reveal() {
    if (!enabled()) return;
    watchOpening.disconnect();
    controls.hidden = false;
    const directPage = window.startAtProfile ? 2 : new Map([
      ['#interaction-gallery', 3], ['#unity', 4], ['#editing', 5], ['#model', 6], ['#grading', 7], ['#ai', 8], ['#finale', 9]
    ]).get(location.hash);
    if (directPage) {
      stage.inert = true;
      stage.classList.add('parked');
      current = directPage;
      sheets[current - 1].hidden = sheets[current - 1].inert = false;
      window.prepareCover?.(sheets[current - 1]);
    }
    reflectPage('bio');
  }
  watchOpening.observe(stage, { attributes: true, attributeFilter: ['data-phase'] });
  reveal();
  reduced.addEventListener('change', () => transition?.());

  function closeOutside(event) {
    if (!nav.contains(event.target)) closeMenu();
  }
  document.addEventListener("pointerdown", closeOutside);
  document.addEventListener("focusin", closeOutside);
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || !active) return;
    const { trigger } = active;
    closeMenu();
    trigger.focus({ preventScroll: true });
  });
  for (const width of [999, 699]) {
    matchMedia("(max-width: " + width + "px)").addEventListener("change", closeMenu);
  }
  window.addEventListener("pageshow", closeMenu);
})();
