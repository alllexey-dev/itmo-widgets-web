// The city as a layer of its own under the pages that stand in it: an even part for the view from above and a dense part along a way.
import { N } from "./glow.js"; import { Cloud, city } from "./cloud.js";
// o: origin of the page in the metres of the city; X, Z, S: middle and size of the view from above; way: points near which the camera is;
// spots: places that get more light; own: colours of buildings, skip: buildings drawn by the page itself. Gives { layer, jobs }: small pieces of work.
export function town(D, { o, X, Z, S, way, spots = [], own = {}, skip = {}, reach = 330, size = 1.12, parts = 4 }) {
  const LAYER = 512 * 1536, L = new Cloud(9, LAYER), gx = 90, gz = 120, [bx, bz, ex, ez] = D.city.box, grid = new Float32Array(gx * gz), jobs = [], base = { x: o[0], z: o[1], own, skip, size };
  const order = (from, to, a, b) => { for (let i = from; i < to; i++) L.c[i * 4 + 3] = Math.round(255 * (a + (b - a) * L.r())); };
  jobs.push(() => { for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const x = bx + (i + .5) / gx * (ex - bx) - o[0], z = bz + (j + .5) / gz * (ez - bz) - o[1]; let d = 1e9; for (const p of way) d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); let g = 0; for (const s of spots) g = Math.max(g, 2.2 * Math.exp(-((s[0] - x) ** 2 + (s[1] - z) ** 2) / (330 * 330))); grid[j * gx + i] = d > reach * 4.5 ? 0 : Math.pow(1 + d * d / (reach * reach), -1.7) * (1 + g); } });
  jobs.push(() => { city(L, D.city, { ...base, weight: (a, b) => { const d = Math.hypot(a - X, b - Z); return Math.pow(1 + d * d / (S * S * .72), -1.3); }, hush: .75, street: .62, n: { walls: 90000, lamps: 54000, cars: 14000, shore: 28000, wet: 44000, marks: 26000, trees: 6000 } }); order(0, L.n, 0, .30); });
  const weight = (a, b) => { const i = Math.floor((a - bx) / (ex - bx) * gx), j = Math.floor((b - bz) / (ez - bz) * gz); return i < 0 || j < 0 || i >= gx || j >= gz ? 0 : grid[j * gx + i]; }, q = (v) => Math.round(v * (LAYER - N) / parts);
  for (let i = 0; i < parts; i++) jobs.push(() => { const from = L.n; city(L, D.city, { ...base, weight, hush: .8, street: .8, window: .24, n: { walls: q(.56), lamps: q(.17), cars: q(.07), shore: q(.045), wet: q(.055), marks: q(.075), trees: q(.02) } }); order(from, L.n, .36, 1); });
  return { layer: L, jobs };
}
