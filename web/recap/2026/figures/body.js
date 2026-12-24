// A person made of points. All lengths for a height of 1 (pose.size scales it). Axes: x right, y up, z to the viewer.
// pose = { hip: [x,y,z], neck: [x,y,z],            // both ends of the back, 0.30 apart (kept as given)
//   head: [x,y,z],                                 // optional: where the middle of the head is, usual: 0.115 further along the back
//   lh, rh: [x,y,z],                               // hands (l = on the left side of the PICTURE when the person faces us)
//   lf, rf: [x,y,z],                               // ankles
//   le, re, lk, rk: [x,y,z],                       // optional: where elbows and knees point (a direction from the middle of the limb)
//   lt, rt: [x,y,z],                               // optional: direction of the toes, usual: to the viewer
//   face: [x,y,z]                                  // direction the chest looks at, usual [0,0,1]
//   shoulders: 1, hips: 1, size: 1, at: [0,0,0] }  // widths; scale and shift of the whole person
// Limbs: upper arm 0.165, forearm 0.155 (+ hand 0.06), thigh 0.245, shin 0.245. A target out of reach is brought closer.
import { TAU, rng, norm, cross, sub, dot } from "../engine.js";
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = (a) => Math.hypot(a[0], a[1], a[2]);
export const LIMB = { arm: [.165, .155], leg: [.245, .245] };
function bend(a, t, [l1, l2], hint) { let d = sub(t, a), L = len(d) || 1e-6; const u = d.map((v) => v / L); L = Math.min(L, (l1 + l2) * .998); L = Math.max(L, Math.abs(l1 - l2) + .02); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); let p = add(hint, u, -dot(hint, u)); if (len(p) < 1e-4) p = add([.01, -1, .02], u, -dot([.01, -1, .02], u)); p = norm(p); return { mid: add(add(a, u, x), p, h), end: add(a, u, L) }; }
export function joints(P) {
  const hip = P.hip, neck = P.neck, up = norm(sub(neck, hip)), f0 = P.face || [0, 0, 1], fw = norm(add(f0, up, -dot(f0, up))), rt = cross(up, fw), sw = .098 * (P.shoulders || 1), hw = .047 * (P.hips || 1), head = P.head || add(add(neck, up, .115), fw, .012), J = { hip, neck, head, up, fw, rt };
  J.ls = add(add(neck, rt, -sw), up, -.030); J.rs = add(add(neck, rt, sw), up, -.030); J.lj = add(hip, rt, -hw); J.rj = add(hip, rt, hw);
  for (const [s, k] of [["l", -1], ["r", 1]]) { const a = bend(J[s + "s"], P[s + "h"] || add(J[s + "s"], up, -.31), LIMB.arm, P[s + "e"] || add(add(up, rt, k * .9).map((v) => v * 1), fw, -.7).map((v, i) => v - up[i] * 1.6)), l = bend(J[s + "j"], P[s + "f"] || add(J[s + "j"], up, -.48), LIMB.leg, P[s + "k"] || add(fw, rt, k * .25)); J[s + "e"] = a.mid; J[s + "h"] = a.end; J[s + "k"] = l.mid; J[s + "f"] = l.end; J[s + "t"] = norm(P[s + "t"] || add(fw, rt, k * .25)); } return J;
}
// round cones [a, b, Ra, Rb]
function bones(J) { const C = [], c = (a, b, x, y) => C.push([a, b, x, y]), up = (k) => add(J.hip, J.up, k), wide = (p, k) => add(p, J.rt, k), T = len(sub(J.neck, J.hip)), belt = up(T * .36), rib = add(up(T * .70), J.fw, .004);
  c(add(J.lj, J.up, .004), add(J.rj, J.up, .004), .052, .052); // hips
  for (const q of [-1, 1]) { c(wide(up(.03), q * .030), wide(belt, q * .022), .052, .046); c(wide(belt, q * .022), wide(rib, q * .040), .046, .050); c(wide(rib, q * .040), add(wide(up(T * .87), q * .058), J.fw, -.004), .050, .038); } // the sides of the trunk: narrow at the belt, wide at the ribs
  c(add(J.ls, J.rt, .012), add(J.rs, J.rt, -.012), .034, .034); c(add(J.neck, J.up, -.035), add(J.neck, J.up, .05), .034, .026); // collar and neck
  { const u = norm(sub(J.head, J.neck)); c(add(add(J.head, u, -.024), J.fw, .006), add(J.head, u, .014), .040, .050); }
  for (const s of ["l", "r"]) { const S = J[s + "s"], E = J[s + "e"], H = J[s + "h"], D = norm(sub(H, E)); c(S, E, .034, .025); c(E, add(E, sub(H, E), .35), .025, .026); c(add(E, sub(H, E), .35), H, .026, .017); c(add(H, D, .012), add(H, D, .052), .020, .014);
    const A = J[s + "j"], K = J[s + "k"], F = J[s + "f"], q = add(K, sub(F, K), .32), back = norm(add(sub(K, F), J[s + "t"], -1.1)); c(A, K, .056, .036); c(K, add(q, back, .006), .037, .040); c(add(q, back, .006), F, .040, .021); c(add(F, back, .012), add(add(F, J[s + "t"], .075), norm(sub(F, K)), .022), .021, .017); }
  return C; }
const cache = new Map();
// Even over the whole skin: points are thrown into a thin shell around it (a place covered by several bones is taken once) and pulled onto it
export function bodyPoints(P, n = 13000) {
  const key = JSON.stringify(P); if (cache.has(key)) return cache.get(key); const J = joints(P), W = .010, B = bones(J), m = B.length, F = new Float64Array(m * 12); B.forEach(([a, b, x, y], i) => { const d = sub(b, a), l = Math.max(1e-6, len(d)); F.set([...a, d[0], d[1], d[2], l, x, y - x, Math.max(x, y) + W, 1 / (l * l), 0], i * 12); });
  let hits = 0; const dist = (x, y, z, count) => { let d = 1e9; hits = 0; for (let o = 0; o < m * 12; o += 12) { const px = x - F[o], py = y - F[o + 1], pz = z - F[o + 2]; let h = (px * F[o + 3] + py * F[o + 4] + pz * F[o + 5]) * F[o + 10]; h = h < 0 ? 0 : h > 1 ? 1 : h; const u = px - F[o + 3] * h, v = py - F[o + 4] * h, w = pz - F[o + 5] * h, q = Math.sqrt(u * u + v * v + w * w), e = q - F[o + 7] - F[o + 8] * h; if (count && q < F[o + 9]) hits++; const g = d - e, k = g < 0 ? -g : g; d = d < e ? d : e; if (k < .022) { const t = 1 - k / .022; d -= t * t * .0055; } } return d; };
  const r = rng(5), V = []; let sum = 0; for (let i = 0; i < m; i++) { const R = F[i * 12 + 9], l = F[i * 12 + 6]; V.push(sum += Math.PI * R * R * (l + 2 * R)); } const axes = B.map((_, i) => { const t = [0, 1, 2].map((j) => F[i * 12 + 3 + j] / F[i * 12 + 6]), a = norm(cross(Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0], t)); return [t, a, cross(t, a)]; }), out = new Float32Array(n * 6), s = P.size || 1, at = P.at || [0, 0, 0], h = 7e-4; let k = 0, tries = 0;
  while (k < n && tries++ < n * 40) { const v = r() * sum; let i = 0; while (V[i] < v) i++; const o = i * 12, R = F[o + 9], l = F[o + 6], a = r() * TAU, q = R * Math.sqrt(r()), c = Math.cos(a) * q, e = Math.sin(a) * q, t = -R + r() * (l + 2 * R), over = t < 0 ? t : t > l ? t - l : 0; if (q * q + over * over > R * R) continue; const [T, A, C] = axes[i]; let x = F[o] + T[0] * t + A[0] * c + C[0] * e, y = F[o + 1] + T[1] * t + A[1] * c + C[1] * e, z = F[o + 2] + T[2] * t + A[2] * c + C[2] * e, d = dist(x, y, z, true); if (d > W || d < -W || r() * hits > 1) continue; let g; for (let w = 0; w < 2; w++) { const e1 = dist(x + h, y - h, z - h), e2 = dist(x - h, y - h, z + h), e3 = dist(x - h, y + h, z - h), e4 = dist(x + h, y + h, z + h); g = norm([e1 - e2 - e3 + e4, -e1 - e2 + e3 + e4, -e1 + e2 - e3 + e4]); if (w) break; x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    const w = k++ * 6; out[w] = x * s + at[0]; out[w + 1] = y * s + at[1]; out[w + 2] = z * s + (at[2] || 0); out[w + 3] = g[0]; out[w + 4] = g[1]; out[w + 5] = g[2]; }
  const S = { a: out, n: k, J }; cache.set(key, S); return S;
}
