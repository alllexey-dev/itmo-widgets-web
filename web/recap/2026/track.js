// Cameras and times shared by the page and the worker that builds the pictures. No DOM here.
import { TAU, clamp, mix, smooth } from "./engine.js";
export const ease = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
// cam: { t: [x, y, z] point looked at, az, el, r, sx, sy }
export const mixCam = (a, b, k) => { let d = b.az - a.az; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; const p = a.t || [0, 0, 0], q = b.t || [0, 0, 0]; return { t: p.map((v, i) => mix(v, q[i], k)), az: a.az + d * k, el: mix(a.el, b.el, k), r: Math.exp(mix(Math.log(a.r), Math.log(b.r), k)), sx: mix(a.sx || 0, b.sx || 0, k), sy: mix(a.sy || 0, b.sy || 0, k) }; };
// Axes of a camera: f forward, s right, u up
export const eye = (c) => { const ca = Math.cos(c.az), sa = Math.sin(c.az), ce = Math.cos(c.el), se = Math.sin(c.el), f = [sa * ce, -se, -ca * ce], s = [ca, 0, sa], u = [sa * se, ce, -ca * se]; return { R: new Float32Array([s[0], u[0], -f[0], s[1], u[1], -f[1], s[2], u[2], -f[2]]), f, s, u }; };
// In the city points get bigger with the distance of the camera, and the dense part of the city goes out
export const thick = (c) => clamp(Math.pow(c.r / 900, .92), 1, 6.5), detail = (c) => mix(1, .32, smooth(1100, 3000, c.r));
// A function of time as a table, so that it can be sent from the worker: every 1/20 s for LONG seconds
const RATE = 20, LONG = 90;
export const track = (f) => { const n = RATE * LONG + 1, a = new Float32Array(n * 8); for (let i = 0; i < n; i++) { const c = f(i / RATE), t = c.t || [0, 0, 0]; a.set([t[0], t[1], t[2], c.az || 0, c.el || 0, c.r, c.sx || 0, c.sy || 0], i * 8); } return a; };
export const curve = (f) => { const n = RATE * LONG + 1, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f(i / RATE); return a; };
export const curveAt = (a, t) => { const x = clamp(t * RATE, 0, a.length - 1.001), i = Math.floor(x); return mix(a[i], a[i + 1], x - i); };
// after the end of the table the camera goes back and forth over its last part (from: when the picture has come to rest)
export const camAt = (a, t, from = 0) => { if (t > LONG) { const L = LONG - from - 1, q = (t - LONG) % (2 * L); t = q < L ? LONG - q : LONG - 2 * L + q; } const n = a.length / 8, x = clamp(t * RATE, 0, n - 1.001), i = Math.floor(x), k = x - i, at = (j) => clamp(j, 0, n - 1) * 8, A = at(i - 1), B = at(i), C = at(i + 1), D = at(i + 2), v = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => { const a0 = a[A + q], b = a[B + q], c = a[C + q], d = a[D + q]; return .5 * (2 * b + (c - a0) * k + (2 * a0 - 5 * b + 4 * c - d) * k * k + (3 * b - a0 - 3 * c + d) * k * k * k); }); return { t: [v[0], v[1], v[2]], az: v[3], el: v[4], r: v[5], sx: v[6], sy: v[7] }; };
