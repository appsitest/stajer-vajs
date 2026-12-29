'use strict';
// Modeli vozil in ljudi ter ves zvok (sproti sintetiziran, brez datotek).

const CARS = {
  // profil karoserije (z naprej, y), kabina, širina, zmogljivosti
  mali: { name: 'Fičko 750', w: 1.6, len: 3.5, max: 27, acc: 8, grip: 6.5, m: 1, wr: .3, wb: 1.08, body: [[-1.7, .35], [-1.72, .85], [-1.35, 1], [.75, .95], [1.6, .78], [1.72, .4]], cab: [[-1.35, .95], [-1.05, 1.5], [.3, 1.52], [.85, .93]], c: ['#f2c14e', '#e8674a', '#7fc4b8', '#f3ead7', '#8fb8de'] },
  limuzina: { name: 'Karavanka 1.6', w: 1.8, len: 4.4, max: 34, acc: 9.5, grip: 7, m: 1.3, wr: .34, wb: 1.38, body: [[-2.15, .36], [-2.2, .9], [-1.9, 1], [1, .98], [2.05, .82], [2.18, .42]], cab: [[-1.65, .97], [-1.05, 1.48], [.4, 1.5], [1.15, .95]], c: ['#c9d2d6', '#38556e', '#a33b32', '#f4f1ea', '#3e4a45', '#c98b4a'] },
  sport: { name: 'Strela GT', w: 1.95, len: 4.4, max: 52, acc: 17, grip: 8.5, m: 1.2, wr: .36, wb: 1.36, body: [[-2.15, .3], [-2.22, .92], [-1.5, .98], [.7, .82], [1.8, .62], [2.24, .4], [2.2, .28]], cab: [[-1.5, .94], [-.75, 1.22], [.1, 1.24], [1.05, .78]], spoiler: 1, c: ['#ff5a3c', '#ffb21f', '#19b5a5', '#ff6f91', '#f7f3ea'] },
  kombi: { name: 'Kombi Štajerc', w: 2.05, len: 5, max: 28, acc: 7, grip: 5.8, m: 2, wr: .37, wb: 1.6, body: [[-2.45, .4], [-2.48, 2.2], [-2.3, 2.3], [1.2, 2.3], [1.95, 1.3], [2.4, 1.1], [2.48, .45]], cab: [[.35, 1.28], [.4, 2.05], [1.27, 2.08], [1.86, 1.3]], cabw: 1.03, c: ['#f6f1e6', '#e9a13b', '#5e9cae', '#c75b46'] },
  traktor: { name: 'Traktor Pepe 35', w: 1.7, len: 3.4, max: 14, acc: 6, grip: 7, m: 2.6, wr: .42, wb: 1.1, bigRear: .78, body: [[-1.1, .6], [-1.1, 1.2], [-.3, 1.3], [1.6, 1.32], [1.68, .6]], cab: [[-1.2, 1.2], [-1.15, 2.25], [-.1, 2.28], [.15, 1.3]], bw: .8, cabw: .72, c: ['#d8432f', '#3f8f4f', '#3474a8'] },
  policija: { name: 'Policijsko vozilo', w: 1.85, len: 4.5, max: 41, acc: 14, grip: 8, m: 1.5, wr: .35, wb: 1.4, body: [[-2.2, .36], [-2.24, .95], [-1.95, 1.03], [1, 1], [2.1, .84], [2.22, .42]], cab: [[-1.8, 1], [-1.35, 1.52], [.4, 1.54], [1.15, .97]], police: 1, c: ['#f4f6f6'] },
};
const phong = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x555555 }), lampMat = new THREE.MeshBasicMaterial({ vertexColors: true }), wreckMat = new THREE.MeshLambertMaterial({ color: 0x1a1715 });
const carCache = {};
function profile(pts, w, bev = .06) {
  const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]));
  const g = new THREE.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1 }); g.translate(0, 0, -(w - bev * 2) / 2); g.rotateY(-Math.PI / 2); return g;
}
function wheelGeo(r, w = .24) { const g = new Geo(), a = new THREE.CylinderGeometry(r, r, w, 14), b = new THREE.CylinderGeometry(r * .58, r * .58, w + .03, 8), m = M4(0, 0, 0, 0, 0, Math.PI / 2); g.add(a, col('#1d1b1c'), m); g.add(b, col('#cfd0cc'), m); return g.build(); }
function carGeo(type, color) {
  const k = type + color; if (carCache[k]) return carCache[k];
  const t = CARS[type], g = new Geo(), l = new Geo(), paint = col(color), glass = col('#24363e'), blk = col('#201e20'), bw = t.bw || t.w, cw = t.cabw ? t.w * t.cabw : t.w - .28;
  g.add(profile(t.body, bw, .09), paint);
  const front = t.body[t.body.length - 1][0], back = t.body[0][0];
  g.add(profile(t.cab, cw, .05), glass);
  if (!t.cabw || t.cabw < 1) { const a = t.cab[1], b = t.cab[2]; g.add(box(cw + .06, .07, b[0] - a[0] + .16), paint, M4(0, a[1] + .07, (a[0] + b[0]) / 2)); // streha in stebrički
    for (const s of [-1, 1]) for (const [p, q] of [[t.cab[0], t.cab[1]], [t.cab[2], t.cab[3]]]) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); g.add(box(.09, .09, L), paint, M4(s * cw / 2, (p[1] + q[1]) / 2, (p[0] + q[0]) / 2, -Math.atan2(q[1] - p[1], q[0] - p[0]))); }
    if (type !== 'traktor') for (const s of [-1, 1]) g.add(box(.05, a[1] - t.cab[0][1], .08), paint, M4(s * (cw / 2 + .03), (a[1] + t.cab[0][1]) / 2, (a[0] + b[0]) / 2 - .05)); }
  if (type !== 'traktor') { for (const [z, s] of [[front, 1], [back, -1]]) g.add(box(bw - .05, .2, .16), blk, M4(0, .42, z + s * .05)); g.add(box(bw + .02, .06, t.len * .5), blk, M4(0, .36, 0)); for (const s of [-1, 1]) g.add(box(.2, .13, .12), paint, M4(s * (t.w / 2 + .08), 1.05, t.cab[3][0] - .22)); g.add(box(.5, .12, .03), col('#f7f7f2'), M4(0, .55, back - .12)); }
  if (t.spoiler) { g.add(box(1.75, .06, .36), blk, M4(0, 1.24, -2)); for (const s of [-1, 1]) { g.add(box(.06, .3, .2), blk, M4(s * .65, 1.08, -2)); g.add(box(.24, .025, 2), col('#fff4e0'), M4(s * .3, .8, 1.25, .17)); } }
  if (t.police) { g.add(box(t.w + .03, .2, 3.1), col('#2559a8'), M4(0, .74, -.1)); g.add(box(1.1, .06, .3), blk, M4(0, 1.66, -.4)); }
  if (type === 'kombi') g.add(box(t.w + .03, .3, 2.7), col('#2f5a45'), M4(0, 1.15, -.9));
  if (type === 'gasilci') fireTruckExtras(g);
  if (type === 'traktor') { g.add(new THREE.CylinderGeometry(.05, .06, 1.1, 6), blk, M4(.25, 1.9, 1.1)); g.add(box(.75, .5, .06), blk, M4(0, .95, 1.74)); for (const s of [-1, 1]) g.add(box(.3, .08, 1.2), paint, M4(s * .75, 1.5, -.75)); }
  const wh = wheelGeo(t.bigRear || t.wr, t.bigRear ? .38 : .24); for (const s of [-1, 1]) { const w = wh.clone(), m = M4(s * (t.w / 2 - .1), t.bigRear || t.wr, -t.wb + (t.bigRear ? .35 : 0)); w.applyMatrix4(m); const p = w.attributes; for (let i = 0; i < p.position.count; i++) { g.p.push(p.position.getX(i), p.position.getY(i), p.position.getZ(i)); g.n.push(p.normal.getX(i), p.normal.getY(i), p.normal.getZ(i)); g.c.push(p.color.getX(i), p.color.getY(i), p.color.getZ(i)); g.u.push(0, 0); } }
  const y = t.body[t.body.length - 1][1] + .24; for (const s of [-1, 1]) { l.add(box(.36, .15, .08), col('#fff3cf'), M4(s * (bw / 2 - .27), type === 'traktor' ? 1.05 : y, front - (type === 'sport' ? .1 : type === 'traktor' ? -.02 : .0) + .05)); l.add(box(.34, .14, .06), col('#ff2f22'), M4(s * (bw / 2 - .26), .78, back - .1)); }
  return carCache[k] = { g: g.build(), l: l.build(), w: wheelGeo(t.wr) };
}
let poolTex = null, poolGeo = null, poolMat = null;
function carMesh(type, color) {
  if (type === 'prikolica') return trailerMesh(); const t = CARS[type], c = carGeo(type, color), o = new THREE.Group(), tilt = new THREE.Group(), b = new THREE.Mesh(c.g, phong), l = new THREE.Mesh(c.l, lampMat); b.castShadow = true; tilt.add(b, l); o.add(tilt); o.tilt = tilt; o.body = b; o.lamps = l;
  o.fw = [-1, 1].map(s => { const w = new THREE.Mesh(c.w, phong); w.position.set(s * (t.w / 2 - .1), t.wr, t.wb); w.rotation.order = 'YXZ'; o.add(w); return w; });
  if (!poolGeo) { // lisa žarometov na cesti
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d'); for (const x of [22, 42]) { const r = g.createRadialGradient(x, 122, 2, x, 70, 60); r.addColorStop(0, 'rgba(255,236,190,.85)'); r.addColorStop(1, 'rgba(255,225,170,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 128); }
    poolTex = new THREE.CanvasTexture(cv); poolGeo = new THREE.PlaneGeometry(6, 13); poolGeo.rotateX(-Math.PI / 2); poolGeo.rotateY(Math.PI); poolGeo.translate(0, .04, 8.2); poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  }
  o.pool = new THREE.Mesh(poolGeo, poolMat); o.add(o.pool);
  if (t.police) o.bar = [-1, 1].map(s => { const m = new THREE.Mesh(box(.46, .14, .26), new THREE.MeshBasicMaterial({ color: s < 0 ? 0x2b66ff : 0xff3322 })); m.position.set(s * .3, 1.74, -.4); tilt.add(m); return m; });
  return o;
}

/* ---------- ljudje ---------- */
const SKIN = ['#f0c3a0', '#d99d78', '#a86f4e', '#f6d4b8', '#7d4f38'], humMat = new THREE.MeshLambertMaterial({ vertexColors: true }), humCache = {};
const HEROES = {
  janez: { name: 'Janez', skin: '#e8b48e', shirt: '#17a398', pants: '#f1e4c8', hair: '#4a3222', cap: '#2f5a45', pat: '#ffb347', beard: 1 },
  lojzka: { name: 'Lojzka', skin: '#eab690', shirt: '#ff6b4a', pants: '#2f4858', hair: '#6b2d1f', pony: 1, pat: '#ffe2b8' },
};
const COP = { skin: '#e8b48e', shirt: '#2a4a7d', pants: '#1c2b46', hair: '#2a2220', cap: '#1c2b46', cop: 1 };
const randomStyle = () => ({ skin: pick(SKIN), shirt: pick(['#f2c14e', '#e8674a', '#7fc4b8', '#f3ead7', '#8fb8de', '#c05b7b', '#5d7f4d']), pants: pick(['#3b4a5a', '#6b5a48', '#2b2b33', '#a58d6b']), hair: pick(['#3a2a20', '#7b5230', '#d8b36a', '#b9b5ad', '#1d1a1a']), pony: Math.random() < .4, cap: Math.random() < .2 ? pick(['#a33b32', '#2f5a45']) : 0 });
const stylePool = Array.from({ length: 14 }, randomStyle);
function humanMesh(s) {
  const k = JSON.stringify(s); let c = humCache[k];
  if (!c) {
    const b = new Geo(), skin = col(s.skin), shirt = col(s.shirt), pants = col(s.pants), hair = col(s.hair), dark = col('#2a2424'), cy = (r1, r2, h, n = 8) => new THREE.CylinderGeometry(r1, r2, h, n), flat = (g, z = .62) => { g.scale(1, 1, z); return g; };
    b.add(flat(cy(.25, .19, .56, 10)), shirt, M4(0, 1.2, 0)); b.add(flat(cy(.13, .25, .1, 10)), shirt, M4(0, 1.53, 0)); b.add(flat(cy(.19, .18, .18, 10), .7), pants, M4(0, .88, 0));
    b.add(cy(.06, .07, .12), skin, M4(0, 1.6, 0)); b.add(new THREE.SphereGeometry(.145, 12, 9).scale(.92, 1.12, 1), skin, M4(0, 1.77, 0)); b.add(box(.04, .05, .05), skin, M4(0, 1.75, .15));
    for (const x of [-.055, .055]) b.add(box(.03, .03, .02), dark, M4(x, 1.79, .133)); b.add(box(.07, .015, .02), col('#9b4a3f'), M4(0, 1.69, .134));
    b.add(new THREE.SphereGeometry(.158, 12, 7, 0, TAU, 0, 1.7).scale(1, 1.1, 1.02), hair, M4(0, 1.79, -.022, -.35));
    if (s.pony) { b.add(new THREE.SphereGeometry(.07, 8, 6), hair, M4(0, 1.82, -.19)); b.add(cy(.055, .02, .34, 7), hair, M4(0, 1.66, -.23, .15)); }
    if (s.cap) { b.add(cy(.15, .165, .09, 12), col(s.cap), M4(0, 1.9, -.01)); b.add(box(.2, .02, .14), col(s.cap), M4(0, 1.865, .17, .12)); }
    if (s.beard) b.add(box(.17, .08, .05), hair, M4(0, 1.675, .112));
    if (s.cop) { b.add(box(.36, .05, .02), col('#e9edf0'), M4(0, 1.28, .152)); b.add(flat(cy(.2, .2, .06, 10), .7), dark, M4(0, .98, 0)); }
    if (s.pat) for (let i = 0; i < 14; i++) { const a = i * 2.4, y = .98 + (i % 5) * .11; b.add(box(.05, .05, .012), col(s.pat), M4(Math.sin(a) * .232, y, Math.cos(a) * .147, 0, Math.atan2(Math.sin(a) * .62, Math.cos(a)), .7)); }
    const leg = new Geo().add(cy(.095, .075, .46), pants, M4(0, -.23, 0)).add(cy(.075, .06, .4), pants, M4(0, -.62, 0)).add(box(.12, .1, .27), s.pat ? col('#f6f1e8') : dark, M4(0, -.83, .05)).build();
    const arm = new Geo().add(cy(.068, .062, .28), shirt, M4(0, -.13, 0)).add(cy(.05, .042, .32), skin, M4(0, -.41, 0)).add(new THREE.SphereGeometry(.055, 7, 6), skin, M4(0, -.6, 0)).build();
    c = humCache[k] = { b: b.build(), leg, arm };
  }
  const o = new THREE.Group(), body = new THREE.Group(), add = (g, x, y) => { const m = new THREE.Mesh(g, humMat); m.position.set(x, y, 0); m.castShadow = true; body.add(m); return m; };
  add(c.b, 0, 0); o.legs = [add(c.leg, .1, .88), add(c.leg, -.1, .88)]; o.arms = [add(c.arm, .29, 1.46), add(c.arm, -.29, 1.46)]; o.add(body); o.body = body; return o;
}
function animHuman(m, phase, amp, dt) { const s = Math.sin(phase) * amp; m.legs[0].rotation.x = s; m.legs[1].rotation.x = -s; m.arms[0].rotation.x = -s * .8; if (!m.swing) m.arms[1].rotation.x = s * .8; m.arms[0].rotation.z = .12; m.arms[1].rotation.z = -.12; m.body.position.y = Math.abs(Math.cos(phase)) * amp * .05; m.body.rotation.x = amp * .1; }
function sausageMesh() { const c = new THREE.CatmullRomCurve3([[0, 0, 0], [0, -.05, .22], [0, .02, .45], [0, .16, .62]].map(p => new THREE.Vector3(...p))); const g = new Geo().add(new THREE.TubeGeometry(c, 10, .055, 8), col('#a8412c')).add(new THREE.SphereGeometry(.055, 7, 6), col('#8a3423'), M4(0, .16, .62)); return new THREE.Mesh(g.build(), phong); }
function pumpkinGeo(c1 = '#f28a1e', c2 = '#dd6f12') { const g = new Geo(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.add(new THREE.SphereGeometry(.2, 7, 6).scale(1, 1.15, 1), col(i % 2 ? c1 : c2), M4(Math.cos(a) * .17, 0, Math.sin(a) * .17)); } g.add(new THREE.CylinderGeometry(.03, .05, .18, 5), col('#557a35'), M4(0, .28, 0, .2)); return g.build(); }
function launcherMesh() { const g = new Geo(), m = r => M4(0, 0, r, Math.PI / 2); g.add(new THREE.CylinderGeometry(.11, .09, .95, 10), col('#2f5a45'), m(.25)); g.add(new THREE.CylinderGeometry(.16, .12, .16, 10), col('#e8a13a'), m(.75)); g.add(box(.05, .2, .07), col('#4b3a2c'), M4(0, -.15, .05)); return new THREE.Mesh(g.build(), phong); }

/* ---------- zvok ---------- */
const Snd = {
  ctx: null, station: 0, stations: ['Radio Bučnica', 'Neon Štajerska', 'Izklopljen'],
  init() {
    if (this.ctx) { this.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.out = c.createGain(); this.out.gain.value = .5; const cp = c.createDynamicsCompressor(); this.out.connect(cp); cp.connect(c.destination);
    this.mus = c.createGain(); this.mus.gain.value = 0; this.mus.connect(this.out);
    const n = this.nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.eg = c.createGain(); this.eg.gain.value = 0; const f = this.ef = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; f.connect(this.eg); this.eg.connect(this.out);
    this.eo = [['sawtooth', 1], ['square', .5]].map(([t, m]) => { const o = c.createOscillator(); o.type = t; o.frequency.value = 50; o.m = m; o.connect(f); o.start(); return o; });
    this.sg = c.createGain(); this.sg.gain.value = 0; this.so = c.createOscillator(); this.so.type = 'triangle'; this.so.connect(this.sg); this.sg.connect(this.out); this.so.start();
    this.pg = c.createGain(); this.pg.gain.value = 0; this.pg.connect(this.out); this.vg = c.createGain(); this.vg.gain.value = 2; this.vg.connect(this.out); this.vf = [[700, 5], [1500, 6]].map(([f, q]) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; b.connect(this.vg); return b; });
    const cn = c.createBufferSource(), cf = c.createBiquadFilter(), cg = c.createGain(); cn.buffer = n; cn.loop = true; cf.type = 'bandpass'; cf.frequency.value = 520; cf.Q.value = .8; cg.gain.value = .07; cn.connect(cf); cf.connect(cg); cg.connect(this.pg); cn.start();
    this.kg = c.createGain(); this.kg.gain.value = 0; const kn = c.createBufferSource(); kn.buffer = n; kn.loop = true; const kf = c.createBiquadFilter(); kf.type = 'bandpass'; kf.frequency.value = 1500; kf.Q.value = 3; kn.connect(kf); kf.connect(this.kg); this.kg.connect(this.out); kn.start(); this.rs = { next: 0, step: 0 }; this.ps = { next: 0, step: 0 };
  },
  // govor: izmišljeni zlogi, vsak govorec ima svojo višino glasu
  talk(who, open) { const c = this.ctx; this.say = null; if (!c) return; let h = 0; for (const x of who) h = (h * 31 + x.charCodeAt(0)) >>> 0; this.say = { f: { 'Teta Micka': 215, 'Janez': 118, 'Lojzka': 238, 'Babica Štefka': 275, 'Fredi Turbo': 138 }[who] || 105 + h % 150, t: c.currentTime + (open ? .16 : .05), n: 0 }; if (open) { this.tone(660, c.currentTime, .07, 'sine', .16); this.tone(990, c.currentTime + .07, .09, 'sine', .16); } },
  babble() { const s = this.say, c = this.ctx; if (!s || !c) return; if (s.t < c.currentTime) s.t = c.currentTime + .01; while (s.t < c.currentTime + .08) { s.n++; if (s.n % 7 === 0 && Math.random() < .7) { s.t += .13; continue; } const d = .07 + Math.random() * .06, f = s.f * (.88 + Math.random() * .3), v = [[730, 1250], [480, 1900], [320, 2300], [520, 950], [360, 800]][Math.random() * 5 | 0]; this.vf.forEach((b, i) => b.frequency.setValueAtTime(v[i], s.t)); const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, s.t); o.frequency.linearRampToValueAtTime(f * (.9 + Math.random() * .2), s.t + d); g.gain.setValueAtTime(0, s.t); g.gain.linearRampToValueAtTime(.5, s.t + .015); g.gain.linearRampToValueAtTime(0, s.t + d); o.connect(g); this.vf.forEach(b => g.connect(b)); o.start(s.t); o.stop(s.t + d + .02); s.t += d + .02; } },
  tone(f, t, d, type = 'square', v = .1, dst, slide) { const c = this.ctx; if (!c) return; const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g); g.connect(dst || this.out); o.start(t); o.stop(t + d + .02); },
  noise(t, d, v, fr, type = 'lowpass', dst) { const c = this.ctx; if (!c) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; f.type = type; f.frequency.value = fr; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f); f.connect(g); g.connect(dst || this.out); s.start(t, Math.random() * .3, d + .05); },
  fx(n, v = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    if (n === 'hit') { this.noise(t, .2, .5 * v, 700); this.tone(110, t, .14, 'triangle', .3 * v, null, 50); } if (n === 'slap') { this.noise(t, .09, .6, 1800, 'bandpass'); this.tone(240, t, .09, 'sine', .3, null, 90); } if (n === 'swing') this.noise(t, .12, .12, 900, 'bandpass');
    if (n === 'boom') { this.noise(t, .9, .9 * v, 420); this.tone(90, t, .6, 'sine', .7 * v, null, 28); } if (n === 'shoot') { this.tone(300, t, .2, 'sine', .4, null, 70); this.noise(t, .1, .3, 900); } if (n === 'gun') this.noise(t, .12, .3 * v, 2400, 'bandpass');
    if (n === 'cluck') [0, .09, .18, .3].forEach((q, i) => this.tone(i === 3 ? 620 : 430, t + q, i === 3 ? .22 : .06, 'sawtooth', .13, null, i === 3 ? 900 : 330)); if (n === 'moo') { this.tone(150, t, 1.1, 'sawtooth', .2, this.vf && this.vf[0], 98); this.tone(98, t, 1.1, 'triangle', .3, null, 82); } if (n === 'photo') { this.noise(t, .04, .5, 4000, 'highpass'); this.noise(t + .09, .05, .4, 3000, 'highpass'); } if (n === 'clank') { this.tone(520, t, .25, 'square', .12, null, 480); this.tone(1310, t, .4, 'triangle', .2); this.noise(t, .08, .5, 2500); } if (n === 'spray') this.noise(t, .3, .16 * v, 3000, 'bandpass'); if (n === 'crack') this.noise(t, .06, .4, 3500, 'bandpass'); if (n === 'juhu') { this.tone(520, t, .3, 'triangle', .22, null, 1150); this.tone(1150, t + .28, .22, 'triangle', .2, null, 760); this.tone(760, t + .48, .4, 'triangle', .2, null, 1250); }
    if (n === 'harm') [72, 76, 79, 84].forEach((m, i) => this.tone(440 * Math.pow(2, (m - 69) / 12), t + i * .12, .3, 'sawtooth', .12)); if (n === 'kitara') [52, 59, 64, 68, 71].forEach((m, i) => this.tone(440 * Math.pow(2, (m - 69) / 12), t + i * .05, .7, 'triangle', .18)); if (n === 'tuba') [36, 43, 36].forEach((m, i) => this.tone(440 * Math.pow(2, (m - 69) / 12), t + i * .22, .25, 'sawtooth', .28)); if (n === 'bobni') { [0, .12, .24, .3, .36].forEach(q => this.noise(t + q, .1, .5, 1600, 'bandpass')); this.noise(t + .5, .5, .3, 6000, 'highpass'); }
    if (n === 'cash') [880, 1175, 1568].forEach((f, i) => this.tone(f, t + i * .07, .2, 'triangle', .2)); if (n === 'win') [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, t + i * .11, .45, 'triangle', .22)); if (n === 'fail') [330, 262, 196, 131].forEach((f, i) => this.tone(f, t + i * .18, .5, 'sawtooth', .13)); if (n === 'pip') this.tone(990, t, .12, 'triangle', .2); if (n === 'horn') { this.tone(392, t, .4, 'square', .07); this.tone(494, t, .4, 'square', .07); } if (n === 'door') { this.noise(t, .08, .35, 500); this.tone(90, t, .08, 'sine', .3); }
  },
  update(car, throttle, siren, skid, on) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, S = (p, v, k = .06) => p.setTargetAtTime(v, t, k);
    if (car && on) { const sp = Math.abs(car.vf), g = sp / CARS[car.type].max * 4.2, r = 48 + (g % 1) * 62 + Math.min(g, 4) * 13 + throttle * 12; for (const o of this.eo) S(o.frequency, r * o.m * (car.type === 'traktor' ? .6 : 1)); S(this.ef.frequency, 260 + sp * 16 + throttle * 420); S(this.eg.gain, .07 + throttle * .05); } else S(this.eg.gain, 0);
    S(this.so.frequency, t % .9 < .45 ? 620 : 830, .01); S(this.sg.gain, on ? siren * .1 : 0, .1); S(this.kg.gain, on ? skid * .12 : 0, .04);
    const pv = on ? Party.vol : 0, sp = this.speaking ? .45 : 1; S(this.mus.gain, on && car && this.station < 2 ? .5 * sp * (1 - pv) : 0, .15); S(this.pg.gain, pv * .95 * sp, .15); if (on && car && this.station < 2) this.music(t, this.rs, this.mus, this.station); if (pv > .002) this.music(t, this.ps, this.pg, 0);
  },
  music(t, st, M, station) {
    if (st.next < t) { st.next = t + .05; } const up = station === 0 && (st.step >> 6) % 4 > 1 ? 5 : 0, N = m => 440 * Math.pow(2, (m + up - 69) / 12);
    while (st.next < t + .25) {
      const s = st.step++, T = st.next;
      if (station === 0) { // polka: bas - akord, harmonika v terci
        const ch = [[48, 0], [48, 0], [55, 1], [48, 0], [53, 0], [48, 0], [55, 1], [48, 0]][(s >> 3) % 8], q = s % 8, ro = ch[0];
        if (q % 4 === 0) this.tone(N(ro - 12 + (q === 4 ? 7 : 0)), T, .24, 'triangle', .4, M); if (q % 4 === 2) { for (const i of ch[1] ? [0, 4, 10] : [0, 4, 7]) this.tone(N(ro + 12 + i), T, .11, 'sawtooth', .05, M); this.noise(T, .05, .1, 5000, 'highpass', M); }
        const A = [7, 7, 9, 7, 4, 4, 7, -9, 4, 5, 4, 2, 0, -9, 0, 2, 11, 11, 14, 11, 7, 7, 11, -9, 12, 11, 9, 7, 12, -9, 12, -9, 9, 9, 12, 9, 5, 5, 9, -9, 7, 9, 7, 5, 4, -9, 4, -9, 5, 7, 11, 14, 17, 14, 11, 7, 12, 7, 4, 7, 12, -9, 12, -9], n = A[s % 64]; if (n > -9) { this.tone(N(72 + n), T, .17, 'sawtooth', .085, M); this.tone(N(72 + n) * 1.006, T, .17, 'square', .035, M); }
        st.next += .125;
      } else { // sintvejv
        const ro = [45, 41, 48, 43][(s >> 4) % 4], q = s % 16; this.tone(N(ro - 12 + (q % 4 === 3 ? 12 : 0)), T, .13, 'sawtooth', .16, M); if (q % 8 === 0) this.tone(130, T, .2, 'sine', .7, M, 42); if (q % 8 === 4) this.noise(T, .22, .35, 1800, 'bandpass', M); if (q % 2 === 0) this.noise(T, .03, .1, 7000, 'highpass', M);
        const mi = ro === 45, ar = [0, 7, 12, mi ? 15 : 16, 19, 12, mi ? 15 : 16, 7]; this.tone(N(ro + 12 + ar[s % 8]), T, .22, 'square', .045, M); if (q === 0) for (const i of [0, mi ? 3 : 4, 7, 14]) this.tone(N(ro + 24 + i), T, 1.9, 'triangle', .06, M); if (s % 64 > 31 && q % 6 === 0) this.tone(N(69 + [0, 3, 7, 10, 12][(s >> 2) % 5]), T, .5, 'sawtooth', .06, M);
        st.next += .142;
      }
    }
  },
};
