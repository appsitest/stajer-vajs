'use strict';
// Svet: iz city.js (OpenStreetMap) in relief.js (višine) naredi teren, ceste, stavbe, drevesa ter graf za promet in GPS.
// Koordinate so v metrih: x proti vzhodu, z proti jugu, y nad višino mestnega jedra.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const hyp = (x, z) => Math.sqrt(x * x + z * z);
let seed = 20261;
const srnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const spick = a => a[srnd() * a.length | 0];
const col = hex => new THREE.Color(hex).convertSRGBToLinear();
const shade = (c, k) => new THREE.Color(c.r * k, c.g * k, c.b * k);

const decode = a => { let x = 0, z = 0; const o = []; for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push([x / 10, z / 10]); } return o; };
const MX0 = CITY.x0, MZ0 = CITY.z0, MX1 = CITY.x1, MZ1 = CITY.z1, MW = MX1 - MX0, MH = MZ1 - MZ0;
const ROADW = [11, 6.5, 9, 7.6, 5.8, 4.2, 5, 2, 2.8];

/* ---------- relief ---------- */
const YB = 275, LIFT = .1; // višina trga nad morjem; dvig cest nad teren
const unpack = r => { const o = new Float32Array(r.nx * r.nz); for (let j = 0, i = 0; j < r.nz; j++) { let v = 0; for (let k = 0; k < r.nx; k++, i++) { v += r.d[i]; o[i] = v / r.k - YB; } } return o; };
const NR = RELIEF.near, HN = unpack(NR);
const CV = { i: new Uint16Array(NR.nx * NR.nz), d: [null], raw: null }; // drobneje razdeljene celice s strugami (bridges.js)
const tri4 = (A, B, C, D, u, v) => u + v < 1 ? A + (B - A) * u + (C - A) * v : D + (C - D) * (1 - u) + (B - D) * (1 - v);
CV.raw = (x, z) => { const a = clamp((x - NR.x) / NR.s, 0, NR.nx - 1.001), b = clamp((z - NR.z) / NR.s, 0, NR.nz - 1.001), i = a | 0, j = b | 0, k = j * NR.nx + i; return tri4(HN[k], HN[k + 1], HN[k + NR.nx], HN[k + NR.nx + 1], a - i, b - j); };
function ground(x, z) { // ista delitev na trikotnike kot pri terenu
  const a = clamp((x - NR.x) / NR.s, 0, NR.nx - 1.001), b = clamp((z - NR.z) / NR.s, 0, NR.nz - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * NR.nx + i, q = CV.i[k]; if (q) { const o = CV.d[q], s = u * 8, t = v * 8, m = s | 0, n = t | 0, e = n * 9 + m; return tri4(o[e], o[e + 1], o[e + 9], o[e + 10], s - m, t - n); } const A = HN[k], B = HN[k + 1], C = HN[k + NR.nx], D = HN[k + NR.nx + 1];
  return u + v < 1 ? A + (B - A) * u + (C - A) * v : D + (C - D) * (1 - u) + (B - D) * (1 - v);
}
const HY = (x, z, ref) => Br.h(x, z, ref); // vozna površina: teren, nasip ali most

/* ---------- gradnik geometrije ---------- */
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  // trikotnik, obrnjen tako, da gleda v smer (nx,ny,nz); ks so neobvezne barve oglišč
  tri(a, b, c, nx, ny, nz, k, ua, ub, uc, ks) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, k1 = ks ? ks[0] : k, k2 = ks ? ks[1] : k, k3 = ks ? ks[2] : k;
    if (x * nx + y * ny + z * nz < 0) { [b, c] = [c, b]; [ub, uc] = [uc, ub]; [k2, k3] = [k3, k2]; x = -x; y = -y; z = -z; }
    const l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(x, y, z, x, y, z, x, y, z); this.c.push(k1.r, k1.g, k1.b, k2.r, k2.g, k2.b, k3.r, k3.g, k3.b);
    if (ua) this.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]); else this.u.push(0, 0, 0, 0, 0, 0);
  }
  flat(ax, az, bx, bz, cx, cz, k) { const q = .13; this.tri([ax, HY(ax, az), az], [bx, HY(bx, bz), bz], [cx, HY(cx, cz), cz], 0, 1, 0, k, [ax * q, az * q], [bx * q, bz * q], [cx * q, cz * q]); }
  roof(a, b, c, k) { // streha: opeke tečejo po strmini
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (y < 0) { x = -x; y = -y; z = -z; } const l = hyp(x, z), L = Math.sqrt(l * l + y * y) || 1;
    const hx = l > .01 ? -z / l : 1, hz = l > .01 ? x / l : 0, sl = L / Math.max(l, .2 * L), f = p => l > .01 * L ? [(p[0] * hx + p[2] * hz) * .5, p[1] * sl * .5] : [p[0] * .5, p[2] * .5];
    this.tri(a, b, c, 0, 1, 0, k, f(a), f(b), f(c));
  }
  add(g, k, m) { // doda poljubno THREE geometrijo v eni barvi
    g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) { this.p.push(p[i], p[i + 1], p[i + 2]); this.n.push(n[i], n[i + 1], n[i + 2]); this.c.push(k.r, k.g, k.b); this.u.push(0, 0); }
    return this;
  }
  build() { // po gradnji sprosti delovne sezname; ob nalaganju na grafično kartico tudi kopijo v pomnilniku
    if (this.done) return this.done; const q = this.done = this.make(); q.computeBoundingSphere(); for (const k of Object.keys(this)) if (Array.isArray(this[k])) this[k] = []; return q;
  }
  make() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere(); return g;
  }
}
const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/* ---------- ceste, graf ---------- */
const CELL = 32, key = (i, j) => i * 4096 + j;
const roads = CITY.roads.map(r => ({ cls: r[0], name: r[1] < 0 ? '' : CITY.names[r[1]], one: r[2] & 1, fl: r[2], pts: decode(r[4]), w: r[3] ? clamp(r[3] / 10, 2.6, 16) : r[2] & 1 && r[0] > 1 && r[0] < 5 ? ROADW[r[0]] * .75 : ROADW[r[0]] }));
const nodes = [], nodeAt = new Map(), segs = []; segs.of = new Map(); const segGrid = new Map(), traffic = [];
for (const r of roads) {
  let prev = -1;
  for (const p of r.pts) {
    const k = Math.round(p[0] * 10) + ',' + Math.round(p[1] * 10);
    let id = nodeAt.get(k);
    if (id === undefined) { id = nodes.length; nodeAt.set(k, id); nodes.push({ x: p[0], z: p[1], adj: [], deg: 0 }); }
    if (prev >= 0 && prev !== id) {
      const a = nodes[prev], b = nodes[id], len = hyp(b.x - a.x, b.z - a.z);
      const s = { a: prev, b: id, len, r, i: segs.length }; segs.push(s); if (!segs.of.has(r)) segs.of.set(r, []); segs.of.get(r).push(s);
      if (r.cls <= 5) {
        a.adj.push({ to: id, len, r, ok: r.cls <= 4 }); b.adj.push({ to: prev, len, r, ok: r.cls <= 4 && !r.one });
        a.deg++; b.deg++; if (r.cls <= 4) traffic.push(s);
      }
      const x0 = Math.floor(Math.min(a.x, b.x) / CELL), x1 = Math.floor(Math.max(a.x, b.x) / CELL), z0 = Math.floor(Math.min(a.z, b.z) / CELL), z1 = Math.floor(Math.max(a.z, b.z) / CELL);
      for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const q = key(i + 99, j + 99); if (!segGrid.has(q)) segGrid.set(q, []); segGrid.get(q).push(s); }
    }
    prev = id;
  }
}
function nearRoad(x, z, maxCls = 5, rings = 1) {
  const ci = Math.floor(x / CELL) + 99, cj = Math.floor(z / CELL) + 99; let best = null, bd = 1e9, bt = 0;
  for (let i = ci - rings; i <= ci + rings; i++) for (let j = cj - rings; j <= cj + rings; j++) {
    const l = segGrid.get(key(i, j)); if (!l) continue;
    for (const s of l) {
      if (s.r.cls > maxCls) continue;
      const a = nodes[s.a], b = nodes[s.b], dx = b.x - a.x, dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (s.len * s.len || 1), 0, 1);
      const d = hyp(a.x + dx * t - x, a.z + dz * t - z);
      if (d < bd) { bd = d; best = s; bt = t; }
    }
  }
  if (!best) return rings < 20 ? nearRoad(x, z, maxCls, rings * 3) : null;
  const a = nodes[best.a], b = nodes[best.b];
  return { d: bd, s: best, t: bt, x: lerp(a.x, b.x, bt), z: lerp(a.z, b.z, bt), h: Math.atan2(b.x - a.x, b.z - a.z) };
}
function roadHit(x, z, m, maxCls = 8) { // hitro: ali je točka na cesti ali tik ob njej
  const ci = Math.floor(x / CELL) + 99, cj = Math.floor(z / CELL) + 99;
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const l = segGrid.get(key(i, j)); if (l) for (const s of l) { if (s.r.cls > maxCls) continue; const a = nodes[s.a], b = nodes[s.b], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (s.len * s.len || 1), 0, 1); if (hyp(a.x + dx * t - x, a.z + dz * t - z) < s.r.w / 2 + m) return true; } } return false;
}
const snap = (x, z, cls = 4) => { const r = nearRoad(x, z, cls); return { x: r.x, z: r.z, h: r.h, w: r.s.r.w }; };

// A* po cestnem grafu
const gs = new Float64Array(nodes.length), came = new Int32Array(nodes.length), stamp = new Int32Array(nodes.length); let runId = 0;
function findPath(ax, az, bx, bz) {
  const A = nearRoad(ax, az), B = nearRoad(bx, bz); if (!A || !B) return null;
  const start = A.t < .5 ? A.s.a : A.s.b, goal = B.t < .5 ? B.s.a : B.s.b, G = nodes[goal];
  runId++; const heap = [];
  const push = (f, n) => { let i = heap.length; heap.push([f, n]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break;[heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
  gs[start] = 0; came[start] = -1; stamp[start] = runId; push(0, start);
  while (heap.length) {
    const [f, n] = pop();
    if (n === goal) {
      const o = [[bx, bz]]; if (B.d > .1) o.push([B.x, B.z]);
      for (let k = n; k >= 0; k = came[k]) o.push([nodes[k].x, nodes[k].z]);
      o.reverse(); let len = 0; for (let i = 1; i < o.length; i++) len += hyp(o[i][0] - o[i - 1][0], o[i][1] - o[i - 1][1]);
      if (o.length > 1) { const [p, q] = o, dx = q[0] - p[0], dz = q[1] - p[1]; if ((ax - p[0]) * dx + (az - p[1]) * dz > 0) o.shift(); }
      return { pts: o, len };
    }
    if (f - hyp(nodes[n].x - G.x, nodes[n].z - G.z) > gs[n] + .01) continue;
    for (const e of nodes[n].adj) {
      const c = gs[n] + e.len * (e.r.cls === 5 ? 1.7 : e.r.cls === 4 ? 1.12 : 1);
      if (stamp[e.to] !== runId || c < gs[e.to] - .001) { stamp[e.to] = runId; gs[e.to] = c; came[e.to] = n; push(c + hyp(nodes[e.to].x - G.x, nodes[e.to].z - G.z), e.to); }
    }
  }
  return null;
}

/* ---------- stavbe in trki ---------- */
const area2 = p => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
function obb(p) { // objemajoči pravokotnik vzdolž najdaljše stranice
  let L = 0, ux = 1, uz = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length], x = q[0] - p[i][0], z = q[1] - p[i][1], l = hyp(x, z); if (l > L) { L = l; ux = x / l; uz = z / l; } }
  let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9; for (const [x, z] of p) { const s = x * ux + z * uz, t = -x * uz + z * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
  const P = (s, t) => [s * ux - t * uz, s * uz + t * ux]; return { q: [P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)], a: (s1 - s0) * (t1 - t0), l: s1 - s0, w: t1 - t0, h: Math.atan2(ux, uz) };
}
const bGrid = new Map(), CENTER = [1530, 1130];
// ty: 0 neznano, 1 hiša, 2 cerkev, 3 Graslov stolp, 4 grad, 5 garaža, 6 skedenj, 7 blok, 8 poslovna, 9 mestna hiša, 10 rastlinjak, 11 nadstrešek, 12 stari hotel
// Bistriški grad: štiri krila okrog dvorišča, tloris in višine po lidarju
const enc = p => { let x = 0, z = 0; const o = []; for (const q of p) { const a = Math.round(q[0] * 10), b = Math.round(q[1] * 10); o.push(a - x, b - z); x = a; z = b; } return o; };
const GO = [[1368.4, 882.6], [1412, 894.4], [1401, 937.4], [1354.4, 914.4]], GH = [[1375.4, 897.6], [1398, 903.6], [1393, 921], [1371, 911]];
for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; CITY.buildings.push([4, 3, 8, 132, 46, 0, 0, enc([GO[i], GO[j], GH[j], GH[i]])]); }
CITY.lines.push([5, enc([[1365.6, 866.3], [1412.7, 888.7]])], [5, enc([[1357.6, 871.3], [1347.2, 906.2], [1338.6, 942.3], [1322, 968]])], [5, enc([[1450.3, 941], [1399.3, 958.6], [1377, 967]])], [5, enc([[1412, 899], [1453.9, 905.9], [1448.9, 936.5]])]);
const roofCol = c => { const l = c.r * .3 + c.g * .6 + c.b * .1, red = clamp((c.r - c.b) / (l + .02) * 1.6, 0, 1), f = (q, t) => Math.max(.02, (l + (q - l) * (1 + red * .5)) * lerp(.85, t, red)); return new THREE.Color(f(c.r, .82), f(c.g, .66), f(c.b, .56)); }; // osončene opečne strehe na posnetku so preblede
const blds = CITY.buildings.map(b => {
  let p = decode(b[7]); if (area2(p) < 0) p.reverse();
  if (b[2] !== 7) for (const q of p) if (roadHit(q[0], q[1], -.05, 4)) { const r = nearRoad(q[0], q[1], 4), m = r.s.r.w / 2 + .35 - r.d; if (m > 0 && m < 1.7 && r.d > .8 && !(r.s.r.fl & 12)) { q[0] += (q[0] - r.x) / r.d * m; q[1] += (q[1] - r.z) / r.d * m; } } // vogal, ki sega na vozišče, se umakne na rob
  const a = area2(p); let cx = 0, cz = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y = 1e9;
  for (const [x, z] of p) { cx += x; cz += z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y = Math.min(y, ground(x, z)); }
  cx /= p.length; cz /= p.length;
  let ty = b[0]; const lv = b[1], dc = hyp(cx - CENTER[0], cz - CENTER[1]);
  const R = b[2], e = b[3] / 10, rf = R < 0 ? null : { t: R, rise: b[4] / 10, a: b[5] * Math.PI / 180 }, rc = b[6] ? roofCol(new THREE.Color((b[6] >> 8) / 15.5, (b[6] >> 4 & 15) / 15.5, (b[6] & 15) / 15.5).convertSRGBToLinear()) : null;
  if (b[0] === 4) ty = 4; else if (ty === 0) ty = a < 45 || (rf && e < 2.9 && a < 110) ? 5 : dc < 340 && a < 1300 ? 9 : rf && e > 8.5 && a > 180 && a < 1600 ? 7 : a < 330 ? 1 : rf && rf.t > 0 && b[4] > 18 && dc > 1500 ? 6 : 8;
  let h;
  if (ty === 5) h = 2.6; else if (ty === 1) h = lv ? lv * 2.9 + .3 : a < 90 ? 3.3 : spick([3.4, 5.4, 5.8, 5.8]); else if (ty === 6) h = spick([4, 4.6, 5.2]); else if (ty === 7) h = (lv || spick([3, 4, 4, 5])) * 2.9 + .6;
  else if (ty === 9) h = lv ? lv * 3.3 : a < 90 ? 4 : spick([6.8, 7.2, 7.6, 7]); else if (ty === 8) h = lv ? lv * 3.4 + 1 : a > 5000 ? 11 : spick([5.5, 7, 8.5]); else h = { 2: 10, 3: 13, 4: 11, 10: 3, 11: 4.6, 12: 13.6 }[ty];
  if (rf && ty !== 11) h = Math.max(ty === 5 ? 2 : 2.4, e);
  if (rf && rf.t === 7) { rf.nx = b[8]; rf.nz = b[9]; rf.pl = b[10]; rf.lb = b[11]; }
  const o = { p, a, cx, cz, x0, x1, z0, z1, h, ty, y, rf, rc };
  if (ty !== 11) for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const q = key(i + 99, j + 99); if (!bGrid.has(q)) bGrid.set(q, []); bGrid.get(q).push(o); }
  return o;
});
{ // cestišče mora biti prosto: napačno zaznane stavbe odpadejo, pri pravih je tam prehod
  const cut = new Set(); for (const r of roads) if (r.cls <= 4 && !(r.fl & 12)) for (let i = 1; i < r.pts.length; i++) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = hyp(bx - ax, bz - az) || 1; for (let d = 0; d < L; d += 2) for (const o of [-r.w * .32, 0, r.w * .32]) { const x = ax + (bx - ax) * d / L - (bz - az) / L * o, z = az + (bz - az) * d / L + (bx - ax) / L * o, l = bGrid.get(key(Math.floor(x / CELL) + 99, Math.floor(z / CELL) + 99)); if (l) for (const b of l) if (!cut.has(b) && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inPoly(x, z, b.p)) cut.add(b); } }
  for (const b of cut) { b.cut = 1; } for (const [k, l] of bGrid) bGrid.set(k, l.filter(b => !b.cut));
  for (let i = blds.length - 5; i >= CITY.osm; i--) if (blds[i].cut) blds.splice(i, 1);
}
// Krog proti stavbam: vrne potisk ven ali null
function hitB(x, z, r) {
  let ox = 0, oz = 0, hit = false;
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
    const l = bGrid.get(key(i + 99, j + 99)); if (!l) continue;
    for (const b of l) {
      const X = x + ox, Z = z + oz;
      if (X < b.x0 - r || X > b.x1 + r || Z < b.z0 - r || Z > b.z1 + r) continue;
      let bd = 1e9, bx = 0, bz = 0; const p = b.p;
      for (let k = 0, m = p.length - 1; k < p.length; m = k++) {
        const ax = p[m][0], az = p[m][1], dx = p[k][0] - ax, dz = p[k][1] - az, t = clamp(((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        const qx = ax + dx * t, qz = az + dz * t, d = hyp(X - qx, Z - qz); if (d < bd) { bd = d; bx = qx; bz = qz; }
      }
      const ins = inPoly(X, Z, p); if (!ins && bd >= r) continue;
      const l2 = bd || 1, s = ins ? -(bd + r) / l2 : (r - bd) / l2;
      ox += (X - bx) * s; oz += (Z - bz) * s; hit = true;
    }
  }
  return hit ? [ox, oz] : null;
}
// y je absolutna višina
function blockedAt(x, z, y) { const l = bGrid.get(key(Math.floor(x / CELL) + 99, Math.floor(z / CELL) + 99)); if (l) for (const b of l) if (b.y + b.h > y && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inPoly(x, z, b.p)) return b; return null; }
function los(ax, az, bx, bz) { const d = hyp(bx - ax, bz - az), n = Math.ceil(d / 3); for (let i = 1; i < n; i++) { const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n); if (blockedAt(x, z, ground(x, z) + 2)) return false; } return true; }

const land = CITY.land.map(l => { const p = decode(l[1]); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { k: l[0], p, x0, x1, z0, z1 }; });
const lines = CITY.lines.map(l => ({ k: l[0], p: decode(l[1]) }));
// parkirna mesta v vrstah
const slots = [];
for (const l of land) if (l.k === 11) { const o = obb(l.p), ux = Math.sin(o.h), uz = Math.cos(o.h), q = o.q[0]; let row = 0; for (let t = 2.6; t < o.w - 2; t += row++ % 2 ? 5.2 : 11.4) for (let s = 1.6; s < o.l - 1.2; s += 2.7) { const x = q[0] + ux * s - uz * t, z = q[1] + uz * s + ux * t; if (inPoly(x, z, l.p) && !roadHit(x, z, 1.6, 5) && !hitB(x, z, 2.3)) slots.push([x, z, o.h + (row % 2 ? 1 : -1) * Math.PI / 2]); } }

/* ---------- gradnja scene ---------- */
const VEN = { x: 3186, z: 3312 }; // travnik za veselico v Lokanji vasi
const World = { cut: blds.filter(b => b.cut).length, night: 0, time: 18.6, parts: [] };
function buildWorld(scene) {
  const low = World.low, cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  const tex = (c, rep, srgb = true) => { const t = new THREE.CanvasTexture(c); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = low ? 2 : 8; return t; };
  const part = (m, x, z, max, min = 0) => { if (!m.isInstancedMesh && m.geometry.attributes.color) for (const n in m.geometry.attributes) m.geometry.attributes[n].onUpload(function () { this.array = new this.array.constructor(0); }); World.parts.push({ m, x, z, max, min }); scene.add(m); return m; };

  /* odsevi za pločevino in vodo */
  const face = i => { const c = cv(64), g = c.getContext('2d'), r = g.createLinearGradient(0, 0, 0, 64); if (i === 2) { g.fillStyle = '#7fa9c9'; } else if (i === 3) { g.fillStyle = '#5d6353'; } else { r.addColorStop(0, '#86aecb'); r.addColorStop(.46, '#f6dcc0'); r.addColorStop(.5, '#6f7a5c'); r.addColorStop(1, '#4a4c48'); g.fillStyle = r; } g.fillRect(0, 0, 64, 64); return c; };
  const env = World.env = new THREE.CubeTexture([0, 1, 2, 3, 4, 5].map(face)); env.encoding = THREE.sRGBEncoding; env.needsUpdate = true;

  /* tla: letalski posnetek GURS, razrezan na liste 512 m; ostri listi se nalagajo okoli igralca */
  const TL = 512, TX = MW / TL, TZ = MH / TL, tl = new THREE.TextureLoader(), prep = t => { t.anisotropy = low ? 2 : 8; return t; };
  const base0 = prep(tl.load('tla/base.jpg')); base0.encoding = THREE.sRGBEncoding;
  const dc = cv(256), d2 = dc.getContext('2d'); d2.fillStyle = '#bdbdbd'; d2.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) { const v = 150 + srnd() * 95 | 0; d2.fillStyle = `rgb(${v},${v},${v})`; d2.globalAlpha = .4; const x = srnd() * 256, y = srnd() * 256; d2.fillRect(x, y, 1 + srnd() * 2, 2 + srnd() * 5); } const detail = tex(dc, true, false);
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true; World.tiles = []; const cn = TL / NR.s, nrm = (i, j) => { const h = (a, b) => HN[clamp(b, 0, NR.nz - 1) * NR.nx + clamp(a, 0, NR.nx - 1)], x = h(i - 1, j) - h(i + 1, j), z = h(i, j - 1) - h(i, j + 1), y = 2 * NR.s, l = Math.sqrt(x * x + y * y + z * z); return [x / l, y / l, z / l]; };
  for (let tj = 0; tj < TZ; tj++) for (let ti = 0; ti < TX; ti++) {
    const g = new THREE.BufferGeometry(), P = [], N = [], U = [], I = [];
    for (let j = 0; j <= cn; j++) for (let i = 0; i <= cn; i++) { const a = ti * cn + i, b = tj * cn + j, x = MX0 + a * NR.s, z = MZ0 + b * NR.s; P.push(x, HN[b * NR.nx + a], z); N.push(...nrm(a, b)); U.push((x - MX0) / MW, 1 - (z - MZ0) / MH); if (i < cn && j < cn && !CV.i[b * NR.nx + a]) { const k = j * (cn + 1) + i; I.push(k, k + cn + 1, k + 1, k + cn + 2, k + 1, k + cn + 1); } }
    for (let j = 0; j < cn; j++) for (let i = 0; i < cn; i++) { const a = ti * cn + i, b = tj * cn + j, o = CV.i[b * NR.nx + a]; if (!o) continue; const d = CV.d[o], h = P.length / 3, e = NR.s / 8; for (let n = 0; n < 9; n++) for (let m = 0; m < 9; m++) { const x = MX0 + a * NR.s + m * e, z = MZ0 + b * NR.s + n * e, gx = ground(x - e, z) - ground(x + e, z), gz = ground(x, z - e) - ground(x, z + e), l = Math.sqrt(gx * gx + gz * gz + 4 * e * e); P.push(x, d[n * 9 + m], z); N.push(gx / l, 2 * e / l, gz / l); U.push((x - MX0) / MW, 1 - (z - MZ0) / MH); if (m < 8 && n < 8) { const k = h + n * 9 + m; I.push(k, k + 9, k + 1, k + 10, k + 1, k + 9); } } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    const u = { dt: { value: detail }, tt: { value: blank }, mk: { value: 0 }, id: { value: new THREE.Vector2(ti, TZ - 1 - tj) } }, m = new THREE.MeshLambertMaterial({ map: base0, color: 0xb4b4b4 });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.uniforms.nz = Gfx.nz; s.fragmentShader = 'uniform sampler2D dt,tt;uniform float mk;uniform vec2 id;uniform sampler2D nz;float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(nz,(i+f+.5)/256.).r;}\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n vec2 du=vUv*vec2(${MW.toFixed(1)},${MH.toFixed(1)});if(mk>0.){vec3 q=pow(texture2D(tt,vUv*vec2(${TX.toFixed(1)},${TZ.toFixed(1)})-id).rgb,vec3(2.2));diffuseColor.rgb=mix(diffuseColor.rgb,q*vec3(${(0xb4 / 255).toFixed(3)}),mk);}
 vec3 gc=diffuseColor.rgb;float gl0=dot(gc,vec3(.3,.6,.1)),gg=smoothstep(-.12,.1,(gc.g-max(gc.r,gc.b*.92))/(gl0+.01));gc.b=min(gc.b,(gc.r+gc.g)*.47);gc=mix(vec3(gl0),gc,1.25);gc+=vec3(.014,.022,.004)*(1.-smoothstep(0.,.1,gl0));gc=mix(gc,gc*vec3(.93,1.1,.62),gg);
 float n1=texture2D(dt,du*.33).r,n2=texture2D(dt,du*.043).r,n3=texture2D(dt,du*1.7).r,nd=1.-smoothstep(25.,90.,1./gl_FragCoord.w);gc*=n1*.7+n2*.68;if(nd>0.){float f1=gn(du*2.1),f2=gn(du*7.3+3.7),f3=gn(du*vec2(19.,23.));gc*=mix(1.,.52+f1*.36+f2*.34+f3*.3,nd);gc=mix(gc,gc*vec3(1.12,1.04,.8),nd*gg*step(.62,f2)*.6);}diffuseColor.rgb=max(gc,0.);`); };
    const o = new THREE.Mesh(g, m); o.renderOrder = -20; o.receiveShadow = true; scene.add(o); World.tiles.push({ o, u, ti, tj, x: MX0 + (ti + .5) * TL, z: MZ0 + (tj + .5) * TL, st: 0 });
  }
  const sheets = new Map(), sheet = (t, ok, _, bad) => { // slike tal so zložene po 3 × 3 kvadrate
    const k = (t.ti / 3 | 0) + '_' + (t.tj / 3 | 0); let s = sheets.get(k); if (!s) { s = new Promise((y, n) => { const i = new Image(); i.onload = () => i.decode ? i.decode().then(() => y(i), () => y(i)) : y(i); i.onerror = n; i.decoding = 'async'; const f = `tla/s${k}.jpg`; fetch(f).then(r => r.ok ? r.blob() : Promise.reject()).then(b => b.type.startsWith('image') && self.createImageBitmap ? y(b) : Promise.reject()).catch(() => i.src = f); }); sheets.set(k, s); s.catch(() => sheets.delete(k)); if (sheets.size > (low ? 2 : 4)) sheets.delete(sheets.keys().next().value); }
    s.then(async i => { const n = low ? 512 : 1024; try { const X = t.ti % 3 * 1024, Z = t.tj % 3 * 1024, [b, p] = await Promise.all([createImageBitmap(i, X, Z, 1024, 1024, { imageOrientation: 'flipY', resizeWidth: n, resizeHeight: n }), createImageBitmap(i, X, Z, 1024, 1024, { resizeWidth: 128, resizeHeight: 128 })]), q = new THREE.Texture(b); q.flipY = false; q.needsUpdate = true; q.small = p; return ok(q); } catch (e) { } const c = cv(n); /* dekodiranje poteka v ozadju, da vožnja ne zastane */ c.getContext('2d').drawImage(i, t.ti % 3 * 1024, t.tj % 3 * 1024, 1024, 1024, 0, 0, n, n); ok(new THREE.CanvasTexture(c)); }).catch(bad); };
  World.stream = (x, z) => { let free = low ? 5 : 12; const l = World.tiles.map(t => [Math.max(Math.abs(t.x - x), Math.abs(t.z - z)) - TL / 2, t]).sort((a, b) => a[0] - b[0]); let busy = 0; for (const t of World.tiles) if (t.st === 1) busy++;
    for (const [d, t] of l) { if (d < (low ? 160 : 380) && free > 0) { free--; if (!t.st && busy < 3) { busy++; t.st = 1; sheet(t, q => { prep(q); t.u.tt.value = q; t.st = 2; const c = cv(128), g = c.getContext('2d'); g.drawImage(q.small || q.image, 0, 0, 128, 128); t.px = g.getImageData(0, 0, 128, 128).data; }, undefined, () => { t.st = 3; }); } } else if (t.st === 2 && d > 620) { t.u.tt.value.dispose(); t.u.tt.value = blank; t.u.mk.value = 0; t.st = 0; t.px = null; } } };

  /* daljno obzorje iz pravega reliefa: Pohorje, Boč, Dravinjske gorice */
  const FR = RELIEF.far, HF = unpack(FR), CX = (MX0 + MX1) / 2, CZ = (MZ0 + MZ1) / 2, cells = [];
  for (let j = 0; j < FR.nz - 1; j++) for (let i = 0; i < FR.nx - 1; i++) { const x = FR.x + i * FR.s, z = FR.z + j * FR.s; if (x > MX0 && x + FR.s < MX1 && z > MZ0 && z + FR.s < MZ1) continue; cells.push([i, j, hyp(x - CX, z - CZ)]); }
  cells.sort((a, b) => b[2] - a[2]); const fp = new Float32Array(FR.nx * FR.nz * 3), fi = []; for (let j = 0, k = 0; j < FR.nz; j++) for (let i = 0; i < FR.nx; i++, k++) fp.set([FR.x + i * FR.s, HF[k], FR.z + j * FR.s], k * 3); for (const [i, j] of cells) { const k = j * FR.nx + i; fi.push(k, k + FR.nx, k + 1, k + FR.nx + 1, k + 1, k + FR.nx); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setIndex(fi); fg.computeVertexNormals();
  const far = World.far = new THREE.Mesh(fg, new THREE.ShaderMaterial({ uniforms: { hor: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, lum: { value: 1 } }, vertexShader: 'varying vec3 n,w;varying float d;void main(){n=normal;w=position;vec4 v=modelViewMatrix*vec4(position,1.);d=length(v.xyz);gl_Position=projectionMatrix*v;gl_Position.z=gl_Position.w*.99992;}', fragmentShader: 'uniform vec3 hor,sun;uniform float lum;varying vec3 n,w;varying float d;float h(vec2 p){return fract(sin(dot(floor(p),vec2(12.9,78.2)))*43758.5);}void main(){float f=smoothstep(60.,230.,w.y+60.*h(w.xz/170.));vec3 c=mix(mix(vec3(.55,.62,.33),vec3(.70,.66,.38),step(.6,h(w.xz/230.))),vec3(.25,.37,.24),f);c*=(.45+.6*max(dot(normalize(n),sun),0.))*lum;gl_FragColor=vec4(mix(c,hor,1.-exp(-d/8500.)),1.);}' })); far.renderOrder = -30; far.frustumCulled = false; scene.add(far);

  /* trakovi cest, razdeljeni na kose, da sledijo terenu */
  const RC = 640, base = new Map(), top = new Map(), piece = (m, x, z) => { const i = Math.floor(x / RC), j = Math.floor(z / RC), k = i + ',' + j; if (!m.has(k)) m.set(k, { g: new Geo(), x: (i + .5) * RC, z: (j + .5) * RC }); return m.get(k).g; };
  const baseUp = new Map(), topUp = new Map(), pc = (m, x, z) => piece(Br.road && Br.up(x, z, m === base ? 0 : 9) ? m === base ? baseUp : topUp : m, x, z); // na mostovih in nasipih se cesta riše posebej
  const ribbon = (m, pts, w, k, caps = true, step = 6) => {
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i]; let bend = i === 0 || i === pts.length - 1; if (!bend) { const p = pts[i - 1], q = pts[i + 1]; bend = Math.abs(angDiff(Math.atan2(q[0] - x, q[1] - z), Math.atan2(x - p[0], z - p[1]))) > .003; }
      if (caps && bend && !(m === base && Br.road && Br.up(x, z, 1))) { const c = m.add ? m : pc(m, x, z); for (let j = 0; j < 8; j++) { const a = j / 8 * TAU, b = (j + 1) / 8 * TAU; c.flat(x, z, x + Math.cos(a) * w / 2, z + Math.sin(a) * w / 2, x + Math.cos(b) * w / 2, z + Math.sin(b) * w / 2, k); } }
      if (!i) continue; const [px, pz] = pts[i - 1], l = hyp(x - px, z - pz) || 1, ux = (x - px) / l, uz = (z - pz) / l, nx = -uz * w / 2, nz = ux * w / 2, n = Math.max(1, Math.ceil(l / step)), half = w > 3;
      for (let q = 0; q < n; q++) { const s = l * q / n, e = l * (q + 1) / n, ax = px + ux * s, az = pz + uz * s, bx = px + ux * e, bz = pz + uz * e, c = m.add ? m : pc(m, (ax + bx) / 2, (az + bz) / 2);
        for (const [o, r] of half ? [[1, 0], [0, -1]] : [[1, -1]]) { c.flat(ax + nx * o, az + nz * o, ax + nx * r, az + nz * r, bx + nx * o, bz + nz * o, k); c.flat(ax + nx * r, az + nz * r, bx + nx * o, bz + nz * o, bx + nx * r, bz + nz * r, k); } }
    }
  };
  const drape = (m, p, k) => { const v = p.slice(0, -1).map(q => new THREE.Vector2(q[0], q[1])); if (v.length < 3) return; const c = m.add ? m : piece(m, p[0][0], p[0][1]); const split = (a, b, d, n) => { const l = [[a, b], [b, d], [d, a]].map(([s, t]) => hyp(s[0] - t[0], s[1] - t[1])), M = Math.max(...l); if (M < 13 || n > 9) return c.flat(a[0], a[1], b[0], b[1], d[0], d[1], k); const i = l.indexOf(M), [s, t, u] = [[a, b, d], [b, d, a], [d, a, b]][i], h = [(s[0] + t[0]) / 2, (s[1] + t[1]) / 2]; split(s, h, u, n + 1); split(h, t, u, n + 1); }; for (const f of THREE.ShapeUtils.triangulateShape(v, [])) split(...f.map(i => [v[i].x, v[i].y]), 0); };
  const water = new Geo(), WA = col('#4d6f68'), WD = col('#34503f'), WE = col('#6f7a58');
  const river = new Geo(); for (const l of lines) if (l.k < 2) { const big = l.k === 0, hw = big ? 4.6 : 1.75, us = big ? 1 : .38, Q = []; let acc = 0; for (let i = 1; i < l.p.length; i++) { const [ax, az] = l.p[i - 1], [bx, bz] = l.p[i], L = hyp(bx - ax, bz - az) || 1, n = Math.ceil(L / 5); for (let j = i > 1 ? 1 : 0; j <= n; j++) Q.push([lerp(ax, bx, j / n), lerp(az, bz, j / n), acc + L * j / n]); acc += L; }
    if (Q.length < 2) continue; const y = Q.map(q => CV.raw(q[0], q[1]) - (big ? 1.62 : .92)), ys = y.map((v, i) => { let s = 0, m = 0; for (let e = -3; e <= 3; e++) if (y[i + e] !== undefined) { s += y[i + e]; m++; } return Math.min(v + .1, s / m); }), E = Q.map((q, i) => { const p = Q[Math.max(0, i - 1)], r = Q[Math.min(Q.length - 1, i + 1)], L = hyp(r[0] - p[0], r[1] - p[1]) || 1, w = hw; return [-(r[1] - p[1]) / L * w, (r[0] - p[0]) / L * w]; });
    for (let i = 1; i < Q.length; i++) { const f = (k, s) => [Q[k][0] + E[k][0] * s, ys[k], Q[k][1] + E[k][1] * s], u = (k, s) => [s * us, Q[k][2] * .1], mx = (Q[i][0] + Q[i - 1][0]) / 2, mz = (Q[i][1] + Q[i - 1][1]) / 2;
      if (!big && ground(mx, mz) > (ys[i] + ys[i - 1]) / 2 + .1) { if (low && !roadHit(mx, mz, 3)) { const a = [Q[i - 1][0], Q[i - 1][1]], b = [Q[i][0], Q[i][1]]; ribbon(base, [a, b], 2.2, col('#5f6142')); ribbon(water, [a, b], 1.2, WA); } continue; } // pod cesto teče po prepustu
      for (const s of [-1, 0]) { const c0 = s ? WE : WD, c1 = s ? WD : WE; river.tri(f(i - 1, s), f(i, s), f(i, s + 1), 0, 1, 0, WA, u(i - 1, s), u(i, s), u(i, s + 1), [c0, c0, c1]); river.tri(f(i - 1, s), f(i, s + 1), f(i - 1, s + 1), 0, 1, 0, WA, u(i - 1, s), u(i, s + 1), u(i - 1, s + 1), [c0, c1, c1]); } } }
  for (const l of land) if (l.k === 0) { ribbon(base, l.p, 2, col('#cfc8b6')); drape(water, l.p, WA); }
  const KW = col('#b9b2a6'), KA = ['#54555b', '#54555b', '#57585e', '#5b5b60', '#626265', '#706e6d'].map(col), WH = col('#efece2');
  for (const l of land) if (l.k === 6) drape(base, l.p, col('#bdb1a1')); else if (l.k === 11) drape(base, l.p, col('#77767a'));
  const town = r => { const p = r.pts[r.pts.length >> 1]; return p[0] > 250 && p[0] < 2550 && p[1] > 350 && p[1] < 2150; };
  const onto = (r, f) => { Br.road = r; f(); Br.road = null; };
  for (const r of roads) if (r.cls === 6) onto(r, () => ribbon(base, r.pts, r.w, col('#b7ab9a')));
  for (const r of roads) if (r.cls >= 2 && r.cls <= 4) onto(r, () => town(r) ? ribbon(base, r.pts, r.w + 2.6, KW) : ribbon(base, r.pts, r.w + .9, col('#8b8670')));
  /* zaobljeni vogali križišč: asfalt in pločnik sledita loku */
  const CURB = col('#d6d1c6'), arms = nodes.map(() => []); for (const s of segs) if (s.r.cls <= 5 && s.r.cls > 0) { const a = nodes[s.a], b = nodes[s.b], ux = (b.x - a.x) / (s.len || 1), uz = (b.z - a.z) / (s.len || 1); arms[s.a].push({ s, ux, uz, w: s.r.w }); arms[s.b].push({ s, ux: -ux, uz: -uz, w: s.r.w }); }
  const fillet = (N, A, B, th, ex, R) => { // vogal med krakoma A in B
    const wa = A.w / 2 + ex, wb = B.w / 2 + ex, c = Math.cos(th), sn = Math.sin(th), side = Math.sign(A.ux * B.uz - A.uz * B.ux), na = [-A.uz * side, A.ux * side], nb = [B.uz * side, -B.ux * side], da = (wb + wa * c) / sn, t = R / Math.tan(th / 2), I = [N.x + na[0] * wa + A.ux * da, N.z + na[1] * wa + A.uz * da], C = [I[0] + A.ux * t + na[0] * R, I[1] + A.uz * t + na[1] * R], o = [];
    for (let i = 0; i <= 6; i++) { const e = i / 6; let x = -lerp(na[0], nb[0], e), z = -lerp(na[1], nb[1], e); const l = hyp(x, z) || 1; o.push([C[0] + x / l * R, C[1] + z / l * R]); } return { I, o, d: da + t }; };
  const corners = []; nodes.forEach((N, i) => { const l = arms[i]; if (l.length < 3 || l.some(a => a.s.r.fl & 12) || Br.up(N.x, N.z, 2)) return; l.sort((a, b) => Math.atan2(a.uz, a.ux) - Math.atan2(b.uz, b.ux));
    for (let k = 0; k < l.length; k++) { const A = l[k], B = l[(k + 1) % l.length]; let th = Math.atan2(B.uz, B.ux) - Math.atan2(A.uz, A.ux); if (th < 0) th += TAU; if (th < .6 || th > 2.65 || (A.s.r.fl | B.s.r.fl) & 2) continue; const mc = Math.max(A.s.r.cls, B.s.r.cls); let R = mc > 4 ? 2.2 : mc > 3 ? 4.6 : 6.5; for (; R > 1.6; R -= .6) if (fillet(N, A, B, th, 0, R).d < Math.min(A.s.len, B.s.len) + 1.5) break; if (R > 1.6) corners.push({ N, A, B, th, R, mc, tn: town(A.s.r) && mc < 5 }); } });
  const fan = (m, f, k) => { for (let i = 1; i < f.o.length; i++) pc(m, f.I[0], f.I[1]).flat(f.I[0], f.I[1], f.o[i - 1][0], f.o[i - 1][1], f.o[i][0], f.o[i][1], k); };
  for (const c of corners) { const e = c.tn ? 1.3 : .45, r = c.R - e; if (r > .4 && c.mc < 5) fan(base, fillet(c.N, c.A, c.B, c.th, e, r), c.tn ? KW : col('#8b8670')); }
  for (const r of roads) if (r.cls >= 2 && r.cls <= 4 && town(r) && !(r.fl & 14)) onto(r, () => { for (let i = 1; i < r.pts.length; i++) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = hyp(bx - ax, bz - az) || 1; for (const o of [-1, 1]) { const d = o * (r.w / 2 + .09), nx = -(bz - az) / L * d, nz = (bx - ax) / L * d; ribbon(base, [[ax + nx, az + nz], [bx + nx, bz + nz]], .22, CURB, false); } } }); // robniki
  for (const c of corners) if (c.tn) ribbon(base, fillet(c.N, c.A, c.B, c.th, .09, c.R - .09).o, .22, CURB, false);
  for (const l of lines) if (l.k === 2) { ribbon(base, l.p, 4, col('#8a8078')); for (let i = 1; i < l.p.length; i++) {
    const [ax, az] = l.p[i - 1], [bx, bz] = l.p[i], L = hyp(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L; for (const o of [-.75, .75]) ribbon(base, [[ax - uz * o, az + ux * o], [bx - uz * o, bz + ux * o]], .16, col('#d8d4cc'), false, 10);
    for (let s = 0; s < L; s += 2.4) ribbon(base, [[ax + ux * s - uz * 1.2, az + uz * s + ux * 1.2], [ax + ux * s + uz * 1.2, az + uz * s - ux * 1.2]], .3, col('#5d4c40'), false); } }
  for (const c of [5, 4, 3, 2, 1, 0]) for (const r of roads) if (r.cls === c) onto(r, () => ribbon(top, r.pts, r.w, r.fl & 2 ? col('#a59a84') : KA[c]));
  for (const c of corners) fan(top, fillet(c.N, c.A, c.B, c.th, 0, c.R), KA[c.mc]);
  for (const [x, z, h] of slots) { const ux = Math.sin(h), uz = Math.cos(h); ribbon(top, [[x - uz * 1.35 - ux * 2.4, z + ux * 1.35 - uz * 2.4], [x - uz * 1.35 + ux * 2.4, z + ux * 1.35 + uz * 2.4]], .12, WH, false); }
  /* oznake: črte se prekinejo tam, kjer točka leži na drugi cesti */
  const other = (s, x, z, m) => { const a = nodes[s.a], b = nodes[s.b], ux = (b.x - a.x) / s.len, uz = (b.z - a.z) / s.len, l = segGrid.get(key(Math.floor(x / CELL) + 99, Math.floor(z / CELL) + 99)); if (l) for (const q of l) { if (q.r === s.r || q.r.cls > 4 || (q.r.fl & 12) !== (s.r.fl & 12)) continue; const c = nodes[q.a], d = nodes[q.b], ex = d.x - c.x, ez = d.z - c.z, L = q.len || 1, sh = q.a === s.a || q.a === s.b || q.b === s.a || q.b === s.b; if (sh && Math.abs(ex * ux + ez * uz) / L > .8) continue; const t = clamp(((x - c.x) * ex + (z - c.z) * ez) / (L * L), 0, 1); if (hyp(c.x + ex * t - x, c.z + ez * t - z) < q.r.w / 2 + m) return true; } return false; };
  for (const r of roads) if (r.cls <= 3) { Br.road = r; let acc = 0; for (const s of segs.of.get(r) || []) { const a = nodes[s.a], b = nodes[s.b], ux = (b.x - a.x) / s.len, uz = (b.z - a.z) / s.len, w = r.w, at = (t, d) => [a.x + ux * t - uz * d, a.z + uz * t + ux * d];
    if ((!r.one || r.cls === 0) && w > 5) for (let k = Math.floor(acc / 6); k * 6 < acc + s.len; k++) { const p = Math.max(0, k * 6 - acc), e = Math.min(k * 6 + 3 - acc, s.len); if (e - p < .1 || other(s, ...at((p + e) / 2, 0), 1.6)) continue; ribbon(top, [at(p, 0), at(e, 0)], .15, WH, false); }
    const n = Math.max(1, Math.ceil(s.len / 4)); for (const o of [-1, 1]) { const d = o * (w / 2 - .3); let st = -1; for (let i = 0; i <= n; i++) { const okk = i < n && !other(s, ...at(s.len * (i + .5) / n, d), 2.2); if (okk && st < 0) st = i; if (!okk && st >= 0) { ribbon(top, [at(s.len * st / n, d), at(s.len * i / n, d)], .13, WH, false, 10); st = -1; } } } acc += s.len; } } Br.road = null;
  World.yields = []; nodes.forEach((N, i) => { const l = arms[i]; if (l.length < 3 || Br.up(N.x, N.z, 1)) return; const m = Math.min(...l.map(a => a.s.r.cls)); if (m > 3) return; const M = l.filter(a => a.s.r.cls === m); if (M.length < 2) return;
    for (const A of l) { if (A.s.r.cls <= m || A.s.r.cls > 4 || A.s.r.fl & 14) continue; const W = M[0], sn = Math.abs(A.ux * W.uz - A.uz * W.ux), cs = Math.abs(A.ux * W.ux + A.uz * W.uz); if (sn < .4) continue; const d = (W.w / 2 + A.w / 2 * cs) / sn + 1.1, rx = A.uz, rz = -A.ux; if (d > A.s.len) continue; const x = N.x + A.ux * d, z = N.z + A.uz * d, h = A.w / 2 - .25; if (!A.s.r.one) ribbon(top, [[x + rx * .2, z + rz * .2], [x + rx * h, z + rz * h]], .42, WH, false); World.yields.push([x + A.ux * 1.2 + rx * (h + 1.1), z + A.uz * 1.2 + rz * (h + 1.1), Math.atan2(A.ux, A.uz)]); } });
  for (const r of roads) if (r.cls >= 2 && r.cls <= 4 && town(r) && !(r.fl & 14)) { let acc = 20; for (let i = 1; i < r.pts.length; i++) { const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = hyp(bx - ax, bz - az) || 1; for (; acc < L; acc += 46) { const o = r.w * .22, x = lerp(ax, bx, acc / L) - (bz - az) / L * o, z = lerp(az, bz, acc / L) + (bx - ax) / L * o; for (const [q, k] of [[.36, col('#35363a')], [.28, col('#5a5957')]]) for (let j = 0; j < 14; j++) { const a = j / 14 * TAU, b = (j + 1) / 14 * TAU; pc(top, x, z).flat(x, z, x + Math.cos(a) * q, z + Math.sin(a) * q, x + Math.cos(b) * q, z + Math.sin(b) * q, k); } } acc -= L; } } // jaški
  for (const r of Br.bridges) if (r.cls <= 5) { Br.road = r; const n = r.pts.length; for (const [p, q] of [[r.pts[0], r.pts[1]], [r.pts[n - 1], r.pts[n - 2]]]) { const L = hyp(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / L, uz = (q[1] - p[1]) / L, h = r.w / 2; ribbon(top, [[p[0] + ux * .25 - uz * h, p[1] + uz * .25 + ux * h], [p[0] + ux * .25 + uz * h, p[1] + uz * .25 - ux * h]], .24, col('#2f3034'), false); } Br.road = null; } // dilatacije
  const wm = World.water = new THREE.Mesh(water.build(), new THREE.MeshPhongMaterial({ vertexColors: true, envMap: env, reflectivity: .3, shininess: 120, specular: 0x99aabb, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -40 })); pull(wm.material); wm.renderOrder = -16; wm.receiveShadow = true; wm.frustumCulled = false; scene.add(wm);
  World.wt = { value: 0 }; const rmat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x30363a, transparent: true, opacity: .88, side: THREE.DoubleSide });
  Gfx.water(rmat);
  const rv = World.river = new THREE.Mesh(river.build(), rmat); rv.frustumCulled = false; rv.receiveShadow = true; scene.add(rv);

  /* fasade: spodnja vrsta so izložbe, nad njo okna s polkni */
  const FS = low ? 1024 : 2048, cw = cv(FS), ce = cv(FS), w2 = cw.getContext('2d'), e2 = ce.getContext('2d'); w2.scale(FS / 512, FS / 512); e2.scale(FS / 512, FS / 512); w2.fillStyle = '#fff'; w2.fillRect(0, 0, 512, 512); e2.fillStyle = '#000'; e2.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1400; i++) { w2.fillStyle = srnd() < .5 ? 'rgba(90,70,50,.035)' : 'rgba(255,255,255,.2)'; w2.fillRect(srnd() * 512, srnd() * 512, 6 + srnd() * 26, 3 + srnd() * 10); }
  const LIT = ['#ffc66e', '#ffb457', '#ffdf9e', '#ffe9c0', '#cfe6ee'];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const X = i * 64, Y = j * 64, lit = srnd() < .42;
    if (j === 7) { const door = i % 4 === 2; w2.fillStyle = '#6b5a4c'; w2.fillRect(X + (door ? 18 : 6), Y + (door ? 12 : 15), door ? 28 : 52, door ? 52 : 40); w2.fillStyle = door ? '#5a3d2b' : '#3e5661'; w2.fillRect(X + (door ? 21 : 9), Y + (door ? 15 : 18), door ? 22 : 46, door ? 49 : 34); if (!door) { w2.fillStyle = 'rgba(255,255,255,.2)'; w2.beginPath(); w2.moveTo(X + 9, Y + 18); w2.lineTo(X + 34, Y + 18); w2.lineTo(X + 9, Y + 46); w2.fill(); w2.fillStyle = ['#b5483a', '#3f6b57', '#c99a3f', '#7a4b57'][i % 4]; w2.fillRect(X + 4, Y + 8, 56, 8); if (srnd() < .7) { e2.fillStyle = spick(LIT); e2.fillRect(X + 9, Y + 18, 46, 34); } } continue; }
    const x = X + 20, y = Y + 14, sh = i % 3 === 1; if (sh) { w2.fillStyle = ['#5f7a5a', '#7b5a42'][j % 2]; w2.fillRect(x - 13, y, 11, 35); w2.fillRect(x + 26, y, 11, 35); w2.fillStyle = 'rgba(0,0,0,.18)'; for (let q = 0; q < 8; q++) { w2.fillRect(x - 12, y + 2 + q * 4, 9, 1.4); w2.fillRect(x + 27, y + 2 + q * 4, 9, 1.4); } }
    w2.fillStyle = '#f7f3ea'; w2.fillRect(x - 3, y - 4, 30, 43); w2.fillStyle = 'rgba(60,45,35,.35)'; w2.fillRect(x - 3, y - 5, 30, 1.6); w2.fillStyle = spick(['#48606e', '#53707e', '#3d5462']); w2.fillRect(x, y, 24, 35); w2.fillStyle = 'rgba(255,255,255,.25)'; w2.beginPath(); w2.moveTo(x, y); w2.lineTo(x + 15, y); w2.lineTo(x, y + 21); w2.fill();
    if (srnd() < .55) { w2.fillStyle = 'rgba(250,246,236,.6)'; w2.fillRect(x, y, 5, 35); w2.fillRect(x + 19, y, 5, 35); } w2.fillStyle = '#f7f3ea'; w2.fillRect(x + 11, y, 2, 35); w2.fillRect(x, y + 11, 24, 1.6); w2.fillStyle = '#c0b5a4'; w2.fillRect(x - 5, y + 38, 34, 3.5); w2.fillStyle = 'rgba(0,0,0,.14)'; w2.fillRect(x - 5, y + 41.5, 34, 2.5);
    if (lit) { e2.fillStyle = spick(LIT); e2.fillRect(x, y, 11, 35); e2.fillRect(x + 13, y, 11, 35); }
  }
  const bMat = World.bMat = new THREE.MeshLambertMaterial({ map: tex(cw, true), emissiveMap: tex(ce, true), emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true }); Gfx.facade(bMat);
  const rc = cv(256), r2 = rc.getContext('2d'); r2.fillStyle = '#c9c9c9'; r2.fillRect(0, 0, 256, 256); for (let j = 0; j < 8; j++) for (let i = 0; i < 12; i++) { const v = 205 + srnd() * 50 | 0, x = (i + (j % 2) / 2) * 256 / 12; r2.fillStyle = `rgb(${v},${v - 4},${v - 8})`; r2.fillRect(x + 1, j * 32, 256 / 12 - 2, 30); if (x > 235) r2.fillRect(x - 256 + 1, j * 32, 256 / 12 - 2, 30); r2.fillStyle = 'rgba(40,20,15,.34)'; r2.fillRect(0, j * 32 + 28, 256, 4); }
  const roofMat = new THREE.MeshLambertMaterial({ map: tex(rc, true), vertexColors: true, side: THREE.DoubleSide });

  /* stavbe */
  const HOUSE = ['#f1e6cf', '#f5efe2', '#efd9a8', '#ecc98f', '#f0dcc6', '#e9e4da', '#dfe4d2', '#f3e1b9', '#e7c7a6', '#d9dfe0', '#f2cfae'].map(col), TOWNH = ['#f0d48c', '#f5ecd6', '#9fb48d', '#e9c98a', '#f1e2c4', '#e6b796', '#e8e6de', '#d8b27a', '#efc7a8'].map(col);
  const ROOF = ['#a3604a', '#97573f', '#ab6b50', '#8a4f41', '#9a6350', '#7d5044'].map(col), DARK = ['#6f5a52', '#5f5552', '#7a6257'].map(col), FLAT = ['#858079', '#958e85', '#77757a'].map(col), IND = ['#d9d9d3', '#c2ccd1', '#dcd3c4', '#b9c4bd', '#e6e2d8'].map(col), stone = col('#a59a8b'), gold = col('#e6b84a'), dkm = col('#37343a');
  const CH = 290, chunks = new Map(), chunk = (x, z) => { const i = Math.floor(x / CH), j = Math.floor(z / CH), k = i + ',' + j; if (!chunks.has(k)) chunks.set(k, { g: new Geo(), r: new Geo(), x: (i + .5) * CH, z: (j + .5) * CH, t: Array.from({ length: 11 }, () => []) }); return chunks.get(k); }; const bank = Br.build(chunk, { low });
  const quad = (g, a, c, y0, y1, nx, nz, k, u0, u1, v0, v1) => { const kb = shade(k, .74), A = [a[0], y0, a[1]], B = [c[0], y0, c[1]], C = [c[0], y1, c[1]], D = [a[0], y1, a[1]]; g.tri(A, B, C, nx, 0, nz, k, [u0, v0], [u1, v0], [u1, v1], [kb, kb, k]); g.tri(A, C, D, nx, 0, nz, k, [u0, v0], [u1, v1], [u0, v1], [kb, k, k]); };
  const saddle = (c, q, y, sl, k, wall, hip, ov, keep) => { // dvokapnica ali štirikapnica z napuščem
    if (!keep && hyp(q[1][0] - q[0][0], q[1][1] - q[0][1]) < hyp(q[2][0] - q[1][0], q[2][1] - q[1][1])) q = [q[1], q[2], q[3], q[0]];
    const L = hyp(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1, S = hyp(q[2][0] - q[1][0], q[2][1] - q[1][1]) || 1, ux = (q[1][0] - q[0][0]) / L, uz = (q[1][1] - q[0][1]) / L, nx = (q[3][0] - q[0][0]) / S, nz = (q[3][1] - q[0][1]) / S, rh = Math.min(S / 2 * sl, 14), P = (s, t, h) => [q[0][0] + ux * s + nx * t, y + h, q[0][1] + uz * s + nz * t], dy = -ov * sl, e = hip ? Math.min(S / 2, L * .42) : -ov;
    const A = P(-ov, -ov, dy), B = P(L + ov, -ov, dy), C = P(L + ov, S + ov, dy), D = P(-ov, S + ov, dy), R0 = P(e, S / 2, rh), R1 = P(L - e, S / 2, rh); c.r.roof(A, B, R1, k); c.r.roof(A, R1, R0, k); c.r.roof(C, D, R0, k); c.r.roof(C, R0, R1, k);
    if (hip) { c.r.roof(B, C, R1, k); c.r.roof(D, A, R0, k); } else { c.g.tri(P(L, 0, 0), P(L, S, 0), P(L, S / 2, rh), ux, 0, uz, wall); c.g.tri(P(0, 0, 0), P(0, S, 0), P(0, S / 2, rh), -ux, 0, -uz, wall); }
    return { at: (s, t) => P(L * s, S * t, 0), rh, L, S, P, e, hip, ov, sl, dy };
  };
  const lidarRoof = (c, b, wall, roof, y1) => { // sestavljene strehe: izmerjene ravne strešine, odrezane po slemenih
    const { nx, nz, pl, lb, a } = b.rf, p = b.p, ux = Math.sin(a), uz = Math.cos(a), n = p.length; let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9; for (const [x, z] of p) { const s = x * ux + z * uz, t = -x * uz + z * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const ds = (s1 - s0) / (nx - 1), dt = (t1 - t0) / (nz - 1), PH = (l, s, t) => pl[l * 3] / 1000 * (s - s0) + pl[l * 3 + 1] / 1000 * (t - t0) + pl[l * 3 + 2] / 100, node = [], R = c.r;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let s = s0 + i * ds, t = t0 + j * dt; const x = s * ux - t * uz, z = s * uz + t * ux; let st = inPoly(x, z, p) ? 1 : 0; if (!st) { let bd = 1e9, bx, bz; for (let k = 0, m = n - 1; k < n; m = k++) { const ax = p[m][0], az = p[m][1], ex = p[k][0] - ax, ez = p[k][1] - az, q = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1), X = ax + ex * q, Z = az + ez * q, l = hyp(X - x, Z - z); if (l < bd) { bd = l; bx = X; bz = Z; } } if (bd < 1.95) { s = bx * ux + bz * uz; t = -bx * uz + bz * ux; st = 2; } } node.push({ s, t, st, l: lb.charCodeAt(j * nx + i) - 48 - (lb.charCodeAt(j * nx + i) > 91 ? 5 : 0) }); }
    const V = (q, l) => [q.s * ux - q.t * uz, b.y + PH(l, q.s, q.t) + .04, q.s * uz + q.t * ux], face = (q, l) => { const gs = pl[l * 3], gt = pl[l * 3 + 1], f = Math.abs(gs) > Math.abs(gt) ? v => [v.t * .5, v.s * .62] : v => [v.s * .5, v.t * .62]; for (let i = 2; i < q.length; i++) { const A = q[0], B = q[i - 1], C = q[i]; if (Math.abs((B.s - A.s) * (C.t - A.t) - (C.s - A.s) * (B.t - A.t)) > .002) R.tri(V(A, l), V(B, l), V(C, l), 0, 1, 0, roof, f(A), f(B), f(C)); } };
    const cut = (q, f) => { const o = []; for (let i = 0; i < q.length; i++) { const A = q[i], B = q[(i + 1) % q.length], a = f(A), e = f(B); if (a >= 0) o.push(A); if (a * e < 0) { const k = a / (a - e); o.push({ s: lerp(A.s, B.s, k), t: lerp(A.t, B.t, k) }); } } return o; };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = [node[j * nx + i], node[j * nx + i + 1], node[(j + 1) * nx + i + 1], node[(j + 1) * nx + i]]; if (q.some(v => !v.st) || q.every(v => v.st === 2)) { if (q.filter(v => v.st).length === 3) { const w = q.filter(v => v.st); if (w.some(v => v.st === 1)) face(w, w.find(v => v.st === 1).l); } continue; }
      const L = [...new Set(q.map(v => v.l))]; if (L.length === 1) { face(q, L[0]); continue; }
      if (L.length === 2) { const [A, B] = L, f = v => PH(A, v.s, v.t) - PH(B, v.s, v.t), g = q.map(f), mn = Math.min(...g), mx = Math.max(...g); if (mn < 0 && mx > 0) { let sg = 0; q.forEach((v, k) => sg += v.l === A ? g[k] : -g[k]); const h = sg > 0 ? f : v => -f(v); face(cut(q, h), A); face(cut(q, v => -h(v)), B); continue; } if (Math.min(Math.abs(mn), Math.abs(mx)) < .25) { face(q, q.filter(v => v.l === A).length >= 2 ? A : B); continue; } }
      const P = q.map(v => V(v, v.l)); let gap = 0; for (const v of q) for (const l of L) gap = Math.max(gap, Math.abs(PH(l, v.s, v.t) - PH(v.l, v.s, v.t)));
      if (gap < 1.1) { const u = q.map(v => [v.s * .5, v.t * .62]); R.tri(P[0], P[1], P[2], 0, 1, 0, roof, u[0], u[1], u[2]); R.tri(P[0], P[2], P[3], 0, 1, 0, roof, u[0], u[2], u[3]); }
      else { const lo = L.reduce((a, l) => PH(l, q[0].s, q[0].t) < PH(a, q[0].s, q[0].t) ? l : a), hi = L.find(l => l !== lo); face(q, lo); // prava stopnica med strehama: navpičen zid
        for (let e = 0; e < 4; e++) { const A = q[e], B = q[(e + 1) % 4]; if (A.l === lo || B.l === lo) continue; const a = V(A, lo), d = V(B, lo), u = V(A, A.l), w = V(B, B.l); for (const s of [1, -1]) { c.g.tri(a, d, w, 0, .3, s, wall); c.g.tri(a, w, u, 0, .3, s, wall); } } } }
    const H = (x, z) => { const s = x * ux + z * uz, t = -x * uz + z * ux, i = clamp(Math.round((s - s0) / ds), 0, nx - 1), j = clamp(Math.round((t - t0) / dt), 0, nz - 1); return b.y + PH(node[j * nx + i].l, s, t); };
    for (let i = 0; i < n; i++) { const A = p[i], E = p[(i + 1) % n], l = hyp(E[0] - A[0], E[1] - A[1]); if (l < .1) continue; const nx = (E[1] - A[1]) / l, nz = -(E[0] - A[0]) / l, m = Math.ceil(l / 1.3), I = q => [q[0] - nx * .3, q[1] - nz * .3]; for (let k = 0; k < m; k++) { const q = [lerp(A[0], E[0], k / m), lerp(A[1], E[1], k / m)], r = [lerp(A[0], E[0], (k + 1) / m), lerp(A[1], E[1], (k + 1) / m)], hq = Math.max(y1, H(...I(q))) + .05, hr = Math.max(y1, H(...I(r))) + .05; if (hq > y1 + .06 || hr > y1 + .06) { const a = [q[0], y1, q[1]], e = [r[0], y1, r[1]], f = [r[0], hr, r[1]], g = [q[0], hq, q[1]]; c.g.tri(a, e, f, nx, 0, nz, wall); c.g.tri(a, f, g, nx, 0, nz, wall); } } }
  };
  const inset = (p, d) => { const n = p.length, o = []; for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], l1 = hyp(b[0] - a[0], b[1] - a[1]) || 1, l2 = hyp(c[0] - b[0], c[1] - b[1]) || 1, n1 = [-(b[1] - a[1]) / l1, (b[0] - a[0]) / l1], n2 = [-(c[1] - b[1]) / l2, (c[0] - b[0]) / l2]; let mx = n1[0] + n2[0], mz = n1[1] + n2[1]; const m = mx * n1[0] + mz * n1[1]; if (m < .25) return null; o.push([b[0] + mx / m * d, b[1] + mz / m * d]); } if (d > 0) for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((o[j][0] - o[i][0]) * (p[j][0] - p[i][0]) + (o[j][1] - o[i][1]) * (p[j][1] - p[i][1]) < 0) return null; } return o; };
  const cap = (g, p, y, k, roof) => { const v = p.map(q => new THREE.Vector2(q[0], q[1])); for (const f of THREE.ShapeUtils.triangulateShape(v, [])) { const t = f.map(i => [v[i].x, y, v[i].y]); roof ? g.roof(...t, k) : g.tri(...t, 0, 1, 0, k); } };
  const lathe = (g, pr, s, k, x, y, z, n = 10) => { const t = new THREE.LatheGeometry(pr.map(q => new THREE.Vector2(q[0] * s, q[1] * s)), n); g.add(t, k, M4(x, y, z)); };
  const onion = (g, x, y, z, s, k) => { lathe(g, [[.62, 0], [.5, .16], [.42, .3], [.6, .5], [.62, .72], [.4, .95], [.18, 1.08], [.2, 1.2], [.27, 1.34], [.14, 1.5], [.03, 1.75], [.01, 2.3]], s, k, x, y, z); g.add(new THREE.SphereGeometry(.05 * s, 6, 5), gold, M4(x, y + 2.3 * s, z)); g.add(box(.02 * s, .22 * s, .02 * s), gold, M4(x, y + 2.42 * s, z)); };
  const tower = (g, x, z, y, s, H, k, ry) => { g.add(box(s, H, s), k, M4(x, y + H / 2, z, 0, ry)); g.add(box(s + .7, .5, s + .7), shade(k, .9), M4(x, y + H, z, 0, ry)); g.add(box(s + .3, .35, s + .3), shade(k, .9), M4(x, y + H - 6, z, 0, ry)); for (let i = 0; i < 4; i++) { const a = ry + i * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a); g.add(box(1.2, 2.6, .16), dkm, M4(x + dx * s / 2, y + H - 3, z + dz * s / 2, 0, a)); g.add(new THREE.CylinderGeometry(.85, .85, .14, 14), col('#f4f0e4'), M4(x + dx * (s / 2 + .06), y + H - 7.6, z + dz * (s / 2 + .06), Math.PI / 2, 0, -a)); } };
  for (const b of blds) {
    const c = chunk(b.cx, b.cz), g = c.g, p = b.p, n = p.length, h = b.h, ty = b.ty, o = obb(p), rect = b.a / o.a, y0 = b.y - (p.some(q => Br.wet(q[0], q[1], 7)) ? 3 : .6), y1 = b.y + h;
    if (ty === 11) { const q = p.map(v => [v[0], v[1]]); cap(g, q, y1, col('#e8e4da')); for (let i = 0; i < n; i++) { const a = p[i], e = p[(i + 1) % n], l = hyp(e[0] - a[0], e[1] - a[1]) || 1; quad(g, a, e, y1 - .6, y1, (e[1] - a[1]) / l, -(e[0] - a[0]) / l, col('#d8663a'), 0, 0, 0, 0); } for (const v of o.q) g.add(box(.3, h, .3), col('#b9b5ae'), M4(lerp(v[0], b.cx, .18), b.y + h / 2, lerp(v[1], b.cz, .18))); continue; }
    const wall = ty === 4 ? col('#edc777') : ty === 12 ? col('#efd488') : ty === 2 ? col('#f6f0e0') : ty === 3 ? col('#cdbb9c') : ty === 8 ? spick(IND) : ty === 9 ? spick(TOWNH) : ty === 6 ? spick([col('#8a6a4c'), col('#e6dcc8'), col('#9b7a58')]) : ty === 10 ? col('#dfeae4') : spick(HOUSE);
    const roof = b.rc || (ty === 6 ? spick([...ROOF, ...DARK]) : srnd() < .84 ? spick(ROOF) : spick(DARK)), rf = b.rf, shop = ty === 9 || ty === 12 || (ty === 8 && b.a < 700), blank = ty === 5 || ty === 6 || ty === 2 || ty === 10 || b.a < 34, fl = blank ? 0 : Math.max(1, Math.round(h / 3.1)), ou = (srnd() * 8 | 0) / 8, ov = shop ? 0 : (1 + (srnd() * Math.max(1, 7 - fl) | 0)) / 8; let long = 0, li = 0; b.D = { wall, roof, fl, ou, shop, y0, y1, o, sad: null };
    for (let i = 0; i < n; i++) { const a = p[i], e = p[(i + 1) % n], l = hyp(e[0] - a[0], e[1] - a[1]); if (l < .05) continue; if (l > long) { long = l; li = i; } const nx = (e[1] - a[1]) / l, nz = -(e[0] - a[0]) / l, wn = fl ? Math.round(l / (ty === 8 && b.a > 900 ? 5 : 3)) : 0;
      quad(g, a, e, y0, y1, nx, nz, wall, ou, ou + wn / 8, ov, ov + (wn ? fl : 0) / 8); if (ty === 4) { const s = .14; quad(g, [a[0] + nx * s, a[1] + nz * s], [e[0] + nx * s, e[1] + nz * s], y0, b.y + 2.3, nx, nz, stone, 0, 0, 0, 0); } }
    if ((ty === 1 || ty === 5) && long > 3) { const a = p[li], e = p[(li + 1) % n], t = .25 + srnd() * .5, nx = (e[1] - a[1]) / long, nz = -(e[0] - a[0]) / long, w = ty === 5 ? 2.4 : 1.05, x = lerp(a[0], e[0], t), z = lerp(a[1], e[1], t); b.D.door = [x, z, nx, nz, w, Math.max(b.y, ground(x, z))]; g.add(box(w, 2.15, .12), ty === 5 ? spick([col('#e8e4da'), col('#8d9696'), col('#7b5a42')]) : spick([col('#6a452f'), col('#4d5b52'), col('#efe9dc')]), M4(x + nx * .03, Math.max(b.y, ground(x, z)) + 1.05, z + nz * .03, 0, Math.atan2(nx, nz))); }
    if (ty === 3) { const v = inset(p, -.4) || p; for (let i = 0; i < n; i++) { const a = v[i], e = v[(i + 1) % n]; c.r.roof([a[0], y1, a[1]], [e[0], y1, e[1]], [b.cx, y1 + 6, b.cz], roof); } continue; }
    if (rf && rf.t < 6) { // izmerjena streha iz lidarja
      const ux = Math.sin(rf.a), uz = Math.cos(rf.a); let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9; for (const [x, z] of p) { const s = x * ux + z * uz, t = -x * uz + z * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); } const Q = (s, t) => [s * ux - t * uz, s * uz + t * ux];
      if (rf.t === 0) { cap(g, p, y1 - .45, b.rc && ty !== 9 ? shade(b.rc, .9) : spick(FLAT)); if (b.a > 500) for (let i = 0; i < Math.min(9, b.a / 500); i++) { const x = lerp(b.x0, b.x1, .15 + srnd() * .7), z = lerp(b.z0, b.z1, .15 + srnd() * .7); if (inPoly(x, z, p)) g.add(box(2 + srnd() * 3, 1.4, 2 + srnd() * 2), FLAT[1], M4(x, y1 + .2, z, 0, o.h)); } }
      else if (rf.t < 4) { const S = t1 - t0, f = b.D.sad = saddle(c, [Q(s0, t0), Q(s1, t0), Q(s1, t1), Q(s0, t1)], y1, rf.rise / (S / 2), roof, wall, rf.t === 3, ty === 5 ? .2 : .38, 1);
        if (ty === 1 || ty === 9 || (ty === 7 && b.a < 700)) for (let i = 0; i < (b.a > 220 ? 2 : 1); i++) { const q = f.at(.3 + i * .35 + srnd() * .15, .42), y = y1 + f.rh * .84; g.add(box(.6, 1.7, .6), srnd() < .5 ? col('#a8674f') : col('#d9d2c6'), M4(q[0], y + .45, q[2], 0, rf.a)); g.add(box(.75, .14, .75), stone, M4(q[0], y + 1.35, q[2], 0, rf.a)); }
        if (ty === 9 && f.L > 11 && f.rh > 3) for (const e of [.25, .5, .75]) for (const t of [.2, .8]) { const q = f.at(e, t); g.add(box(1.2, 1.1, 1.2), wall, M4(q[0], y1 + f.rh * .43, q[2], 0, rf.a)); g.add(box(1.5, .14, 1.5), roof, M4(q[0], y1 + f.rh * .43 + .6, q[2], 0, rf.a)); } }
      else { const top = v => y1 + rf.rise * clamp((v[0] * ux + v[1] * uz - s0) / (s1 - s0 || 1), 0, 1), v = p.map(q => new THREE.Vector2(q[0], q[1])); for (const f of THREE.ShapeUtils.triangulateShape(v, [])) c.r.roof(...f.map(i => [p[i][0], top(p[i]) + .05, p[i][1]]), roof); for (let i = 0; i < n; i++) { const a = p[i], e = p[(i + 1) % n], l = hyp(e[0] - a[0], e[1] - a[1]) || 1, nx = (e[1] - a[1]) / l, nz = -(e[0] - a[0]) / l, A = [a[0], y1, a[1]], B = [e[0], y1, e[1]], C = [e[0], top(e), e[1]], D = [a[0], top(a), a[1]]; g.tri(A, B, C, nx, 0, nz, wall); g.tri(A, C, D, nx, 0, nz, wall); } }
    }
    if (rf && rf.t === 8) { const m = (a, e) => [(a[0] + e[0]) / 2, y1 + rf.rise, (a[1] + e[1]) / 2], R0 = m(p[0], p[3]), R1 = m(p[1], p[2]), V = q => [q[0], y1, q[1]], br = col('#8a5140'); c.r.roof(V(p[0]), V(p[1]), R1, br); c.r.roof(V(p[0]), R1, R0, br); c.r.roof(V(p[2]), V(p[3]), R0, br); c.r.roof(V(p[2]), R0, R1, br); }
    if (rf && rf.t === 7) lidarRoof(c, b, wall, roof, y1);
    const flat = !(rf && rf.t !== 6) && hyp(b.cx - CENTER[0], b.cz - CENTER[1]) > 340 && ty === 8 && (b.a > 420 || rect < .8) || (ty === 7 && b.a > 260 && srnd() < .5);
    if (flat) { cap(g, p, y1 - .5, spick(FLAT)); if (b.a > 500) for (let i = 0; i < Math.min(7, b.a / 600); i++) { const x = lerp(b.x0, b.x1, .15 + srnd() * .7), z = lerp(b.z0, b.z1, .15 + srnd() * .7); if (inPoly(x, z, p)) g.add(box(2 + srnd() * 3, 1.4, 2 + srnd() * 2), FLAT[1], M4(x, y1 + .2, z, 0, o.h)); } }
    else if (rf && rf.t !== 6);
    else if (rect > .8 && b.a < 1500 && !rf) {
      const sl = ty === 9 || ty === 12 ? 1 : ty === 2 ? 1.25 : ty === 5 || ty === 10 ? .45 : ty === 7 || ty === 8 ? .42 : ty === 6 ? .85 : .78, f = b.D.sad = saddle(c, o.q, y1, sl, ty === 10 ? wall : roof, wall, ty === 12 || srnd() < (ty === 9 ? .5 : ty === 1 ? .22 : 0), ty === 5 ? .2 : .5);
      if (ty === 1 || ty === 9 || ty === 12) for (let i = 0; i < (ty === 1 ? 1 : 2); i++) { const q = f.at(.28 + i * .4 + srnd() * .15, .42); g.add(box(.6, 1.7, .6), col('#a8674f'), M4(q[0], y1 + f.rh * .84 + .45, q[2], 0, o.h)); g.add(box(.75, .14, .75), stone, M4(q[0], y1 + f.rh * .84 + 1.35, q[2], 0, o.h)); }
      if (ty === 1 && f.L > 9 && srnd() < .4) for (const t of [.2, .8]) { const q = f.at(.5, t); g.add(box(1.5, 1.2, 1.5), wall, M4(q[0], y1 + f.rh * .42, q[2], 0, o.h)); g.add(box(1.8, .14, 1.8), roof, M4(q[0], y1 + f.rh * .42 + .66, q[2], 0, o.h)); }
    } else { // sestavljen tloris: strešina po obodu in greben
      let d = 0, v = null; for (d of ty === 5 ? [1] : [5, 4, 3, 2.2, 1.4]) { v = inset(p, d); if (v) break; } const w = inset(p, -.4), sl = rf ? clamp(rf.rise * 1, .2, 1.2) : ty === 9 || ty === 4 ? .85 : .7;
      if (v && w) { const E = i => [w[i][0], y1 - .4 * sl, w[i][1]], I = i => [v[i][0], y1 + d * sl, v[i][1]]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; c.r.roof(E(i), E(j), I(j), roof); c.r.roof(E(i), I(j), I(i), roof); } cap(c.r, v, y1 + d * sl, roof, true); } else if (rect > .5 && b.a < 1500) b.D.sad = saddle(c, o.q, y1, .6, roof, wall, true, .3); else { World.noRoof = (World.noRoof || 0) + 1; cap(c.r, p, y1, roof, true); }
    }
    if (ty === 2) for (let i = 0; i < n; i++) { const a = p[i], e = p[(i + 1) % n], l = hyp(e[0] - a[0], e[1] - a[1]); if (l < 5) continue; const m = Math.floor(l / 4.5), nx = (e[1] - a[1]) / l, nz = -(e[0] - a[0]) / l; for (let k = 0; k < m; k++) { const t = (k + .5) / m, x = lerp(a[0], e[0], t) + nx * .04, z = lerp(a[1], e[1], t) + nz * .04, r = Math.atan2(nx, nz); g.add(box(1.5, 4.4, .06), col('#d9c9a4'), M4(x, b.y + 5.2, z, 0, r)); g.add(box(1.05, 3.9, .14), col('#3d4a5c'), M4(x, b.y + 5.2, z, 0, r)); g.add(new THREE.CylinderGeometry(.52, .52, .14, 12), col('#3d4a5c'), M4(x, b.y + 7.15, z, Math.PI / 2, 0, -r)); } }
    if (ty === 2) { // cerkve po fotografijah: igla sv. Jerneja, čebula sv. Marije, dva zvonika sv. Jožefa
      const T = CITY.towers.find(t => hyp(t[0] / 10 - b.cx, t[1] / 10 - b.cz) < 45 && inPoly(t[0] / 10, t[1] / 10, p)), TH = T && T[2] / 10;
      const q = o.l >= o.w ? o.q : [o.q[1], o.q[2], o.q[3], o.q[0]], m1 = [(q[0][0] + q[3][0]) / 2, (q[0][1] + q[3][1]) / 2], m2 = [(q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2], W = m1[0] < m2[0] ? m1 : m2, x = T ? T[0] / 10 : lerp(W[0], b.cx, .16), z = T ? T[1] / 10 : lerp(W[1], b.cz, .16), ry = o.h, H = b.y - .5;
      if (b.cz > 650 && b.cz < 750 && b.cx < 1700) { const st = col('#cdb894'); tower(g, x, z, H, 7.4, 34, st, ry); for (let i = 0; i < 4; i++) { const a = ry + i * Math.PI / 2, t = 3.7; g.add(new THREE.ConeGeometry(2.6, 5, 4), st, M4(x + Math.sin(a) * t * .55, H + 36, z + Math.cos(a) * t * .55, 0, ry + Math.PI / 4)); } g.add(new THREE.ConeGeometry(3, 21, 8), col('#565a60'), M4(x, H + 45, z)); g.add(box(.16, 2.6, .16), gold, M4(x, H + 56.5, z)); g.add(box(1.2, .16, .16), gold, M4(x, H + 57, z)); }
      else if (b.cx > 2300 && b.cx < 2500 && b.cz > 500) { const [a, e] = W === m1 ? [q[0], q[3]] : [q[1], q[2]]; for (const t of [.17, .83]) { const X = lerp(lerp(a[0], e[0], t), b.cx, .1), Z = lerp(lerp(a[1], e[1], t), b.cz, .1); tower(g, X, Z, H, 5, 22, wall, ry); onion(g, X, H + 22.2, Z, 4.4, dkm); } }
      else { const big = b.a > 250, s = big ? 6 : 3.4, t = TH && TH > h + 4 ? Math.max(h + 2, TH - s * 1.9) : big ? 21 : h + 3; tower(g, x, z, H, s, t, wall, ry); onion(g, x, H + t + .2, z, s * .86, dkm); }
    }
    if (ty === 12) { let q = p[0]; for (const v of p) if (hyp(v[0] - 1512, v[1] - 1100) < hyp(q[0] - 1512, q[1] - 1100)) q = v; const x = lerp(q[0], b.cx, .06), z = lerp(q[1], b.cz, .06); g.add(new THREE.CylinderGeometry(2.7, 2.7, h + 4.5, 8), wall, M4(x, b.y + (h + 4.5) / 2, z)); for (let k = 0; k < 8; k++) for (let f = 1; f < 5; f++) { const a = (k + .5) * TAU / 8; g.add(box(.85, 1.6, .1), col('#48606e'), M4(x + Math.sin(a) * 2.5, b.y + f * 3.3 + 1.2, z + Math.cos(a) * 2.5, 0, a)); } g.add(new THREE.CylinderGeometry(3.1, 3.1, .5, 8), col('#f8f3e6'), M4(x, b.y + h + 4.6, z)); onion(g, x, b.y + h + 4.8, z, 3.5, col('#6d5a58')); }
  }
  { const g = chunk(1385, 905).g, wall = col('#edc777'), white = col('#f8f3e6'), br = col('#8a4a3c'), Y = ground(1355, 915) - .5, ry = Math.atan2(GO[1][0] - GO[0][0], GO[1][1] - GO[0][1]);
    for (const [x, z, T] of [[1371, 882.8, 15.4], [1410.6, 895, 14.6], [1352.6, 912.2, 14.6]]) { const s = 8.4, u = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => [x + (Math.sin(ry) * a - Math.cos(ry) * e) * s / 2, z + (Math.cos(ry) * a + Math.sin(ry) * e) * s / 2]); if (area2(u) < 0) u.reverse();
      u.forEach((a, k) => { const e = u[(k + 1) % 4]; quad(g, a, e, Y, Y + T, (e[1] - a[1]) / s, -(e[0] - a[0]) / s, wall, 0, 2 / 8, 2 / 8, 7 / 8); g.add(box(.7, T, .7), white, M4(a[0], Y + T / 2, a[1], 0, ry)); });
      g.add(box(s + 1, .6, s + 1), white, M4(x, Y + T, z, 0, ry)); const f = (r1, r2, hh, y) => g.add(new THREE.CylinderGeometry(r1, r2, hh, 4), br, M4(x, y, z, 0, ry + Math.PI / 4)); f(2.2, 6.9, 2.8, Y + T + 1.7); g.add(box(2.8, 1.2, 2.8), wall, M4(x, Y + T + 3.7, z, 0, ry)); f(.1, 2.6, 1.8, Y + T + 5.2); g.add(new THREE.SphereGeometry(.28, 6, 5), gold, M4(x, Y + T + 6.3, z)); }
    g.add(new THREE.CylinderGeometry(5.4, 5.7, 12.4, 18), wall, M4(1397.8, Y + 6.2, 937.2)); g.add(new THREE.ConeGeometry(6.3, 6.6, 18), col('#8f4c3a'), M4(1397.8, Y + 15.6, 937.2)); for (let k = 0; k < 6; k++) g.add(box(.9, 1.5, .1), dkm, M4(1397.8 + Math.sin(k * 1.05) * 5.5, Y + 9, 937.2 + Math.cos(k * 1.05) * 5.5, 0, k * 1.05)); }

  // dimnika tovarne aluminija
  for (const [x, z] of [[62, 640], [84, 652]]) for (let i = 0; i < 6; i++) chunk(x, z).g.add(new THREE.CylinderGeometry(1.7 - i * .12, 1.82 - i * .12, 8, 12), i % 2 ? col('#f4efe6') : col('#c9503d'), M4(x, ground(x, z) + 4 + i * 8, z));

  /* rastje: 0 listavec, 1 smreka, 2 okroglo prirezano drevo, 3 svetilka, 4 grm, 5 trta, 6 sadno drevo, 7 palma */
  const tg = Array.from({ length: 11 }, () => new Geo()), bark = col('#6a5140');
  const blob = (t, r, x, y, z, hex, sy = .9) => { const q = new THREE.IcosahedronGeometry(r, 1), a = q.attributes.position; for (let i = 0; i < a.count; i++) { const X = a.getX(i), Y = a.getY(i), Z = a.getZ(i), k = 1 + .13 * Math.sin(X * 5.1 / r + y) * Math.sin(Y * 4.7 / r + x) + .1 * Math.sin(Z * 6.3 / r + z + Y * 3 / r); a.setXYZ(i, X * k, Y * k * sy, Z * k); const L = Math.sqrt(X * X + Y * Y + Z * Z) || 1; q.attributes.normal.setXYZ(i, X / L, Y / L, Z / L); } const c = col(hex), s = t.c.length, p = t.p.length; t.add(q, c, M4(x, y, z)); for (let i = s, j = p; i < t.c.length; i += 3, j += 3) { const v = clamp(.62 + (t.p[j + 1] - y + r) / (2 * r) * .55, .5, 1.2); t.c[i] *= v; t.c[i + 1] *= v; t.c[i + 2] *= v; } };
  const cardK = low ? .6 : 1; // listje: kartice s sliko listov okoli temnega jedra
  tg[0].add(new THREE.CylinderGeometry(.075, .17, 3.1, 7), bark, M4(0, 1.5, 0)); for (const [x, z, a, b] of [[.45, .2, .2, -.5], [-.4, -.25, -.2, .45], [.05, -.45, -.5, -.1]]) tg[0].add(new THREE.CylinderGeometry(.045, .09, 1.7, 5), bark, M4(x, 3, z, a, 0, b)); Gfx.crown(tg[0], 0, 4.45, 0, 1.95, 40 * cardK | 0, 1.75, '#55713a'); Gfx.crown(tg[0], 1.15, 3.55, .5, 1.2, 17 * cardK | 0, 1.35, '#506b36'); Gfx.crown(tg[0], -1, 3.7, -.7, 1.2, 17 * cardK | 0, 1.35, '#5e7a42'); Gfx.crown(tg[0], -.35, 5.55, .45, 1.05, 14 * cardK | 0, 1.25, '#5f7b45'); Gfx.crown(tg[0], .75, 5, -.75, 1.05, 14 * cardK | 0, 1.25, '#4f6a37');
  tg[10].add(new THREE.CylinderGeometry(.06, .13, 3.4, 6), col('#b9b2a2'), M4(0, 1.7, 0)); for (const [x, y, z, r, k] of [[0, 2.9, 0, .95, '#6b8347'], [.25, 4.1, .15, 1.15, '#637c42'], [-.25, 5.2, -.2, 1, '#6f894b'], [.1, 6.2, .1, .72, '#78924f']]) Gfx.crown(tg[10], x, y, z, r, 17 * cardK | 0, 1.15, k, 1.05);
  tg[1].add(new THREE.CylinderGeometry(.13, .22, 2, 5), bark, M4(0, 1, 0)); Gfx.spruce(tg[1]);
  tg[2].add(new THREE.CylinderGeometry(.08, .11, 2.3, 6), bark, M4(0, 1.15, 0)); Gfx.crown(tg[2], 0, 3, 0, 1.2, 34 * cardK | 0, .95, '#526f3b', .9);
  tg[3].add(new THREE.CylinderGeometry(.06, .1, 6.4, 6), col('#5b6668'), M4(0, 3.2, 0)); tg[3].add(box(1.7, .09, .1), col('#5b6668'), M4(.8, 6.35, 0)); tg[3].add(box(.7, .12, .28), col('#fff0cc'), M4(1.5, 6.28, 0));
  Gfx.crown(tg[4], 0, .5, 0, .78, 27 * cardK | 0, .74, '#4c6535', .8); Gfx.crown(tg[4], .65, .4, .1, .58, 18 * cardK | 0, .62, '#546f3d', .8);
  tg[5].add(box(.07, 1.7, .07), bark, M4(-1.8, .85, 0)); blob(tg[5], .5, -1, 1.1, 0, '#6f9a3f'); blob(tg[5], .5, 0, 1.15, 0, '#7ba447'); blob(tg[5], .5, 1, 1.1, 0, '#6f9a3f');
  tg[6].add(new THREE.CylinderGeometry(.09, .14, 1.5, 5), bark, M4(0, .75, 0)); Gfx.crown(tg[6], 0, 2.3, 0, 1.2, 32 * cardK | 0, 1, '#718a4a', .85);
  for (let i = 0; i < 6; i++) tg[7].add(new THREE.CylinderGeometry(.17, .22, 1.35, 6), col(i % 2 ? '#a07d56' : '#8d6c4a'), M4(Math.sin(i * .22) * .5, .65 + i * 1.28, 0));
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, c = Math.cos(a), s = Math.sin(a), k = col(i % 2 ? '#5d9a4a' : '#4c8740'), b0 = .47; let q = [b0, 7.9, 0], w0 = .15; for (let j = 1; j <= 4; j++) { const r = j * .85, y = 7.9 + .55 * j - .28 * j * j, wd = [.15, .5, .55, .4, .04][j], e = [b0 + c * r, y, s * r], L = [-s, c]; const P = (v, w) => [v[0] + L[0] * w, v[1], v[2] + L[1] * w]; for (const u of [1, -1]) { tg[7].tri(P(q, w0), P(q, -w0), P(e, wd), 0, u, 0, k); tg[7].tri(P(q, -w0), P(e, wd), P(e, -wd), 0, u, 0, k); } q = e; w0 = wd; } }
  tg[8].add(new THREE.CylinderGeometry(.2, .26, 2.4, 3, 1, true), bark, M4(0, 1.2, 0)); { const q = new THREE.IcosahedronGeometry(2.35, 0); q.scale(1, .92, 1); const s = tg[8].c.length, p = tg[8].p.length; tg[8].add(q, col('#517636'), M4(0, 4.1, 0)); for (let i = s, j = p; i < tg[8].c.length; i += 3, j += 3) { const v = .62 + (tg[8].p[j + 1] - 1.9) / 4.6 * .55; for (const e of [0, 1, 2]) tg[8].c[i + e] *= v; } }
  tg[9].add(new THREE.ConeGeometry(1.95, 8.2, 5, 1, true), col('#33583d'), M4(0, 5.1, 0));
  const ok = (x, z, m = 1.5) => !roadHit(x, z, m) && !hitB(x, z, 1.8), put = (k, x, z, s, a = srnd() * TAU, sy = 0, lum = 0) => chunk(x, z).t[k].push([x, z, s, a, sy, lum]);
  { const b = atob(TREES), N = b.length / 6, B = i => b.charCodeAt(i); for (let i = 0; i < N; i++) { if (low && i % 2) continue; const o = i * 6, x = MX0 + (B(o) + B(o + 1) * 256) / 8, z = MZ0 + (B(o + 2) + B(o + 3) * 256) / 8, h = B(o + 4) / 5, v = B(o + 5), t = v >> 6, lum = (v & 63) * 3; if (hyp(x - VEN.x, z - VEN.z) < 29 || Br.over(x, z, 2) || Br.wet(x, z, .8) || roadHit(x, z, .4, 5) || (t !== 1 && h < 4 && hitB(x, z, .6))) continue;
    if (t === 2) put(4, x, z, clamp(h / 1.5, .6, 1.9), undefined, 0, lum); else if (t === 1) put(1, x, z, clamp(h / 9.4 * .9, .55, 1.7), undefined, h / 9.4, lum); else if (h > 6 && (i * 7919) % 100 < 24) put(10, x, z, clamp(h / 7 * .85, .7, 1.9), undefined, h / 7, lum); else put(0, x, z, clamp(h / 6.3 * .82, .6, 2.1), undefined, h / 6.3, lum); } window.TREES = ''; }
  for (const l of land) if (l.k === 8) { const o = obb(l.p), ux = Math.sin(o.h), uz = Math.cos(o.h); let m = 0; for (let t = 1.5; t < o.w && m < (low ? 300 : 900); t += 3) for (let s = 2; s < o.l; s += 4) { const x = o.q[0][0] + ux * s - uz * t, z = o.q[0][1] + uz * s + ux * t; if (x > MX0 + 9 && x < MX1 - 9 && z > MZ0 + 9 && z < MZ1 - 9 && inPoly(x, z, l.p) && ok(x, z)) { put(5, x, z, 1 + srnd() * .25, o.h - Math.PI / 2); m++; } } }
  for (const l of lines) if (l.k === 3) for (let i = 1; i < l.p.length; i++) { const [ax, az] = l.p[i - 1], [bx, bz] = l.p[i], L = hyp(bx - ax, bz - az); for (let s = 0; s < L; s += 1.3) put(4, lerp(ax, bx, s / L), lerp(az, bz, s / L), .75, 0); }
  for (let i = 0; i < 14; i++) { const x = 860 + Math.sin(i * 2.4) * (18 + i * 2.4), z = 611 + Math.cos(i * 2.4) * (18 + i * 2.4); if (ok(x, z)) put(7, x, z, .8 + srnd() * .3); } // kopališče
  const glow = [];
  for (const r of roads) if (r.cls >= 2 && r.cls <= 4 && town(r)) {
    const sq = /Trg svobode|Trg Alfonza/.test(r.name), av = /Ljubljanska|Partizanska|Kolodvorska|Mariborska|Kopališka/.test(r.name); let acc = 14, side = 1, n = 0;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], [bx, bz] = r.pts[i], L = hyp(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L;
      for (; acc < L; acc += av || sq ? 26 : 32) { side = -side; n++; const o = side * (r.w / 2 + 1.35), x = ax + ux * acc - uz * o, z = az + uz * acc + ux * o; if (roadHit(x, z, .5, 5) || hitB(x, z, .8) || Br.over(x, z, 1)) continue;
        { const dx = uz * side, dz = -ux * side; put(3, x, z, 1, Math.atan2(-dz, dx)); glow.push(x + dx * 1.5, HY(x, z) + 6.1, z + dz * 1.5); } }
      acc -= L;
    }
  }
  /* ograje, zidovi, daljnovodi, postaje, prehodi, znamenja */
  const wires = [];
  for (const l of lines) if (l.k === 4 || l.k === 5) for (let i = 1; i < l.p.length; i++) { const [ax, az] = l.p[i - 1], [bx, bz] = l.p[i], L = hyp(bx - ax, bz - az), n = Math.ceil(L / 3), ry = Math.atan2(bx - ax, bz - az), castle = ax > 1300 && ax < 1470 && az > 850 && az < 990; for (let s = 0; s < n; s++) { const x = lerp(ax, bx, (s + .5) / n), z = lerp(az, bz, (s + .5) / n); if (roadHit(x, z, -.3, 5) || x < MX0 + 9 || x > MX1 - 9 || z < MZ0 + 9 || z > MZ1 - 9) continue; const g = chunk(x, z).g, y = ground(x, z), d = L / n; if (l.k === 5) { const h = castle ? 3.4 : 1.3; g.add(box(.45, h + .5, d + .05), castle ? col('#d9b978') : col('#b8ad9c'), M4(x, y + h / 2 - .25, z, 0, ry)); g.add(box(.7, .16, d + .05), castle ? col('#a85c46') : col('#8f877b'), M4(x, y + h + .06, z, 0, ry)); } else { g.add(box(.08, 1.25, .08), col('#5f6f5c'), M4(x, y + .6, z, 0, ry)); for (const h of [.45, .8, 1.12]) g.add(box(.03, .05, d), col('#6d7f69'), M4(x, y + h, z, 0, ry)); } } }
  const poi = []; for (let i = 0; i < CITY.pois.length; i += 3) poi.push([CITY.pois[i], CITY.pois[i + 1], CITY.pois[i + 2]]);
  const stand = (x, z, off) => { const r = nearRoad(x, z, 5); if (!r || r.d > 30) return null; for (const s of [1, -1]) { const o = s * (r.s.r.w / 2 + off), X = r.x - Math.cos(r.h) * o, Z = r.z + Math.sin(r.h) * o; if (!hitB(X, Z, 1.4) && !roadHit(X, Z, .3, 5)) return [X, Z, Math.atan2(r.x - X, r.z - Z)]; } return null; }, wt = col('#eef0ee'), gr = col('#6b7478'), zeb = [];
  for (const [k, x, z] of poi) { if (x < MX0 + 30 || x > MX1 - 30 || z < MZ0 + 30 || z > MZ1 - 30) continue; const g = chunk(x, z).g, y = ground(x, z);
    if (k === 1) { const r = nearRoad(x, z, 4); if (!r || r.d > 3 || zeb.some(q => hyp(q[0] - r.x, q[1] - r.z) < 7)) continue; zeb.push([r.x, r.z]); const ux = Math.sin(r.h), uz = Math.cos(r.h), w = r.s.r.w; for (let o = -w / 2 + .5; o < w / 2 - .2; o += 1) { const X = r.x - uz * o, Z = r.z + ux * o; ribbon(top, [[X - ux * 1.6, Z - uz * 1.6], [X + ux * 1.6, Z + uz * 1.6]], .5, WH, false); } const s = stand(x, z, .8); if (s) { const Y = ground(s[0], s[1]); g.add(box(.07, 2.7, .07), gr, M4(s[0], Y + 1.35, s[1])); g.add(box(.62, .62, .05), col('#2b62b5'), M4(s[0], Y + 2.6, s[1], 0, s[2])); g.add(new THREE.ConeGeometry(.24, .42, 3), wt, M4(s[0] + Math.sin(s[2]) * .04, Y + 2.58, s[1] + Math.cos(s[2]) * .04)); } }
    else if (k === 2) { const s = stand(x, z, 1.7); if (!s) continue; const [X, Z, a] = s, Y = ground(X, Z), P = (f, r) => [X + Math.sin(a) * f - Math.cos(a) * r, Z + Math.cos(a) * f + Math.sin(a) * r]; const put3 = (w, h, d, k, f, r, y) => { const q = P(f, r); g.add(box(w, h, d), k, M4(q[0], Y + y, q[1], 0, a)); }; put3(3.6, .12, 1.7, col('#3f7d5c'), -.3, 0, 2.5); put3(3.4, 1.9, .06, col('#9fc0c4'), -1, 0, 1.35); for (const r of [-1.65, 1.65]) put3(.09, 2.5, .09, gr, .4, r, 1.25); put3(2.4, .1, .45, col('#a8794d'), -.7, 0, .5); put3(.07, 2.8, .07, gr, .9, 2.6, 1.4); put3(.6, .6, .06, col('#f2c230'), .9, 2.6, 2.7); }
    else if (k === 3) { const s = stand(x, z, .7); if (!s) continue; const Y = ground(s[0], s[1]); g.add(box(.12, 3.4, .12), gr, M4(s[0], Y + 1.7, s[1])); g.add(box(.36, 1, .3), col('#22282a'), M4(s[0], Y + 3.2, s[1], 0, s[2])); [['#e0402f', .3], ['#e8b02f', 0], ['#3fbf5f', -.3]].forEach(([c, o]) => g.add(new THREE.SphereGeometry(.11, 6, 5), col(c), M4(s[0] + Math.sin(s[2]) * .15, Y + 3.2 + o, s[1] + Math.cos(s[2]) * .15))); }
    else if (k === 5) { for (const [a, e] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = new THREE.BoxGeometry(.18, 24, .18); g.add(q, gr, M4(x + a * 1.1, y + 11.8, z + e * 1.1, -e * .075, 0, a * .075)); } for (const [h, w] of [[17, 9], [20.5, 7], [23.6, 4.5]]) g.add(box(w, .22, .22), gr, M4(x, y + h, z)); for (let h = 3; h < 22; h += 3) g.add(box(2.7 - h * .08, .1, .1), gr, M4(x, y + h, z, 0, h)); }
    else if (k === 6) { g.add(box(1.5, 2.3, 1.5), wt, M4(x, y + 1.1, z)); g.add(new THREE.ConeGeometry(1.5, 1.2, 4), col('#a3604a'), M4(x, y + 2.85, z, 0, Math.PI / 4)); g.add(box(.75, 1.2, .1), col('#5b7da0'), M4(x, y + 1.4, z + .73)); g.add(box(.07, .8, .07), dkm, M4(x, y + 3.7, z)); g.add(box(.4, .07, .07), dkm, M4(x, y + 3.85, z)); }
    else if (k === 8) { g.add(box(1.4, .6, 1.4), stone, M4(x, y + .3, z)); g.add(box(.7, 2.6, .7), stone, M4(x, y + 1.9, z)); }
    else if (k === 4) put(3, x, z, 1); }
  for (const l of lines) if (l.k === 6) for (let i = 1; i < l.p.length; i++) { const [ax, az] = l.p[i - 1], [bx, bz] = l.p[i]; for (const [h, o] of [[16.6, -4], [16.6, 4], [20, -3], [20, 3]]) for (let s = 0; s < 10; s++) for (const t of [s / 10, (s + 1) / 10]) wires.push(lerp(ax, bx, t) + o, lerp(ground(ax, az), ground(bx, bz), t) + h - 16 * t * (1 - t), lerp(az, bz, t)); }
  if (wires.length) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const w = new THREE.LineSegments(q, new THREE.LineBasicMaterial({ color: 0x3a3f42, transparent: true, opacity: .55 })); w.frustumCulled = false; scene.add(w); }
  if (!low) { // trava okoli igralca, samo tam, kjer je na posnetku zeleno
    const G = new Geo(), W = 104, S = .56; for (let i = 0; i < 11; i++) { const a = i * 2.4, r = .05 + (i % 5) * .075, x = Math.cos(a) * r, z = Math.sin(a) * r, w = .016, h = .17 + (i * 7 % 5) * .045, lx = Math.cos(a * 1.7) * .11, lz = Math.sin(a * 1.7) * .11, k = i % 2 ? new THREE.Color(1.15, 1.2, .95) : new THREE.Color(.85, .95, .7), d = shade(k, .5); G.tri([x - w * Math.sin(a), 0, z + w * Math.cos(a)], [x + w * Math.sin(a), 0, z - w * Math.cos(a)], [x + lx, h, z + lz], 0, 1, 0, k, null, null, null, [d, d, k]); } for (let i = 0; i < G.n.length; i += 3) { G.n[i] = 0; G.n[i + 1] = 1; G.n[i + 2] = 0; }
    const gm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); gm.onBeforeCompile = s => { s.uniforms.wt = World.wt; s.vertexShader = 'uniform float wt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat wp=instanceMatrix[3].x*.4+instanceMatrix[3].z*.3;transformed.x+=(sin(wt*1.6+wp)+.4*sin(wt*4.3+wp*3.))*.22*position.y;transformed.z+=cos(wt*1.2+wp*1.3)*.15*position.y;'); s.fragmentShader = s.fragmentShader.replace(/\( gl_FrontFacing \) \? vLightFront : vLightBack/g, 'vLightFront').replace(/\( gl_FrontFacing \) \? vIndirectFront : vIndirectBack/g, 'vIndirectFront'); };
    const FG = new Map(); for (const l of land) if (l.k === 5) { const o = obb(l.p), q = Math.abs(Math.round(o.q[0][0] * 7 + o.q[0][1] * 13)) % 5, f = { l, h: o.h, c: q < 1 ? 0 : q < 3 ? 1 : 2 }; for (let i = Math.floor(l.x0 / 64); i <= Math.floor(l.x1 / 64); i++) for (let j = Math.floor(l.z0 / 64); j <= Math.floor(l.z1 / 64); j++) { const k = key(i + 99, j + 99); if (!FG.has(k)) FG.set(k, []); FG.get(k).push(f); } }
    const field = (x, z) => { const l = FG.get(key(Math.floor(x / 64) + 99, Math.floor(z / 64) + 99)); if (l) for (const f of l) if (f.c && x > f.l.x0 && x < f.l.x1 && z > f.l.z0 && z < f.l.z1 && inPoly(x, z, f.l.p)) return f; return null; }; // posevki v vrstah
    const m = new THREE.InstancedMesh(G.build(), gm, W * W); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); const cell = new Int32Array(W * W * 2).fill(1e9), O = new THREE.Object3D(), C = new THREE.Color(); for (let i = 0; i < W * W; i++) m.setColorAt(i, C.setRGB(1, 1, 1)); let li = 1e9, lj = 1e9, again = 0;
    World.grass = (fx, fz) => { const ci = Math.round(fx / S), cj = Math.round(fz / S); if (ci === li && cj === lj && --again > 0) return; const force = again <= 0; again = 60; li = ci; lj = cj; let ch = 0;
      for (let i = ci - W / 2; i < ci + W / 2; i++) for (let j = cj - W / 2; j < cj + W / 2; j++) { const q = ((i % W) + W) % W * W + ((j % W) + W) % W, q0 = q; if (cell[q * 2] === i && cell[q * 2 + 1] === j) continue; ch = 1; const h = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1, h2 = (h * 97.3) % 1; let x = (i + h - .5) * S, z = (j + h2 - .5) * S; const ti = Math.floor((x - MX0) / TL), tj = Math.floor((z - MZ0) / TL), t = World.tiles[tj * TX + ti]; let s = 0;
        if (t && t.st === 1 || t && !t.px && t.st !== 3) { cell[q * 2] = 1e9; } else { cell[q * 2] = i; cell[q * 2 + 1] = j; if (t && t.px) { const a = (((z - MZ0) / TL - tj) * 128 | 0) * 128 + (((x - MX0) / TL - ti) * 128 | 0), r = t.px[a * 4], g = t.px[a * 4 + 1], b = t.px[a * 4 + 2], F = field(x, z); if (F && hyp(x - VEN.x, z - VEN.z) > 34 && !roadHit(x, z, 1.2, 8) && !hitB(x, z, .6) && !Br.wet(x, z, 1.5) && !Br.up(x, z)) { const c = Math.cos(F.h), q = Math.sin(F.h), o = -x * c + z * q, d = Math.round(o / .75) * .75 - o; x -= c * d; z += q * d; s = F.c === 1 ? 1.15 + h2 * .5 : 2.3 + h2 * .7; F.c === 1 ? C.setRGB(.17 + h2 * .05, .3 + h2 * .06, .07) : C.setRGB(.62 + h2 * .1, .47 + h2 * .08, .17); m.setColorAt(q0, C); } else if (g > r * .99 && g > b * 1.02 && g < 190 && !Br.wet(x, z, .5) && hyp(x - VEN.x, z - VEN.z) > 24 && !roadHit(x, z, .9, 6) && !hitB(x, z, .25)) { s = .7 + h2 * .8; C.setRGB(r / 255, g / 255, Math.min(b, (r + g) * .4) / 255).convertSRGBToLinear(); { const l = Math.max(.05, C.g); C.setRGB(l * (.95 + h * .25), l * 1.3, l * .5); } m.setColorAt(q, C); } } }
        O.position.set(x, s ? HY(x, z, -1e9) - LIFT - .02 : -999, z); O.rotation.y = h * 6; O.scale.set(Math.min(s, 1.3) || .001, s || .001, Math.min(s, 1.3) || .001); O.updateMatrix(); m.setMatrixAt(q, O.matrix); }
      if (ch) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } };
  }
  const ac = cv(256), a2 = ac.getContext('2d'); a2.fillStyle = '#ececec'; a2.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = 205 + srnd() * 50 | 0; a2.fillStyle = `rgb(${v},${v},${v})`; a2.fillRect(srnd() * 256, srnd() * 256, 1.6, 1.6); } a2.globalAlpha = .035; a2.fillStyle = '#6a6a6a'; for (let i = 0; i < 9; i++) { a2.beginPath(); a2.ellipse(40 + srnd() * 176, 40 + srnd() * 176, 10 + srnd() * 26, 6 + srnd() * 16, srnd() * 3, 0, TAU); a2.fill(); }
  const rm = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex(ac, true), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -40 });
  function pull(m) { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vec4 pq=projectionMatrix*vec4(mvPosition.xyz*(1.-min(.5,1.3/length(mvPosition.xyz))),1.);gl_Position.z=pq.z/pq.w*gl_Position.w;'); }; return m; } pull(rm); // teren ne sme gledati skozi cesto
  Gfx.road(rm);
  for (const [m, o] of [[base, -17], [top, -14]]) for (const c of m.values()) { const q = new THREE.Mesh(c.g.build(), rm); q.renderOrder = o; q.receiveShadow = true; part(q, c.x, c.z, 3200); }
  const rmU = new THREE.MeshLambertMaterial({ vertexColors: true, map: rm.map, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }); rmU.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n float pl=length(mvPosition.xyz);vec4 pq=projectionMatrix*vec4(mvPosition.xyz*(1.-(.04+pl*.0022)/max(pl,1.)),1.);gl_Position.z=pq.z/pq.w*gl_Position.w;'); }; Gfx.road(rmU);
  for (const [m, o] of [[baseUp, -12], [topUp, -11]]) /* za ploščo mostu (-13), a pred vozili, sicer asfalt prekrije kolesa */ for (const c of m.values()) { const q = new THREE.Mesh(c.g.build(), rmU); q.renderOrder = o; q.receiveShadow = true; part(q, c.x, c.z, 3200); }
  { const q = new THREE.Mesh(bank.build(), new THREE.MeshLambertMaterial({ vertexColors: true, map: detail })); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.renderOrder = -13; scene.add(q); }
  const treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  treeMat.onBeforeCompile = s => { // listje: šum v krošnji in razčlenjen rob
    s.vertexShader = 'varying vec3 lfP,lfN,lfV;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvec4 lq=vec4(position,1.);vec3 ln=normal;\n#ifdef USE_INSTANCING\nlq=instanceMatrix*lq;ln=mat3(instanceMatrix)*ln;\n#endif\nlfP=lq.xyz;lfN=normalize(normalMatrix*ln);lfV=-mvPosition.xyz;');
    s.fragmentShader = 'varying vec3 lfP,lfN,lfV;float lh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float ln3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(lh(i),lh(i+vec3(1,0,0)),f.x),mix(lh(i+vec3(0,1,0)),lh(i+vec3(1,1,0)),f.x),f.y),mix(mix(lh(i+vec3(0,0,1)),lh(i+vec3(1,0,1)),f.x),mix(lh(i+vec3(0,1,1)),lh(i+vec3(1,1,1)),f.x),f.y),f.z);}\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat ld=length(lfV),lk=1.-smoothstep(70.,210.,ld);if(lk>0.&&vColor.g>vColor.r*1.12){float a=ln3(lfP*2.3),b=ln3(lfP*6.5),q=a*.55+b*.45,rim=abs(dot(normalize(lfN),lfV/ld));if(rim<(q-.3)*.95*lk)discard;diffuseColor.rgb*=mix(1.,.42+q*1.15,lk);}'); };
  const lt = Gfx.leafTex(low), leafM = Gfx.leafMat(lt, World.wt), leafD = Gfx.leafDepth(lt), LEAF = { 10: 1, 0: 1, 1: 1, 2: 1, 4: 1, 6: 1 };
  const tgeo = tg.map(q => q.build()), tmp = new THREE.Object3D(), tc = new THREE.Color();
  // podrobna drevesa in grmi samo v kvadratih 64 m okoli igralca; oddaljena preprosta drevesa se v teh kvadratih skrijejo v senčilniku
  const TC = 64, TR = low ? 78 : 113, foc = { value: new THREE.Vector3(1e9, 1e9, TR) }, tcells = new Map(), shown = new Set(), farMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  farMat.onBeforeCompile = s => { s.uniforms.foc = foc; s.vertexShader = 'uniform vec3 foc;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec2 ic=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xz;ic=abs((floor(ic/64.)+.5)*64.-foc.xy);if(max(ic.x,ic.y)<foc.z)transformed*=0.;\n#endif'); };
  for (const c of chunks.values()) for (const k of [0, 1, 10, 4]) for (const v of c.t[k]) { const i = Math.floor(v[0] / TC), j = Math.floor(v[1] / TC), q = i * 4096 + j; let o = tcells.get(q); if (!o) tcells.set(q, o = { i, j, l: {}, m: null }); (o.l[k] = o.l[k] || []).push(v); }
  const plant = o => { o.m = []; const x0 = (o.i + .5) * TC, z0 = (o.j + .5) * TC, y0 = ground(x0, z0), R = i => { const a = Math.sin(i * 91.7 + o.i * 12.98 + o.j * 78.23) * 43758.5; return a - Math.floor(a); }; for (const k in o.l) { const l = o.l[k], q = new THREE.BufferGeometry(); for (const n in tgeo[k].attributes) q.setAttribute(n, tgeo[k].attributes[n]); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), 66); const m = new THREE.InstancedMesh(q, leafM, l.length); m.customDepthMaterial = leafD; m.castShadow = true; m.receiveShadow = false; m.position.set(x0, y0, z0);
    l.forEach((v, i) => { tmp.position.set(v[0] - x0, HY(v[0], v[1], -1e9) - LIFT - y0, v[1] - z0); tmp.rotation.set(0, v[3], 0); tmp.scale.set(v[2], v[4] || v[2] * (.9 + R(i) * .25), v[2]); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); const s = v[5] ? .62 + v[5] / 210 + ((i * 37) % 13) * .012 : .82 + R(i + .3) * .34; m.setColorAt(i, tc.setRGB(s * (.92 + R(i + .7) * .2), s, s * .95)); }); m.updateMatrixWorld(); m.matrixAutoUpdate = false; o.m.push(m); } };
  World.trees = (fx, fz) => { fx = Math.round(fx / 16) * 16; fz = Math.round(fz / 16) * 16; if (foc.value.x === fx && foc.value.y === fz) return; foc.value.set(fx, fz, TR); const D = o => Math.max(Math.abs((o.i + .5) * TC - fx), Math.abs((o.j + .5) * TC - fz)); for (const o of shown) if (D(o) >= TR) { o.m.forEach(m => scene.remove(m)); shown.delete(o); }
    const n = Math.ceil(TR / TC) + 1, a = Math.floor(fx / TC), b = Math.floor(fz / TC); for (let i = a - n; i <= a + n; i++) for (let j = b - n; j <= b + n; j++) { const o = tcells.get(i * 4096 + j); if (!o || shown.has(o) || D(o) >= TR) continue; if (!o.m) plant(o); o.m.forEach(m => scene.add(m)); shown.add(o); } };
  for (const c of chunks.values()) {
    for (const [q, m] of [[c.g, bMat], [c.r, roofMat]]) if (q.p.length) { const o = new THREE.Mesh(q.build(), m); o.castShadow = o.receiveShadow = true; o.renderOrder = -13; part(o, c.x, c.z, low ? 1500 : 2900); }
    c.t[8] = c.t[0].concat(c.t[10]); c.t[9] = c.t[1];
    c.t.forEach((l, k) => {
      if (!l.length || k < 2 || k === 4 || k === 10) return;
 const q = new THREE.BufferGeometry(), cy = ground(c.x, c.z); for (const n in tgeo[k].attributes) q.setAttribute(n, tgeo[k].attributes[n]); q.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 250);
      const m = new THREE.InstancedMesh(q, LEAF[k] ? leafM : k > 7 ? farMat : treeMat, l.length); if (LEAF[k]) m.customDepthMaterial = leafD; m.position.set(c.x, cy, c.z); m.castShadow = k !== 5 && (k < 8 || k === 10);
      l.forEach((v, i) => { tmp.position.set(v[0] - c.x, HY(v[0], v[1]) - LIFT - cy, v[1] - c.z); tmp.rotation.set(0, v[3], 0); tmp.scale.set(v[2], v[4] || v[2] * (k === 3 ? 1 : .9 + srnd() * .25), v[2]); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); const s = k === 3 ? 1 : v[5] ? .62 + v[5] / 210 + ((i * 37) % 13) * .012 : .82 + srnd() * .34; m.setColorAt(i, tc.setRGB(k === 3 ? 1 : s * (.92 + srnd() * .2), s, s * .95)); }); part(m, c.x, c.z, [0, 0, 600, 500, 0, 480, 700, 900, low ? 600 : 1100, low ? 600 : 1100, 0][k]);
    });
    c.t = [];
  }
  const gl = cv(64), q2 = gl.getContext('2d'), rg = q2.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,240,200,1)'); rg.addColorStop(.25, 'rgba(255,200,120,.45)'); rg.addColorStop(1, 'rgba(255,170,90,0)'); q2.fillStyle = rg; q2.fillRect(0, 0, 64, 64); World.glowTex = new THREE.CanvasTexture(gl);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3));
  World.glow = new THREE.Points(pg, new THREE.PointsMaterial({ map: World.glowTex, size: 6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); World.glow.frustumCulled = false; scene.add(World.glow); World.pools = Gfx.pools(scene, glow);

  Det.init(scene, { bMat, leafM, leafD, wires });
  /* nebo in luč */
  World.sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, /* riše se na koncu, samo tam, kjer ni ničesar pred njim */ uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, sc: { value: new THREE.Color() }, night: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=position*.001;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
    fragmentShader: `uniform vec3 top,hor,sun,sc;uniform float night,t;varying vec3 d;float h3(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.7)))*43758.5);}
float h2(vec2 p){p=mod(p,289.);vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<${low ? 3 : 5};i++){s+=a*ns(p);p=p*2.07+3.1;a*=.5;}return s;}
void main(){vec3 n=normalize(d);float y=max(n.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.62,y),.62));float a=max(dot(n,sun),0.);c+=sc*(pow(a,9.)*.28+pow(a,90.)*.25+smoothstep(.9985,.999,a)*.9);
vec2 q=n.xz/(n.y+.13)*1.15+t*.006;float f=fb(q),e=smoothstep(.47,.78,f)*smoothstep(.015,.16,n.y),l=clamp((f-fb(q+sun.xz*.16))*3.+.62,0.,1.);vec3 cl=mix(mix(top,hor,.55)*.86,mix(hor,vec3(1.),.62)+sc*.12,l);c=mix(c,cl,e*(.86-night*.5));
c+=step(.9985,h3(floor(n*190.)))*night*smoothstep(.05,.3,y)*(1.-e);gl_FragColor=vec4(c,1.);}`
  })); World.sky.renderOrder = 3; World.sky.frustumCulled = false; scene.add(World.sky);
  World.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, .6); scene.add(World.hemi);
  const sun = World.sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = !low; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 620 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .14; scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(0xffffff, 260, 5200);
}

/* ---------- ura dneva ---------- */
const SKY = [ // ura, zenit, obzorje, sonce, moč sonca, moč neba, noč
  [0, '#0a1a33', '#29446a', '#9fc0f0', .5, .55, 1], [5, '#12264a', '#41557a', '#9fc0f0', .5, .55, 1], [6.6, '#4d86b4', '#ffbd94', '#ffb27a', 1.3, .75, .2], [9, '#3a86c4', '#c9dfe8', '#fff0d8', 1.75, .85, 0], [16, '#3a86c4', '#cfe0e2', '#ffeccb', 1.75, .85, 0],
  [18.6, '#3b7fab', '#f4d0a6', '#ffc88a', 1.75, .8, 0], [19.9, '#3a5f8e', '#ff9670', '#ff8d55', 1.5, .8, .45], [21, '#1b2f58', '#a05c6b', '#e08a80', .7, .62, .9], [22.2, '#0a1a33', '#29446a', '#9fc0f0', .5, .55, 1], [24, '#0a1a33', '#29446a', '#9fc0f0', .5, .55, 1]];
const cA = new THREE.Color(), cB = new THREE.Color(); let cullT = 0;
function updateSky(scene, fx, fz) {
  const t = World.time; let i = 0; while (SKY[i + 1][0] < t) i++; const a = SKY[i], b = SKY[i + 1], k = (t - a[0]) / (b[0] - a[0]);
  const mix = (o, n) => o.copy(cA.set(a[n])).lerp(cB.set(b[n]), k), u = World.sky.material.uniforms, n = World.night = lerp(a[6], b[6], k);
  mix(u.top.value, 1); mix(u.hor.value, 2); mix(u.sc.value, 3); mix(World.sun.color, 3).convertSRGBToLinear();
  World.sun.intensity = lerp(a[4], b[4], k); World.hemi.intensity = lerp(a[5], b[5], k); World.hemi.color.copy(u.top.value).lerp(cA.set('#ffffff'), .45); World.hemi.groundColor.copy(u.hor.value).lerp(cA.set('#6f6a50'), .45);
  const day = t > 5.6 && t < 21; const el = day ? Math.max(.16, Math.sin((t - 5.6) / 15.4 * Math.PI) * 1.05) : .85, az = day ? Math.PI * (t - 5.6) / 15.4 : 2;
  const s = u.sun.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * .55 * Math.cos(el) + .18).normalize();
  fx = Math.round(fx / 3) * 3; fz = Math.round(fz / 3) * 3; const gy = Math.round(ground(fx, fz)); World.sun.target.position.set(fx, gy, fz); World.sun.position.set(fx + s.x * 300, gy + s.y * 300, fz + s.z * 300);
  scene.fog.color.copy(u.hor.value).lerp(u.top.value, .1); u.night.value = n; u.t.value += .016; World.wt.value = (World.wt.value + .016) % 600; World.sky.position.set(fx, gy, fz);
  const f = World.far.material.uniforms; f.hor.value.copy(scene.fog.color); f.sun.value.copy(s); f.lum.value = 1 - n * .72;
  World.bMat.emissiveIntensity = n * .85; World.glow.material.opacity = n * .9; World.glow.visible = World.pools.visible = n > .05; World.pools.material.opacity = n * .34; if (World.carMat) World.carMat.reflectivity = .2 - n * .14; World.water.material.reflectivity = .3 - n * .2;
  if (--cullT <= 0) { cullT = 12; for (const p of World.parts) { const d = Math.max(Math.abs(p.x - fx), Math.abs(p.z - fz)); p.m.visible = d < p.max * (World.vf || 1); } World.stream(fx, fz); } World.trees(fx, fz); if (World.det) World.det(fx, fz);
  for (const t of World.tiles) if (t.st === 2 && t.u.mk.value < 1) t.u.mk.value = Math.min(1, t.u.mk.value + .05); if (World.grass) World.grass(fx, fz);
}

/* ---------- risan zemljevid (radar in velika karta) ---------- */
const MS = World.low || matchMedia('(pointer:coarse)').matches ? .3 : .5;
function drawMap() {
  const c = document.createElement('canvas'); c.width = MW * MS; c.height = MH * MS; const g = c.getContext('2d'); g.scale(MS, MS); g.translate(-MX0, -MZ0); g.fillStyle = '#23483c'; g.fillRect(MX0, MZ0, MW, MH); g.lineJoin = g.lineCap = 'round';
  const poly = p => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); };
  const LC = { 0: '#4aa3b5', 1: '#19372c', 2: '#2f5f48', 3: '#2f5f48', 4: '#2c4f49', 5: '#2a5040', 7: '#27503f', 8: '#3b5a35', 9: '#2a5239', 10: '#1f4031', 6: '#3c6256', 11: '#4b665c' }; for (const k of [7, 5, 4, 2, 9, 8, 10, 1, 3, 6, 11, 0]) for (const l of land) if (l.k === k) { g.fillStyle = LC[k]; poly(l.p); g.fill(); }
  for (const l of lines) if (l.k < 3) { g.strokeStyle = l.k === 2 ? '#10241e' : '#4aa3b5'; g.lineWidth = l.k ? 3 : 8; poly(l.p); g.stroke(); }
  for (const b of blds) { g.fillStyle = [2, 3, 4, 12].includes(b.ty) ? '#f0a060' : '#3f6d5f'; poly(b.p); g.fill(); }
  for (const c2 of [8, 5, 6, 4, 3, 2, 1, 0]) for (const r of roads) if (r.cls === c2) { g.strokeStyle = c2 < 2 ? '#ffb36b' : c2 < 4 ? '#fff3df' : c2 === 4 ? '#cfd6c6' : c2 === 8 ? '#5c7a62' : '#8aa598'; g.lineWidth = [12, 7, 11, 10, 7, 3.5, 4, 0, 2.5][c2]; poly(r.pts); g.stroke(); }
  return c;
}
