// Renderer: WebGL2 without libraries. Passes: shadow -> depth and normals (half size) -> ambient occlusion -> mirror for
// the water -> main (HDR, MSAA) -> blur pyramid (bloom and depth of field) -> final (fog colour, tone, grain).
// Fog is transparency: the main pass writes premultiplied colour and "how much of it is left", the final pass puts the flat
// background colour of the scene behind. That is why the top of every frame is an exact CSS colour and text is readable on it.

// ---------- maths ----------
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const srgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => v / 255); };
export const lin = (c) => (typeof c === "string" ? srgb(c) : c).map((v) => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); // sRGB (hex or 0..1) -> linear
export const M4 = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  view(e, f, up = [0, 1, 0]) { const s = norm(cross(f, up)), u = cross(s, f); return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, e), -dot(u, e), dot(f, e), 1]); },
  persp(fy, asp, n, f, sx = 0, sy = 0) { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, -sx, -sy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); },
  ortho(r, n, f) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  // translate * rotateY * rotateX * rotateZ * scale
  trs([x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], s = 1) { const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)], [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
    return new Float32Array([(c * e + d * b * f) * sx, a * f * sx, (-d * e + c * b * f) * sx, 0, (-c * f + d * b * e) * sy, a * e * sy, (d * f + c * b * e) * sy, 0, d * a * sz, -b * sz, c * a * sz, 0, x, y, z, 1]); },
  at(m, p, w = 1) { return [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r] * w); },
};
// ---------- the world: metres, x east, y up, z south ----------
export const GEO = { lat: 59.9465, lon: 30.3190, kx: 55899, kz: 111411 };
export const world = (lat, lon) => [(lon - GEO.lon) * GEO.kx, (GEO.lat - lat) * GEO.kz];

// ---------- a look: everything about light, colour and air. Scenes interpolate looks. Colours: bg/bg2 are sRGB hex, light is linear. ----------
export const LOOK = {
  bg: "#24407f", bg2: "#24407f", bgMid: .5,        // flat background at the top of the frame and at the bottom; bgMid: where it changes (0 bottom .. 1 top)
  sun: [-.6, .35], sunC: [1, .82, .62], sunI: 3,   // azimuth (0 = from the north, clockwise, radians), elevation, colour, strength
  sky: [.36, .46, .66], gnd: [.20, .20, .24],      // ambient light from above and from below
  fogN: 300, fogF: 900, fogH: 0,                   // metres past the focus where the city starts to dissolve and is gone; fogH > 0: only below about this height
  night: 0, lamps: 0, snow: 1,                     // lit windows, street lamps, snow cover (0..1)
  exp: 1, bloom: .05, dof: 0, ao: 1, sat: 1, con: 1, // exposure, bloom, blur outside the focus (0..1), occlusion, saturation, contrast
  veil: 0,                                         // 0..1: fog that comes up to the camera (change of page)
  shR: 0,                                          // half size of the shadow area in metres, 0 = from the camera distance
};
const V3 = ["sunC", "sky", "gnd"], HEX = ["bg", "bg2"];
export const mixLook = (a, b, k) => { const o = {}; for (const q in LOOK) { const x = a[q] ?? LOOK[q], y = b[q] ?? LOOK[q]; o[q] = HEX.includes(q) ? [0, 1, 2].map((i) => mix((typeof x === "string" ? srgb(x) : x)[i], (typeof y === "string" ? srgb(y) : y)[i], k)) : Array.isArray(x) ? x.map((v, i) => mix(v, y[i], k)) : mix(x, y, k); } return o; };

// ---------- GLSL shared by every material ----------
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow; precision highp samplerCube; precision highp sampler2DArray;
layout(std140) uniform Frame { mat4 uSh; vec4 uFocus, uFwd, uSun, uSunC, uSky, uGnd, uFog, uBg, uBg2, uTime; };
uniform mat4 uVP; uniform vec4 uEye; // eye position; w: 1 in the mirror pass
#define NIGHT uSunC.w
#define LAMPS uSky.w
#define SNOW uGnd.w
#define TIME uTime.x
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<4;i++){a+=w*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;w*=.5;}return a;}
float sq(float x){return x*x;}
// How much of a point is left in the fog, 0..1. Points between the camera and the focus stay clear.
float air(vec3 p){vec2 r=p.xz-uFocus.xz;float a=max(dot(r,uFwd.xz),0.),b=dot(r,vec2(-uFwd.z,uFwd.x));float d=length(vec2(a,b*.8));float f=smoothstep(uFog.x,uFog.y,d);
  if(uFog.z>0.)f=max(f*exp(-max(p.y-uFog.z*.35,0.)/uFog.z),smoothstep(uFog.y*1.5,uFog.y*2.4,d));return 1.-f;}
// The veil: fog that rolls in from the distance up to the camera and swallows the page, used between pages. 0 = none, 1 = nothing is left.
float veil(vec3 p){if(uBg.w<=0.)return 1.;float D=uFocus.w*mix(3.2,-.05,uBg.w)*(.88+.24*vn(p.xz/uFocus.w*3.+uTime.x*.1));return 1.-smoothstep(D*.5,D+.001*uFocus.w,distance(p,uEye.xyz));}
`;
const SHADE = `
struct Surf { vec3 albedo; float rough; float metal; vec3 emit; float ao; vec3 n; float snow; float fog; float alpha; float coat; float soft; };
uniform sampler2DShadow uShT; uniform sampler2D uAO, uLampT; uniform samplerCube uEnv; uniform vec4 uRes, uLampR;
float sunlight(vec3 p,vec3 n){vec4 q=uSh*vec4(p+n*uSun.w,1.);vec3 s=q.xyz*.5+.5;vec2 e=abs(s.xy-.5);if(max(e.x,e.y)>.497||s.z>1.)return 1.;
  float a=0.,r=h21(gl_FragCoord.xy)*6.283;for(int i=0;i<10;i++){float t=sqrt((float(i)+.5)/10.),b=float(i)*2.39996+r;a+=texture(uShT,vec3(s.xy+vec2(cos(b),sin(b))*t*uFog.w,s.z-.0009));}
  return mix(a*.1,1.,smoothstep(.40,.497,max(e.x,e.y)));}
vec3 bgLin(){return pow(uBg.rgb,vec3(2.2));}
// What a polished surface sees in direction d.
vec3 env(vec3 d,float rough){vec4 e=textureLod(uEnv,d,rough*5.);vec3 b=mix(pow(uBg2.rgb,vec3(2.2)),bgLin(),smoothstep(-.1,.5,d.y))*1.15;b+=uSunC.rgb*pow(max(dot(d,uSun.xyz),0.),mix(900.,8.,sqrt(rough)))*mix(9.,.25,sqrt(rough));return e.rgb+(1.-e.a)*b;}
vec3 lampAt(vec3 p){vec2 u=(p.xz-uLampR.xy)*uLampR.zw;if(LAMPS<.01||any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1))))return vec3(0);return vec3(1.,.60,.24)*texture(uLampT,u).r*exp(-max(p.y,0.)*.11)*LAMPS*2.2;}
vec3 shade(inout Surf s,vec3 P){
  vec3 V=normalize(uEye.xyz-P),N=s.n;if(dot(N,V)<0.&&s.soft>1.5)N=-N;
  float sn=s.snow*SNOW*smoothstep(.45,.80,N.y+(vn(P.xz*1.7)-.5)*.16);s.albedo=mix(s.albedo,vec3(.80,.84,.90),sn);s.rough=mix(s.rough,.85,sn);s.metal*=1.-sn;s.coat*=1.-sn;
  float ao=s.ao;if(uEye.w<.5&&uRes.w>0.)ao*=mix(1.,texture(uAO,gl_FragCoord.xy*uRes.xy).r,uRes.w);
  float nl=dot(N,uSun.xyz),wrap=s.soft>0.?.35*min(s.soft,1.):0.;float dif=max((nl+wrap)/((1.+wrap)*(1.+wrap)),0.),sh=dif>0.?sunlight(P,N):0.;
  vec3 amb=mix(uGnd.rgb,uSky.rgb,N.y*.5+.5)*ao,F0=mix(vec3(.04),s.albedo,s.metal),dc=s.albedo*(1.-s.metal);
  vec3 c=dc*(amb+uSunC.rgb*dif*sh+lampAt(P)*(.55+.45*max(N.y,0.)));
  c+=dc*s.albedo*uSunC.rgb*.06*ao*max(-N.y*.5+.5,0.); // light bounced from snow
  float a=max(s.rough*s.rough,.003);vec3 H=normalize(V+uSun.xyz);float nh=max(dot(N,H),0.),nv=max(dot(N,V),.001),vh=max(dot(V,H),0.);
  float D=a*a/(3.14159*sq(nh*nh*(a*a-1.)+1.)),k=(s.rough+1.)*(s.rough+1.)*.125,G=1./((nv*(1.-k)+k)*(max(nl,0.)*(1.-k)+k)*4.);vec3 Fr=F0+(1.-F0)*pow(1.-vh,5.);
  c+=min(D,60.)*G*Fr*uSunC.rgb*max(nl,0.)*sh*3.14159*.5;
  vec3 Fe=F0+(max(vec3(1.-s.rough),F0)-F0)*pow(1.-nv,5.);c+=env(reflect(-V,N),s.rough)*Fe*ao*mix(1.,.35,s.rough*(1.-s.metal));
  if(s.coat>0.){float f=.04+.96*pow(1.-nv,5.);c=mix(c,env(reflect(-V,N),.04)*1.,f*s.coat);c+=uSunC.rgb*pow(nh,900.)*14.*sh*s.coat;}
  return c+s.emit;}
`;

export function engine(canvas, opt = {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: !!opt.keep, powerPreference: "high-performance" }); if (!gl) return null;
  const hdr = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"), flin = gl.getExtension("OES_texture_float_linear"), aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  // ---------- programs ----------
  const shader = (type, src, name) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s), n = +(/0:(\d+)/.exec(log)?.[1] || 0); throw new Error(`${name}: ${log}\n${src.split("\n").slice(Math.max(0, n - 2), n + 1).join("\n")}`); } return s; };
  const SAMPLERS = { uShT: 8, uAO: 9, uLampT: 10, uEnv: 11, uMirror: 12, uZ: 13 };
  function link(vs, fs, name) {
    const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, vs, name + " vertex")); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs, name + " fragment")); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ": " + gl.getProgramInfoLog(p));
    const b = gl.getUniformBlockIndex(p, "Frame"); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0); const u = {}; gl.useProgram(p); let unit = 0;
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const a = gl.getActiveUniform(p, i), l = gl.getUniformLocation(p, a.name); if (!l) continue; const n = a.name.replace(/\[0\]$/, ""), smp = [gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_2D].includes(a.type); u[n] = { l, type: a.type, unit: smp ? SAMPLERS[n] ?? unit++ : -1 }; if (smp) gl.uniform1i(l, u[n].unit); }
    return { p, u, name };
  }
  const SET = { [gl.FLOAT]: (l, v) => Array.isArray(v) || ArrayBuffer.isView(v) ? gl.uniform1fv(l, v) : gl.uniform1f(l, v), [gl.FLOAT_VEC2]: (l, v) => gl.uniform2fv(l, v), [gl.FLOAT_VEC3]: (l, v) => gl.uniform3fv(l, v), [gl.FLOAT_VEC4]: (l, v) => gl.uniform4fv(l, v), [gl.FLOAT_MAT4]: (l, v) => gl.uniformMatrix4fv(l, false, v), [gl.FLOAT_MAT3]: (l, v) => gl.uniformMatrix3fv(l, false, v), [gl.INT]: (l, v) => gl.uniform1i(l, v), [gl.BOOL]: (l, v) => gl.uniform1i(l, v ? 1 : 0) };
  const TARGET = { [gl.SAMPLER_CUBE]: gl.TEXTURE_CUBE_MAP, [gl.SAMPLER_2D_ARRAY]: gl.TEXTURE_2D_ARRAY, [gl.SAMPLER_3D]: gl.TEXTURE_3D };
  let bound = null;
  const use = (P) => { if (bound !== P) gl.useProgram(P.p); bound = P; return P; };
  const set = (P, name, v) => { const q = P.u[name]; if (!q || v === undefined || v === null) return; if (q.unit >= 0) { gl.activeTexture(gl.TEXTURE0 + q.unit); gl.bindTexture(TARGET[q.type] || gl.TEXTURE_2D, v); } else SET[q.type](q.l, v); };
  const io = (v, d) => (v || "").split(";").map((s) => s.trim()).filter(Boolean).map((s) => /^flat\s/.test(s) ? `flat ${d} ${s.slice(5)};` : `${d} ${s};`).join("\n");
  // A material. attrs: "layout(location=0) in vec3 aPos; ..."; uniforms: "uniform float uX; ..."; varyings: "vec2 vUV; flat vec3 vCol" (no in/out);
  // vert: GLSL with void vert(inout vec3 P, inout vec3 N) giving world position and normal; frag: GLSL with void surf(inout Surf s, vec3 P).
  // fn: helper GLSL for both; holes: true if surf() may discard (needed for shadows and depth); raw: true if surf() sets s.emit as final light (no shading).
  function material({ name = "material", attrs = "layout(location=0) in vec3 aPos;", uniforms = "", varyings = "", fn = "", vert, frag, holes = false, raw = false }) {
    const vs = (d) => `${HEAD}${d}\n${attrs}\n${uniforms}\nout vec3 vP; out vec3 vN;\n${io(varyings, "out")}\n${fn}\n${vert}\nvoid main(){vec3 P=vec3(0),N=vec3(0,1,0);vert(P,N);vP=P;vN=N;gl_Position=uVP*vec4(P,1.);}`;
    const fs = (d, body) => `${HEAD}${d}\n${SHADE}\n${uniforms}\nin vec3 vP; in vec3 vN;\n${io(varyings, "in")}\nlayout(location=0) out vec4 o;\n${fn}\n${frag}\nSurf base(){return Surf(vec3(.7),.85,0.,vec3(0),1.,normalize(vN),0.,1.,1.,0.,0.);}\nvoid main(){if(uEye.w>.5&&vP.y<.02)discard;\n${body}}`;
    const hole = holes ? "Surf s=base();surf(s,vP);" : "", m = { name };
    const lazy = (k, f) => Object.defineProperty(m, k, { configurable: true, get() { const v = f(); Object.defineProperty(m, k, { value: v }); return v; } });
    lazy("main", () => link(vs("#define PASS_MAIN"), fs("#define PASS_MAIN", raw ? "Surf s=base();surf(s,vP);float v=mix(1.,air(vP),s.fog)*s.alpha*veil(vP);o=vec4(s.emit*v,v);" : "Surf s=base();surf(s,vP);vec3 c=shade(s,vP);float v=mix(1.,air(vP),s.fog)*s.alpha*veil(vP);o=vec4(c*v,v);"), name));
    lazy("depth", () => link(vs("#define PASS_DEPTH"), fs("#define PASS_DEPTH", hole + "o=vec4(normalize(vN),dot(vP-uEye.xyz,uFwd.xyz*vec3(1)+vec3(0,uFwd.w,0)));"), name + " depth"));
    lazy("shadow", () => link(vs("#define PASS_SHADOW"), fs("#define PASS_SHADOW", hole + "o=vec4(0);"), name + " shadow"));
    return m;
  }
  // ---------- textures, buffers, targets ----------
  const [HI, HF, HT] = hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
  // src: null, typed array, canvas or image. o: {srgb, mips, nearest, wrap, internal, format, type}
  function texture(w, h, src, o = {}) { const t = gl.createTexture(), I = o.internal || (o.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8), F = o.format || gl.RGBA, Y = o.type || gl.UNSIGNED_BYTE; gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (src && !ArrayBuffer.isView(src)) gl.texImage2D(gl.TEXTURE_2D, 0, I, F, Y, src); else gl.texImage2D(gl.TEXTURE_2D, 0, I, w, h, 0, F, Y, src || null);
    const f = o.nearest ? gl.NEAREST : gl.LINEAR; if (o.mips) gl.generateMipmap(gl.TEXTURE_2D); if (o.mips && aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mips ? gl.LINEAR_MIPMAP_LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); const w0 = o.wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w0); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w0); return t; }
  const fbo = (t, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (t) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); return f; };
  const zTex = (w, h, cmp) => { const t = texture(w, h, null, { internal: cmp ? gl.DEPTH_COMPONENT24 : gl.DEPTH_COMPONENT24, format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, nearest: !cmp }); if (cmp) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); return t; };
  // attrs: [[location, size, type, offset, {norm, int, div}], ...]
  function vao(parts, index) { const v = gl.createVertexArray(); gl.bindVertexArray(v); for (const { data, stride, attrs, div = 0 } of parts) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); for (const [loc, n, type, off, o = {}] of attrs) { gl.enableVertexAttribArray(loc); o.int ? gl.vertexAttribIPointer(loc, n, type, stride, off) : gl.vertexAttribPointer(loc, n, type, !!o.norm, stride, off); if (div) gl.vertexAttribDivisor(loc, div); } }
    if (index) { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); } gl.bindVertexArray(null); return v; }
  const buffer = (v, data, loc, n, type, stride, off, o = {}) => { const b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, o.dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, !!o.norm, stride, off); if (o.div) gl.vertexAttribDivisor(loc, o.div); gl.bindVertexArray(null); return b; };

  if (opt.light) { const none = gl.createVertexArray(); return { gl, link, use, set, texture, fbo, hdr: !!hdr, quad(P, f, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); use(P); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); } }; }
  const SQ = 2048, shZ = zTex(SQ, SQ, true), shF = fbo(null, shZ), black = texture(1, 1, new Uint8Array([0, 0, 0, 255])), white = texture(1, 1, new Uint8Array([255, 255, 255, 255]));
  gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  const cube0 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube0); for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const frame = new Float32Array(16 + 40), ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferData(gl.UNIFORM_BUFFER, frame.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
  const empty = gl.createVertexArray();
  // ---------- screen passes ----------
  const QUAD = `#version 300 es\nprecision highp float;out vec2 u;void main(){u=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(u*2.-1.,0,1);}`, FS = `#version 300 es\nprecision highp float;precision highp sampler2D;in vec2 u;out vec4 o;`;
  const PAO = link(QUAD, FS + `uniform sampler2D uT;uniform vec4 uP;uniform vec2 uS;uniform mat4 uV;
    // uP: tan of half fov x, y, sample radius in metres, principal shift y. Normals in world space, w: view depth.
    vec3 pos(vec2 q,float z){return vec3((q*2.-1.+vec2(0,uP.w))*uP.xy*z,-z);}
    void main(){vec4 g=texture(uT,u);if(g.w<=0.){o=vec4(1);return;}vec3 P=pos(u,g.w),N=normalize(mat3(uV)*g.xyz);float a=0.,r0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283;float R=uP.z;
      vec2 sr=clamp(R/(g.w*uP.xy)*.5,vec2(0),vec2(.16));
      for(int i=0;i<12;i++){float t=(float(i)+.5)/12.,b=float(i)*2.39996+r0;vec2 q=u+vec2(cos(b),sin(b))*sr*t;vec4 s=texture(uT,q);if(s.w<=0.)continue;vec3 d=pos(q,s.w)-P;float l=length(d)+1e-4;a+=max(dot(d/l,N)-.12,0.)*smoothstep(R*1.6,R*.3,l);}
      o=vec4(vec3(clamp(1.-a/12.*2.6,0.,1.)),1);}`, "ao");
  const PBL = link(QUAD, FS + `uniform sampler2D uT,uG;uniform vec2 uD;void main(){float z=texture(uG,u).w,a=0.,w=0.;for(int i=-3;i<=3;i++){vec2 q=u+uD*float(i);float k=exp(-abs(texture(uG,q).w-z)/(z*.012+.01))*(4.-abs(float(i)));a+=texture(uT,q).r*k;w+=k;}o=vec4(vec3(a/max(w,1e-4)),1);}`, "ao blur");
  const PDN = link(QUAD, FS + `uniform sampler2D uT;uniform vec2 uD;uniform float uK;void main(){vec4 a=vec4(0);const vec2 q[13]=vec2[13](vec2(0),vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1),vec2(-2,-2),vec2(0,-2),vec2(2,-2),vec2(-2,0),vec2(2,0),vec2(-2,2),vec2(0,2),vec2(2,2));const float w[13]=float[13](.125,.125,.125,.125,.125,.03125,.0625,.03125,.0625,.0625,.03125,.0625,.03125);
    float W=0.;for(int i=0;i<13;i++){vec4 c=texture(uT,u+q[i]*uD);float k=w[i];if(uK>.5)k/=1.+max(c.r,max(c.g,c.b))*.6;a+=c*k;W+=k;}o=a/W;}`, "down");
  const PUP = link(QUAD, FS + `uniform sampler2D uT;uniform vec2 uD;void main(){vec4 a=texture(uT,u)*4.;a+=(texture(uT,u+uD*vec2(1,0))+texture(uT,u-uD*vec2(1,0))+texture(uT,u+uD*vec2(0,1))+texture(uT,u-uD*vec2(0,1)))*2.;a+=texture(uT,u+uD)+texture(uT,u-uD)+texture(uT,u+uD*vec2(1,-1))+texture(uT,u+uD*vec2(-1,1));o=a/16.;}`, "up");
  const PFN = link(QUAD, FS + `uniform sampler2D uT,uD1,uD2,uD3,uB,uG;uniform vec3 uBg,uBg2;uniform vec4 uA,uF;uniform float uMid,uSat,uCon,uT0;
    vec3 neutral(vec3 c){float x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04;c-=f;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float d=.24,n=1.-d*d/(p+d-.76);c*=n/p;float g=1.-1./(.15*(p-n)+1.);return mix(c,vec3(n),g);}
    vec3 enc(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
    void main(){vec4 c=texture(uT,u);float z=texture(uG,u).w;if(uF.x>0.){float d=z<=0.?1e6:z;float k=clamp(abs(d-uF.y)/uF.z-uF.w,0.,1.)*uF.x*3.;if(z<=0.)k=max(k,1.*uF.x);
        c=k<1.?mix(c,texture(uD1,u),smoothstep(0.,1.,k)):k<2.?mix(texture(uD1,u),texture(uD2,u),k-1.):mix(texture(uD2,u),texture(uD3,u),min(k-2.,1.));}
      vec3 bg=mix(uBg2,uBg,smoothstep(uMid-.28,uMid+.28,u.y));vec3 s=enc(neutral(c.rgb/max(c.a,.02)*uA.x));float l=dot(s,vec3(.3,.59,.11));s=mix(vec3(l),s,uSat);s=clamp((s-.5)*uCon+.5,0.,1.);
      vec3 r=mix(bg,s,clamp(c.a,0.,1.));vec3 b=enc(neutral(texture(uB,u).rgb*uA.y*uA.x));r=1.-(1.-r)*(1.-b*uA.z);
      float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+uT0,vec2(.06711056,.00583715))))-.5;o=vec4(r+n*(1.6/255.),1);}`, "final");
  const quad = (P, f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // ---------- targets of the current size ----------
  let W = 0, H = 0, T = null;
  const tier = { ao: true, mirror: true, msaa: 4, ...(opt.tier || {}) };
  function resize(w, h) {
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h; if (T) { T.tex.forEach((t) => gl.deleteTexture(t)); T.fb.forEach((f) => gl.deleteFramebuffer(f)); T.rb.forEach((r) => gl.deleteRenderbuffer(r)); }
    const tex = [], fb = [], rb = [], mk = (a, b, o = { internal: HI, format: HF, type: HT }, z) => { a = Math.max(1, a | 0); b = Math.max(1, b | 0); const t = texture(a, b, null, o), d = z ? zTex(a, b) : null; const f = fbo(t, d); tex.push(t); if (d) tex.push(d); fb.push(f); return { t, f, w: a, h: b }; };
    T = { tex, fb, rb, main: mk(w, h), g: mk(w / 2, h / 2, { internal: HI, format: HF, type: HT, nearest: true }, true), ao: mk(w / 2, h / 2, {}), ao2: mk(w / 2, h / 2, {}), mir: mk(w / 2, h / 2, undefined, true), dn: [], up: [] };
    for (let i = 1; i <= 6; i++) { T.dn.push(mk(w >> i, h >> i)); T.up.push(mk(w >> i, h >> i)); }
    T.ms = gl.createFramebuffer(); fb.push(T.ms); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); const n = Math.min(tier.msaa, gl.getParameter(gl.MAX_SAMPLES)); for (const [f, at] of [[HI, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { const r = gl.createRenderbuffer(); rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); }
  }

  // ---------- drawing the list ----------
  const items = []; let sorted = false;
  // item: {mat, vao, count, first, mode, index (gl type), instances, uniforms, visible (bool or fn), ranges(eyePass) -> [[first, count] or [first, count, baseInstanceOffset]], shadow, depth, mirror, blend, cull, order, before(gl, P)}
  const E = { gl, items, material, texture, vao, buffer, fbo, link, use, set, quad, resize, tier, black, white, cube0, hdr: !!hdr, flin: !!flin, look: { ...LOOK }, cam: { t: [0, 0, 0], az: 0, el: .6, r: 500, fov: .72, sx: 0, sy: 0 }, lamp: { tex: black, rect: [0, 0, 1, 1] }, env: cube0, stats: { draws: 0, tris: 0 },
    add(it) { items.push(Object.assign({ mode: gl.TRIANGLES, first: 0, index: 0, instances: 0, uniforms: {}, visible: true, shadow: true, depth: true, mirror: true, blend: false, cull: false, order: 0 }, it)); sorted = false; return items[items.length - 1]; } };
  function draw(pass, vp, eye) {
    gl.enable(gl.DEPTH_TEST); if (!sorted) { items.sort((a, b) => (a.blend - b.blend) || a.order - b.order); sorted = true; }
    let last = null; for (const it of items) {
      if (!(typeof it.visible === "function" ? it.visible(pass) : it.visible) || (pass !== "main" && !it[pass]) || (it.blend && pass !== "main" && pass !== "mirror")) continue;
      const P = use(it.mat[pass === "mirror" ? "main" : pass]); if (P !== last) { set(P, "uVP", vp); set(P, "uEye", eye); set(P, "uShT", shZ); set(P, "uAO", T && tier.ao && pass === "main" ? T.ao.t : white); set(P, "uLampT", E.lamp.tex); set(P, "uLampR", E.lamp.rect); set(P, "uEnv", E.env); set(P, "uMirror", pass === "main" && T && mirrored ? T.mir.t : black); set(P, "uRes", [1 / W, 1 / H, mirrored ? 1 : 0, pass === "main" && tier.ao ? E.look.ao ?? 1 : 0]); if (pass === "main") set(P, "uZ", T.g.t); last = P; }
      for (const k in it.uniforms) { const v = it.uniforms[k]; set(P, k, typeof v === "function" ? v() : v); }
      it.before?.(gl, P); if (it.cull) { gl.enable(gl.CULL_FACE); gl.frontFace(pass === "mirror" ? gl.CW : gl.CCW); } else gl.disable(gl.CULL_FACE);
      if (it.blend) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); }
      gl.bindVertexArray(it.vao || empty); for (const [f, c, n] of it.ranges ? it.ranges(pass) : [[it.first, it.count, it.instances]]) { if (!c) continue; const k = n ?? it.instances; E.stats.draws++; E.stats.tris += c / 3 * Math.max(1, k);
        if (it.index) { const o = f * (it.index === gl.UNSIGNED_INT ? 4 : 2); k ? gl.drawElementsInstanced(it.mode, c, it.index, o, k) : gl.drawElements(it.mode, c, it.index, o); } else k ? gl.drawArraysInstanced(it.mode, f, c, k) : gl.drawArrays(it.mode, f, c); }
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindVertexArray(null);
  }
  // ---------- camera ----------
  // t: the point looked at; az: compass direction the camera looks to (0 north, PI/2 east); el: how far it looks down; r: distance; sx, sy: shift of that point on the screen (-1..1, sy > 0 puts it higher).
  let mirrored = false, cur = {};
  function camera(c, asp) { const f = norm([Math.sin(c.az) * Math.cos(c.el), -Math.sin(c.el), -Math.cos(c.az) * Math.cos(c.el)]), e = add3(c.t, f, -c.r), near = c.near || Math.max(.05, c.r * .02), far = c.far || Math.max(9000, c.r * 6), V = M4.view(e, f), P = M4.persp(c.fov, asp, near, far, c.sx || 0, c.sy || 0); return { f, e, V, P, VP: M4.mul(P, V), near, far }; }
  E.camera = () => cur;
  E.project = (p, w = canvas.clientWidth, h = canvas.clientHeight) => { const q = M4.at(cur.VP, p); return { x: (q[0] / q[3] * .5 + .5) * w, y: (.5 - q[1] / q[3] * .5) * h, z: q[3], ok: q[3] > 0 }; };
  // Points of the ground (y = 0) under the four corners of the frame, for culling: [minX, minZ, maxX, maxZ].
  E.bounds = (pad = 0) => { const L = E.look, F = L.fogF * 2.4 + pad, t = E.cam.t; return [t[0] - F, t[2] - F, t[0] + F, t[2] + F]; };
  E.sees = (c, rad, pass = "main") => { // sphere against the frustum of the pass
    const m = pass === "shadow" ? cur.sh : cur.VP; for (let i = 0; i < 6; i++) { const s = i & 1 ? 1 : -1, k = i >> 1, a = m[3] + s * m[k], b = m[7] + s * m[4 + k], d = m[11] + s * m[8 + k], w = m[15] + s * m[12 + k]; if (pass === "shadow" && k === 2) continue; if ((a * c[0] + b * c[1] + d * c[2] + w) / Math.hypot(a, b, d) < -rad) return false; } return true; };

  function setup(t) {
    const L = E.look, C = E.cam; cur = camera(C, W / H); const s = norm([Math.sin(L.sun[0]) * Math.cos(L.sun[1]), Math.sin(L.sun[1]), -Math.cos(L.sun[0]) * Math.cos(L.sun[1])]);
    const R = L.shR || C.r * 1.25, sv = M4.view(add3(C.t, s, R * 3), s.map((x) => -x), Math.abs(s[1]) > .98 ? [0, 0, 1] : [0, 1, 0]), tx = 2 * R / SQ; sv[12] = Math.round(sv[12] / tx) * tx; sv[13] = Math.round(sv[13] / tx) * tx; cur.sh = M4.mul(M4.ortho(R, R * .5, R * 6), sv);
    const hex = (c) => typeof c === "string" ? srgb(c) : c, fh = norm([cur.f[0], 0, cur.f[2]]);
    frame.set(cur.sh, 0); const v = [[...C.t, C.r], [fh[0], 0, fh[2], 0], [...s, tx * 1.6], [...L.sunC.map((x) => x * L.sunI), L.night], [...L.sky, L.lamps], [...L.gnd, L.snow], [L.fogN, L.fogF, L.fogH, (L.soft ?? 1.6) / SQ * 1.5], [...hex(L.bg), L.veil || 0], [...hex(L.bg2), 0], [t, C.r, 0, 0]]; v.forEach((q, i) => frame.set(q, 16 + i * 4));
    gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, frame); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
  }
  // The depth pass needs the full forward vector; it is passed through uEye-relative maths below.
  const depthVP = () => { frame.set([cur.f[0], cur.f[1], cur.f[2], 0], 20); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, frame); };
  const mainFwd = () => { const fh = norm([cur.f[0], 0, cur.f[2]]); frame.set([fh[0], 0, fh[2], 0], 20); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, frame); };

  E.render = (t = 0, out = null) => {
    if (!W) resize(canvas.clientWidth | 0, canvas.clientHeight | 0); const L = E.look, C = E.cam; E.stats.draws = E.stats.tris = 0; bound = null; mirrored = false; setup(t);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SQ, SQ); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); draw("shadow", cur.sh, [...cur.e, 0]); gl.disable(gl.POLYGON_OFFSET_FILL);
    depthVP(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.g.f); gl.viewport(0, 0, T.g.w, T.g.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); draw("depth", cur.VP, [...cur.e, 0]); mainFwd();
    if (tier.ao) { gl.disable(gl.DEPTH_TEST); const ty = Math.tan(C.fov / 2); use(PAO); set(PAO, "uT", T.g.t); set(PAO, "uP", [ty * W / H, ty, L.aoR || C.r * .035, C.sy || 0]); set(PAO, "uV", cur.V); quad(PAO, T.ao.f, T.ao.w, T.ao.h);
      use(PBL); set(PBL, "uG", T.g.t); set(PBL, "uT", T.ao.t); set(PBL, "uD", [1 / T.ao.w, 0]); quad(PBL, T.ao2.f, T.ao.w, T.ao.h); set(PBL, "uT", T.ao2.t); set(PBL, "uD", [0, 1 / T.ao.h]); quad(PBL, T.ao.f, T.ao.w, T.ao.h); }
    if (tier.mirror && E.mirror) { const m = M4.id(); m[5] = -1; const e = [cur.e[0], -cur.e[1], cur.e[2], 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, T.mir.f); gl.viewport(0, 0, T.mir.w, T.mir.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); draw("mirror", M4.mul(cur.VP, m), e); mirrored = true; bound = null; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); draw("main", cur.VP, [...cur.e, 0]);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.main.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.disable(gl.DEPTH_TEST);
    let src = T.main; use(PDN); T.dn.forEach((d, i) => { set(PDN, "uT", src.t); set(PDN, "uD", [1 / src.w, 1 / src.h]); set(PDN, "uK", i ? 0 : 1); quad(PDN, d.f, d.w, d.h); src = d; });
    use(PUP); gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ZERO); let up = T.dn[5]; for (let i = 4; i >= 0; i--) { const d = T.up[i]; gl.disable(gl.BLEND); set(PUP, "uT", up.t); set(PUP, "uD", [1 / up.w, 1 / up.h]); quad(PUP, d.f, d.w, d.h); gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, .45); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); set(PUP, "uT", T.dn[i].t); set(PUP, "uD", [.5 / d.w, .5 / d.h]); quad(PUP, d.f, d.w, d.h); up = d; } gl.disable(gl.BLEND);
    use(PFN); set(PFN, "uT", T.main.t); set(PFN, "uD1", T.dn[0].t); set(PFN, "uD2", T.dn[1].t); set(PFN, "uD3", T.dn[2].t); set(PFN, "uB", T.up[0].t); set(PFN, "uG", T.g.t);
    const hex = (c) => typeof c === "string" ? srgb(c) : c; set(PFN, "uBg", hex(L.bg)); set(PFN, "uBg2", hex(L.bg2)); set(PFN, "uMid", L.bgMid); set(PFN, "uA", [L.exp, L.bloom * 4, 1, 0]); set(PFN, "uF", [L.dof, C.r, C.r * (L.dofW || .9), .12]); set(PFN, "uSat", L.sat); set(PFN, "uCon", L.con); set(PFN, "uT0", (t * 60 | 0) % 64 * 5.588);
    quad(PFN, out, W, H);
  };
  // Cube map of the surroundings of a point, for polished objects. Items with env: false are left out.
  E.capture = (p, size = 128) => {
    const L = E.look, keep = { ...E.cam }, mips = Math.log2(size) | 0, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, HI, size, size, 0, HF, HT, null); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, size, size); const f = gl.createFramebuffer(), off = items.filter((i) => i.env === false && i.visible).map((i) => [i, i.visible]); off.forEach(([i]) => i.visible = false); const was = E.env; E.env = cube0; bound = null; const ao = tier.ao; tier.ao = false;
    [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]].forEach(([d, up], i) => { const VP = M4.mul(M4.persp(Math.PI / 2, 1, 1, 9000), M4.view(p, d, up)), save = cur; cur = { ...cur, VP }; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); gl.viewport(0, 0, size, size); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); draw("main", VP, [...p, 0]); cur = save; });
    tier.ao = ao; off.forEach(([i, v]) => i.visible = v); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); gl.deleteFramebuffer(f); gl.deleteRenderbuffer(z); E.env = was; Object.assign(E.cam, keep); return t;
  };
  E.setup = setup;
  return E;
}
