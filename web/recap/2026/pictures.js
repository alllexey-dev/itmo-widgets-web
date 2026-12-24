// The pictures of the pages, all made of the same cloud of points. A picture: (cl, f, all, D) => { cam(t), look, plates, order(t), dof, fade }.
// cl: Cloud to fill; f: facts of the student; D: { city, plans, routes, aspect, text, height, prev, next: { page: its neighbour } }. Units are free:
// every picture has its own scale. cl.mark(from, into) names the points that go on: who they were on the page before and who they become on
// the page after (match.js). Names: b13 building, l5 lesson, p2|7 subject and teacher, s2 subject, f3 friend, me, all.
import { MODE } from "./glow.js"; import { TAU, rng, lin, clamp } from "./engine.js";
import { chooser, ball, line, dim, blend, onBall } from "./cloud.js"; import { say, num, plural, pairs, more, month } from "./words.js";
import { sport } from "./figures.js";

const T = Math.tan(.36);
// Distance at which a w x h picture fits the free part of the screen under the text
const fit = (w, h, part = .54) => Math.max(w / (2 * T * .462 * .9), h / (2 * T * part));
const look = (bg, bg2, glow, o = {}) => ({ bg: lin(bg), bg2: lin(bg2), glow: lin(glow), spot: [.5, .33, .48, 1], bloom: .55, gain: 1.7, exp: 1, plate: "#fff", plateInk: "#111", ...o });
const LOOK = {
  indigo: look("#070818", "#0b0e2a", "#1b1d62"), night: look("#04081a", "#070f2b", "#0d2558"), green: look("#03110d", "#051d17", "#0b4635"), wine: look("#140409", "#210812", "#521127"), plum: look("#0d0619", "#160a2a", "#3b1466"), petrol: look("#021016", "#041d27", "#0a4a5c"), umber: look("#130803", "#201006", "#5a2a0c"), blue: look("#030b22", "#05143a", "#0a2f86"), deep: look("#03101c", "#06203a", "#0a3550"), slate: look("#04060b", "#090d16", "#17223a"), black: look("#050508", "#0a0a10", "#1c1c2b"),
};
const still = (o) => () => o, slow = (o, a = .1, w = .16) => (t) => ({ ...o, az: (o.az || 0) + Math.sin(t * w) * a });
const BRIGHT = ["#ff5f4a", "#ffb638", "#3fd6a4", "#58a6ff", "#c58bff", "#ff86c3", "#ffe291", "#7ee6ff", "#a6e05a", "#ff9466"];
// every subject keeps its colour from the list to the balls of its teachers
const SUBJECT = [...BRIGHT, "#d7f58a", "#8f8bff", "#ff5fa8", "#5ff0c4", "#ffc9a3", "#4fb0c9", "#e58aff", "#9ed07a", "#b5c7ff", "#ff7f7f", "#c9a35a", "#6fd6ff"], hue = (s) => SUBJECT[s % SUBJECT.length];
const START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];

// lectures, practices and labs have the colours of the app (lesson_type_* in app/src/main/res/values/colors.xml)
const KIND = ["#4984E2", "#CDA634", "#8A5BE1"];
// ---------- lessons: a wall calendar, every light is a lesson of that day ----------
export function lessons(cl, f) {
  const r = cl.r, by = Array.from({ length: 366 }, () => []); f.all.forEach((l, i) => by[l.day]?.push([l.kind, i, l.b])); const col = KIND, cell = 1, gap = 1.35, ticks = [], tall = 1.10, high = tall * .84;
  for (let m = 0; m < 12; m++) { const bx = (m % 3) * (7 + gap) - (21 + 2 * gap) / 2 + .5, bz = Math.floor(m / 3) * (6 * tall + gap) - (4 * 6 * tall + 3 * gap) / 2 + 1, first = (new Date(Date.UTC(2026, 0, 1 + START[m])).getUTCDay() + 6) % 7; ticks.push({ tick: true, a: month(m), at: [bx - .35, 0, bz - 1.25], size: 12, d: .5 + m * .03, weight: 600 });
    for (let d = START[m]; d < START[m + 1]; d++) { const k = first + d - START[m], x = bx + (k % 7) * cell, z = bz + Math.floor(k / 7) * tall, a = by[d].slice().sort((p, q) => p[0] - q[0]), past = d <= 356, slot = high / Math.max(5, a.length); cl.mark(); for (let i = 0; i < (past ? 26 : 5); i++) { const u = r() * TAU, w = Math.sqrt(r()) * .15; cl.put(x + Math.cos(u) * w, 0, z + Math.sin(u) * w, .035, dim("#8f9cc4", a.length ? 0 : .42)); }
      a.forEach(([kind, no, b], i) => { cl.mark("b" + b, "l" + no); const o = .02 + .96 * d / 357, c = col[kind] || col[1], mid = z + high / 2 - (i + .5) * slot; // a bar of its own for every lesson, from the bottom of the day up: colours of one day never mix
        for (let j = 0; j < 250; j++) { const e = r() < .5, u = (r() * 2 - 1) * .37, v = (r() * 2 - 1) * slot * .36, sd = r() < .5 ? -1 : 1, side = r() < .72; cl.put(x + (e && !side ? sd * .37 : u), .06 + (r() - .5) * .05, mid + (e && side ? sd * slot * .36 : v), .020 + .014 * r(), dim(c, e ? .62 + .38 * r() : .30 + .34 * r()), o); } }); } }
  say(["лекции", "практики", "лабораторные"], ["lectures", "practicals", "labs"]).forEach((a, i) => f.kinds[i] && ticks.push({ tick: true, a, at: [[-10.2, -3.6, 4.2][i], 0, 16.5], size: 13, weight: 600, color: col[i], alpha: 1, d: .9 }));
  cl.dust(Math.min(cl.left, 26000), [44, 20, 50], .04, ["#9fb4e8", "#ffffff"], 6);
  return { cam: slow({ t: [0, .5, 0], az: -.08, el: 1.08, r: fit(23.4, 31.2), sy: -.29 }, .14), look: LOOK.slate, plates: ticks, order: (t) => .04 + .96 * clamp(t / 4), dof: .25, fade: .1 };
}

// ---------- lists: under every name a line of lights, one light is one lesson or one place ----------
// The frame of a list: its edges stand on the margins of the text, so the picture is made for the shape of the screen (lay: true).
const VIEW = 2.32, table = (D) => { const w = VIEW * D.aspect, m = w * .062; return { x0: m - w / 2, W: w - m * 2, r: VIEW / (2 * T), top: Math.min(.80, VIEW * (.705 - D.text)) - .01, end: D.height < 700 ? -.565 : -.585 }; };
// rows: [{ name, right: [[text, share of the width, colour]], lights: [[colour, from, into], ...] }]; from, to: height of the list; under: numbers stand on the line of lights
function list(cl, rows, D, { from, to, span = 1, share = 190000, max = 1, under = false } = {}) {
  const r = cl.r, { x0, W } = table(D), n = rows.length, row = Math.min(.19, (from - to) / n), plates = [], px = Math.round(clamp(row * D.height * .155, 12, 16)), most = Math.max(...rows.filter((q) => !q.rest).map((q) => q.lights.length)), all = rows.reduce((a, q) => a + q.lights.length, 0), usual = Math.min(.062, W * span / most), each = Math.min(900, Math.floor(share / all));
  rows.forEach((q, i) => { const step = Math.min(usual, W * span / q.lights.length), thin = usual < .03, rx = step * (thin ? .30 : .36), ry = (thin ? row * .115 : rx) * (q.rest ? .42 : 1), /* the rest is not on the scale of the others: a thin line */ y = from - row * .24 - i * row, yy = y - row * .40, L = q.lights.length * step;
    q.lights.forEach(([c, a, b], k) => { cl.mark(a, b); const x = x0 + (k + .5) * step, o = .02 + .30 * i / n + .62 * k / Math.max(most, q.lights.length); for (let e = 0; e < each; e++) { const v = onBall(r), core = r() < .4, d = core ? .5 * Math.pow(r(), .5) : .7 + .3 * r(); cl.put(x + v[0] * d * rx, yy + v[1] * d * ry, v[2] * d * rx, core ? .0021 : .0016, core ? blend(c, [1, 1, 1], .5) : dim(c, .25 + .6 * r()), o, MODE.shake, .0006, .0012, .004); } });
    cl.mark(); for (let e = 0; e < 1500; e++) { const u = r(), g = () => r() + r() + r() - 1.5; cl.put(x0 + u * L, yy + g() * ry * 1.6, g() * ry * 2, .0015, dim(q.lights[0][0], .30 * r()), .02 + .30 * i / n + .62 * u * L / (usual * most), MODE.run, .10, 0, 0, .1 + .3 * r()); }
    plates.push({ tick: true, a: q.name, at: [x0, y, 0], size: px, d: .3 + i * .05, alpha: 1, weight: 600, max }); for (const [a, s, c] of q.right) plates.push({ tick: true, side: "r", a, at: [x0 + W * s, under ? yy : y, 0], size: under ? px - 1 : px, dy: under ? 3 : 0, d: .45 + i * .05, alpha: under ? .85 : 1, weight: under ? 500 : 600, color: c }); });
  return { plates, x0, W, row, px, end: from - n * row };
}
const flat = (o) => ({ lay: true, cam: (t) => ({ az: Math.sin(t * .3) * .05, el: 0, r: VIEW / (2 * T), sy: -.41 }), dof: .3, fade: .15, ...o });

const CROWD = 40; // so many balls of teachers and friends at most
// ---------- subjects: how many lessons and hours each of them took ----------
export function subjects(cl, f, all, D) {
  const S = f.subjects, few = S.length > 11 ? 10 : S.length, rest = S.slice(few), { top, end } = table(D), hours = (n) => `${num(n * 1.5, n % 2 ? 1 : 0)}\u00a0${say("ч", "h")}`, by = S.map(() => []); f.all.forEach((l, i) => by[l.s].push([hue(l.s), "l" + i, l.t >= 0 && l.t < CROWD ? `p${l.s}|${l.t}` : "", l.t])); for (const a of by) a.sort((p, q) => p[3] - q[3]); // lessons of one teacher stand together
  const rows = S.slice(0, few).map((s, i) => ({ name: s.name, right: [[`${pairs(s.n)} · ${hours(s.n)}`, 1]], lights: by[i] })); if (rest.length) { const n = rest.reduce((a, s) => a + s.n, 0); rows.push({ rest: true, name: more(rest.length, "предмет", "предмета", "предметов", "subject", "subjects"), right: [[`${pairs(n)} · ${hours(n)}`, 1]], lights: by.slice(few).flat() }); }
  const long = Math.max(...rows.map((q) => q.right[0][0].length)) * 8.1 + 10, q = list(cl, rows, D, { from: top, to: end, span: Math.min(.64, 1 - long / (D.height * D.aspect * .876)), under: true, max: .87 }); // the numbers stand to the right of the longest line of lights
  cl.dust(cl.left, [1.7, 2.1, 1.5], .0022, ["#ffb7a0", "#ffffff"]);
  return flat({ look: LOOK.wine, plates: q.plates, order: (t) => clamp(t / 2.6) });
}

// ---------- teachers: a globe for each, the more lessons the bigger ----------
function pack(R, w, h, seed = 5) { // relaxes circles inside a w x h frame, the biggest near the middle
  const r = rng(seed), P = R.map((q, i) => ({ x: (r() - .5) * w * .7 * Math.min(1, i / 4), y: (r() - .5) * h * .8 * Math.min(1, i / 4), z: (r() - .5) * .3, r: q }));
  for (let s = 0; s < 900; s++) for (let i = 0; i < P.length; i++) { const a = P[i]; a.x *= .998; a.y *= .998; for (let j = i + 1; j < P.length; j++) { const b = P[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-3, m = (a.r + b.r) * 1.07 - d; if (m > 0) { const k = m / d * .5, wa = b.r / (a.r + b.r), wb = 1 - wa; a.x -= dx * k * wa * 1.6; a.y -= dy * k * wa * 1.6; b.x += dx * k * wb * 1.6; b.y += dy * k * wb * 1.6; } } a.x = clamp(a.x, -w / 2 + a.r, w / 2 - a.r); a.y = clamp(a.y, -h / 2 + a.r, h / 2 - a.r); } return P; }
export function teachers(cl, f) {
  const A = f.teachers.slice(0, CROWD), took = A.map(() => new Map()), w = 1, h = 1.34, sum = A.reduce((a, t) => a + t.n, 0), k = Math.sqrt(w * h * .60 / Math.PI / sum), R = A.map((t) => clamp(k * Math.sqrt(t.n), .022, .30)), P = pack(R, w, h), area = R.reduce((a, r) => a + r * r + .0016, 0), plates = [];
  for (const l of f.all) if (took[l.t]) took[l.t].set(l.s, (took[l.t].get(l.s) || 0) + 1);
  A.forEach((t, i) => { const p = P[i], n = Math.round(212000 * (R[i] * R[i] + .0016) / area), parts = [...took[i]].sort((a, b) => b[1] - a[1]).map(([s, m]) => ({ share: m / t.n, col: hue(s), from: `p${s}|${i}`, into: "s" + s })); ball(cl, n, [p.x, p.y, p.z], R[i], null, { parts, kind: [4, 1, 2, 3, 0][i % 5], spin: .5 + (i % 2 ? -1 : 1) * (.09 + .05 * (i % 3)), s: Math.min(.03, .0022 / R[i] + .004) }); plates.push({ a: t.last, b: i < 3 ? pairs(t.n) : null, at: [p.x, p.y - R[i] * .15, p.z + R[i]], main: !i, d: .9 + i * .06, center: true, lift: 10, small: i > 5 }); });
  plates.push({ tick: true, a: say("Наверное, тебе есть о ком написать отзыв :)", "There must be someone to write a review about :)"), at: [0, 0, 0], px: 24, py: 34, size: 15, fit: true, weight: 600, alpha: 1, d: 2.2 });
  cl.dust(cl.left, [1.8, 2, 1.6], .0024, ["#d9b8ff", "#ffffff"]);
  return { cam: slow({ az: 0, el: .05, r: fit(w * 1.0, h) * 1.07, sy: -.335 }, .22, .35), look: LOOK.plum, plates, dof: .45, fade: .3 };
}

// ---------- session: a beam for every discipline, the longer the more points, semester after semester ----------
export function session(cl, f, all, D) {
  const r = cl.r, { x0, W, top, end } = table(D), A = f.grades, sems = [...new Set(A.map((g) => g.sem || 0))].sort((a, b) => a - b), heads = sems.length > 1 && sems.length < 5 ? sems : [], unit = D.height / VIEW, HEAD = .85, REST = .62; // heights of a line with the number of a semester and of the last line, in rows
  // as many rows as can be read; every semester keeps its share of them
  const most = Math.max(4, Math.floor((top - end) * unit / 25 - heads.length * HEAD)), few = A.length > most ? Math.max(3, Math.floor(most - REST)) : A.length, part = (heads.length ? heads : [null]).map((s) => { const a = s === null ? A : A.filter((g) => (g.sem || 0) === s); return { s, a, n: Math.max(1, Math.floor(few * a.length / A.length)) }; }); for (let left = few - part.reduce((a, q) => a + q.n, 0), i = 0; left > 0; i = (i + 1) % part.length) if (part[i].n < part[i].a.length) { part[i].n++; left--; }
  const shown = part.reduce((a, q) => a + q.n, 0), rest = A.length - shown, row = Math.min(.17, (top - end) / (shown + heads.length * HEAD + (rest ? REST : 0))), X = (p) => x0 + W * clamp(p / 100), plates = [], px = Math.round(clamp(row * unit * .5, 12, 16)), each = Math.floor(200000 / shown), pts = (p) => num(p, p % 1 ? 1 : 0); let line = top, k0 = 0;
  for (const q of part) {
    if (q.s !== null) { plates.push({ tick: true, a: say(`${q.s || "?"} семестр`, `Semester ${q.s || "?"}`), at: [x0, line - row * HEAD * .42, 0], size: px - 1, d: .25 + k0 * .04, alpha: 1, weight: 600, color: "#8fd8ee" }); line -= row * HEAD; }
    for (const g of q.a.slice(0, q.n)) { const i = k0++, y = line - row * .30, yy = y - Math.min(row * .40, .052), x = X(g.points), best = g === A[0], c = best ? "#ffc24a" : g.points >= 91 ? "#6ff0d2" : g.points >= 75 ? "#56b6ff" : "#8f9bff", L = x - x0, o = .02 + .5 * i / shown, th = Math.min(row, .11); line -= row; cl.mark(g.s >= 0 ? "s" + g.s : "", "");
      for (let k = 0; k < each; k++) { const u = r(), v = (r() + r() + r() - 1.5) * th * (.04 + .08 * u), z = (r() + r() - 1) * th * .3; if (r() < .45) cl.put(x0, yy + v, z, .0022, dim(c, .8), o + .4 * r(), MODE.run, L, 0, 0, .10 + .25 * r()); else cl.put(x0 + L * u, yy + v, z, .0017 + .001 * r(), dim(c, .10 + .5 * u * u * r()), o + .4 * u); }
      for (let k = 0; k < 500; k++) { const v = onBall(r), q = th * .12 * Math.pow(r(), .5); cl.put(x + v[0] * q, yy + v[1] * q, v[2] * q, .003, blend(c, [1, 1, 1], .5), o + .4); }
      plates.push({ tick: true, a: g.name, at: [x0, y, 0], size: px, d: .3 + i * .04, alpha: 1, weight: 600, max: .76 }, { tick: true, a: pts(g.points), at: [x0 + W, y, 0], side: "r", size: px, d: .8 + i * .04, alpha: 1, weight: 700, color: best ? "#ffd27a" : null }); }
  }
  if (rest) plates.push({ tick: true, size: px - 1, d: 1, alpha: .72, a: more(rest, "дисциплина", "дисциплины", "дисциплин", "subject", "subjects"), at: [x0, line - row * REST * .5, 0], weight: 500 });
  cl.dust(cl.left, [1.6, 2, 1.4], .0022, ["#8fe6ff", "#ffffff"]);
  return flat({ look: LOOK.petrol, plates, order: (t) => .15 + .85 * clamp(t / 2.4) });
}

// ---------- streams: everybody on the lessons of this student, a lecture hall seen from the place of the lecturer ----------
export function streams(cl, f, all, D) {
  // One seat is one unit. The camera stands in the centre of the arcs, so every row takes the whole width: big people in front, small ones far away.
  const r = cl.r, n = f.people, far = 3.2, wide = Math.atan(T * D.aspect * .87), high = .40, up = .98, k0 = Math.log(far) / (far - 1), a0 = high / (up * k0), Rf = Math.sqrt(n / (2 * wide * (1 + far) / 2 * a0)), rows = Math.max(3, Math.round(a0 * Rf)), R = Array.from({ length: rows }, (_, k) => Rf * (1 + (far - 1) * k / (rows - 1))), total = R.reduce((a, b) => a + b, 0), mid = Rf * (1 + far) / 2 * .62, seats = [], plates = [];
  let left = n, sum = 0, th = 0; const turn = R.map((q) => (th += up / q) - up / q / 2), Y = R.map((q, k) => (turn[k] / th - .5) * high * q); R.forEach((q, k) => { sum += n * q / total; const c = k === rows - 1 ? left : Math.round(sum) - (n - left); left -= c; for (let j = 0; j < c; j++) seats.push([k, ((j + .5) / c * 2 - 1) * wide]); });
  const mine = seats.reduce((b, s, i) => { const d = Math.abs(s[0] - rows * .30) + Math.abs(s[1] - .02) * 60; return d < b[1] ? [i, d] : b; }, [0, 1e9])[0], close = seats.map(([k, a], i) => [i, Math.hypot((k - seats[mine][0]) * .9, (a - seats[mine][1]) * Math.min(R[k], R[seats[mine][0]] * 1.3))]).filter(([i]) => i !== mine).sort((a, b) => a[1] - b[1]), friend = new Map(close.slice(0, Math.min(CROWD, f.friends.length)).map(([i], q) => [i, q])), weight = seats.map(([k], i) => Math.pow(Rf / R[k], 1.1) * (i === mine ? 4 : 1)), each = 196000 / weight.reduce((a, b) => a + b, 0);
  seats.forEach(([k, a], i) => { const me = i === mine, q = R[k]; cl.mark("", me ? "me" : friend.has(i) ? "f" + friend.get(i) : ""); const cx = Math.sin(a) * q + (r() - .5) * .10, cz = mid - Math.cos(a) * q, y = Y[k] - .45 + (r() - .5) * .08, c = me ? "#ffc24a" : blend(["#6fa8ff", "#8f86ff", "#4fc8ff", "#b78bff"][Math.floor(r() * 4)], "#ffffff", .22 * r()), o = .03 + .92 * (.8 * k / rows + .2 * r()), tilt = (r() - .5) * .10, wd = .37 + .05 * r(), hs = 1 + .12 * (r() - .5), sz = .021 * Math.pow(q / Rf, .75), m = Math.round(each * weight[i]);
    for (let e = 0; e < m; e++) { const v = onBall(r), rim = Math.pow(1 - Math.abs(v[2]), 2.2); let p, b; if (r() < .44) { p = [tilt + v[0] * .155 * hs, .69 + v[1] * .20 * hs, v[2] * .16]; b = .10 + 1.0 * rim; } else { const h = Math.abs(v[1]), low = r() < .25 ? r() * .22 : 0; p = [Math.sign(v[0]) * Math.pow(Math.abs(v[0]), .8) * wd, h * .44 - low, v[2] * .17]; b = (.07 + .85 * rim) * (1 - low * 3.6); } cl.put(cx + p[0], y + p[1], cz + p[2], sz, dim(c, b * (me ? 1.5 : .95)), o, MODE.shake, .006, .010, .006); }
    if (me) plates.push({ a: say("Ты", "You"), at: [cx, y + 1.0, cz], color: "#ffc24a", ink: "#1a1204", d: 1.7, lift: 20 }); });
  cl.mark(); const desk = chooser(R.map((q) => Math.pow(q, .2))); for (let e = 0; e < 30000; e++) { const k = desk.at(r()), a = (r() * 2 - 1) * (wide + .02), q = R[k] - .3; cl.put(Math.sin(a) * q, Y[k] - .52 + (r() - .5) * .04, mid - Math.cos(a) * q, .019 * Math.pow(R[k] / Rf, .75), dim("#7a86ff", .16 + .4 * r() * r()), .02 + .75 * k / rows); }
  cl.dust(cl.left, [Rf * 1.6, Rf * 1.6, Rf * 2.4], .028, ["#9fb4ff", "#ffffff"]);
  return { lay: true, cam: (t) => ({ az: Math.sin(t * .35) * .022, el: Math.sin(t * .27) * .025, r: mid * (1 + .10 * Math.exp(-t * .7)), sy: -.41 }), look: LOOK.indigo, plates, order: (t) => .02 + .98 * clamp(t / 2.8), dof: .15, fade: .25, found: `${seats.length} people, ${rows} rows` };
}

// ---------- friends: the closer the star, the more lessons together ----------
export function friends(cl, f) {
  const r = cl.r, A = f.friends.slice(0, CROWD), n = A.length, peak = A[0].n, plates = [{ a: say("Ты", "You"), at: [0, 0, .06], color: "#ffc24a", ink: "#1a1204", d: .8, lift: 16 }], P = [], low = A[n - 1].n, near = A.map((q, i) => ((q.n - low) / Math.max(1, peak - low) + 1 - i / Math.max(1, n - 1)) / 2), all = A.reduce((v, q) => v + 4900 + 11900 * q.n / peak, 0), part = Math.min(1, 226000 / all); cl.mark("me"); ball(cl, 16000, [0, 0, 0], .075, "#ffc24a", { kind: 4, s: .028, spin: .62 });
  A.forEach((q, i) => { const a = i * 2.399963 + .9, d = .24 + .37 * Math.pow(1 - near[i], .8) + (i % 3) * .022, x = Math.cos(a) * d * .74, y = Math.sin(a) * d * 1.12, z = Math.sin(i * 1.7) * .16, c = i < 3 ? ["#ff5f4a", "#3fd6a4", "#58a6ff"][i] : blend("#b9c8ff", BRIGHT[i % 10], .25), R = .017 + .034 * Math.sqrt(q.n / peak); P.push([x, y, z]); cl.mark("f" + i); ball(cl, Math.round(part * (3300 + 5200 * q.n / peak)), [x, y, z], R, c, { kind: [4, 0, 1][i % 3], s: .05, spin: .3 }); cl.mark(); const l = Math.hypot(x, y, z), s = (q.n / peak); line(cl, Math.round(part * (1200 + 5200 * s)), [[x * .11 / l, y * .11 / l, z * .11 / l], [x * (1 - R / l), y * (1 - R / l), z]], .0021, dim(c, .75), { w: .0024 + .005 * s, run: .7, speed: .16 + .2 * s, hot: .15 }); line(cl, Math.round(part * (400 + 1500 * s)), [[x, y, z], [x * .11 / l, y * .11 / l, z * .11 / l]], .0019, dim("#ffd98a", .7), { w: .003, run: 1, speed: .2 }); if (q.name) plates.push({ a: q.name, b: i < 3 ? `${pairs(q.n)} ${say("вместе", "together")}` : null, at: [x, y, z + R], color: i < 3 ? c : null, ink: i < 3 ? "#0a0a16" : null, d: 1 + i * .07, lift: 12, small: i > 2 }); });
  cl.dust(cl.left, [1.8, 2.2, 1.6], .0024, ["#b9c8ff", "#ffffff", "#ffd98a"]);
  return { cam: slow({ az: 0, el: .06, r: fit(1.04, 1.42), sy: -.41 }, .30, .3), look: LOOK.indigo, plates, dof: .4, fade: .35, n };
}

// ---------- widgets: places caught for this student, and for everybody ----------
export function widgets(cl, f, all, D) {
  const r = cl.r, A = f.places, few = A.length > 7 ? 6 : A.length, rest = A.slice(few), AUTO = "#ffc24a", LINE = "#69b1ff", { top, x0, W } = table(D), q = list(cl, A.slice(0, few).map((s) => ({ name: s.name, right: [[s.auto ? num(s.auto) : "–", .78, AUTO], [s.line ? num(s.line) : "–", 1, "#8fc2ff"]], lights: [...Array(s.auto).fill([AUTO, "", "me"]), ...Array(s.line).fill([LINE, "", "me"])] })), D, { from: top - .07, to: -.21 + (rest.length ? .07 : 0), share: 90000, max: .5 }), at = (s, y) => [x0 + W * s, y, 0];
  const head = { tick: true, side: "r", size: 13, d: .3, alpha: 1, weight: 600 }; q.plates.push({ ...head, a: say("автозапись", "auto-booking"), at: at(.78, top), color: AUTO, dy: -2 }, { ...head, a: say("очередь", "waitlist"), at: at(1, top), color: "#8fc2ff", dy: -2 });
  if (rest.length) { const y = q.end - .03, o = { tick: true, size: q.px, d: .8, alpha: .85, weight: 600 }, sum = (k) => num(rest.reduce((a, v) => a + v[k], 0)); q.plates.push({ ...o, a: more(rest.length, "вид", "вида", "видов", "sport", "sports"), at: at(0, y) }, { ...o, side: "r", a: sum("auto"), at: at(.78, y), color: AUTO }, { ...o, side: "r", a: sum("line"), at: at(1, y), color: "#8fc2ff" }); }
  // everybody's places: a field of small lights, the own ones shine
  const n = all.caught, own = [...A.flatMap((s) => Array(s.auto).fill(AUTO)), ...A.flatMap((s) => Array(s.line).fill(LINE))], y1 = -.30, tall = .18, g = Math.sqrt(W * tall / n), cols = Math.floor(W / g), step = W / cols, y2 = y1 - Math.ceil(n / cols) * step; for (let i = 0; i < n; i++) { const c = own[i], x = x0 + (i % cols + .5) * step, y = y1 - (Math.floor(i / cols) + .5) * step, b = c ? 1.3 : .30 + .3 * r(), s = c ? .42 : .22; cl.mark("", c ? "me" : "all"); for (let k = 0; k < (c ? 130 : 56); k++) { const v = onBall(r), d = step * s * Math.pow(r(), .5); cl.put(x + v[0] * d, y + v[1] * d, v[2] * d, c ? .0022 : .0017, dim(c || "#7f9cff", b), .30 + .66 * i / n, MODE.shake, .0010, .0010, .01); } }
  q.plates.push({ tick: true, a: say(`Всем студентам за год: ${num(n)}\u00a0${plural(n, "запись", "записи", "записей")}`, `All students this year: ${num(n)}\u00a0${n === 1 ? "booking" : "bookings"}`), at: at(0, y2 - .05), size: 16, d: 1.4, alpha: 1, weight: 600 });
  cl.dust(cl.left, [1.6, 2, 1.4], .0022, ["#9fc4ff", "#ffffff"]);
  return flat({ look: LOOK.blue, plates: q.plates, order: (t) => clamp(t / 3.4) });
}

// null: pages that share a world: the first four are one shot (journey.js), the last two another one (finale.js)
export const PICTURES = { intro: null, hours: null, room: null, buildings: null, lessons, subjects, teachers, session, sport, streams, friends, widgets, people: null, final: null };
export { LOOK, fit, slow, BRIGHT };
