(() => {
  'use strict';
  const page = document.getElementById('model');
  const wall = page.querySelector('.model-wall');
  const stage = wall.querySelector('.wall-stage');
  const plane = wall.querySelector('.wall-plane');
  const viewer = wall.querySelector('.wall-focus');
  const frame = wall.querySelector('.wall-frame');
  const photo = wall.querySelector('.wall-photo');
  const close = wall.querySelector('.wall-close');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const base = 'assets/model/';
  const names = [
    '', '小熊造型', '人物拓扑', '建筑楼梯细节', '中式屋顶建模', '茶具建模', '桌椅与布光',
    '玻璃杯材质', '频道包装小动画', '厨房场景渲染', '机甲建模', '茶酷派', '破墙而出',
    '道具建模', '小赛道赛车', '悬浮建筑'
  ];
  const order = [4, 11, 2, 12, 6, 14, 1, 8, 15, 7, 5, 13, 9, 3, 10];
  const players = new Map();
  for (const film of wall.querySelectorAll('[data-clip]')) {
    const show = bindVideoPair(film, document.getElementById('bridge-controls'), reduce);
    const video = film.querySelector('video');
    video.addEventListener('click', event => {
      if (document.fullscreenElement) return;
      event.stopImmediatePropagation();
      collapse();
    }, true);
    players.set(+film.dataset.clip, {film, show});
  }

  let picked = null, motion = null, runs = [], size = '', keyIndex = 0;
  const active = () => !page.hidden && !page.inert && !document.hidden;
  function sync() {
    if (page.inert && picked) reset(false);
    const run = active() && !picked && !stage.matches(':focus-visible');
    for (const animation of runs) run ? animation.play() : animation.pause();
  }

  function tile(id) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wall-tile';
    button.dataset.id = id;
    if ([1,10,15].includes(id)) button.classList.add('tall');
    if (players.has(id)) button.classList.add('clip');
    button.setAttribute('aria-label', (players.has(id) ? '播放' : '放大') + names[id]);
    if (!reduce.matches) button.tabIndex = -1;
    const img = new Image();
    img.alt = '';
    img.draggable = false;
    img.src = base + 'thumb-' + id + '.jpg';
    button.append(img);
    return button;
  }

  function layout() {
    const w = wall.clientWidth, h = wall.clientHeight;
    if (!w || !h) return;
    const key = [w,h,reduce.matches].join('/');
    if (size === key) return;
    size = key;
    runs.forEach(a => a.cancel());
    runs = [];
    plane.replaceChildren();
    const columns = w < 510 && w < h ? 2 : w/h < .94 || w < 600 ? 3 : w/h < 1.32 || w < 820 ? 4 : 5;
    wall.style.setProperty('--columns', columns);
    stage.tabIndex = reduce.matches ? -1 : 0;
    stage.toggleAttribute('data-scrollable', reduce.matches);
    stage.setAttribute('role', 'group');
    stage.setAttribute('aria-label', '三维作品墙，回车键查看，左右方向键换作品，退出键返回');
    if (reduce.matches) {
      plane.append(...order.map(tile));
    } else {
      const gap = parseFloat(getComputedStyle(plane).columnGap);
      const width = (w * (columns === 2 ? 1.01 : 1.09) - gap * (columns-1)) / columns;
      const scale = width / 200;
      wall.style.setProperty('--tile', width + 'px');
      wall.style.setProperty('--perspective', Math.max(h*1.55, 1200*scale) + 'px');
      wall.style.setProperty('--depth', -120*scale + 'px');
      wall.style.setProperty('--lift', 64*scale + 'px');
      // Keep the coloured renders interleaved with wireframes at each breakpoint.
      const lanes = columns === 5 ? [[3,14,5],[4,1,11],[2,8,6],[12,15,7],[10,9,13]]
        : columns === 4 ? [[4,14,5,1],[2,9,13,7],[11,15,3,12],[10,8,6]]
        : Array.from({length:columns}, (_,c) => order.filter((_,i) => i%columns === c));
      lanes.forEach((ids,i) => {
        const lane = document.createElement('div');
        lane.className = 'wall-lane';
        const strip = document.createElement('div');
        strip.className = 'wall-strip';
        strip.append(...ids.map(tile));
        lane.append(strip);
        plane.append(lane);
      });
      // Translate by one exact strip. Copies above and below cover the perspective edges.
      const heights = [...plane.children].map(l => parseFloat(getComputedStyle(l.firstChild).height));
      [...plane.children].forEach((lane,i) => {
        const cycle = heights[i];
        const reach = Math.ceil(h / cycle) + 1;
        const original = lane.firstChild;
        for (let n=0; n<2*reach; n++) {
          const copy = original.cloneNode(true);
          copy.setAttribute('aria-hidden','true');
          lane.append(copy);
        }
        const velocity = 42 * Math.min(1.35,scale) * [1,.74,1.16,.87,1.28][i];
        const duration = cycle / velocity * 1000;
        const at = n => 'translate3d(0,' + (-cycle*n) + 'px,0)';
        const drift = lane.animate([{transform:at(reach-1)}, {transform:at(reach)}],
          {duration, iterations:Infinity, direction:i%2 ? 'reverse':'normal', easing:'linear'});
        drift.currentTime = duration * [.61,.42,.64,.56,.72][i];
        runs.push(drift);
      });
    }
    if (picked) {
      picked.target = nearest(picked.id);
      fit();
    }
    sync();
  }
  function nearest(id) {
    const bounds = wall.getBoundingClientRect();
    const center = bounds.top + bounds.height/2;
    const distance = el => {
      const r = el.getBoundingClientRect();
      return Math.abs(r.top + r.height/2 - center);
    };
    return [...plane.querySelectorAll('[data-id="'+id+'"]')].sort((a,b)=>distance(a)-distance(b))[0];
  }
  function fit() {
    const w = wall.clientWidth;
    const bottom = parseFloat(getComputedStyle(viewer).paddingBottom);
    const bar = picked.player ? parseFloat(getComputedStyle(picked.player.film.querySelector('.film-controls')).height) : 0;
    const h = wall.clientHeight - bottom;
    const narrow = w < 600;
    const width = Math.min(w * (narrow ? .91 : .72), (h * (narrow ? .88 : .79) - bar) * picked.ratio);
    frame.style.width = width + 'px';
    frame.style.height = width / picked.ratio + bar + 'px';
  }
  function fly(back) {
    const a = picked.target.getBoundingClientRect();
    motion?.cancel();
    const b = frame.getBoundingClientRect();
    const dx = a.x + a.width/2 - b.x - b.width/2;
    const dy = a.y + a.height/2 - b.y - b.height/2;
    const small = 'translate('+dx+'px,'+dy+'px) scale('+a.width/b.width+','+a.height/b.height+')';
    motion = frame.animate([
      {transform:small, opacity:.45}, {transform:'none', opacity:1}
    ], {duration:reduce.matches ? 0 : back ? 300 : 420, direction:back?'reverse':'normal',
        easing:back?'cubic-bezier(.55,0,.7,.4)':'cubic-bezier(.2,.75,.22,1)'});
    if (back) motion.onfinish = () => reset(true);
  }
  function expand(target, keyboard = false) {
    if (picked || !active()) return;
    const id = +target.dataset.id;
    const player = players.get(id);
    const img = target.firstChild;
    keyIndex = order.indexOf(id);
    picked = {id, target, player, keyboard, ratio:player ? 16/9 : img.naturalWidth/img.naturalHeight || 1.5};
    sync();
    stage.inert = true;
    wall.classList.add('showing');
    viewer.hidden = false;
    if (player) {
      player.film.hidden = false;
      player.show(true);
    } else {
      photo.alt = names[id];
      photo.src = img.src;
      photo.hidden = false;
      const original = new Image();
      original.src = base + id + (id === 9 ? '.jpg' : '.png');
      original.decode().then(() => {
        if (picked?.id !== id) return;
        picked.ratio = original.naturalWidth / original.naturalHeight;
        fit();
        photo.src = original.src;
      }).catch(() => {}); // The preview remains available while offline or on a failed decode.
    }
    fit();
    fly(false);
    close.focus({preventScroll:true});
  }
  function collapse() {
    if (!picked || picked.closing) return;
    picked.closing = true;
    picked.player?.show(false);
    wall.classList.remove('showing');
    fly(true);
  }
  function reset(restore) {
    const {player,target,keyboard} = picked;
    motion?.cancel();
    motion = null;
    if (player) {
      player.show(false);
      player.film.hidden = true;
    }
    photo.hidden = viewer.hidden = true;
    photo.removeAttribute('src');
    stage.inert = false;
    wall.classList.remove('showing');
    picked = null;
    if (restore && (keyboard || reduce.matches)) (reduce.matches ? target : stage).focus({preventScroll:true});
    sync();
  }
  stage.addEventListener('click', e => {
    const el = e.target.closest('.wall-tile');
    if (el) expand(el, !e.detail);
  });
  viewer.addEventListener('click', e => {
    if (!e.target.closest('.film-controls') && !document.fullscreenElement) collapse();
  });
  stage.addEventListener('focus',sync);
  stage.addEventListener('blur',sync);
  document.addEventListener('keydown', e => {
    if (!active() || document.fullscreenElement || e.defaultPrevented) return;
    if (e.key === 'Escape' && picked) return collapse();
    if (e.target === stage && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      expand(nearest(order[keyIndex]), true);
    } else if (e.target === close && picked && !picked.closing && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      reset(false);
      keyIndex = (keyIndex + (e.key === 'ArrowRight' ? 1 : -1) + order.length) % order.length;
      expand(nearest(order[keyIndex]), true);
    }
  });
  stage.addEventListener('pointermove', e => {
    if (reduce.matches || e.pointerType==='touch' || picked) return;
    const bounds = stage.getBoundingClientRect();
    plane.style.setProperty('--pitch', 16 - 6*((e.clientY-bounds.top)/bounds.height-.5)+'deg');
    plane.style.setProperty('--yaw', -14 + 8*((e.clientX-bounds.left)/bounds.width-.5)+'deg');
  });
  stage.addEventListener('pointerleave', () => {
    plane.style.removeProperty('--pitch');
    plane.style.removeProperty('--yaw');
  });
  new ResizeObserver(layout).observe(wall);
  new MutationObserver(sync).observe(page, {attributes:true, attributeFilter:['hidden','inert']});
  document.addEventListener('visibilitychange',sync);
  reduce.addEventListener('change',layout);
  layout();
})();
