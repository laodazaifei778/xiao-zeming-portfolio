(() => {
  'use strict';
  const page = document.getElementById('unity');
  const find = selector => page.querySelector(selector);
  const dialog = find('.ut-view');
  const video = find('.ut-film');
  const photo = find('.ut-photo');
  const still = photo.querySelector('img');
  const modes = [...dialog.querySelectorAll('[data-mode]')];
  const paging = find('.ut-paging');
  const captions = find('.ut-caption');
  const jumps = find('.ut-jumps');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const number = i => String(i).padStart(2, '0');

  // Times refer to the web edit. Each link starts at the arrival in that space.
  const scenes = [
    { start: 8.4, title: '博物馆' },
    { start: 73, title: '雨中庭院' },
    { start: 108.3, title: '盛唐夜景' }
  ];
  const cues = [
    [0, '忆往盛唐', '从一扇木门，到一湖灯火。沿着展馆、庭院与夜市的游览路线，体验步行、落座、观影和驾船带来的视角变化。'],
    [8.4, '推门入馆', '穿过月洞门，沿石径走到展馆。两扇木门次第打开，先映入眼帘的是正中的观音立像，接着才看见两侧的展品。'],
    [23.6, '筒车怎样提水', '走近筒车，打开「水车解说」。对照轮沿的一圈木桶，可以读懂水流怎样带动轮架，把低处的水送往高处。'],
    [33, '为漫游选一首曲子', '按数字键 0 打开播放器，从四首内置曲目里选一首。绿色标记当前曲目，拖动底部滑条，音量百分比也随之变化。'],
    [52.5, '沿着龙纹向上看', '抬头看朱红柱身上的白龙，再打开标牌读它的纹饰寓意。收起解说，视线仍停在刚才的展品上。'],
    [61, '循着路牌离开展馆', '从石狮、佛像和兵器架之间穿过，窗前的「下一场景」路牌将游览路线引向雨中的茶馆。'],
    [73, '走进雨中庭院', '庭院里落着雨，石板映着廊下的光。沿着屋檐走，能看见一组木桌椅，隔着天井正对另一侧的银幕。'],
    [88, '雨廊落座', '点击木椅，视线落到茶桌前。选择播放，《唐人宫乐图》在对面徐徐展开。画里的仕女也正围坐长案，桌沿、廊柱与雨丝仍在眼前。'],
    [98.5, '从画中回到廊下', '银幕旁的控件可以暂停或结束观影。起身后沿廊前行，再次跟随「下一场景」的指引，走向夜色里的码头。'],
    [108.3, '沿灯笼走向码头', '先从岸上看夜市。成串的红灯笼沿着码头排开，近处是停泊的楼船，远处是银河映衬下的塔楼。'],
    [122, '登舟夜游', '按 F1 上船，镜头切到小船后方。驾船离岸，按住鼠标右键环视，刚刚走过的街巷、灯船和高塔便一同映入眼帘。'],
    [156, '回到灯火之间', '再次按下 F1，回到步行时的第一人称视角。从湖面看去连成一片的灯火，又变成一盏盏悬在身旁的灯笼。'],
    [172, '游览结束', '从展馆里的一件器物，到一幅画，再到湖面上的整片夜景，三次停留也改变了观看的距离。按 Tab 可以选择继续游览或退出。']
  ];
  const album = [
    ['teahouse', '茶馆与天井', '在 3ds Max 中整理屋顶、廊柱与庭院的空间关系。廊道围合出一个露天的天井，玩家能在檐下沿着雨幕行走。'],
    ['seat', '从一把椅子看出去', '椅子的位置决定落座后的构图。视线要越过桌沿，避开近处的立柱，还要看清天井另一侧的银幕。'],
    ['textures', '瓦片、木纹与花叶', '屋瓦的重复纹理、桌面的木纹和叶片的轮廓各有不同。整理贴图时，把表面颜色、凹凸细节和叶片遮罩对应到各自的模型。'],
    ['library', '材质库', '在 Unity 的材质球预览里对照木作、砖石和瓦面的色泽。进入场景后，还要检查同一种材质在屋檐下和露天处的明暗差异。'],
    ['museum', '展品与视线', '木柱和格窗框出展厅中央的造像。玩家从入口走近，再向两侧探索佛像、兵器、筒车、龙柱和石狮。展品旁的标牌可以打开文字解说。'],
    ['painting', '把银幕放进庭院', '坐下后，玩家仍能看到廊柱和湿润的地面。画卷和字幕都出现在庭院里，银幕一侧提供播放、暂停和结束三个操作。'],
    ['dock', '码头与航线', '沿岸布置楼阁、灯笼和船只，用空气墙限定可游览的范围。站在岸上能辨认登船的位置，离岸后能回望整片建筑。'],
    ['lighting', '船上的灯光', '在 Unity 的场景视图中检查光源与船帆的相对位置。背后是明亮的银河，近处的桅杆、帆布和船舷需要分出层次。'],
    ['night', '从湖上看盛唐', '蓝紫色的银河衬着岸边的暖光。上船后视角从第一人称切到船后跟随，既能看清前进方向，也能转头望向灯船和楼阁。'],
    ['menu', '月下灯市', '主菜单用灯市的街道引导视线。书法标题留在夜空里，开始游戏、退出游戏和游戏说明三个入口排在左侧。'],
    ['guide-early', '说明页初稿', '初稿把项目设想写在半透明面板上。打开说明时，面板外还能看到街市与月色，左上角的返回入口通向主菜单。'],
    ['guide', '游览路线与操作', '新版说明依次介绍展馆、雨中庭院和盛唐夜景。进入场景后，用 W、A、S、D 移动，按 Shift 加速、空格跳跃，沿路牌前往下一处。'],
    ['music-early', '播放器初稿', '最初的播放器把内置歌曲和 MP3 导入入口分列两边，为曲目清单和文件选择留出各自的位置。'],
    ['music', '选曲与音量', '漫游时按数字键 0 打开播放器。左侧列出四首内置曲目，绿色标记当前选择。底部滑条同步显示音量百分比，右侧保留本地文件选择入口。']
  ];

  let inAlbum = false;
  let index = 0;
  let currentCue = null;
  let resume = 0;
  function describe(label, heading, text) {
    captions.querySelector('.kicker').textContent = label;
    captions.querySelector('h3').textContent = heading;
    captions.querySelector('.ut-detail').textContent = text;
    if (motion.matches) captions.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}], {duration:275});
  }
  function sync(seconds) {
    const cue = cues.findLast(([start]) => seconds >= start - .06);
    if (cue === currentCue) return;
    currentCue = cue;
    const current = scenes.findLastIndex(scene => seconds >= scene.start - .06);
    for (const [i, el] of [...jumps.children].entries()) {
      if (i === current) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    }
    const label = current < 0 ? 'Unity Development' : number(current + 1) + ' · ' + scenes[current].title;
    describe(label, cue[1], cue[2]);
  }
  function zoom(on) {
    photo.setAttribute('aria-expanded', String(on));
    photo.setAttribute('aria-label', on ? '缩小制作截图' : '放大制作截图');
  }
  const zoomed = () => photo.getAttribute('aria-expanded') === 'true';
  function showImage(i) {
    index = (i + album.length) % album.length;
    const [src, title, text] = album[index];
    still.alt = '忆往盛唐 · ' + title;
    still.src = 'assets/unity/' + src + '.png';
    find('.ut-meter').style.setProperty('--pos', (index + 1) * 100 / album.length + '%');
    describe('制作手记 ' + number(index + 1) + ' / ' + album.length, title, text);
    if (motion.matches) still.animate([{opacity:.3},{opacity:1}],{duration:280});
  }

  function display(albumMode, start = 0) {
    const switching = dialog.open;
    if (!switching) {
      index = 0;
      resume = 0;
    }
    if (switching && !inAlbum && albumMode) resume = video.currentTime;
    inAlbum = albumMode;
    modes[0].setAttribute('aria-pressed', String(!inAlbum));
    modes[1].setAttribute('aria-pressed', String(inAlbum));
    video.hidden = jumps.hidden = inAlbum;
    photo.hidden = paging.hidden = !inAlbum;
    if (!switching) dialog.showModal();
    dialog.scrollTop = 0;
    currentCue = null;
    if (inAlbum) {
      video.pause();
      showImage(index);
    } else {
      sync(start);
      video.currentTime = start;
      // Keep play in the original click handler for mobile browsers.
      video.play().catch(() => { /* Native controls remain available if playback was blocked. */ });
    }
  }
  find('.ut-watch').addEventListener('click', () => display(false));
  find('.ut-archive').addEventListener('click', () => display(true));
  scenes.forEach(({title, start}, i) => {
    const play = () => display(false, start);
    find('[data-scene="' + i + '"]').addEventListener('click', play);
    const button = document.createElement('button');
    button.type = 'button';
    const time = document.createElement('time');
    time.textContent = number(Math.floor(start / 60)) + ':' + number(Math.floor(start % 60));
    time.dateTime = 'PT' + start + 'S';
    button.append(title, time);
    button.addEventListener('click', play);
    jumps.append(button);
  });
  modes[0].addEventListener('click', () => { if (inAlbum) display(false, resume); });
  modes[1].addEventListener('click', () => { if (!inAlbum) display(true); });
  video.addEventListener('timeupdate', () => { if (!inAlbum && dialog.open) sync(video.currentTime); });
  paging.firstElementChild.addEventListener('click', () => showImage(index - 1));
  paging.lastElementChild.addEventListener('click', () => showImage(index + 1));
  // A quick tap after a swipe doesn't always produce a browser click.
  let handledTouch = -Infinity;
  photo.addEventListener('click', e => {
    if (e.detail && e.timeStamp - handledTouch < 500) return;
    zoom(!zoomed());
  });
  dialog.addEventListener('keydown', e => {
    if (!inAlbum || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      showImage(index + (e.key === 'ArrowLeft' ? -1 : 1));
    }
    if (zoomed() && e.key === 'Tab') e.preventDefault();
  });
  let finger;
  photo.addEventListener('touchstart', e => {
    finger = e.touches.length === 1 ? e.touches[0] : null;
  }, {passive:true});
  photo.addEventListener('touchcancel', () => { finger = null; });
  photo.addEventListener('touchend', e => {
    if (!finger || window.visualViewport?.scale > 1.01) return;
    const dx = e.changedTouches[0].clientX - finger.clientX;
    const dy = e.changedTouches[0].clientY - finger.clientY;
    finger = null;
    handledTouch = e.timeStamp;
    if (e.cancelable) e.preventDefault();
    if (Math.abs(dx) > 36 && Math.abs(dx) > 1.4 * Math.abs(dy)) {
      showImage(index + (dx < 0 ? 1 : -1));
    } else if (Math.hypot(dx, dy) < 10) {
      zoom(!zoomed());
    }
  }, {passive:false});
  dialog.addEventListener('cancel', e => {
    if (zoomed()) {
      e.preventDefault();
      zoom(false);
    } else video.pause();
  });
  function dismiss() {
    video.pause();
    zoom(false);
    dialog.close();
  }
  find('.ut-close').addEventListener('click', dismiss);
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dismiss();
  });
  new MutationObserver(() => {
    if ((page.hidden || page.inert) && dialog.open) dismiss();
  }).observe(page, {attributes:true, attributeFilter:['hidden','inert']});
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); });

  const lights = find('.ut-lights');
  for (let i = 0; i < 38; i++) {
    const spark = document.createElement('i');
    spark.style.left = 33 + Math.random() * 65 + '%';
    spark.style.top = 20 + Math.random() * 67 + '%';
    spark.style.setProperty('--time', 6 + Math.random() * 8 + 's');
    spark.style.setProperty('--delay', -Math.random() * 14 + 's');
    spark.style.setProperty('--size', 1 + Math.random() * 2 + 'px');
    lights.append(spark);
  }
})();
