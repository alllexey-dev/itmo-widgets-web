// Ball and team games of a field, a hall, water and ice
import { TAU, rng, norm, cross, sub, dot, clamp } from "../engine.js"; import { chooser } from "../cloud.js"; import { curve } from "./kit.js"; import { joints } from "./body.js"; import * as pp from "./people.js";
const LIGHT = .055, AMBER = "#ffb638", GOLD = "#ffc24a", CORAL = "#ff5f4a", MINT = "#3fd6a4", BLUE = "#58a6ff", VIOLET = "#c58bff", PINK = "#ff86c3", CREAM = "#ffe7b0", CYAN = "#7ee6ff", GREEN = "#6fe05a", WHITE = "#ffffff";
const span = (n, f) => Array.from({ length: n }, (_, i) => f(i)), at3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], arc = (n, a, b, f) => span(n + 1, (i) => f(a + (b - a) * i / n));

// ---------- helpers ----------
// Many polylines as one part. on: (p) => normal: the lines lie on a body and go out on its far side
function wires(F, L, o = {}) {
  const S = [], w = o.w ?? .002; for (const P of L) for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0)); if (l > 0) S.push([a, b, l]); } const pk = chooser(S.map((s) => s[2]));
  return F.add(pk.sum * LIGHT * (1 + w * 40), (r) => { const [a, b] = S[pk.at(r())], t = r(), j = () => (r() + r() - 1) * w, q = [a[0] + (b[0] - a[0]) * t + j(), a[1] + (b[1] - a[1]) * t + j(), (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t + j()], k = .55 + .45 * r(); return o.on ? { p: q, n: o.on(q), soft: true, b: k } : { p: q, b: k }; }, { ...o, line: true });
}
// Lines drawn on a ball or an egg with half axes R; D: lists of directions from its middle
const axes = (R) => Array.isArray(R) ? R : [R, R, R];
function seams(F, R, at, D, o = {}) { const A = axes(R); return wires(F, D.map((P) => P.map((d) => { d = norm(d); return [0, 1, 2].map((j) => at[j] + d[j] * A[j] * 1.004); })), { ...o, on: (p) => norm([0, 1, 2].map((j) => (p[j] - at[j]) / A[j] / A[j])) }); }
// The part of a ball where test(direction) holds
function paint(F, R, at, test, o = {}) {
  const A = axes(R), r0 = rng(3), m = (A[0] + A[1] + A[2]) / 3, dir = (r) => { const z = r() * 2 - 1, g = r() * TAU, w = Math.sqrt(1 - z * z); return [w * Math.cos(g), z, w * Math.sin(g)]; }; let k = 0; for (let i = 0; i < 400; i++) k += test(dir(r0)) ? 1 : 0;
  return F.add(4 * Math.PI * m * m * k / 400, (r) => { for (let i = 0; i < 60; i++) { const d = dir(r); if (test(d)) return { p: [0, 1, 2].map((j) => at[j] + d[j] * A[j]), n: norm(d.map((v, j) => v / A[j])), b: o.in ?? 1 }; } return null; }, o);
}
// Everything drawn inside f loses its points where hide(place in the figure) holds
function cut(F, hide, f) {
  const i0 = F.parts.length; f(F); for (const P of F.parts.slice(i0)) { const fn = P.fn, go = (v) => [0, 1, 2].map((i) => P.t[i] + P.k * (P.R[i * 3] * v[0] + P.R[i * 3 + 1] * v[1] + P.R[i * 3 + 2] * v[2])), bad = (q) => !q || hide(go(q.p)), r = rng(9); let ok = 0; for (let i = 0; i < 60; i++) ok += bad(fn(r)) ? 0 : 1; P.w *= ok / 60; P.fn = (r) => { for (let i = 0; i < 10; i++) { const q = fn(r); if (!bad(q)) return q; } return null; }; } return F;
}
const behind = ([x, y], R) => (p) => Math.hypot(p[0] - x, p[1] - y) < R;
// Net of nu x nv cells on a surface f(u, v); lu, lv: lengths of its sides
function net(F, f, nu, nv, lu, lv, o = {}) { const w = o.w ?? .0014, a = (nu + 1) * lv, b = (nv + 1) * lu; return F.add((a + b) * LIGHT * (1 + w * 40), (r) => { const k = r() * (a + b) < a, u = k ? Math.floor(r() * (nu + 1)) / nu : r(), v = k ? r() : Math.floor(r() * (nv + 1)) / nv, p = f(u, v), j = () => (r() + r() - 1) * w; return { p: [p[0] + j(), p[1] + j(), p[2] + j()], b: .5 + .5 * r() }; }, { ...o, line: true }); }
const quad = (a, b, c, d) => (u, v) => at3(at3(a, b, u), at3(d, c, u), v);
// Back, top and sides of a goal w x h, its frame stands in the plane z = 0; d, t: depth at the ground and at the bar
function goalNet(F, w, h, d, t, nu, nv, o) { const x = w / 2; net(F, quad([-x, 0, -d], [x, 0, -d], [x, h, -t], [-x, h, -t]), nu, nv, w, h, o); for (const s of [-x, x]) net(F, quad([s, 0, 0], [s, 0, -d], [s, h, -t], [s, h, 0]), Math.max(2, Math.round(nu * d / w)), nv, d, h, o); net(F, quad([-x, h, 0], [x, h, 0], [x, h, -t], [-x, h, -t]), nu, Math.max(1, Math.round(nv * t / h)), w, t, o); }
// Pipe in stripes of two colours
function stripes(F, a, b, R, n, c1, c2, o = {}) { for (let i = 0; i < n; i++) F.tube([at3(a, b, i / n), at3(a, b, (i + 1) / n)], R, { ...o, c: i % 2 ? c2 : c1 }); }

// ---------- balls ----------
const circle = (n, R = 1, h = 0) => arc(48, 0, TAU, (t) => { const c = Math.cos(t) * R, s = Math.sin(t) * R; return n ? [h, c, s] : [c, h, s]; }); // n: axis 0 y, 1 x
// 12 middles of pentagons and the 90 seams of the classic football
const PHI = (1 + Math.sqrt(5)) / 2, ICO = [[0, 1, PHI], [0, 1, -PHI], [0, -1, PHI], [0, -1, -PHI], [1, PHI, 0], [1, -PHI, 0], [-1, PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1]].map(norm);
const PENT = ICO.map((v) => { const u = norm(cross(v, Math.abs(v[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), w = cross(v, u), N = ICO.filter((q) => { const d = dot(q, v); return d > .3 && d < .6; }).map((q) => ({ q, a: Math.atan2(dot(q, w), dot(q, u)) })).sort((a, b) => a.a - b.a).map((q) => norm(plus(v, sub(q.q, v), 1 / 3))); return { v, N, E: N.map((p, i) => { const n = cross(p, N[(i + 1) % 5]); return dot(n, v) > 0 ? n : n.map((x) => -x); }) }; });
const inPent = (d) => PENT.some((p) => dot(d, p.v) > .85 && p.E.every((n) => dot(n, d) > .012));
const bow = (a, b, n = 8) => span(n + 1, (i) => at3(a, b, i / n)), PENTS = PENT.flatMap((p) => p.N.map((a, i) => bow(a, p.N[(i + 1) % 5]))), HEXES = ICO.flatMap((a, i) => ICO.slice(i + 1).filter((b) => { const d = dot(a, b); return d > .3 && d < .6; }).map((b) => bow(at3(a, b, 1 / 3), at3(a, b, 2 / 3))));
function football(F, R, [x, y, z], { c = WHITE, dark = BLUE, turn = {}, d = 1, w = .002, fill = .5 } = {}) { F.put([x, y, z], turn, () => { paint(F, R, [0, 0, 0], (v) => !inPent(v), { c, d: d * .8, in: fill }); paint(F, R * .995, [0, 0, 0], inPent, { c: dark, d: d * 2.4, in: 1 }); seams(F, R, [0, 0, 0], PENTS, { c: dark, w, d: d * 1.3 }); seams(F, R, [0, 0, 0], HEXES, { c, w, d: d * 1.3 }); }); }
const BASKET = [circle(0), circle(1), circle(1, .80, .60), circle(1, .80, -.60)];
const TENNIS = [arc(90, 0, TAU, (t) => [.72 * Math.cos(t) + .28 * Math.cos(3 * t), .72 * Math.sin(t) - .28 * Math.sin(3 * t), 2 * Math.sqrt(.72 * .28) * Math.sin(2 * t)])];
// Volleyball: 6 faces of a cube, 3 strips on each, strips of neighbours are perpendicular
const face = (k, s, t) => { const a = Math.tan(s * Math.PI / 4), b = Math.tan(t * Math.PI / 4), v = [0, 0, 0]; v[k % 3] = k < 3 ? 1 : -1; v[(k + 1) % 3] = a; v[(k + 2) % 3] = b; return v; };
const STRIPS = span(6, (k) => k).flatMap((k) => [-1 / 3, 1 / 3, 1, -1].map((t) => arc(16, -1, 1, (s) => face(k, s, t)))), strip = (d) => { const a = d.map(Math.abs), k = a[0] > a[1] ? a[0] > a[2] ? 0 : 2 : a[1] > a[2] ? 1 : 2; return Math.abs(Math.atan(d[(k + 2) % 3] / a[k])) * 4 / Math.PI; };

// ---------- rackets ----------
// Racket in the plane of the picture, the middle of its head at 0, the handle goes down. a, b: half axes of the head
function racket(F, { a, b, nx, ny, throat = 0, shaft, grip, R = .010, egg = 0, frame, wire, hold }) {
  const rim = (t) => { const s = Math.sin(t), c = Math.cos(t); return [a * c * (1 + egg * s), b * s, 0]; }, half = (y) => { const s = y / b; return a * Math.sqrt(Math.max(0, 1 - s * s)) * (1 + egg * s); }, L = [], low = -b - throat, end = low - shaft;
  F.tube(arc(48, 0, TAU, rim), R, { c: frame, smooth: false, d: 2.2 });
  for (let i = 1; i < nx; i++) { const x = a * (2 * i / nx - 1); let y0 = 0, y1 = 0; while (half(y1 + .002) > Math.abs(x) && y1 < b) y1 += .002; while (half(y0 - .002) > Math.abs(x) && y0 > -b) y0 -= .002; if (y1 > y0) L.push([[x, y0, 0], [x, y1, 0]]); } for (let i = 1; i < ny; i++) { const y = b * (2 * i / ny - 1), h = half(y); L.push([[-h, y, 0], [h, y, 0]]); }
  wires(F, L, { c: wire, w: .0009, b: .5 }); wires(F, [arc(48, 0, TAU, rim)], { c: frame, w: .006, d: 1.8 });
  if (throat) for (const s of [-1, 1]) F.tube([rim(-Math.PI / 2 + s * .62), [s * a * .30, -b - throat * .45, 0], [s * R * .7, low, 0]], R * .9, { c: frame, d: 2.4 });
  F.tube([[0, low, 0], [0, end, 0]], R * (throat ? 1.15 : .72), { c: frame, d: 2.4 }); const g = R * (throat ? 1.9 : 1.7); F.cone([0, end, 0], [0, end - grip, 0], g, g * 1.06, { c: hold, d: 1.3 }); wires(F, [arc(140, 0, 1, (t) => { const q = t * TAU * 8; return [Math.cos(q) * g * 1.06, end - grip * t, Math.sin(q) * g * 1.06]; })], { c: hold, w: .001, on: (p) => norm([p[0], 0, p[2]]) });
}

// ---------- lapta ----------
// Round wooden bat of the length L, the hands are at 0, it goes up
function bat(F, L) { const P = [[0, -.09], [.020, -.088], [.022, -.075], [.014, -.060], [.014, .10], [.026, L * .5], [.036, L * .75], [.038, L * .9], [.030, L * .97], [0, L]]; F.lathe(P, { c: AMBER, d: 2.4 }); wires(F, span(7, (k) => P.slice(3, 9).map(([r, y]) => [Math.cos(k / 7 * TAU) * r, y, Math.sin(k / 7 * TAU) * r])), { c: CREAM, w: .001, on: (p) => norm([p[0], 0, p[2]]) }); }
// Flat wooden bat with rings of a tree
function paddle(F) { const O = curve([[.020, -.46], [.020, -.30], [.022, -.14], [.062, -.075], [.086, .02], [.090, .24], [.088, .425], [.066, .455], [-.066, .455], [-.088, .425], [-.090, .24], [-.086, .02], [-.062, -.075], [-.022, -.14], [-.020, -.30], [-.020, -.46]], 5, true).slice(0, -1).map((p) => [p[0], p[1]]); F.poly(O, .035, { c: AMBER, fill: .5 }); wires(F, [-.060, -.032, .0, .034, .062].map((x, i) => arc(30, 0, 1, (t) => [x * (.35 + .65 * clamp(t * 3)) + .006 * Math.sin(t * 7 + i * 2), -.12 + (.52 - .03 * i) * t, .018])), { c: CREAM, w: .0012, b: .7 }); for (const y of [-.42, -.38, -.34, -.30, -.26, -.22]) F.line([[-.021, y, .019], [.021, y + .02, .019]], { c: CORAL, w: .004, d: 1.6 }); }
function ball9(F, R, at) { F.put(at, { rx: .4, ry: .5, rz: .4 }, () => { paint(F, R, [0, 0, 0], () => true, { c: GOLD, d: 2.4 }); seams(F, R, [0, 0, 0], TENNIS, { c: WHITE, w: .003, d: 2 }); }); }

export default { rules: [
  [/волейбол/i, "volley"], [/баскетбол/i, "basketball"], [/гандбол/i, "handball"], [/водное поло/i, "waterpolo"], [/мини-?\s?футбол|футзал/i, "futsal"], [/футбол/i, "football"], [/регби/i, "rugby"], [/флорбол/i, "floorball"], [/хоккей/i, "hockey"],
  [/мини-?\s?лапта/i, "minilapta"], [/лапта/i, "lapta"], [/фрисби/i, "frisbee"], [/лакросс/i, "lacrosse"], [/бадминтон/i, "badminton"], [/сквош/i, "squash"], [/гольф/i, "golf"], [/^(?!.*настольный).*теннис/i, "tennis"],
], figures: {
  // the ball goes over the net
  volley(F) {
    const B = [.07, .20, .02], R = .225; F.put(B, { rx: .42, ry: -.62, rz: .20 }, () => { paint(F, R, [0, 0, 0], (d) => strip(d) > 1 / 3, { c: AMBER, d: .9 }); paint(F, R, [0, 0, 0], (d) => strip(d) <= 1 / 3, { c: BLUE, d: 1.2 }); seams(F, R, [0, 0, 0], STRIPS, { c: CREAM, w: .002, d: 1.3 }); });
    F.put([0, 0, -.04], { ry: .12 }, () => { net(F, quad([-.47, -.44, 0], [.47, -.44, 0], [.47, -.10, 0], [-.47, -.10, 0]), 17, 6, .94, .34, { c: BLUE, b: .6 }); for (const y of [-.085, -.115]) F.line([[-.47, y, 0], [.47, y, 0]], { c: WHITE, w: .002, d: 1.5 }); net(F, quad([-.47, -.115, 0], [.47, -.115, 0], [.47, -.085, 0], [-.47, -.085, 0]), 90, 1, .94, .03, { c: WHITE, b: .5 }); for (const x of [-.47, .47]) stripes(F, [x, -.44, 0], [x, .16, 0], .007, 12, CORAL, WHITE, { d: 1.6 }); });
    F.flow([[-.46, .02, .16], [-.34, .20, .12], [-.20, .27, .07], [-.10, .27, .04]], { c: AMBER, smooth: true, w: .018, tail: true, speed: .5 });
  },
  // a throw into the hoop
  basketball(F) {
    const B = [-.29, .30, .10], r = .135, R = .17, y = -.05; F.put([.10, 0, 0], { ry: -.72 }, () => {
      F.poly([[-.36, -.02], [.36, -.02], [.36, .42], [-.36, .42]], .02, { z: -.18, c: BLUE, fill: .14 }); wires(F, [[[-.14, .03, -.17], [-.14, .24, -.17], [.14, .24, -.17], [.14, .03, -.17], [-.14, .03, -.17]]], { c: WHITE, w: .003, d: 1.3 });
      const z = .06, ring = (q) => arc(48, 0, TAU, (t) => [q * Math.cos(t), y, z + q * Math.sin(t)]); F.tube(ring(R), .010, { c: CORAL, smooth: false, d: 2 }); wires(F, [ring(R)], { c: CORAL, w: .005, d: 2 }); F.poly([[-.05, y - .01], [.05, y - .01], [.05, y + .05], [-.05, y + .05]], .012, { z: -.165, c: CORAL }); for (const x of [-.03, .03]) F.line([[x, y, z - R], [x, y, -.17]], { c: CORAL, w: .005, d: 1.6 });
      const f = (u, v) => { const k = .56 + .44 * Math.pow(1 - v, 1.7), g = u * TAU; return [Math.cos(g) * R * k, y - .37 * v, z + Math.sin(g) * R * k]; }, L = []; for (const s of [-1, 1]) for (let i = 0; i < 12; i++) L.push(arc(20, 0, 1, (v) => f((i + s * v * 2.5) / 12, v))); wires(F, L, { c: WHITE, w: .002, b: .9 });
    });
    F.put(B, { rx: .30, ry: .42, rz: -.38 }, () => { paint(F, r, [0, 0, 0], () => true, { c: AMBER, d: 1.8 }); seams(F, r, [0, 0, 0], BASKET, { c: CORAL, w: .004, d: 2.2 }); });
    F.flow([[-.47, -.44, .16], [-.46, -.18, .14], [-.40, .08, .12], [-.33, .20, .11]], { c: AMBER, smooth: true, w: .018, tail: true, speed: .5 });
  },
  // a jump shot
  handball(F) { pp.stage(F); const s = .76, at = [.115, -.025, .06];
    const J = pp.person(F, { man: true, m: 1.08, hip: [.010, -.010, 0], neck: [.070, .283, -.015], arch: [.022, 0, .010], face: [-.60, 0, .80], pel: [-.75, 0, .6], hd: [-.08, 1, .04], look: [-1, .05, .55], rh: [.290, .440, -.04], re: [1, -.6, -.3], rp: [.10, 1, 0], lh: [-.250, .300, .13], le: [-.2, -1, .2], lp: [-1, .2, .2], lf: [-.115, -.250, .11], lk: [-1, .6, .35], lt: [-.2, -1, .1], rf: [.215, -.435, -.08], rk: [-.6, 0, .6], rt: [.15, -1, .1], size: s, at }, { n: 8000, hair: AMBER, wear: pp.wearing({ top: BLUE, sleeve: .5, pants: CORAL, leg: .50, shoes: WHITE, sock: 1.55, socks: WHITE }) });
    const B = plus(J.rg, [.012, .070, 0]); football(F, .068, B, { c: GOLD, dark: CORAL, d: 3 });
    F.put([-.25, -.45, -.14], { ry: .80 }, () => { const w = .42, h = .28; for (const [a, b, n] of [[[-w / 2, 0, 0], [-w / 2, h, 0], 7], [[w / 2, 0, 0], [w / 2, h, 0], 7], [[-w / 2, h, 0], [w / 2, h, 0], 11]]) stripes(F, a, b, .012, n, CORAL, WHITE, { d: 3.4 }); goalNet(F, w, h, .16, .06, 11, 7, { b: .22, c: CREAM }); });
    F.line([[-.02, -.462, .06], [.47, -.462, .06]], { c: MINT, w: .003 }); F.flow([[.45, -.44, .05], [.38, -.43, .05], [.31, -.38, .05]], { smooth: true, c: MINT, w: .012, tail: true });
  },
  // a throw out of the water
  waterpolo(F) { pp.stage(F); const s = 1.28, W = -.235, X = -.075, wet = (y) => clamp((y - W + .02) / .07);
    const J = pp.person(F, { man: true, m: 1.14, hip: [.030, -.335, 0], neck: [-.030, -.045, 0], arch: [.012, 0, .008], face: [-.20, 0, 1], hd: [-.10, 1, .05], look: [-.35, 0, 1], rh: [.235, .185, .02], re: [1, -.7, -.3], rp: [.35, .95, .1], lh: [-.265, -.165, .16], le: [-.7, .5, .2], lp: [-.45, -.55, .7], size: s, at: [X, 0, 0] }, { n: 9000, hair: BLUE, low: -.62, tilt: .15, wear: (p, t, k, at) => p === "L" ? null : [CREAM, Math.max(.04, Math.round(wet(at[1]) * 6) / 6)] });
    // the cap: two ear guards and a strap under the chin
    { const h = J.head, u = J.hd, f = J.look, r = cross(u, f); for (const x of [-1, 1]) { const e = plus(plus(plus(h, r, x * .050 * s), u, -.008 * s), f, .004 * s), n = plus(r.map((v) => v * x), f, .5); F.ring(.017 * s, e, n, { c: WHITE, w: .004, d: 2.2 }); F.disc(.013 * s, e, n, { c: WHITE, d: 2, b: 1 }); F.line([plus(e, u, -.016 * s), plus(plus(plus(h, r, x * .026 * s), u, -.056 * s), f, .032 * s)], { c: WHITE, w: .002, d: 1.4 }); } }
    const R = .118, B = plus(plus(J.rg, J.rp, .118 + .010), J.rp, -.010); F.put(B, { rx: .30, ry: .30, rz: -.40 }, () => { paint(F, R, [0, 0, 0], () => true, { c: GOLD, d: 1.8 }); seams(F, R, [0, 0, 0], BASKET, { c: BLUE, w: .005, d: 2.6 }); seams(F, R, [0, 0, 0], [circle(1, .9995, .035), circle(1, .9995, -.035)], { c: BLUE, w: .002, d: 1.2 }); }); pp.solid(F, B, B, R);
    F.put([X + .035, W, 0], { rx: .27 }, () => { for (let i = 0; i < 6; i++) { const Q = .17 + i * .052; F.line(arc(96, 0, TAU, (t) => [.050 * i / 5 + Q * Math.cos(t) * 1.10, .008 * Math.sin(t * (5 + i) + i * 2), Q * .95 * Math.sin(t)]), { c: i % 2 ? CYAN : BLUE, w: .003, b: 1 - i * .11, d: 1.3 }); }
      F.add(.42, (r) => { const g = r() * TAU, Q = .42 * Math.pow(r(), .65); return { p: [.03 + Math.cos(g) * Q * 1.12, .010 * Math.sin(Q * 40 + g * 5), Math.sin(g) * Q * .95], b: .08 + .4 * r() * r() }; }, { c: BLUE }); });
    F.add(.08, (r) => { const g = r() * TAU, h = .03 + .10 * r() * r(), t = .05 + .9 * r(), Q = .15 + .05 * r() + .07 * t; return { p: [X + .02 + Math.cos(g) * Q * 1.2, W + 4 * h * t * (1 - t), Math.sin(g) * Q * .8], b: .3 + .7 * r() }; }, { c: CYAN, s: 1.2 });
  },
  // the ball on the spot, the goal in front
  football(F) {
    const B = [-.05, -.240, .14], R = .225, w = .92, h = .335, y = .10, z = -.12; football(F, R, B, { turn: { rx: .35, ry: .45, rz: .1 }, dark: BLUE, c: WHITE, d: 1.1 });
    for (const [a, b] of [[[-w / 2, y, z], [-w / 2, y + h, z]], [[w / 2, y, z], [w / 2, y + h, z]], [[-w / 2, y + h, z], [w / 2, y + h, z]]]) F.tube([a, b], .009, { c: WHITE, d: 2 });
    F.put([0, y, z], {}, () => goalNet(F, w, h, .2, .07, 26, 9, { c: CREAM, b: .32 }));
    cut(F, behind(B, R * 1.02), () => { const f = (u, v) => [u * (.46 + .10 * v), y - .30 * v, z + .24 * v]; wires(F, [[f(-1.02, 0), f(1.02, 0)], [f(-.62, 0), f(-.62, .62), f(.62, .62), f(.62, 0)]], { c: MINT, w: .003, d: 1.4 }); });
    F.flow([[.14, -.12, .14], [.32, .02, .08], [.42, .20, -.02], [.36, .36, -.16]], { c: AMBER, smooth: true, w: .018, tail: true, speed: .6, d: 1.6 });
  },
  // the court of a hall and the ball in its middle
  futsal(F) {
    const B = [0, .10, .02], R = .15; F.put([0, -.16, 0], { rx: .64, ry: .12 }, () => {
      const X = .385, Z = .31, k = X / 20, P = 7 * k, g = 1.5 * k, L = [[[-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z], [-X, 0, -Z]], [[0, 0, -Z], [0, 0, Z]], arc(48, 0, TAU, (t) => [4.4 * k * Math.cos(t), 0, 4.4 * k * Math.sin(t)])];
      for (const s of [-1, 1]) L.push([...arc(14, 0, TAU / 4, (t) => [s * (X - P * Math.sin(t)), 0, -g - P * Math.cos(t)]), ...arc(14, TAU / 4, 0, (t) => [s * (X - P * Math.sin(t)), 0, g + P * Math.cos(t)])]);
      cut(F, behind(B, R), () => { wires(F, L, { c: CYAN, w: .003, d: 1.8 }); wires(F, span(17, (i) => { const z = Z * (i / 8 - 1); return [[-X, -.002, z], [X, -.002, z]]; }), { c: AMBER, w: .001, b: .22 }); });
      for (const s of [-1, 1]) F.put([s * X, 0, 0], { ry: -s * Math.PI / 2 }, () => { const w = .21, h = .16; for (const [a, b, n] of [[[-w / 2, 0, 0], [-w / 2, h, 0], 5], [[w / 2, 0, 0], [w / 2, h, 0], 5], [[-w / 2, h, 0], [w / 2, h, 0], 7]]) stripes(F, a, b, .009, n, CORAL, WHITE, { d: 4 }); goalNet(F, w, h, .07, .03, 7, 5, { c: CREAM, b: .22 }); });
    });
    football(F, R, B, { turn: { rx: .3, ry: .5 }, c: WHITE, dark: CORAL, d: 1.8 });
    F.flow([[.13, .22, .04], [.24, .27, .03], [.34, .15, .02], [.375, -.04, 0]], { c: AMBER, smooth: true, w: .014, tail: true, d: 1.5 });
  },
  // the oval ball between the posts
  rugby(F) {
    for (const x of [-.27, .27]) { F.tube([[x, -.46, -.08], [x, .47, -.08]], .012, { c: MINT, d: 1.8 }); F.cone([x, -.45, -.08], [x, -.27, -.08], .030, .030, { c: CORAL, d: 1.4 }); } F.tube([[-.27, -.16, -.08], [.27, -.16, -.08]], .012, { c: MINT, d: 1.8 });
    F.put([.02, .13, .06], { rz: .62, ry: .04 }, () => { const A = [.235, .142, .142]; paint(F, A, [0, 0, 0], (d) => Math.abs(d[0]) < .80, { c: AMBER, d: 1.4 }); paint(F, A, [0, 0, 0], (d) => Math.abs(d[0]) >= .80, { c: WHITE, d: 2 }); seams(F, A, [0, 0, 0], [0, 1, 2, 3].map((k) => arc(40, 0, Math.PI, (t) => { const g = k * TAU / 4 + .5; return [Math.cos(t), Math.sin(t) * Math.sin(g), Math.sin(t) * Math.cos(g)]; })).concat([-.80, .80].map((x) => circle(1, .6, x))), { c: CREAM, w: .0025, d: 1.8 }); });
    F.flow([[-.47, -.42, .22], [-.34, -.16, .18], [-.19, .00, .12]], { c: AMBER, smooth: true, w: .024, tail: true, speed: .5 });
  },
  // a blade with holes and a ball with holes
  floorball(F) {
    F.put([.02, -.27, 0], { rz: .08 }, () => {
      const O = curve([[.10, .12], [.03, .012], [-.05, -.052], [-.20, -.06], [-.36, -.035], [-.455, .03], [-.45, .085], [-.37, .088], [-.20, .066], [-.06, .078], [.015, .125], [.06, .165]], 6, true).slice(0, -1).map((p) => [p[0], p[1]]), H = []; for (let i = 0; i < 6; i++) { const x = -.385 + i * .064, h = i ? .042 : .030, y = .022 - .016 * Math.sin(i / 5 * Math.PI) + (i ? 0 : .012); H.push(arc(14, 0, TAU, (t) => { const c = Math.cos(t), q = Math.sin(t); return [x + .020 * Math.sign(c) * Math.sqrt(Math.abs(c)) + .2 * h * q, y + h * Math.sign(q) * Math.sqrt(Math.abs(q))]; }).slice(0, -1)); }
      F.poly(O, .02, { holes: H, c: CORAL, fill: .7 }); F.cone([.08, .13, 0], [.235, .435, 0], .014, .014, { c: WHITE, d: 1.8 }); F.cone([.235, .435, 0], [.385, .73, 0], .018, .018, { c: BLUE, d: 1.8 }); wires(F, [arc(200, 0, 1, (t) => { const q = t * TAU * 11, c = Math.cos(q) * .019, z = Math.sin(q) * .019; return [.235 + .15 * t + c * .89, .435 + .295 * t - c * .45, z]; })], { c: CYAN, w: .001, d: 1.4 }); });
    F.put([-.27, -.02, .05], { rx: .3, ry: .4 }, () => { const N = span(26, (i) => { const y = 1 - 2 * (i + .5) / 26, g = i * 2.399963, w = Math.sqrt(1 - y * y); return [w * Math.cos(g), y, w * Math.sin(g)]; }), R = .145; paint(F, R, [0, 0, 0], (d) => N.every((n) => dot(n, d) < .978), { c: GOLD, d: 1.8 }); seams(F, R, [0, 0, 0], N.map((n) => { const u = norm(cross(n, [.3, 1, .2])), v = cross(n, u); return arc(14, 0, TAU, (t) => plus(plus(n.map((x) => x * .978), u, .21 * Math.cos(t)), v, .21 * Math.sin(t))); }), { c: GOLD, w: .0015, d: 1.5 }); });
    F.flow([[-.12, .06, .05], [-.02, .20, .03], [.02, .40, 0]].reverse(), { c: GOLD, smooth: true, w: .016, tail: true });
  },
  // the puck, the blade and the face-off circle
  hockey(F) {
    F.put([0, -.22, 0], { rx: .42 }, () => { const c = (x, z, R) => arc(64, 0, TAU, (t) => [x + R * Math.cos(t), 0, z + R * Math.sin(t)]); wires(F, [c(0, 0, .43)], { c: CORAL, w: .005, d: 1.6 }); F.disc(.43, [0, -.004, 0], [0, 1, 0], { c: BLUE, b: .30, d: .7 });
      wires(F, [arc(20, 0, 1, (t) => [-.05 + .38 * t, 0, -.32 + .22 * t * t]), arc(20, 0, 1, (t) => [-.10 + .42 * t, 0, .30 - .22 * t * t]), arc(20, 0, 1, (t) => [-.24 + .36 * t, 0, .20 + .10 * t * t])], { c: CYAN, w: .0015, b: .8 }); });
    F.put([.04, -.25, .06], { ry: -.25 }, () => { const O = curve([[.09, .10], [.05, .02], [.0, -.022], [-.14, -.030], [-.28, -.008], [-.315, .038], [-.285, .082], [-.13, .064], [-.01, .066], [.04, .10]], 6, true).slice(0, -1).map((p) => [p[0], p[1]]); F.poly(O, .02, { c: CREAM, fill: .35 }); for (let i = 0; i < 6; i++) { const x = -.27 + i * .042; F.poly([[x, -.014 - .012 * Math.min(1, i / 2)], [x + .020, -.016 - .012 * Math.min(1, i / 2)], [x + .026, .072], [x + .006, .076]], .024, { c: BLUE, fill: .9 }); } F.poly([[.042, .07], [.084, .055], [.40, .700], [.358, .716]], .022, { c: AMBER, fill: .6 }); F.poly([[.300, .585], [.342, .570], [.408, .705], [.364, .722]], .026, { c: BLUE, fill: .8 }); });
    F.flow([[.12, -.37, .20], [-.02, -.37, .20], [-.13, -.35, .18]], { c: WHITE, w: .012, tail: true, smooth: true });
    const q = [-.22, -.33, .16]; F.lathe([[0, -.026], [.090, -.026], [.090, .026], [0, .026]], { at: q, c: WHITE, d: 1.6 }); for (const y of [-.026, .026]) F.ring(.090, [q[0], q[1] + y, q[2]], [0, 1, 0], { c: WHITE, d: 1.4 });
  },
  // a dive after the disc
  frisbee(F) { F.put([.01, 0, 0], { s: .95 }, () => { pp.stage(F); const s = .78, at = [-.110, -.040, 0], ry = -.18;
    const J = pp.person(F, { hip: [0, -.010, 0], neck: [.270, .105, 0], arch: [.012, -.034, 0], face: [.35, -.80, .50], pel: [.1, -1, .4], hd: [.70, .80, .10], look: [1, .25, .25], lh: [.555, .270, .05], le: [0, -1, .4], lp: [1, .30, 0], rh: [.440, -.090, -.10], re: [.2, -1, -.2], rp: [.8, -.6, 0], lf: [-.480, .060, .06], lk: [0, -1, .5], lt: [-1, .30, 0], rf: [-.415, -.190, -.03], rk: [.2, -1, .2], rt: [-1, -.10, 0], size: s, at, ry }, { n: 8000, hair: AMBER, low: -.1, wear: pp.wearing({ top: VIOLET, sleeve: .5, pants: BLUE, leg: .55, shoes: WHITE, sock: 1.45, socks: WHITE }) }); pp.pony(F, J, AMBER, [[-.05, .05, 0], [-.11, .06, 0], [-.16, .02, 0]], .020);
    const R = .098, D = plus(J.lg, [.105, .024, .01]); F.put(D, { rz: -.10, rx: .30 }, () => { F.lathe([[R * .90, -.022], [R, -.017], [R, -.004], [R * .93, .007], [R * .75, .014], [R * .4, .018], [0, .019]], { c: AMBER, d: 2.4 }); for (const [q, y] of [[1, -.017], [.985, -.001], [.80, .012]]) F.ring(R * q, [0, y, 0], [0, 1, 0], { c: AMBER, d: 1.8, over: true }); });
    for (const [y, k] of [[0, 1], [.035, .8]]) F.flow([[-.46, .27 + y, 0], [-.22, .40 + y * .8, 0], [.06, .42 + y * .6, 0], [D[0] - .07 * k, D[1] + .075 + y * .8, 0]], { c: GOLD, smooth: true, w: .009, tail: true, speed: .6, b: k });
    // the grass
    const G = [], q = rng(4), y = -.450; for (let i = 0; i < 90; i++) { const x = -.46 + (i + q()) / 90 * .92, z = -.05 + q() * .10, h = .030 + .045 * q() ** 2, b = .030 * (q() - .4); G.push([[x, y, z], [x + b * .3, y + h * .6, z], [x + b, y + h, z]]); } wires(F, G, { c: MINT, w: .0016, d: 1.3 }); F.line([[-.47, y, 0], [.47, y, 0]], { c: MINT, w: .003 });
  }); },
  // two sticks with nets and the ball
  lacrosse(F) {
    const H = .36, W = curve([[.020, 0], [.050, .035], [.062, .11], [.082, .20], [.105, .27], [.098, .325], [.055, .355], [0, H]], 8), half = (y) => { for (let i = 1; i < W.length; i++) if (W[i][1] >= y) { const a = W[i - 1], b = W[i]; return a[0] + (b[0] - a[0]) * clamp((y - a[1]) / (b[1] - a[1] || 1)); } return 0; }, rim = [...W.map((p) => [p[0], p[1], 0]), ...W.map((p) => [-p[0], p[1], 0]).reverse()];
    const bag = (x, y) => { const w = half(y), q = x / (w || 1); return Math.abs(q) > 1 || y < .015 || y > H ? null : [x, y, -.11 * (1 - q * q) * Math.pow(Math.sin(Math.PI * clamp(y / H)), .8)]; }, N = []; for (const s of [-1, 1]) for (let i = -12; i < 26; i++) { let P = []; for (let t = 0; t <= 60; t++) { const y = t / 60 * H, p = bag((i * .030 - y * .62) * s, y); if (p) P.push(p); else { if (P.length > 1) N.push(P); P = []; } } if (P.length > 1) N.push(P); }
    const stick = (frame) => { F.tube(rim, .011, { c: frame, smooth: false, d: 2.2 }); F.line(rim.map((p) => [p[0], p[1], -.03]), { c: frame, w: .002, b: .7 }); wires(F, N, { c: WHITE, w: .0014, b: .8 }); F.cone([0, 0, 0], [0, -.64, 0], .013, .013, { c: CREAM, d: 1.6 }); F.cone([0, .01, 0], [0, -.05, 0], .018, .018, { c: frame, d: 2 }); F.cone([0, -.62, 0], [0, -.68, 0], .018, .018, { c: frame, d: 2 }); };
    F.put([.155, .125, .03], { rz: -.62 }, () => stick(VIOLET)); F.put([-.155, .125, -.05], { rz: .62 }, () => stick(MINT)); F.ball(.062, [-.02, .34, 0], { c: GOLD, d: 3 }); F.flow([[.27, .36, 0], [.20, .44, 0], [.11, .45, 0], [.04, .39, 0]], { c: GOLD, smooth: true, w: .012, tail: true, speed: .4 });
  },
  // racket and a ball with its seam
  tennis(F) {
    const B = [-.26, .20, .10], R = .135; cut(F, behind(B, R), () => F.put([.09, .11, 0], { rz: -.55 }, () => racket(F, { a: .205, b: .265, nx: 16, ny: 19, throat: .15, shaft: .03, grip: .20, R: .013, frame: CORAL, wire: CREAM, hold: WHITE })));
    F.put(B, { rx: .4, ry: .5, rz: .4 }, () => { paint(F, R, [0, 0, 0], () => true, { c: GREEN, d: 1.2 }); paint(F, R, [0, 0, 0], () => true, { c: GOLD, d: 1.2 }); seams(F, R, [0, 0, 0], TENNIS, { c: WHITE, w: .004, d: 2 }); });
    F.flow([[-.46, -.36, .16], [-.43, -.14, .14], [-.34, .08, .12]], { c: GREEN, smooth: true, w: .018, tail: true });
  },
  // the shuttlecock falls on the racket
  badminton(F) { F.put([-.06, 0, 0], { s: .98 }, () => {
    F.put([-.20, -.05, -.04], { rz: .72 }, () => racket(F, { a: .158, b: .200, nx: 15, ny: 18, shaft: .22, grip: .20, R: .011, frame: BLUE, wire: CYAN, hold: PINK }));
    F.put([.19, .20, .06], { rz: -.80, rx: .22, s: 1.16 }, () => { // the cork looks down
      const c = .062, h = .27, y0 = -.10, n = 16, on = (p) => norm([p[0], -.2, p[2]]), V = [], S = []; const at = (g, t, off = 0) => { const R = c * .80 + (.150 - c * .80) * Math.pow(t, .9), a = g + off / Math.max(R, .02); return [Math.cos(a) * R, y0 + t * h, Math.sin(a) * R]; };
      F.lathe([[0, y0 - .105], [c * .45, y0 - .098], [c * .80, y0 - .078], [c, y0 - .045], [c, y0]], { c: CORAL, d: 2.4 }); F.tube(arc(32, 0, TAU, (t) => [Math.cos(t) * c, y0 - .010, Math.sin(t) * c]), .006, { c: WHITE, smooth: false, d: 2 });
      for (let i = 0; i < n; i++) { const g = i / n * TAU; S.push(arc(6, 0, .97, (t) => at(g, t))); V.push([...arc(9, .42, 1, (t) => at(g, t, -.026 * Math.sin(Math.min(1, (t - .42) / .22) * TAU / 4))), at(g, 1.03, 0), ...arc(9, 1, .42, (t) => at(g, t, .026 * Math.sin(Math.min(1, (t - .42) / .22) * TAU / 4)))]); }
      for (const q of [{ on, d: 1 }, { d: .8, b: .45 }]) { wires(F, S, { c: WHITE, w: .0015, ...q }); wires(F, V, { c: WHITE, w: .0012, ...q }); } wires(F, [.18, .34].map((t) => arc(48, 0, TAU, (g) => at(g, t))), { c: GOLD, w: .002, d: 1.4 });
      F.add(.09, (r) => { const g = Math.floor(r() * n) / n * TAU, t = .45 + .55 * r(), p = at(g, t, (r() * 2 - 1) * .022); return { p, b: .22 }; }, { c: WHITE });
    });
    for (const [x, y] of [[0, 0], [.055, -.055], [-.055, .055]]) F.flow([[.47 + x, .46 + y, .05], [.36 + x, .37 + y, .05]], { c: WHITE, w: .004, speed: .3, b: .7 });
  }); },
  // from the tee to the flag
  golf(F) { F.put([-.05, 0, 0], { s: 1 }, () => {
    const B = [-.24, -.13, .12], R = .155, G = [.21, -.25, -.06];
    F.put(B, { rx: .4, rz: .3 }, () => { paint(F, R, [0, 0, 0], () => true, { c: WHITE, d: 1 }); const n = 190; F.add(.16, (r) => { const i = Math.floor(r() * n), y = 1 - 2 * (i + .5) / n, g = i * 2.399963, w = Math.sqrt(1 - y * y), v = [w * Math.cos(g), y, w * Math.sin(g)], u = norm(cross(v, [.3, 1, .2])), q = cross(v, u), a = r() * TAU, d = norm(plus(plus(v, u, .062 * Math.cos(a)), q, .062 * Math.sin(a))); return { p: d.map((x) => x * R * 1.003), n: d, soft: true, b: .75 }; }, { c: CYAN }); });
    F.lathe([[0, -.185], [.010, -.150], [.012, -.045], [.022, -.020], [.052, 0]], { at: [B[0], B[1] - R + .012 - .003, B[2]], c: CORAL, d: 2.2 }); F.ring(.052, [B[0], B[1] - R + .010, B[2]], [0, 1, 0], { c: CORAL, d: 1.6 });
    F.put(G, { rx: .34 }, () => { const f = (k) => arc(72, 0, TAU, (t) => [k * .27 * Math.cos(t) * (1 + .10 * Math.sin(2 * t + .6)), 0, k * .24 * Math.sin(t) * (1 + .12 * Math.cos(3 * t))]); wires(F, [f(1)], { c: MINT, w: .004, d: 1.6 }); F.add(.26, (r) => { const t = r() * TAU, k = Math.sqrt(r()); return { p: [k * .27 * Math.cos(t) * (1 + .10 * Math.sin(2 * t + .6)), 0, k * .24 * Math.sin(t) * (1 + .12 * Math.cos(3 * t))], b: .12 + .35 * r() }; }, { c: GREEN }); F.ring(.032, [0, .002, 0], [0, 1, 0], { c: WHITE, w: .005, d: 2 }); });
    F.tube([[G[0], G[1], G[2]], [G[0], .45, G[2]]], .006, { c: WHITE, d: 2.4 }); const fl = (u, v) => [G[0] + .008 + u * .22, .44 - v * .15 * (1 - .75 * u) - .03 * u, G[2] + .028 * Math.sin(u * 5.5) * u]; F.sheet(fl, .030, { c: CORAL, flat: true, b: .7, d: 2.5 }); wires(F, [[...arc(16, 0, 1, (u) => fl(u, 0)), ...arc(16, 1, 0, (u) => fl(u, 1)), fl(0, 0)]], { c: CORAL, w: .003, d: 2 });
    F.flow([[-.20, .04, .12], [-.12, .28, .06], [.02, .36, 0], [.13, .16, -.04], [.195, -.22, -.06]], { c: AMBER, smooth: true, w: .012, tail: true, speed: .6, d: 1.3 });
  }); },
  // the room, its red lines and the way of the ball
  squash(F) {
    const m = (t) => (.255 + .185 * t / 9.75) / 3.2, at = (x, t, h) => [x * m(t), .02 - .37 * t / 9.75 + h * m(t), -.26 + .52 * t / 9.75], fl = (x, t) => at(x, t, 0), H = 4.57, hs = (t) => H + (2.13 - H) * t / 9.75, Q = [.235, -.125, .27], qa = .115, qb = .150, tilt = -.42;
    const racketIs = (p) => { const x = p[0] - Q[0], y = p[1] - Q[1], c = Math.cos(tilt), s = Math.sin(tilt), a = (x * c + y * s) / qa, b = (y * c - x * s) / qb; return a * a + b * b < 1; };
    F.sheet((u, v) => at(-3.2 + 6.4 * u, 0, H * v), .51 * .36, { c: BLUE, flat: true, b: .30 }); for (const x of [-3.2, 3.2]) F.sheet((u, v) => at(x, 9.75 * u, hs(u * 9.75) * v), .62 * .32, { c: BLUE, flat: true, b: .13 }); F.sheet((u, v) => fl(-3.2 + 6.4 * u, 9.75 * v), .70 * .62, { c: AMBER, flat: true, b: .20 });
    cut(F, racketIs, () => {
      const sides = [-3.2, 3.2]; wires(F, [[fl(-3.2, 0), fl(3.2, 0)], ...sides.flatMap((x) => [[fl(x, 0), fl(x, 9.75)], [at(x, 0, 0), at(x, 0, H)], [at(x, 9.75, 0), at(x, 9.75, 2.13)]])], { c: CYAN, w: .002, d: 1.3 });
      wires(F, [[at(-3.2, 9.75, 2.13), at(-3.2, 0, H), at(3.2, 0, H), at(3.2, 9.75, 2.13)], ...[1.78, .43].map((h) => [at(-3.2, 0, h), at(3.2, 0, h)]), [fl(-3.2, 5.49), fl(3.2, 5.49)], [fl(0, 5.49), fl(0, 9.75)], ...[-1, 1].map((k) => [fl(1.6 * k, 5.49), fl(1.6 * k, 7.09), fl(3.2 * k, 7.09)])], { c: CORAL, w: .004, d: 1.8 });
    });
    const a = [Q[0] - .03, Q[1] + .06, Q[2]], b = at(-.9, 0, 3), c = fl(-1.7, 4), d = at(-2.45, 8.0, 1.75), hop = (p, q, h) => arc(12, 0, 1, (t) => plus(at3(p, q, t), [0, 4 * h * t * (1 - t), 0])); for (const L of [[a, b], hop(b, c, .02), hop(c, d, .05)]) F.flow(L, { c: GOLD, w: .007, speed: .6, d: 2 }); F.ring(.028, [b[0], b[1], b[2] + .003], [0, 0, 1], { c: GOLD, d: 2.4 }); F.ring(.028, c, [0, 1, 0], { c: GOLD, d: 2 }); F.ball(.036, d, { c: GOLD, d: 5 });
    F.put(Q, { rz: tilt }, () => racket(F, { a: qa, b: qb, nx: 13, ny: 17, throat: .10, shaft: .01, grip: .11, R: .008, frame: MINT, wire: WHITE, hold: MINT }));
  },
  // a wide flat bat meets the ball that was thrown up
  lapta(F) { pp.stage(F); const s = .84;
    const J = pp.person(F, { man: true, m: 1.06, hip: [.020, -.050, 0], neck: [-.020, .240, .020], arch: [.016, 0, .004], face: [-.55, 0, .85], pel: [-.30, 0, .95], hd: [-.15, 1, .02], look: [-1, .12, .45], lg: [-.300, .150, .13], le: [.2, -1, .2], lp: [-.85, .15, .1], fist: "l", rh: [.330, .150, -.10], re: [.2, -1, -.3], rp: [1, -.05, .1], lf: [-.235, -.468, .06], lk: [-.8, .3, .7], lt: [-1, 0, .5], rf: [.215, -.462, -.05], rk: [.3, .2, 1], rt: [.25, 0, 1], size: s, at: [.175, -.460 + .5 * s, 0] }, { n: 8000, hair: AMBER, wear: pp.wearing({ top: MINT, sleeve: .55, pants: BLUE, leg: 1.72, shoes: WHITE }) });
    const k = .60, a = 1.02, g = -.36; F.put(plus(J.lg, [-Math.sin(a) * -g * k, Math.cos(a) * -g * k, .015]), { rz: a, ry: 0, s: k }, () => { pp.solid(F, [0, -.05, 0], [0, .38, 0], .085, .085, .1); paddle(F); });
    const B = [-.085, .400, .04]; ball9(F, .066, B); F.spark(.10, [-.345, .235, .06], 14, { c: WHITE, b: .9, over: true });
    F.flow([[-.345, .25, .05], [-.30, .36, .05], [-.22, .425, .04], [-.155, .425, .04]], { c: GOLD, smooth: true, w: .012, tail: true, speed: .6 }); F.flow(arc(22, -.25, 1.55, (t) => [-.045 - .405 * Math.sin(t), -.03 - .33 * Math.cos(t), .10]), { c: AMBER, w: .012, tail: true, speed: .6, b: .9 });
    F.line([[-.47, -.464, .10], [.47, -.464, .10]], { c: CREAM, w: .003 });
  },
  // a flat wooden bat meets the small ball
  minilapta(F) {
    F.put([.03, -.05, 0], { rz: -.72 }, () => paddle(F)); ball9(F, .100, [-.015, .295, .05]); F.spark(.15, [.060, .215, .05], 18, { c: WHITE, b: .9 });
    F.flow([[-.12, .30, .05], [-.28, .28, .05], [-.40, .18, .05], [-.47, .02, .05]], { c: GOLD, smooth: true, w: .020, speed: .6 });
  },
} };
