// Strength and combat. Some people come from people.js (pp), the others are thrown by this file: a list of round cones melted together,
// with colours by parts, clothes and gloves; what stands behind something else gets darker, so two people in a hold are not a mess.
import { TAU, rng, norm, cross, sub, dot, clamp } from "../engine.js"; import { joints } from "./body.js"; import { curve } from "./kit.js"; import { chooser } from "../cloud.js"; import * as pp from "./people.js"; import { skin } from "./travel.js";
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], len = (a) => Math.hypot(a[0], a[1], a[2]), mid = (a, b, t = .5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const AMBER = "#ffb638", GOLD = "#ffc24a", CORAL = "#ff5f4a", MINT = "#3fd6a4", BLUE = "#58a6ff", VIOLET = "#c58bff", PINK = "#ff86c3", CREAM = "#ffe7b0", CYAN = "#7ee6ff", GREEN = "#6fe05a", WHITE = "#ffffff";

// ---------- melted cones ----------
// cone: [a, b, Ra, Rb, part]
const pack = (C) => { const F = new Float64Array(C.length * 12); C.forEach(([a, b, x, y], i) => { const d = sub(b, a), l = Math.max(1e-6, len(d)); F.set([...a, ...d, l, x, y - x, Math.max(x, y), 1 / (l * l), 0], i * 12); }); return F; };
// Directions to the viewer in the space things are drawn in now: the figure sways, so three of them
const eyes = (F) => { const R = F.T[0]; return [-.33, 0, .33].map((y) => { const d = norm([Math.sin(y), .09, Math.cos(y)]); return [R[0] * d[0] + R[3] * d[1] + R[6] * d[2], R[1] * d[0] + R[4] * d[1] + R[7] * d[2], R[2] * d[0] + R[5] * d[1] + R[8] * d[2]]; }); };
// Share of the directions in which a point is seen past the cones
function seen(E, K, x, y, z, gap = .014) { let v = 0; for (const d of E) { let ok = 1; for (let o = 0; o < K.length; o += 12) { const wx = x - K[o], wy = y - K[o + 1], wz = z - K[o + 2], bx = K[o + 3], by = K[o + 4], bz = K[o + 5], B = d[0] * bx + d[1] * by + d[2] * bz, D = d[0] * wx + d[1] * wy + d[2] * wz, W = bx * wx + by * wy + bz * wz, q = K[o + 6] * K[o + 6] - B * B; let s = q > 1e-9 ? (W - B * D) / q : 0; s = s < 0 ? 0 : s > 1 ? 1 : s; const t = s * B - D; if (t < gap) continue; const u = wx + d[0] * t - bx * s, h = wy + d[1] * t - by * s, w = wz + d[2] * t - bz * s, r = (K[o + 7] + K[o + 8] * s) * .94; if (u * u + h * h + w * w < r * r) { ok = 0; break; } } v += ok; } return v / E.length; }
// Throws the skin of melted cones: an even net of points, each one with its normal and its light. o: cols: colour of every part, n: points of the net,
// k: how soft joints are, hide: cones in front, dark: light of hidden points, fade(x, y, z): 0..1, thin: how much the middle is thinner than the rim
function blob(F, C, o = {}) {
  const k = o.k ?? .022, B = pack(C), m = C.length, n = o.n || 4500, r = rng(o.seed || 5), h = 7e-4, V = [], cols = o.cols || [F.col], G = cols.map(() => []), axes = [], E = eyes(F), K = o.hide ? pack([...C, ...o.hide]) : B, thin = o.thin ?? .8, P = new Float32Array(n * 3), head = new Int32Array(32768), next = new Int32Array(n + 1); let sum = 0, who = 0, bx = 0, by = 0, bz = 0;
  for (let i = 0; i < m; i++) { const q = i * 12, l = B[q + 6], x = B[q + 7], y = x + B[q + 8], t = [0, 1, 2].map((j) => B[q + 3 + j] / l), a = norm(cross(Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0], t)), S = [l * (x + y) / 2, x * x, y * y]; V.push(sum += TAU * (S[0] + S[1] + S[2])); axes.push([t, a, cross(t, a), S]); }
  const dist = (x, y, z, count) => { let d = 1e9, best = 1e9; for (let q = 0; q < m * 12; q += 12) { const px = x - B[q], py = y - B[q + 1], pz = z - B[q + 2]; let t = (px * B[q + 3] + py * B[q + 4] + pz * B[q + 5]) * B[q + 10]; t = t < 0 ? 0 : t > 1 ? 1 : t; const u = px - B[q + 3] * t, v = py - B[q + 4] * t, w = pz - B[q + 5] * t, l = Math.sqrt(u * u + v * v + w * w), e = l - B[q + 7] - B[q + 8] * t; if (count && e < best) { best = e; who = q / 12; bx = u / l; by = v / l; bz = w / l; } const g = d - e, a = g < 0 ? -g : g; if (e < d) d = e; if (a < k) { const j = 1 - a / k; d -= j * j * k * .25; } } return d; };
  // a place on one of the cones, pushed onto the common skin; false inside of the others
  let d = 0, x = 0, y = 0, z = 0; const shot = () => { const v = r() * sum; let i = 0; while (V[i] < v) i++; const q = i * 12, [T, X, Y, S] = axes[i], l = B[q + 6], Ra = B[q + 7], a = r() * TAU, j = r() * (S[0] + S[1] + S[2]); let t, w; if (j < S[0]) { const u = r(); t = u * l; w = Ra + B[q + 8] * u; if (r() * B[q + 9] > w) return false; } else { const top = j > S[0] + S[1], c = r(), R = top ? Ra + B[q + 8] : Ra; t = top ? l + c * R : -c * R; w = R * Math.sqrt(1 - c * c); } const c = Math.cos(a) * w, e = Math.sin(a) * w; x = B[q] + T[0] * t + X[0] * c + Y[0] * e; y = B[q + 1] + T[1] * t + X[1] * c + Y[1] * e; z = B[q + 2] + T[2] * t + X[2] * c + Y[2] * e; d = dist(x, y, z, true); return d > -.35 * k; };
  let got = 0, tries = 0, miss = 0; while (tries++ < 1200) if (shot()) got++; const area = got / 1200 * sum, gap = .60 * Math.sqrt(area / n), cell = 1 / (2 * gap), hash = (a, b, c) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & 32767;
  got = 0; while (got < n && miss < 50) { if (!shot()) continue; x -= bx * d; y -= by * d; z -= bz * d; const fx = x * cell, fy = y * cell, fz = z * cell, ax = Math.floor(fx - .5), ay = Math.floor(fy - .5), az = Math.floor(fz - .5); let near = false; for (let c = 0; c < 8 && !near; c++) for (let j = head[hash(ax + (c & 1), ay + (c >> 1 & 1), az + (c >> 2))]; j; j = next[j]) { const u = P[j * 3 - 3] - x, v = P[j * 3 - 2] - y, w = P[j * 3 - 1] - z; if (u * u + v * v + w * w < gap * gap) { near = true; break; } } if (near) { miss++; continue; } miss = 0;
    P[got * 3] = x; P[got * 3 + 1] = y; P[got * 3 + 2] = z; const q = hash(Math.floor(fx), Math.floor(fy), Math.floor(fz)); next[++got] = head[q]; head[q] = got; const part = C[who][4] || 0, e1 = dist(x + h, y - h, z - h), e2 = dist(x - h, y - h, z + h), e3 = dist(x - h, y + h, z - h), e4 = dist(x + h, y + h, z + h), g = norm([e1 - e2 - e3 + e4, -e1 - e2 + e3 + e4, -e1 + e2 - e3 + e4]), f = Math.max(dot(g, E[0]), dot(g, E[2])); if (f < -.12) continue; // the far side is never seen
    d = (e1 + e2 + e3 + e4) / 4; const s = seen(E, K, x, y, z), dark = o.dark ?? .05, fade = o.fade ? clamp(o.fade(x, y, z)) : 1; G[part].push(x - g[0] * d, y - g[1] * d, z - g[2] * d, g[0], g[1], g[2], (dark + (1 - dark) * s * s) * (.3 + .7 * fade), (s ? 1 : .3) * fade * (1 - Math.max(0, dot(g, E[1]) - .45) * thin)); }
  const one = area / Math.max(1, got), q = Math.sqrt(one) * 1.7;
  G.forEach((g, i) => { const w = new Float32Array(g.length / 8); for (let j = 0; j < w.length; j++) w[j] = g[j * 8 + 7]; const pick = chooser(w); if (w.length) F.add(pick.sum * one * 1.5 * (o.dd?.[i] ?? 1), (r) => { const j = pick.at(r()) * 8, n = [g[j + 3], g[j + 4], g[j + 5]], u = norm(Math.abs(n[1]) < .9 ? [n[2], 0, -n[0]] : [0, -n[2], n[1]]), v = cross(n, u), x = (r() - .5) * q, y = (r() - .5) * q; return { p: [g[j] + u[0] * x + v[0] * y, g[j + 1] + u[1] * x + v[1] * y, g[j + 2] + u[2] * x + v[2] * y], n, b: g[j + 6] }; }, { ...o, c: cols[i], b: (o.b ?? 1) * (o.bb?.[i] ?? 1) }); });
  return C;
}
// A line that gets dark behind the cones
function thread(F, P, C, o = {}) {
  if (o.smooth) P = curve(P, 12, o.close); else if (o.close) P = [...P, P[0]]; const Q = [P[0]]; for (let i = 0; i + 1 < P.length; i++) { const m = Math.max(1, Math.ceil(len(sub(P[i + 1], P[i])) / .012)); for (let k = 1; k <= m; k++) Q.push(mid(P[i], P[i + 1], k / m)); }
  const E = eyes(F), K = pack(C), s = Q.slice(1).map((p, i) => { const c = mid(p, Q[i]), v = seen(E, K, c[0], c[1], c[2], o.gap ?? .006); return v > .9 ? 1 : v > .3 ? .5 : 0; }), dark = o.dark ?? .06, put = (R, v) => { if (v || dark) F.line(R, { ...o, smooth: false, close: false, b: (o.b ?? 1) * (dark + (1 - dark) * v), d: (o.d ?? 1) * (v ? 1 : .4) }); };
  let run = [Q[0]]; for (let i = 0; i < s.length; i++) { run.push(Q[i + 1]); if (i + 1 === s.length || s[i + 1] !== s[i]) { put(run, s[i]); run = [Q[i + 1]]; } }
}
// ---------- people ----------
// parts: 0 skin (head, hands, feet), 1 trunk, 2 sleeves, 3 trousers, 4 gloves or shoes, 5 helmet
// wear: "gi" (wide sleeves and trousers), "tight"; m: muscles 1..1.4; glove: size of boxing gloves; bare: true shows arms as skin
const SKIN = 0, TOP = 1, ARM = 2, LEG = 3, GLOVE = 4, HAT = 5;
function cones(J, o) {
  const C = [], c = (a, b, x, y, p = 0) => C.push([a, b, x, y, p]), gi = o.wear === "gi", m = o.m || 1, w = gi ? 1.12 : 1, T = len(sub(J.neck, J.hip)), up = (k) => add(J.hip, J.up, k), wide = (p, k) => add(p, J.rt, k), belt = up(T * .36), rib = add(up(T * .70), J.fw, .004);
  c(add(J.lj, J.up, .004), add(J.rj, J.up, .004), .052 * w, .052 * w, gi ? TOP : LEG);
  for (const q of [-1, 1]) { c(wide(up(.03), q * .030), wide(belt, q * .022), .052 * w, .046 * w, TOP); c(wide(belt, q * .022), wide(rib, q * .040 * m), .046 * w, .050 * m * w, TOP); c(wide(rib, q * .040 * m), add(wide(up(T * .87), q * .058 * m), J.fw, -.004), .050 * m * w, .038 * m * w, TOP); }
  if (o.parka) c(up(.08), up(-.10), .072, .108, TOP);
  c(add(J.ls, J.rt, .012), add(J.rs, J.rt, -.012), .034 * w, .034 * w, TOP); c(add(J.neck, J.up, -.030), add(J.neck, J.up, .055), .032 * m, .026 * m);
  { const u = norm(sub(J.head, J.neck)), h = o.helmet === true ? 1.14 : o.helmet || 1, f = norm(add(o.look || J.fw, u, -dot(o.look || J.fw, u))), H = add(J.head, u, -.016); c(add(add(H, u, -.028), f, .012), add(H, u, .012), .036 * h, .050 * h, o.helmet ? HAT : SKIN); if (o.hair) { c(add(add(H, u, .020), f, -.010), add(add(H, u, -.004), f, -.016), .051, .046, HAT); if (o.tail) { const a = add(add(H, u, .020), f, -.062), b = add(add(H, o.tail, .11), f, -.085); c(a, mid(a, b, .5), .016, .024, HAT); c(mid(a, b, .5), b, .024, .008, HAT); } } }
  for (const s of ["l", "r"]) { const S = J[s + "s"], E = J[s + "e"], H = J[s + "h"], D = norm(sub(H, E)), A = J[s + "j"], K = J[s + "k"], F = J[s + "f"], t = J[s + "t"], bk = norm(add(sub(K, F), t, -1.1)), at = (x) => mid(E, H, x), ap = o.bare ? SKIN : ARM;
    if (gi) { c(S, E, .040, .036, ARM); c(E, at(.62), .034, .041, ARM); c(at(.5), H, .022, .017); } else { c(S, mid(S, E, .3), .036 * m, .034 * m, ap); c(mid(S, E, .3), E, .034 * m * m, .025, ap); c(E, at(.35), .025, .026 * m, ap); c(at(.35), H, .026 * m, .017, ap); }
    if (o.glove) c(add(H, D, .010), add(H, D, .042), .034 * o.glove, .044 * o.glove, GLOVE); else if (o.fist) c(add(H, D, .012), add(H, D, .034), .020, .023); else c(add(H, D, .012), add(H, D, .052), .020, .014);
    if (gi) { c(A, K, .062, .048, LEG); c(K, mid(K, F, .80), .046, .052, LEG); c(mid(K, F, .7), F, .028, .021); } else { const q = add(mid(K, F, .32), bk, .006); c(A, K, .056 * Math.sqrt(m), .036, LEG); c(K, q, .037, .040 * Math.sqrt(m), o.socks ? GLOVE : LEG); c(q, F, .040 * Math.sqrt(m), .021, o.socks ? GLOVE : LEG); }
    c(add(F, bk, .012), add(add(F, t, .075), norm(sub(F, K)), .022), o.shoes ? .026 : .021, o.shoes ? .021 : .017, o.shoes ? GLOVE : SKIN); }
  return C;
}
// Draws a person; returns joints and cones. o: skin, top, arm, leg, glove colour gc, hat; belt: colour; hide: cones of others in front
function man(F, pose, o = {}) {
  if (pose.look) o = { ...o, look: pose.look };
  const J = joints(pose), C = o.C || cones(J, { ...o, glove: o.glove }), gi = o.wear === "gi", top = o.top || WHITE; J.C = C;
  blob(F, C, { cols: [o.skin || CREAM, top, o.arm || top, o.leg || top, o.gc || CORAL, o.hat || top], hide: o.hide, n: o.n, dark: o.dark, b: o.b, d: o.d, bb: o.bb, dd: o.dd });
  const all = [...C, ...(o.hide || [])]; J.all = all;
  if (gi && o.cuffs !== false) for (const s of ["l", "r"]) { hoop(F, all, mid(J[s + "e"], J[s + "h"], .74), sub(J[s + "h"], J[s + "e"]), .0405, { c: o.arm || top, w: .002 }); hoop(F, all, mid(J[s + "k"], J[s + "f"], .97), sub(J[s + "f"], J[s + "k"]), .051, { c: o.leg || top, w: .002 }); }
  if (gi && !o.guard) { const a = (x, y, z) => add(add(add(J.hip, J.up, y), J.rt, x), J.fw, z), n = J.neck; for (const q of [-1, 1]) thread(F, [a(q * .034, .312, -.005), a(q * .036, .27, .048), a(q * .012, .20, .066), a(-q * .020, .125, .064)], all, { c: o.trim || top, w: .002, smooth: true, gap: .012 }); }
  if (o.parka) { const u = norm(sub(J.head, J.neck)); hoop(F, all, add(J.hip, J.up, -.105), J.up, .108, { c: CREAM, w: .010, d: 1.6, dark: 0 }); hoop(F, all, add(add(J.head, J.fw, .050), u, -.022), J.fw, .044, { c: CREAM, w: .010, d: 1.8, ax: .9, gap: .03 }); }
  if (o.mesh) { const u = norm(sub(J.head, J.neck)), f = norm(add(o.look || J.fw, u, -dot(o.look || J.fw, u))), s = cross(u, f), H = add(J.head, u, -.018), on = (a, b) => add(add(add(H, s, Math.sin(a) * Math.cos(b) * .066), u, Math.sin(b) * .076), f, Math.cos(a) * Math.cos(b) * .069 + .006), L = Array.from({ length: 13 }, (_, i) => i / 6 - 1); for (const q of [-.8, -.4, 0, .4, .8]) { thread(F, L.map((t) => on(q, t * .95)), all, { c: WHITE, w: .002, gap: .03 }); thread(F, L.map((t) => on(t, q)), all, { c: WHITE, w: .002, gap: .03 }); } }
  if (o.guard) { const a = (x, y, z) => add(add(add(J.hip, J.up, y), J.rt, x), J.fw, z); for (const [y, x] of [[.245, .10], [.02, .085]]) thread(F, [a(-x, y, .02), a(-x * .5, y, .062), a(x * .5, y, .062), a(x, y, .02)], all, { c: BLUE, w: .004, smooth: true, gap: .012 }); hoop(F, all, a(0, .14, .058), J.fw, .030, { c: CORAL, w: .007, d: 2, gap: .02 }); }
  if (o.belt) belt(F, J, all, o.belt, o);
  return J;
}
function hoop(F, C, at, n, R, o = {}) { n = norm(n); const a = norm(cross(Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], n)), b = cross(n, a), P = []; for (let i = 0; i < 40; i++) { const g = i / 40 * TAU; P.push(add(add(at, a, Math.cos(g) * R * (o.ax || 1)), b, Math.sin(g) * R * (o.bx || 1))); } thread(F, P, C, { gap: .012, ...o, close: true }); }
function belt(F, J, C, col, o = {}) { const at = add(J.hip, J.up, o.beltY ?? .085), a = (x, y, z) => add(add(add(at, J.rt, x), J.up, y), J.fw, z), e = { c: col, w: .004, gap: .012, d: 1.6 }; for (const y of [-.008, .008]) { const P = []; for (let i = 0; i < 40; i++) { const g = i / 40 * TAU; P.push(a(Math.cos(g) * .086, y, Math.sin(g) * .063)); } thread(F, P, C, { ...e, close: true }); }
  if (o.plain) return; const f = o.fly || [0, -1, 0], D = norm(f); for (const q of [-1, 1]) { const s = a(0, 0, .068), m = add(add(s, D, .07), J.rt, q * .028), t = add(add(add(s, D, .135), J.rt, q * .040), J.fw, .01); thread(F, [s, m, t], C, { ...e, smooth: true, w: .006, d: 1.8 }); } F.ball(.013, a(0, 0, .070), { c: col, b: 1 }); }

// Two people in a hold: each one hides the other where he is in front
function duo(F, [a, p], [b, q]) { const A = cones(joints(a), p), B = cones(joints(b), q); return [man(F, a, { ...p, C: A, hide: B }), man(F, b, { ...q, C: B, hide: A })]; }
// Cloth cut by a flat outline, H thick in the middle of its width
function cloth(F, P, H, o = {}) { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); let area = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; area += (p[0] * q[1] - q[0] * p[1]) / 2; }); const inside = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }, m = (x0 + x1) / 2, w = (x1 - x0) / 2; F.line(P, { close: true, w: .004, d: 1.6, ...o }); F.add(Math.abs(area) * 1.1 * (o.fill ?? 1), (r) => { for (let k = 0; k < 20; k++) { const x = x0 + (x1 - x0) * r(), y = y0 + (y1 - y0) * r(); if (inside(x, y)) return { p: [x, y, (o.z || 0) + H * Math.sqrt(Math.max(0, 1 - ((x - m) / w) ** 2)) * (r() < .75 ? 1 : -1)], b: .12 + .3 * r() }; } return null; }, { ...o, s: .9 }); }

// ---------- things ----------
const oval = (rx, rz, at, n = 60, from = 0, to = TAU) => Array.from({ length: n + 1 }, (_, i) => { const g = from + (to - from) * i / n; return [at[0] + Math.cos(g) * rx, at[1], at[2] + Math.sin(g) * rz]; });
const arc = (R, at, a, b, n = 24, z = 0) => Array.from({ length: n + 1 }, (_, i) => { const g = a + (b - a) * i / n; return [at[0] + Math.cos(g) * R, at[1] + Math.sin(g) * R, (at[2] || 0) + z]; });
const tatami = (F, y) => { for (const z of [.3, -.3]) F.line([[-.48, y, z], [.48, y, z]], { c: MINT }); for (const x of [-.48, 0, .48]) F.line([[x, y, -.3], [x, y, .3]], { c: MINT, b: .6 }); };
// Bends everything drawn inside: f gives a new place to every point
function warp(F, draw, f) { const n = F.parts.length; draw(); for (const p of F.parts.slice(n)) { const g = p.fn; p.fn = (r) => { const q = g(r); if (q) q.p = f(q.p); return q; }; } }
// A plate of a barbell or a dumbbell: a thick disc across the direction n. Its far side and far edges are hidden, so it stays a disc when it turns
function plate(F, R, w, at, n, c, o = {}) {
  n = norm(n); const e = norm(cross(Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], n)), f = cross(n, e), b = o.b ?? 1, D = o.d ?? 1;
  for (const s of [-1, 1]) {
    const p = add(at, n, s * w / 2), circle = (k, lean, q) => F.add(TAU * R * k * .055 * 1.15 * (q.d ?? 1) * D, (r) => { const g = r() * TAU, d = add(mul(e, Math.cos(g)), f, Math.sin(g)), j = () => (r() + r() - 1) * (q.w ?? .003); return { p: [0, 1, 2].map((i) => p[i] + d[i] * R * k + j()), n: norm(add(mul(d, lean), n, s)), soft: true, b: .6 + .4 * r() }; }, { c, line: true, b: b * (q.b ?? 1) });
    circle(1, 1.1, { d: 2.2 }); if (o.groove !== false) circle(.74, 0, { w: .002, b: .7 }); if (o.hub !== false) circle(.20, 0, { w: .002, b: .9, d: 1.4 });
    F.add(Math.PI * R * R * .7 * D, (r) => { const g = r() * TAU, q = Math.sqrt(r()) * R; return { p: add(add(p, e, Math.cos(g) * q), f, Math.sin(g) * q), n: mul(n, s) }; }, { c, b: b * .9 });
  }
  F.add(TAU * R * w * 1.1 * D, (r) => { const g = r() * TAU, d = add(mul(e, Math.cos(g)), f, Math.sin(g)); return { p: add(add(at, d, R), n, (r() - .5) * w), n: d }; }, { c, b }); if (F.caps) pp.solid(F, add(at, [0, 1, 0], -R * .9), add(at, [0, 1, 0], R * .9), w * .4);
}
// A thin pipe that hides what is behind it
function rod(F, a, b, R, c, o = {}) { F.cone(a, b, R, R, { c, d: 1.8, ...o }); if (F.caps) pp.solid(F, a, b, R * .8); }

// Moves, turns (z, then x, then y, as F.put) and scales a list of cones
function turn(C, [x, y, z = 0], { rx = 0, ry = 0, rz = 0, s = 1 } = {}) { const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz), f = ([a, b, c]) => { const p = a * cz - b * sz, q = a * sz + b * cz, v = q * cx - c * sx, w = q * sx + c * cx; return [x + (p * cy + w * sy) * s, y + v * s, z + (w * cy - p * sy) * s]; }; return C.map(([a, b, p, q, g]) => [f(a), f(b), p * s, q * s, g]); }
// Open pipe between two points: a cuff, a sleeve, a bag
function pipe(F, a, b, Ra, Rb, o = {}) { const t = norm(sub(b, a)), e = norm(cross(Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0], t)), f = cross(t, e), l = len(sub(b, a)); F.add(Math.PI * (Ra + Rb) * l, (r) => { const g = r() * TAU, u = r(), n = add(mul(e, Math.cos(g)), f, Math.sin(g)), R = Ra + (Rb - Ra) * u; return { p: add(add(a, t, l * u), n, R), n }; }, o); }

// A long sword: the guard is in the origin, the blade goes up
function blade(F, L, c) { const b = L * .78, g = L * .22; for (const q of [-1, 1]) F.line([[q * .018, 0, 0], [q * .013, b * .92, 0], [0, b, 0]], { c, w: .0025, d: 2 }); F.line([[0, .01, 0], [0, b * .7, 0]], { c, w: .0015, b: .6 }); F.sheet((u, v) => [(u - .5) * .034 * (1 - v * .3), v * b * .95, 0], .03, { c, flat: true, b: .5 }); F.cone([-.10, .0, 0], [.10, .0, 0], .010, .010, { c: AMBER }); F.cone([0, -.01, 0], [0, -g * .80, 0], .013, .010, { c: CORAL }); F.ball(.021, [0, -g * .92, 0], { c: AMBER }); }

export default { rules: [
  [/армрестл/i, "armwrestling"], [/фитбокс/i, "fitboxing"], [/бокс/i, "boxing"], [/джиу|не-ваза/i, "jiujitsu"], [/дзюдо|самбо/i, "judo"], [/спортивная борьба/i, "wrestling"], [/карат/i, "karate"], [/тхэквондо/i, "taekwondo"], [/мечев/i, "swords"], [/фехтован/i, "fencing"], [/единоборств/i, "martial"],
  [/гирев/i, "kettlebell"], [/пауэрлифт/i, "powerlifting"], [/тяж[её]лая атлетика/i, "weightlifting"], [/воркаут|воздушно-силов/i, "workout"], [/общая физическая/i, "pushups"], [/атлетическая гимнаст/i, "biceps"], [/фитнес.*кроссфит|кроссфит/i, "crossfit"], [/фитнес.*функц/i, "ropes"], [/^\s*фитнес\s*$/i, "fitness"], [/перетягивание/i, "tugofwar"], [/северное многоборье/i, "northern"],
], figures: {  // two gloves meet before the first round
  boxing(F) {
    const S = .66, glove = (q) => turn([[[-.045, .14, 0], [.05, .155, 0], .205, .200, 0], [[-.055, -.06, 0], [-.045, .12, 0], .160, .195, 0], [[0, -.24, 0], [-.04, -.08, 0], .118, .150, 0], [[.07, -.13, .06], [.215, -.04, .09], .070, .078, 1], [[.215, -.04, .09], [.262, .09, .08], .078, .062, 1]].map(([a, b, x, y, g]) => [[-a[0] * q, a[1], a[2]], [-b[0] * q, b[1], b[2]], x, y, g]), at(q), { rz: -q * .80, s: S }), at = (q) => [-q * .203, -.005, 0], A = glove(1), B = glove(-1), all = [...A, ...B];
    for (const [q, C, D, c] of [[1, A, B, CORAL], [-1, B, A, BLUE]]) { blob(F, C, { cols: [c, c], n: 5500, k: .022, hide: D }); const [a, b] = turn([[[0, -.47, 0], [0, -.27, 0], 1, 1]], at(q), { rz: -q * .80, s: S })[0]; pipe(F, a, b, .118, .088, { c: CREAM }); hoop(F, all, a, sub(b, a), .118, { c: CREAM, w: .006 }); hoop(F, all, b, sub(b, a), .090, { c: CREAM, w: .006 }); hoop(F, all, mid(a, b, .62), sub(b, a), .099, { c: CREAM, w: .003 }); }
    F.spark(.17, [0, .30, .05], 18, { c: GOLD });
    for (const y of [-.42, -.27, -.12]) thread(F, [[-.5, y, -.2], [.5, y, -.2]], all, { c: AMBER, b: .4, w: .004, dark: 0 });
  },
  // a punch at the bag
  fitboxing(F) { F.put([-.06, 0, 0], { s: 1 }, () => { pp.stage(F); const s = .92, at = [-.175, .0, 0], glove = (p) => { F.ball(.052, p, { c: CORAL, d: 1.7 }); pp.solid(F, p, p, .050); };
    const J = pp.person(F, { hip: [-.040, -.040, 0], neck: [.050, .255, 0], arch: [.006, .0, 0], face: [.80, -.05, .62], pel: [.7, 0, .7], hd: [.12, 1, 0], look: [1, 0, .40], rg: [.405, .245, .010], re: [0, -1, -.1], rp: [1, .05, .05], lg: [.150, .215, .175], le: [-.1, -1, .3], lp: [.2, 1, .1], fist: true, lf: [-.260, -.462, .03], rf: [.135, -.472, -.02], lk: [.5, .1, .9], rk: [1, .2, .4], lt: [.55, -.25, .8], rt: [1, 0, .35], size: s, at }, { n: 8500, hair: AMBER, wear: pp.wearing({ top: VIOLET, sleeve: 0, pants: VIOLET, leg: 1.72, shoes: WHITE, neck: .86, waist: .3 }) }); pp.pony(F, J, AMBER, [[-.05, .03, 0], [-.10, .0, 0], [-.13, -.07, 0], [-.13, -.13, 0]], .021); glove(J.rg); glove(J.lg);
    F.put([.33, .49, 0], { rz: .12 }, () => { const a = [0, -.20, 0], b = [0, -.84, 0]; pipe(F, a, b, .115, .115, { c: BLUE }); F.disc(.115, a, [0, 1, 0], { c: BLUE }); for (const y of [-.20, -.31, -.73, -.84]) F.ring(.115, [0, y, 0], [0, 1, 0], { c: CYAN, w: .005, d: 1.5 }); for (let i = 0; i < 4; i++) { const g = i / 4 * TAU + .5; F.line([[0, 0, 0], [Math.cos(g) * .11, -.2, Math.sin(g) * .11]], { c: CREAM, w: .003 }); } });
    F.spark(.12, [.255, .225, .06], 16, { c: GOLD }); F.line([[-.47, -.462, 0], [.16, -.462, 0]], { c: MINT, w: .0025, b: .8 });
  }); },
  // a jacket with a tied belt
  martial(F) {
    const H = .10, W = .24, z = (x) => H * Math.sqrt(Math.max(0, 1 - (x / W) ** 2)) + .012, on = (P, o) => F.line(P.map(([x, y]) => [x, y, z(x)]), o), body = [[-.085, .43], [-.23, .37], [-.225, .22], [-.205, .10], [-.195, -.06], [-.215, -.24], [-.235, -.45], [.235, -.45], [.215, -.24], [.195, -.06], [.205, .10], [.225, .22], [.23, .37], [.085, .43], [.05, .405], [0, .395], [-.05, .405]];
    cloth(F, body, H, { c: WHITE }); for (const q of [-1, 1]) cloth(F, [[.23, .37], [.36, .20], [.47, -.03], [.335, -.10], [.27, .02], [.212, .16]].map(([x, y]) => [x * q, y]), .05, { c: WHITE });
    const band = (P, w, o) => { for (const k of [-w, w]) on(P.map(([x, y]) => [x + k, y]), { c: WHITE, w: .003, d: 1.6, ...o }); }; band([[-.085, .405], [-.04, .22], [.04, .02], [.075, -.05]], .020); band([[.085, .405], [.045, .24], [.020, .14]], .020); band([[.09, -.12], [.13, -.45]], 0);
    for (const y of [-.045, -.105]) on(Array.from({ length: 21 }, (_, i) => [-.196 + i / 20 * .392, y]), { c: CORAL, w: .006, d: 2 }); F.add(.392 * .06 * 1.6, (r) => { const x = (r() - .5) * .39; return { p: [x, -.105 + r() * .06, z(x) - .002], b: .5 }; }, { c: CORAL });
    F.ell([.040, .034, .022], [0, -.075, z(0) + .012], { c: CORAL }); for (const [q, x1, y1] of [[-1, -.125, -.33], [1, .105, -.36]]) { const P = [[q * .012, -.10], [q * .055, -.18], [x1, y1]].map(([x, y]) => [x, y, z(x) + .02]), Q = curve(P, 10), n = Q.map((p) => [p[0] + .042, p[1] + .012, p[2]]); F.line([...Q, ...n.reverse()], { close: true, c: CORAL, w: .004, d: 1.6 }); F.sheet((u, v) => { const i = Math.min(Q.length - 1, Math.floor(u * Q.length)); return add(Q[i], [.042 * v, .012 * v, 0]); }, .014, { c: CORAL, flat: true, b: .6 }); }
  },
  // a fist goes through a stack of boards
  karate(F) { pp.stage(F);
    const J = pp.person(F, { man: true, gi: true, hip: [-.135, -.135, 0], neck: [.020, .115, .02], arch: [-.014, .010, 0], face: [.8, -.40, .62], pel: [.7, 0, .7], hd: [.35, 1, .05], look: [.8, -.6, .3], rg: [.300, -.115, .02], rp: [.25, -1, 0], re: [-.3, .5, -1], lg: [-.115, -.025, .125], le: [-1, .1, .1], lp: [.8, .3, .4], fist: true, lf: [-.415, -.472, .05], rf: [-.020, -.472, -.06], lk: [.2, .5, .8], rk: [1, .2, .5], lt: [.3, 0, 1], rt: [1, 0, .4], size: .98, at: [-.045, .030, 0] }, { hair: AMBER, wear: pp.wearing({ top: WHITE, sleeve: 1.56, pants: WHITE, leg: 1.88, neck: .97 }) });
    pp.cuffs(F, J, WHITE); pp.lapel(F, J, WHITE); pp.belt(F, J, CORAL, { fly: [-.35, -1, .2] });
    for (const x of [.105, .445]) F.box([.06, .20, .20], [x, -.365, 0], { c: BLUE, b: .8 });
    for (let i = 0; i < 4; i++) { const y = -.243 + i * .036, d = .070 + i * .016; for (const q of [-1, 1]) F.put([.275 + q * .118, y - d * .30, 0], { rz: q * d * 2.4 }, () => F.box([.20, .020, .19], [0, 0, 0], { c: AMBER, edge: .75 })); }
    F.flow([[.180, .455, .05], [.235, .26, .05], [.262, .03, .05]], { c: CORAL, w: .022, tail: true, speed: .8, smooth: true }); F.spark(.12, [.275, -.115, .05], 16, { c: GOLD });
  },
  // a high side kick
  taekwondo(F) { pp.stage(F); const s = .93, at = [-.055, .010, 0];
    const J = pp.person(F, { man: true, gi: true, hip: [-.005, -.005, 0], neck: [-.175, .240, .02], arch: [.010, 0, .006], face: [.45, .20, .88], pel: [.35, .1, .95], hd: [-.30, 1, .05], look: [.9, .15, .55], rf: [.335, .345, .050], rk: [-.5, 1, .4], rt: [-.05, 1, .15], lf: [-.045, -.470, 0], lk: [-.3, 0, 1], lt: [-.75, 0, .65], lg: [-.395, .065, .06], le: [-.6, -.7, -.3], lp: [-.5, .4, .3], rg: [.010, .165, .165], re: [.4, -1, .1], rp: [-.1, 1, .2], fist: true, size: s, at }, { n: 9000, hair: BLUE, low: -.55, tilt: .1, wear: (p, t) => p === "T" ? (t < .08 || t > .90 ? WHITE : BLUE) : p === "A" ? (t < 1.56 ? WHITE : CREAM) : p === "L" ? (t < 1.88 ? WHITE : CREAM) : CREAM });
    pp.cuffs(F, J, WHITE); pp.belt(F, J, CORAL, { plain: true, h: .02 }); { const S = J.spine[4], c = add(S[0], J.f0, .072 * s); F.ring(.026, c, J.f0, { c: CORAL, w: .005, d: 2.4 }); }
    F.flow([...arc(.50, [-.055, .0], -1.25, .64, 20)], { c: CORAL, w: .028, tail: true, speed: .9, smooth: true }); F.line(pp.oval(.20, -.095, -.462, 0, .4), { c: BLUE, close: true, w: .003, b: .8 });
  },
  // a throw over the back
  judo(F) {
    F.put([-.045, -.062, 0], { s: .735 }, () => duo(F,
      [{ hip: [-.14, -.12, 0], neck: [.14, -.01, 0], face: [.5, -.8, .15], head: [.24, -.03, .04], rh: [.36, -.04, -.03], lh: [.33, -.16, .12], lf: [-.16, -.53, .11], rf: [.02, -.53, -.11], lk: [1, 0, .3], rk: [1, 0, -.1], lt: [1, 0, .3], rt: [1, 0, -.2] }, { wear: "gi", top: BLUE, belt: CORAL, hat: AMBER, hair: true, fist: true, n: 3200 }],
      [{ hip: [.02, .20, 0], neck: [.30, .10, 0], face: [-.4, -.9, 0], lh: [.30, -.18, .15], rh: [.52, -.12, -.04], lf: [-.34, .50, .08], rf: [-.08, .66, -.08], lk: [.6, .4, .3], rk: [-1, -.2, 0], lt: [-.5, .8, 0], rt: [.2, 1, 0], head: [.40, .03, .02] }, { wear: "gi", top: WHITE, belt: AMBER, hat: AMBER, hair: true, n: 3400, fly: [-.3, -1, .4] }]));
    F.flow([[-.46, .02, .0], [-.40, .32, .0], [-.10, .47, 0], [.28, .40, .0], [.46, .08, .0], [.42, -.22, 0]], { c: GOLD, w: .022, tail: true, speed: .7, smooth: true });
    tatami(F, -.475);
  },
  // the guard: a fight on the floor, legs are locked around the waist
  jiujitsu(F) { F.put([.045, .03, 0], { s: .91 }, () => { pp.stage(F).put([-.035, .165, 0], { s: 1.10, ry: -.14 }, () => {
    const T = pp.person(F, { man: true, gi: true, hip: [-.235, -.225, 0], neck: [-.035, -.005, 0], arch: [-.016, .014, 0], face: [.75, -.7, .10], hd: [.55, 1, 0], look: [1, -.7, .3], lg: [.165, -.315, .075], rg: [.150, -.320, -.080], le: [-.4, -.3, 1], re: [-.4, -.3, -1], fist: true, lf: [-.420, -.478, .13], rf: [-.420, -.478, -.13], lk: [.9, -1, .4], rk: [.9, -1, -.4], lt: [-1, -.1, 0], rt: [-1, -.1, 0] }, { n: 5500, hair: AMBER, wear: pp.wearing({ top: BLUE, sleeve: 1.56, pants: BLUE, leg: 1.88, neck: .97 }) }); pp.cuffs(F, T, BLUE); pp.belt(F, T, VIOLET, { plain: true });
    const B = pp.person(F, { man: true, gi: true, hip: [.010, -.415, 0], neck: [.300, -.425, 0], arch: [0, -.006, 0], face: [0, 1, .05], hd: [1, .22, 0], look: [-.4, 1, .3], rg: [.045, -.135, .115], lg: [.020, -.085, -.06], re: [.6, .2, .9], le: [.6, .4, -.8], fist: true, rf: [-.385, -.150, .010], lf: [-.390, -.115, -.030], rk: [.2, 1, .75], lk: [.2, 1, -.75], rt: [-1, .5, -.1], lt: [-1, .5, .1] }, { n: 5500, hair: CORAL, wear: pp.wearing({ top: WHITE, sleeve: 1.56, pants: WHITE, leg: 1.88, neck: .97 }) }); pp.cuffs(F, B, WHITE); pp.belt(F, B, CORAL, { plain: true }); });
    for (const z of [.26, -.26]) F.line([[-.48, -.392, z], [.48, -.392, z]], { c: MINT, w: .003, d: 1.4 }); for (const x of [-.48, 0, .48]) F.line([[x, -.392, -.26], [x, -.392, .26]], { c: MINT, b: .7 });
  }); },
  // two wrestlers in a clinch
  wrestling(F) { pp.stage(F); const s = .96, at = [0, -.465 + .5 * s, 0];
    for (const [q, c] of [[1, BLUE], [-1, CORAL]]) { const near = q < 0 ? "l" : "r", far = q < 0 ? "r" : "l", k = q > 0 ? .010 : 0;
      const J = pp.person(F, { man: true, m: 1.18, hip: [q * .325, -.075, 0], neck: [q * (.112 + k), .135 - k, q * -.012], arch: [q * .016, .020, 0], face: [-q * .8, -.6, 0], pel: [-q, -.1, 0], hd: [-q * .62, .80, 0], look: [-q, -.25, .25],
        [near + "h"]: q < 0 ? [.150, .165, .075] : [-.075, .035, .125], [near + "e"]: q < 0 ? [-.2, -1, .7] : [.3, -1, .5], [near + "p"]: [-q, q < 0 ? .1 : .3, -.1], [far + "h"]: q < 0 ? [.090, .010, -.100] : [-.130, .175, -.070], [far + "e"]: [0, -1, -.6], [far + "p"]: [-q, 0, 0],
        [near + "f"]: [q * .185, -.472, .095], [far + "f"]: [q * .455, -.452, -.085], [near + "k"]: [-q, .3, .35], [far + "k"]: [-q, .2, -.2], [near + "t"]: [-q, 0, .15], [far + "t"]: [-q * .9, -.4, 0], size: s, at }, { hair: AMBER, n: 7500, wear: pp.wearing({ top: c, sleeve: 0, pants: c, leg: .50, neck: .84, shoes: WHITE, sock: 1.66, socks: WHITE }) }); void J; }
    for (const [R, b] of [[.49, 1], [.43, .5]]) F.line(pp.oval(R, 0, -.468, 0, .42), { c: AMBER, b, w: .003, close: true, d: 1.4 });
  },
  // a lunge, the foil bends on the hit
  fencing(F) { pp.stage(F).put([-.085, -.078, 0], { s: .75, ry: -.24 }, () => { const MESH = "#7ee6ff";
    const J = pp.person(F, { man: true, hip: [-.045, -.205, 0], neck: [.030, .082, 0], arch: [-.006, 0, .006], face: [.55, 0, 1], pel: [.4, 0, 1], hd: [.12, 1, 0], look: [1, .02, .45], rg: [.410, .120, .060], re: [0, -1, .1], rp: [1, .10, 0], lh: [-.250, .255, -.05], le: [-1, -.2, 0], lp: [-.1, 1, .1], fist: "r", rf: [.225, -.470, .04], lf: [-.515, -.455, -.04], rk: [.4, 1, .3], lk: [-.1, 1, .3], rt: [1, 0, .15], lt: [-.35, -.05, 1] }, { n: 9000, hair: MESH, low: -3, wear: (p, t) => p === "H" ? MESH : p === "L" && t > 1.93 || p === "A" && t > 1.95 ? CREAM : WHITE });
    const e = J.look, side = norm(cross([0, 1, 0], e)), at = (a, y, k = .050) => add([0, 1, 2].map((i) => J.head[i] + e[i] * Math.cos(a) * k + side[i] * Math.sin(a) * k), [0, 1, 0], y); // the mesh of the mask
    for (let i = -3; i <= 3; i++) F.line(Array.from({ length: 7 }, (_, j) => at(i * .30, .036 - j * .014, .054 - .010 * Math.abs(j - 3) / 3)), { c: WHITE, w: .0014, d: 1.6 }); for (let j = 0; j < 5; j++) F.line(Array.from({ length: 9 }, (_, i) => at((i / 4 - 1) * .95, .034 - j * .019, .055)), { c: WHITE, w: .0014, d: 1.6 });
    pp.belt(F, J, WHITE, { plain: true, h: .02 }); const h = add(J.rg, [.045, .012, 0]); F.disc(.040, h, [1, .1, 0], { c: GOLD, b: .8 }); F.ring(.040, h, [1, .1, 0], { c: GOLD, w: .005, d: 1.5 });
    F.line([h, [.55, .250, .05], [.67, .320, .04], [.755, .270, .03], [.785, .165, .03]], { c: WHITE, w: .0032, smooth: true, d: 2 }); F.spark(.095, [.785, .155, .03], 16, { c: CORAL }); });
    for (const z of [-.16, .16]) F.line([[-.48, -.425, z], [.48, -.425, z]], { c: BLUE, b: .9, w: .0025 }); F.line([[.36, -.425, -.16], [.36, -.425, .16]], { c: BLUE, b: .9, w: .0025 });
  },
  // a helm under two crossed steel swords
  swords(F) {
    F.put([0, -.19, 0], { s: .98 }, () => {
      const at = (g, v) => { const f = Math.sin(g), w = v < .55 ? .150 + .022 * v / .55 : .172 - .055 * ((v - .55) / .45) ** 1.6; return [Math.cos(g) * w * (.94 + .06 * v), -.19 + v * .40 - (f > 0 ? .07 * f ** 3 * (1 - v) ** 2 : 0), f * w * 1.15]; }, half = Math.PI / 2;
      F.sheet((u, v) => { const g = u * TAU, p = at(g, v); if (Math.abs(v - .60) < .034 && p[2] > .03 && Math.abs(g - half) > .09) return null; return p; }, .30, { c: BLUE, two: false, flip: true, b: .9 });
      const L = (f, o) => F.line(Array.from({ length: 41 }, (_, i) => f(i / 40)), o); for (const v of [.60 - .036, .60 + .036]) L((t) => at(Math.PI * (.06 + .88 * t), v), { c: AMBER, w: .004, d: 1.8 }); L((t) => add(at(half, t), [0, 0, .004]), { c: AMBER, w: .008, d: 1.8 }); L((t) => at(Math.PI * (-.12 + 1.24 * t), 0), { c: CYAN, w: .004, d: 1.4 }); L((t) => at(TAU * t, 1), { c: CYAN, w: .004 }); F.sheet((u, v) => { const p = at(u * TAU, 1); return [p[0] * v, p[1] + .035 * (1 - v * v), p[2] * v]; }, .09, { c: CYAN, flat: true, b: .45 });
      for (const q of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) F.ball(.008, at(half - q * (.30 + i * .20), .14 + j * .11), { c: AMBER, b: 1, d: 3 }); });
    for (const q of [-1, 1]) F.put([-q * .372, -.255, .02 - q * .02], { rz: -q * .575 }, () => blade(F, 1.08, q > 0 ? CYAN : WHITE));
    F.spark(.17, [0, .32, .02], 24, { c: GOLD });
  },
  // two weights
  kettlebell(F) {
    const H = Array.from({ length: 15 }, (_, i) => { const g = Math.PI * (-.22 + 1.44 * i / 14), c = Math.cos(g), d = Math.sin(g); return [Math.sign(c) * Math.abs(c) ** .75 * .150, .305 + Math.sign(d) * Math.abs(d) ** .75 * .125, 0]; }), bell = (at, s, rz) => turn([[[0, -.01, 0], [0, .01, 0], .250, .25, 0], ...H.slice(1).map((p, i) => [H[i], p, i ? .038 : .050, i < 13 ? .038 : .050, 0])], at, { rz, s }), A = bell([.185, -.17, .02], 1.08, 0), B = bell([-.285, -.13, -.02], .76, .10);
    blob(F, A, { cols: [CORAL], n: 6500, k: .022 }); blob(F, B, { cols: [MINT], n: 5000, k: .018, hide: A, dark: 0 });
    const text = (t, size, [x, y, z], R) => warp(F, () => F.text(t, size, [x, y, 0], { c: CREAM, d: 1.4 }), ([a, b, c]) => [a, b, z + .003 + c + Math.sqrt(Math.max(0, R * R - (a - x) ** 2 - (b - y) ** 2))]); text("32", .23, [.185, -.17, .02], .27); text("16", .16, [-.285, -.13, -.02], .19);
  },
  // a deep squat under a bending bar
  powerlifting(F) { pp.stage(F).put([0, .060, 0], { s: .92, ry: -.24 }, () => {
    const bar = (x) => [x, .042 - x * x * .20, -.040], J = pp.person(F, { man: true, m: 1.18, hip: [0, -.255, -.115], neck: [0, .030, -.010], arch: [0, 0, .016], face: [0, .15, 1], hd: [0, 1, .16], look: [0, .1, 1], lg: [-.235, .030, -.020], rg: [.235, .030, -.020], lp: [-.1, 1, 0], rp: [.1, 1, 0], le: [-.4, -1, -.4], re: [.4, -1, -.4], fist: true, lf: [-.190, -.535, .01], rf: [.190, -.535, .01], lk: [-1, .4, .9], rk: [1, .4, .9], lt: [-.6, 0, 1], rt: [.6, 0, 1] }, { hair: AMBER, wear: pp.wearing({ top: BLUE, sleeve: .30, pants: BLUE, leg: .60, shoes: WHITE, sock: 1.35, socks: WHITE, neck: .92 }) }); pp.belt(F, J, CORAL, { plain: true, h: .095 });
    F.line(Array.from({ length: 41 }, (_, i) => bar(-.555 + i / 40 * 1.11)), { c: WHITE, w: .0065, d: 2.2 }); for (const q of [-1, 1]) for (const [x, c, R] of [[.385, CORAL, .175], [.432, CORAL, .175], [.472, GOLD, .125]]) plate(F, R, .036, bar(q * x), [q, -x * .4, 0], c); });
    F.line([[-.42, -.462, .10], [.42, -.462, .10]], { c: AMBER, w: .003, d: 1.6 }); F.line([[-.38, -.462, -.16], [.38, -.462, -.16]], { c: AMBER, w: .002, b: .6 });
  },
  // the bar is over the head
  weightlifting(F) { pp.stage(F).put([0, -.095, 0], { s: .72, ry: .26 }, () => {
    const y = .600, J = pp.person(F, { man: true, m: 1.14, hip: [0, -.020, 0], neck: [0, .276, .014], arch: [0, 0, .012], look: [0, .12, 1], lg: [-.225, y, 0], rg: [.225, y, 0], lp: [-.1, 1, 0], rp: [.1, 1, 0], le: [-1, 0, -.2], re: [1, 0, -.2], fist: true, lf: [-.170, -.472, .02], rf: [.170, -.472, .02], lk: [-.6, .1, 1], rk: [.6, .1, 1], lt: [-.5, 0, 1], rt: [.5, 0, 1] }, { hair: AMBER, wear: pp.wearing({ top: CORAL, sleeve: 0, pants: CORAL, leg: .55, shoes: WHITE, sock: 1.62, socks: WHITE, neck: .86 }) }); pp.belt(F, J, WHITE, { plain: true, h: .095 });
    rod(F, [-.655, y, -.004], [.655, y, -.004], .0085, WHITE); for (const q of [-1, 1]) { plate(F, .185, .040, [q * .475, y, 0], [q, 0, 0], GREEN); plate(F, .185, .040, [q * .530, y, 0], [q, 0, 0], BLUE); plate(F, .10, .022, [q * .575, y, 0], [q, 0, 0], GOLD); }
    }); F.line([[-.40, -.460, .10], [.40, -.460, .10]], { c: AMBER, w: .003, d: 1.6 }); F.line([[-.36, -.460, -.16], [.36, -.460, -.16]], { c: AMBER, w: .002, b: .6 });
  },
  // a human flag on a pole
  workout(F) { pp.stage(F); const X = -.385, pole = (a, b) => rod(F, a, b, .0115, AMBER);
    pole([X, -.46, 0], [X, .45, 0]); pole([.455, -.46, 0], [.455, .45, 0]); pole([-.47, .45, 0], [.48, .45, 0]);
    pp.person(F, { man: true, m: 1.12, hip: [0, .010, 0], neck: [.012, .310, 0], face: [0, 0, 1], look: [-.35, .1, 1], hd: [.10, 1, .05], rg: [.330, .530, .018], lg: [-.300, .530, .018], rp: [.2, 1, 0], lp: [-.2, 1, 0], re: [0, .2, -1], le: [0, -.2, -1], fist: true, rf: [.185, -.440, .02], lf: [-.110, -.462, -.02], rk: [.2, 0, 1], lk: [-.2, 0, 1], rt: [.35, -1, .1], lt: [-.2, -1, .1], rz: Math.PI / 2, size: .72, at: [X + .530 * .72, -.02, 0] }, { hair: AMBER, n: 6500, wear: pp.wearing({ top: CORAL, sleeve: 0, pants: BLUE, leg: 1.80, shoes: WHITE, neck: .88 }) });
    F.line([[-.47, -.462, .12], [.48, -.462, .12]], { c: MINT, w: .002, b: .8 }); F.line([[-.47, -.462, -.12], [.48, -.462, -.12]], { c: MINT, w: .002, b: .6 });
  },
  // push-ups against the clock
  pushups(F) { pp.stage(F);
    pp.person(F, { man: true, m: 1.08, hip: [-.030, -.225, 0], neck: [.262, -.150, 0], arch: [0, -.006, 0], face: [.2, -1, 0], hd: [1, .28, 0], look: [.6, -1, 0], lh: [.262, -.476, .125], rh: [.262, -.476, -.125], le: [-.6, .3, 1], re: [-.6, .3, -1], lp: [1, -.12, .1], rp: [1, -.12, -.1], lf: [-.505, -.400, .045], rf: [-.505, -.400, -.045], lk: [0, -1, .2], rk: [0, -1, -.2], lt: [.45, -1, 0], rt: [.45, -1, 0], ry: -.22, size: 1.04, at: [.045, .045, 0] }, { hair: AMBER, n: 8000, wear: pp.wearing({ top: MINT, sleeve: .40, pants: BLUE, leg: .55, shoes: WHITE }) });
    pp.mat(F, .94, .34, BLUE);
    const c = [-.235, .215, -.06], R = .205, at = (g, r) => [c[0] + Math.cos(g) * r, c[1] + Math.sin(g) * r, c[2]]; F.ring(R, c, [0, 0, 1], { c: AMBER, w: .006, d: 1.8 }); F.ring(R * .90, c, [0, 0, 1], { c: AMBER, w: .002, b: .5 }); for (let i = 0; i < 12; i++) { const g = i / 12 * TAU; F.line([at(g, R * (i % 3 ? .78 : .68)), at(g, R * .86)], { c: AMBER, w: .003, d: 1.6, b: i % 3 ? .6 : 1 }); }
    F.box([.042, .034, .03], [c[0], c[1] + R + .024, c[2]], { c: AMBER }); F.line([at(-1.95, .03), at(1.19, R * .66)], { c: CORAL, w: .005, d: 2.2 }); F.ball(.012, c, { c: CORAL, d: 3 }); F.flow(arc(R * .52, c, Math.PI * 1.0, .42 * Math.PI, 16), { c: CORAL, w: .010, tail: true, speed: .6 });
  },
  // a big arm with a dumbbell
  biceps(F) { pp.stage(F);
    const X = .150, Y = .245, cap = (a, b, R, Q = R) => pp.solid(F, a, b, R, Q);
    F.put([0, 0, 0], {}, () => skin(F, "biceps", [
      { tag: "a", k: .06, p: [[-.60, -.115, -.01, .135, .12], [-.47, -.105, 0, .140, .13], [-.33, -.125, 0, .118, .11], [-.18, -.160, 0, .104, .10], [-.04, -.205, 0, .092, .09], [.09, -.260, 0, .076, .075], [.165, -.285, 0, .066, .068]] },
      { tag: "a", k: .05, p: [[-.27, -.080, .01, .070, .07], [-.14, -.045, .015, .098, .088], [-.03, -.095, .01, .086, .08], [.06, -.175, .005, .050, .05]] },
      { tag: "a", k: .04, p: [[.165, -.285, 0, .066, .068], [.212, -.185, 0, .080, .080], [.205, -.070, 0, .072, .072], [.182, .040, 0, .053, .056], [.166, .120, 0, .043, .050], [.156, .175, 0, .048, .052]] },
    ], { n: 9000, dense: 1.1, c: CREAM, paint: (t, x) => [CREAM, x < -.36 ? Math.max(.02, (x + .50) / .16) : 1] }));
    for (const [a, b, R] of [[[-.40, -.12, 0], [0, -.20, 0], .10], [[.17, -.27, 0], [.21, -.12, 0], .07], [[.20, -.07, 0], [.16, .15, 0], .048]]) cap(a, b, R);
    const fing = Array.from({ length: 4 }, (_, i) => { const x = X - .069 + i * .046; return [[x, Y - .050, .040], [x + .002, Y + .034, .044], .0225, .0235, 0]; }); fing.push([[X - .062, Y - .078, .040], [X + .045, Y - .066, .066], .024, .020, 0]); blob(F, fing, { cols: [CREAM], n: 3000, k: .008, d: 1.6 }); for (const [a, b, R] of fing) cap(a, b, R);
    F.line(curve([[-.225, .005, .10], [-.245, -.055, .115], [-.215, -.120, .11]], 8), { c: WHITE, w: .002, b: .6 }); F.line(curve([[.165, -.150, .075], [.185, -.075, .08], [.175, .010, .065]], 8), { c: WHITE, w: .002, b: .5 });
    F.put([X, Y, 0], { rz: .04 }, () => { rod(F, [-.10, 0, 0], [.10, 0, 0], .014, WHITE); for (const q of [-1, 1]) { for (const [x, R, w, c] of [[.140, .150, .050, CORAL], [.194, .150, .050, CORAL], [.243, .110, .040, AMBER]]) plate(F, R, w, [q * x, 0, 0], [q, 0, 0], c, { hub: x > .24 }); F.cone([q * .26, 0, 0], [q * .29, 0, 0], .018, .018, { c: WHITE, d: 2 }); } });
    F.flow(arc(.36, [.165, -.285], -.12 * Math.PI, .30 * Math.PI, 20, -.02), { c: GOLD, w: .012, tail: true, speed: .5 });
  },
  // a heart with a dumbbell and a pulse
  fitness(F) { F.put([.035, 0, 0], { s: 1 }, () => {
    const H = Array.from({ length: 80 }, (_, i) => { const t = i / 80 * TAU; return [.0262 * 16 * Math.sin(t) ** 3, .0262 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + .15, -.05]; }); F.line(H, { close: true, c: CORAL, w: .007, d: 1.8 }); F.flow([...H, H[0]], { c: PINK, w: .010, speed: .25, b: .8 });
    F.put([0, .165, .0], { rz: .42, ry: .12, s: .80 }, () => { F.cone([-.36, 0, 0], [.36, 0, 0], .020, .020, { c: WHITE }); for (const q of [-1, 1]) for (const [x, R] of [[.18, .15], [.245, .15], [.305, .105]]) plate(F, R, .045, [q * x, 0, 0], [1, 0, 0], CYAN, { hub: false, b: .8 }); });
    const P = [[-.5, -.395], [-.24, -.395], [-.20, -.36], [-.16, -.395], [-.10, -.395], [-.07, -.43], [-.02, -.27], [.04, -.48], [.08, -.395], [.16, -.395], [.20, -.35], [.25, -.395], [.5, -.395]].map(([x, y]) => [x, y, .05]); F.line(P, { c: AMBER, w: .003, b: .7 }); F.flow(P, { c: GOLD, w: .012, speed: 1.1 });
  }); },
  // a huge tyre is lifted by its edge
  crossfit(F) { F.put([-.05, .05, 0], { s: 1 }, () => { pp.stage(F); F.put([.03, 0, 0], { ry: .24 }, () => {
    const a = .66, R = .215, r = .080, u = [-Math.cos(a), Math.sin(a), 0], n = [Math.sin(a), Math.cos(a), 0], m = add([.455, -.455, 0], u, R + r), P = (g, h, k = 1) => add(add(add(m, u, Math.cos(g) * (R + r * k * Math.cos(h))), [0, 0, 1], Math.sin(g) * (R + r * k * Math.cos(h))), n, r * k * 1.25 * Math.sin(h));
    const s = .92, at = [-.205, -.46 + .5 * s, 0], to = (p) => mul(sub(p, at), 1 / s), J = pp.person(F, { man: true, m: 1.16, hip: [-.165, -.125, 0], neck: [.030, .100, 0], arch: [-.010, .012, 0], face: [.8, -.6, .12], pel: [1, .1, .1], hd: [.62, .80, 0], look: [1, -.05, .25], lg: to(P(.42, -.75, 1.05)), rg: to(P(-.42, -.75, 1.05)), le: [-.3, .2, 1], re: [-.3, .2, -1], lp: [.35, -1, 0], rp: [.35, -1, 0], fist: true, lf: [.065, -.470, .11], rf: [-.215, -.470, -.10], lk: [1, .3, .3], rk: [1, .3, -.3], lt: [1, 0, .2], rt: [1, 0, -.1], size: s, at }, { hair: AMBER, n: 7000, wear: pp.wearing({ top: CORAL, sleeve: 0, pants: VIOLET, leg: .60, shoes: WHITE, sock: 1.70, socks: WHITE, neck: .90 }) }); void J;
    for (let i = 0; i < 24; i++) { const g = i / 24 * TAU; pp.solid(F, P(g, 0, 0), P(g + TAU / 24, 0, 0), r * .75, r * .75, .2); }
    F.sheet((x, y) => P(x * TAU, y * TAU), 4 * Math.PI ** 2 * R * r * .7, { c: BLUE, two: false }); const ring = (h, c, w) => { const Q = Array.from({ length: 61 }, (_, i) => P(i / 60 * TAU, h)); F.add(TAU * R * .055 * 1.5, (q) => { const i = Math.floor(q() * 60), t = q(), p = mid(Q[i], Q[i + 1], t), g = (i + t) / 60 * TAU, N = norm(sub(P(g, h), P(g, h, 0))); return { p: p.map((v) => v + (q() + q() - 1) * w), n: N, soft: true, b: .6 + .4 * q() }; }, { c, line: true }); };
    for (const h of [-.9, .9, 2.4, -2.4]) ring(h, BLUE, .003); for (let i = 0; i < 28; i++) { const g = i / 28 * TAU, L = [P(g, -.9), P(g + .10, 0), P(g, .9)], N = norm(sub(P(g, 0), P(g, 0, 0))); F.add(.30 * .055, (q) => { const k = q() < .5 ? 0 : 1, p = mid(L[k], L[k + 1], q()); return { p: p.map((v) => v + (q() + q() - 1) * .0035), n: N, soft: true, b: .6 + .4 * q() }; }, { c: CYAN, line: true, d: 1.4 }); } });
    F.line([[-.47, -.462, .14], [.47, -.462, .14]], { c: AMBER, w: .002, b: .7 }); F.flow([[.10, -.02, .0], [.17, .16, 0], [.30, .24, 0], [.43, .19, 0]], { c: GOLD, w: .012, smooth: true, tail: true, speed: .5 });
  }); },
  // waves run along two heavy ropes
  ropes(F) { pp.stage(F).put([-.215, .0, 0], { ry: -.22, s: .93 }, () => { const lg = [.150, .190, .115], rg = [.175, -.060, -.115];
    const J = pp.person(F, { hip: [-.165, -.150, 0], neck: [-.015, .108, 0], arch: [-.010, .012, 0], face: [.9, -.35, .1], pel: [1, -.2, 0], hd: [.35, 1, 0], look: [1, -.05, .15], lg, rg, le: [-.2, -1, .5], re: [-.4, -1, -.3], lp: [.7, .8, 0], rp: [1, -.1, 0], fist: true, lf: [-.045, -.472, .125], rf: [-.075, -.472, -.115], lk: [1, .2, .3], rk: [1, .2, -.3], lt: [1, 0, .25], rt: [1, 0, -.2] }, { n: 7500, hair: AMBER, wear: pp.wearing({ top: VIOLET, sleeve: 0, pants: VIOLET, leg: 1.55, shoes: WHITE, neck: .88 }) }); pp.pony(F, J, AMBER, [[-.05, .05, 0], [-.11, .05, 0], [-.16, .0, 0], [-.18, -.05, 0]], .021);
    for (const [q, c, h] of [[1, AMBER, lg], [-1, CYAN, rg]]) { const P = Array.from({ length: 80 }, (_, i) => { const t = i / 79, e = (1 - t) ** 1.2 * Math.min(1, t * 5); return [h[0] + t * (.735 - h[0]), h[1] * (1 - t) ** 2 - .465 * (1 - (1 - t) ** 1.6) + Math.sin(t * 17 + (q > 0 ? 1.57 : -1.57)) * .19 * e, h[2] * (1 - t * .7)]; }); F.tube(P, .014, { c, smooth: false }); F.flow(P, { c, w: .012, speed: 1.1 }); }
    F.line([[-.27, -.500, .20], [.74, -.500, .20]], { c: MINT, w: .0025, b: .8 }); }); },
  // two teams lean back on a rope
  tugofwar(F) { pp.stage(F); const s = .60, y0 = -.36, y = y0 + (.5 + .070) * s;
    for (const q of [-1, 1]) for (const [x, z] of [[.022, .055], [.148, .020]]) { const c = q < 0 ? CORAL : BLUE, near = [q * .125, .070, -z / s], far = [q * .215, .070, -z / s], front = [0, -.468, -.045], back = [q * .15, -.468, .045], P = { hip: [q * .305, -.085, 0], neck: [q * .475, .162, 0], arch: [q * .004, -.004, 0], face: [-q, .60, .28], hd: [q * .10, 1, 0], look: [-q, .1, .35], lf: q > 0 ? front : back, rf: q > 0 ? back : front, lk: [-q * .3, 1, .1], rk: [-q * .3, 1, .1], lt: [-q, .45, 0], rt: [-q, .45, 0], lg: q > 0 ? near : far, rg: q > 0 ? far : near, lp: [-q, -.1, 0], rp: [-q, -.1, 0], le: [0, -1, 0], re: [0, -1, 0], man: true, m: 1.08, fist: true, size: s, at: [q * x, y0 + .5 * s, z] };
      pp.person(F, P, { n: 3000, hair: AMBER, wear: pp.wearing({ top: c, sleeve: .45, pants: c, leg: .55, shoes: WHITE }) }); }
    const wave = (x, p) => [x, y + Math.sin(x * 88 + p) * .0105, Math.cos(x * 88 + p) * .0105]; for (const p of [0, Math.PI]) F.line(Array.from({ length: 220 }, (_, i) => wave(-.49 + i / 219 * .98, p)), { c: CREAM, w: .0022, d: 1.4 }); F.tube([[-.49, y, 0], [.49, y, 0]], .009, { c: AMBER, smooth: false, d: 1.2 });
    F.sheet((u, v) => [(u - .5) * .055 * (1 - .15 * v), y - .012 - v * .15, .02 + Math.sin(u * 4 + v * 3) * .008], .024, { c: CORAL, d: 1.6 }); F.line([[-.028, y - .012, .02], [-.024, y - .162, .02], [.024, y - .162, .02], [.028, y - .012, .02]], { c: CORAL, w: .002 }); F.line([[0, y0, -.16], [0, y0, .16]], { c: WHITE, w: .004, b: .9 }); for (const z of [-.16, .16]) F.line([[-.47, y0, z], [.47, y0, z]], { c: MINT, w: .002, b: .7 });
  },
  // a lasso flies to the antlers
  northern(F) { pp.stage(F);
    // the deer looks to the left, metres
    const S = .455, at = [.225, -.462, -.02], leg = (x, z, dx, lift = 0) => ({ tag: z > 0 ? "near" : "far", k: .03, p: x < 0 ? [[x - .02, .72, z * .8, .100, .07], [x - .015 + dx * .3, .56, z, .058, .05], [x + dx * .7, .42 + lift * .6, z, .030, .03], [x - .005 + dx * .8, .24 + lift, z, .022, .022], [x + dx, .08 + lift, z, .021, .02], [x - .035 + dx, .025 + lift, z, .030, .026]] : [[x, .74, z * .8, .125, .08], [x + .015 + dx * .3, .58, z, .080, .06], [x + .045 + dx * .7, .44, z, .038, .034], [x + .030 + dx * .8, .25, z, .024, .022], [x + dx, .08, z, .022, .02], [x - .035 + dx, .025, z, .030, .026]] });
    const D = [{ tag: "body", k: .06, p: [[.40, .90, 0, .150, .12], [.22, .885, 0, .175, .15], [-.02, .865, 0, .172, .15], [-.24, .875, 0, .165, .13]] }, { tag: "neck", k: .06, p: [[-.25, .90, 0, .140, .11], [-.40, 1.02, 0, .108, .075], [-.52, 1.17, 0, .076, .055]] }, { tag: "head", k: .03, p: [[-.53, 1.21, 0, .068, .055], [-.63, 1.185, 0, .056, .045], [-.76, 1.130, 0, .038, .034], [-.80, 1.115, 0, .034, .032]] }, { tag: "body", k: .02, p: [[.53, .95, 0, .035, .03], [.60, .90, 0, .018, .02]] }, ...[-1, 1].map((z) => ({ tag: "head", k: .01, p: [[-.49, 1.25, z * .05, .022, .012], [-.43, 1.285, z * .11, .020, .010], [-.39, 1.28, z * .13, .006, .006]] })), leg(-.24, .075, -.015), leg(-.27, -.075, -.17, .10), leg(.37, .085, .06), leg(.36, -.085, -.06)];
    F.put(at, { s: S, ry: .16 }, () => { skin(F, "deer", D, { n: 8000, paint: (t, x, y) => t === "far" ? [CREAM, .45] : t === "neck" ? [CREAM, 1.25, 1.5] : y < .07 ? AMBER : CREAM }); for (const [a, b, R] of [[[-.24, .87, 0], [.38, .89, 0], .15], [[-.28, .92, 0], [-.52, 1.18, 0], .08]]) pp.solid(F, a, b, R);
      for (const z of [-1, 1]) { const o = (P, w = .010) => F.line(P.map(([x, y, q]) => [x, y, z * q]), { c: AMBER, w, smooth: true, d: 1.9, b: z > 0 ? 1 : .6, over: true }); o([[-.50, 1.27, .03], [-.40, 1.42, .12], [-.30, 1.58, .20], [-.32, 1.76, .25], [-.46, 1.90, .25], [-.60, 1.96, .22]], .012); o([[-.31, 1.70, .24], [-.22, 1.80, .26], [-.20, 1.90, .26]]); o([[-.36, 1.81, .25], [-.32, 1.92, .26], [-.35, 2.01, .26]]); o([[-.47, 1.90, .25], [-.50, 2.00, .25]]); o([[-.36, 1.49, .15], [-.24, 1.50, .19], [-.17, 1.56, .21]]); if (z > 0) o([[-.49, 1.29, .03], [-.60, 1.36, .05], [-.72, 1.38, .04], [-.76, 1.32, .03]]); } });
    // the herdsman in a fur coat
    const s = .74, J = pp.person(F, { man: true, hip: [.010, -.005, 0], neck: [-.020, .290, 0], face: [.75, 0, .75], look: [.75, .15, .9], hd: [.05, 1, 0], rg: [.245, .430, .02], re: [.6, -.6, -.3], rp: [.7, .8, 0], lh: [-.275, .060, .13], le: [-.7, -.3, -.5], lp: [-.3, -1, .2], fist: "r", lf: [-.170, -.468, .04], rf: [.150, -.468, -.03], lk: [.2, .2, 1], rk: [.8, .2, .6], lt: [.5, 0, 1], rt: [1, 0, .4], m: 1.12, size: s, at: [-.285, -.460 + .5 * s, .03] }, { wear: (p, t) => p === "H" ? CREAM : p === "T" ? BLUE : p === "A" ? (t < 1.9 ? BLUE : CORAL) : t > 1.05 ? AMBER : BLUE });
    { const f = pp.skirt(F, J, { r: .150, l: .285, top: .070, from: .16, folds: 7, wave: .004, c: BLUE, hem: CREAM, power: .8, d: 1.5 }); pp.solid(F, J.hip, add(J.hip, [0, -.13, 0]), .07, .10); const row = (v, k) => F.line(Array.from({ length: 73 }, (_, i) => f(i / 72 % 1, v + (i % 2 ? k : -k))), { c: CORAL, w: .002, d: 1.4 }); row(.86, .045); F.line(Array.from({ length: 73 }, (_, i) => f(i / 72 % 1, .99)), { c: CREAM, w: .008, d: 2.2 }); F.line(Array.from({ length: 73 }, (_, i) => f(i / 72 % 1, .76)), { c: CREAM, w: .002 }); pp.band(F, add(J.hip, J.u0, .062 * s), J.u0, .073 * s, AMBER, { w: .005, d: 2 }); }
    { const u = J.hd, c = add(add(J.head, J.look, .020 * s), u, .002 * s), e = pp.perp([0, 0, 1], u), k = cross(J.look, u); F.ell([.070 * s, .078 * s, .070 * s], add(add(J.head, J.look, -.014 * s), u, .008 * s), { c: BLUE, d: 1.8, over: true, b: .9 }); void e; F.line(Array.from({ length: 40 }, (_, i) => { const g = i / 40 * TAU; return add(add(add(c, k, Math.cos(g) * .050 * s), u, Math.sin(g) * .062 * s), J.look, .024 * s); }), { close: true, c: CREAM, w: .007, d: 2.2, over: true }); }
    const h = J.rg, L = Array.from({ length: 49 }, (_, i) => { const g = Math.PI * 1.05 + i / 48 * TAU; return [.055 + Math.cos(g) * .165, .345 + Math.cos(g) * .035 + Math.sin(g) * .066, Math.sin(g) * .12]; }), rope = [...curve([h, [h[0] - .05, h[1] + .08, .03], [h[0] - .02, h[1] + .16, .03], [h[0] + .05, h[1] + .15, .02], L[0]], 10), ...L]; F.line(rope, { c: CORAL, w: .003, d: 2.2, over: true }); F.flow(rope, { c: GOLD, w: .005, speed: .5, over: true });
    for (const [y, c, b] of [[-.468, CYAN, .8], [-.486, WHITE, .5]]) F.line(Array.from({ length: 21 }, (_, i) => [-.48 + i / 20 * .96, y + .008 * Math.sin(i * .9 + y * 90), .06]), { c, b, smooth: true });
  },
  // two men lock their hands over the table
  armwrestling(F) { pp.stage(F); const s = 1.36, y0 = -.165, look = (c) => ({ hair: AMBER, n: 6000, wear: (p, t, k, at) => p === "L" || p === "T" && at[1] < y0 - .015 ? null : p === "T" ? (t < .93 ? c : CREAM) : p === "A" && t < .52 ? c : CREAM });
    // each one with his right arm: the near one of the left man, the far one of the right man
    for (const [q, c, up, dn, neck, z, turn] of [[-1, MINT, "l", "r", .262, -.06, .55], [1, CORAL, "l", "r", .305, .06, .40]]) { const at = [q * neck, y0 + .215, z], to = (p) => mul(sub(p, at), 1 / s);
      pp.person(F, { man: true, m: 1.18, hip: [q * .115, -.270, 0], neck: [0, 0, 0], arch: [q * .014, 0, 0], face: [-q, -.1, turn], hd: [-q * .10, 1, .04], look: [-q, -.10, .50], [up + "g"]: to([q * .013, y0 + .222, .02 - q * .012]), [up + "e"]: [-q * .3, -1, 0], [up + "p"]: [-q * .75, 1, 0], [dn + "h"]: to([q * .185, y0 + .026, q < 0 ? -.17 : .16]), [dn + "e"]: [q * .8, -.6, q * .3], [dn + "p"]: [-q, -.05, .1], fist: up, size: s, at }, look(c)); }
    F.box([.90, .032, .40], [0, y0 - .018, 0], { c: BLUE, edge: .85, d: .9, over: true }); for (const x of [-.40, .40]) for (const z of [-.16, .16]) F.line([[x, y0 - .035, z], [x * 1.04, -.46, z]], { c: BLUE, w: .006, d: 1.6 }); for (const q of [-1, 1]) F.box([.12, .022, .12], [q * .150, y0 + .011, -q * .03], { c: AMBER, edge: .8 });
    F.flow(arc(.13, [0, y0 + .205], .92 * Math.PI, .08 * Math.PI, 18, .02), { c: GOLD, w: .010, tail: true, speed: .5, over: true });
  },
} };
