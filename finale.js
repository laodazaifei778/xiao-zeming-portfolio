(() => {
  'use strict';
  const page = document.getElementById('finale');
  const sky = page.querySelector('.finale-sky');
  const ink = page.querySelector('.finale-ink');
  const copy = page.querySelector('.finale-copy');
  const address = page.querySelector('.finale-contact a span');
  const status = page.querySelector('.finale-status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  async function copyValue(value) {
    try {
      await navigator.clipboard.writeText(value.textContent);
      return true;
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(value);
      selection.removeAllRanges();
      selection.addRange(range);
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      if (ok) selection.removeAllRanges();
      return ok;
    }
  }

  function bindCopy(button, value, label, name) {
    const original = label.textContent;
    let notice;
    button.addEventListener('click', async () => {
      const ok = await copyValue(value);
      clearTimeout(notice);
      button.classList.toggle('done', ok);
      label.textContent = ok ? name + '已复制' : '请手动复制' + name;
      notice = setTimeout(() => {
        button.classList.remove('done');
        label.textContent = original;
      }, 2000);
    });
  }
  bindCopy(copy, address, status, '邮箱');
  for (const button of page.querySelectorAll('.finale-number')) {
    const label = button.querySelector('[role="status"]');
    bindCopy(button, button.querySelector('.finale-value'), label, label.textContent);
  }

  // Original pen paths. Each cubic ends with a pressure (stroke width).
  // Keep the hairlines separate from the heavy strokes at the turns.
  const strokes = [
    // T
    [[104,112,1],[27,140,8,93,81,67,4],[145,44,242,52,318,29,10],[343,21,350,14,335,15,1]],
    [[220,47,2.3],[183,81,138,160,125,198,14],[112,236,108,232,157,188,2],[181,166,197,149,219,132,2]],
    // h
    [[195,155,2],[244,122,317,34,285,42,3],[266,47,234,96,213,135,12],[199,161,188,183,181,198,10]],
    [[181,198,2.5],[202,168,256,112,251,140,6],[248,153,219,190,233,193,10],[247,197,270,167,282,153,2.4]],
    // a
    [[335,142,2],[336,114,302,124,277,155,10],[253,185,268,206,301,169,4],[317,152,332,125,337,126,3]],
    [[336,127,9],[324,146,303,181,315,186,11],[325,190,351,157,368,139,2]],
    // n
    [[368,139,2],[374,132,380,123,379,129,6],[376,140,352,175,350,184,10]],
    [[350,184,2],[371,155,417,106,417,133,5],[417,146,390,177,402,182,10],[415,187,440,156,455,138,2.4]],
    // k
    [[444,151,2],[478,123,548,21,522,31,3],[505,37,473,93,455,126,11],[446,143,430,172,427,182,10]],
    [[430,175,2],[452,140,496,101,497,128,6],[498,144,462,156,449,151,2.5],[475,150,470,187,492,190,11],[520,194,557,158,577,136,1.4]],
    // Y
    [[557,105,1],[580,65,657,3,652,49,5],[650,77,583,160,620,162,13],[654,164,727,57,742,34,2.8]],
    [[742,34,7],[721,77,666,190,624,230,14],[584,269,535,254,596,209,2.8],[642,175,704,167,755,126,1.2]],
    // o
    [[793,121,1.6],[777,104,743,131,733,157,13],[721,192,768,171,787,139,3],[807,104,777,104,775,121,4],[773,143,810,141,841,116,2.2]],
    // u
    [[840,116,7],[827,133,799,178,823,172,10],[842,167,879,121,884,112,2]],
    [[884,112,9],[869,135,851,165,865,169,10],[889,177,974,93,1013,101,1]],
    // Last, a single sweeping flourish beneath both words.
    [[255,238,1],[387,195,697,242,894,193,4.6],[933,183,973,167,968,156,1]]
  ];

  function trace() {
    const lines = [];
    let length = 0;
    for (const [start, ...segments] of strokes) {
      let [x,y,w] = start;
      for (const [a,b,c,d,u,v,end] of segments) {
        const count = Math.ceil((Math.hypot(x-a,y-b) + Math.hypot(a-c,b-d) + Math.hypot(c-u,d-v))/2);
        let lastX=x, lastY=y;
        for (let i=1;i<=count;i++) {
          const t=i/count, s=1-t;
          const px=s*s*s*x + 3*s*s*t*a + 3*s*t*t*c + t*t*t*u;
          const py=s*s*s*y + 3*s*s*t*b + 3*s*t*t*d + t*t*t*v;
          length += Math.hypot(px-lastX,py-lastY);
          lines.push([lastX,lastY,px,py,w+(end-w)*t*t*(3-2*t),length]);
          lastX=px;lastY=py;
        }
        x=u;y=v;w=end;
      }
    }
    return {lines,length};
  }

  const pen = ink.getContext('2d');
  const air = sky.getContext('2d');
  let lettering, minStroke, cursor=0, width, height, frame=0, startTime=0, lastPaint=0;
  let mouseX=0,mouseY=0,driftX=0,driftY=0;
  const sparkle = (ctx,x,y,size) => {
    ctx.beginPath();
    ctx.moveTo(x-size,y);
    for (const [a,b] of [[0,-1],[1,0],[0,1],[-1,0]]) ctx.quadraticCurveTo(x,y,x+a*size,y+b*size*1.24);
    ctx.fill();
  };

  function write(fraction) {
    if (cursor === lettering.lines.length) return;
    const limit = fraction * lettering.length;
    let dot;
    while (cursor < lettering.lines.length && lettering.lines[cursor][5] <= limit) {
      const [x,y,u,v,w] = dot = lettering.lines[cursor++];
      pen.beginPath();pen.moveTo(x,y);pen.lineTo(u,v);
      pen.lineWidth = Math.max(w,minStroke);pen.stroke();
    }
    if (dot && fraction < 1) {
      const rect=ink.getBoundingClientRect();
      const tx = rect.left + dot[2]*rect.width/1040, ty = rect.top + dot[3]*rect.height/275;
      air.fillStyle='#fff';
      air.shadowColor='#bc9cff';air.shadowBlur=16;
      sparkle(air,tx,ty,7);
      air.shadowBlur=0;
    }
  }

  // Light drifting through the glass. Draw only while the last page is visible.
  const stars=Array.from({length:85},()=>({
    x:Math.random(), y:Math.random()*.79, size:.32+Math.random()*.96,
    phase:Math.random()*6.28, speed:.3+Math.random()
  }));
  const glass=[
    [.165,.34,.033,-.58], [.244,.51,.014,.62], [.78,.23,.024,-.82],
    [.89,.43,.044,1.03], [.068,.26,.011,-.32], [.73,.57,.012,-.6]
  ];
  function shard(x,y,size,angle,phase) {
    air.save();air.translate(x,y);air.rotate(angle);
    air.scale(size,size*(.85+.14*Math.cos(phase)));
    const vertices=[[-.68,-.02],[-.035,-.19],[.52,-.1],[.22,.115],[-.19,.22],[-.09,0]];
    const t=(Math.sin(phase)+1)/2;
    const shades=['#eae1ff','#6863aa','#e1bffa','#aca6ff','#5a4c9b'];
    air.lineWidth=.65/size;
    for(let j=0;j<5;j++) {
      air.beginPath();air.moveTo(...vertices[j]);
      air.lineTo(...vertices[(j+1)%5]);air.lineTo(...vertices[5]);air.closePath();
      air.fillStyle=shades[j];
      air.globalAlpha=.09+.39*Math.pow(Math.cos(phase+j),4);
      air.fill();air.globalAlpha=.22;
      air.strokeStyle='#decaff';air.stroke();
    }
    air.beginPath();air.moveTo(...vertices[0]);air.lineTo(...vertices[1]);air.lineTo(...vertices[2]);
    air.globalAlpha=.22+.65*t;air.strokeStyle='#fffaff';air.lineWidth=.95/size;air.stroke();
    air.restore();
  }
  function atmosphere(time) {
    air.clearRect(0,0,width,height);
    driftX+=(mouseX-driftX)*.075;driftY+=(mouseY-driftY)*.075;
    const unit=Math.min(width,height);
    const portrait=width<=height;
    for(const p of stars) {
      const angle = p.phase+time*p.speed;
      const x=p.x*width+Math.sin(angle*.32)*10+driftX*6;
      const y=p.y*height+Math.cos(angle*.24)*14+driftY*4;
      air.globalAlpha=(.47+.42*Math.sin(angle))*(Math.abs(p.x-.5) < .3 ? .36 : .94);
      air.fillStyle='#dedaff';
      if (p.size>1.19) sparkle(air,x,y,p.size*2.45);
      else {air.beginPath();air.arc(x,y,p.size*.78,0,Math.PI*2);air.fill()}
    }
    air.globalAlpha=1;
    glass.forEach(([x,y,s,angle],i)=>{
      const phase=i*2.1+time*(.36+i*.024);
      const px=portrait?[.1,.21,.82,.92,.07,.77][i]:x;
      const py=portrait?[.2,.63,.24,.65,.5,.585][i]:y;
      shard(px*width+Math.sin(phase*.5)*unit*.01+driftX*s*530,py*height+Math.cos(phase)*unit*.012+driftY*s*370,
        Math.max(8,s*unit*1.33),angle+.24*Math.sin(phase*.55),phase);
    });
  }
  function draw(now) {
    if (!lastPaint || now-lastPaint >= (cursor<lettering.lines.length ? 14 : 32)) {
      const t=(now-startTime)/1000;
      atmosphere(t);
      write(reduced.matches ? 1 : Math.min(1,Math.max(0,(t-.24)/1.62)));
      lastPaint=now;
    }
    if (!reduced.matches) frame=requestAnimationFrame(draw);
  }
  function size() {
    const ratio=Math.min(window.devicePixelRatio||1,2);
    width=page.clientWidth;height=page.clientHeight;
    sky.width=Math.round(width*ratio);sky.height=Math.round(height*ratio);
    air.setTransform(ratio,0,0,ratio,0,0);
    ink.width=Math.max(1040,Math.round(ink.clientWidth*ratio*1.45));
    ink.height=Math.round(ink.width*275/1040);
    pen.setTransform(ink.width/1040,0,0,ink.height/275,0,0);
    minStroke=Math.min(3.1,990/ink.clientWidth);
    const gradient=pen.createLinearGradient(0,30,20,268);
    gradient.addColorStop(0,'#efe7ff');gradient.addColorStop(.42,'#fff');
    gradient.addColorStop(.77,'#decaff');gradient.addColorStop(1,'#ad86ff');
    pen.strokeStyle=gradient;pen.lineCap='round';
    ink.parentElement.classList.add('is-drawn');
    cursor=0;lastPaint=0;
  }

  const visible = () => !page.hidden && !page.inert && !document.hidden;
  function sync() {
    cancelAnimationFrame(frame);
    if (!visible()) return;
    lettering ||= trace();
    size();
    startTime=performance.now()+(page.classList.contains('entering')?300:0);
    draw(startTime);
  }
  new MutationObserver(sync).observe(page,{attributes:true,attributeFilter:['inert','hidden']});
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',()=>{
    if (!visible()) return;
    size();
    if (reduced.matches) draw(startTime);
  });
  page.addEventListener('pointermove',event=>{
    if (event.pointerType!=='mouse' || reduced.matches) return;
    mouseX=event.clientX/width-.5;mouseY=event.clientY/height-.5;
  },{passive:true});
  page.addEventListener('pointerleave',()=>{mouseX=mouseY=0;});
})();
