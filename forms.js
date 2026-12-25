// Static chapter ornaments, drawn on a 900 × 630 transparent design plane.
(() => {
  'use strict';
  const {sin, cos, PI, min, max, abs, exp, sqrt, round} = Math;
  const sat = v => min(1, max(0, v));
  const band = (x, width) => 1 / (1 + (x / width) ** 2);
  const edge = (v, width) => sat(1 - abs(v - round(v)) / width);
  const mix = (a, b, t) => a + (b - a) * t;

  function glow(ctx, x, y, rx, ry, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  // Project a parametric mesh once. Z testing preserves the clean hidden
  // lines at crossings. UV derivatives give a stable wire width in pixels.
  function surface(ctx, cols, rows, vertex, shade) {
    const k = min(1.8, max(1, ctx.canvas.width / 900));
    const layer = document.createElement('canvas');
    const w = layer.width = round(780 * k), h = layer.height = round(590 * k);
    const buffer = layer.getContext('2d');
    const img = buffer.createImageData(w, h);
    const depth = new Float32Array(w * h).fill(-Infinity);
    function triangle(p, q, r) {
      const ax = q.x - p.x, ay = q.y - p.y, bx = r.x - p.x, by = r.y - p.y;
      const det = ax * by - ay * bx;
      if (abs(det) < 1e-6) return;
      const x0 = max(0, Math.ceil(min(p.x, q.x, r.x))), x1 = min(w-1, Math.floor(max(p.x, q.x, r.x)));
      const y0 = max(0, Math.ceil(min(p.y, q.y, r.y))), y1 = min(h-1, Math.floor(max(p.y, q.y, r.y)));
      const ux = (by*(q.u-p.u) - ay*(r.u-p.u)) / det, uy = (ax*(r.u-p.u) - bx*(q.u-p.u)) / det;
      const vx = (by*(q.v-p.v) - ay*(r.v-p.v)) / det, vy = (ax*(r.v-p.v) - bx*(q.v-p.v)) / det;
      const du = k * sqrt(ux*ux + uy*uy), dv = k * sqrt(vx*vx + vy*vy);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const j = ((x-p.x)*by - (y-p.y)*bx) / det;
          const l = ((y-p.y)*ax - (x-p.x)*ay) / det;
          const i = 1 - j - l;
          if (j < -1e-6 || l < -1e-6 || i < -1e-6) continue;
          const pos = x + w*y, z = i*p.z + j*q.z + l*r.z;
          if (z <= depth[pos]) continue;
          depth[pos] = z;
          shade(img.data, pos*4, x/k+60, y/k+20,
            i*p.u+j*q.u+l*r.u, i*p.v+j*q.v+l*r.v, du, dv,
            i*p.a+j*q.a+l*r.a, i*p.b+j*q.b+l*r.b, i*p.c+j*q.c+l*r.c, i*p.light+j*q.light+l*r.light);
        }
      }
    }
    let above;
    for (let j = 0; j <= rows; j++) {
      const row = [];
      for (let i = 0; i <= cols; i++) {
        const point = vertex(i / cols, j / rows);
        point.x = (point.x - 60) * k;
        point.y = (point.y - 20) * k;
        row.push(point);
        if (j && i) {
          triangle(above[i-1], above[i], point);
          triangle(above[i-1], point, row[i-1]);
        }
      }
      above = row;
    }
    buffer.putImageData(img, 0, 0);
    ctx.drawImage(layer, 60, 20, w/k, h/k);
  }

  // A tube swept along a trefoil. Its normal samples broad studio softboxes
  // and two narrow rim lights, then dissolves into a quadrilateral mesh.
  function model(ctx) {
    glow(ctx, 470, 296, 390, 310, '#756ca73a');
    glow(ctx, 414, 576, 214, 21, '#bbb1ff22');
    const path = [];
    for (let i = 0; i <= 288; i++) {
      const t = i / 288 * 2 * PI;
      const x = 93 * (sin(t) + 2*sin(2*t)), y = 81 * (cos(t) - 2*cos(2*t));
      path.push([450 + x*.985 + y*.172, 339 - x*.172 + y*.985, 101*sin(3*t)]);
    }
    function vertex(t, s) {
      const i = round(t * 288);
      const p = path[i], q = path[(i+1)%288], r = path[(i+287)%288];
      const dx = q[0]-r[0], dy = q[1]-r[1], dz = q[2]-r[2];
      const d = Math.hypot(dx,dy), e = Math.hypot(d,dz);
      const m = cos(s * 2*PI), n = sin(s * 2*PI);
      const a = (-dy*m - dx*n*dz/e)/d, b = (dx*m - dy*n*dz/e)/d, c = n*d/e;
      const radius = 59 + 6*cos(6*PI*t);
      const x = p[0]+a*radius, y = p[1]+b*radius, z = p[2]+c*radius;
      let shadow = 0;
      for (let j = 0; j < 288; j += 6) {
        const dx = path[j][0]-x, dy = path[j][1]-y, dz = path[j][2]-z;
        const r2 = dx*dx + dy*dy + dz*dz;
        if (r2 < 58000) shadow = max(shadow, (dx*a + dy*b + dz*c) * (8100/r2 - .14) / sqrt(r2));
      }
      return {x,y,z, a,b,c, u:144*t, v:24*s, light:1-min(.86,shadow)};
    }
    surface(ctx, 288, 48, vertex, (dst, i, x, y, u, v, du, dv, a, b, c, occ) => {
      const rx = 2*a*c, ry = 2*b*c, rz = 2*c*c-1;
      const rim = (1-sat(c)) ** 3;
      const key = ry+.43-.24*rx+.26*rz;
      const top = 174*band(key,.32) + 82*band(key+.11,.055);
      const floor = 102*band(ry-.39-.45*rz,.095) + 97*band(rx+.68-.34*ry,.038);
      const lilac = (76*band(rx-.59+.19*rz,.2) + 125*rim) * (.3+.7*occ);
      const light = (top+floor) * (.72 + .28*sat(-rx+.45)) * occ + 7;
      const wire = max(edge(u,du),edge(v,dv));
      const t = sat((x-413 + .24*(y-315))/88);
      const shade = mix(light, light*.16 + wire*(50+28*occ+light*.66), t);
      dst[i]   = shade*.975 + lilac*.73;
      dst[i+1] = shade*.985 + lilac*.65;
      dst[i+2] = shade*1.04 + lilac;
      dst[i+3] = 255;
    });
  }

  function unity(ctx) {
    const start = 208, top = start + 270;
    glow(ctx, 450, 274, 390, 270, '#72e7ff39');
    glow(ctx, 450, 502, 286, 76, '#88f2fa17');
    ctx.save();
    ctx.lineWidth = .8;
    function outline(y, color) {
      ctx.beginPath();
      ctx.moveTo(92, y-135); ctx.lineTo(450,y); ctx.lineTo(808,y-135);
      ctx.lineTo(450,y-270); ctx.closePath();
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    for (const layer of [78, 58, 50, 47, 35, 16]) outline(top+layer, layer === 47 ? '#b0edffc9' : '#92e5ff37');
    for (const side of [-1,1]) {
      for (let j = 0; j <= 120; j++) {
        const x = 450 + side * j/120 * 358, y = top - j/120 * 135;
        ctx.strokeStyle = j % 10 ? '#93d8ff38' : '#a5efff93';
        ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y+47); ctx.stroke();
      }
    }
    let seed = 117;
    const random = () => (seed=seed*16807%2147483647)/2147483647;
    for (let i = 0; i < 630; i++) {
      const x = random()*2-1, y = random();
      const r = random() ** 4 * 1.8 + .4;
      ctx.fillStyle = 'rgba(176,234,255,'+ (y*.64*(1-x*x)) +')';
      ctx.fillRect(450+345*x, 44+95*abs(x)+270*y, r,r);
    }
    const hill = (x,y) => exp(-x*x-y*y);
    function elevation(x,z) {
      const peaks = hill((x+.14)*4.3, (z-.78+.63*x)*4.5)
        + .83*hill((x-.29)*5, (z-1.05+.6*x)*4.4)
        + .57*hill((x+.44)*5.1, (z-1.29-.56*x)*5.3)
        + .33*hill((x-.09)*6.1, (z-1.3-.3*x)*5.1);
      const ridge = 1 + .13*sin(26*x+9*z)*sin(16*z+sin(6*x)) + .055*sin(68*x+25*z)*cos(34*z)
        + .023*sin(111*x-55*z)*sin(56*z+19*x);
      return peaks * ridge + .07*(1+sin(12*x+7*z) + .36*cos(36*z+4*x));
    }
    function vertex(u,v) {
      const x = u-v, z = u+v;
      const fade = sat(min(u,v,1-u,1-v)*6);
      const h = elevation(x,z);
      const a = fade * h;
      const light = sat(.5 + (elevation(x+.015,z) - h)*5*fade);
      return {x:450+358*x, y:start+135*z-202*a, z, a, b:0, c:0, u:u*66,v:v*66, light};
    }
    surface(ctx, 132, 132, vertex, (dst,i,x,y,u,v,du,dv,a,b,c,light) => {
      const wires = max(edge(u,du*.89),edge(v,dv*.89));
      const shine = sat(a*a + .28*light);
      const value = 12 + 94*a*light + 72*shine*shine + wires*(76+79*light+95*a);
      dst[i] = value*(.31 + .68*shine);
      dst[i+1] = value*(.87+.12*shine);
      dst[i+2] = value*1.15;
      dst[i+3] = 235;
    });
    outline(top, '#b3eaffc7');
    for (const [x,y] of [[92,343], [808,343], [450,478], [450,525]]) {
      glow(ctx,x,y,32,23,'#89ecff5e');
      glow(ctx,x,y,22,1.8,'#e4ffffdc');
      glow(ctx,x,y,1.6,10,'#c2eaffef');
    }
    ctx.restore();
  }
  window.chapterForms = { unity, model };
})();
