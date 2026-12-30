'use strict';
// Grafika: listje iz slik, trava in posevki v vetru, odsevi v oknih, svetlobni krogi pod svetilkami ter končna obdelava slike (senčenje kotov, žarenje, barve).
const Gfx = {
  noise: 'float gh1(vec2 p){p=mod(p,997.);vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float gn1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh1(i),gh1(i+vec2(1,0)),f.x),mix(gh1(i+vec2(0,1)),gh1(i+vec2(1,1)),f.x),f.y);}\n',
  leafTex(low) { // levi rob je bel za debla, nato šop listov in smrekova veja
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 56, 512);
    let s = 91; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 210; i++) { const a = R() * TAU, r = Math.pow(R(), .6) * 190, x = 296 + Math.cos(a) * r, y = 256 + Math.sin(a) * r, v = 118 + R() * 137 * (.45 + i / 380) | 0, l = 19 + R() * 13; g.save(); g.translate(x, y); g.rotate(a + (R() - .5) * 2.2); g.fillStyle = `rgb(${v},${v},${v * .86 | 0})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * .72, l, 0); g.quadraticCurveTo(0, l * .72, -l, 0); g.fill(); g.strokeStyle = 'rgba(30,40,20,.35)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l * .8, 0); g.stroke(); g.restore(); }
    g.lineCap = 'round'; const twig = (x0, y0, x1, y1, n, len, w) => { g.strokeStyle = '#7a6a58'; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); const d = Math.atan2(y1 - y0, x1 - x0); for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, v = 130 + R() * 125 | 0; for (const o of [1, -1]) { const a = d + o * (.75 + R() * .3), l = len * (1.1 - t * .5); g.strokeStyle = `rgb(${v * .92 | 0},${v},${v * .95 | 0})`; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } } };
    for (let i = 0; i < 9; i++) { const y = 470 - i * 48, l = 190 * (1 - i / 11); for (const o of [1, -1]) twig(776, y, 776 + o * l, y - l * .42, 20, 30, 4); } twig(776, 500, 776, 14, 44, 30, 8);
    const D = g.getImageData(0, 0, 1024, 512), d = D.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 250) { const k = d[i + 3] / 255; d[i] = d[i] * k + 150 * (1 - k); d[i + 1] = d[i + 1] * k + 158 * (1 - k); d[i + 2] = d[i + 2] * k + 130 * (1 - k); } // brez temnega roba
    const t = new THREE.DataTexture(new Uint8Array(d.buffer), 1024, 512, THREE.RGBAFormat); t.flipY = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.encoding = THREE.sRGBEncoding; t.anisotropy = low ? 1 : 4; return t;
  },
  // listna kartica: središče c, velikost s; normale gledajo iz krošnje, da je senčenje mehko
  card(t, p, n, s, k, sh, reg, roll, up = .35) {
    const N = new THREE.Vector3(...n).normalize(), A = new THREE.Vector3(Math.sin(roll), Math.cos(roll) * .8, Math.cos(roll * 1.7)).cross(N).normalize(), B = new THREE.Vector3().crossVectors(N, A), h = s / 2, P = (a, b) => [p[0] + (A.x * a + B.x * b) * h, p[1] + (A.y * a + B.y * b) * h, p[2] + (A.z * a + B.z * b) * h], [u0, u1] = reg ? [.555, .96] : [.085, .493], q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], uv = [[u0, .06], [u1, .06], [u1, .94], [u0, .94]], i0 = t.n.length;
    t.tri(q[0], q[1], q[2], N.x, N.y, N.z, k, uv[0], uv[1], uv[2]); t.tri(q[0], q[2], q[3], N.x, N.y, N.z, k, uv[0], uv[2], uv[3]);
    for (let i = i0, j = 0; i < t.n.length; i += 3, j++) { const v = [t.p[i] - sh[0], t.p[i + 1] - sh[1], t.p[i + 2] - sh[2]], l = Math.hypot(...v) || 1; t.n[i] = v[0] / l; t.n[i + 1] = v[1] / l + up; t.n[i + 2] = v[2] / l; }
  },
  crown(t, x, y, z, r, n, s, hex, sy = .85) {
    const c = col(hex); { const q = new THREE.IcosahedronGeometry(r * .7, 1); q.scale(1, sy, 1); t.add(q, shade(c, .5), M4(x, y, z)); }
    for (let i = 0; i < n; i++) { const v = 1 - 2 * (i + .5) / n, a = i * 2.39996 + x, q = Math.sqrt(1 - v * v), d = [Math.cos(a) * q, v, Math.sin(a) * q], e = r * (.74 + ((i * 37) % 11) / 11 * .3), f = clamp(.62 + v * .3 + ((i * 53) % 7) * .035, .4, 1.15); this.card(t, [x + d[0] * e, y + d[1] * e * sy, z + d[2] * e], [d[0] + Math.sin(i * 7.1) * .5, d[1] + Math.cos(i * 3.3) * .5, d[2] + Math.sin(i * 5.7) * .5], s, shade(c, f * 1.72), [x, y - r * .3, z], 0, i * 1.9); }
  },
  spruce(t) {
    t.add(new THREE.ConeGeometry(1.15, 7.4, 7, 1, true), col('#142419'), M4(0, 5, 0)); const c = col('#4f7d5b');
    for (let i = 0; i < 9; i++) { const y = 1.75 + i * .82, r = 2.25 - i * .225, n = i > 6 ? 5 : 8; for (let j = 0; j < n; j++) { const a = (j + (i % 2) * .5) / n * TAU + i * .3, dx = Math.cos(a), dz = Math.sin(a), w = r * .52, k = shade(c, .72 + i * .06 + (j % 3) * .07), P = (o, e, h) => [dx * o - dz * e, y + h, dz * o + dx * e], q = [P(.1, -w, .5), P(.1, w, .5), P(r, w, -.42), P(r, -w, -.42)], uv = [[.56, .04], [.955, .04], [.955, .98], [.56, .98]], i0 = t.n.length; t.tri(q[0], q[1], q[2], 0, 1, 0, k, uv[0], uv[1], uv[2]); t.tri(q[0], q[2], q[3], 0, 1, 0, k, uv[0], uv[2], uv[3]); for (let m = i0; m < t.n.length; m += 3) { t.n[m] = dx * .75; t.n[m + 1] = .66; t.n[m + 2] = dz * .75; } } }
    t.add(new THREE.ConeGeometry(.28, 1.5, 5), c, M4(0, 9.5, 0));
  },
  leafMat(map, wt) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: .4, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { s.uniforms.wt = wt; s.vertexShader = 'uniform float wt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat wp=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17,wg=.6+.4*sin(wt*.31+wp*.3);transformed.x+=(sin(wt*.9+wp)*.014*position.y+sin(wt*4.1+position.y*5.+wp)*.022*step(1.2,position.y))*wg;transformed.z+=cos(wt*.7+wp)*.011*position.y*wg;\n#endif');
      s.fragmentShader = s.fragmentShader.replace(/\( gl_FrontFacing \) \? vLightFront : vLightBack/g, 'vLightFront').replace(/\( gl_FrontFacing \) \? vIndirectFront : vIndirectBack/g, 'vIndirectFront').replace('#include <alphatest_fragment>', 'vec2 tw=fwidth(vUv)*vec2(1024.,512.);if(vUv.x>.06){diffuseColor.a*=1.+max(0.,log2(max(tw.x,tw.y)))*.42;}\n#include <alphatest_fragment>'); };
    return m;
  },
  leafDepth: map => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .4, side: THREE.DoubleSide }),
  facade(m) { // omet z rahlimi madeži, stekla odsevajo nebo
    m.onBeforeCompile = s => { const u = World.sky.material.uniforms; s.uniforms.sTop = u.top; s.uniforms.sHor = u.hor; s.uniforms.sNight = u.night;
      s.vertexShader = 'varying vec3 fP,fN;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nfP=(modelMatrix*vec4(transformed,1.)).xyz;fN=mat3(modelMatrix)*objectNormal;');
      s.fragmentShader = 'varying vec3 fP,fN;uniform vec3 sTop,sHor;uniform float sNight;float fGl;\n' + Gfx.noise + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
 vec3 tx=texture2D(map,vUv).rgb;fGl=smoothstep(1.12,1.4,tx.b/(tx.r+.002))*(1.-smoothstep(.12,.3,tx.r));float fd=length(fP-cameraPosition),fk=1.-smoothstep(60.,190.,fd);
 float fn=1.-smoothstep(25.,75.,fd);if(fn>0.&&fract(vUv.x)+fract(vUv.y)>.0001){vec3 up=texture2D(map,vUv+vec2(.0022,.0052)).rgb,ed=texture2D(map,vUv+vec2(-.0011,.0012)).rgb;float gu=smoothstep(1.12,1.4,up.b/(up.r+.002))*(1.-smoothstep(.12,.3,up.r)),wa=step(.75,min(up.r,min(up.g,up.b)));diffuseColor.rgb*=1.-fn*.5*(1.-gu)*fGl*wa;diffuseColor.rgb*=1.+fn*clamp(dot(tx-ed,vec3(.33)),-.35,.35)*.7*(1.-fGl);}
 vec2 fq=vec2(fP.x*fN.z-fP.z*fN.x,fP.y);if(abs(fN.y)>.7)fq=fP.xz;float f1=gn1(fq*.55),f2=gn1(fq*vec2(2.6,.5)+7.),f3=gn1(fq*13.);diffuseColor.rgb*=mix(1.,(.9+f1*.13)*(.95+f2*.09)*(.965+f3*.07),(1.-fGl)*(.35+.65*fk));`)
        .replace('#include <envmap_fragment>', `#include <envmap_fragment>
 if(fGl>0.){vec3 fv=normalize(fP-cameraPosition),fr=reflect(fv,normalize(fN));float ff=.16+.7*pow(1.-abs(dot(fv,normalize(fN))),3.);vec3 sk=mix(sHor,sTop,smoothstep(0.,.55,fr.y));sk=mix(sk,vec3(.2,.24,.2)*(1.-sNight*.8),smoothstep(.06,-.05,fr.y));outgoingLight=mix(outgoingLight,sk*sk,ff*fGl*(1.-sNight*.6));}`); };
  },
  // tekoča voda: drobni valovi, odsev neba, temnejša globina
  water(m) {
    m.onBeforeCompile = s => { const u = World.sky.material.uniforms; s.uniforms.wt = World.wt; s.uniforms.sTop = u.top; s.uniforms.sHor = u.hor; s.uniforms.sNight = u.night;
      s.vertexShader = 'varying vec2 wuv;varying vec3 wps;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nwuv=uv;wps=position;');
      s.fragmentShader = 'uniform float wt,sNight;uniform vec3 sTop,sHor;varying vec2 wuv;varying vec3 wps;\n' + Gfx.noise + `float wv(vec2 p){return gn1(p*vec2(1.1,.42)-vec2(0.,wt*.55))*.5+gn1(p*vec2(2.9,1.3)+vec2(wt*.25,-wt*1.5))*.32+gn1(p*vec2(7.,3.4)-vec2(wt*.3,wt*3.4))*.18;}\n` + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 vec2 wp=vec2(wuv.x*4.6,wuv.y*10.);float wk=1.-smoothstep(25.,120.,length(wps-cameraPosition)),w0=wv(wp),wx=wv(wp+vec2(.09,0.))-w0,wz=wv(wp+vec2(0.,.12))-w0;vec3 wn=normalize(vec3(wx*2.4*wk,1.,wz*2.4*wk));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);float fo=smoothstep(.6,.78,w0+.12*gn1(wp*9.))*wk;diffuseColor.rgb=mix(diffuseColor.rgb*(.9+w0*.2),vec3(.6,.68,.62),fo*.07);`)
        .replace('#include <envmap_fragment>', `#include <envmap_fragment>
 vec3 wd=normalize(wps-cameraPosition),wr=reflect(wd,wn);float wf=.05+.8*pow(1.-max(dot(-wd,wn),0.),4.);vec3 sk=mix(sHor,sTop,smoothstep(0.,.5,abs(wr.y)));sk=mix(sk,vec3(.17,.22,.13),.55*smoothstep(.45,.1,abs(wr.y)));outgoingLight=mix(outgoingLight,sk*sk,wf*(1.-sNight*.4));`); };
  },
  // asfalt z zrnom, krpami in razpokami; pločnik iz plošč
  road(m) { const f0 = m.onBeforeCompile; m.onBeforeCompile = s => { f0.call(m, s); s.fragmentShader = Gfx.noise + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 vec2 rp=vUv/.13;float rz=1./gl_FragCoord.w,rn=1.-smoothstep(14.,70.,rz),rl=dot(vColor,vec3(.3,.59,.11));
 if(rl<.2){float a=gn1(rp*.09),b=gn1(rp*.7+9.);diffuseColor.rgb*=.8+a*.26+b*.16;vec2 c=floor(rp/vec2(6.,4.)+gn1(floor(rp/19.))*3.);float h=gh1(c);if(h>.95)diffuseColor.rgb*=.8;
  if(rn>0.){float g=gn1(rp*19.)*.4+gn1(rp*53.)*.6;diffuseColor.rgb*=mix(1.,.72+.56*g,rn*.85);vec2 q=rp*.42+vec2(gn1(rp*1.7),gn1(rp*1.7+31.))*.55;float r=abs(gn1(q)-.5),k=smoothstep(.013,.003,r)*smoothstep(.62,.8,gn1(rp*.11+50.));diffuseColor.rgb*=1.-k*.38*rn;}}
 else if(rl<.34)diffuseColor.rgb*=.78+.4*gn1(rp*1.3)*(.6+.6*gn1(rp*19.));
 else if(rl<.58){vec2 t=rp*1.9;float o=mod(floor(t.y),2.)*.5;vec2 c=vec2(t.x+o,t.y),e=abs(fract(c)-.5);float j=smoothstep(.44,.485,max(e.x,e.y)),h=gh1(floor(c));diffuseColor.rgb*=mix(.94+.1*gn1(rp*.5),(.88+h*.17)*(1.-j*.34)*(.93+.12*gn1(rp*17.)),rn);}
 else diffuseColor.rgb*=.8+.24*gn1(rp*5.)*(.7+.5*gn1(rp*31.));`); }; },
  // svetlobni krogi pod uličnimi svetilkami
  pools(scene, L) {
    const P = [], C = [], n = 12; for (let i = 0; i < L.length; i += 3) { const x = L[i], z = L[i + 2], h = (a, r) => { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; return [X, HY(X, Z) + .05, Z]; }, y0 = L[i + 1] - 6.1; for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU; for (const [r0, r1, c0, c1] of [[0, 3.5, 1, .62], [3.5, 7, .62, .2], [7, 11, .2, 0]]) { const q = [h(a, r0), h(a, r1), h(b, r1), h(b, r0)]; if (q.some(v => Math.abs(v[1] - y0) > 3)) continue; const add = (v, c) => { P.push(...v); C.push(c, c * .74, c * .42); }; add(q[0], c0); add(q[2], c1); add(q[1], c1); if (r0) { add(q[0], c0); add(q[3], c0); add(q[2], c1); } } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, opacity: 0, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -60 })); m.renderOrder = 3; m.visible = false; m.frustumCulled = false; scene.add(m); return m;
  }
};

/* ---------- končna obdelava ---------- */
const Post = { on: false, q: 2,
  init(r) {
    this.r = r; this.ok = r.capabilities.isWebGL2 && !World.low; if (!this.ok) return; const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(), cm = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; sc.add(quad); this.quad = quad; this.sc = sc; this.cm = cm;
    const V = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: V, fragmentShader: 'varying vec2 v;\n' + f, depthTest: false, depthWrite: false, toneMapped: false });
    const D = 'uniform sampler2D tD;uniform vec2 nf,pr,px;float lz(vec2 p){float z=texture2DLodEXT(tD,p,0.).x*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));}vec3 vp(vec2 p){float z=lz(p);return vec3((p*2.-1.)*pr*z,z);}\n';
    this.ao = mk({ tD: { value: null }, nf: { value: new THREE.Vector2() }, pr: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() } }, D + `void main(){vec3 p=vp(v);if(p.z>130.){gl_FragColor=vec4(1.);return;}
vec3 dx=vp(v+vec2(px.x,0.))-p,ex=p-vp(v-vec2(px.x,0.)),dy=vp(v+vec2(0.,px.y))-p,ey=p-vp(v-vec2(0.,px.y));vec3 n=normalize(cross(abs(dx.z)<abs(ex.z)?dx:ex,abs(dy.z)<abs(ey.z)?dy:ey));if(n.z>0.)n=-n;
float a=6.2831*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),R=1.25,o=0.;vec2 rr=vec2(R)/(pr*2.*p.z);rr=min(rr,vec2(.09,.12));
for(int i=0;i<10;i++){float t=(float(i)+.5)/10.,b=a+float(i)*2.39996;vec2 sv=v+vec2(cos(b),sin(b))*rr*t;if(sv.x<.002||sv.x>.998||sv.y<.002||sv.y>.998)continue;vec3 s=vp(sv)-p;float l=length(s);o+=max(0.,dot(n,s)/(l+.001)-.12-.0015*p.z)*smoothstep(R*1.7,R*.4,l);}
gl_FragColor=vec4(vec3(mix(clamp(1.-o*.21,0.,1.),1.,smoothstep(70.,130.,p.z))),1.);}`);
    this.br = mk({ tC: { value: null }, px: { value: new THREE.Vector2() }, th: { value: .8 } }, 'uniform sampler2D tC;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++)c+=min(texture2D(tC,v+px*vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)).rgb,vec3(1.));c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(th,1.,l),1.);}');
    this.bl = mk({ tC: { value: null }, d: { value: new THREE.Vector2() } }, 'uniform sampler2D tC;uniform vec2 d;void main(){vec3 c=texture2D(tC,v).rgb*.2;c+=(texture2D(tC,v+d*1.4).rgb+texture2D(tC,v-d*1.4).rgb)*.2;c+=(texture2D(tC,v+d*3.3).rgb+texture2D(tC,v-d*3.3).rgb)*.13;c+=(texture2D(tC,v+d*5.4).rgb+texture2D(tC,v-d*5.4).rgb)*.07;gl_FragColor=vec4(c,1.);}');
    this.ray = mk({ tC: { value: null }, tD: { value: null }, sp: { value: new THREE.Vector2() }, asp: { value: 1 } }, 'uniform sampler2D tC,tD;uniform vec2 sp;uniform float asp;void main(){vec2 d=(sp-v)/22.,p=v+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));float s=0.,w=1.;for(int i=0;i<22;i++){float sky=step(.99999,texture2DLodEXT(tD,p,0.).x);vec2 q=(p-sp)*vec2(asp,1.);s+=sky*w*smoothstep(.55,0.,length(q));w*=.94;p+=d;}gl_FragColor=vec4(vec3(s/13.),1.);}');
    this.fin = mk({ tR: { value: null }, rc: { value: new THREE.Color(0, 0, 0) }, tC: { value: null }, tA: { value: null }, tB: { value: null }, tD: { value: null }, nf: { value: new THREE.Vector2() }, pr: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, hp: { value: new THREE.Vector2() }, bs: { value: .5 }, night: { value: 0 } }, D + `uniform sampler2D tC,tA,tB,tR;uniform vec3 rc;uniform vec2 hp;uniform float bs,night;void main(){vec3 c=texture2D(tC,v).rgb;float z=lz(v),w=0.,a=0.;for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++){vec2 q=v+(vec2(x,y)-.5)*hp;float k=1./(.02+abs(lz(q)-z)/(z*.02+.05));a+=texture2D(tA,q).r*k;w+=k;}a/=w;
vec3 s=(texture2D(tC,v+vec2(px.x,0.)).rgb+texture2D(tC,v-vec2(px.x,0.)).rgb+texture2D(tC,v+vec2(0.,px.y)).rgb+texture2D(tC,v-vec2(0.,px.y)).rgb)*.25;c=clamp(c+(c-s)*.22,0.,1.);
c*=mix(vec3(.16,.18,.26),vec3(1.),a);vec3 b=texture2D(tB,v).rgb;c=1.-(1.-c)*(1.-b*bs);if(rc.r>.001)c=1.-(1.-c)*(1.-clamp(texture2D(tR,v).r*rc,0.,.6));
float l=dot(c,vec3(.3,.59,.11));{float gx=max(0.,c.g-max(c.r,c.b));c=mix(c,vec3(l),clamp(gx*1.1,0.,.3));}c=mix(vec3(l),c,1.05);c=mix(c,c*c*(3.-2.*c),.22);c+=vec3(.012,.004,-.012)*(1.-night)*l;vec2 g=v-.5;c*=1.-dot(g,g)*.42;c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;gl_FragColor=vec4(c,1.);}`);
  },
  size() { if (!this.ok || !this.q) { this.on = false; return; } const v = this.r.getDrawingBufferSize(new THREE.Vector2()), w = v.x, h = v.y; if (this.on && this.w === w && this.h === h) return; for (const k of ['C', 'A', 'B', 'E', 'R']) if (this[k]) this[k].dispose(); this.w = w; this.h = h; const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false };
    this.C = new THREE.WebGLMultisampleRenderTarget(w, h, { ...o, depthBuffer: true }); this.C.samples = 4; this.C.texture.encoding = THREE.sRGBEncoding; this.C.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.A = new THREE.WebGLRenderTarget(w >> 1, h >> 1, o); this.B = new THREE.WebGLRenderTarget(w >> 2, h >> 2, o); this.E = new THREE.WebGLRenderTarget(w >> 2, h >> 2, o); this.R = new THREE.WebGLRenderTarget(w >> 2, h >> 2, o); this.on = true; },
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cm); },
  render(scene, cam) {
    const r = this.r; if (!this.on) { r.render(scene, cam); return; } r.setRenderTarget(this.C); r.render(scene, cam); const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const T = Math.tan(cam.fov * Math.PI / 360), n = World.night || 0;
    for (const m of [this.ao, this.fin]) { const u = m.uniforms; u.tD.value = this.C.depthTexture; u.nf.value.set(cam.near, cam.far); u.pr.value.set(T * cam.aspect, T); u.px.value.set(1 / this.w, 1 / this.h); }
    this.pass(this.ao, this.A); this.br.uniforms.tC.value = this.C.texture; this.br.uniforms.px.value.set(1 / this.w, 1 / this.h); this.br.uniforms.th.value = lerp(.86, .62, n); this.pass(this.br, this.B);
    for (let i = 0; i < 2; i++) { this.bl.uniforms.tC.value = this.B.texture; this.bl.uniforms.d.value.set((1 + i * 1.6) / this.B.width, 0); this.pass(this.bl, this.E); this.bl.uniforms.tC.value = this.E.texture; this.bl.uniforms.d.value.set(0, (1 + i * 1.6) / this.B.height); this.pass(this.bl, this.B); }
    const f = this.fin.uniforms, sv = (this.sv = this.sv || new THREE.Vector3()).copy(World.sky.material.uniforms.sun.value), up = sv.y; { sv.multiplyScalar(5000).add(cam.position).applyMatrix4(cam.matrixWorldInverse); const z = sv.z; sv.applyMatrix4(cam.projectionMatrix); const k = z < 0 && n < .75 ? clamp(1.5 - Math.max(Math.abs(sv.x), Math.abs(sv.y)), 0, 1) * lerp(.62, .26, clamp(up * 1.5, 0, 1)) * (1 - n) : 0; f.rc.value.copy(World.sky.material.uniforms.sc.value).multiplyScalar(k); if (k > .01) { const u = this.ray.uniforms; u.tC.value = this.C.texture; u.tD.value = this.C.depthTexture; u.sp.value.set(sv.x * .5 + .5, sv.y * .5 + .5); u.asp.value = cam.aspect; this.pass(this.ray, this.R); f.tR.value = this.R.texture; } else f.rc.value.setRGB(0, 0, 0); } f.tC.value = this.C.texture; f.tA.value = this.A.texture; f.tB.value = this.B.texture; f.hp.value.set(1 / this.A.width, 1 / this.A.height); f.bs.value = lerp(.22, .75, n); f.night.value = n; this.pass(this.fin, null); r.shadowMap.autoUpdate = au;
  }
};
