// People of the sport figures: a person with a curved back, a waist, hair and clothes by colour, and real overlap: what stands behind
// another limb, partner or solid thing goes dark (the "stage" below). Used by dance, fight, fields, outdoor and samples.
// This file has no figures of its own (index.js does not load it).
import { TAU, rng, norm, cross, sub, dot, clamp } from "../engine.js"; import { chooser } from "../cloud.js"; import { Fig, curve } from "./kit.js";
const { sin, cos, PI, sqrt, max, min, abs, hypot, floor } = Math;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], len = (a) => hypot(a[0], a[1], a[2]), mixp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const perp = (v, u) => { const q = add(v, u, -dot(v, u)); return len(q) < 1e-4 ? norm(cross(u, abs(u[0]) < .9 ? [1, 0, 0] : [0, 0, 1])) : norm(q); };
const lerp = (a, b, t) => a + (b - a) * t, range = (n, f) => Array.from({ length: n }, (_, i) => f(i, n > 1 ? i / (n - 1) : 0));
const C = { amber: "#ffb638", gold: "#ffc24a", coral: "#ff5f4a", mint: "#3fd6a4", blue: "#58a6ff", violet: "#c58bff", pink: "#ff86c3", cream: "#ffe7b0", cyan: "#7ee6ff", green: "#6fe05a", white: "#ffffff" };

// ---------- the stage: a small depth map of solid things, seen from the front ----------
const W = 288, HALF = .64, FAR = 1.9, EL = .08, see = (p) => { const k = 1 / (1 - p[2] / FAR); return [p[0] * k, (p[1] - p[2] * EL) * k, k]; };
function stage(F) {
  if (F.caps) return F; F.caps = []; F.map = null; const base = Fig.prototype.add;
  F.add = (w, fn, o = {}) => { const [R, t, s] = F.T, ghost = o.ghost ?? .06; return base.call(F, w, o.over ? fn : (r) => { const q = fn(r); if (!q) return q; const a = q.p, x = t[0] + s * (R[0] * a[0] + R[1] * a[1] + R[2] * a[2]), y = t[1] + s * (R[3] * a[0] + R[4] * a[1] + R[5] * a[2]), z = t[2] + s * (R[6] * a[0] + R[7] * a[1] + R[8] * a[2]); if (hidden(F, x, y, z, r)) q.b = (q.b ?? 1) * ghost; return q; }, o); };
  return F;
}
function hidden(F, x, y, z, r) { if (!F.map) F.map = raster(F.caps); const k = 1 / (1 - z / FAR), i = floor((x * k / HALF + 1) * W / 2 + r() - .5), j = floor(((y - z * EL) * k / HALF + 1) * W / 2 + r() - .5); return i >= 0 && j >= 0 && i < W && j < W && z < F.map[j * W + i]; }
function raster(L) {
  const M = new Float32Array(W * W).fill(-9), cell = 2 * HALF / W;
  for (const [a, b, ra, rb, deep] of L) { const A = see(a), B = see(b), Ra = ra * A[2] + .004, Rb = rb * B[2] + .004, x0 = max(0, floor((min(A[0] - Ra, B[0] - Rb) + HALF) / cell)), x1 = min(W - 1, floor((max(A[0] + Ra, B[0] + Rb) + HALF) / cell)), y0 = max(0, floor((min(A[1] - Ra, B[1] - Rb) + HALF) / cell)), y1 = min(W - 1, floor((max(A[1] + Ra, B[1] + Rb) + HALF) / cell)), dx = B[0] - A[0], dy = B[1] - A[1], ll = dx * dx + dy * dy || 1e-9;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const x = (i + .5) * cell - HALF - A[0], y = (j + .5) * cell - HALF - A[1], h = clamp((x * dx + y * dy) / ll), ex = x - dx * h, ey = y - dy * h, R = Ra + (Rb - Ra) * h; if (ex * ex + ey * ey < R * R) { const z = (ll < R * R * .5 ? max(a[2], b[2]) : a[2] + (b[2] - a[2]) * h) - R * (deep ?? .6), q = j * W + i; if (z > M[q]) M[q] = z; } } }
  return M;
}
// a solid thing for the depth map: round cone a - b
const solid = (F, a, b, ra, rb = ra, deep) => { const [R, t, s] = F.T, m = (p) => [0, 1, 2].map((i) => t[i] + s * (R[i * 3] * p[0] + R[i * 3 + 1] * p[1] + R[i * 3 + 2] * (p[2] || 0))); F.caps.push([m(a), m(b), ra * s, rb * s, deep]); };

// ---------- a person ----------
// Lengths for a height of 1, the floor is y = -.5 (an ankle of a flat foot is at -.472, straight standing: hip .015, neck .315).
// { hip, neck, arch: [x,y,z] shift of the middle of the back, face: chest direction, pel: direction of the pelvis, hd: neck -> head, look: direction of the nose,
//   lh rh lf rf: hands and ankles, le re lk rk: where elbows and knees point, lt rt: toes, lp rp: direction of the palms,
//   lg rg: instead of lh rh: where the middle of the fist is (put it on a bar, a rope, a stick), fist: true, "l" or "r": closed hands,
//   man: true, m: muscles 1..1.3, gi: true: wide sleeves and trousers (their ends are ringed by cuffs()), loose: true: wide trousers only,
//   size, at, ry, rz (turn of the whole person: rz first, then ry) }. l / r: left / right of the picture for a person who faces us.
function bend(a, t, l1, l2, hint) { const d = sub(t, a); let L = len(d) || 1e-6; const u = mul(d, 1 / L); L = clamp(L, abs(l1 - l2) + .02, (l1 + l2) * .9985); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = sqrt(max(0, l1 * l1 - x * x)); return [add(add(a, u, x), perp(hint, u), h), add(a, u, L)]; }
function skeleton(P) {
  const m = !!P.man, hip = P.hip, neck = P.neck, mid = add(mixp(hip, neck, .5), P.arch || [0, 0, 0], 2), at = (h) => { const a = (1 - h) * (1 - h), b = 2 * h * (1 - h), c = h * h; return [0, 1, 2].map((i) => hip[i] * a + mid[i] * b + neck[i] * c); }, u0 = norm(sub(mid, hip)), u1 = norm(sub(neck, mid)), face = P.face || [0, 0, 1], f1 = perp(face, u1), f0 = perp(P.pel || face, u0), r0 = cross(u0, f0), r1 = cross(u1, f1), J = { hip, neck, u0, u1, f0, f1, r0, r1, m, fist: P.fist, gi: P.gi, loose: P.loose || P.gi, power: P.m || 1 };
  const sw = m ? .104 : .088, hw = m ? .046 : .050, hd = norm(P.hd || add(u1, f1, .12)), look = perp(P.look || f1, hd); J.hd = hd; J.look = look; J.head = add(neck, hd, .112); J.nape = add(neck, u1, -.02);
  for (const [s, k] of [["l", -1], ["r", 1]]) {
    let S = add(add(neck, r1, k * sw), u1, -.032); const G = P[s + "g"], T = G ? add(G, norm(P[s + "p"] || sub(G, S)), -.030) : P[s + "h"] || add(add(S, u1, -.31), r1, k * .05), up = max(0, dot(norm(sub(T, S)), u1)); S = add(add(S, u1, .030 * up), r1, -k * .014 * up); const [E, H] = bend(S, T, .165, .155, P[s + "e"] || add(add(mul(u1, -.6), r1, k * .5), f1, -.6)), hp = norm(P[s + "p"] || sub(H, E));
    const A = add(hip, r0, k * hw), [K, Q] = bend(A, P[s + "f"] || add(A, u0, -.49), .245, .245, P[s + "k"] || add(f0, r0, k * .2)), toe = norm(P[s + "t"] || add(f0, r0, k * .3)); Object.assign(J, { [s + "s"]: S, [s + "e"]: E, [s + "h"]: H, [s + "p"]: hp, [s + "g"]: add(H, hp, .035), [s + "j"]: A, [s + "k"]: K, [s + "f"]: Q, [s + "t"]: toe });
  }
  // the back: [middle, right, forward, half width, half depth]
  const Z = m ? [[-.16, .052, .050], [0, .078, .060], [.22, .071, .054], [.42, .064, .048], [.62, .073, .053], [.80, .086, .057], [.92, .078, .046], [1.0, .040, .032]] : [[-.16, .050, .048], [0, .078, .060], [.20, .069, .053], [.42, .050, .041], [.62, .057, .046], [.79, .067, .053], [.92, .060, .040], [1.0, .034, .028]];
  J.spine = Z.map(([h, w, d]) => { const c = h < 0 ? add(hip, u0, h * .30) : at(h), k = clamp(h), f = norm(mixp(f0, f1, k)), u = norm(mixp(u0, u1, k)), rr = cross(u, perp(f, u)); return [c, rr, cross(rr, u), w, d, h]; }); return J;
}
// moves the skeleton to its place on the stage
function place(J, P) {
  const s = P.size ?? 1, at = P.at || [0, 0, 0], a = P.rz || 0, b = P.ry || 0, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), v = (p) => { const x = p[0] * ca - p[1] * sa, y = p[0] * sa + p[1] * ca; return [x * cb + p[2] * sb, y, p[2] * cb - x * sb]; }, q = (p) => add(at, v(p), s), D = new Set(["u0", "u1", "f0", "f1", "r0", "r1", "hd", "look", "lp", "rp", "lt", "rt"]), o = { m: J.m, fist: J.fist, gi: J.gi, loose: J.loose, power: J.power, s };
  for (const k in J) if (k === "spine") o.spine = J.spine.map(([c, r, f, w, d, h]) => [q(c), v(r), v(f), w * s, d * s, h]); else if (Array.isArray(J[k])) o[k] = D.has(k) ? v(J[k]) : q(J[k]); o.to = q; o.dir = v; return o;
}
// limbs: chains of round cones; part: T back, H head, A arm (0 shoulder, 1 elbow, 2 wrist, 3 fingers), L leg (0 hip, 1 knee, 2 ankle, 3 toes)
function limbs(J) {
  const s = J.s, m = J.m, w = J.power, G = [], chain = (part, side, blend, pts) => G.push({ part, side, blend: blend * s, pts: pts.map(([p, r, t]) => [p, r * s, t]) });
  chain("H", 0, .016, [[add(J.neck, J.u1, -.02 * s), m ? .031 : .024, 0], [add(J.neck, J.hd, .050 * s), m ? .029 : .0225, .3], [add(add(J.head, J.look, -.006 * s), J.hd, .012 * s), .0495, 1]]);
  G[0].pts.push([add(add(J.head, J.look, .026 * s), J.hd, -.043 * s), .026 * s, 1.5]);
  for (const c of ["l", "r"]) { const S = J[c + "s"], E = J[c + "e"], H = J[c + "h"], A = J[c + "j"], K = J[c + "k"], F = J[c + "f"], t = J[c + "t"], sh = norm(sub(F, K)), back = norm(add(mul(t, -1), sh, dot(t, sh))), q = add(mixp(K, F, .30), back, .010 * s), fw = m ? 1.12 : 1, heel = add(add(F, back, .014 * s), sh, .010 * s), fist = J.fist === true || J.fist === c, hand = fist ? [[add(H, J[c + "p"], .020 * s), .0205 * fw, 2.5], [add(H, J[c + "p"], .040 * s), .0195 * fw, 3]] : [[add(H, J[c + "p"], .030 * s), .0155 * fw, 2.5], [add(H, J[c + "p"], .066 * s), .0085, 3]];
    chain("A", c, .026, [[add(J.neck, J.r1, (c === "l" ? -1 : 1) * .03 * s).map((v, i) => v - J.u1[i] * .022 * s), .026 * fw, -.4], [S, (m ? .035 : .0275) * w, 0], [mixp(S, E, .35), (m ? .031 : .0235) * w * w, .35], ...(J.gi ? [[E, .034, 1], [mixp(E, H, .50), .040, 1.5], [mixp(E, H, .53), .017, 1.6]] : [[E, m ? .0235 : .0185, 1], [mixp(E, H, .28), (m ? .0245 : .0195) * w, 1.3]]), [H, m ? .0145 : .0120, 2], ...hand]);
    chain("L", c, .042, [[A, m ? .053 : .055, 0], [mixp(A, K, .35), (m ? .049 : .048) * sqrt(w), .35], ...(J.loose ? [[K, .044, 1], [mixp(K, F, .45), .045, 1.45], [mixp(K, F, .86), .050, 1.86], [mixp(K, F, .885), .018, 1.90]] : [[K, .0325, 1], [q, .0345 * w, 1.3], [mixp(K, F, .72), .0215, 1.72]]), [F, .0165, 2], [add(add(F, t, .045 * s), sh, .012 * s), .0165, 2.5], [add(add(F, t, .088 * s), sh, .018 * s), .0095, 3]]); G.push({ part: "L", side: c, blend: .01 * s, pts: [[F, .0165 * s, 2.05], [heel, .0145 * s, 2.1]] }); }
  return G;
}
const OUT = new Float64Array(4);
// distance to the body and its direction, into OUT
function field(B, x, y, z) {
  let D = 1e9, X = 0, Y = 0, Z = 0; { const L = B.back; let best = 1e18, bi = 0, bh = 0; for (let i = 0; i + 1 < L.length; i++) { const a = L[i], q = a.q, px = x - a[0][0], py = y - a[0][1], pz = z - a[0][2], h = clamp((px * q[0] + py * q[1] + pz * q[2]) / q[3]), ex = px - q[0] * h, ey = py - q[1] * h, ez = pz - q[2] * h, e = ex * ex + ey * ey + ez * ez; if (e < best) { best = e; bi = i; bh = h; } }
    const a = L[bi], b = L[bi + 1], w = lerp(a[3], b[3], bh), d = lerp(a[4], b[4], bh), ex = x - lerp(a[0][0], b[0][0], bh), ey = y - lerp(a[0][1], b[0][1], bh), ez = z - lerp(a[0][2], b[0][2], bh), R = a[1], f = a[2], u = ex * R[0] + ey * R[1] + ez * R[2], v = ex * f[0] + ey * f[1] + ez * f[2], ox = ex - R[0] * u - f[0] * v, oy = ey - R[1] * u - f[1] * v, oz = ez - R[2] * u - f[2] * v, k = sqrt(u * u / (w * w) + v * v / (d * d) + (ox * ox + oy * oy + oz * oz) / (d * d)) || 1e-6, gu = u / (w * w), gv = v / (d * d), i2 = 1 / (d * d), gx = R[0] * gu + f[0] * gv + ox * i2, gy = R[1] * gu + f[1] * gv + oy * i2, gz = R[2] * gu + f[2] * gv + oz * i2, g = sqrt(gx * gx + gy * gy + gz * gz) || 1e-6; D = (k - 1) * k / g; if (k < .5) D = -.5 * d; X = gx / g; Y = gy / g; Z = gz / g; }
  for (const g of B.limbs) { const c = g.c, rr = g.r; if ((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2 > rr) continue; let e = 1e9, nx = 0, ny = 0, nz = 0; for (const q of g.seg) { const px = x - q[0], py = y - q[1], pz = z - q[2], h = clamp((px * q[3] + py * q[4] + pz * q[5]) / q[6]), ex = px - q[3] * h, ey = py - q[4] * h, ez = pz - q[5] * h, l = sqrt(ex * ex + ey * ey + ez * ez) || 1e-9, t = l - q[7] - q[8] * h; if (t < e) { e = t; nx = ex / l; ny = ey / l; nz = ez / l; } }
    const k = g.blend, h = clamp(.5 + .5 * (D - e) / k); D = lerp(D, e, h) - k * h * (1 - h); X = lerp(X, nx, h); Y = lerp(Y, ny, h); Z = lerp(Z, nz, h); }
  const l = sqrt(X * X + Y * Y + Z * Z) || 1; OUT[0] = D; OUT[1] = X / l; OUT[2] = Y / l; OUT[3] = Z / l;
}
const kept = new Map();
function flesh(P, n) {
  const key = JSON.stringify(P) + n; if (kept.has(key)) return kept.get(key); const J = place(skeleton(P), P), G = limbs(J), s = J.s, r = rng(5), back = J.spine; for (let i = 0; i + 1 < back.length; i++) { const d = sub(back[i + 1][0], back[i][0]); back[i].q = [...d, max(1e-9, dot(d, d))]; }
  for (const g of G) { const c = g.pts.reduce((a, p) => add(a, p[0]), [0, 0, 0]).map((v) => v / g.pts.length); g.c = c; g.r = (max(...g.pts.map((p) => len(sub(p[0], c)) + p[1])) + .05 * s) ** 2; g.seg = g.pts.slice(1).map((b, i) => { const a = g.pts[i], d = sub(b[0], a[0]); return [...a[0], ...d, max(1e-9, dot(d, d)), a[1], b[1] - a[1]]; }); }
  const B = { back, limbs: G, J }, src = [], A = []; back.slice(1).forEach((b, i) => { const a = back[i]; src.push([null, a, b, i]); A.push(len(sub(b[0], a[0])) * (a[3] + a[4] + b[3] + b[4]) / 2 * PI); }); { const a = back[0]; src.push([null, a, a, -1]); A.push(PI * a[3] * a[4] * 1.6); }
  G.forEach((g) => g.pts.slice(1).forEach((b, i) => { const a = g.pts[i]; src.push([g, a, b, i]); A.push(PI * (a[1] + b[1]) * len(sub(b[0], a[0])) + (i === g.pts.length - 2 ? TAU * b[1] * b[1] : 0) + 1e-9); }));
  // joints: whole balls, only what looks out of the limb is taken
  G.forEach((g) => { for (const a of g.pts) { src.push([g, a, a, -2]); A.push(4 * PI * a[1] * a[1]); } });
  const pick = chooser(A), seq = new Uint32Array(src.length), pts = []; let area = 0; for (const a of A) area += a;
  for (let tries = 0; pts.length < n && tries < n * 4; tries++) { const si = pick.at(r()), [g, a, b, i] = src[si], c0 = ++seq[si], t = (c0 * .7548776662) % 1, q = (c0 * .5698402910) % 1 * TAU, cq = cos(q), sq = sin(q); let p, tag, tt, side = 0;
    if (!g) { const w = lerp(a[3], b[3], t), d = lerp(a[4], b[4], t), k = i < 0 ? sqrt(r()) : 1, c = i < 0 ? add(a[0], cross(a[1], a[2]), a[4] * .5) : mixp(a[0], b[0], t); p = add(add(c, a[1], cq * w * k), a[2], sq * d * k); tag = "T"; tt = lerp(a[5], b[5], t); }
    else if (i === -2) { const z = t * 2 - 1, w = sqrt(1 - z * z); p = [a[0][0] + cq * w * a[1], a[0][1] + z * a[1], a[0][2] + sq * w * a[1]]; tag = g.part; side = g.side; tt = a[2]; }
    else { const d = norm(sub(b[0], a[0])), e = perp([.3, .2, .9], d), f = cross(d, e), last = i === g.pts.length - 2 && r() * (PI * (a[1] + b[1]) * len(sub(b[0], a[0])) + TAU * b[1] * b[1]) < TAU * b[1] * b[1]; if (last) { const z = r(), w = sqrt(1 - z * z); p = add(add(add(b[0], d, z * b[1]), e, cq * w * b[1]), f, sq * w * b[1]); tt = b[2]; } else { const R = lerp(a[1], b[1], t); p = add(add(mixp(a[0], b[0], t), e, cq * R), f, sq * R); tt = lerp(a[2], b[2], t); } tag = g.part; side = g.side; }
    field(B, ...p); if (OUT[0] < (i === -2 ? -.014 : -.026) * s) continue; p = [p[0] - OUT[1] * OUT[0], p[1] - OUT[2] * OUT[0], p[2] - OUT[3] * OUT[0]]; field(B, ...p); p = [p[0] - OUT[1] * OUT[0], p[1] - OUT[2] * OUT[0], p[2] - OUT[3] * OUT[0]]; const nz = abs(OUT[3]); pts.push([p, [OUT[1], OUT[2], OUT[3]], tag, tt, side, min(1, 1.12 - .74 * nz)]); }
  B.pts = pts; B.area = area; kept.set(key, B); return B;
}
// Draws a person. o.c: colour; o.wear(part, t, side, p) -> colour, [colour, brightness] or null (nothing there); n: points kept, hair: colour (low: -1..1 where it ends, tilt of the hairline). Returns joints on the stage.
function person(F, P, o = {}) {
  stage(F); const B = flesh(P, o.n || 7000), J = B.J, s = J.s, groups = new Map(), main = o.c || F.col, low = o.low ?? 0, tilt = o.tilt ?? .5, d = (o.d ?? 1) * 1.25; for (const q of B.pts) { let c = o.wear ? o.wear(q[2], q[3], q[4], q[0]) : main; if (o.hair && q[2] === "H" && q[3] > .3) { const e = sub(q[0], J.head); if (dot(e, J.hd) > (low * .05 + .010) * s + dot(e, J.look) * (dot(e, J.look) > 0 ? tilt : 1.6)) c = o.hair; } if (c === null) continue; if (c === undefined) c = main; const k = String(c); if (!groups.has(k)) groups.set(k, { c, L: [] }); groups.get(k).L.push(q); }
  const total = B.area / B.pts.length; for (const { c, L } of groups.values()) { const [col, b, dd = 1] = Array.isArray(c) ? c : [c, 1]; let turn = 0; F.add(total * L.length * d * dd, (r) => { const [p, m, , , , lit] = L[turn++ % L.length], u = perp([.31, .87, .2], m), v = cross(m, u), x = (r() - .5) * .012 * s, y = (r() - .5) * .012 * s; return { p: [p[0] + u[0] * x + v[0] * y, p[1] + u[1] * x + v[1] * y, p[2] + u[2] * x + v[2] * y], n: m, b: lit }; }, { c: col, b: (o.b ?? 1) * b, ghost: o.ghost }); }
  if (o.solid !== false) { for (const g of B.limbs) g.pts.slice(1).forEach((b, i) => solid(F, g.pts[i][0], b[0], g.pts[i][1] * (g.part === "L" && !i ? .82 : 1), b[1])); for (const [c, r, , w, dd, at] of B.back.slice(1)) { const dp = at < .15 ? dd * .8 : dd, h = max(0, w - dp * .9); solid(F, add(c, r, -h), add(c, r, h), dp * .95); } }
  return J;
}
// A ring around a part of the body: at a point, across the direction n; the far half is hidden
const band = (F, at, n, R, c, o = {}) => { n = norm(n); const a = perp([.3, .2, .9], n), b = cross(n, a); return F.add(TAU * R * .055 * (1 + (o.w ?? .002) * 40), (r) => { const g = r() * TAU, d = add(mul(a, cos(g)), b, sin(g)), w = o.w ?? .002; return { p: [0, 1, 2].map((j) => at[j] + d[j] * R * (o.k ?? 1) + (r() + r() - 1) * w), n: d, soft: true, b: .6 + .4 * r() }; }, { c, d: 1.6, line: true, ...o }); };
// the ends of wide sleeves and trousers
const cuffs = (F, J, c, o = {}) => { for (const k of ["l", "r"]) { if (J.gi) band(F, mixp(J[k + "e"], J[k + "h"], .51), sub(J[k + "h"], J[k + "e"]), .041 * J.s, o.arm || c, o); band(F, mixp(J[k + "k"], J[k + "f"], .87), sub(J[k + "f"], J[k + "k"]), .051 * J.s, c, o); } };
// a belt around the waist with two hanging ends, h: height on the back
const belt = (F, J, c, o = {}) => { const s = J.s, h = o.h ?? .10, at = add(J.hip, J.u0, h * s), rr = J.r0, f = J.f0, P = (g, y, k = 1) => add(add(add(at, rr, cos(g) * .080 * s * k), f, sin(g) * .063 * s * k), J.u0, y * s); for (const y of [-.007, .007]) F.add(TAU * .072 * s * .055, (r) => { const g = r() * TAU, n = add(mul(rr, cos(g)), f, sin(g)), w = .0022; return { p: P(g, y).map((v) => v + (r() + r() - 1) * w), n, soft: true, b: .6 + .4 * r() }; }, { c, d: 2.4, line: true }); if (o.plain) return; const k = P(PI / 2, 0, 1.12), D = norm(o.fly || [0, -1, 0]); F.ball(.013 * s, k, { c, d: 3 }); for (const q of [-1, 1]) { const m = add(add(k, D, .055 * s), rr, q * .022 * s), e = add(add(k, D, .125 * s), rr, q * .038 * s); F.line([k, m, e], { c, smooth: true, w: .0045 * s + .001, d: 2 }); } };
// the collar of a jacket: two lines from the neck that cross on the chest
const lapel = (F, J, c, o = {}) => { const S = J.spine, P = (h, x, z) => { const i = min(S.length - 2, floor(h)), k = h - i, a = S[i], b = S[i + 1]; return add(add(mixp(a[0], b[0], k), mixp(a[1], b[1], k), x * J.s), mixp(a[2], b[2], k), lerp(a[4], b[4], k) * z); }; for (const q of [-1, 1]) F.line([P(6.8, q * .042, .60), P(5.6, q * .036, 1.04), P(4.3, q * .010, 1.08), P(3.0, -q * .026, 1.02)], { c, smooth: true, w: .0025, d: 2, ...o }); };
// place of a person of this size on the floor y = -.46
const on = (size, x = 0, z = 0, floorY = -.46) => ({ size, at: [x, floorY + .5 * size, z] });

// ---------- things ----------
const mat = (F, w, d, c, { y = -.462, x = 0, z = 0 } = {}) => { F.box([w, .014, d], [x, y - .009, z], { c, edge: .85, d: 1.1 }); };
// hair: tail of strands from the back of the head through the points
const tail = (F, P, R, c, o = {}) => { F.tube(P, (t) => R * (.55 + 1.1 * t) * (1 - t) ** .55 + R * .06, { c, ...o }); };
const bun = (F, J, c, { R = .026, up = .042, back = .042, ...o } = {}) => { const s = J.s, p = add(add(J.head, J.hd, up * s), J.look, -back * s); F.ball(R * s, p, { c, d: 1.3, ...o }); solid(F, p, p, R * s); return p; };
// a skirt around the hips: r(a) radius of the hem, l(a) its length; a: angle, 0 = right of the picture
function skirt(F, J, { r, l, top = .055, from = .10, folds = 9, wave = .012, c, hem, b = .9, d = 1, lean = [0, 0, 0], power = 1.1 }) {
  const s = J.s, o = add(J.hip, J.u0, from * s), f = (u, v) => { const a = u * TAU, R = lerp(top, typeof r === "function" ? r(a) : r, v ** power) * (1 + wave / .05 * v * .22 * sin(a * folds)), y = (typeof l === "function" ? l(a) : l) * v + wave * v * cos(a * folds + 1); return [0, 1, 2].map((i) => o[i] + s * (J.r0[i] * cos(a) * R + J.f0[i] * sin(a) * R * .92 - J.u0[i] * y + lean[i] * v * v)); };
  F.add((typeof r === "function" ? r(0) + top : r + top) * PI * .2 * s * s, (q) => { const u = q(), v = q(), p = f(u, v), h = v > .5 ? -.003 : .003, n = norm(cross(sub(f(u + .002, v), p), sub(f(u, v + h), p))); return { p, n: q() < .5 ? n : mul(n, -1) }; }, { c, b, d }); F.line(range(97, (i, u) => f(u % 1, 1)), { c: hem || c, w: .002 * s + .0006 }); return f;
}
const shade = (skin, suit, o = {}) => (p, t) => p === "T" ? (t < (o.neck ?? .9) ? suit : skin) : p === "A" ? (t < (o.sleeve ?? -1) ? suit : t > (o.glove ?? 9) ? o.gloves : skin) : p === "L" ? (t > (o.shoe ?? 1.95) && o.shoes ? o.shoes : t < (o.leg ?? .12) ? suit : skin) : skin;

// The same for an athlete, colour by colour: { skin, top, sleeve: 0 no .. 2 to the wrist, pants, leg: .3 shorts .. 1.9 trousers, shoes, sock: from here down, gloves, neck, waist }
const wearing = (o) => (p, t) => { const skin = o.skin || C.cream; return p === "T" ? (t < (o.waist ?? .10) ? o.pants || o.top : t < (o.neck ?? .93) ? o.top || skin : skin) : p === "A" ? (t > (o.glove ?? 2.05) && o.gloves ? o.gloves : t < (o.sleeve ?? .45) ? o.top || skin : skin) : p === "L" ? (t > 1.93 && o.shoes ? o.shoes : t > (o.sock ?? 9) ? o.socks || o.shoes : t < (o.leg ?? .55) ? o.pants || o.top || skin : skin) : skin; };

// ---------- things of the figures ----------
// a pompom: wide bent strips of foil around a dim ball
const pom = (F, p, R, c, c2 = C.white) => { const q = rng(7), n = 96, S = range(n, (i) => { const y = 1 - 2 * (i + .5) / n, g = i * 2.399963, w = sqrt(1 - y * y), a = [w * cos(g), y, w * sin(g)], b = perp([q() - .5, q() - .5, q() - .5], a); return [a, b, cross(a, b), .86 + .24 * q()]; }); for (const [col, of] of [[c, 0], [c, 1], [c2, 2]]) F.add(R * R * 5, (r) => { const [a, b, e, l] = S[floor(r() * n / 3) * 3 + of], t = r(), u = r() < .55 ? (r() < .5 ? -1 : 1) : r() * 2 - 1, k = R * l * (.42 + .58 * t); return { p: [0, 1, 2].map((j) => p[j] + a[j] * k + b[j] * R * .50 * t * t + e[j] * u * R * .10 * (1 - .5 * t * t) - (j === 1 ? .14 * R * t * t : 0)), n: norm(add(a, b, .6 * t)), b: (abs(u) === 1 ? 1 : .35) * (.35 + .65 * t) }; }, { c: col, s: .9 }); solid(F, p, p, R * .72); };
// the sole of a foot: direction from the ankle to the ground of the shoe
const sole = (J, k) => perp(sub(J[k + "f"], J[k + "k"]), J[k + "t"]);
function blade(F, J, k, L, c = C.white, o = {}) { const n = sole(J, k), t = J[k + "t"], s = J.s, m = add(add(J[k + "f"], n, .062 * s), t, .030 * s), a = add(m, t, -L * s / 2), b = add(m, t, L * s / 2); F.line([a, b, add(b, n, -.012 * s)], { c, w: .0022, d: 2, ...o }); for (const x of [-.030, .055]) F.line([add(add(J[k + "f"], n, .024 * s), t, x * s), add(add(J[k + "f"], n, .062 * s), t, x * s)], { c, w: .002 }); }
function heel(F, J, k, c, down = [0, -1, 0]) { const n = sole(J, k), t = J[k + "t"], s = J.s, h = add(add(J[k + "f"], t, -.016 * s), n, .020 * s), tip = add(add(J[k + "f"], t, .095 * s), n, .026 * s), e = add(h, down, dot(sub(tip, h), down)); F.line([h, e], { c, w: .0022, d: 2 }); F.line([h, add(add(J[k + "f"], t, .03 * s), n, .030 * s), tip], { c, smooth: true, w: .002 }); }
// folds of a skirt made by skirt(): thin lines from the waist to the hem
const folds = (F, f, n, c, o = {}) => range(n, (i) => F.line(range(12, (j, v) => f(i / n, .15 + .85 * v)), { c, w: .0012, b: .7, ...o }));
// a tail of hair from the back of the head: shifts from the root
const pony = (F, J, c, S, R = .020) => { const s = J.s, b = add(add(J.head, J.hd, .022 * s), J.look, -.046 * s); tail(F, [b, ...S.map((q) => add(b, q))], R, c); };
// circles on the floor; flattened, so that they stay above the caption
const oval = (R, x, y, z, flat = .55) => range(64, (i) => [x + cos(i / 64 * TAU) * R, y, z + sin(i / 64 * TAU) * R * flat]);
const ground = (F, R, c, { x = 0, z = -.04, y = -.460, b = .5, w = .0018, flat } = {}) => R.forEach((q, i) => F.line(oval(q, x, y, z, flat), { c, close: true, b: b * (1 - i * .22) + .2, w, d: 1.3 }));
const helix = (R0, R1, y0, y1, turns, at = [0, 0, 0], a0 = 0, n = 60) => range(n, (i, u) => { const a = a0 + u * turns * TAU, R = lerp(R0, R1, u); return [at[0] + cos(a) * R, y0 + (y1 - y0) * u, at[2] + sin(a) * R]; });
// a ribbon: strip of cloth along a path with two bright edges
function ribbon(F, P, w, c, { edge = c, side = [0, 0, 1], b = .8 } = {}) { const Q = curve(P, 12), n = Q.length - 1, W2 = Q.map((p, i) => { const d = norm(sub(Q[min(n, i + 1)], Q[max(0, i - 1)])), q = cross(d, side); return mul(len(q) < .05 ? [0, 1, 0] : norm(q), w / 2); }); let L = 0; for (let i = 0; i < n; i++) L += len(sub(Q[i + 1], Q[i])); const at = (u) => { const x = clamp(u, 0, .99999) * n, i = floor(x), t = x - i; return [mixp(Q[i], Q[i + 1], t), mixp(W2[i], W2[i + 1], t)]; };
  F.sheet((u, v) => { const [p, q] = at(u); return add(p, q, v * 2 - 1); }, L * w, { c, b, flat: true, d: .8 }); F.line(range(140, (i, u) => { const [p, q] = at(u); return add(p, q); }), { c: edge, w: .0016 }); F.line(range(140, (i, u) => { const [p, q] = at(u); return sub(p, q); }), { c: edge, w: .0016, b: .7 }); return Q; }

export { sin, cos, PI, sqrt, max, min, abs, hypot, floor, add, mul, len, mixp, perp, lerp, range, C, stage, hidden, solid, person, on, mat, tail, bun, skirt, shade, pom, sole, blade, heel, folds, pony, oval, ground, helix, ribbon, place, skeleton, band, cuffs, belt, wearing, lapel };
