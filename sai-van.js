'use strict';

// Each detail owns its players, so switching projects preserves both playheads.
window.bindProjectDemos = function bindProjectDemos(gallery, reduce) {
  const template = gallery.querySelector('#bridge-controls');
  const stories = new Map();
  gallery.querySelectorAll('[data-story]').forEach(article => {
    stories.set(article.dataset.story, bindVideoPair(article, template, reduce));
  });
  let current = null;
  return function showDemos(key) {
    const next = stories.get(key) || null;
    if (next === current) return;
    current?.(false);
    current = next;
    gallery.classList.toggle('is-bridge', !!current);
    current?.(true);
  };
};

function bindVideoPair(article, template, reduce) {
  const videos = [...article.querySelectorAll('video')];
  const preview = article.querySelector?.('.material-preview');
  const viewer = article.querySelector?.('.material-view');
  if (preview && viewer) {
    let playing = [];
    preview.addEventListener('click', () => {
      playing = videos.filter(video => !video.paused);
      playing.forEach(video => video.pause());
      viewer.showModal();
    });
    viewer.addEventListener('click', event => {
      if (event.target === viewer || event.target.tagName === 'IMG') viewer.close();
    });
    viewer.addEventListener('close', () => {
      if (visible && !document.hidden) playing.forEach(play);
      playing = [];
    });
  }
  let visible = false;
  const clock = n => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
  const play = video => video.play().catch(() => { /* Manual play is always available. */ });
  const players = videos.map(video => {
    const film = video.parentElement;
    const bar = template.content.firstElementChild.cloneNode(true);
    const button = key => bar.querySelector('[data-film="' + key + '"]');
    const toggle = button('play'), sound = button('sound'), full = button('full');
    const range = bar.querySelector('input');
    const time = bar.querySelector('.film-time');
    const name = video.getAttribute('aria-label');
    const start = Number(video.dataset.start);
    // The original recordings include setup. Start at the demo and keep the
    // entire timeline available for manual seeking.
    if (start > 0) {
      video.loop = false;
      video.addEventListener('loadedmetadata', () => {
        if (start < video.duration) video.currentTime = start;
      }, {once:true});
      video.addEventListener('ended', () => {
        if (!visible || document.hidden) return;
        video.currentTime = start;
        play(video);
      });
    }
    let scrubbing = false, resume = false, suspended = false;
    range.setAttribute('aria-label', name + '进度');
    range.disabled = true;
    film.append(bar);
    video.controls = false;
    video.muted = true;
    function paint(value = video.currentTime) {
      const length = Number.isFinite(video.duration) ? video.duration : 0;
      range.disabled = !length;
      range.max = length || 1;
      range.value = value;
      range.style.setProperty('--played', (length ? 100 * value / length : 0) + '%');
      time.textContent = clock(value) + ' / ' + clock(length);
      range.setAttribute('aria-valuetext', time.textContent);
    }
    function reflect() {
      film.classList.toggle('playing', !video.paused);
      film.classList.toggle('audible', !video.muted);
      toggle.setAttribute('aria-label', (video.paused ? '播放' : '暂停') + name);
      sound.setAttribute('aria-label', name + (video.muted ? '开启声音' : '静音'));
    }
    const switchPlay = () => video.paused ? play(video) : video.pause();
    toggle.addEventListener('click', switchPlay);
    video.addEventListener('click', switchPlay);
    for (const key of ['play','pause','volumechange']) video.addEventListener(key, reflect);
    for (const key of ['loadedmetadata','durationchange','timeupdate','seeked']) {
      video.addEventListener(key, () => { if (!scrubbing) paint(); });
    }
    video.addEventListener('error', () => {
      video.controls = true;
      bar.hidden = true;
    });
    sound.addEventListener('click', () => {
      if (video.muted) videos.forEach(v => { if (v !== video) v.muted = true; });
      video.muted = !video.muted;
    });
    full.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement === film) await document.exitFullscreen();
        else if (film.requestFullscreen) await film.requestFullscreen();
        else video.webkitEnterFullscreen?.();
      } catch { video.webkitEnterFullscreen?.(); }
    });
    if (!film.requestFullscreen && !video.webkitEnterFullscreen) full.hidden = true;
    document.addEventListener('fullscreenchange', () => {
      full.setAttribute('aria-label', (document.fullscreenElement === film ? '退出全屏' : '全屏查看') + name);
    });
    range.addEventListener('pointerdown', event => {
      if (range.disabled || event.button !== 0) return;
      scrubbing = true;
      resume = !video.paused;
      video.pause();
      range.setPointerCapture(event.pointerId);
    });
    range.addEventListener('input', () => {
      const target = Number(range.value);
      paint(target);
      video.currentTime = target;
    });
    function release() {
      if (!scrubbing) return;
      scrubbing = false;
      if (resume && visible && !document.hidden) play(video);
    }
    for (const key of ['pointerup','pointercancel','lostpointercapture','blur']) range.addEventListener(key, release);
    range.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + (event.key === 'ArrowRight' ? 5 : -5)));
      paint();
    });
    reflect();
    return {
      enter() {
        video.preload = 'metadata';
        if (!video.readyState) video.load();
        if (!reduce.matches && !document.hidden) play(video);
      },
      leave() {
        scrubbing = resume = suspended = false;
        video.pause();
        video.muted = true;
      },
      visibility() {
        if (document.hidden) {
          suspended = !video.paused;
          video.pause();
        } else if (suspended) {
          suspended = false;
          play(video);
        }
      }
    };
  });
  document.addEventListener('visibilitychange', () => {
    if (visible) players.forEach(p => p.visibility());
  });
  return function showPair(show) {
    if (visible === show) return;
    visible = show;
    article.inert = !show;
    if (!show && viewer?.open) viewer.close();
    if (show) article.scrollTop = 0;
    players.forEach(p => show ? p.enter() : p.leave());
  };
}
