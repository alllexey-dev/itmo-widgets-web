// Mountains, travel, animals and aim
import { TAU, rng, norm, cross, sub, dot, clamp, smooth } from "../engine.js";
import { chooser } from "../cloud.js";
import { curve } from "./kit.js";
import { joints } from "./body.js"; import * as pp from "./people.js";

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, (a[2] || 0) + (b[2] || 0) * k];
const mid = (a, b, t = .5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0));

// ---------- a smooth skin over chains of balls: animals and people ----------
// chains: [{ p: [[x, y, z, r, w], ...], tag }], r is the radius in the plane of the picture, w the half width along z.
// Neighbours melt into each other over k. paint(tag, x, y, z) => colour or [colour, brightness].
const skins = new Map();
export function skin(F, key, chains, { n = 8000, k = .03, dense = 1, paint = () => F.col, ...o } = {}) {
  let S = skins.get(key);
  if (!S) {
    const C = [], r = rng(5);
    for (const ch of chains) for (let i = 0; i + 1 < ch.p.length; i++) {
      const [x, y, z, a, wa = a] = ch.p[i], [X, Y, Z, b, wb = b] = ch.p[i + 1], dx = X - x, dy = Y - y, dz = Z - z, l2 = Math.max(1e-9, dx * dx + dy * dy + dz * dz), l = Math.sqrt(l2), m = Math.max(a, b);
      C.push({ x, y, z, dx, dy, dz, l2, a, da: b - a, s: a / wa, ds: b / wb - a / wa, tag: ch.tag, k: ch.k ?? k, area: Math.PI * ((a + b) * l + a * a * 2 + b * b * 2), c: [x + dx / 2, y + dy / 2, z + dz / 2], R: l / 2 + Math.max(m, wa, wb) });
    }
    for (const c of C) c.near = C.filter((q) => dist(c.c, q.c) < c.R + q.R + k);
    const far = (N, x, y, z) => { let d = 1e9; for (const c of N) { const px = x - c.x, py = y - c.y, pz = z - c.z, h = clamp((px * c.dx + py * c.dy + pz * c.dz) / c.l2), ex = px - c.dx * h, ey = py - c.dy * h, ez = (pz - c.dz * h) * (c.s + c.ds * h), e = Math.sqrt(ex * ex + ey * ey + ez * ez) - c.a - c.da * h, q = Math.max(c.k - Math.abs(d - e), 0) / c.k; d = Math.min(d, e) - q * q * c.k * .25; } return d; };
    const pick = chooser(C.map((c) => c.area)), P = new Float32Array(n * 6), T = [], h = 1e-3; let m = 0, tries = 0;
    while (m < n && tries++ < n * 5) {
      const e4 = (tries * .7548776662) % 1, c = C[pick.at(e4)], N = c.near, i4 = c.i = (c.i || 0) + 1, t = (i4 * .8191725134) % 1, u = ((i4 * .6710436067) % 1) * 2 - 1, g = ((i4 * .5497004779) % 1) * TAU, w = Math.sqrt(1 - u * u), R = c.a + c.da * t; let x = c.x + c.dx * t + w * Math.cos(g) * R, y = c.y + c.dy * t + u * R, z = c.z + c.dz * t + w * Math.sin(g) * R / (c.s + c.ds * t), d = far(N, x, y, z), a = 0, b = 0, e = 0;
      if (d < -c.k * .8) continue;
      for (let j = 0; j < 2; j++) { const q0 = far(N, x + h, y - h, z - h), q1 = far(N, x - h, y - h, z + h), q2 = far(N, x - h, y + h, z - h), q3 = far(N, x + h, y + h, z + h); a = (q0 - q1 - q2 + q3) / 4 / h; b = (-q0 - q1 + q2 + q3) / 4 / h; e = (-q0 + q1 - q2 + q3) / 4 / h; const l = d / Math.max(.2, a * a + b * b + e * e); x -= a * l; y -= b * l; z -= e * l; d = far(N, x, y, z); }
      if (Math.abs(d) > .1 * c.a) continue;
      const l = Math.hypot(a, b, e) || 1, i = m++ * 6; P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = a / l; P[i + 4] = b / l; P[i + 5] = e / l; T.push(c.tag);
    }
    const G = new Map(); for (let i = 0; i < m; i++) { const q = [paint(T[i], P[i * 6], P[i * 6 + 1], P[i * 6 + 2])].flat(), id = q.join(); if (!G.has(id)) G.set(id, { c: q[0], b: q[1] ?? 1, d: q[2] ?? 1, I: [] }); G.get(id).I.push(i * 6); }
    skins.set(key, S = { P, m, G: [...G.values()], area: pick.sum * m / tries });
  }
  // points go where they are seen: many on the outline (the figure sways by 20 degrees), few in the middle, none on the back
  const { P, m, area } = S, q = 1.4 * Math.sqrt(area / m), R = F.T[0], share = (i) => { const z = R[6] * P[i + 3] + R[7] * P[i + 4] + R[8] * P[i + 5]; return z < -.5 ? 0 : 1 - .82 * smooth(.36, .85, Math.abs(z)); };
  for (const g of S.G) { const pk = chooser(g.I.map(share)); F.add(area * 1.9 * dense * g.d * pk.sum / m, (r) => { const i = g.I[pk.at(r())], nx = P[i + 3], ny = P[i + 4], nz = P[i + 5], v = [(r() + r() - 1) * q, (r() + r() - 1) * q, (r() + r() - 1) * q], s = v[0] * nx + v[1] * ny + v[2] * nz; return { p: [P[i] + v[0] - nx * s, P[i + 1] + v[1] - ny * s, P[i + 2] + v[2] - nz * s], n: [nx, ny, nz] }; }, { ...o, c: g.c, b: g.b * (o.b ?? 1) }); }
}

// A dressed person: the pose of body.js, colours by parts: { skin, top, arms, legs, shoes, hat }. Returns the joints with size and shift applied.
function man(F, key, pose, dress = {}, o = {}) {
  const J = joints(pose); J.side = norm(cross(J.up, J.fw)); // (joints() keeps the toes of the right foot in rt)
  const C = [], c = (tag, a, b, x, y) => C.push({ tag, k: C.length < 2 ? .045 : C.length < 6 ? .060 : .022, p: [[...a, x], [...b, y]] }), waist = add(J.hip, J.up, .11), chest = add(add(J.neck, J.up, -.085), J.fw, .008), u = norm(sub(J.head, J.neck));
  c("legs", J.lj, J.rj, .055, .055); c("legs", add(J.hip, J.up, .02), add(J.hip, J.up, .05), .062, .062); c("top", add(J.hip, J.up, .05), waist, .063, .060); c("top", waist, chest, .060, .070); c("top", add(chest, J.side, -.045), add(chest, J.side, .045), .062, .062); c("top", add(J.ls, J.side, .025), add(J.rs, J.side, -.025), .040, .040); c("skin", add(J.neck, J.up, -.02), add(J.neck, J.up, .05), .030, .026); c("head", add(J.head, u, -.018), add(J.head, u, .018), .048, .053);
  for (const s of ["l", "r"]) { const S = J[s + "s"], E = J[s + "e"], H = J[s + "h"], D = norm(sub(H, E)), A = J[s + "j"], K = J[s + "k"], L = J[s + "f"], back = norm(add(sub(K, L), J[s + "t"], -1.1)), q = add(mid(K, L, .32), back, .006);
    c("arms", S, E, .034, .025); c("fore", E, mid(E, H, .35), .025, .026); c("fore", mid(E, H, .35), H, .026, .017); c("hands", add(H, D, .012), add(H, D, .052), .020, .014);
    c("legs", A, K, .054, .038); c("shins", K, q, .037, .040); c("shins", q, L, .040, .021); c("shoes", add(L, back, .012), add(add(L, J[s + "t"], .075), norm(sub(L, K)), .022), .021, .017); }
  const s = pose.size || 1, at = pose.at || [0, 0, 0], base = dress.skin || F.col, hue = { skin: base, head: dress.hat || base, hands: dress.gloves || base, top: dress.top || base, arms: dress.arms || dress.top || base, fore: dress.fore || dress.arms || dress.top || base, legs: dress.legs || base, shins: dress.shins || dress.legs || base, shoes: dress.shoes || dress.shins || dress.legs || base };
  const top = add(J.head, u, .012); F.put(at, { s }, () => skin(F, key, C, { n: 8000, k: .05, paint: (t, x, y, z) => { const c = t === "head" ? (dress.hat && dot(sub([x, y, z], top), u) > 0 ? dress.hat : base) : hue[t]; return o.hide && (t === "legs" || t === "shins" || t === "shoes") && o.hide(z) ? [c, .12, .4] : c; }, ...o }));
  const out = {}; for (const i in J) out[i] = ["up", "fw", "side", "lt", "rt"].includes(i) ? J[i] : add(at, J[i], s); return out;
}

// ---------- the horse, metres, looks to the right, the middle of the belly is the origin ----------
function horse(F) {
  const legF = (z, dx, dy) => ({ tag: z > 0 ? "leg" : "far", p: [[.50, -.10, z * .8, .17, .10], [.44, -.24, z, .115, .085], [.62 + dx * .5, -.27 + dy * .5, z, .080, .065], [.86 + dx, -.27 + dy, z, .058, .052], [.88 + dx, -.31 + dy, z, .056, .050], [.77 + dx, -.45 + dy, z, .036, .032], [.70 + dx, -.54 + dy, z, .036, .032], [.67 + dx, -.57 + dy, z, .046, .040], [.58 + dx, -.56 + dy, z, .033, .032]] }), hoofF = (z, dx, dy) => ({ tag: z > 0 ? "hoof" : "farhoof", p: [[.57 + dx, -.56 + dy, z, .040, .040], [.50 + dx, -.52 + dy, z, .056, .052]] });
  const legH = (z, dx, dy) => ({ tag: z > 0 ? "leg" : "far", p: [[-.64, .02, z * .7, .24, .15], [-.68, -.18, z, .205, .13], [-.72 + dx * .4, -.34 + dy * .4, z, .150, .10], [-.90 + dx * .7, -.45 + dy * .7, z, .098, .07], [-1.14 + dx, -.545 + dy, z, .058, .042], [-1.20 + dx, -.585 + dy, z, .062, .045], [-1.29 + dx, -.72 + dy, z, .040, .034], [-1.43 + dx, -.92 + dy, z, .037, .032], [-1.455 + dx, -.96 + dy, z, .049, .042], [-1.55 + dx, -1.02 + dy, z, .034, .032]] }), hock = (z, dx, dy) => ({ tag: z > 0 ? "leg" : "far", p: [[-1.10 + dx, -.47 + dy, z, .022, .02], [-1.235 + dx, -.535 + dy, z, .036, .03]] }), hoofH = (z, dx, dy) => ({ tag: z > 0 ? "hoof" : "farhoof", p: [[-1.555 + dx, -1.025 + dy, z, .042, .042], [-1.64 + dx, -1.07 + dy, z, .060, .054]] });
  const chains = [
    { tag: "body", p: [[-.80, .02, 0, .19, .17], [-.66, .07, 0, .255, .24], [-.40, .06, 0, .27, .25], [-.08, .01, 0, .30, .29], [.26, -.01, 0, .335, .27], [.50, .02, 0, .29, .22], [.62, -.02, 0, .22, .18]] },
    { tag: "body", p: [[.16, .23, 0, .10, .08], [.38, .27, 0, .10, .07], [.60, .32, 0, .11, .07]] }, // withers
    { tag: "body", p: [[.58, .10, 0, .245, .15], [.78, .30, 0, .185, .10], [.98, .48, 0, .140, .078], [1.13, .61, 0, .115, .070], [1.20, .66, 0, .095, .065]] }, // neck
    { tag: "body", p: [[1.24, .57, 0, .118, .085], [1.33, .47, 0, .098, .075], [1.45, .335, 0, .070, .058], [1.55, .225, 0, .058, .050], [1.60, .165, 0, .060, .052]] }, // head
    { tag: "body", p: [[1.20, .52, 0, .095, .06], [1.30, .38, 0, .055, .045], [1.44, .23, 0, .035, .035], [1.545, .13, 0, .036, .036]] }, // lower jaw
    ...[-1, 1].map((s) => ({ tag: "body", p: [[1.20, .73, s * .055, .040, .022], [1.175, .84, s * .070, .040, .020], [1.20, .965, s * .075, .008, .008]] })),
    legF(.13, 0, 0), hoofF(.13, 0, 0), legF(-.13, .05, .09), hoofF(-.13, .05, .09), legH(.14, 0, 0), hock(.14, 0, 0), hoofH(.14, 0, 0), legH(-.14, .13, -.07), hock(-.14, .13, -.07), hoofH(-.14, .13, -.07),
  ];
  skin(F, "horse", chains, { n: 9000, k: .05, dense: 1.25, paint: (t) => ({ body: ["#ffb638", 1], leg: ["#ffb638", 1], far: ["#ffb638", .5], hoof: ["#ffe7b0", 1, 1.5], farhoof: ["#ffe7b0", .5] })[t] });
  // mane and tail: strands of hair
  const r = F.r; F.c("#ffe7b0"); for (let i = 0; i < 30; i++) { const t = i / 29, a = add(mid([.56, .37], [1.16, .755], t), [-.02 * Math.sin(t * 3), .035 * Math.sin(t * 3.1)]), l = .17 + .10 * r(), z = (r() - .5) * .05, h = .05 * r(); F.line([[a[0], a[1], z], [a[0] - l * .45, a[1] + .05 + h, z * 2], [a[0] - l, a[1] + .03 + h * .3, z * 3]], { smooth: true, w: .006, b: .6, d: .6 }); }
  F.line([[1.23, .76, 0], [1.31, .68, .02], [1.36, .55, .02]], { smooth: true, w: .010, b: .7 });
  for (let i = 0; i < 26; i++) { const a = r() - .5, z = (r() - .5) * .18, l = .7 + .55 * r(); F.line([[-.93, .13, z * .2], [-1.06, .22 + a * .06, z * .5], [-1.06 - l * .34, .16 + a * .24, z], [-1.06 - l * .60, -.04 + a * .40, z * 1.3], [-1.06 - l * .74, -.26 + a * .46 - .1 * r(), z * 1.2]], { smooth: true, w: .006, b: .55, d: .6 }); }
  // eye and bridle
  F.ball(.017, [1.325, .53, .086], { c: "#ffffff", d: 5 }); const B = { c: "#58a6ff", w: .006, smooth: true };
  F.line([[1.475, .395, .02], [1.45, .31, .068], [1.41, .21, .03]], B); F.line([[1.20, .77, .05], [1.24, .60, .095], [1.45, .31, .068]], B); F.line([[1.52, .20, .055], [1.15, .40, .16], [.80, .62, .13]], { ...B, c: "#ffffff" });
}

// ---------- the dog, its trunk is about 1 long, looks to the right ----------
function dog(F) {
  const legF = (z, dx, dy) => ({ tag: z > 0 ? "leg" : "far", p: [[.36, -.02, z * .8, .125, .07], [.40, -.15, z, .085, .055], [.52 + dx * .5, -.185 + dy * .5, z, .056, .045], [.71 + dx, -.165 + dy, z, .036, .034], [.75 + dx, -.155 + dy, z, .038, .034], [.86 + dx, -.115 + dy, z, .030, .030]] }), pawF = (z, dx, dy) => ({ tag: z > 0 ? "paw" : "farpaw", p: [[.86 + dx, -.115 + dy, z, .034, .034], [.94 + dx, -.115 + dy, z, .038, .040], [.99 + dx, -.135 + dy, z, .024, .034]] });
  const legH = (z, dx, dy) => ({ tag: z > 0 ? "leg" : "far", p: [[-.46, .02, z * .7, .150, .09], [-.52, -.10, z, .118, .07], [-.60 + dx * .4, -.19 + dy * .4, z, .078, .055], [-.80 + dx * .8, -.225 + dy * .8, z, .040, .034], [-.90 + dx, -.235 + dy, z, .036, .030], [-1.06 + dx, -.345 + dy, z, .028, .028]] }), pawH = (z, dx, dy) => ({ tag: z > 0 ? "paw" : "farpaw", p: [[-1.06 + dx, -.345 + dy, z, .031, .031], [-1.12 + dx, -.40 + dy, z, .036, .038], [-1.155 + dx, -.445 + dy, z, .022, .03]] });
  const chains = [
    { tag: "body", p: [[-.50, .07, 0, .135, .12], [-.34, .085, 0, .140, .12], [-.12, .055, 0, .160, .14], [.10, .015, 0, .195, .155], [.28, .015, 0, .200, .150], [.40, .05, 0, .160, .13]] },
    { tag: "ruff", p: [[.38, .08, 0, .165, .13], [.52, .19, 0, .140, .11], [.64, .31, 0, .108, .09]] },
    { tag: "head", p: [[.70, .40, 0, .100, .088], [.77, .415, 0, .098, .085], [.86, .385, 0, .066, .055], [.96, .352, 0, .050, .042], [1.045, .330, 0, .041, .038]] },
    { tag: "nose", p: [[1.075, .345, 0, .021, .02], [1.088, .343, 0, .021, .02]] },
    { tag: "jaw", p: [[.80, .345, 0, .05, .045], [.90, .275, 0, .030, .03], [.985, .240, 0, .022, .024]] },
    ...[-1, 1].map((s) => ({ tag: "ear", p: [[.69, .475, s * .055, .046, .022], [.635, .555, s * .075, .042, .018], [.575, .575, s * .085, .012, .010]] })),
    { tag: "tail", p: [[-.60, .12, 0, .045, .04], [-.76, .20, 0, .060, .05], [-.94, .255, 0, .074, .055], [-1.08, .270, 0, .058, .045]] }, { tag: "tip", p: [[-1.09, .270, 0, .055, .045], [-1.21, .255, 0, .020, .018]] },
    legF(.085, 0, 0), pawF(.085, 0, 0), legF(-.085, -.05, -.10), pawF(-.085, -.05, -.10), legH(.085, 0, 0), pawH(.085, 0, 0), legH(-.085, .10, -.08), pawH(-.085, .10, -.08),
  ], A = "#ffb638", W = "#ffffff";
  skin(F, "dog", chains, { n: 9000, k: .035, dense: 1.2, paint: (t, x, y) => ({ body: y < -.06 && x > .1 ? W : A, ruff: x - y * .6 > .33 ? W : A, head: x > .86 ? W : A, nose: ["#58a6ff", 1, 6], jaw: W, ear: A, tail: A, tip: [W, 1, 1.3], leg: A, paw: [W, 1, 1.5], far: [A, .5], farpaw: [W, .5] })[t] });
  F.ball(.013, [.852, .432, .055], { c: "#ffffff", d: 5 }); F.line([[.90, .295, .01], [.97, .262, .015], [1.02, .205, .01], [1.015, .175, .01]], { c: "#ff5f4a", smooth: true, w: .011, d: 1.4 });
  F.line([[.50, .33, 0], [.575, .28, .098], [.64, .19, .06], [.655, .165, 0]], { c: "#ff5f4a", smooth: true, w: .008, d: 1.6 });
}

// A fence for a jump, its bars go along z: heights of the bars, half of its width, colours of the stripes, height of the posts
function fence(F, { ys, half, cols, n = 7, w = .008, base, top, post = "#ffe7b0" }) {
  for (const y of ys) for (let i = 0; i < n; i++) F.line([[0, y, -half + 2 * half * (i + .04) / n], [0, y, -half + 2 * half * (i + .96) / n]], { w, c: cols[i % cols.length], d: 1.9 });
  for (const s of [-1, 1]) { const z = s * (half + .012); F.line([[0, base, z], [0, top, z]], { c: post, w: .005, d: 1.6 }); F.line([[-.07, base, z], [.07, base, z]], { c: post, w: .004 }); }
}

// ---------- a walker with two poles, looks to the right, feet at -0.47 * size ----------
function walker(F, key, s, at) {
  pp.stage(F).put(at, { s }, () => { const lg = [-.205, -.035, .150], rg = [.275, .065, -.130];
    pp.person(F, { man: true, hip: [0, -.012, 0], neck: [.045, .298, 0], arch: [.006, 0, 0], face: [1, 0, .22], hd: [.12, 1, 0], look: [1, 0, .30], lg, rg, le: [-.7, -.3, .3], re: [-.3, -1, -.2], lp: [-.45, -1, 0], rp: [1, .05, 0], fist: true, lf: [.225, -.462, .045], rf: [-.255, -.428, -.045], lk: [1, .3, .15], rk: [1, .2, -.1], lt: [1, .28, .05], rt: [.72, -.69, 0] }, { hair: "#ffb638", n: 8000, wear: pp.wearing({ top: "#ff5f4a", sleeve: 1.85, pants: "#58a6ff", leg: 1.80, shoes: "#ffffff" }) });
    for (const [h, x] of [[lg, -.455], [rg, .075]]) { const tip = [x, -.492, h[2]], d = norm(sub(tip, h)); F.line([add(h, d, -.055), tip], { c: "#ffffff", w: .005, d: 2.6 }); F.line([add(h, d, -.055), add(h, d, .045)], { c: "#ffffff", w: .009, d: 2.6 }); F.ring(.016, add(tip, d, -.045), d, { c: "#ffb638", w: .004, d: 2.4 }); } });
}

export default { rules: [
  [/северная ходьба.*маршрут/i, "nordicroute"], [/северная ходьба/i, "nordic"], [/спортивный туризм/i, "hiking"], [/скалолаз/i, "climbing"], [/альпинизм/i, "alpinism"], [/ориентирован/i, "orienteering"],
  [/конный спорт/i, "horse"], [/кинолог/i, "dog"], [/парашют/i, "parachute"], [/практическая стрельба/i, "practical"], [/пулевая стрельба/i, "bullet"], [/стендовая стрельба/i, "skeet"], [/стрельба из лука/i, "archery"],
], figures: {
  // ---------- mountains and travel ----------
  // a climber on a wall of coloured holds, seen from behind, the rope goes to the anchor at the top
  climbing(F) {
    const s = .80, at = [-.01, -.015, .02], P = { size: s, at, hip: [.045, -.07, .10], neck: [-.01, .222, .055], face: [0, 0, -1], rh: [-.25, .50, -.06], lh: [.27, .27, -.06], re: [-1, -.3, .3], le: [.9, -1, .3], rf: [-.17, -.50, -.05], lf: [.25, -.32, -.05], rk: [-1, 0, -.6], lk: [1, .4, .1], lt: [.5, .1, -1], rt: [-.4, .1, -1] };
    const J = man(F, "climber", P, { skin: "#ffe7b0", top: "#ff5f4a", fore: "#ffe7b0", arms: "#ffe7b0", legs: "#ffb638", shoes: "#ff5f4a", hat: "#ffffff" }, { dense: 1.7 });
    // the wall leans to us, its panels are joined by thin seams
    const z = -.085, w = (x, y, k = 0) => [x, y, z + y * .16 + k]; F.c("#58a6ff"); F.line([w(-.47, -.47), w(.47, -.47), w(.47, .47), w(-.47, .47)], { close: true, w: .003 }); for (const [a, b] of [[w(-.47, -.10), w(.47, -.20)], [w(-.47, .24), w(.47, .14)], [w(-.22, -.47), w(-.30, .47)], [w(.31, -.47), w(.22, .47)]]) F.line([a, b], { b: .32, w: .002 });
    F.sheet((u, v) => w(u * .94 - .47, v * .94 - .47, -.004), .22, { flat: true, b: .22 });
    const hold = (p, a, b, rz, c) => F.put(p, { rz }, () => skin(F, "hold" + a + b + c, [{ p: [[-a * .5, 0, 0, b, b * .8], [a * .1, b * .2, 0, b * 1.15, b], [a * .6, -b * .1, 0, b * .7, b * .7]] }], { n: 900, k: .01, dense: 3.4, paint: () => c })), H = ["#c58bff", "#3fd6a4", "#58a6ff", "#ff86c3"];
    hold([J.rh[0] - .025, J.rh[1] + .036, z + .075], .06, .024, .35, H[1]); hold([J.lh[0] + .028, J.lh[1] + .030, z + .055], .06, .024, -.3, H[1]); hold([J.rf[0] - .02, J.rf[1] - .042, z - .02], .06, .022, .1, H[1]); hold([J.lf[0] + .03, J.lf[1] - .042, z + .01], .06, .022, -.1, H[1]);
    [[-.38, .10, 0], [-.38, -.18, 3], [-.30, -.33, 1], [.33, .40, 3], [.10, .38, 1], [.39, .02, 0], [.39, -.36, 3], [.22, -.42, 1], [-.40, .40, 3], [-.23, .02, 1]].forEach(([x, y, c], i) => hold(w(x, y, .02), i % 2 ? .04 : .06, i % 3 ? .020 : .026, i * 1.3, H[c]));
    // the rope hangs from the harness through the quickdraws, chalk on the back
    const q = [[.075, -.29], [.03, -.44]].map(([x, y]) => w(x, y, .035)); F.line([add(J.hip, [.0, -.03, .02]), [.065, -.19, .06], [.082, -.25, .0], q[0], [.045, -.345, -.02], [.015, -.40, -.02], q[1], [.045, -.485, .02]], { smooth: true, c: "#7ee6ff", w: .005, d: 1.7 }); q.forEach((p) => { F.ring(.014, p, [0, 0, 1], { c: "#ffffff", w: .003, d: 2 }); F.line([p, add(p, [0, .045, -.02])], { c: "#ffffff", w: .003, d: 1.5 }); });
    const B = add(J.hip, J.up, .035); F.line([-1, -.6, 0, .6, 1].map((k) => add(add(B, J.side, k * .058), J.fw, -.055 * Math.sqrt(1 - k * k * .9))), { smooth: true, c: "#7ee6ff", w: .005, d: 2 }); F.cone(add(B, J.fw, -.070), add(add(B, J.fw, -.070), J.up, -.055), .020, .024, { c: "#ffffff", d: 2 });
  },
  // three climbers on one rope go up the ridge of a snowy peak
  alpinism(F) {
    const S = [.12, .165, 0], L = [S, [.02, .075, .02], [-.06, .035, .03], [-.21, -.11, .05], [-.29, -.14, .06], [-.48, -.32, .08]], R = [S, [.20, .08, -.01], [.25, .06, 0], [.34, -.08, .02], [.39, -.11, .02], [.48, -.22, .04]], C = [S, [.09, .03, .10], [.13, -.09, .16], [.05, -.21, .22], [.09, -.32, .28], [.0, -.46, .33]], D = [L[3], [-.16, -.23, .16], [-.23, -.34, .24], [-.20, -.46, .28]], E = [R[3], [.31, -.20, .15], [.37, -.32, .22], [.33, -.46, .26]], BL = [-.48, -.46, .15], BR = [.48, -.46, .15];
    const snow = (x, y) => y > -.10 + .05 * Math.sin(x * 23) + .03 * Math.sin(x * 57 + 1), at = (a, b, c, r) => { const u = Math.sqrt(r()), v = r(); return [0, 1, 2].map((j) => a[j] * (1 - u) + (b[j] * (1 - v) + c[j] * v) * u); };
    const tri = (a, b, c, k) => { const A = Math.hypot(...cross(sub(b, a), sub(c, a))) / 2; for (const up of [true, false]) { let hit = 0; for (let i = 0; i < 60; i++) { const p = at(a, b, c, F.r); if (snow(p[0], p[1]) === up) hit++; } if (hit) F.add(A * 1.5 * hit / 60 * (.3 + k), (r) => { for (let i = 0; i < 20; i++) { const p = at(a, b, c, r); if (snow(p[0], p[1]) === up) return { p, b: k * (.35 + .65 * r()) * clamp((p[1] + .47) * 6, .15, 1) }; } return null; }, { c: up ? "#ffffff" : "#58a6ff" }); } };
    const l = .2, r = .75; [[S, L[1], C[1]], [L[1], L[2], C[1]], [L[2], C[2], C[1]], [L[2], L[3], C[2]], [L[3], D[1], C[2]], [D[1], C[3], C[2]], [D[1], D[2], C[3]], [D[2], C[4], C[3]], [D[2], D[3], C[4]], [D[3], C[5], C[4]]].forEach((t) => tri(...t, l)); [[S, C[1], R[1]], [C[1], R[2], R[1]], [C[1], C[2], R[2]], [C[2], R[3], R[2]], [C[2], E[1], R[3]], [C[2], C[3], E[1]], [C[3], E[2], E[1]], [C[3], C[4], E[2]], [C[4], E[3], E[2]], [C[4], C[5], E[3]]].forEach((t) => tri(...t, r)); [[L[3], L[4], D[1]], [L[4], D[2], D[1]], [L[4], L[5], D[2]], [L[5], BL, D[2]], [BL, D[3], D[2]]].forEach((t) => tri(...t, r * .6)); [[R[3], E[1], R[4]], [E[1], E[2], R[4]], [R[4], E[2], R[5]], [E[2], BR, R[5]], [E[2], E[3], BR]].forEach((t) => tri(...t, l));
    F.c("#ffffff").line(L, { w: .003, d: 1.5 }).line(R, { w: .003, d: 1.3 }).line(C.slice(0, 3), { w: .003 }); F.c("#58a6ff").line(C.slice(2), { w: .003 }).line(D, { w: .003 }).line(E, { w: .003 });
    // wind takes the snow off the ridge
    for (const [t, h, l] of [[.25, .035, 1], [.75, .03, 1.1], [1.3, .02, .9]]) { const p = t < 1 ? mid(R[0], R[1], t) : mid(R[1], R[2], t - 1); F.flow([p, add(p, [.08 * l, h, -.03]), add(p, [.20 * l, h * 1.4, -.07])], { c: "#ffffff", smooth: true, w: .013, speed: .10, b: .42, d: .22, s: .9 }); }
    // the rope team: the first stands on the top with the ice axe up
    const s = .27, who = [[S, "a", "#ff5f4a"], [mid(L[2], L[3], .36), "b", "#ffb638"], [mid(L[4], L[5], .72), "c", "#3fd6a4"]].map(([p, k, c], i) => { const J = man(F, "rope" + k, { size: s, at: add(p, i ? [.19 * s, .505 * s, .01] : [-.012, .505 * s, .01]), face: i ? [1, 0, .45] : [.7, 0, .8], hip: [-.02, .0, 0], neck: i ? [.10, .275, .04] : [.0, .30, .02], lh: i ? [.30, .20, .15] : [-.20, .03, .10], rh: i ? [.24, .05, -.04] : [.17, .55, 0], le: i ? [0, -1, .2] : [-1, 0, -.3], re: i ? [0, -1, -.2] : [1, .2, 0], lf: i ? [-.19, -.48, .06] : [-.11, -.49, .04], rf: i ? [.15, -.20, -.02] : [.10, -.48, -.02], lt: [1, i ? .5 : 0, .3], rt: [1, i ? .3 : 0, .3] }, { skin: "#ffe7b0", top: c, legs: c, hat: "#ffffff" }, { n: 2600, dense: 2.6 }), b = add(add(J.neck, J.fw, -.036), J.up, -.030); skin(F, "sack" + k, [{ p: [[...b, .022], [...add(b, J.up, -.045), .026]] }], { n: 700, dense: 2.6, paint: () => "#c58bff" }); return J; });
    who.forEach((J, i) => { const h = i ? J.lh : J.rh, a = add(h, i ? [-.035, -.055, 0] : [-.012, -.045, 0]), b = add(h, i ? [.025, .045, 0] : [.022, .060, 0]), d = norm(sub(b, a)), n = [d[1], -d[0], 0]; F.line([a, b], { c: "#ffffff", w: .003, d: 2.2 }); F.line([add(add(b, n, -.030), d, -.004), b, add(add(b, n, .040), d, -.018)], { c: "#ffffff", w: .004, d: 2.4 }); if (i) { const p = add(who[i - 1].hip, [-.012, .012, .015]), q = add(J.hip, [.012, .012, .015]); F.line([p, add(mid(p, q), [.012, -.030, .02]), q], { smooth: true, c: "#ff86c3", w: .002, d: 1.7 }); } });
  },
  // the orange and white flag of a control point over a map with a course
  orienteering(F) {
    const a = .25, h = .43, y0 = -.03, V = [0, 1, 2].map((i) => { const g = i * TAU / 3 + 1.74; return [Math.cos(g) * a, Math.sin(g) * a]; }); // x, z of the edges
    V.forEach((p, i) => { const q = V[(i + 1) % 3], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], front = m[1] > -.02, rev = p[0] > q[0], [e, f] = rev ? [q, p] : [p, q], at = (u, v) => [e[0] + (f[0] - e[0]) * u, y0 + h * v, e[1] + (f[1] - e[1]) * u], k = front ? 1 : .14, o = { c: "#ffe7b0", w: .003, b: k, d: front ? 1.2 : .5 }; F.line([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], { close: true, ...o }); F.line([at(0, 0), at(1, 1)], { ...o, w: .002 });
      for (const white of [true, false]) F.add(h * h * (front ? .55 : .12), (r) => { let u = r(), v = r(); if (v > u !== white) [u, v] = [v, u]; return { p: at(u, v), b: .35 + .65 * r() }; }, { c: white ? "#ffffff" : "#ff7a1f", b: k * (white ? .7 : 1) }); F.line([at(0, 1), [0, .47, 0]], { c: "#ffe7b0", w: .002, b: front ? .7 : .3 }); F.line([at(1, 1), [0, .47, 0]], { c: "#ffe7b0", w: .002, b: front ? .7 : .3 }); });
    F.ring(.014, [0, .48, 0], [0, 0, 1], { c: "#ffe7b0", d: 2 });
    // the map lies below: contours, a course of circles, a compass
    const M = (u, v) => [u * (.38 + .06 * v), -.18 - .28 * v, -.28 + .52 * v], loop = (cu, cv, R, q, c, o) => { let P = []; const done = () => { if (P.length > 2) F.line(P, { c, w: .002, ...o }); P = []; }; for (let i = 0; i <= 60; i++) { const g = i / 60 * TAU, k = R * (1 + .16 * Math.sin(2 * g + q) + .10 * Math.sin(3 * g + q * 2)), u = cu + Math.cos(g) * k, v = cv + Math.sin(g) * k * .75; if (Math.abs(u) > .97 || v < .02 || v > .98) done(); else P.push(M(u, v)); } done(); };
    F.line([M(-1, 0), M(1, 0), M(1, 1), M(-1, 1)], { close: true, c: "#ffe7b0", w: .003, d: 1.3 }); for (let i = 1; i <= 5; i++) loop(-.42, .55, i * .115, .7 + i * .12, "#3fd6a4", { b: .7 }); for (let i = 1; i <= 3; i++) loop(.62, .24, i * .10, 2.2 + i * .1, "#3fd6a4", { b: .7 });
    const K = [[-.78, .80], [-.42, .28], [.06, .74], [.34, .22]], o = { c: "#ff86c3", w: .004, d: 1.7 }, near = (p, q, r) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * r / l, p[1] + (q[1] - p[1]) * r / l]; }; K.forEach((p, i) => { if (!i) F.line([M(p[0] - .07, p[1] + .07), M(p[0] + .09, p[1] + .05), M(p[0] + .01, p[1] - .10)], { close: true, ...o }); else { const c = []; for (let j = 0; j < 30; j++) c.push(M(p[0] + Math.cos(j / 30 * TAU) * .080, p[1] + Math.sin(j / 30 * TAU) * .085)); F.line(c, { close: true, ...o }); } if (i) { const s = near(K[i - 1], p, .10), e = near(p, K[i - 1], .10); F.line([M(...s), M(...e)], { ...o, w: .003, b: .6 }); F.flow([M(...s), M(...e)], { c: "#ffffff", w: .005, speed: .2, d: .5 }); } });
    const n = norm(cross(sub(M(1, 0), M(0, 0)), sub(M(0, 0), M(0, 1)))), c = add(M(.66, .73), n, .014), e = norm(sub(M(1, 0), M(0, 0))), f = cross(n, e), nd = (g, k) => add(add(c, e, Math.cos(g) * k), f, Math.sin(g) * k), g = 2.2; F.ring(.115, c, n, { c: "#ffffff", w: .005, d: 1.6 }); for (let i = 0; i < 12; i++) F.line([nd(i * TAU / 12, .092), nd(i * TAU / 12, .108)], { c: "#ffffff", w: .002 }); for (const [q, col, d] of [[g, "#ff5f4a", 1], [g + Math.PI, "#ffffff", .5]]) F.add(.0045 * d, (r) => { const t = r(), k = (r() - .5) * 2 * .019 * (1 - t); return { p: add(nd(q, t * .084), nd(q + Math.PI / 2, 1).map((v, j) => v - c[j]), k), b: .7 + .3 * r() }; }, { c: col, d: 2.2 });
  },
  // a tent with a light inside, a fire and a backpack
  hiking(F) { F.put([.04, 0, 0], { s: .95 }, () => {
    // far mountains
    F.line([[-.48, .10, -.32], [-.33, .27, -.32], [-.27, .21, -.32], [-.08, .43, -.32], [.04, .28, -.32], [.11, .33, -.32], [.24, .17, -.32], [.35, .26, -.32], [.49, .10, -.32]], { c: "#58a6ff", w: .003, d: 1.2 }); F.line([[-.135, .365, -.32], [-.10, .34, -.32], [-.07, .365, -.32], [-.035, .335, -.32], [-.010, .347, -.32]], { c: "#58a6ff", w: .002, b: .7 });
    F.put([-.235, -.42, -.04], { ry: .70 }, () => {
      const w = .235, h = .52, d = .23, A = [0, h, d], B = [0, h, -d], a = [-w, 0, d], b = [w, 0, d], e = [-w, 0, -d], quad = (p, q, r, s) => (u, v) => mid(mid(p, q, u), mid(s, r, u), v); F.c("#ffb638"); F.line([a, A, b], { w: .005, d: 1.7 }); F.line([A, B, e, a], { w: .005, d: 1.6 });
      F.sheet(quad(a, e, B, A), .30, { flat: true, b: .45 }); for (let i = 1; i < 4; i++) F.line([mid(a, e, i / 4), mid(A, B, i / 4)], { w: .002, b: .5 });
      // open flaps, light inside
      for (const k of [-1, 1]) { const p = [k * w * .40, 0, d + .04]; F.sheet((u, v) => mid(mid([k * w, 0, d], p, u), A, v), .07, { flat: true, b: .7, c: "#ff5f4a" }); F.line([[k * w, 0, d], p, A], { c: "#ff5f4a", w: .004, d: 1.4 }); }
      F.add(.06, (r) => { const v = 1 - Math.sqrt(1 - r()), x = (r() - .5) * 2 * w * .40 * (1 - v); return { p: [x, v * h, d * .9], b: .25 + .7 * r() * (1 - v) }; }, { c: "#ffe7b0" });
    });
    // the backpack
    F.put([.350, -.215, .06], { ry: -.45, rz: -.04, s: .96 }, () => { const c = "#3fd6a4"; skin(F, "pack", [{ p: [[-.035, -.13, 0, .070, .065], [-.035, .09, 0, .066, .06]] }, { p: [[.035, -.13, 0, .070, .065], [.035, .09, 0, .066, .06]] }, { p: [[-.045, .165, .01, .042, .065], [.045, .165, .01, .042, .065]] }], { n: 4000, k: .02, dense: 1.8, paint: () => c }); skin(F, "pocket", [{ p: [[-.035, -.12, .07, .040, .035], [.035, -.12, .07, .040, .035]] }, { p: [[-.035, -.07, .07, .040, .035], [.035, -.07, .07, .040, .035]] }], { n: 1500, k: .03, dense: 1.8, paint: () => c }); skin(F, "roll", [{ p: [[-.12, .245, 0, .038], [.12, .245, 0, .038]] }], { n: 1500, k: .01, dense: 2.2, paint: () => "#c58bff" }); for (const s of [-1, 1]) F.line([[s * .055, .288, .0], [s * .055, .240, .042], [s * .055, .15, .082], [s * .055, .04, .072]], { smooth: true, c: "#ffe7b0", w: .004, d: 1.5 }); });
    // the fire
    const y = -.43, x = .16, z = .17, r = F.r; for (const g of [.42, -.42]) { const u = [Math.cos(g) * .085, Math.sin(g) * .035, 0]; for (const k of [-1, 1]) F.line([[x - u[0], y - u[1] + k * .009, z], [x + u[0], y + u[1] + k * .009, z]], { c: "#ffe7b0", w: .003, d: 1.3 }); }
    const tongue = (x0, w, h, lean, c, n) => { for (let i = 0; i < n; i++) { const s = (i + .5) / n * 2 - 1, e = r() * .3 + .7; F.flow([[x0 + s * w * .55, y + .03, z + (r() - .5) * .04], [x0 + s * w, y + .03 + h * .28, z + (r() - .5) * .05], [x0 + s * w * .55 + lean * .5, y + .03 + h * .62 * e, z], [x0 + lean, y + .03 + h * e, z]], { smooth: true, c, w: .003, speed: .10, d: .75 }); } };
    tongue(x, .062, .27, .012, "#ff5f4a", 9); tongue(x - .010, .040, .19, -.010, "#ffb638", 7); tongue(x + .006, .020, .11, .004, "#ffe7b0", 4);
    F.flow([[x, y + .27, z], [x + .015, y + .54, z - .03]], { w: .045, speed: .06, c: "#ffb638", d: .10, s: 1.5 });
  }); },
  // a walk with two poles
  nordic(F) { F.put([-.055, 0, 0], { s: 1 }, () => {
    F.put([.03, .015, 0], { ry: -.34 }, () => { walker(F, "walker", .98, [.0, .0, 0]);
      for (const [z, l] of [[-.18, .48], [0, .45], [.18, .39]]) F.flow([[l, -.480, z], [-l, -.480, z]], { c: "#3fd6a4", w: .004, speed: .4, b: .8 }); });
  }); },
  // the same walk along a marked trail
  nordicroute(F) {
    // the trail lies on a slope that rises to the back
    const Y = (z) => -.385 + (.20 - z) * 1.40, T = curve([[-.46, .30], [-.18, .30], [.16, .27], [.36, .16], [.38, .02], [.26, -.09], [.20, -.20], [.29, -.31], [.43, -.40]].map(([x, z]) => [x, Y(z * .64), z * .64]), 12), W = (i) => .050 - .030 * i / T.length, side = (k) => T.map((p, i) => { const q = T[Math.min(T.length - 1, i + 1)], o = T[Math.max(0, i - 1)], l = Math.hypot(q[0] - o[0], q[2] - o[2]), z = p[2] + k * W(i) * (q[0] - o[0]) / l; return [p[0] - k * W(i) * (q[2] - o[2]) / l, Y(z), z]; });
    F.line(side(1), { c: "#3fd6a4", w: .003, d: 1.4 }); F.line(side(-1), { c: "#3fd6a4", w: .003, d: 1.4 }); for (let i = 2; i < T.length - 4; i += 6) F.flow([T[i], T[i + 1], T[i + 2], T[i + 3]], { c: "#ffb638", w: .004, d: 1.8, speed: .08 });
    const pin = (p, s, c) => { const h = .135 * s, R = .052 * s, P = [], H = []; for (let i = 0; i <= 26; i++) { const g = -.52 + i / 26 * (Math.PI + 1.04); P.push([p[0] + Math.cos(g) * R, p[1] + h + Math.sin(g) * R]); } P.push([p[0], p[1]]); for (let i = 0; i < 18; i++) H.push([p[0] + Math.cos(i / 18 * TAU) * R * .42, p[1] + h + Math.sin(i / 18 * TAU) * R * .42]); F.poly(P, .02 * s, { z: p[2], holes: [H], c, d: 1.3, fill: .5 }); F.ring(.03 * s, p, [0, 1, .5], { c, b: .6 }); };
    pin(T[40], 1.7, "#ff5f4a"); pin(T[68], 1.3, "#ffc24a"); pin(T[91], 1.05, "#ff5f4a");
    F.put([-.150, -.045, .16], { ry: -.30 }, () => walker(F, "walker", .67, [0, 0, 0]));
  },
  // ---------- the sky ----------
  parachute(F) {
    F.put([0, -.02, 0], { rx: .30 }, () => {
      const n = 9, W = .74, R = .60, zf = .15, zb = -.15, yc = -.20, up = (c) => .062 * Math.pow(c, .5) * (1 - c) * 2.4, wing = (a, c, s, k = 0) => { const q = R + s * up(c) + (s > 0 ? up(c) : 0) * .2 + k; return [Math.sin(a) * q, yc + Math.cos(a) * q, zf + (zb - zf) * c - (s > 0 && c < .04 ? .02 : 0)]; }, A = (i) => (i / n * 2 - 1) * W, col = ["#ff5f4a", "#ffffff", "#ff5f4a", "#ffb638", "#ffb638", "#ffb638", "#ff5f4a", "#ffffff", "#ff5f4a"];
      for (let i = 0; i < n; i++) { const a0 = A(i), a1 = A(i + 1), puff = (u) => .014 * Math.sin(Math.PI * u); F.sheet((u, v) => wing(a0 + (a1 - a0) * u, v, 1, puff(u)), .042, { flat: true, c: col[i], b: .55 }); F.line([0, .2, .4, .6, .8, 1].map((u) => wing(a0 + (a1 - a0) * u, .03, 1, puff(u))), { c: col[i], w: .003, d: 1.6 }); F.line([0, .2, .4, .6, .8, 1].map((u) => wing(a0 + (a1 - a0) * u, 0, -1, -puff(u) * .6)), { c: col[i], w: .003, d: 1.3 }); F.line([0, .5, 1].map((u) => wing(a0 + (a1 - a0) * u, 1, 0, puff(u) * .4)), { c: col[i], w: .003 }); }
      for (let i = 0; i <= n; i++) { const P = []; for (let k = 0; k <= 12; k++) P.push(wing(A(i), k / 12, 1)); F.line(P, { c: "#ffe7b0", w: .002, b: .9 }); F.line([wing(A(i), 0, 1), wing(A(i), 0, -1)], { c: "#ffe7b0", w: .002 }); if (i % 1 === 0) for (const c of [.12, .75]) { const s = i < n / 2 ? -1 : 1; F.line([wing(A(i), c, 0), [s * .030, -.115, .02 - c * .03]], { c: "#ffe7b0", w: .0015, b: .42, d: .8 }); } }
          });
    man(F, "jumper", { size: .40, at: [0, -.265, .035], hip: [0, -.02, 0], neck: [0, .28, .0], lh: [-.15, .56, .06], rh: [.15, .56, .06], le: [-1, 0, .2], re: [1, 0, .2], lf: [-.10, -.44, .16], rf: [.11, -.40, .20], lk: [-.3, .2, 1], rk: [.3, .2, 1], lt: [-.2, -.5, 1], rt: [.2, -.5, 1] }, { skin: "#ffe7b0", top: "#58a6ff", legs: "#58a6ff", shoes: "#ffffff", hat: "#ffffff" }, { n: 5000, dense: 2.2 });
    // the air rushes up on both sides
    for (const [x, y, z, l] of [[-.40, -.44, .02, .30], [-.31, -.47, .10, .24], [-.21, -.40, -.08, .20], [.40, -.42, .04, .26], [.30, -.46, -.06, .28], [.20, -.47, .10, .18]]) F.flow([[x, y, z], [x + (x > 0 ? .012 : -.012), y + l * .75, z]], { c: "#7ee6ff", w: .002, speed: .12, b: .5, d: .3 });
  },
  // a pistol, a cardboard target and the timer of the shooter
  practical(F) {
    const T = [.262, .075, -.10], k = .0089, out = [[-6, 38], [6, 38], [7.5, 36.5], [7.5, 24], [15, 24], [23, 12], [23, -17], [15, -32], [-15, -32], [-23, -17], [-23, 12], [-15, 24], [-7.5, 24], [-7.5, 36.5]].map(([x, y]) => [x * k, y * k]), sq = (w, y0, y1) => [[-w, y0], [w, y0], [w, y1], [-w, y1]].map(([x, y]) => [x * k, y * k, .012]);
    F.put(T, { ry: -.14 }, () => { F.poly(out, .016, { c: "#ffb638", fill: .32, d: 1.4 }); F.line(sq(7.5, -11, 17), { close: true, c: "#ffe7b0", w: .0018, b: .8 }); F.line([[-13, 19], [13, 19], [15.5, 14], [15.5, -16], [10, -25], [-10, -25], [-15.5, -16], [-15.5, 14]].map(([x, y]) => [x * k, y * k, .012]), { close: true, c: "#ffe7b0", w: .0015, b: .55 }); F.line(sq(3.5, 27.5, 34), { close: true, c: "#ffe7b0", w: .0015, b: .7 });
      for (const [x, y] of [[-2.2, 6.5], [2.6, 4]]) { F.disc(.012, [x * k, y * k, .016], [0, 0, 1], { c: "#ffffff", d: 8 }); F.ring(.019, [x * k, y * k, .016], [0, 0, 1], { c: "#ff5f4a", w: .003, d: 2.5 }); }
      for (const x of [-15, 15]) F.line([[x * k, -32 * k, 0], [x * k, -.535, 0]], { c: "#58a6ff", w: .005, d: 2 }); F.line([[-22 * k, -.535, 0], [22 * k, -.535, 0]], { c: "#58a6ff", w: .005, d: 2 }); });
    // the pistol looks at the target
    F.put([-.275, -.135, .12], { ry: .16, rz: .20, s: .96 }, () => { const o = { c: "#7ee6ff", d: 1.8 };
      F.poly([[-.150, .052], [.225, .052], [.232, .044], [.232, -.006], [-.128, -.006], [-.160, .004], [-.160, .044]], .044, { ...o, fill: .45 });
      F.poly([[-.128, -.010], [.205, -.010], [.205, -.034], [.085, -.040], [.080, -.050], [-.012, -.050], [-.030, -.075], [-.052, -.215], [-.148, -.215], [-.122, -.060], [-.160, -.030], [-.160, -.018]], .036, { ...o, c: "#58a6ff", fill: .5 });
      F.line(curve([[.078, -.045, 0], [.076, -.090, 0], [.045, -.108, 0], [.002, -.106, 0], [-.026, -.090, 0]], 8), { c: "#58a6ff", w: .004, d: 2.4 }); F.line(curve([[.036, -.050, 0], [.040, -.070, 0], [.028, -.088, 0]], 6), { c: "#ffffff", w: .003, d: 2.4 });
      for (let i = 0; i < 5; i++) F.line([[-.140 + i * .014, .004, .023], [-.134 + i * .014, .042, .023]], { c: "#7ee6ff", w: .0015, d: 1.3 }); F.line([[.030, .044, .023], [.090, .044, .023], [.090, .020, .023], [.030, .020, .023]], { close: true, c: "#ffffff", w: .0018, d: 1.4 }); F.line([[.205, .052, 0], [.205, .064, 0], [.220, .064, 0], [.220, .052, 0]], { c: "#ffffff", w: .002, d: 1.8 }); F.line([[-.148, .052, 0], [-.148, .064, 0], [-.128, .064, 0], [-.128, .052, 0]], { c: "#ffffff", w: .002, d: 1.8 }); F.poly([[-.058, -.218], [-.152, -.218], [-.156, -.232], [-.054, -.232]], .040, { ...o, c: "#ffffff", fill: .5 });
      F.spark(.085, [.262, .024, 0], 18, { c: "#ffb638", d: 1.6 });
      for (const [x, y, g] of [[.045, .130, .7], [-.030, .185, 2.0]]) F.put([x, y, .03], { rz: g }, () => { F.cone([0, -.022, 0], [0, .022, 0], .010, .010, { c: "#ffc24a", d: 4 }); F.ring(.012, [0, -.026, 0], [0, 1, 0], { c: "#ffe7b0", d: 3 }); }); F.flow([[.060, .040, .03], [.062, .10, .03], [.010, .17, .03], [-.075, .175, .03]], { c: "#ffc24a", smooth: true, w: .003, b: .5, tail: true, speed: .5 }); });
    F.flow([[-.005, -.055, .10], [T[0] - .03, T[1] + .02, T[2] + .03]], { c: "#ffb638", w: .006, speed: .8, d: 1.8, tail: true });
    // the timer
    const P = [], w = .175, h = .075, q = .025, c = [-.265, .365]; for (const [sx, sy, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 5; i++) { const g = (a + i / 5) * TAU / 4; P.push([c[0] + sx * (w - q) + Math.cos(g) * q, c[1] + sy * (h - q) + Math.sin(g) * q]); } F.poly(P, .035, { z: -.02, c: "#ff5f4a", fill: .15, d: 1.2 }); F.text("3.42", .125, [c[0], c[1], .0], { c: "#ffffff", d: 1.6 });
  },
  // a round paper target with a tight group and a bullet on its way
  bullet(F) { F.put([-.035, .035, 0], { s: 1 }, () => {
    F.put([-.02, .02, -.08], { ry: .30 }, () => { const Q = .43; F.line([[-Q, -Q, 0], [Q, -Q, 0], [Q, Q, 0], [-Q, Q, 0]], { close: true, c: "#ffe7b0", w: .004, d: 1.4 }); F.sheet((u, v) => [(u - .5) * 2 * Q, (v - .5) * 2 * Q, -.004], .5, { flat: true, c: "#ffe7b0", b: .14 });
      for (let i = 1; i <= 10; i++) F.ring(i * .0405, [0, 0, .002], [0, 0, 1], { c: i <= 4 ? "#ffffff" : "#ffe7b0", w: i === 4 ? .004 : .002, b: i <= 4 ? 1 : .8 }); F.disc(.162, [0, 0, 0], [0, 0, 1], { c: "#58a6ff", b: .9, d: 1.6 });
      [[.014, .022], [-.034, .006], [.026, -.036], [-.010, -.018], [.062, .036]].forEach(([x, y]) => { F.disc(.012, [x, y, .006], [0, 0, 1], { c: "#ffffff", d: 5 }); F.ring(.017, [x, y, .006], [0, 0, 1], { c: "#ff5f4a", w: .003, d: 2.5 }); }); });
    // the next bullet is on its way
    const a = [.44, -.46, .36], b = [.0, .02, -.06], d = norm(sub(b, a)), p = mid(a, b, .36), l = .085, R = .030, at = (k) => add(p, d, k * l), e = norm(cross(d, [0, 1, 0])), f = cross(e, d);
    F.tube([at(-1), at(-.5), at(0), at(.5), at(1)], (t) => t < .5 ? R : R * Math.sqrt(Math.max(0, 1 - Math.pow((t - .5) / .5, 2))), { c: "#ffb638", d: 5 }); F.ring(R, at(-1), d, { c: "#ffe7b0", d: 2.5 }); F.ring(R, at(0), d, { c: "#ffb638", d: 2 });
    for (let i = 0; i < 5; i++) { const g = i / 5 * TAU, o = add(add(at(-1.25), e, Math.cos(g) * R * .8), f, Math.sin(g) * R * .8); F.flow([add(o, d, -.20 - .05 * (i % 2)), o], { c: "#ffb638", w: .002, speed: .5, tail: true, d: 1.5 }); }
  }); },
  // clay disks cross in the sky, one is hit
  skeet(F) {
    // a clay disk: a dome with a step and a rim
    const C = "#ff7a1f", prof = [[.004, .034], [.046, .034], [.052, .026], [.070, .023], [.076, .014], [.094, .009], [.103, -.008], [.106, -.024], [.100, -.028]];
    const arc = (a, b, h, n = 14) => { const P = []; for (let i = 0; i <= n; i++) { const t = i / n, p = mid(a, b, t); P.push([p[0], p[1] + h * 4 * t * (1 - t), p[2]]); } return P; }, r = F.r;
    F.put([-.20, -.03, .10], { rx: .84, rz: .42, s: 2.05 }, () => { F.add(.05, (q) => { const g = q() * TAU, k = Math.sqrt(q()), R = .106 * k; let y = .034; for (let i = 0; i + 1 < prof.length; i++) if (R >= prof[i][0] && R <= prof[i + 1][0]) y = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * (R - prof[i][0]) / (prof[i + 1][0] - prof[i][0]); return { p: [Math.cos(g) * R, y, Math.sin(g) * R], b: .2 + .4 * q() }; }, { c: C }); for (const [R, y, w] of [[.048, .034, .0020], [.073, .021, .0015], [.105, -.018, .0025]]) F.ring(R, [0, y, 0], [0, 1, 0], { c: C, w, d: 1.2 }); });
    F.flow(arc([.47, -.34, .10], [.0, -.08, .10], .05), { c: C, w: .012, tail: true, speed: .4, d: 1.1 });
    // two shells
    for (const [x, Y, z, g, c] of [[.04, -.385, .10, -.42, "#ff5f4a"], [.20, -.415, .05, 1.22, "#ff5f4a"]]) F.put([x, Y, z], { rz: g, rx: .35 }, () => { skin(F, "shell", [{ p: [[0, -.02, 0, .030], [0, .075, 0, .030]] }], { n: 900, k: .01, dense: 3, paint: () => c }); F.ring(.031, [0, .10, 0], [0, 1, 0], { c, w: .002, d: 1.6 }); F.cone([0, -.062, 0], [0, -.03, 0], .031, .031, { c: "#ffc24a", d: 2.2 }); F.ring(.036, [0, -.085, 0], [0, 1, 0], { c: "#ffe7b0", w: .003, d: 1.8 }); });
    // the second one is hit: its pieces fly apart
    const B = [.22, .25, -.04]; F.flow(arc([-.48, .26, -.04], [.09, .28, -.04], .07), { c: C, w: .008, tail: true, speed: .4, b: .7, d: .8 }); F.spark(.25, B, 22, { c: "#ffc24a", b: .8 }); F.haze([.15, .13, .1], B, { c: "#ffe7b0", d: .7 });
    F.put(B, { rx: .75, rz: -.25, s: 1.25 }, () => { const n = 8; for (let i = 0; i < n; i++) { const g = (i + .5) / n * TAU, h = TAU / n * (.36 + .10 * r()), out = .045 + .055 * r(), R0 = i % 2 ? .035 : .055, R1 = .106; F.put([Math.cos(g) * out, (r() - .5) * .08, Math.sin(g) * out], { rx: (r() - .5) * 1.1, rz: (r() - .5) * 1.1 }, () => { const at = (R, q) => [Math.cos(g + q) * R, R > .08 ? -.01 : .02, Math.sin(g + q) * R], P = []; for (let j = 0; j <= 5; j++) P.push(at(R1, -h + j / 5 * 2 * h)); P.push(at(R0 + .012, h * .8), at(R0, .1 * h), at(R0 + .016, -h * .7)); F.line(P, { close: true, c: C, w: .0025, d: 1.7 }); F.add(.0035, (q) => { const k = R0 + (R1 - R0) * q(), y = at(k, (q() * 2 - 1) * h * .9); return { p: y, b: .3 + .5 * q() }; }, { c: C, d: 2 }); }); } });
  },
  // an archer at full draw
  archery(F) {
    F.put([0, -.075, 0], {}, () => { const s = .79, J = man(F, "archer", { size: s, at: [-.24, 0, 0], hip: [0, 0, 0], neck: [.0, .30, 0], face: [.12, 0, 1], head: [.015, .414, .02], rh: [.55, .325, .02], lh: [-.035, .338, .092], re: [0, -1, -.2], le: [-1, .12, .1], lf: [-.17, -.47, .02], rf: [.17, -.47, -.02], lk: [-.4, 0, 1], rk: [.4, 0, 1], lt: [-.5, 0, 1], rt: [.7, 0, .8] }, { skin: "#ffe7b0", top: "#3fd6a4", fore: "#ffe7b0", legs: "#58a6ff" }, { dense: 1.6 });
      const G = add(J.rh, [.035, .006, .02]), B = (y, x) => [G[0] + x * s, G[1] + y * s, G[2]], N = add(J.lh, [.045, .004, .012]), limb = (k) => [B(0, 0), B(k * .09, -.004), B(k * .15, .0), B(k * .24, -.022), B(k * .33, -.075), B(k * .40, -.135), B(k * .43, -.145)]; for (const k of [-1, 1]) { F.line(limb(k), { smooth: true, c: "#ffb638", w: .006, d: 2.2 }); F.line([B(k * .43, -.145), N], { c: "#ffffff", w: .002, d: 1.5 }); } F.cone(B(-.10, -.002), B(.10, -.002), .011, .011, { c: "#ffb638", d: 2 });
      const e = add(G, [.08, .002, 0]); F.line([N, e], { c: "#ff5f4a", w: .004, d: 2.6 }); F.line([add(e, [-.026, .013, 0]), e, add(e, [-.026, -.013, 0])], { c: "#ffffff", w: .003, d: 2.5 });
      // the target
      const c = [.375, G[1] - .02, -.12], n = norm([-.36, 0, .93]); [["#ffffff", .125], ["#58a6ff", .096], ["#ff5f4a", .066], ["#ffc24a", .036]].forEach(([q, R], i, A) => { const r0 = A[i + 1]?.[1] || 0; F.ring(R, c, n, { c: q, w: .003, d: 1.8 }); const u = norm(cross([0, 1, 0], n)); F.add((R * R - r0 * r0) * 4.5, (r) => { const g = r() * TAU, k = Math.sqrt(r0 * r0 + (R * R - r0 * r0) * r()); return { p: [c[0] + u[0] * Math.cos(g) * k, c[1] + Math.sin(g) * k, c[2] + u[2] * Math.cos(g) * k], b: .4 + .5 * r() }; }, { c: q }); });
      for (const k of [-1, 1]) F.line([add(c, [k * .03, -.12, 0]), [c[0] + k * .075, -.375, c[2] + k * .06]], { c: "#ffe7b0", w: .004, b: .8 }); F.flow([add(e, [.02, 0, 0]), add(c, n, .01)], { c: "#ff5f4a", w: .005, speed: .7 }); });
  },
  // a dog flies over a hurdle
  dog(F) {
    F.put([0, 0, 0], { ry: -.34 }, () => {
      F.put([.0, .10, 0], { rz: .10, s: .43 }, () => dog(F));
      F.put([.0, 0, 0], { ry: -.60 }, () => { fence(F, { ys: [-.10, -.24], half: .27, cols: ["#3fd6a4", "#ffffff"], base: -.42, top: .02, post: "#58a6ff" }); });
    });
  },
  // a horse with a rider over a striped fence
  horse(F) {
    F.put([0, 0, 0], { ry: -.32 }, () => {
      F.put([.03, .03, 0], { rz: .25, s: .30 }, () => { horse(F);
        const s = 1.62, q = (x, y, z) => [x / s, y / s, z / s];
        F.put([0, 0, 0], { s }, () => man(F, "rider", { hip: q(-.12, .60, 0), neck: q(.30, .845, 0), face: [.6, -1, 0], head: q(.47, .99, 0), lh: q(.80, .60, .12), rh: q(.80, .60, -.12), le: [0, -1, .3], re: [0, -1, -.3], lf: q(.02, -.27, .37), rf: q(.02, -.27, -.37), lk: [1, .5, .4], rk: [1, .5, -.4], lt: [1, .15, .1], rt: [1, .15, -.1] }, { skin: "#ffe7b0", top: "#ff5f4a", legs: "#ffffff", shins: "#58a6ff", hat: "#58a6ff" }, { n: 7000, dense: 1.3, hide: (z) => z < -.04 }));
      });
      F.put([.12, 0, 0], { ry: -.62 }, () => fence(F, { ys: [-.16, -.235, -.31], half: .29, cols: ["#ff5f4a", "#ffffff"], base: -.41, top: -.10 }));
    });
  },
} };
