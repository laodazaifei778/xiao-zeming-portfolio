(() => {
  'use strict';
  const page = document.getElementById('editing');
  const video = page.querySelector('.edit-backdrop');
  const tabs = [...page.querySelectorAll('[role=tab]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const readout = page.querySelector('.edit-readout');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const play = page.querySelector('.edit-play');
  const time = page.querySelector('.edit-tc');
  const ruler = page.querySelector('.edit-ruler');
  const head = page.querySelector('.edit-head');
  const range = page.querySelector('.edit-strip input');
  const fps = 25;
  const two = n => String(n).padStart(2,'0');
  const clock = seconds => two(Math.floor(seconds/60)) + ':' + two(Math.floor(seconds)%60);
  const active = () => !document.hidden && !page.hidden && !page.inert;
  let selected = 0;

  function readerProgress() {
    const panel = panels[selected];
    const visible = panel.clientHeight;
    const total = panel.scrollHeight;
    const overflow = total > visible + 1;
    readout.classList.toggle('overflow', overflow);
    if (overflow) {
      readout.style.setProperty('--visible', (100*visible/total)+'%');
      readout.style.setProperty('--offset', (100*panel.scrollTop/total)+'%');
    }
  }
  const observer = new ResizeObserver(readerProgress);
  panels.forEach(panel => {
    panel.addEventListener('scroll',readerProgress,{passive:true});
    observer.observe(panel);
  });

  function switchTab(index) {
    if (index === selected) return;
    tabs.forEach((tab,i) => {
      tab.setAttribute('aria-selected', i === index);
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].inert = i !== index;
    });
    selected = index;
    const panel = panels[index];
    panel.scrollTop = 0;
    readerProgress();
    if (!motion.matches) panel.animate(
      [{opacity:0, transform:'translateY(7px)'}, {opacity:1, transform:'none'}],
      {duration:270, easing:'cubic-bezier(.18,.75,.3,1)'}
    );
  }
  tabs.forEach((tab,i) => {
    tab.addEventListener('click', () => switchTab(i));
    tab.addEventListener('keydown', e => {
      const index = {ArrowLeft:(i+2)%3, ArrowRight:(i+1)%3, Home:0, End:2}[e.key];
      if (index === undefined) return;
      e.preventDefault();
      switchTab(index);
      tabs[index].focus({preventScroll:true});
    });
  });

  // Work in whole source frames so dragging, stepping and the visible clock agree.
  let wanted = !motion.matches;
  let dragging = false;
  let lastFrame = -1;
  let raf = 0;
  const limit = () => Number(range.max);
  const clamp = n => Math.max(0,Math.min(limit(),n));
  function draw(frame) {
    frame = clamp(frame);
    if (frame === lastFrame) return;
    lastFrame = frame;
    const seconds = Math.floor(frame/fps);
    const tc = '00:' + clock(seconds) + ':' + two(frame%fps);
    time.textContent = tc;
    range.value = frame;
    range.setAttribute('aria-valuetext', clock(seconds) + '，第 ' + frame%fps + ' 帧');
    head.style.left = (100*frame/limit()) + '%';
  }
  function tick() {
    raf = 0;
    if (!active() || dragging) return;
    draw(Math.floor(video.currentTime * fps + .0001));
    if (!video.paused) raf = requestAnimationFrame(tick);
  }
  function reflect() {
    const running = !video.paused;
    play.classList.toggle('running',running);
    play.title = running ? '暂停背景视频' : '播放背景视频';
    play.setAttribute('aria-label',play.title);
    cancelAnimationFrame(raf);
    raf = 0;
    if (running) tick();
  }
  function sync() {
    if (!active()) dragging = false;
    if (active() && video.preload === 'none') video.preload = 'metadata';
    if (!active() || dragging || !wanted) {
      video.pause();
      return;
    }
    if (video.paused) video.play().catch(() => reflect());
  }
  function seek(frame) {
    const target = clamp(frame);
    video.currentTime = target/fps;
    draw(target);
  }
  function markRuler() {
    const duration = Number.isFinite(video.duration) ? video.duration : (limit()+1)/fps;
    const marks = [];
    for (let i=0; i<=5; i++) {
      const mark = document.createElement('span');
      mark.textContent = clock(duration*i/5);
      marks.push(mark);
    }
    ruler.replaceChildren(...marks);
  }
  video.addEventListener('loadedmetadata', () => {
    range.max = Math.max(1,Math.round(video.duration*fps)-1);
    markRuler();
  });
  video.addEventListener('play',reflect);
  video.addEventListener('pause',reflect);
  video.addEventListener('seeked',() => {
    if (!dragging && !video.seeking && video.paused) draw(Math.round(video.currentTime*fps));
  });
  play.addEventListener('click', () => {
    wanted = video.paused;
    sync();
  });
  for (const button of page.querySelectorAll('[data-frame]')) {
    button.addEventListener('click', () => {
      wanted = false;
      sync();
      seek(lastFrame+Number(button.dataset.frame));
    });
  }
  range.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    dragging = true;
    video.pause();
    range.setPointerCapture(e.pointerId);
  });
  range.addEventListener('input', () => seek(Number(range.value)));
  function release() {
    if (!dragging) return;
    dragging = false;
    sync();
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture','blur']) range.addEventListener(event, release);
  range.addEventListener('keydown', e => {
    if (!['ArrowLeft','ArrowRight','Home','End','ArrowUp','ArrowDown'].includes(e.key)) return;
    wanted = false;
    sync();
  });

  new MutationObserver(sync).observe(page,{attributes:true, attributeFilter:['hidden','inert']});
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pageshow',sync);
  motion.addEventListener('change', () => {wanted = !motion.matches; sync();});
  markRuler();
  draw(0);
  sync();
})();
