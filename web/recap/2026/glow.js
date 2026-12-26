// Renderer of the film: one cloud of 262144 points of light that flies from one picture into the next, every point to its own place.
// A picture ("formation") is three textures: place and size, colour and order, motion. It lives around its own origin and has its own
// camera; two pictures are mixed in the space of the camera, so any scale can fly into any other: a city into a cube, a cube into a list.
import { engine } from "./engine.js"; import { eye } from "./track.js";

export const SIDE = 512, N = SIDE * SIDE;
// Ways a point moves inside a picture (texture M: vector and w = MODE + strength 0..0.99)
export const MODE = {
  still: 0,   // xyz: normal of the surface (points of a far side fade) or 0
  run: 1,     // runs along xyz again and again; strength: laps in 5 seconds
  orbit: 2,   // turns around the vertical axis through xyz; strength .5 = still, more or less = to one or the other side
  dust: 3,    // drifts in a box of size xyz around the origin
  rise: 4,    // rises by xyz.y and sways, for lanterns; strength: laps in 40 seconds
  shake: 5,   // trembles around its place by up to xyz
  badge: 7,   // a thing that hangs on the screen and not in the picture: x, y -.5..+.5 of its side, see icon in render()
  skin: 6,    // surface of a figure, xyz: normal; the edge of the figure is bright, its middle is dim, the far side is hidden
};
const POINT = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D uPA,uCA,uMA,uPB,uCB,uMB;
uniform mat3 uRA,uRB;uniform vec3 uOA,uOB;uniform vec4 uLA,uLB; // rotation into the camera; L: 1/distance, shift x, shift y, size factor
uniform vec4 uGA,uGB; // time on the page, order shown up to (0..1), far fade, focus blur
uniform vec4 uV;      // tan of half fov x, y, height in pixels, lowest line of the text (ndc y)
uniform vec4 uK;      // progress of the flight, time, gain, share of points in use
uniform highp usampler2D uMP; // pairs of points, see match.js
uniform vec4 uF;      // flight: seconds of standing still at the start (as a share), spread in time, bend of the streams, how early the colour changes
uniform vec4 uI;      // the badge: place on the screen (-1..1), its side as a share of the height, light
uniform vec3 uJ;      // how it is turned around the vertical and the horizontal axis, how much of it has gathered 0..1
uniform vec3 uZ;      // zoom: how many times bigger the finished picture is, and its shift (ndc)
uniform float uN;     // how much brighter a point is when it has just appeared: 0 for the city, its order is not about time
uniform int uM;       // 0: the pictures have the same points in the same order, 1: pairs by the map
out vec4 vC;out float vS;
float badge=0.;
float h1(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
vec3 h3(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec3 swirl(vec3 p){return vec3(sin(p.y*3.1+p.z*1.7+uK.y*.31),sin(p.z*2.7+p.x*2.1-uK.y*.27),sin(p.x*3.3-p.y*1.9+uK.y*.23));}
float ease(float k){return k*k*k*(k*(k*6.-15.)+10.);}
// Point of a picture in the space of its camera (distance to the origin = 1), its light and its size
void place(vec4 P,vec4 C,vec4 M,mat3 R,vec3 O,vec4 L,vec4 G,float h,float id,out vec3 q,out vec3 col,out float s){
  if(M.w>6.99){float S=uI.z*2.*uV.y,cy=cos(uJ.x),sy=sin(uJ.x),cx=cos(uJ.y),sx=sin(uJ.y);vec3 l=vec3(P.x*cy,P.y,-P.x*sy);l=vec3(l.x,l.y*cx-l.z*sx,l.y*sx+l.z*cx);badge=1.;
    // it gathers where it stands: every point comes to its place from a little to the side, one after another
    vec3 g=h3(id+7.);float k=clamp(uJ.z*1.9-.9*(.6*g.z+.4*(.5+P.y)),0.,1.),e=ease(k),b=g.x*6.283;vec2 far=vec2(cos(b),sin(b))*(.12+.58*g.y)*(1.-e);
    q=vec3((uI.xy-L.yz)*uV.xy+(l.xy+far)*S,l.z*S);col=C.rgb*C.rgb*uI.w*smoothstep(0.,.45,k)*mix(.55,1.,e)*(.86+.14*sin(uK.y*(.6+2.6*h)+h*77.));s=P.w*S*mix(h>.8?2.2:1.2,1.,e);return;}
  vec3 p=P.xyz;float md=floor(M.w+.001),k=fract(M.w+.001),v=1.,t=uK.y;
  if(md<.5){float n=length(M.xyz);if(n>.5){vec3 e=transpose(R)*vec3(0,0,1)/L.x+O-p;v=smoothstep(-.10,.30,dot(M.xyz/n,normalize(e)));}v*=.80+.20*sin(t*(.6+2.6*h)+h*77.);}
  else if(md<1.5){float f=fract(t*k*.2+h1(id+3.));p+=M.xyz*f;v=smoothstep(0.,.06,f)*smoothstep(1.,.94,f);}
  else if(md<2.5){float a=t*(k-.5)*2.;vec2 d=p.xz-M.xz;p.xz=M.xz+vec2(d.x*cos(a)-d.y*sin(a),d.x*sin(a)+d.y*cos(a));vec3 dd=vec3(p.x-M.x,0.,p.z-M.z);vec3 e=transpose(R)*vec3(0,0,1);v=(.75+.25*sin(t*(.7+2.*h)+h*50.))*mix(.22,1.,smoothstep(-.7,.5,dot(dd/max(length(dd),1e-5),e)));}
  else if(md<3.5){vec3 b=max(M.xyz,vec3(1e-3));p=(fract(p/b+vec3(.013,-.02,.009)*t*(.4+h)+.02*swirl(p/b*4.))-.5)*b;v=.55+.45*sin(t*(.5+h)+h*90.);}
  else if(md<4.5){float f=fract(t*k*.025+C.a);p+=M.xyz*f+vec3(sin(t*.4+h*40.),0,cos(t*.33+h*70.))*length(M.xyz)*.012;v=(.8+.2*sin(t*5.+h*60.));}
  else if(md>5.5){vec3 e=transpose(R)*vec3(0,0,1)/L.x+O-p;float d=dot(normalize(M.xyz),normalize(e));v=smoothstep(-.02,.10,d)*(.30+1.5*pow(1.-clamp(d,0.,1.),2.2))*(.88+.12*sin(t*(.6+2.*h)+h*77.));}
  else p+=M.xyz*sin(vec3(t*(1.+h),t*(1.3+h*.7),t*(.9+h*1.1))+h*vec3(50,70,90));
  float shown=md>3.5&&md<4.5?1.:smoothstep(C.a-.012,C.a+.004,G.y*1.02);float fresh=(md>3.5&&md<4.5?0.:1.)*exp(-max(G.y*1.02-C.a,0.)*22.)*step(.004,C.a)*step(C.a,G.y*1.02)*step(G.y,.999)*uN;
  q=R*(p-O)*L.x;col=C.rgb*C.rgb*v*shown*(1.+2.5*fresh);s=P.w*L.x*L.w*(1.+fresh);
}
ivec2 cell(int i){return ivec2(i%${SIDE},i/${SIDE});}
void inA(int i,out vec3 q,out vec3 c,out float s){ivec2 at=cell(i);float id=float(i);place(texelFetch(uPA,at,0),texelFetch(uCA,at,0),texelFetch(uMA,at,0),uRA,uOA,uLA,uGA,h1(id+.5),id,q,c,s);}
void inB(int i,out vec3 q,out vec3 c,out float s){ivec2 at=cell(i);float id=float(i);place(texelFetch(uPB,at,0),texelFetch(uCB,at,0),texelFetch(uMB,at,0),uRB,uOB,uLB,uGB,h1(id+.5),id,q,c,s);}
void main(){
  int v=gl_VertexID,at=0;float id=float(v),s,fl=0.,m=0.;vec3 q,col;if(uK.w<1.&&h1(id*3.1+4.)>uK.w){gl_Position=vec4(9,9,9,1);gl_PointSize=1.;vC=vec4(0);vS=1.;return;} // m: 0 = on the first picture, 1 = on the second
  if(uK.x<=0.)inA(v,q,col,s);
  else if(uM==0){vec3 b,cb;float sb;inA(v,q,col,s);inB(v,b,cb,sb);m=uK.x<.5?4.*uK.x*uK.x*uK.x:1.-pow(-2.*uK.x+2.,3.)*.5;q=mix(q,b,m);col=mix(col,cb,m);s=mix(s,sb,m);}
  else{uvec2 w=texelFetch(uMP,cell(v),0).xy;int j=int(w.x&0x3FFFFu),help=int(w.y&0x3FFFFu),way=int(w.x>>26);float late=float(w.x>>18&255u)/255.,g=float(w.y>>18&255u)/255.,hold=uF.x,x=clamp((uK.x-hold)/(1.-hold),0.,1.),k=clamp(x*(1.+uF.y)-late*uF.y,0.,1.),gone=hold>0.?1.-smoothstep(0.,hold,uK.x):1.-smoothstep(0.,.20,k),light=1.;bool stay=hold>0.?uK.x<hold:k<.20;
    int from=-1,to=-1; // flight between two points, or a point in its place
    if(way==0){from=v;to=j;}else if(way==1){if(stay){from=v;light=gone;}else{from=help;to=j;light=smoothstep(hold>0.?0.:.05,.5,ease(k));}}
    else if(way==2){if(k<.80){from=v;to=help;light=1.-smoothstep(.55,.94,ease(k));}else{to=j;light=smoothstep(.80,1.,k);}}
    else if(uK.x<.5){from=v;light=1.-smoothstep(0.,max(.38,hold),uK.x);}else{to=j;light=smoothstep(.62,1.,uK.x);}
    if(to<0)inA(from,q,col,s);else if(from<0){inB(to,q,col,s);m=1.;}
    else{vec3 a,b,ca,cb;float sa,sb;inA(from,a,ca,sa);inB(to,b,cb,sb);m=ease(k);fl=sin(3.14159*m);vec3 d=b-a;float far=min(length(d.xy),.7);q=mix(a,b,m);q.xy+=vec2(-d.y,d.x)*uF.z*(g*2.-1.)*fl;q.z+=far*.30*fl;q+=(swirl(mix(a,b,m)*1.6+g*7.)*.035+(h3(id+1.)-.5)*.05)*fl*far;
      col=mix(ca,cb,max(m,uF.w*smoothstep(0.,max(hold,.01),uK.x)))*(1.+.35*fl);s=mix(sa,sb,m);}
    col*=light;}
  vec2 off=mix(uLA.yz,uLB.yz,m),gz=mix(uGA.zw,uGB.zw,m);
  float z=1.-q.z;if(z<.03||s<=0.){gl_Position=vec4(9,9,9,1);gl_PointSize=1.;vC=vec4(0);vS=1.;return;}
  vec2 n=(q.xy/(z*uV.xy)+off)*uZ.x+uZ.yz;float px=uV.z*.5/uV.y*uZ.x,S=s*px/z,coc=abs(1.-1./z)*gz.y*uV.z*.016;float R=sqrt(S*S+coc*coc),mm=max(R,1.15);
  float en=min(S*S/(R*R),1.)*sq2(R,mm);float far=exp(-max(z-1.,0.)*gz.x)*smoothstep(.03,.18,z);
  float under=mix(1.,smoothstep(uV.w+.06,uV.w-.10,n.y),1.-.35*fl);if(badge>.5)under=1.; // nothing shines behind the text
  vC=vec4(col*en*far*under*uK.z,1.);vS=clamp(coc/max(S,.6),0.,1.);gl_Position=vec4(n,clamp(z*.05,0.,.99),1.);gl_PointSize=min(mm*2.,150.);
}`.replace("void main(){", "float sq2(float r,float m){return r*r/(m*m);}\nvoid main(){");
const SPARK = `#version 300 es
precision highp float;in vec4 vC;in float vS;out vec4 o;
void main(){vec2 d=gl_PointCoord*2.-1.;float r=dot(d,d);if(r>1.)discard;float core=exp(-r*5.5),disc=smoothstep(1.,.62,r)*.42;o=vec4(vC.rgb*mix(core,disc,vS),0);}`;
const QUAD = `#version 300 es\nprecision highp float;out vec2 u;void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(u*2.-1.,0,1);}`, FS = `#version 300 es\nprecision highp float;precision highp sampler2D;in vec2 u;out vec4 o;`;

export function glow(canvas) {
  const E = engine(canvas, { keep: true, light: true }); if (!E) return null; const { gl, link, set, use, quad, texture, fbo } = E;
  const F = E.hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
  const PT = link(POINT, SPARK, "points"), BG = link(QUAD, FS + `uniform vec3 uA,uB,uG;uniform vec4 uP;uniform vec2 uS;void main(){vec2 d=(u-uP.xy)*vec2(uS.x/uS.y,1.)/uP.z;vec3 c=mix(uB,uA,smoothstep(0.,1.,u.y));c+=uG*exp(-dot(d,d))*uP.w;o=vec4(c,1);}`, "background");
  const DN = link(QUAD, FS + `uniform sampler2D uT;uniform vec2 uD;uniform float uK;void main(){vec3 a=vec3(0);float W=0.;const vec2 q[13]=vec2[13](vec2(0),vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1),vec2(-2,-2),vec2(0,-2),vec2(2,-2),vec2(-2,0),vec2(2,0),vec2(-2,2),vec2(0,2),vec2(2,2));const float w[13]=float[13](.125,.125,.125,.125,.125,.03125,.0625,.03125,.0625,.0625,.03125,.0625,.03125);for(int i=0;i<13;i++){vec3 c=texture(uT,u+q[i]*uD).rgb;float k=w[i];if(uK>.5)k/=1.+max(c.r,max(c.g,c.b))*.35;a+=c*k;W+=k;}o=vec4(a/W,1);}`, "down");
  const UP = link(QUAD, FS + `uniform sampler2D uT;uniform vec2 uD;void main(){vec3 a=texture(uT,u).rgb*4.;a+=(texture(uT,u+uD*vec2(1,0))+texture(uT,u-uD*vec2(1,0))+texture(uT,u+uD*vec2(0,1))+texture(uT,u-uD*vec2(0,1))).rgb*2.;a+=(texture(uT,u+uD)+texture(uT,u-uD)+texture(uT,u+uD*vec2(1,-1))+texture(uT,u+uD*vec2(-1,1))).rgb;o=vec4(a/16.,1);}`, "up");
  const FN = link(QUAD, FS + `uniform sampler2D uT,uB;uniform vec4 uA;uniform float uZ;
    vec3 enc(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
    void main(){vec3 c=texture(uT,u).rgb+texture(uB,u).rgb*uA.y;c*=uA.x;float m=max(c.r,max(c.g,c.b));float k=1.-exp(-m);c*=k/max(m,1e-4);c=mix(c,vec3(k),smoothstep(.55,1.25,k)*.55*smoothstep(1.2,6.,m)); // bright points turn white, colours stay
      float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+uZ,vec2(.06711056,.00583715))))-.5;o=vec4(enc(c)+n*(1.8/255.),1);}`, "final");
  let W = 0, H = 0, T = null; const empty = gl.createVertexArray();
  function resize(w, h) { if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h; if (T) for (const x of T.all) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } const all = [], mk = (a, b) => { a = Math.max(1, a | 0); b = Math.max(1, b | 0); const t = texture(a, b, null, { internal: F[0], format: F[1], type: F[2] }), x = { t, f: fbo(t), w: a, h: b }; all.push(x); return x; }; T = { all, main: mk(w, h), dn: [], up: [] }; for (let i = 1; i <= 7; i++) { T.dn.push(mk(w >> i, h >> i)); T.up.push(mk(w >> i, h >> i)); } }
  // p, m: Float32Array(N * 4), c: Uint8Array(N * 4) with square-root coded colour and a = order of appearance
  const F32 = { internal: gl.RGBA32F, type: gl.FLOAT, nearest: true }, trio = (n, p, c, m) => ({ n, P: texture(SIDE, n / SIDE, p, F32), C: texture(SIDE, n / SIDE, c, { nearest: true }), M: texture(SIDE, n / SIDE, m, F32) });
  const upload = ({ p, c, m }) => trio(c.length / 4, p, c, m), free = (f) => { for (const k of ["P", "C", "M"]) gl.deleteTexture(f[k]); };
  // A big picture goes to the card in parts, one a frame: const step = parts(cloud); step() gives the picture when it is all there
  const parts = ({ p, c, m }) => { const n = c.length / 4, f = trio(n, null, null, null); let y = 0; const H = n / SIDE; return () => { const h = Math.min(256, H - y), cut = (a) => a.subarray(y * SIDE * 4, (y + h) * SIDE * 4); gl.activeTexture(gl.TEXTURE15); for (const [t, a, type] of [[f.P, p, gl.FLOAT], [f.C, c, gl.UNSIGNED_BYTE], [f.M, m, gl.FLOAT]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, SIDE, h, gl.RGBA, type, cut(a)); } y += h; return y >= H ? f : null; }; };
  const pairs = (a) => texture(SIDE, SIDE, a, { internal: gl.RG32UI, format: gl.RG_INTEGER, type: gl.UNSIGNED_INT, nearest: true }), none = texture(1, 1, new Uint32Array(2), { internal: gl.RG32UI, format: gl.RG_INTEGER, type: gl.UNSIGNED_INT, nearest: true });
  let last = null;
  // Android web views such as 113 can lose the buffer of the first canvas of an app when it is shown before anything is drawn: everything
  // drawn later goes nowhere, without an error. What the last pass draws is never see-through; a new size makes a new buffer.
  const mend = () => { const q = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, q); if (q[3]) return false; canvas.height = H + 1; canvas.height = H; return true; };
  const G = { gl, E, N, SIDE, mend, upload, parts, pairs, free, drop: (t) => gl.deleteTexture(t), resize, get W() { return W; }, get H() { return H; }, use: 1, hdr: E.hdr,
    // layer: one more picture of the same kind that only stands under the main one (the city): { ...picture, gain }
    // a, b: { f: uploaded picture, cam, t: seconds on the page, order: 0..1, fade: far fade, dof, size, spin }; k: 0..1 flight from a to b
    // map: pairs of points (match.js), null = the same points in both; fly: [share of time standing still, spread in time, bend, early colour]
    // icon: { x, y, size, light, turn: [ry, rx, how much of it is there] } the badge, off when it is not given
    render({ a, b, icon = null, map = null, fly = [0, .45, .16, 0], layer = null, k = 0, t = 0, look, text = 1, gain = 1, lens = { z: 1, x: 0, y: 0 } }, out = null) {
      const L = look, ty = Math.tan((L.fov || .72) / 2), tx = ty * W / H, scr = (q) => { const e = eye(q.cam), c = q.cam, o = [0, 1, 2].map((i) => c.t?.[i] || 0); return { ...q, e, L: [1 / c.r, c.sx || 0, c.sy || 0, q.size || 1], o }; };
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); use(BG); set(BG, "uA", L.bg); set(BG, "uB", L.bg2); set(BG, "uG", L.glow || [0, 0, 0]); set(BG, "uP", L.spot || [.5, .35, .45, 1]); set(BG, "uS", [W, H]); quad(BG, T.main.f, W, H);
      const A = scr(a), B = b ? scr(b) : A; use(PT); set(PT, "uV", [tx, ty, H, 1 - 2 * text]); set(PT, "uI", icon ? [icon.x, icon.y, icon.size, icon.light] : [0, 0, 0, 0]); set(PT, "uJ", icon?.turn || [0, 0, 1]); set(PT, "uZ", [lens.z, lens.x, lens.y]); gl.bindFramebuffer(gl.FRAMEBUFFER, T.main.f); gl.viewport(0, 0, W, H); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(empty);
      const points = (A, B, k, gain, all) => { for (const [q, s] of [[A, "A"], [B, "B"]]) { set(PT, "uP" + s, q.f.P); set(PT, "uC" + s, q.f.C); set(PT, "uM" + s, q.f.M); set(PT, "uR" + s, q.e.R); set(PT, "uO" + s, q.o); set(PT, "uL" + s, q.L); set(PT, "uG" + s, [q.t || 0, q.order ?? 1, q.fade ?? .5, q.dof ?? .5]); } set(PT, "uK", [k, t, gain * (L.gain || 1), all ? G.use : 1]); set(PT, "uMP", map || none); set(PT, "uM", map && k > 0 ? 1 : 0); set(PT, "uN", all ? 0 : 1); set(PT, "uF", fly); gl.drawArrays(gl.POINTS, 0, all ? A.f.n : Math.round(A.f.n * G.use)); };
      if (layer && layer.gain > .004) { const q = scr(layer); points(q, q, 0, layer.gain * gain, true); } points(A, B, b ? k : 0, gain, false); gl.disable(gl.BLEND);
      let src = T.main; use(DN); T.dn.forEach((d, i) => { set(DN, "uT", src.t); set(DN, "uD", [1 / src.w, 1 / src.h]); set(DN, "uK", i ? 0 : 1); quad(DN, d.f, d.w, d.h); src = d; });
      use(UP); let up = T.dn[6]; for (let i = 5; i >= 0; i--) { const d = T.up[i]; gl.disable(gl.BLEND); set(UP, "uT", up.t); set(UP, "uD", [1 / up.w, 1 / up.h]); quad(UP, d.f, d.w, d.h); gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, L.soft ?? .5); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); set(UP, "uT", T.dn[i].t); set(UP, "uD", [.5 / d.w, .5 / d.h]); quad(UP, d.f, d.w, d.h); up = d; } gl.disable(gl.BLEND);
      use(FN); set(FN, "uT", T.main.t); set(FN, "uB", T.up[0].t); set(FN, "uA", [L.exp || 1, L.bloom ?? .5, 0, 0]); set(FN, "uZ", (t * 60 | 0) % 64 * 5.588); quad(FN, out, W, H); last = { A, B, k: b ? k : 0, tx, ty, lens };
    },
    // Where a point of picture a (or b) is on the screen, CSS pixels
    project(p, w, h, second = false) { const q = second ? last.B : last.A, R = q.e.R, v = [0, 1, 2].map((r) => (R[r] * (p[0] - q.o[0]) + R[3 + r] * (p[1] - q.o[1]) + R[6 + r] * (p[2] - q.o[2])) * q.L[0]), z = 1 - v[2], l = last.lens; return { x: ((v[0] / (z * last.tx) + q.L[1]) * l.z + l.x) * w * .5 + w / 2, y: h / 2 - ((v[1] / (z * last.ty) + q.L[2]) * l.z + l.y) * h * .5, z, ok: z > .05 }; },
  };
  return G;
}
