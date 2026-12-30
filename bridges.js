'use strict';
// Mostovi, nadvozi in struge. Lege mostov so iz OpenStreetMap (oznaka bridge/tunnel); višine klančin izračunamo iz potrebnega svetlega profila.
// Vsako vozilo in oseba si zapomni svojo višino (gy), zato gre lahko isti tloris čez most ali pod njim.
const Br = (() => {
  const MP = (x, y, z, rx, ry) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
  const SPAN = 1, N = 8, S = NR.s, slope = c => c < 2 ? .04 : c < 6 ? .075 : .15;
  const cross = (a, b, c, d) => { const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z, k = rx * sz - rz * sx; if (Math.abs(k) < 1e-6) return null; const t = ((c.x - a.x) * sz - (c.z - a.z) * sx) / k, u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / k; return t > .002 && t < .998 && u >= 0 && u <= 1 ? [t, u] : null; };
  const base = nodes.map(n => ground(n.x, n.z)), Y = Float64Array.from(base), adj = nodes.map(() => []);
  for (const s of segs) { adj[s.a].push([s.b, s]); adj[s.b].push([s.a, s]); }
  const chain = new Map(); for (const s of segs) { if (!chain.has(s.r)) chain.set(s.r, []); chain.get(s.r).push(s); }

  /* podvozi: cesta zgoraj dobi navidezen most tam, kjer spodaj teče predor */
  const dug = [];
  for (const r of roads) if (r.fl & 8 && r.cls <= 5) for (const s of chain.get(r) || []) for (const q of segs) {
    if (q.r.cls > 5 || q.r === r || q.r.fl & 8 || q.a === s.a || q.a === s.b || q.b === s.a || q.b === s.b) continue;
    const c = cross(nodes[s.a], nodes[s.b], nodes[q.a], nodes[q.b]); if (!c) continue;
    const a = nodes[s.a], b = nodes[s.b], x = lerp(a.x, b.x, c[0]), z = lerp(a.z, b.z, c[0]); dug.push({ x, z, r, s, q, u: c[1] });
  }

  /* reke in potoki: struga pod mostovi, pri reki po vsej dolžini */
  const rivers = [], wx = [];
  for (const l of lines) if (l.k === 0) for (let i = 1; i < l.p.length; i++) rivers.push({ a: { x: l.p[i - 1][0], z: l.p[i - 1][1] }, b: { x: l.p[i][0], z: l.p[i][1] }, hw: 3.2, bank: 3.6, dep: 2.3 });
  const bridges = roads.filter(r => r.fl & 4 && chain.has(r));
  const few = matchMedia('(pointer:coarse)').matches; // na telefonu dobijo pravo strugo samo potoki blizu cest
  for (const l of lines) if (l.k === 1) for (let i = 1; i < l.p.length; i++) { const a = { x: l.p[i - 1][0], z: l.p[i - 1][1] }, b = { x: l.p[i][0], z: l.p[i][1] }; if (few) { const q = nearRoad((a.x + b.x) / 2, (a.z + b.z) / 2, 4, 3); if (!q || q.d > 60 + hyp(b.x - a.x, b.z - a.z) / 2) continue; } rivers.push({ a, b, hw: .9, bank: 1.7, dep: 1.35, st: 1 });
    const cs = new Set(); for (let u = Math.floor(Math.min(a.x, b.x) / CELL); u <= Math.floor(Math.max(a.x, b.x) / CELL); u++) for (let v = Math.floor(Math.min(a.z, b.z) / CELL); v <= Math.floor(Math.max(a.z, b.z) / CELL); v++) for (const s of segGrid.get(key(u + 99, v + 99)) || []) cs.add(s);
    for (const s of cs) { if (s.r.cls > 5 || s.r.fl & 12) continue; const A = nodes[s.a], B = nodes[s.b]; if (Math.max(A.x, B.x) < Math.min(a.x, b.x) || Math.min(A.x, B.x) > Math.max(a.x, b.x) || Math.max(A.z, B.z) < Math.min(a.z, b.z) || Math.min(A.z, B.z) > Math.max(a.z, b.z)) continue; const c = cross(a, b, A, B); if (!c) continue; const L = hyp(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, sn = Math.abs(ux * (B.z - A.z) - uz * (B.x - A.x)) / (s.len || 1); if (sn < .35) continue; for (const o of [1, -1]) { const e = (s.r.w / 2 + 1.75) / sn * o; wx.push([lerp(a.x, b.x, c[0]) + ux * e, lerp(a.z, b.z, c[0]) + uz * e, Math.atan2(ux * o, uz * o)]); } } }
  for (const g of dug) { // izkop do nivoja spodnje ceste; višino vzamemo pred nasipom in za njim
    const P = chain.get(g.r).flatMap((s, i) => i ? [nodes[s.b]] : [nodes[s.a], nodes[s.b]]), L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + hyp(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z)); const k = chain.get(g.r).indexOf(g.s), m = L[k] + hyp(g.x - P[k].x, g.z - P[k].z), end = L[L.length - 1];
    const at = v => { v = clamp(v, 0, end); let i = 1; while (i < P.length - 1 && L[i] < v) i++; const t = (v - L[i - 1]) / (L[i] - L[i - 1] || 1); return { x: lerp(P[i - 1].x, P[i].x, t), z: lerp(P[i - 1].z, P[i].z, t) }; };
    const lo = dir => { let b = null; for (let d = 14; d <= 30; d += 4) { const p = at(m + dir * d), y = CV.raw(p.x, p.z); if (!b || y < b.y) b = { ...p, y, d }; } return b; }, A = lo(-1), B = lo(1); g.y = lerp(A.y, B.y, A.d / (A.d + B.d)); const M = { x: g.x, z: g.z };
    for (const [p, q, y0, y1] of [[A, M, A.y, g.y], [M, B, g.y, B.y]]) rivers.push({ a: p, b: q, y0, y1, hw: g.r.w / 2 + 1, bank: 1, dep: 0, cut: 1 }); }
  const near = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), px = a.x + dx * t, pz = a.z + dz * t; return [hyp(px - x, pz - z), px, pz]; };
  const cells = new Map(); // celica reliefa -> odseki struge
  for (const w of rivers) { const m = w.hw + w.bank + 3, i0 = Math.floor((Math.min(w.a.x, w.b.x) - m - NR.x) / S), i1 = Math.floor((Math.max(w.a.x, w.b.x) + m - NR.x) / S), j0 = Math.floor((Math.min(w.a.z, w.b.z) - m - NR.z) / S), j1 = Math.floor((Math.max(w.a.z, w.b.z) + m - NR.z) / S);
    for (let i = Math.max(0, i0); i <= Math.min(NR.nx - 2, i1); i++) for (let j = Math.max(0, j0); j <= Math.min(NR.nz - 2, j1); j++) { const cx = NR.x + (i + .5) * S, cz = NR.z + (j + .5) * S; if (near(cx, cz, w.a, w.b)[0] > m + S * .72 || (w.X !== undefined && hyp(cx - w.X, cz - w.Z) > 40)) continue; const k = j * NR.nx + i; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(w); } }
  const free = (x, z) => { // koliko je do navadne ceste: pod njo ostane nasip s prepustom
    let m = 1; const ci = Math.floor(x / CELL) + 99, cj = Math.floor(z / CELL) + 99; for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const l = segGrid.get(key(i, j)); if (l) for (const s of l) { if (s.r.fl & 4 || s.r.cls > 6) continue; const d = near(x, z, nodes[s.a], nodes[s.b])[0] - s.r.w / 2 - .5; if (d < 2.4) m = Math.min(m, Math.max(0, d / 2.4)); } } return m; };
  const RW = CV.raw; let idx = 1;
  const carved = (x, z, l) => { const g = RW(x, z); let h = g; let cut = 0; for (const w of l) { const [d, px, pz] = near(x, z, w.a, w.b); if (d > w.hw + w.bank + 3) continue; if (w.cut) { const y = lerp(w.y0, w.y1, hyp(px - w.a.x, pz - w.a.z) / (hyp(w.b.x - w.a.x, w.b.z - w.a.z) || 1)) + Math.max(0, d - w.hw) * 1.6; if (y < h) { h = y; cut = 1; } continue; } let dep = w.dep; if (w.X !== undefined) dep *= clamp(1 - (hyp(px - w.X, pz - w.Z) - 15) / 13, 0, 1); if (dep <= 0) continue; const y = RW(px, pz) - dep + Math.max(0, d - w.hw) / w.bank * w.dep; if (y < h) h = y; } return cut ? h : h < g - .01 ? lerp(g, h, free(x, z)) : g; };
  for (const [k, l] of cells) { const i = k % NR.nx, j = k / NR.nx | 0, o = new Float32Array((N + 1) * (N + 1)); let hit = 0; for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) { const x = NR.x + (i + a / N) * S, z = NR.z + (j + b / N) * S, y = o[b * (N + 1) + a] = carved(x, z, l); if (y < RW(x, z) - .01) hit = 1; } if (hit) { CV.i[k] = idx++; CV.d.push(o); } }


  /* višine: most dvignemo, dokler pod njim ni dovolj prostora, nato se klančine spuščajo po cestah */
  const cum = r => { const c = chain.get(r); let L = 0; const o = c.map(s => { const q = L; L += s.len; return q; }); return { c, o, L }; };
  const setLine = r => { const { c, o, L } = cum(r), A = Y[c[0].a], B = Y[c[c.length - 1].b]; c.forEach((s, i) => { if (i) Y[s.a] = lerp(A, B, o[i] / L); }); };
  const X = []; for (const r of bridges) { const { c, o, L } = cum(r); c.forEach((s, i) => {
    for (const q of segs) { if (q.r === r || q.a === s.a || q.a === s.b || q.b === s.a || q.b === s.b || (q.r.fl & 8)) continue; const A = nodes[s.a], B = nodes[s.b], C = nodes[q.a], D = nodes[q.b]; if (Math.max(C.x, D.x) < Math.min(A.x, B.x) || Math.min(C.x, D.x) > Math.max(A.x, B.x) || Math.max(C.z, D.z) < Math.min(A.z, B.z) || Math.min(C.z, D.z) > Math.max(A.z, B.z)) continue; const t = cross(A, B, C, D); if (t && !(q.r.fl & 4)) X.push({ r, t: (o[i] + t[0] * s.len) / L, q, u: t[1], cl: q.r.cls <= 5 ? 5.7 : q.r.cls === 8 ? 4.2 : 3.3 }); }
  }); }
  const lift = src => { const h = src.map(n => [Y[n], n]); while (h.length) { let m = 0; for (let i = 1; i < h.length; i++) if (h[i][0] > h[m][0]) m = i; const [y, n] = h.splice(m, 1)[0]; if (y < Y[n] - 1e-6) continue; for (const [to, s] of adj[n]) { const v = y - slope(s.r.cls) * s.len; if (v > Y[to] + .05) { Y[to] = v; h.push([v, to]); } } } };
  const up = new Set();
  for (let pass = 0; pass < 3; pass++) {
    for (const x of X) { const { c } = cum(x.r), a = c[0].a, b = c[c.length - 1].b, qa = nodes[x.q.a], qb = nodes[x.q.b], u = Math.max(lerp(Y[x.q.a], Y[x.q.b], x.u), RW(lerp(qa.x, qb.x, x.u), lerp(qa.z, qb.z, x.u))), d = u + x.cl - lerp(Y[a], Y[b], x.t); if (d > .02) { Y[a] += d; Y[b] += d; up.add(a).add(b); } }
    for (const g of dug) { const q = g.q, d = g.y + 5.4 - lerp(Y[q.a], Y[q.b], g.u); if (d > .02) { Y[q.a] += d; Y[q.b] += d; up.add(q.a).add(q.b); } }
    for (const r of bridges) setLine(r);
    for (const r of bridges) if (r.cls > 5) { const c = chain.get(r); for (const n of [c[0].a, c[c.length - 1].b]) for (const q of bridges) if (q.cls <= 5) for (const s of chain.get(q)) { const a = nodes[s.a], b = nodes[s.b], [d, px, pz] = near(nodes[n].x, nodes[n].z, a, b); if (d > q.w / 2 + 4.5) continue; const y = lerp(Y[s.a], Y[s.b], hyp(px - a.x, pz - a.z) / (s.len || 1)); if (y > Y[n] + .02 && y < Y[n] + 2.6) { Y[n] = y; up.add(n); } } } // brv ob cestnem mostu je na isti višini kot most
    for (const r of bridges) setLine(r); lift([...up]); for (const r of bridges) setLine(r);
  }

  // ali je tu še kaka druga cesta; y: šteje le cesta na približno isti višini
  const roadHit2 = (r, x, z, m, y) => { const ci = Math.floor(x / CELL) + 99, cj = Math.floor(z / CELL) + 99; for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const l = segGrid.get(key(i, j)); if (l) for (const s of l) if (s.r !== r && s.r.cls <= 5) { const a = nodes[s.a], b = nodes[s.b], [d, px, pz] = near(x, z, a, b); if (d < s.r.w / 2 + m && (y === undefined || Math.abs(lerp(Y[s.a], Y[s.b], hyp(px - a.x, pz - a.z) / (s.len || 1)) - y) < 1.6)) return true; } } return false; };
  /* odseki: razpon (span) ali nasip */
  const D = [], DG = new Map(), dk = (x, z) => Math.floor((x - MX0) / 16) * 8192 + Math.floor((z - MZ0) / 16);
  const reg = d => { D.push(d); const h = d.span ? 0 : Math.max(d.ay - ground(d.ax, d.az), d.by - ground(d.bx, d.bz), 0) * 1.6 + 3, m = Math.max(d.hl, d.hr) + h + 1; for (let i = Math.floor((Math.min(d.ax, d.bx) - m - MX0) / 16); i <= Math.floor((Math.max(d.ax, d.bx) + m - MX0) / 16); i++) for (let j = Math.floor((Math.min(d.az, d.bz) - m - MZ0) / 16); j <= Math.floor((Math.max(d.az, d.bz) + m - MZ0) / 16); j++) { const k = i * 8192 + j; if (!DG.has(k)) DG.set(k, []); DG.get(k).push(d); } };
  const edge = r => r.w / 2 + (r.cls < 2 ? 1.1 : r.cls < 6 ? 1.45 : .4);
  const room = (r, x, z, nx, nz) => { let m = edge(r); if (r.cls > 5) return m; for (const q of bridges) if (q !== r) for (const s of chain.get(q)) { const [d, px, pz] = near(x, z, nodes[s.a], nodes[s.b]); if (d > 14 || d < .5 || (px - x) * nx + (pz - z) * nz < d * .8) continue; m = Math.min(m, Math.max(r.w / 2 + .1, d - q.w / 2 - .5)); } return m; };
  const isSpan = s => s.r.fl & 4, spanNode = new Set(); for (const s of segs) if (isSpan(s)) spanNode.add(s.a).add(s.b);
  for (const s of segs) {
    const a = nodes[s.a], b = nodes[s.b], ux = (b.x - a.x) / (s.len || 1), uz = (b.z - a.z) / (s.len || 1), nx = -uz, nz = ux; if (s.len < .05) continue;
    if (isSpan(s)) { const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2; reg({ r: s.r, s, span: 1, ax: a.x, az: a.z, ay: Y[s.a], bx: b.x, bz: b.z, by: Y[s.b], len: s.len, ux, uz, hr: room(s.r, mx, mz, nx, nz), hl: room(s.r, mx, mz, -nx, -nz) }); continue; }
    if (Y[s.a] < base[s.a] + .12 && Y[s.b] < base[s.b] + .12 && !dug.some(g => g.q === s)) continue;
    const sl = slope(s.r.cls), n = Math.max(1, Math.round(s.len / 6)), at = i => { const d = s.len * i / n, x = a.x + ux * d, z = a.z + uz * d; return [x, z, Math.max(RW(x, z), Y[s.a] - sl * d, Y[s.b] - sl * (s.len - d))]; };
    let cuts = dug.filter(g => g.q === s); const hw = s.r.w / 2 + (s.r.cls < 6 ? 1.3 : .4);
    const spn = i => { if (i < 0 || i >= n) return 0; const d = s.len * (i + .5) / n, x = a.x + ux * d, z = a.z + uz * d; return cuts.some(g => Math.abs((x - g.x) * ux + (z - g.z) * uz) < g.r.w / 2 + 5) ? 1 : 0; };
    for (let i = 0; i < n; i++) { const p = at(i), q = at(i + 1), l = hyp(q[0] - p[0], q[1] - p[1]) || .01, span = spn(i);
      if (!span && p[2] < RW(p[0], p[1]) + .06 && q[2] < RW(q[0], q[1]) + .06) continue;
      const side = o => { const h = (p[2] + q[2]) / 2 - RW((p[0] + q[0]) / 2 + nx * o * hw, (p[1] + q[1]) / 2 + nz * o * hw); if (h < .8) return 1.5; for (let e = 1; e < h * 1.5 + 1; e += 1.5) if (roadHit2(s.r, (p[0] + q[0]) / 2 + nx * o * (hw + e), (p[1] + q[1]) / 2 + nz * o * (hw + e), .3) || hitB((p[0] + q[0]) / 2 + nx * o * (hw + e), (p[1] + q[1]) / 2 + nz * o * (hw + e), .5)) return .12; return 1.5; };
      reg({ r: s.r, s, span, ax: p[0], az: p[1], ay: p[2], bx: q[0], bz: q[1], by: q[2], len: l, ux, uz, hl: hw, hr: hw, kl: side(-1), kr: side(1), c0: (i === 0 && spanNode.has(s.a)) || spn(i - 1), c1: (i === n - 1 && spanNode.has(s.b)) || spn(i + 1) }); }
  }
  const api = { D, bridges, X, dug, Y, base, rivers, road: null, all: false };
  // višina vozne površine; ref je dosedanja višina (razpon šteje le, če smo že na njem), brez nje velja spodnji nivo
  api.h = (x, z, ref) => {
    const R = ref === undefined ? api.ref : ref; let best = ground(x, z) + LIFT; const l = DG.get(dk(x, z)); if (!l) return best;
    for (const d of l) { const px = x - d.ax, pz = z - d.az, s = px * d.ux + pz * d.uz, o = -px * d.uz + pz * d.ux, t = clamp(s / d.len, 0, 1), y = d.ay + (d.by - d.ay) * t + LIFT - (d.span ? Math.max(0, -s, s - d.len) * .12 : 0);
      if (d.span) { const q = s < 0 ? -s : s - d.len; if (q > .35 ? hyp(q, o) > Math.min(d.hr, d.hl) : o > d.hr || o < -d.hl) continue; if (y <= best /* na stikih v ovinku ploščo podaljša krog, da pod kolesom ni reže */ || !(api.road === d.r || (R !== undefined && y < R + 1.2))) continue; best = y; continue; }
      let e; if (s < -.05 || s > d.len + .05) { if ((s < 0 && d.c0) || (s > d.len && d.c1)) continue; const q = s < 0 ? s : s - d.len; e = hyp(q, o) - d.hr; if (Math.abs(q) > d.hr + 8) continue; } else e = o > 0 ? o - d.hr : -o - d.hl;
      const v = e <= 0 ? y : y - e / (o > 0 ? d.kr : d.kl); if (v > best) best = v; }
    return best;
  };
  api.over = (x, z, m = 0) => { const l = DG.get(dk(x, z)); if (l) for (const d of l) if (d.span) { const px = x - d.ax, pz = z - d.az, s = px * d.ux + pz * d.uz, o = -px * d.uz + pz * d.ux; if (s > -m && s < d.len + m && o < d.hr + m && o > -d.hl - m) return { d, s, o, y: lerp(d.ay, d.by, clamp(s / d.len, 0, 1)) + LIFT }; } return null; };
  // ograja: z mostu ali nasipa z ograjo ne moreš čez rob; sx, sz je zadnje mesto znotraj ograje. Kjer je za robom sosednja cesta na isti višini, je prehod prost
  api.rail = (c, r) => { let out = 0; const px = c.sx, pz = c.sz, known = px !== undefined && hyp(px - c.x, pz - c.z) < 7;
    if (c.gy !== undefined) for (let pass = 0; pass < 2; pass++) { let hit = 0; const l = DG.get(dk(c.x, c.z)); if (l) for (const d of l) { if (!d.span && !d.gr && !d.gl) continue; const X = c.x - d.ax, Z = c.z - d.az, s = X * d.ux + Z * d.uz, o = -X * d.uz + Z * d.ux; if (s < -1.2 || s > d.len + 1.2) continue; const g = o > 0 ? 1 : -1, w = g > 0 ? d.hr : d.hl, lim = w - .12 - r; if (g * o <= lim || g * o > lim + 5 || (!d.span && !(g > 0 ? d.gr : d.gl))) continue; const y = lerp(d.ay, d.by, clamp(s / d.len, 0, 1)) + LIFT; if (Math.abs(c.gy - y) > 1.4) continue;
        const o0 = known ? -(px - d.ax) * d.uz + (pz - d.az) * d.ux : o; if (g * o0 > lim + .5) continue; const nx = -d.uz * g, nz = d.ux * g, e = w + .45 - g * o; if (!(d.span && s > -.2 && s < d.len + .2 && (d.r.cls > 5 || !(g > 0 ? d.nr : d.nl))) && api.h(c.x + nx * e, c.z + nz * e, c.gy) > y - (d.span ? .9 : .12)) continue;
        const k = g * o - lim; c.x -= nx * k; c.z -= nz * k; hit = 1; out = Math.max(out, .01); c.rh = Math.atan2(d.ux, d.uz); if (c.vx !== undefined) { const v = c.vx * nx + c.vz * nz; if (v > 0) { c.vx -= nx * v * 1.25; c.vz -= nz * v * 1.25; out = Math.max(out, v); } } } if (!hit) break; }
    c.sx = c.x; c.sz = c.z; return out; };
  // navpična stena nasipa ali opornika pred nami (s spodnje ceste ne gre na most)
  api.wall = (x, z, g) => { const l = DG.get(dk(x, z)); if (!l || g === undefined || api.h(x, z, g) < g + .7) return false; for (const d of l) if (!d.span) { const X = x - d.ax, Z = z - d.az, s = X * d.ux + Z * d.uz, o = -X * d.uz + Z * d.ux; if (s < -.05 || s > d.len + .05) continue; const e = o > 0 ? o - d.hr : -o - d.hl, k = o > 0 ? d.kr : d.kl, y = lerp(d.ay, d.by, clamp(s / d.len, 0, 1)) + LIFT; if ((e <= 0 || k < .5 && e < .6) && y > g + .7) return true; } return false; };
  const wg = new Map(); for (const w of rivers) { const n = Math.ceil(hyp(w.b.x - w.a.x, w.b.z - w.a.z) / 12); for (let i = 0; i <= n; i++) { const k = dk(lerp(w.a.x, w.b.x, i / (n || 1)), lerp(w.a.z, w.b.z, i / (n || 1))); for (const o of [0, 1, -1, 8192, -8192]) { if (!wg.has(k + o)) wg.set(k + o, new Set()); wg.get(k + o).add(w); } } }
  api.wet = (x, z, m = 0) => { const l = wg.get(dk(x, z)); if (l) for (const w of l) if (!w.cut && near(x, z, w.a, w.b)[0] < w.hw + m && ground(x, z) < RW(x, z) - .75) return true; return false; };
  for (let i = traffic.length - 1; i >= 0; i--) if (traffic[i].r.fl & 4) traffic.splice(i, 1);
  api.level = (a, b) => a.gy === undefined || b.gy === undefined || Math.abs(a.gy - b.gy) < 2.6;

  /* ---------- izris ---------- */

  for (const d of D) if (d.span && d.r.cls <= 5) for (const [o, k] of [[d.hr + .2, 'nr'], [-d.hl - .2, 'nl']]) { const x = d.ax + d.ux * d.len / 2 - d.uz * o, z = d.az + d.uz * d.len / 2 + d.ux * o; if (roadHit2(d.r, x, z, 0, (d.ay + d.by) / 2)) d[k] = 1; }
  for (const d of D) if (d.span && d.r.cls > 5) for (const [o, k] of [[d.hr, 'nr'], [-d.hl, 'nl']]) { const x = d.ax + d.ux * d.len / 2 - d.uz * o, z = d.az + d.uz * d.len / 2 + d.ux * o; const e = [d.ax + d.ux * d.len / 2, d.az + d.uz * d.len / 2], D2 = (x, z) => { let m = 99; for (const q of bridges) if (q.cls <= 5) for (const s of chain.get(q)) m = Math.min(m, near(x, z, nodes[s.a], nodes[s.b])[0]); return m; }; if (roadHit2(d.r, x, z, 1.7, (d.ay + d.by) / 2) && D2(x, z) < D2(...e)) d[k] = 1; } // brv tik ob cestnem mostu na tej strani nima svoje ograje // kjer se deka nadaljuje v sosednji pas, ograje ni
  for (const d of D) if (!d.span && d.r.cls <= 5 && Math.max(d.ay - RW(d.ax, d.az), d.by - RW(d.bx, d.bz)) > 1.2) for (const [o, k] of [[d.hr - .25, 'gr'], [-d.hl + .25, 'gl']]) { const P = e => [d.ax + d.ux * d.len / 2 - d.uz * e, d.az + d.uz * d.len / 2 + d.ux * e], m = P(o), e = P(o + Math.sign(o) * .9); if (!roadHit2(d.r, m[0], m[1], .5) && !roadHit2(d.r, e[0], e[1], .3)) d[k] = 1; } // odbojne ograje na nasipih
  api.up = (x, z, m = 0) => { const l = DG.get(dk(x, z)); if (!l) return 0; if (api.over(x, z, .5)) return 1; for (const d of l) if (!d.span) { const px = x - d.ax, pz = z - d.az, s = px * d.ux + pz * d.uz, o = -px * d.uz + pz * d.ux; if (s > -2 - m && s < d.len + 2 + m && o < d.hr + 2 && o > -d.hl - 2) return 1; } return 0; }; // ali je cesta tu na nasipu ali mostu
  api.build = (chunk, K) => {
    const E = new Geo(), ug = q => [q[0] * .33, (q[2] + q[1]) * .33], gq = (a, b, c, d, nx, ny, nz, k, k2) => { E.tri(a, b, c, nx, ny, nz, k, ug(a), ug(b), ug(c), [k, k, k2]); E.tri(a, c, d, nx, ny, nz, k, ug(a), ug(c), ug(d), [k, k2, k2]); };
    const con = col('#b3aea4'), con2 = col('#8f8b83'), dark = col('#6c6963'), steel = col('#8d989c'), green = col('#4d6d5a'), wood = col('#8a6844'), G = col('#7d8a58'), stone = col('#a79c8b'), gravel = col('#a09a88');
    const P = (d, s, o) => [d.ax + d.ux * s - d.uz * o, d.az + d.uz * s + d.ux * o], yy = (d, s) => lerp(d.ay, d.by, clamp(s / d.len, 0, 1));
    const quad = (g, a, b, c, d, nx, ny, nz, k, k2) => { g.tri(a, b, c, nx, ny, nz, k, null, null, null, k2 && [k, k, k2]); g.tri(a, c, d, nx, ny, nz, k, null, null, null, k2 && [k, k2, k2]); };
    for (const d of D) { const g = chunk((d.ax + d.bx) / 2, (d.az + d.bz) / 2).g, ry = Math.atan2(d.ux, d.uz), nx = -d.uz, nz = d.ux;
      if (!d.span) { // nasip: krona, brežini in čelo pri opori
        for (const [o, h, k] of [[1, d.hr, d.kr], [-1, d.hl, d.kl]]) { const e = [0, d.len].map(s => { const y = yy(d, s), q = P(d, s, o * h); let w = 0; for (; w < 16; w += .4) { const t = P(d, s, o * (h + w)); if (y - w / k <= ground(t[0], t[1]) - .15) break; } const t = P(d, s, o * (h + w)); return [[q[0], y + .02, q[1]], [t[0], y - w / k, t[1]]]; });
          const c = k < 1 ? con2 : G, ny = k < 1 ? .1 : 1; if (e[0][0][1] - e[0][1][1] > .16 || e[1][0][1] - e[1][1][1] > .16) (k < 1 ? (...v) => quad(g, ...v) : gq)(e[0][1], e[1][1], e[1][0], e[0][0], nx * o, ny, nz * o, shade(c, .82), c);
          for (const [s, f, i] of [[0, d.c0, 0], [d.len, d.c1, 1]]) if (f) { const m = P(d, s, 0), y = yy(d, s), f2 = i ? 1 : -1, L = ground(m[0], m[1]) - 3; g.tri([m[0], y - .1, m[1]], e[i][0], e[i][1], d.ux * f2, 0, d.uz * f2, con); g.tri([m[0], y - .1, m[1]], e[i][1], [m[0], L, m[1]], d.ux * f2, 0, d.uz * f2, con); g.tri(e[i][1], [e[i][1][0], L, e[i][1][2]], [m[0], L, m[1]], d.ux * f2, 0, d.uz * f2, con); } }
        const A = P(d, -.3, d.hr), B = P(d, d.len + .3, d.hr), C = P(d, d.len + .3, -d.hl), F = P(d, -.3, -d.hl); if (Math.max(d.ay - RW(d.ax, d.az), d.by - RW(d.bx, d.bz)) > .1) gq([A[0], d.ay, A[1]], [B[0], d.by, B[1]], [C[0], d.by, C[1]], [F[0], d.ay, F[1]], 0, 1, 0, d.r.cls < 6 ? gravel : G, d.r.cls < 6 ? gravel : G);
        for (const o of [d.hr - .25, -d.hl + .25]) { if (!(o > 0 ? d.gr : d.gl)) continue; const m = P(d, d.len / 2, o), y = (d.ay + d.by) / 2, rx = -Math.atan2(d.by - d.ay, d.len); g.add(box(.07, .3, d.len + .1), steel, MP(m[0], y + .72, m[1], rx, ry)); const p = P(d, d.len / 2, o + Math.sign(o) * .08); g.add(box(.1, .9, .1), con2, M4(p[0], y + .42, p[1], 0, ry)); }
        continue; }
      // razpon: plošča, robna venca, ograja, stebri
      const L = d.len, tot = chain.get(d.r) ? cum(d.r).L : L, foot = d.r.cls > 5, T = foot ? .28 : clamp(tot / 30, .5, 1.1), w = d.hl + d.hr, om = (d.hr - d.hl) / 2, pitch = -Math.atan2(d.by - d.ay, L), ym = (d.ay + d.by) / 2, c = P(d, L / 2, om), hw = d.r.cls < 2;
      g.add(box(w, T, L + .5), foot ? wood : con, MP(c[0], ym - T / 2 - .03, c[1], pitch, ry)); if (!foot && tot > 9) { const nb = Math.max(2, Math.round(w / 2.6)), hb = clamp(tot / 34, .3, .8); for (let i = 0; i < nb; i++) { const q = P(d, L / 2, om - w / 2 + (i + .5) * w / nb); g.add(box(.5, hb, L + .3), con2, MP(q[0], ym - T - hb / 2 - .02, q[1], pitch, ry)); } } // vzdolžni nosilci
      if (!foot) for (const [o, no] of [[d.hr, d.nr], [-d.hl, d.nl]]) { const sg = Math.sign(o), wd = Math.abs(o) - d.r.w / 2 - .12; if (no || wd < .4) continue; const q = P(d, L / 2, o - sg * (wd / 2 + .02)); g.add(box(wd, .1, L + .4), con, MP(q[0], ym + LIFT + .03, q[1], pitch, ry)); } // hodnik ob vozišču
      for (const o of [d.hr, -d.hl]) { if (o > 0 ? d.nr : d.nl) continue; const sg = Math.sign(o), q = (h, s) => P(d, s, o - sg * h);
        if (!foot) { const m = q(.05, L / 2); g.add(box(.42, .42, L + .5), con, MP(m[0], ym + .02, m[1], pitch, ry)); }
        const kc = foot ? wood : hw ? steel : d.r.cls === 2 ? col('#3f5f78') : green, H = hw ? 1.1 : 1.05, n = Math.max(1, Math.round(L / (foot ? 1.6 : 2))); for (let i = 0; i <= n; i++) { const s = L * i / n, m = q(.05, s); g.add(box(.09, H, .09), kc, M4(m[0], yy(d, s) + H / 2 + .1, m[1], 0, ry)); }
        for (const h of hw ? [.55, .8, 1.15] : [.42, .78, 1.13]) { const m = q(.05, L / 2); g.add(box(h > 1 ? .13 : .05, h > 1 ? .09 : .05, L), kc, MP(m[0], ym + h, m[1], pitch, ry)); }
        if (!foot && !hw && L < 45 && !K.low) { const k = Math.round(L / .28); for (let i = 1; i < k; i++) { const s = L * i / k, m = q(.05, s); g.add(box(.025, .75, .025), kc, M4(m[0], yy(d, s) + .76, m[1], 0, ry)); } } }
      }
    for (const [x, z, a] of wx) { // čelni zidovi prepustov
      if (roadHit(x, z, .2, 5) || hitB(x, z, .5) || RW(x, z) - ground(x + Math.sin(a) * 1.2, z + Math.cos(a) * 1.2) < .7) continue; const g = chunk(x, z).g, y = RW(x, z), f = .19; g.add(box(3.8, 1.7, .36), con, M4(x, y - .75, z, 0, a)); g.add(box(4, .16, .5), con2, M4(x, y + .14, z, 0, a));
      g.add(new THREE.CylinderGeometry(.62, .62, .1, 14), con2, M4(x + Math.sin(a) * f, y - .82, z + Math.cos(a) * f, Math.PI / 2, 0, -a)); g.add(new THREE.CylinderGeometry(.5, .5, .12, 14), col('#15191a'), M4(x + Math.sin(a) * f, y - .82, z + Math.cos(a) * f, Math.PI / 2, 0, -a)); }
    // opore na koncih mostov, kjer ni nasipa, in stebri
    for (const r of bridges) { const { c, o, L } = cum(r), foot = r.cls > 5, sp = s => { let i = 0; while (i < c.length - 1 && s > o[i + 1]) i++; const a = nodes[c[i].a], b = nodes[c[i].b], t = clamp((s - o[i]) / c[i].len, 0, 1); return [lerp(a.x, b.x, t), lerp(a.z, b.z, t), lerp(Y[c[i].a], Y[c[i].b], t), Math.atan2(b.x - a.x, b.z - a.z)]; }, w = foot ? r.w + .6 : r.w + 2;
      for (const s of [.25, L - .25]) { const [x, z, y, h] = sp(s), g = chunk(x, z).g; g.add(box(w, 4, .8), stone, M4(x, y - 2.45, z, 0, h));
        const f = s < 1 ? -1 : 1; for (const e of [-1, 1]) { // krilni zidovi in stebrički na koncu ograje
          const X = (a, b) => [x + Math.sin(h) * f * a - Math.cos(h) * e * b, z + Math.cos(h) * f * a + Math.sin(h) * e * b]; if (foot) continue; const p = X(1.7, w / 2 + .55); if (roadHit2(r, p[0], p[1], .2)) continue; const gy = ground(p[0], p[1]); if (y - gy < 5) g.add(box(.35, 2.6, 3.4), stone, M4(p[0], y - 1.42, p[1], 0, h - e * f * .3)); const k = X(-.1, w / 2 + .1); if (!roadHit2(r, k[0], k[1], .1)) { g.add(box(.46, 1.35, .46), con, M4(k[0], y + .68, k[1], 0, h)); g.add(box(.58, .12, .58), con2, M4(k[0], y + 1.4, k[1], 0, h)); }
          if (!api.wet(x, z, 6)) continue; for (let i = 0; i < (K.low ? 5 : 12); i++) { const v = X(((i * 37) % 11) * .42 - 2.2, w / 2 + 1.1 + ((i * 53) % 13) * .3), q = .22 + ((i * 29) % 7) * .055; if (roadHit(v[0], v[1], .4, 5)) continue; g.add(new THREE.IcosahedronGeometry(q, 0), i % 3 ? con2 : stone, M4(v[0], ground(v[0], v[1]) + q * .3, v[1], i, i * 2)); } }
      }
      const T = foot ? .3 : clamp(L / 30, .5, 1.1), n = Math.max(1, Math.round(L / (L > 70 ? 24 : 19))); for (let i = 1; i < n; i++) { let s0 = null; for (const e of [0, 2, -2, 4, -4, 6, -6, 8, -8]) { const [x, z] = sp(L * i / n + e); if (!segs.some(q => q.r !== r && !(q.r.fl & 4) && q.r.cls < 9 && Math.abs(nodes[q.a].x - x) < 400 && near(x, z, nodes[q.a], nodes[q.b])[0] < q.r.w / 2 + 1.5) && !api.wet(x, z, .6)) { s0 = L * i / n + e; break; } } if (s0 === null) continue;
        const [x, z, y, h] = sp(s0), b = Math.min(ground(x, z), RW(x, z)) - .6, H = y - T - b, g = chunk(x, z).g; if (H < 1.3) continue; const k = r.w > 7 ? [-r.w * .3, r.w * .3] : [0]; for (const e of k) g.add(new THREE.CylinderGeometry(foot ? .22 : .5, foot ? .22 : .55, H, 10), con, M4(x - Math.cos(h) * e, b + H / 2, z + Math.sin(h) * e)); if (!foot) g.add(box(w * .82, .7, 1.1), con, M4(x, y - T - .3, z, 0, h)); } }
    return E;
  };
  return api;
})();
