// Water, snow and running. People are drawn in units of their own height inside F.put, their gear in the same units.
import { TAU, norm, cross, sub, dot, clamp, smooth } from "../engine.js";
import { joints, bodyPoints, LIMB } from "./body.js"; import * as pp from "./people.js";
const D = Math.PI / 180, AMBER = "#ffb638", add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mid = (a, b, t = .5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], mul = (a, k) => a.map((v) => v * k);

// A point of the current F.put in the axes of the whole figure
const world = (F, p) => { const [R, t, k] = F.T; return [0, 1, 2].map((i) => t[i] + k * (R[i * 3] * p[0] + R[i * 3 + 1] * p[1] + R[i * 3 + 2] * p[2])); };

// ---------- people ----------
// A pose by angles, as one reads them from a photo taken from the side. Angle of a limb: 0 hangs down, 90 points where the person
// looks, 180 up, -90 back. lean: the back bends forward, tilt: to the r side, turn: the chest turns to the r side.
// la, ra: [upper arm, forearm, out, out of the forearm]; ll, rl: [thigh, shin, out, out of the shin, ankle]; out: degrees to the own side.
// A limb may also be { to: [x, y, z], hint } - then the joint is found by body.js. nod: angle of the neck to the back
function pose({ hip = [0, 0, 0], face = [1, 0, 0], lean = 0, tilt = 0, turn = 0, nod, la = [0, 0], ra = [0, 0], ll = [0, 0], rl = [0, 0], ...rest }) {
  const fw = norm([face[0], 0, face[2]]), rt = cross([0, 1, 0], fw), Y = [0, 1, 0];
  const up = norm(add(add(mul(Y, Math.cos(lean * D)), fw, Math.sin(lean * D)), rt, Math.tan(tilt * D))), neck = add(hip, up, .30);
  const P = { hip, neck, face: add(mul(fw, Math.cos(turn * D)), rt, Math.sin(turn * D)), ...rest }, J = joints(P);
  const dir = (a, out, k) => { const c = Math.cos(out * D); return add(add(mul(fw, Math.sin(a * D) * c), Y, -Math.cos(a * D) * c), rt, k * Math.sin(out * D)); };
  const h = (nod ?? -lean * .55) * D, u = add(mul(J.up, Math.cos(h)), J.fw, Math.sin(h)); P.head = add(add(neck, u, .118), J.fw, .010);
  for (const [s, k] of [["l", -1], ["r", 1]]) {
    for (const [q, from, L, e, w] of [[s === "l" ? la : ra, J[s + "s"], LIMB.arm, "e", "h"], [s === "l" ? ll : rl, J[s + "j"], LIMB.leg, "k", "f"]]) {
      if (!Array.isArray(q)) { P[s + w] = q.to; if (q.hint) P[s + e] = q.hint; if (q.toe) P[s + "t"] = q.toe; continue; }
      const [a, b, o1 = w === "h" ? 8 : 3, o2 = o1, foot = 0] = q, E = add(from, dir(a, o1, k), L[0]), H = add(E, dir(b, o2, k), L[1]);
      P[s + w] = H; P[s + e] = add(E, mid(from, H), -1); if (w === "f") P[s + "t"] = dir(b + 90 + foot, 6, k);
    }
  }
  return P;
}
// The points of a body sorted by its parts: 0 head, 1 trunk, 2 upper arms, 3 forearms, 4 hands, 5 thighs, 6 shins, 7 feet
const sorted = new WeakMap();
function regions(P, n) {
  const B = bodyPoints(P, n); if (sorted.has(B)) return sorted.get(B);
  const J = B.J, S = [[0, J.head, J.head, .05], [1, J.hip, J.neck, .062]], q = P.size || 1, o = P.at || [0, 0, 0];
  for (const s of ["l", "r"]) { const h = norm(sub(J[s + "h"], J[s + "e"])); S.push([2, J[s + "s"], J[s + "e"], .03], [3, J[s + "e"], J[s + "h"], .02], [4, add(J[s + "h"], h, .015), add(J[s + "h"], h, .055), .017], [5, J[s + "j"], J[s + "k"], .047], [6, J[s + "k"], J[s + "f"], .03], [7, add(J[s + "f"], J[s + "t"], .005), add(J[s + "f"], J[s + "t"], .07), .019]); }
  const seg = S.map(([k, a, b, r]) => { const d = sub(b, a); return [k, a, d, Math.max(1e-9, dot(d, d)), r]; }), L = Array.from({ length: 8 }, () => []);
  for (let i = 0; i < B.n; i++) { const x = (B.a[i * 6] - o[0]) / q, y = (B.a[i * 6 + 1] - o[1]) / q, z = (B.a[i * 6 + 2] - o[2]) / q; let best = 1e9, w = 1;
    for (const [k, a, d, l, r] of seg) { const u = x - a[0], v = y - a[1], t = z - a[2], h = clamp((u * d[0] + v * d[1] + t * d[2]) / l), e = Math.hypot(u - d[0] * h, v - d[1] * h, t - d[2] * h) - r; if (e < best) { best = e; w = k; } } L[w].push(i * 6); }
  const out = { B, J, L }; sorted.set(B, out); return out;
}
// A dressed person. suit: colours { skin, top, sleeve, glove, legs, shin, shoe, head }; returns the joints; hide: parts that are not drawn
function person(F, P, suit, { n = 5000, dense = 1.25, b = 1, hide = [] } = {}) {
  const { B, J, L } = regions(P, n), a = B.a, k = suit.skin || suit.top, q = .018 * Math.sqrt(5000 / n), C = [suit.head || k, suit.top || k, suit.sleeve || k, suit.fore || suit.sleeve || k, suit.glove || k, suit.legs || k, suit.shin || suit.legs || k, suit.shoe || k];
  const G = new Map(); L.forEach((l, i) => { if (l.length && !hide.includes(i)) G.set(C[i], (G.get(C[i]) || []).concat(l)); });
  for (const [c, l] of G) F.add(1.62 * .48 * dense * l.length / B.n, (r) => { const i = l[Math.floor(r() * l.length)], m = [a[i + 3], a[i + 4], a[i + 5]], u = norm(cross(Math.abs(m[1]) < .9 ? [0, 1, 0] : [1, 0, 0], m)), v = cross(m, u), x = (r() + r() - 1) * q, y = (r() + r() - 1) * q; return { p: [a[i] + u[0] * x + v[0] * y, a[i + 1] + u[1] * x + v[1] * y, a[i + 2] + u[2] * x + v[2] * y], n: m }; }, { c, b });
  return J;
}
// Light torn off the body by the speed: points start on it and run along v
function wake(F, P, v, o = {}) {
  const { B, L } = regions(P, o.n || 5000), a = B.a, only = (o.parts || [0, 1, 2, 3, 4, 5, 6, 7]).flatMap((i) => L[i]);
  F.add(.055 * (o.k ?? 3), (r) => { const i = only[Math.floor(r() * only.length)], t = r() * r(), g = .012 * t; return { p: [a[i] + v[0] * t + (r() - .5) * g, a[i + 1] + v[1] * t + (r() - .5) * g, a[i + 2] + v[2] * t + (r() - .5) * g], run: mul(v, .5), lap: .5 + .45 * r(), b: (1 - t) * (.25 + .6 * r()) }; }, { ...o, line: true });
}
// Where things are held: the middle of the fist
const fist = (J, s) => add(J[s + "h"], norm(sub(J[s + "h"], J[s + "e"])), .030);
// A shell around the head. front, back: how low it goes over the forehead and at the nape (-1..1); long: stretched behind; tip: bent forward, degrees
// band: colour of goggles, ribs: colour of three lines along the shell
function helmet(F, J, o = {}) {
  const R = o.R || .064, u0 = norm(sub(J.head, J.neck)), t = (o.tip ?? 0) * D, u = norm(add(mul(u0, Math.cos(t)), J.fw, -Math.sin(t))), f = norm(add(J.fw, u, -dot(J.fw, u))), s = cross(u, f), at = add(J.head, u, o.up ?? .006), long = o.long ?? 0, h = o.h ?? 1.04, A = o.front ?? .22, B = o.back ?? -.55, cut = (g) => A + (B - A) * smooth(-.35, -.05, -Math.cos(g) * .8 + .25);
  const pt = (z, g, k = 1) => { const w = Math.sqrt(Math.max(0, 1 - z * z)), c = Math.cos(g), e = Math.sin(g), l = 1 + (c < 0 ? -c * long * w : 0), n = [0, 1, 2].map((j) => u[j] * z + (f[j] * c + s[j] * e) * w); return { p: [0, 1, 2].map((j) => at[j] + (u[j] * z * h + (f[j] * c * l + s[j] * e * .92) * w) * R * k), n }; };
  F.add(TAU * R * R * 1.3 * 1.5, (r) => { const g = r() * TAU, c = cut(g); return pt(c + (1 - c) * r(), g); }, o);
  F.line(Array.from({ length: 48 }, (_, i) => { const g = i / 48 * TAU; return pt(cut(g), g, 1.02).p; }), { ...o, close: true, w: .003, d: 1.6 });
  if (o.band) { const W = .24, m = o.at2 ?? A - W - .02, L = []; for (const e of [-1, 1]) for (let i = 0; i <= 12; i++) L.push(pt(m + e * W, e * (i / 12 - .5) * 2.1, 1.07).p); F.line(L, { c: o.band, close: true, w: .004, d: 2 }); F.add(R * R * 2.2, (r) => { const q = pt(m + (r() * 2 - 1) * W, (r() - .5) * 2.1, 1.07); return { p: q.p, n: q.n }; }, { c: o.band }); }
  if (o.ribs) for (let k = -1; k <= 1; k++) F.line(Array.from({ length: 15 }, (_, i) => { const g = -1.15 + i / 14 * 2.5, x = -Math.sin(g), v = norm([Math.cos(g), x, k * .40]); return add(at, [0, 1, 2].map((j) => u[j] * v[0] * h + f[j] * v[1] * (x < 0 ? 1 - x * long : 1) + s[j] * v[2] * .92), R * 1.03); }), { c: o.ribs, w: .003 });
}

// ---------- gear, snow, water ----------
// A ski: from the heel of the boot along f, up: normal of the sole; l1 behind, l2 ahead of the point under the foot
function ski(F, at, f, up, [l1, l2], w, o = {}) {
  f = norm(f); up = norm(add(up, f, -dot(up, f))); const s = cross(f, up), at2 = (t, k) => { const x = -l1 + (l1 + l2) * t, tip = Math.max(0, x - l2 + .13) / .13, W = w / 2 * (1 - .75 * Math.pow(tip, 3)) * (o.waist ? 1 - .28 * Math.sin(clamp(t) * Math.PI) : 1); return [0, 1, 2].map((j) => at[j] + f[j] * x + up[j] * .06 * tip * tip + s[j] * W * k); };
  const L = [-1, 1].map((k) => Array.from({ length: 25 }, (_, i) => at2(i / 24, k)));
  F.line([...L[0], ...L[1].reverse()], { close: true, w: .004, d: 2.2, ...o }); F.sheet((u, v) => at2(u, v * 2 - 1), (l1 + l2) * w * 2, { flat: true, ...o, b: .5 });
}
function pole(F, hand, dir, len, o = {}) { const d = norm(dir), a = add(hand, d, -.05), b = add(hand, d, len); F.line([a, b], { w: .004, d: 2, ...o }); F.line([a, add(hand, d, .03)], { w: .010, d: 3, ...o }); F.ring(.024, add(hand, d, len - .05), d, { w: .004, d: 2, ...o }); return b; }
// A small-bore rifle: butt at the point, along dir
function rifle(F, at, dir, o = {}) {
  const d = norm(dir), c = o.c || "#ffb638"; F.put(at, { rz: Math.asin(d[1]), ry: Math.atan2(-d[2], d[0]), rx: 0 }, () => {
    F.poly([[0, .012], [.035, .012], [.05, .024], [.125, .024], [.14, .004], [.36, .002], [.36, -.022], [.215, -.026], [.205, -.012], [.178, -.012], [.168, -.062], [.146, -.062], [.142, -.018], [.055, -.028], [.03, -.060], [0, -.060]], .022, { c, d: 1.8, fill: .5 });
    F.line([[.14, .012, 0], [.62, .012, 0]], { c: "#ffffff", w: .006, d: 3.4 }); F.line([[.60, .012, 0], [.60, .036, 0]], { c: "#ffffff", w: .006, d: 3 }); F.line([[.185, .012, 0], [.185, .040, 0], [.215, .040, 0], [.215, .012, 0]], { c: "#ffffff", w: .004, d: 2 });
  });
}
// Five round targets in a white frame, w: width; shot: how many are closed by a hit
function targets(F, at, w, shot, o = {}) {
  F.put(at, o, () => { const h = w * .235, q = w * .19, R = w * .068, Q = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [x, y, 0]); F.line(Q, { close: true, c: "#ffffff", w: .004, d: 2 }); for (let i = 0; i < 5; i++) { const x = (i - 2) * q; F.ring(R, [x, 0, 0], [0, 0, 1], { c: i < shot ? "#ffffff" : "#58a6ff", w: .005, d: 2.4 }); if (i < shot) F.disc(R * .96, [x, 0, 0], [0, 0, 1], { c: "#ffffff", d: 2.6, b: 1.2 }); } });
}
// Drops thrown from a line a-b: every drop flies along its own arc. v: () => speed, t: time of the flight, g: gravity
function spray(F, a, b, v, o = {}) {
  const R = F.r, N = o.n || 260, T = o.t ?? .5, g = o.g ?? .9, A = Array.from({ length: N }, () => { const q = R(); return [mid(a, b, q), v(R, q), T * (.45 + .55 * R())]; });
  F.add(.055 * (o.k ?? 4), (r) => { const [p, w, t1] = A[Math.floor(r() * N)], t = t1 * Math.pow(r(), .8), q = (o.w ?? .004) * (1 + 4 * t / T), dt = t1 * .16; return { p: [0, 1, 2].map((j) => p[j] + w[j] * t - (j === 1 ? g * t * t / 2 : 0) + (r() - .5) * q), run: [0, 1, 2].map((j) => (w[j] - (j === 1 ? g * t : 0)) * dt), lap: .4 + .5 * r(), b: (1 - .75 * t / t1) * (.35 + .65 * r()) }; }, { ...o, line: true });
}
// Water by lines: every line runs along x and lies on the height h(x, z); the edges fade. white: share of points on the crests
function sea(F, h, o = {}) {
  const [x0, x1] = o.x || [-.55, .55], [z0, z1] = o.z || [-.4, .4], n = o.n ?? 22, top = o.top ?? .012, drift = o.drift ?? -.05, clear = o.clear || (() => 1);
  const pt = (r, crest) => { for (let k = 0; k < 14; k++) { const q = Math.floor(r() * n), x = x0 + (x1 - x0) * r(), z = z0 + (z1 - z0) * (q + .5) / n + (crest ? (r() - .5) * .02 : 0), y = h(x, z); if (crest && y < top * (1 + .8 * r())) continue; const X = (x * 2 - x0 - x1) / (x1 - x0), Z = (z * 2 - z0 - z1) / (z1 - z0), b = smooth(1.05, .45, Math.hypot(X, Z * .9)) * clear(x, z); if (b < .02) continue; return { p: [x, y + (crest ? r() * .008 : 0), z], run: [drift, h(x + drift, z) - y, 0], lap: .3 + .5 * r(), b: b * (.3 + .7 * r()) }; } return null; };
  F.add((x1 - x0) * n * .055 * (o.k ?? .8), (r) => pt(r, false), { c: "#58a6ff", ...o, line: true });
  if (o.white) F.add((x1 - x0) * n * .055 * o.white, (r) => pt(r, true), { ...o, c: "#ffffff", line: true });
}
// A flat oval: blade of an oar. from a along d, n: normal
function blade(F, a, d, n, l, w, o = {}) { d = norm(d); const s = norm(cross(d, n)), at = (t, k) => add(add(a, d, l * t), s, k * w / 2 * Math.sin(Math.PI * Math.min(1, .12 + t * .88)) ** .6); const L = [...Array.from({ length: 17 }, (_, i) => at(i / 16, 1)), ...Array.from({ length: 17 }, (_, i) => at(1 - i / 16, -1))]; F.line(L, { close: true, w: .004, d: 2.4, ...o }); F.sheet((u, v) => at(u, v * 2 - 1), l * w * 2.2, { flat: true, ...o }); }
// A hull: length along x from x0 to x1, half width w(t), depth d(t), height of the side s(t); t: 0 stern, 1 bow
function hull(F, [x0, x1], w, d, s, o = {}) {
  const at = (t, a) => [x0 + (x1 - x0) * t, s(t) - d(t) * Math.cos(a), w(t) * Math.sin(a)]; let area = 0; for (let i = 0; i < 20; i++) area += (w(i / 20) + d(i / 20)) * 2.4 * (x1 - x0) / 20;
  F.sheet((u, v) => at(u, (v - .5) * Math.PI), area, { ...o }); F.line([...Array.from({ length: 41 }, (_, i) => at(i / 40, Math.PI / 2)), ...Array.from({ length: 41 }, (_, i) => at(1 - i / 40, -Math.PI / 2))], { ...o, close: true, w: .004, d: 2.4 }); return at;
}
// A fir of light: zigzag branches
function fir(F, [x, y, z], h, o = {}) { const P = [[x, y + h, z]], n = 5; for (const k of [1, -1]) { const Q = []; for (let i = 1; i <= n; i++) { const w = h * .34 * i / n, t = y + h - h * .86 * i / n; Q.push([x + k * w, t, z], [x + k * w * .52, t + h * .035, z]); } Q[Q.length - 1] = [x + k * h * .06, y + h * .14, z]; if (k > 0) P.push(...Q); else P.push(...Q.reverse()); } F.line(P, { close: true, w: .003, ...o }); F.line([[x - h * .05, y + h * .14, z], [x - h * .05, y, z], [x + h * .05, y, z], [x + h * .05, y + h * .14, z]], { w: .003, ...o }); }

export default {
  rules: [[/л[её]гкая атлетика/i, "athletics"], [/бегов|^бег/i, "runclub"], [/вело/i, "cycling"], [/лыжные гонки.*биатлон/i, "skirifle"], [/биатлон/i, "biathlon"], [/лыжная подготовка|лыжные гонки/i, "skirace"], [/горнолыж/i, "alpine"], [/сноуборд/i, "snowboard"], [/полиатлон/i, "polyathlon"], [/гребной слалом/i, "kayak"], [/гребной/i, "rowing"], [/рафтинг/i, "rafting"], [/парус/i, "sailing"], [/плавание/i, "swimming"], [/воднолыж/i, "waterski"]],
  figures: {
    // over the hurdle
    athletics(F) { pp.stage(F); const ry = -.42, g = -.462, s = .80;
      F.put([-.02, 0, 0], { ry }, () => { const x = .19, y = .000, w = .25, rod = (a, b, o = {}) => { F.line([a, b], { c: "#ffffff", w: .005, d: 2.4, ...o }); };
        pp.solid(F, [x, y, -w], [x, y, w], .026);
        for (const k of [-1, 1]) { rod([x - .22, g, k * w], [x, g, k * w]); rod([x, g, k * w], [x, y - .02, k * w]); } rod([x, g, -w], [x, g, w], { w: .003 });
        for (let i = 0; i < 5; i++) F.box([.014, .060, w * .4], [x, y, (i - 2) * w * .4], { c: i % 2 ? "#ff5f4a" : "#ffffff", d: 2.4, edge: .55, over: true });
        for (const z of [-.30, 0, .30]) F.line([[-.44, g - .004, z], [.46, g - .004, z]], { c: "#ff5f4a", w: .0025, b: .8 }); });
      const J = pp.person(F, { man: true, hip: [-.055, .010, 0], neck: [.160, .215, .010], arch: [-.018, .018, 0], face: [.65, -.65, .12], pel: [.8, -.4, .1], hd: [.42, 1, 0], look: [1, -.08, .1], lh: [.440, .165, .065], le: [.1, -1, .3], lp: [1, -.10, 0], rh: [-.060, -.010, -.200], re: [-.6, .5, -.6], rp: [.2, -1, 0], rf: [.405, .075, -.030], rk: [0, 1, 0], rt: [.35, 1, 0], lf: [-.290, -.060, .200], lk: [.35, .10, 1], lt: [-.65, -.50, .35], ry, size: s, at: [-.035, .115, 0] }, { hair: AMBER, n: 8000, wear: pp.wearing({ top: "#58a6ff", sleeve: 0, pants: "#58a6ff", leg: .42, shoes: "#ffffff", neck: .86 }) }); void J;
      F.put([-.035, .115, 0], { ry, s }, () => { for (const [y, x0, x1, z, b] of [[.32, -.10, -.42, 0, .8], [.225, -.16, -.54, -.05, .6], [.135, -.24, -.60, 0, .9], [-.16, -.32, -.60, .1, .6]]) F.flow([[x0, y, z], [x1, y, z]], { c: "#7ee6ff", w: .004, b, speed: .7 }); });
    },
    // three friends on the embankment, the city far behind and above them
    runclub(F) { pp.stage(F);
      const roof = [[-.47, -.02], [-.47, .08], [-.40, .08], [-.40, .13], [-.33, .13], [-.33, .03], [-.275, .03], [-.275, .10], [-.25, .135], [-.243, .22], [-.235, .345], [-.227, .22], [-.22, .135], [-.195, .10], [-.195, .03], [-.12, .03], [-.12, .15], [-.05, .15], [-.05, .07], [.03, .07], [.03, .11], [.065, .11], [.065, .155], ...Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 - i / 12); return [.13 + Math.cos(a) * .056, .165 + Math.sin(a) * .078]; }), [.195, .155], [.195, .11], [.255, .11], [.255, .05], [.32, .05]];
      F.line(roof.map(([x, y]) => [x, y + .185, -.24]), { c: "#58a6ff", w: .0025, d: 1.4, b: .8 }); F.line([[.13, .428, -.24], [.13, .472, -.24]], { c: "#58a6ff", w: .0025, d: 1.4, b: .8 });
      const go = (k) => { const f = k > 0 ? "l" : "r", b = k > 0 ? "r" : "l"; return { hip: [0, .010, 0], neck: [.062, .302, 0], arch: [.010, 0, 0], face: [1, -.05, k * .16], hd: [.16, 1, 0], look: [1, 0, .15], [f + "f"]: [.090, -.315, k * .045], [f + "k"]: [1, .3, k * .1], [f + "t"]: [1, .1, 0], [b + "f"]: [-.255, -.385, -k * .045], [b + "k"]: [1, .1, -k * .1], [b + "t"]: [.55, -.85, 0], [b + "h"]: [.235, .215, -k * .055], [b + "e"]: [-.4, -1, -k * .3], [b + "p"]: [.6, .8, 0], [f + "h"]: [-.110, .050, k * .125], [f + "e"]: [-1, .1, k * .3], [f + "p"]: [.8, -.6, 0] }; };
      for (const [x, y, z, s, k, c, girl] of [[.225, -.455, .14, .590, 1, "#ff5f4a", 0], [-.055, -.418, -.02, .555, -1, "#3fd6a4", 1], [-.300, -.385, -.14, .505, 1, "#ffb638", 0]]) {
        const J = pp.person(F, { ...go(k), man: !girl, fist: true, ry: -.34, size: s, at: [x, y + .5 * s, z] }, { n: 4200, hair: girl ? "#ffc24a" : "#ff86c3", wear: pp.wearing({ top: c, sleeve: girl ? 0 : .45, pants: "#58a6ff", leg: girl ? .30 : .52, shoes: "#ffffff" }) }); if (girl) pp.pony(F, J, "#ffc24a", [[-.05, .03, 0], [-.11, .01, 0], [-.15, -.05, 0]], .019);
        F.flow([[x + .24, y + .004, z], [x - .21, y + .004, z]], { c, w: .004, b: .7, speed: .4 }); F.line([[x - .21, y + .016, z], [x + .24, y + .016, z]], { c, w: .0025, b: .8, d: 1.3 }); }
    },
    // a rider on an aero road bicycle: the shape of a Colnago Y1Rs, traced from a side photo of the maker (size M, wheelbase 978 mm = 784 px).
    // Q turns a pixel of that photo into the space of the figure, the bottom bracket stands over x = 0
    cycling(F) { pp.stage(F);
      const K = .00071, Q = ([x, y]) => [(x - 622) * K, (886 - y) * K], P = (s) => s.split(" ").map((q) => Q(q.split(",").map(Number))), at = (x, y, z = 0) => [...Q([x, y]), z], S = 1.06, c = "#ffffff", crank = -.42, B = Q([622, 672]), rear = Q([298, 619]), front = Q([1082, 616]), bar = Q([1118, 184]);
      const FRAME = P("510,251 543,251 549,259 557,262 600,260 700,250 800,240 892,231 917,252 940,246 958,292 974,332 943,342 942,363 918,383 895,402 870,428 850,455 838,480 824,503 803,526 780,550 740,597 706,638 682,668 656,694 625,706 596,700 562,680 540,673 500,667 400,650 315,636 296,634 285,622 285,606 296,590 330,552 360,519 400,477 440,432 468,397 490,373 520,336 533,319 535,308 530,294 522,275"), HOLES = [P("529,376 531,366 540,353 560,332 580,308 597,288 611,277 626,272 700,266 760,260 800,259 840,262 870,268 892,276 903,290 909,304 909,314 903,325 880,350 850,383 820,418 800,441 760,490 720,540 700,568 682,594 646,632 634,624 612,574 590,524 580,496 560,450 538,398"), P("319,599 340,577 362,554 400,512 442,467 480,425 494,412 520,440 540,470 555,500 568,535 576,575 578,612 570,634 500,630 440,624 380,617 322,610")];
      const FORK = P("958,232 978,278 997,326 1010,354 1040,428 1072,497 1092,545 1102,572 1119,622 1100,628 1076,625 1063,594 1035,539 1018,502 987,431 961,370 942,363 943,342 974,332 958,292 940,246"), POST = P("461,140 484,190 500,222 512,250 541,250 520,205 508,180 503,146 480,142"), SADDLE = P("371,97 385,95 420,98 470,99 520,97 550,101 570,106 582,112 575,117 553,116 512,114 490,118 465,127 440,132 424,125 400,112 385,105"), ARM = [[-26, -12], [-14, -15], [78, -12], [136, -11], [147, 0], [136, 11], [78, 12], [-14, 15], [-26, 12]];
      F.put([-.045, -.44, 0], { ry: -.19, s: .92 }, () => {
        const ped = (k) => [B[0] + k * 136 * K * Math.cos(crank), B[1] + k * 136 * K * Math.sin(crank)], to = (x, y, z) => [x / S, y / S, z / S], foot = (k) => { const [x, y] = ped(k); return to(x - .062, y + (k > 0 ? .072 : .080), k * .052); };
        const J = pp.person(F, { man: true, size: S, at: [0, 0, 0], hip: to(-.108, .618, 0), neck: to(.160, .778, 0), arch: [-.026, .030, 0], face: [.55, -.84, 0], pel: [1, -.5, 0], hd: [.80, .60, 0], look: [1, -.04, .10], lg: to(bar[0], bar[1] + .016, .100), rg: to(bar[0], bar[1] + .016, -.100), le: [-.35, -1, .35], re: [-.35, -1, -.35], lp: [1, -.25, 0], rp: [1, -.25, 0], fist: true, lf: foot(1), rf: foot(-1), lk: [1, .3, .06], rk: [1, .3, -.06], lt: [1, -.22, 0], rt: [1, -.35, 0] }, { n: 8500, wear: pp.wearing({ top: "#58a6ff", sleeve: .55, pants: "#58a6ff", leg: .72, shoes: "#ffffff", sock: 1.72, socks: "#ffffff" }) });
        helmet(F, { head: J.head, neck: sub(J.head, J.hd), fw: J.look }, { c: "#ffffff", R: .066, long: .45, front: .10, back: .0, tip: 18, ribs: "#ff5f4a" });
        // deep wheels: a tyre that runs, a wide rim, thin spokes
        for (const [x, y] of [rear, front]) { const ring = (R) => Array.from({ length: 60 }, (_, i) => [x + Math.cos(-i / 60 * TAU) * R * K, y + Math.sin(-i / 60 * TAU) * R * K, 0]), rim = (z) => F.sheet((u, v) => { const g = u * TAU, R = Math.sqrt(206 * 206 + (250 * 250 - 206 * 206) * v) * K; return [x + Math.cos(g) * R, y + Math.sin(g) * R, z]; }, Math.PI * (250 * 250 - 206 * 206) * K * K, { flat: true, c: "#ffb638", b: .34 });
          F.flow(ring(264), { close: true, c: "#ffe7b0", w: .006, d: 2.2, speed: .1 }); rim(.007); rim(-.007); F.ring(250 * K, [x, y, 0], [0, 0, 1], { c: "#ffb638", w: .002, d: 1 }); F.ring(206 * K, [x, y, 0], [0, 0, 1], { c: "#ffb638", w: .003, d: 1.8 }); F.ring(17 * K, [x, y, 0], [0, 0, 1], { c: "#ffffff", w: .005, d: 2 });
          for (let i = 0; i < 18; i++) { const g = i / 18 * TAU, h = g + (i & 1 ? .11 : -.11); F.line([[x + Math.cos(g) * 14 * K, y + Math.sin(g) * 14 * K, (i & 1 ? 1 : -1) * .012], [x + Math.cos(h) * 206 * K, y + Math.sin(h) * 206 * K, 0]], { c: "#ffe7b0", w: .0012, b: .42, d: .6 }); } }
        F.ring(58 * K, [...front, .022], [0, 0, 1], { c: "#c9d8ff", w: .004, d: 1 });
        // the frame with its two windows, the fork that covers the head tube, the post that stands on the top tube
        const o = { c, d: 1.35 }; F.poly(FRAME, .022, { ...o, b: .85, holes: HOLES, fill: .60 }); F.poly(FORK, .034, { ...o, b: .85, fill: .60 }); F.poly(POST, .016, { ...o, c: "#8fb4ff", fill: .4 }); F.poly(SADDLE, .040, { ...o, c: "#8fb4ff", fill: .5 }); F.line([at(426, 126), at(436, 138), at(452, 141), at(505, 133), at(525, 115)], { c: "#8fb4ff", w: .003, smooth: true });
        // the bar: one piece with the stem, it opens like a Y towards the hands
        for (const k of [-1, 1]) { const z = (v) => k * v, dark = { c: "#8fb4ff", d: 1.5 }; F.tube([at(900, 238, 0), at(945, 219, z(.012)), at(985, 197, z(.050)), at(1015, 188, z(.082)), at(1050, 187, z(.098)), at(1100, 193, z(.100)), at(1130, 190, z(.100))], (t) => (12 - 3 * Math.sin(Math.PI * clamp(t * 1.25)) + (t > .85 ? 3 : 0)) * K, dark); F.tube([at(1122, 192, z(.100)), at(1140, 180, z(.100)), at(1152, 166, z(.100))], 12 * K, dark);
          F.tube([at(1056, 188, z(.098)), at(1078, 204, z(.101)), at(1084, 232, z(.103)), at(1074, 262, z(.105)), at(1050, 284, z(.106)), at(1015, 297, z(.107)), at(956, 299, z(.108))], 11 * K, dark); F.line([at(1150, 206, z(.100)), at(1148, 240, z(.100)), at(1139, 268, z(.102)), at(1143, 289, z(.102))], { c: "#ffffff", w: .004, d: 2, smooth: true }); }
        // the drive: ring, cranks, chain, derailleur
        const ring = [...B, .034]; F.ring(82 * K, ring, [0, 0, 1], { c: "#8fb4ff", w: .004, d: 2 }); F.ring(58 * K, ring, [0, 0, 1], { c: "#8fb4ff", w: .002, d: 1, b: .7 }); for (const k of [-1, 1]) { const g = crank + (k < 0 ? Math.PI : 0), A = ARM.map(([u, v]) => [B[0] + (u * Math.cos(g) - v * Math.sin(g)) * K, B[1] + (u * Math.sin(g) + v * Math.cos(g)) * K]); F.poly(A, .006, { c: "#8fb4ff", z: k * .042, d: 1.1, fill: .5 }); }
        F.flow([at(298, 584, .030), at(622, 590, .034)], { c: "#c9d8ff", w: .002, b: .8, d: 1.1, speed: .2 }); F.flow([at(622, 755, .034), at(312, 749, .030)], { c: "#c9d8ff", w: .002, b: .8, d: 1.1, speed: .2 }); F.ring(34 * K, [...rear, .028], [0, 0, 1], { c: "#8fb4ff", w: .003, d: 1.2 }); F.line([at(312, 640, .030), at(338, 662, .030), at(322, 704, .030), at(306, 744, .030)], { c: "#8fb4ff", w: .005, d: 1.5 });
        F.flow([[.56, 0, 0], [-.47, 0, 0]], { c: AMBER, w: .006, d: 1.6, speed: .3 }); for (const [y, x0, x1, b] of [[.86, -.09, -.40, .8], [.77, -.17, -.46, .6], [.68, -.21, -.43, .9]]) F.flow([[x0, y, 0], [x1, y, 0]], { c: "#7ee6ff", w: .004, b, speed: .7 });
      });
    },
    // classic style on a track in the forest
    skirace(F) { F.put([-.02, .02, 0], { s: .94 }, () => { pp.stage(F);
      for (const [x, y, h] of [[-.355, -.110, .50], [.445, -.230, .33]]) fir(F, [x, y, -.30], h, { c: "#3fd6a4", b: .7 });
      F.put([.045, -.425, 0], { rx: .14 }, () => F.put([0, 0, 0], { ry: -.32 }, () => { const s = .86, z0 = [.052, -.052];
        for (const z of z0) { F.line([[-.53, 0, z * s], [.50, 0, z * s]], { c: "#7ee6ff", w: .003, b: .8, d: 1.4 }); F.flow([[-.53, 0, z * s + .025], [.50, 0, z * s + .025]], { c: "#ffffff", w: .003, b: .7, speed: .3 }); }
        F.put([0, .010 + .5 * s, 0], { s }, () => { const lg = [-.150, .035, .150], rg = [.400, .235, -.120], u = norm([1, -.25, 0]);
          const J = pp.person(F, { man: true, hip: [-.020, -.050, 0], neck: [.150, .205, 0], arch: [-.018, .020, 0], face: [.85, -.55, .1], pel: [1, -.2, 0], hd: [.55, 1, 0], look: [1, .02, .18], lg, rg, le: [-.7, .6, .3], re: [0, -1, -.2], lp: [-.7, -.6, 0], rp: [1, .45, 0], fist: true, lf: [.105, -.465, .052], rf: [-.300, -.385, -.052], lk: [1, .3, .1], rk: [1, .1, -.1], lt: [1, 0, 0], rt: add([0, 0, 0], u, 1) }, { n: 8500, hair: "#58a6ff", low: -.35, wear: pp.wearing({ top: "#ff5f4a", sleeve: 1.92, gloves: "#ffffff", glove: 1.92, pants: "#58a6ff", leg: 1.90, shoes: "#ffffff" }) });
          ski(F, [.130, -.500, .052], [1, 0, 0], [0, 1, 0], [.44, .52], .036, { c: "#3fd6a4" }); ski(F, [-.262, -.434, -.052], u, [0, 1, 0], [.42, .33], .036, { c: "#3fd6a4" });
          pole(F, lg, [-1, -.62, .04], .50, { c: "#ffffff" }); pole(F, rg, [-.26, -1, 0], .745, { c: "#ffffff" }); void J;
          spray(F, [-.55, -.40, -.05], [-.40, -.46, -.05], (r) => [-.35 - .35 * r(), .15 + .40 * r(), (r() - .5) * .3], { c: "#ffffff", k: 1.6, t: .40, g: 1.4 }); });
      }));
    }); },
    // a carving turn at the gate
    alpine(F) { F.put([0, .06, 0], { s: 1 }, () => { pp.stage(F);
      F.put([.02, -.29, 0], { rx: .52, rz: -.42 }, () => sea(F, (x, z) => .016 * Math.sin(x * 6 + z * 8), { x: [-.56, .54], z: [-.36, .30], n: 8, c: "#7ee6ff", b: .7, k: 1, drift: -.05 }));
      F.put([0, 0, 0], { rx: .16 }, () => {
        F.put([.005, .040, .04], { ry: .66, rz: .28, s: .86 }, () => { const lg = [-.260, .020, .170], rg = [.255, .060, .190];
          const J = pp.person(F, { man: true, loose: true, m: 1.08, hip: [.010, -.150, -.110], neck: [-.020, .095, .050], arch: [0, .016, -.024], face: [0, -.55, .85], pel: [0, -.3, 1], hd: [-.05, .85, .5], look: [0, -.10, 1], lg, rg, le: [-1, .1, -.2], re: [1, .1, -.2], lp: [-.1, -.2, 1], rp: [.1, -.2, 1], fist: true, lf: [-.085, -.440, .020], rf: [.075, -.440, .040], lk: [-.1, .3, 1], rk: [.1, .3, 1], lt: [0, 0, 1], rt: [0, 0, 1] }, { n: 9000, wear: pp.wearing({ top: "#ff5f4a", sleeve: 1.85, gloves: "#ffffff", glove: 1.85, pants: "#ff5f4a", leg: 1.86, shoes: "#ffffff" }) });
          for (const p of [[-.085, -.478, .06], [.075, -.478, .08]]) ski(F, p, [0, 0, 1], [0, 1, 0], [.40, .46], .050, { c: "#ffffff", waist: true });
          helmet(F, { head: J.head, neck: sub(J.head, J.hd), fw: J.look }, { c: "#ffffff", band: AMBER }); pole(F, lg, [-.28, -.10, -1], .50, { c: AMBER }); pole(F, rg, [.30, -.10, -1], .50, { c: AMBER });
          for (const [x, c] of [[-.085, "#7ee6ff"], [.075, "#ffffff"]]) spray(F, [x + .03, -.50, -.36], [x + .03, -.50, .10], (r, q) => [.45 + .9 * r(), (.04 + .60 * r()) * (1.15 - .6 * q), -.5 * r()], { c, k: 4, t: .50, g: 1.2, n: 420 }); });
        const g = -.34, x = -.47, z = -.10; for (const k of [0, 1]) F.line([[x + k * .15, g, z], [x + k * .15, .38, z]], { c: "#3fd6a4", w: .007, d: 3 }); // the gate: two poles with a flag between them
        F.sheet((u, v) => [x + .15 * u, .17 + .16 * v, z + .012 * Math.sin(u * 6)], .15 * .16 * 2.6, { c: "#3fd6a4", flat: true }); for (const y of [.17, .33]) F.line([[x, y, z], [x + .15, y, z]], { c: "#3fd6a4", w: .004, d: 2 });
      });
    }); },
    // a jump with a grab
    snowboard(F) { pp.stage(F); const s = .84, at = [.035, .095, .02], rz = .40, ry = -.20, B = -.285;
      const boot = (q) => [q * .150, B + .040, .035], L = .455, W = .070, top = (x) => { const e = Math.max(0, Math.abs(x) - L + .11) / .11; return B + .055 * e * e; };
      F.put(at, { rz, ry, s }, () => { for (let i = 0; i < 8; i++) { const x = (i / 8 * 2 - 1) * L * .92; pp.solid(F, [x, top(x), .03], [x + L * .23, top(x + L * .23), .03], .030, .030, .2); } });
      const J = pp.person(F, { man: true, loose: true, m: 1.08, hip: [-.030, -.075, -.115], neck: [.075, .165, .015], arch: [-.010, .015, -.030], face: [.15, -.35, 1], pel: [0, .1, 1], hd: [.22, 1, .30], look: [.75, -.10, .75], rg: [.045, B + .022, .090], re: [.9, .1, .5], fist: "r", lh: [-.335, .330, .02], le: [-.6, -.6, -.4], lp: [-.7, .8, .1], lf: boot(-1), rf: boot(1), lk: [-.75, .55, .9], rk: [.75, .55, .9], lt: [-.25, -.10, 1], rt: [.25, -.10, 1], rz, ry, size: s, at }, { n: 8000, wear: (p, t) => p === "H" ? "#ffe7b0" : p === "T" ? (t < .02 ? "#c58bff" : "#3fd6a4") : p === "A" ? (t < 1.9 ? "#3fd6a4" : "#ffffff") : t < 1.88 ? "#c58bff" : "#ffffff" });
      pp.cuffs(F, { ...J, gi: false }, "#c58bff"); helmet(F, { head: J.head, neck: sub(J.head, J.hd), fw: J.look }, { c: "#ffffff", R: .063 * s, band: "#ffb638" });
      F.put(at, { rz, ry, s }, () => { const c = "#ff5f4a", O = Array.from({ length: 72 }, (_, i) => { const g = i / 72 * TAU, x = clamp(Math.cos(g) * 1.6, -1, 1) * (L - W) + Math.cos(g) * W, z = Math.sign(Math.sin(g)) * Math.pow(Math.abs(Math.sin(g)), .8) * W; return [x, top(x), .03 + z * (1 - .16 * Math.cos(x / L * 1.5))]; });
        F.put([0, 0, 0], {}, () => { F.line(O, { close: true, c, w: .006, d: 3.2 }); F.line(O.map(([x, y, z]) => [x, y - .016, z]), { close: true, c: "#ffb638", w: .003, d: 1.4 }); }); F.sheet((u, v) => { const x = (u * 2 - 1) * L * .97, k = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (Math.abs(x) - L + W) / W), 2))); return [x, top(x) - .008, .03 + (v * 2 - 1) * W * k * .92]; }, L * W * 6, { c, flat: true, b: .6 }); });
      const lip = [-.27, -.36, .05]; F.line([[-.47, -.455, .05], [-.40, -.45, .05], [-.33, -.425, .05], lip], { smooth: true, c: "#ffffff", w: .005, d: 2.4 }); F.line([lip, [-.262, -.46, .05]], { c: "#ffffff", w: .003 });
      F.line([[-.10, -.46, -.12], [.06, -.33, -.12], [.11, -.37, -.12], [.25, -.21, -.12], [.33, -.30, -.12], [.37, -.27, -.12], [.47, -.38, -.12]], { c: "#58a6ff", w: .003, d: 1.6 }); F.line([[.175, -.295, -.12], [.21, -.275, -.12], [.25, -.305, -.12], [.29, -.282, -.12], [.31, -.278, -.12]], { c: "#58a6ff", w: .002, d: 1.2 });
      spray(F, lip, [-.19, -.24, .04], (r) => [-.22 + .30 * r(), .10 + .42 * r(), (r() - .5) * .35], { c: "#ffffff", k: 2.6, t: .65, g: .9 });
    },
    // shooting from the standing position, on skis
    biathlon(F) { pp.stage(F); F.spark(.052, [.258, .392, -.17], 18, { c: "#ff5f4a", d: 5 });
      targets(F, [.120, .392, -.18], .70, 3, {}); fir(F, [.375, -.36, -.20], .40, { c: "#3fd6a4", b: .7 }); fir(F, [.205, -.330, -.28], .26, { c: "#3fd6a4", b: .5 });
      F.put([0, -.385, 0], { rx: .22 }, () => sea(F, (x, z) => .010 * Math.sin(x * 8 + z * 9), { x: [-.54, .54], z: [-.36, .36], n: 8, c: "#7ee6ff", b: .6, k: .9, drift: 0 }));
      F.put([-.200, -.400, .02], { rx: .16 }, () => F.put([0, 0, 0], { ry: .34 }, () => { const s = .74; F.put([0, .012 + .5 * s, 0], { s }, () => {
        const Y = .335, u = norm([1, .06, 0]), J = pp.person(F, { man: true, hip: [.020, .005, 0], neck: [-.035, .298, 0], arch: [.012, 0, -.006], face: [.25, 0, 1], pel: [.1, 0, 1], hd: [.30, 1, .10], look: [1, -.05, .25], lg: [.052, Y - .045, .120], le: [-.7, -.6, .4], lp: [1, .5, 0], rg: [.215, Y - .035, .120], re: [.1, -1, .1], rp: [.4, 1, .1], fist: true, lf: [-.095, -.468, 0], rf: [.125, -.468, .02], lk: [0, .1, 1], rk: [0, .1, 1], lt: [-.05, 0, 1], rt: [.12, 0, 1] }, { n: 8500, hair: "#ffc24a", low: -.35, wear: pp.wearing({ top: "#ff5f4a", sleeve: 1.92, gloves: "#ffffff", glove: 1.92, pants: "#58a6ff", leg: 1.90, shoes: "#ffffff" }) }); void J;
        F.put([-.105, Y, .120], { s: .92 }, () => rifle(F, [0, 0, 0], u, { c: AMBER })); for (const [x, z, d] of [[-.095, .03, [-.05, 0, 1]], [.125, .05, [.12, 0, 1]]]) ski(F, [x, -.498, z], d, [0, 1, 0], [.36, .44], .042, { c: "#3fd6a4" }); }); }));
    },
    // a push with both poles, the rifle is on the back
    skirifle(F) { F.put([.04, 0, 0], { s: .95 }, () => { pp.stage(F); targets(F, [.165, .405, -.22], .58, 2, {});
      F.put([0, -.405, 0], { rx: .22 }, () => sea(F, (x, z) => .008 * Math.sin(x * 8 + z * 9), { x: [-.54, .54], z: [-.30, .30], n: 7, c: "#7ee6ff", b: .6, k: .9, drift: -.06 }));
      const s = .84, at = [-.045, -.425 + .5 * s, .02], ry = -.40;
      F.put(at, { s, ry }, () => { for (const z of [-.062, .062]) { const dx = z > 0 ? .02 : -.05; ski(F, [.02 + dx, -.500, z], [1, 0, 0], [0, 1, 0], [.46, .54], .038, { c: "#3fd6a4" }); } });
      const J = pp.person(F, { man: true, hip: [-.130, -.060, 0], neck: [.110, .115, 0], arch: [-.018, .026, 0], face: [.6, -.8, 0], pel: [1, -.3, 0], hd: [.80, 1, 0], look: [1, -.05, .1], lg: [-.170, -.020, .135], rg: [-.130, -.005, -.135], le: [-.3, 1, .3], re: [-.3, 1, -.3], lp: [-1, -.45, 0], rp: [-1, -.45, 0], fist: true, lf: [.035, -.465, .062], rf: [-.035, -.465, -.062], lk: [1, .1, .1], rk: [1, .1, -.1], lt: [1, 0, 0], rt: [1, 0, 0], size: s, at, ry }, { n: 7500, hair: "#ff5f4a", low: -.35, wear: pp.wearing({ top: "#58a6ff", sleeve: 1.95, gloves: "#ffffff", glove: 1.95, pants: "#58a6ff", leg: 1.9, shoes: "#ffffff" }) });
      F.put(at, { s, ry }, () => { for (const [z, x, y] of [[.135, -.170, -.020], [-.135, -.130, -.005]]) pole(F, [x, y, z], [-1, -.86, z > 0 ? .10 : -.10], .58, { c: "#ffffff" }); const u = norm([.21, .215, 0]), n = [-u[1], u[0], 0], b = add(add([-.130, -.060, .02], u, -.100), n, .150); F.put(b, { s: .78 }, () => rifle(F, [0, 0, 0], u, { c: "#ffb638" })); for (const [k, m] of [[.06, .105], [.27, .120]]) F.line([add(add([-.130, -.060, .03], u, k), n, .062), add(add([-.130, -.060, .03], u, k), n, m)], { c: "#ffb638", w: .005, d: 2 }); }); void J;
    }); },
    // a dinghy leans under the wind
    sailing(F) {
      F.put([.01, -.33, 0], { rx: .22 }, () => {
        const h = (x, z) => .016 * Math.sin(x * 11 + z * 7) + .010 * Math.sin(x * 19 - z * 13 + 1), A = .50, ca = Math.cos(A), sa = Math.sin(A), own = (x, z) => [x * ca - z * sa, x * sa + z * ca]; // place in the axes of the boat
        sea(F, h, { x: [-.60, .60], z: [-.42, .42], n: 22, white: .08, top: .013, k: .75, clear: (x, z) => { const [u, v] = own(x, z); return smooth(.8, 1.15, Math.hypot(u / .34, (v - .03) / .13)); } });
        F.put([.04, .02, 0], { ry: A }, () => F.put([0, 0, 0], { rx: -.27, s: .97 }, () => {
          const w = (t) => .098 * Math.pow(1 - Math.pow(t, 2.4), .75) * (.80 + .20 * Math.min(1, t * 3)), d = (t) => .085 * (1 - .75 * Math.pow(t, 3)), side = (t) => .055 + .045 * t * t;
          hull(F, [-.32, .34], w, d, side, { c: "#58a6ff", d: 1.8 });
          const mast = .10, top = .82, clew = [-.27, .135, -.085], head = [mast - .015, top, 0];
          const leech = (v) => { const p = mid(clew, head, v); return [p[0] - .055 * Math.sin(Math.PI * Math.pow(v, .8)), p[1], p[2] * (1 - v * .3)]; }, main = (u, v) => { const a = [mast - .015 * v, .13 + (top - .13) * v, 0], p = mid(a, leech(v), u); return [p[0], p[1], p[2] - .060 * Math.sin(Math.PI * Math.pow(u, .7)) * (1 - .6 * v)]; };
          const tack = [.335, .11, 0], hd = [mast + .01, .66, 0], jc = [.085, .14, -.075], jib = (u, v) => { const a = mid(tack, hd, v), b = mid(jc, hd, v), p = mid(a, b, u); return [p[0], p[1], p[2] - .045 * Math.sin(Math.PI * Math.pow(u, .7)) * (1 - v)]; };
          const edge = (f) => [...Array.from({ length: 20 }, (_, i) => f(i / 20, 0)), ...Array.from({ length: 20 }, (_, i) => f(1, i / 20)), ...Array.from({ length: 20 }, (_, i) => f(1 - i / 20, 1)), ...Array.from({ length: 20 }, (_, i) => f(0, 1 - i / 20))];
          F.sheet(main, .22, { c: "#ffe7b0", d: 1.3 }); F.line(edge(main), { close: true, c: "#ffe7b0", w: .004, d: 2.2 }); for (const v of [.2, .42, .64, .84]) F.line(Array.from({ length: 12 }, (_, i) => main(1 - i / 11 * .55, v)), { c: "#ffb638", w: .002 });
          F.sheet(jib, .10, { c: "#ff5f4a", d: 1.6 }); F.line(edge(jib), { close: true, c: "#ff5f4a", w: .004, d: 2.4 });
          F.line([[mast, .03, 0], [mast - .015, top + .02, 0]], { c: "#ffffff", w: .005, d: 3 }); F.line([[mast, .125, 0], clew], { c: "#ffffff", w: .005, d: 3 });
        }));
        for (const k of [0, 1]) F.flow([[-.30, .02, .14 + k * .05], [-.42, .02, .24 + k * .06], [-.60, .02, .33 + k * .10]], { smooth: true, c: "#ffffff", w: .016, d: 1.2, b: .7, speed: .3 });
        spray(F, [.25, .03, -.10], [.34, .06, -.15], (r) => [.10 + .25 * r(), .15 + .40 * r(), .10 + .30 * r()], { c: "#ffffff", k: 2, t: .4, g: 1.3 });
      });
    },
    // the butterfly stroke: arms fly over the water of a lane
    swimming(F) { pp.stage(F); const lvl = -.125; F.put([0, lvl, 0], { rx: .36 }, () => {
        for (const x of [-.47, .47]) for (let i = 0; i < 24; i++) { const z = -.50 + i * .042; F.line([[x, .004, z], [x, .004, z + .030]], { c: i % 4 < 2 ? "#ff5f4a" : "#ffffff", w: .010, d: 2.4 }); }
        const h = (x, z) => { const q = Math.hypot(x, z - .10); return .013 * Math.sin(q * 38) * Math.exp(-q * 2.4) + .007 * Math.sin(x * 15 + z * 22) + .004 * Math.sin(x * 29 - z * 14); }; sea(F, h, { x: [-.44, .44], z: [-.50, .50], n: 30, k: .7, drift: .05, clear: (x, z) => smooth(.7, 1.15, Math.hypot(x / .13, (z + .02) / .16)) }); });
      const s = 1.06, dry = (y) => clamp((y - lvl + .035) / .06);
      const J = pp.person(F, { man: true, m: 1.12, hip: [0, -.160, -.300], neck: [0, .035, -.075], arch: [0, .020, -.020], face: [0, -.8, .75], hd: [0, .75, .80], look: [0, -.30, 1], lh: [-.385, .045, .020], rh: [.385, .045, .020], le: [-.2, 1, -.1], re: [.2, 1, -.1], lp: [-.95, -.28, .10], rp: [.95, -.28, .10], size: s, at: [0, .02, .02] }, { n: 9000, solid: false, wear: (p, t, k, at) => p === "L" ? null : p === "H" ? ["#ffe7b0", 1] : [p === "T" ? "#ffe7b0" : "#ffe7b0", Math.max(.05, Math.round(dry(at[1]) * 5) / 5) * (p === "T" ? (t < .55 ? .1 : 1) : 1)] });
      pp.solid(F, J.head, J.head, .055 * s); for (const k of ["l", "r"]) { pp.solid(F, J[k + "s"], J[k + "e"], .03 * s); pp.solid(F, J[k + "e"], J[k + "h"], .02 * s); }
      helmet(F, { head: J.head, neck: add(J.head, [0, -1, -.15]), fw: [0, -.05, 1] }, { c: "#ff5f4a", R: .0585 * s, front: .30, back: -.35, band: "#7ee6ff", at2: .02, d: 1.6 });
      for (const [e, q, k] of [["le", "lh", -1], ["re", "rh", 1]]) spray(F, add(J[e], [0, -.03, 0]), add(J[q], [k * .06, -.02, 0]), (r) => [k * .22 * r(), .16 * r(), -.22 * r()], { c: "#7ee6ff", k: 1.5, t: .62, g: .9, n: 300 });
      spray(F, [-.15, lvl, .10], [.15, lvl, .10], (r, q) => [(q - .5) * 1.2, .14 + .40 * r(), .10 + .35 * r()], { c: "#ffffff", k: 2.6, t: .45, g: 1.6, n: 300 }); spray(F, [-.07, lvl + .06, -.42], [.07, lvl + .06, -.42], (r, q) => [(q - .5) * 1.1 + (r() - .5) * .3, .45 + .80 * r(), 0], { c: "#ffffff", k: 3, t: .80, g: 1.6, n: 320 });
    },
    // four rowers with two oars each, seen from above
    rowing(F) {
      F.put([0, .03, 0], { rx: .70 }, () => {
        const A = .50, ca = Math.cos(A), sa = Math.sin(A);
        sea(F, (x, z) => .006 * Math.sin(x * 14 + z * 9) + .005 * Math.sin(x * 23 - z * 17), { x: [-.62, .62], z: [-.56, .56], n: 30, k: .5, drift: -.06, clear: (x, z) => { const u = x * ca - z * sa, v = x * sa + z * ca; return smooth(.7, 1.2, Math.hypot(u / .50, v / .06)); } });
        F.put([0, .012, 0], { ry: A }, () => {
          const L = .52; hull(F, [-L, L], (t) => .021 * Math.pow(Math.sin(Math.PI * clamp(t, .001, .999)), .55), () => .018, () => .018, { c: "#ff5f4a", d: 2.4 });
          const P = pose({ face: [-1, 0, 0], hip: [0, .10, 0], lean: 2, nod: 0, la: { to: [-.32, .27, .085], hint: [0, -1, .3] }, ra: { to: [-.32, .27, -.085], hint: [0, -1, -.3] }, ll: { to: [-.42, .10, .04], hint: [0, 1, .1], toe: [-.4, 1, 0] }, rl: { to: [-.42, .10, -.04], hint: [0, 1, -.1], toe: [-.4, 1, 0] } }), S = .245;
          for (let i = 0; i < 4; i++) { const x = -.225 + i * .165; F.put([x, .010, 0], { s: S }, () => { person(F, P, { skin: "#ffc24a", top: "#ffffff", legs: "#58a6ff", shin: "#ffc24a" }, { n: 3000, dense: 3.4 }); });
            for (const k of [-1, 1]) { const H = [x - .355 * S, .010 + .285 * S, k * .016], pin = [x - .055, .050, k * .085], B = [x - .035, .006, k * .235]; F.line([[x - .02, .022, k * .018], pin, [x - .085, .022, k * .018]], { c: "#ff5f4a", w: .003, d: 1.6 }); F.line([H, pin, B], { c: "#ffe7b0", w: .004, d: 2.6 }); blade(F, B, [.05, 0, k], [.4, 1, 0], .062, .034, { c: "#ffffff", d: 2.6 }); for (const q of [.035, .055]) F.ring(q, [x + .02, .002, k * .27], [0, 1, 0], { c: "#7ee6ff", w: .002, b: .8 }); } }
          for (const k of [-1, 1]) F.flow([[L, 0, 0], [.2, 0, k * .05], [-.5, 0, k * .13], [-.62, 0, k * .16]], { smooth: true, c: "#ffffff", w: .016, d: .8, b: .6, speed: .3 });
        });
      });
    },
    // a kayak in the rapids goes through a gate
    kayak(F) { pp.stage(F); F.put([0, -.235, 0], { rx: .26 }, () => {
      const h = (x, z) => .030 * Math.sin(x * 9 + z * 5 + 1) + .018 * Math.sin(x * 17 - z * 11) + .010 * Math.sin(x * 31 + z * 23), A = -.70, ca = Math.cos(A), sa = Math.sin(A);
      sea(F, h, { x: [-.54, .54], z: [-.42, .42], n: 24, white: .16, top: .022, k: .75, drift: .06, clear: (x, z) => { const u = x * ca - z * sa, v = x * sa + z * ca; return smooth(.75, 1.1, Math.hypot(u / .40, v / .10)); } });
      for (const [x, z] of [[-.33, -.10], [.35, -.16]]) for (let i = 0; i < 7; i++) F.line([[x, .67 - i * .09, z], [x, .59 - i * .09, z]], { c: i % 2 ? "#ffffff" : "#3fd6a4", w: .010, d: 3.2 }); F.line([[-.47, .68, -.09], [.47, .68, -.17]], { c: "#ffe7b0", w: .002 });
      F.put([0, .02, .04], { ry: A, rz: .08, s: .64 }, () => {
        const at = (t, a) => { const q = Math.sin(Math.PI * clamp(t, .002, .998)), e = t * 2 - 1; return [-.64 + 1.34 * t, .02 + .10 * Math.pow(e, 4) + .075 * Math.pow(q, .7) * Math.sin(a), .150 * Math.pow(q, .8) * Math.cos(a)]; };
        for (let i = 1; i < 10; i++) pp.solid(F, [-.64 + .134 * i, .02, 0], [-.64 + .134 * (i + 1), .02, 0], .055, .055, .2);
        F.sheet((u, v) => at(u, v * TAU), .62, { c: "#ff5f4a", d: 1.5 }); for (const a of [0, Math.PI]) F.line(Array.from({ length: 40 }, (_, i) => at(i / 39, a)), { c: "#ff5f4a", w: .005, d: 2.4 }); F.line(Array.from({ length: 30 }, (_, i) => { const g = i / 30 * TAU; return [-.02 + .19 * Math.cos(g), .095, .105 * Math.sin(g)]; }), { close: true, c: "#ffffff", w: .005, d: 2 });
        const c = [.255, .430, 0], d = norm([.26, -.66, .72]), O = [-.055, .085, 0], S = 1.06, to = (p) => mul(sub(p, O), 1 / S), cloth = pp.wearing({ top: "#58a6ff", sleeve: .55, pants: "#58a6ff", leg: 1 });
        const J = pp.person(F, { man: true, m: 1.12, size: S, at: O, hip: [0, 0, 0], neck: [.085, .292, .01], arch: [-.012, 0, 0], face: [1, 0, .25], hd: [.12, 1, 0], look: [1, 0, .30], lg: to(add(c, d, .185)), rg: to(add(c, d, -.185)), le: [-.2, -1, .6], re: [-.2, -.7, -1], lp: [1, -.1, 0], rp: [1, .4, 0], fist: true, lf: [.35, -.05, .05], rf: [.35, -.05, -.05], lk: [0, 1, 0], rk: [0, 1, 0], lt: [1, 0, 0], rt: [1, 0, 0] }, { n: 6500, d: 1.6, wear: (p, t, ...o) => p === "L" ? null : cloth(p, t, ...o) });
        helmet(F, { head: J.head, neck: sub(J.head, J.hd), fw: J.look }, { c: "#ffffff", front: .28, R: .068, d: 1.6 }); F.line([add(c, d, -.44), add(c, d, .44)], { c: "#ffffff", w: .008, d: 3 }); blade(F, add(c, d, .42), d, [1, .2, 0], .24, .115, { c: AMBER, d: 2.4 }); blade(F, add(c, d, -.42), mul(d, -1), [.5, 1, 0], .24, .115, { c: AMBER, d: 2.4 });
        const T = add(c, d, .58); spray(F, add(T, [-.06, 0, 0]), add(T, [.06, 0, 0]), (r) => [(r() - .6) * .7, .25 + .8 * r(), (r() - .3) * .5], { c: "#ffffff", k: 3, t: .6, g: 1.7 }); spray(F, [.50, .02, -.08], [.60, .04, .08], (r) => [.05 + .35 * r(), .15 + .55 * r(), (r() - .5) * .9], { c: "#ffffff", k: 3, t: .55, g: 1.6 });
      }); });
    },
    // three people and a raft climb a wave
    rafting(F) { F.put([0, 0, 0], { s: .96 }, () => { pp.stage(F); F.put([0, -.10, 0], { rx: .26 }, () => {
        const h = (x, z) => .070 * Math.sin(x * 5.2 - .5 + z * 1.4) + .016 * Math.sin(x * 17 + z * 9) + .010 * Math.sin(x * 11 - z * 21);
        sea(F, h, { x: [-.56, .56], z: [-.42, .42], n: 20, white: .20, top: .055, k: .7, drift: -.07, clear: (x, z) => { const u = x * .90 + z * .43, v = z * .90 - x * .43; return smooth(.8, 1.1, Math.hypot(u / .42, v / (v < 0 ? .46 : .24))); } });
        F.put([-.005, .045, 0], { ry: -.45, rz: .22 }, () => {
          const O = Array.from({ length: 40 }, (_, i) => { const g = i / 40 * TAU, c = Math.cos(g), e = Math.sin(g), x = .395 * Math.sign(c) * Math.pow(Math.abs(c), .75), z = .175 * Math.sign(e) * Math.pow(Math.abs(e), .75); return [x, .11 * Math.pow(Math.abs(x) / .395, 4), z]; }); O.forEach((p, i) => pp.solid(F, p, O[(i + 1) % 40], .046));
          F.tube(O, .050, { close: true, c: "#ff5f4a", d: 1.6 }); F.line(O.map(([x, y, z]) => [x * 1.06, y + .030, z * 1.14]), { close: true, c: "#ffffff", w: .0025, d: 1.4 });
          const two = {}; for (const k of [1, -1]) { const G = [.215, .335, k * .06], d = norm([.05, -1, k * .55]); two[k] = { G, d, P: { man: true, m: 1.1, hip: [0, .075, 0], neck: [.120, .345, 0], arch: [-.02, .01, 0], face: [1, -.2, k * .25], hd: [.05, 1, 0], look: [1, 0, .2], [k > 0 ? "rg" : "lg"]: G, [k > 0 ? "lg" : "rg"]: add(G, d, .27), le: [-.2, -.6, 1], re: [-.2, -.6, -1], fist: true, lf: [.22, -.10, .06], rf: [.22, -.10, -.06], lk: [.5, 1, .2], rk: [.5, 1, -.2], lt: [1, 0, 0], rt: [1, 0, 0] } }; }
          for (const [x, k, c] of [[.065, 1, "#58a6ff"], [-.210, 1, "#58a6ff"], [.225, -1, "#3fd6a4"]]) F.put([x, k > 0 ? .040 : .010, k * .165], { s: .56 }, () => { const { P, G, d } = two[k], cloth = pp.wearing({ top: c, sleeve: .5, pants: c, leg: 1, neck: .95 }), J = pp.person(F, P, { n: 3000, d: 2.2, wear: (p, t, ...o) => p === "L" && t > .40 ? null : cloth(p, t, ...o) }); // the shins are inside the raft
           
            helmet(F, { head: J.head, neck: sub(J.head, J.hd), fw: J.look }, { c: "#ffffff", front: .28, d: 1.5 }); F.line([add(G, d, -.02), add(G, d, .55)], { c: "#ffe7b0", w: .009, d: 2.2 }); blade(F, add(G, d, .52), d, [.35, .2, k], .21, .12, { c: "#ffb638", d: 2.2, w: .006 }); }); });
        spray(F, [.36, .08, -.16], [.40, .08, .18], (r) => [-.10 + .40 * r(), .22 + .70 * r(), (r() - .5) * .6], { c: "#ffffff", k: 5, t: .60, g: 1.7, n: 420 }); });
    }); },
    // a skier behind a boat, on two skis
    waterski(F) { F.put([.035, .05, 0], { s: .92 }, () => { pp.stage(F); const rx = .40, s = .84, at = [-.165, .050, .10], ry = -.50, O = world(F, [0, 0, 0]), k0 = F.T[2]; let T;
      F.put([0, -.27, 0], { rx }, () => { sea(F, (x, z) => .009 * Math.sin(x * 12 + z * 8) + .005 * Math.sin(x * 21 - z * 15), { x: [-.56, .56], z: [-.52, .46], n: 24, k: .62, white: .04, top: .010 });
        for (const k of [0, 1]) F.flow([[.245, .006, -.42], [.17 + k * .12, .006, -.26], [.03 + k * .32, .006, -.02]], { c: "#ffffff", smooth: true, w: .010, b: .7, d: 1, speed: .3 });
        F.put([.35, .012, -.46], { ry: .22, s: .30 }, () => { F.poly([[-.36, -.02], [.24, -.02], [.46, .16], [-.36, .13]], .24, { c: "#ffb638", d: 2.4, fill: .35 }); F.poly([[-.02, .15], [.13, .15], [.05, .30], [.0, .30]], .20, { c: "#ffffff", d: 2, fill: .15 }); F.poly([[-.46, -.06], [-.39, -.06], [-.36, .17], [-.47, .17]], .07, { c: "#ff5f4a", d: 2.6, fill: .6 }); F.line([[-.20, .14, 0], [-.20, .36, 0]], { c: "#ffffff", w: .012, d: 3 }); T = world(F, [-.20, .34, 0]).map((v, i) => (v - O[i]) / k0); }); });
      F.put(at, { ry, s, rx: .10 }, () => { for (const [z, dx, k] of [[.085, .05, .02], [-.085, .0, .06]]) { pp.solid(F, [-.24, -.485, z], [.56, -.43, z], .02); ski(F, [.12 + dx, -.478 + k * .3, z], [1, .085, 0], [0, 1, 0], [.40, .50], .062, { c: "#3fd6a4", d: 2.6 }); } });
      const J = pp.person(F, { man: true, hip: [-.095, -.170, 0], neck: [-.180, .110, 0], arch: [-.020, .0, 0], face: [1, .2, .12], hd: [.18, 1, 0], look: [1, .05, .1], lg: [.150, .065, .045], rg: [.150, .065, -.045], le: [0, -1, .3], re: [0, -1, -.3], lp: [1, -.05, 0], rp: [1, -.05, 0], fist: true, lf: [.150, -.440, .085], rf: [.095, -.425, -.085], lk: [1, .6, .3], rk: [1, .6, -.3], lt: [1, .15, 0], rt: [1, .15, 0], ry, size: s, at }, { n: 7500, hair: AMBER, wear: (p, t) => p === "T" ? (t < .10 ? "#58a6ff" : t < .92 ? "#ff5f4a" : "#ffe7b0") : p === "L" ? (t < .55 ? "#58a6ff" : "#ffe7b0") : "#ffe7b0" });
      const H = mul(add(J.lg, J.rg), .5), side = norm(sub(J.lg, J.rg)); F.line([add(H, side, -.075), add(H, side, .075)], { c: "#ffffff", w: .007, d: 3, over: true }); F.line([add(H, side, -.06), add(H, sub(T, H), .16), T], { c: "#ffe7b0", w: .0022, d: 1.6 }); F.line([add(H, side, .06), add(H, sub(T, H), .16)], { c: "#ffe7b0", w: .0022, d: 1.6 });
      F.put(at, { ry, s }, () => { for (const z of [.085, -.085]) spray(F, [-.26, -.49, z], [-.06, -.48, z], (r, q) => [-.45 - .65 * r(), .12 + .85 * r() * (1.1 - q), (z > 0 ? 1 : -1) * (.02 + .30 * r())], { c: z > 0 ? "#ffffff" : "#7ee6ff", k: 4.2, t: .55, g: 1.5, n: 420 }); });
    }); },
    // shooting, strength and skis
    polyathlon(F) {
      const R = .222, A = [-.245, -.215, 0], B = [0, .225, 0], C = [.245, -.215, 0];
      for (const [at, c] of [[A, "#ff5f4a"], [B, "#ffb638"], [C, "#7ee6ff"]]) { F.ring(R, at, [0, 0, 1], { c, w: .007, d: 2.4 }); F.ring(R * .93, at, [0, 0, 1], { c, w: .002, b: .6 }); }
      F.put(A, {}, () => { // the target
        for (const [r, w] of [[.155, .004], [.117, .004], [.079, .004]]) F.ring(r, [0, 0, 0], [0, 0, 1], { c: "#ffffff", w, d: 1.8 }); F.disc(.044, [0, 0, 0], [0, 0, 1], { c: "#ff5f4a", d: 3, b: 1.3 }); F.ring(.044, [0, 0, 0], [0, 0, 1], { c: "#ff5f4a", w: .004, d: 2 });
        for (const [x, y] of [[.018, .060], [-.095, .025], [.055, -.075]]) F.disc(.011, [x, y, .01], [0, 0, 1], { c: "#ffc24a", d: 16, b: 1.6 });
      });
      F.put(add(B, [0, -.205, 0]), { s: .385 }, () => { // a pull-up
        const y = .82, P = pose({ face: [0, 0, 1], hip: [0, .385, 0], lean: 3, nod: 4, la: { to: [-.20, y - .035, .02], hint: [-1, -.5, 0] }, ra: { to: [.20, y - .035, .02], hint: [1, -.5, 0] }, ll: [14, -78, 2, 2, -30], rl: [14, -78, 2, 2, -30] });
        person(F, P, { skin: "#ffc24a", top: "#ff5f4a", legs: "#ffffff", shin: "#ffc24a" }, { dense: 2.4, n: 3500 }); F.line([[-.44, y, .02], [.44, y, .02]], { c: "#ffffff", w: .012, d: 3.4 });
      });
      F.put(add(C, [-.005, -.145, 0]), { s: .345, ry: -.25 }, () => { // skis
        const P = pose({ hip: [-.03, .455, 0], lean: 40, nod: -30, la: [-62, -58, 10, 4], ra: [58, 104, 8, 0], ll: [40, -16, 1, 1, 14], rl: [-30, -46, 1, 1, 6] }), J = person(F, P, { skin: "#ffc24a", top: "#58a6ff", glove: "#ffffff" }, { dense: 2.4, n: 3500 });
        ski(F, add(J.lf, [.03, -.045, 0]), [1, 0, 0], [0, 1, 0], [.36, .40], .036, { c: "#3fd6a4", w: .008 }); ski(F, add(J.rf, [.045, -.042, 0]), [1, -.30, 0], [0, 1, 0], [.36, .36], .036, { c: "#3fd6a4", w: .008 });
        pole(F, fist(J, "r"), [-.30, -1, -.02], .68, { c: "#ffffff", w: .008 }); pole(F, fist(J, "l"), [-1, -.42, .10], .42, { c: "#ffffff", w: .008 });
      });
    },
  },
};
