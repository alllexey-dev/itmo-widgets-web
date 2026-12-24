// Which point of a picture becomes which point of the next one. Points carry names (Cloud.mark): what a point is on its page for the one
// before and for the one after. A lesson of the calendar becomes the same lesson in the list of subjects, a subject becomes a part of the
// ball of its teacher. Points without a pair among the names go out and light up in place; when two pages have no name in common,
// everything flies, and what was side by side stays side by side.
import { N, MODE } from "./glow.js"; import { eye } from "./track.js"; import { rng, clamp } from "./engine.js";
// The film can draw only the first 60 or 80% of the points on a slow device, so pairs are made inside these parts.
export const CUTS = [0, .6, .8, 1].map((v) => Math.round(v * N));
const EMPTY = 0, DUST = 1, LIGHT = 2; // empty: a point without light or far outside the screen
// What the matching needs to know about a picture: where its points are on the screen, what they are, their names
export function keys(cl, cam) {
  const { R } = eye(cam), o = cam.t || [0, 0, 0], x = new Float32Array(N), y = new Float32Array(N), kind = new Uint8Array(N), { p, c, m } = cl; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < N; i++) { const k = i * 4, mode = Math.floor(m[k + 3] + .001), half = mode === MODE.run ? .5 : 0, a = p[k] + m[k] * half - o[0], b = p[k + 1] + m[k + 1] * half - o[1], d = p[k + 2] + m[k + 2] * half - o[2], z = Math.max(.05, 1 - (R[2] * a + R[5] * b + R[8] * d) / cam.r); x[i] = clamp((R[0] * a + R[3] * b + R[6] * d) / cam.r / z, -2, 2); y[i] = clamp((R[1] * a + R[4] * b + R[7] * d) / cam.r / z, -2, 2);
    kind[i] = p[k + 3] <= 0 || mode === MODE.badge || Math.abs(x[i]) > .34 || y[i] < -.36 || y[i] > .75 || Math.max(c[k], c[k + 1], c[k + 2]) < 11 ? EMPTY : mode === MODE.dust ? DUST : LIGHT; if (kind[i] === LIGHT) { x0 = Math.min(x0, x[i]); x1 = Math.max(x1, x[i]); y0 = Math.min(y0, y[i]); y1 = Math.max(y1, y[i]); } }
  return { x, y, kind, box: [x0, x1, y0, y1], from: cl.from, into: cl.into };
}
const scratch = new Float64Array(N);
// Puts the points of a group into an order that goes over the screen in columns: the same place in the order is about the same place in the picture
function arrange(list, K, strips) {
  const n = list.length, s = scratch.subarray(0, n); for (let i = 0; i < n; i++) s[i] = Math.round((K.x[list[i]] + 2) * 16000) * 262144 + list[i]; s.sort(); for (let i = 0; i < n; i++) { const v = s[i] % 262144; s[i] = (Math.floor(i * strips / n) * 65536 + Math.round((2 - K.y[v]) * 16000)) * 262144 + v; } s.sort(); for (let i = 0; i < n; i++) list[i] = s[i] % 262144;
}
// Two numbers for every point v of the first picture:
//   [0] bits 0-17: point j of the second picture it ends as; 18-25: how late it starts; 26-27: way
//   [1] bits 0-17: a helper point; 18-25: number of its stream, points of a stream bend together
// Ways: 0 flies to j; 1 goes out, appears at the helper of the first picture and flies to j; 2 flies to the helper of the second picture,
// goes out there and appears as j; 3 goes out in place and appears as j in place.
export function match(A, B, { wave = "top" } = {}) {
  const out = new Uint32Array(N * 2), r = rng(5), T = 65536, FADE = T, FLY = T + 1, DUSTY = T + 2, NONE = T + 3, inB = new Uint8Array(T), both = new Uint8Array(T); let any = false;
  for (let i = 0; i < N; i++) if (B.kind[i] === LIGHT && B.from[i]) inB[B.from[i]] = 1; for (let i = 0; i < N; i++) if (A.kind[i] === LIGHT && A.into[i] && inB[A.into[i]]) both[A.into[i]] = 1, any = true;
  const group = (K, tag, i) => K.kind[i] === EMPTY ? NONE : K.kind[i] === DUST ? DUSTY : !any ? FLY : both[tag[i]] ? tag[i] : FADE, [bx0, bx1, by0, by1] = A.box, late = (v) => { const x = clamp((A.x[v] - bx0) / (bx1 - bx0 || 1)), y = clamp((by1 - A.y[v]) / (by1 - by0 || 1)), w = wave === "bottom" ? 1 - y : .78 * y + .22 * x; return Math.round(255 * clamp(.80 * w + .20 * r())) << 18; }, hash = (g, v) => (g < T ? Math.imul(g, 2654435761) >>> 24 : Math.imul(1 + Math.floor((A.x[v] + 2) * 9), 2654435761) >>> 24) << 18;
  const split = (K, tag, a, b) => { const m = new Map(); for (let i = a; i < b; i++) { const g = group(K, tag, i); let l = m.get(g); if (!l) m.set(g, l = []); l.push(i); } return m; };
  for (let c = 0; c < 3; c++) {
    const a = split(A, A.into, CUTS[c], CUTS[c + 1]), b = split(B, B.from, CUTS[c], CUTS[c + 1]), get = (m, g) => m.get(g) || [], restA = [[], []], restB = [[], []], helpA = [], helpB = []; // rest: [without, with a helper]
    for (const g of new Set([...a.keys(), ...b.keys()])) { if (g === FADE || g === NONE) continue; const p = get(a, g), q = get(b, g), n = p.length, m = q.length; if (!n || !m) { restA[0].push(...p); restB[0].push(...q); continue; } const strips = Math.max(1, Math.round(Math.sqrt(Math.min(n, m)) * .8)); arrange(p, A, strips); arrange(q, B, strips);
      const l = Math.min(n, m), pair = (v, j) => { out[v * 2] = j | late(v); out[v * 2 + 1] = hash(g, v); }; if (n >= m) { const at = (i) => Math.floor((i + .5) * n / m); let k = 0; for (let i = 0; i < n; i++) if (k < l && i === at(k)) pair(p[i], q[k++]); else if (g === DUSTY) restA[0].push(p[i]); else { restA[1].push(p[i]); helpA.push(q[Math.min(m - 1, Math.floor(i * m / n))]); } } else { const at = (i) => Math.floor((i + .5) * m / n); let k = 0; for (let i = 0; i < m; i++) if (k < l && i === at(k)) pair(p[k++], q[i]); else if (g === DUSTY) restB[0].push(q[i]); else { restB[1].push(q[i]); helpB.push(p[Math.min(n - 1, Math.floor(i * n / m))]); } } }
    // what is left: points that nobody needs any more become points that have nobody to come from
    const listA = [...get(a, NONE), ...restA[0], ...get(a, FADE), ...restA[1]], hA = listA.length - helpA.length, listB = [...restB[1], ...restB[0], ...get(b, FADE), ...get(b, NONE)];
    for (let i = 0; i < listA.length; i++) { const v = listA[i], j = listB[i], src = i < helpB.length ? helpB[i] : -1, dst = i >= hA ? helpA[i - hA] : -1, way = src >= 0 && (dst < 0 || i & 1) ? 1 : dst >= 0 ? 2 : 3, help = way === 1 ? src : way === 2 ? dst : 0, from = way === 1 ? src : v, g = way === 1 ? group(A, A.into, src) : way === 2 ? group(A, A.into, v) : FADE; out[v * 2] = (j | late(from) | way << 26) >>> 0; out[v * 2 + 1] = help | hash(g === FADE ? FLY : g, from); }
  }
  return out;
}
