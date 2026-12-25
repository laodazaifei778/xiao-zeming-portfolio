// Every visible crack is an edge of the same planar graph used to cut the glass.
class Fracture {
  constructor(width, height, random = Math.random) {
    this.width = width;
    this.height = height;
    this.scale = Math.sqrt(width * height) / 1000;
    this.random = random;
    this.edges = new Set();
    this.paths = [];
    this.hits = [];
    const corners = [[0, 0], [width, 0], [width, height], [0, height]].map(([x, y]) => ({ x, y }));
    corners.forEach((p, i) => this.link(p, corners[(i + 1) % 4], true));
  }

  link(a, b, border = false) {
    this.edges.add({ a, b, border });
  }

  // Split an existing edge when the next ray meets it. Junctions share vertex objects.
  join(edge, point) {
    for (const end of [edge.a, edge.b]) {
      if (Math.hypot(end.x - point.x, end.y - point.y) < 0.001) return end;
    }
    this.edges.delete(edge);
    this.link(edge.a, point, edge.border);
    this.link(point, edge.b, edge.border);
    return point;
  }

  cast(origin, dx, dy, limit) {
    let distance = limit;
    let nearest = null;
    for (const edge of this.edges) {
      const { a, b } = edge;
      if (origin === a || origin === b) continue;
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const cross = dx * vy - dy * vx;
      if (Math.abs(cross) < 1e-9) continue;
      const ax = a.x - origin.x;
      const ay = a.y - origin.y;
      const t = (ax * vy - ay * vx) / cross;
      const u = (ax * dy - ay * dx) / cross;
      if (t > 1e-6 && t <= distance && u >= 0 && u <= 1) {
        nearest = edge;
        distance = t;
      }
    }
    const point = { x: origin.x + dx * distance, y: origin.y + dy * distance };
    return { end: nearest ? this.join(nearest, point) : point, distance, done: !!nearest };
  }

  trace(start, angle, stage, weight = 1, delay = 0) {
    const points = [start];
    const distances = [0];
    let length = 0;
    let bend = 0;
    for (let step = 0; step < 300; step++) {
      const stride = (7 + 24 * this.random()) * this.scale;
      bend = 0.68 * bend + (this.random() - 0.5) * 0.31;
      const direction = angle + bend + (this.random() - 0.5) * 0.18;
      const { end, distance, done } = this.cast(points.at(-1), Math.cos(direction), Math.sin(direction), stride);
      this.link(points.at(-1), end);
      length += distance;
      distances.push(length);
      points.push(end);
      if (done) break;
    }
    const path = { points, distances, length, stage, weight, delay, initial: 0 };
    if (stage === 1) path.initial = Math.min(length, this.width * (0.065 + this.random() * 0.065));
    this.paths.push(path);
    return path;
  }

  branch(path, fraction, stage, strength, delay) {
    const index = Math.max(1, Math.min(path.points.length - 2, Math.floor(path.points.length * fraction)));
    if (index >= path.points.length - 1) return;
    const p = path.points[index];
    const next = path.points[index + 1];
    const direction = Math.atan2(next.y - p.y, next.x - p.x);
    const side = this.random() < 0.5 ? -1 : 1;
    this.trace(p, direction + side * (0.63 + 0.94 * this.random()), stage, strength, delay);
  }

  impact(x, y) {
    const stage = this.hits.length + 1;
    const hit = {
      x: Math.max(0.02, Math.min(this.width - 0.02, x)),
      y: Math.max(0.02, Math.min(this.height - 0.02, y))
    };
    const origin = this.hits.find(p => Math.hypot(p.x - hit.x, p.y - hit.y) < 0.08) || hit;
    this.hits.push(origin);
    const count = [0, 4, 6, 9][stage];
    const phase = this.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const angle = phase + (i + (this.random() - 0.5) * 0.52) * Math.PI * 2 / count;
      this.trace(origin, angle, stage, 0.72 + this.random() * 0.45, this.random() * 0.12);
    }
    if (stage === 2) {
      const main = this.paths.filter(p => p.length > this.scale * 125);
      for (const path of main) {
        this.branch(path, 0.23 + this.random() * 0.42, 2, 0.55, 0.33 + 0.2 * this.random());
      }
    }
    if (stage === 3) {
      // Subdivide the remaining large faces and concentrate small chips near the impacts.
      for (const path of this.paths.slice()) {
        if (path.length > this.scale * 75) this.branch(path, 0.1 + this.random() * 0.78, 3, 0.58, 0.08);
        if (path.length > this.scale * 300) this.branch(path, 0.45 + this.random() * 0.4, 3, 0.5, 0.12);
      }
      for (const path of this.paths.filter(p => p.weight > 0.7)) {
        this.branch(path, 0.04 + this.random() * 0.09, 3, 0.42, 0.07);
      }
      for (let i = 0; i < 20; i++) {
        const start = { x: this.width * (0.03 + 0.94 * this.random()), y: this.height * (0.03 + 0.94 * this.random()) };
        const angle = this.random() * Math.PI;
        this.trace(start, angle, 3, 0.5, 0.17);
        this.trace(start, angle + Math.PI, 3, 0.5, 0.17);
      }
    }
  }

  // Sort neighbours by angle and walk each directed edge with a face on its right.
  faces() {
    const adjacent = new Map();
    const connect = (a, b) => {
      if (!adjacent.has(a)) adjacent.set(a, []);
      adjacent.get(a).push(b);
    };
    for (const { a, b } of this.edges) {
      connect(a, b);
      connect(b, a);
    }
    const visited = new Map();
    for (const [v, neighbours] of adjacent) {
      neighbours.sort((a, b) => Math.atan2(a.y - v.y, a.x - v.x) - Math.atan2(b.y - v.y, b.x - v.x));
      visited.set(v, new Set());
    }
    const faces = [];
    for (const [start, neighbours] of adjacent) {
      for (const next of neighbours) {
        let a = start;
        let b = next;
        const points = [];
        let twiceArea = 0;
        let cx = 0;
        let cy = 0;
        while (!visited.get(a).has(b)) {
          visited.get(a).add(b);
          points.push(a);
          const cross = a.x * b.y - a.y * b.x;
          twiceArea += cross;
          cx += (a.x + b.x) * cross;
          cy += (a.y + b.y) * cross;
          const ring = adjacent.get(b);
          const turn = (ring.indexOf(a) + ring.length - 1) % ring.length;
          a = b;
          b = ring[turn];
        }
        if (twiceArea > 0.001) {
          faces.push({ points, x: cx / (3 * twiceArea), y: cy / (3 * twiceArea), area: twiceArea / 2 });
        }
      }
    }
    return faces;
  }
}
