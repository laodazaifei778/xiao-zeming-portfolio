// The camera uses the dimensions of the supplied artwork as its design plane.
// All cutouts sample a single texture and share one perspective projection.
globalThis.Tableau = (() => {
  "use strict";
  const W = 1672, H = 941, F = 2180;
  const motion = {
    statue: [0.84, 1.94],
    entry: 1.28, interval: 0.364, flight: 2.12, shorten: 0.075,
    badges: [4.99, 5.56], interfaces: 5.91, stagger: 0.215, develop: 0.53,
    sand: 7.70, wind: 2.65, light: [10.25, 11.61],
    yaw: 6, pitch: 1.45, damping: 9.6
  };
  const panes = [
    {name:"Unity", depth:214, period:8.3, launch:49, target:-201, spin:[24,-62,38],
      icon:[414,528,45,51,4],
      outline:[[317,612],[339,582],[382,530],[419,486],[485,475],[551,464],[633,452],[644,462],[663,459],[671,471],[659,512],[645,562],[566,585],[501,605],[416,628],[328,653]]},
    {name:"TouchDesigner", depth:111, period:10.7, launch:64, target:-150, spin:[-42,-43,20],
      icon:[422,248,46,45,22],
      outline:[[333,225],[365,194],[453,227],[537,263],[650,313],[724,467],[686,461],[650,452],[578,438],[506,420],[457,409],[420,344],[407,320],[390,292],[372,270]]},
    {name:"Cinema 4D", depth:48, period:9.1, launch:69, target:-75, spin:[46,52,34],
      icon:[851,198,46,46,23],
      outline:[[765,244],[797,193],[880,179],[1008,157],[1090,142],[1097,156],[1046,316],[1018,333],[950,312],[889,292],[858,280],[819,264]]},
    {name:"Premiere Pro", depth:144, period:8.9, launch:77, target:-28, spin:[-30,65,-29],
      icon:[1071,318,43,39,9],
      outline:[[951,453],[976,393],[998,342],[1061,306],[1179,276],[1238,262],[1299,250],[1307,260],[1277,345],[1257,401],[1086,450],[1055,448],[1000,445]]},
    {name:"After Effects", depth:236, period:11.4, launch:93, target:19, spin:[-61,32,-18],
      icon:[1065,476,43,38,8],
      outline:[[995,547],[1041,460],[1080,453],[1180,441],[1275,429],[1345,423],[1308,474],[1248,552],[1165,653],[1100,624],[1006,581]]},
    {name:"DaVinci Resolve", depth:315, period:9.8, launch:132, target:95, spin:[49,-45,32],
      icon:[722,629,55,52,8],
      outline:[[502,639],[648,601],[677,596],[737,601],[777,596],[836,602],[895,614],[958,628],[1064,660],[1090,718],[1022,737],[955,754],[798,791],[753,788],[835,770],[708,722],[610,685]]}
  ];
  // The long specular ridge across the suit belongs to a closer piece of glass.
  const ridge = [[503,639],[646,591],[757,558],[870,527],[963,503],[1030,489],[1024,496],[963,514],[875,536],[757,570],[646,605],[503,641]];
  const head = [[710,329],[729,300],[753,281],[778,270],[807,264],[842,270],[871,283],[886,300],[901,325],[899,359],[878,378],[869,391],[857,398],[853,413],[854,428],[861,433],[865,439],[871,439],[888,459],[949,489],[960,494],[969,503],[977,520],[981,550],[985,626],[668,626],[685,566],[688,549],[698,526],[710,513],[769,479],[785,461],[788,450],[792,446],[788,435],[777,425],[768,403],[756,389],[741,383],[722,369]];
  const echo = [[898,466],[938,444],[935,431],[917,409],[906,380],[916,352],[945,335],[979,342],[988,362],[1016,435],[1030,477],[1014,526],[997,553],[1004,601],[1031,619],[1051,663],[965,651],[881,585],[879,490]];
  const lowerReflection = [[662,597],[743,573],[874,539],[972,516],[996,535],[992,554],[1003,583],[1038,625],[1046,652],[956,625],[896,611],[786,594],[733,599],[677,594]];
  const extras = [
    [[237,72],[287,89],[326,155],[277,116]],
    [[275,267],[340,306],[293,291]],
    [[281,342],[369,386],[408,461],[317,402]],
    [[320,486],[373,463],[355,486]],
    [[244,569],[287,531],[317,524],[306,548]],
    [[425,649],[451,674],[456,697],[433,677]],
    [[521,802],[554,764],[627,735],[577,788]],
    [[529,693],[557,704],[571,719],[544,710]],
    [[591,185],[645,207],[664,248],[614,220]],
    [[618,244],[677,268],[695,297],[645,289]],
    [[879,117],[898,92],[931,71],[908,100]],
    [[926,151],[977,118],[1008,124],[965,145]],
    [[1160,120],[1198,135],[1221,154],[1178,144]],
    [[1210,235],[1238,215],[1277,199],[1251,221]],
    [[1112,262],[1141,235],[1178,211],[1150,249]],
    [[1328,400],[1355,365],[1387,349],[1357,387]],
    [[1288,627],[1318,592],[1360,565],[1337,598]],
    [[1110,681],[1147,682],[1173,700],[1140,695]],
    [[1123,732],[1156,747],[1194,798],[1144,776]]
  ];
  const corners = [
    [[1185,-130],[1812,-130],[1812,311],[1605,199],[1401,108],[1240,31]],
    [[-140,640],[165,786],[516,1071],[-140,1071]]
  ];
  const rad = Math.PI/180;
  const clamp = x => Math.max(0, Math.min(1, x));
  const lerp = (a,b,t) => a+(b-a)*t;
  function ease(t) { t = clamp(t); return t*t*(3-2*t); }
  const ramp = (a,b,t) => ease((t-a)/(b-a));

  function layer(w,h) {
    const c = document.createElement("canvas");
    c.width=w; c.height=h;
    return c;
  }
  function box(points) {
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const x=Math.min(...xs), y=Math.min(...ys);
    return { x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y };
  }
  function path(points, x=0, y=0) {
    const p = new Path2D();
    points.forEach(([u,v])=>p.lineTo(u-x,v-y));
    p.closePath();
    return p;
  }
  function element(parent, className) {
    const n = document.createElement("div");
    n.className = className;
    parent.append(n);
    return n;
  }
  function crop(art,b,outline) {
    const c=layer(b.w,b.h), ctx=c.getContext("2d");
    if (outline) ctx.clip(path(outline,b.x,b.y));
    ctx.drawImage(art,-b.x,-b.y);
    return c;
  }
  function plane(parent, b, rank, extra="") {
    const n=element(parent,"plane "+extra);
    n.style.width=b.w+"px";
    n.style.height=b.h+"px";
    n.style.zIndex=rank;
    return {n,b,cx:b.x+b.w/2,cy:b.y+b.h/2};
  }
  // Pre-compensate for depth so the resting camera precisely registers the
  // source pixels. Yaw then changes both position and perspective at that depth.
  function place(item,rig,z,dx=0,dy=0,rx=0,ry=0,rz=0,size=1) {
    const k=1-z/F;
    item.n.style.transform=rig+" translate3d("+((item.cx-W/2+dx)*k)+"px,"+
      ((item.cy-H/2+dy)*k)+"px,"+z+"px) rotateZ("+rz+"deg) rotateY("+ry+
      "deg) rotateX("+rx+"deg) scale3d("+k*size+","+k*size+","+k*size+
      ") translate(-50%,-50%)";
  }
  const frontView = "perspective("+F+"px)";
  function portrait(art) {
    const b=box(head);
    const c=crop(art,b,head), ctx=c.getContext("2d");
    // Continue the shaded lapels beneath the foreground glass. Sample toward
    // the collar so the underlying suit never contains the bright moving ridge.
    const raw=ctx.getImageData(0,0,b.w,b.h), a=raw.data, source=a.slice();
    for (let j=0; j<b.h; j++) {
      const y=j+b.y;
      for (let i=0; i<b.w; i++) {
        const x=b.x+i, p=(i+j*b.w)*4;
        if(!a[p+3]) continue;
        if (y<387) {
          // Preserve the fine backlit flyaways without a dark polygon around them.
          const radius=Math.hypot((x-808)/85,(y-340)/66);
          if(radius>0.82) {
            const warm=clamp((a[p]-a[p+2]+4)/28);
            const bright=clamp((a[p]-69)/62);
            a[p+3]*=lerp(1,Math.max(warm,bright),ramp(0.82,1.05,radius));
          }
        }
        if(y>486) {
          const seam=558-0.282*(x-757)+0.000106*(x-757)**2;
          if(y>seam-5){
            const step=y-seam+5;
            const sy=Math.floor(seam-6-Math.min(11,step*0.18));
            const sx=Math.round(x-(x-804)*0.00255*(y-sy));
            const q=((sy-b.y)*b.w+sx-b.x)*4;
            const blend=ramp(0,4,step);
            for(let k=0;k<3;k++) {
              const value=source[q+3]?source[q+k]:26+k*3;
              a[p+k]=lerp(a[p+k],lerp(value,15+k*2,0.68*ramp(0,51,step)),blend);
            }
          }
          const hem=seam+24+14*Math.sin((x-688)/280*Math.PI);
          a[p+3]*=1-ramp(hem-7,hem,y);
        }
      }
    }
    ctx.putImageData(raw,0,0);
    return {b,c};
  }

  function background(art) {
    // Keep the original shaft, dust and stray glints. The moving cutouts get
    // soft openings so changing the viewpoint never reveals a second copy.
    const sky=layer(W,H), ctx=sky.getContext("2d");
    ctx.drawImage(art,0,0);
    const mask=layer(W,H), m=mask.getContext("2d");
    m.lineJoin="round";
    for(const shape of [head,echo,ridge,...panes.map(s=>s.outline),...extras,...corners]) {
      const p=path(shape);
      m.lineWidth=shape===head?21:corners.includes(shape)?35:9;
      m.fill(p); m.stroke(p);
    }
    ctx.globalCompositeOperation="destination-out";
    ctx.drawImage(mask,0,0);
    // Interpolate missing illumination from the intact neighbourhood in
    // premultiplied alpha. A flat dark fill would leave silhouettes in the beam.
    const soft=layer(W/4,H/4|0);
    const s=soft.getContext("2d");
    s.filter="blur(6px)";
    s.drawImage(sky,0,0,soft.width,soft.height);
    const field=s.getImageData(0,0,soft.width,soft.height);
    for(let k=3;k<field.data.length;k+=4) {
      field.data[k]=255*ramp(3,69,field.data[k]);
    }
    s.putImageData(field,0,0);
    ctx.filter="blur(12px)";
    ctx.drawImage(mask,0,0);
    ctx.filter="none";
    ctx.globalCompositeOperation="destination-over";
    ctx.drawImage(soft,0,0,W,H);
    const glow=ctx.createRadialGradient(784,485,4,796,460,358);
    glow.addColorStop(0,"#ffe6d7");
    glow.addColorStop(0.19,"#736661");
    glow.addColorStop(0.46,"#282226");
    glow.addColorStop(0.8,"#07060b");
    glow.addColorStop(1,"#020105");
    ctx.fillStyle=glow; ctx.fillRect(0,0,W,H);
    return sky;
  }
  function glassFace(art,s,b) {
    const c=layer(b.w,b.h),g=c.getContext("2d"), p=path(s.outline,b.x,b.y);
    g.clip(p);
    const grad=g.createLinearGradient(0,b.h,b.w*0.44,-b.h*0.24);
    for (const [at,color] of [[0,"#c5cee84d"],[0.17,"#2e34403a"],[0.41,"#32333f5f"],
      [0.56,"#b0adba3b"],[0.62,"#ddd1d257"],[0.66,"#ebddda28"],[0.76,"#5a657e18"],[1,"#11141c91"]]) {
      grad.addColorStop(at,color);
    }
    g.fillStyle=grad;g.fillRect(0,0,b.w,b.h);
    // Thin, asymmetric internal facets pick up the light even when the pane is blank.
    const pts=s.outline.map(([x,y])=>[x-b.x,y-b.y]);
    pts.forEach(([x,y],i)=>{
      const [u,v]=pts[(i+1)%pts.length];
      const f=0.06+0.13*(0.5+0.5*Math.sin(i*12.3));
      g.fillStyle=i%3?"#edf0ff19":"#070b1945";
      g.fill(path([[x,y],[u,v],[lerp(u,b.w/2,f),lerp(v,b.h/2,f)]]));
    });
    const edge=layer(b.w,b.h), e=edge.getContext("2d");
    e.strokeStyle="#fff"; e.lineJoin="round"; e.lineWidth=17; e.stroke(p);
    e.globalCompositeOperation="source-in";
    e.drawImage(art,-b.x,-b.y);
    g.drawImage(edge,0,0);
    g.lineWidth=1.5; g.strokeStyle="#ebf4ff9e"; g.stroke(p);
    return c;
  }
  function panel(parent, art, s, order) {
    const b=box(s.outline);
    const item=plane(parent,b,order===2?12:30+order,"facet");
    const {n}=item;
    n.dataset.software=s.name;
    // Each thin side wall joins a pair of points on the front and back planes.
    const local=s.outline.map(([x,y])=>[x-b.x,y-b.y]);
    const back=glassFace(art,s,b);
    back.style.transform="translateZ(-11px)";
    back.style.opacity="0.38";
    n.append(back);
    const sides=element(n,"sides");
    sides.style.transformStyle="preserve-3d";
    local.forEach(([x,y],i)=>{
      const [u,v]=local[(i+1)%local.length], dx=u-x,dy=v-y;
      const side=element(sides,"bevel");
      side.style.cssText="position:absolute;width:"+Math.hypot(dx,dy)+"px;height:11px;left:"+x+"px;top:"+y+
        "px;transform:translateZ(-11px) rotateZ("+Math.atan2(dy,dx)+"rad) rotateX(90deg)";
    });
    const face=element(n,"face");
    face.style.clipPath="polygon("+local.map(([x,y])=>x+"px "+y+"px").join(",")+")";
    const front=glassFace(art,s,b);
    face.append(front);
    const display=crop(art,b);
    let reflection;
    if(order===5) {
      // The reflected red hair on the bottom pane must not precede the reveal.
      const a=display.getContext("2d");
      reflection=crop(art,b,[[603,600],[688,595],[684,734],[589,691]]);
      a.save();
      a.clip(path([[603,600],[688,595],[684,734],[589,691]],b.x,b.y));
      a.drawImage(front,0,0);
      a.fillStyle="#0d1016d9";
      a.fillRect(0,0,b.w,b.h);
      a.restore();
    }
    face.append(display);
    if(reflection) face.append(reflection);
    const [x,y,w,h,r]=s.icon;
    const badge=crop(art,{x,y,w,h});
    badge.className="app-icon";
    Object.assign(badge.style,{left:(x-b.x)+"px",top:(y-b.y)+"px",borderRadius:r+"px"});
    face.append(badge);
    const shine=element(face,"glint");
    return Object.assign(item,{s,order,front,back,sides,display,reflection,badge,shine});
  }
  function extraShard(world,art,points,i) {
    const big=corners.includes(points);
    const b=box(points);
    const z=big?710:([410,85,-47,265,520][i%5]);
    const shard=plane(world,b,big?90:z>330?42:6);
    const c=crop(art,b,points);
    if(big) {
      const g=c.getContext("2d");
      // Continue the defocused edges along their diagonal for camera overscan.
      const left=b.x<0;
      g.save();
      if(left) {
        g.setTransform(1,0.43,0,1,-b.x,0);
        g.drawImage(art,0,b.y,1,H-b.y,b.x,0,-b.x,H-b.y);
        g.setTransform(1,0,1.9,1,-b.x,H-b.y);
        g.drawImage(art,0,H-1,b.x+b.w,1,0,0,b.x+b.w,130);
      } else {
        g.setTransform(1,0,2.4,1,0,-b.y);
        g.drawImage(art,b.x,0,W-b.x,1,0,b.y,W-b.x,-b.y);
        g.setTransform(1,0.42,0,1,W-b.x,-b.y);
        g.drawImage(art,W-1,0,1,b.y+b.h,0,0,140,b.y+b.h);
      }
      g.restore();
      g.globalCompositeOperation="destination-over";
      g.fillStyle="#15151c";
      g.fillRect(0,0,b.w,b.h);
      // Softly darken the far edges rather than showing the texture boundary.
      c.style.maskImage=left?"linear-gradient(30deg,black 41%,transparent 60%)":"linear-gradient(213deg,black 42%,transparent 65%)";
      c.style.filter="blur(4px)";
    }
    shard.n.append(c);
    return Object.assign(shard,{z,big});
  }

  class Tableau {
    constructor(stage,scene,art) {
      this.duration=motion.light[1];
      this.scene=scene;
      this.world=scene.querySelector("#world");
      const world=this.world;
      this.ambient=element(world,"atmosphere");
      this.sky=background(art);
      world.append(this.sky);
      this.beam=element(world,"beam");
      this.chips=[...extras,...corners].map((p,i)=>extraShard(world,art,p,i));
      this.panes=panes.map((p,i)=>panel(world,art,p,i));
      this.ridge=plane(world,box(ridge),38);
      this.ridge.n.append(crop(art,this.ridge.b,ridge));
      const mirrored=plane(world,box(echo),9);
      const reflection=crop(art,mirrored.b,echo);
      const r=reflection.getContext("2d");
      r.globalCompositeOperation="destination-out";
      for(const outline of [ridge,head,...panes.map(s=>s.outline)]) {
        const p=path(outline,mirrored.b.x,mirrored.b.y);
        r.lineWidth=4; r.stroke(p); r.fill(p);
      }
      reflection.style.maskImage="radial-gradient(ellipse,black 48%,transparent 86%)";
      mirrored.n.append(reflection);
      this.mirror=mirrored;
      const lower=this.lower=plane(world,box(lowerReflection),19);
      const ref=crop(art,lower.b,lowerReflection);
      const shadow=layer(lower.b.w+40,lower.b.h+40);
      const fill=shadow.getContext("2d");
      fill.fillStyle="#0f0f15";
      fill.filter="blur(9px)";
      const outline=path(lowerReflection,lower.b.x-20,lower.b.y-20);
      fill.fill(outline);
      fill.lineWidth=22;fill.strokeStyle="#121218";fill.stroke(outline);
      shadow.style.left=shadow.style.top="-20px";
      lower.n.append(shadow,ref);
      const {b,c}=portrait(art);
      this.person=plane(world,b,20);
      this.wind=new PlasterWind(c);
      this.color=c;
      this.person.n.append(c,this.wind.coat);
      const dust=this.wind.dust;
      this.air=plane(world,{x:b.x+this.wind.offsetX,y:b.y+this.wind.offsetY,w:dust.width,h:dust.height},50);
      this.air.n.append(dust);
      place(this.air,frontView,0);
      this.resize();

      // A critically damped camera follows the pointer, never the other way round.
      this.pan={target:0,x:0,v:0};
      this.tilt={target:0,x:0,v:0};
      const follow=e=>{
        if(e.pointerType==="touch" && stage.dataset.phase!=="settled") return;
        this.pan.target=1-2*clamp(e.clientX/stage.clientWidth);
        this.tilt.target=2*clamp(e.clientY/stage.clientHeight)-1;
      };
      const reset=()=>{ this.pan.target=0;this.tilt.target=0; };
      stage.addEventListener("pointermove",follow,{passive:true});
      stage.addEventListener("pointerenter",follow,{passive:true});
      stage.addEventListener("pointerleave",reset);
      stage.addEventListener("pointercancel",reset);
      stage.addEventListener("pointerup",e=>{if(e.pointerType==="touch") reset();});
      window.addEventListener("blur",reset);
    }

    resize() {
      const rect=this.scene.getBoundingClientRect();
      this.world.style.transform="scale("+rect.width/W+","+rect.height/H+")";
    }

    camera(dt, active) {
      const w=motion.damping;
      for (const axis of [this.pan,this.tilt]) {
        if(!active) { axis.x=axis.v=0;continue; }
        const delta=axis.x-axis.target;
        const impulse=axis.v+w*delta;
        const decay=Math.exp(-w*dt);
        axis.x=axis.target+(delta+impulse*dt)*decay;
        axis.v=(axis.v-w*impulse*dt)*decay;
      }
      const x=this.pan.x,y=this.tilt.x;
      return frontView+" translate3d("+x*11+"px,"+(-y*3)+"px,0) rotateX("+y*motion.pitch+"deg) rotateY("+x*motion.yaw+"deg)";
    }

    fly(item,t,idle,rig,light,sand,still) {
      const {s,order:i,n}=item;
      const start=motion.entry+i*motion.interval;
      const duration=motion.flight-i*motion.shorten;
      if (t<=start) {n.style.opacity=0;return;}
      const u=clamp((t-start)/duration);
      // Follow the arrow up the right, across the top and around the left.
      // Successively shorter arcs allow the six panels to arrive in order.
      const glide=still?1:1-(1-u)**2*(1+0.86*u);
      const angle=lerp(s.launch,s.target,glide)*rad;
      const arrive=ramp(0.36,1,glide);
      const arcX=821+Math.cos(angle)*(545-86*glide);
      const arcY=454+Math.sin(angle)*(370-80*glide);
      const deltaX=(arcX-item.cx)*(1-arrive);
      const deltaY=(arcY-item.cy)*(1-arrive);
      const phase=idle*Math.PI*2/s.period+i*1.91;
      const drift=still?0:ramp(0,1.65,idle);
      const floatY=drift*Math.sin(phase)*(i===5?1.7:3.1);
      const floatX=drift*Math.cos(phase)*1.38;
      const bank=Math.sin(glide*Math.PI);
      const rx=s.spin[0]*(1-glide)+drift*0.69*Math.cos(phase);
      const ry=s.spin[1]*(1-glide)+bank*26*Math.cos(angle)+drift*0.78*Math.sin(phase+0.45);
      const rz=s.spin[2]*(1-glide)-bank*14+drift*0.29*Math.sin(phase);
      const z=lerp(-580,s.depth,glide)+bank*(260*Math.sin(angle)-80);
      const scale=0.28+0.72*glide;
      const visible=ramp(0,0.24,u);
      n.style.opacity=visible;
      place(item,rig,z,deltaX+floatX,deltaY+floatY,rx,ry,rz,scale);
      const icons=ramp(...motion.badges,t);
      const begins=motion.interfaces+i*motion.stagger;
      const content=ramp(begins,begins+motion.develop,t);
      const energy=0.77+0.23*light;
      item.display.style.opacity=content*energy;
      item.badge.style.opacity=icons*(1-ramp(0.68,1,content));
      item.badge.style.transform="scale("+(0.91+0.09*icons)+")";
      item.front.style.opacity=1-content;
      item.back.style.opacity=0.52-0.48*content;
      item.sides.style.opacity=(1-0.8*content)+0.39*Math.abs(this.pan.x);
      if(item.reflection) item.reflection.style.opacity=energy*ramp(0.22,0.67,sand);
      // A reflected band turns with the surface, and one narrow glint follows
      // the developing interface. No permanent tint covers the original UI.
      const spinLight=0.32+0.42*Math.abs(Math.cos(angle*2.2+i));
      const pass=Math.sin(content*Math.PI);
      const glint=spinLight*(1-content)*0.66+0.28*pass+
        content*(0.032+0.14*Math.abs(this.pan.x));
      const rest=Math.sin(4.86+i*1.7)*0.39;
      const shift=content===0?Math.sin(glide*4.86+i*1.7)*0.39:
        lerp(rest,0.14*Math.sin(phase)+0.48*this.pan.x,content)+0.32*pass;
      item.shine.style.opacity=glint;
      item.shine.style.transform="translateX("+(shift*100)+"%)";
      if (i===5) {
        // The crossing edge sweeps onto the chest with the sixth panel.
        this.ridge.n.style.opacity=ramp(0.5,1,u)*(0.65+0.35*light);
        place(this.ridge,rig,z+17,deltaX+floatX,deltaY+floatY+120*(1-glide),rx,ry,rz-31*(1-glide),scale);
      }
    }

    draw(t,dt,still) {
      const idle=still?0:Math.max(0,t-this.duration);
      const rig=this.camera(dt,idle>0);
      const lit=ramp(...motion.light,t);
      const appear=ramp(...motion.statue,t);
      const sand=clamp((t-motion.sand)/motion.wind);
      this.ambient.style.opacity=appear*(0.72-0.68*lit);
      this.sky.style.opacity=lit;
      this.beam.style.opacity=0.65*Math.sin(lit*Math.PI);
      this.beam.style.maskPosition=((1-lit)*100)+"% 0";
      this.mirror.n.style.opacity=ramp(0.36,0.8,sand)*(0.6+0.4*lit);
      place(this.mirror,rig,-24);
      this.lower.n.style.opacity=ramp(0.18,0.67,sand);
      place(this.lower,rig,34);
      this.person.n.style.opacity=appear;
      this.person.n.style.filter=appear===1?"none":"blur("+((1-appear)*9)+"px)";
      this.color.style.opacity=ramp(0,0.035,sand)*(0.82+0.18*lit);
      const grow=still?1:0.78+0.22*ramp(0.87,2.35,t);
      place(this.person,rig,0,0,(1-grow)*45,0,0,0,grow);
      this.wind.render(sand);
      this.air.n.style.opacity=still?0:1;
      this.ridge.n.style.opacity=0;
      for (const item of this.panes) this.fly(item,t,idle,rig,lit,sand,still);
      this.chips.forEach((chip,i)=>{
        const wave=idle*0.62+i*4.27;
        const start=(chip.big?2.05:1.02)+(i%7)*0.13;
        const show=ramp(start,start+1.64,t);
        const out=still||chip.big?0:1-show;
        const d=still?0:ramp(0,1,idle);
        const a=0.71*i+1.4;
        const oscillate=Math.sin(wave)*d;
        const lift=Math.cos(wave)*d;
        chip.n.style.opacity=show*(0.61+0.39*lit);
        place(chip,rig,chip.z+out*160,
          out*Math.cos(a)*176+oscillate*(chip.big?2:4),
          out*Math.sin(a)*98+lift*3,
          out*56+oscillate*4,out*77+lift*6,out*Math.sin(a)*60+oscillate*2,1-out*0.68);
      });
    }
  }
  return Tableau;
})();
