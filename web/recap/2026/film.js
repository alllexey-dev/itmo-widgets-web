// The film: turns pages, moves the camera, draws the text, makes the picture and the video. The pictures come from builder.js, which works in a
// worker. index.html?p=<profile id>#<page id>. Test hooks: window.film (see the end).
import { clamp, mix, smooth } from "./engine.js";
import { glow } from "./glow.js";
import { letters } from "./cloud.js"; import { ease, eye, mixCam, camAt, curveAt, thick, detail } from "./track.js";
import { inside as inApp, year, edge, hand as handOver } from "./app.js";
import { facts, phrases } from "./facts.js"; import { say, language } from "./words.js";
import { createUI } from "./ui.js"; import { DISPLAY, TEXT } from "./fonts.js";

const $ = (q) => document.querySelector(q), stage = $("#stage"), canvas = $("#gl"), query = new URLSearchParams(location.search), root = document.documentElement.style, INK = "#fff";
if (query.has("clean")) document.body.classList.add("clean");
let inflate = true; try { new DecompressionStream("deflate-raw"); } catch { inflate = false; }
const G = inflate && glow(canvas); if (!G) { sorry("Нужен браузер поновее. Обнови его и открой страницу ещё раз", false); throw new Error("an old browser"); }
const css = (c) => `rgb(${c.map((v) => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055))).join()})`, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const [{ PROFILES, ALL }] = await Promise.all([year(), Promise.race([wait(5000), Promise.all([`700 100px ${DISPLAY}`, `500 20px ${TEXT}`, `600 14px ${TEXT}`].flatMap((f) => [document.fonts.load(f, "0123"), document.fonts.load(f, "Год часов ёЁ")])).catch((e) => console.warn("fonts", e))])]); // without them the text stands in the fonts of the system
let ui = createUI(stage, edge.top); const screen = ui, ORDER = ["intro", "hours", "room", "buildings", "lessons", "subjects", "teachers", "session", "sport", "streams", "friends", "widgets", "people", "final"], digits = ["20", "26"].map((q) => letters(q, `700 $ ${DISPLAY}`));

// ---------- the builder: a worker, or the same code here when there are no module workers ----------
let ask, chore = () => false; const tries = new Map(); // failures of the pages and pairs of this student
const failed = (e) => { console.error("builder", e); window.TROUBLE = String(e); sorry("Что-то сломалось. Попробуй ещё раз"); };
// A picture or a map did not work out (no memory): it is asked for again, after the third time the film goes on without it
function missed({ seq: n, error, q }) {
  if (n !== seq) return; console.warn("builder", q, error.slice(0, 300)); if (q.do === "layer") return; const key = q.id || q.a + " " + q.b, times = (tries.get(key) || 0) + 1; tries.set(key, times);
  if (q.do === "map") { const i = nth(q.a); if (maps[i]) maps[i] = times > 2 ? { plain: true } : null; return; }
  const p = pages[nth(q.id)]; if (!p) return; const group = world(p) ? pages.filter((o) => world(o) === world(p)) : [p]; if (times > 2) return drop(group);
  setTimeout(() => { if (n !== seq) return; for (const o of group) o.asked = null; want(nth(q.id)); }, 400 * times);
}
async function here() { const { builder } = await import("./builder.js"), B = builder((m) => m.error ? missed(m) : got(m)); ask = (q) => B.on(q); chore = () => B.work(); await B.ready; }
if (query.has("main") || !window.Worker || !window.OffscreenCanvas) await here();
else { const W = new Worker(new URL("worker.js", import.meta.url), { type: "module" }), waiting = []; let live = false; ask = (q) => live ? W.postMessage(q) : waiting.push(q);
  W.onmessage = ({ data }) => { if (data.hello) { live = true; W.postMessage({ sheet: document.querySelector('link[href*="fonts.css"]').href }); waiting.forEach((q) => W.postMessage(q)); } else if (data.error) data.q ? missed(data) : failed(data.error); else got(data); };
  W.onerror = async (e) => { if (live) return failed(e.message); W.terminate(); ask = (q) => waiting.push(q); await here(); waiting.forEach((q) => ask(q)); }; }

// ---------- state ----------
const FLY = calm ? .6 : 2.6; let pages = [], person = 0, F = null, seq = 0, cur = 0, t = 0, clock = 0, turn = null, wish = null, drag = [0, 0], pull = [0, 0], held = false, scale = 1, busy = false;
// Pictures are asked for when their page is near and thrown away when it is far: three textures of 262144 points each. Pages of one world
// (journey, finale) come together, their city comes later in parts. maps[i]: pairs of points between the pages i and i + 1.
let maps = [], towns = {}, loads = []; const nth = (id) => pages.findIndex((p) => p.id === id), world = (p) => WORLDS[p.id], WORLDS = { intro: "journey", hours: "journey", room: "journey", buildings: "journey", people: "finale", final: "finale" };
const shape = () => G.W / G.H, stale = (p) => !!p.pic?.lay && Math.abs(p.pic.at.aspect / shape() - 1) > .01, fresh = (i) => !!pages[i]?.pic && !stale(pages[i]), twins = (i) => !!pages[i]?.pic?.same && pages[i].pic.same === pages[i + 1]?.pic?.same;
const late = []; // new pictures of lists that came while one of them is flying
function got(m) {
  if (m.seq !== seq || (m.page && nth(m.page) < 0)) return; if (m.page && turn && pages[nth(m.page)].pic) return void late.push(m); if (m.page) { const p = pages[nth(m.page)], old = p.pic; p.asked = null; p.pic = m.pic; p.pic.f = G.upload(m.cloud); if (old) G.free(old.f); const i = nth(m.page); for (const k of old ? [i - 1, i] : []) if (maps[k]) { if (maps[k].tex) G.drop(maps[k].tex); maps[k] = null; } if (i === cur && old && p.shown) show(p); }
  else if (m.layer) loads.push([towns[m.layer] = { born: 1e9 }, G.parts(m.cloud)]);
  else if (m.map) { const i = nth(m.map[0]); if (maps[i]) maps[i].tex = G.pairs(m.pairs); }
}
function want(i) { const p = pages[i]; if (!p || fresh(i) || (turn && p.pic)) return; const a = Math.round(shape() * 1e4), key = world(p) ? "w" : a; if (p.asked === key) return; for (const q of world(p) ? pages.filter((o) => WORLDS[o.id] === world(p)) : [p]) q.asked = key; ask({ do: "page", seq, id: p.id, aspect: shape(), text: ui.measure({ ...p, ink: INK }) / ui.height, height: ui.height }); }
const joined = (i) => { if (!fresh(i) || !fresh(i + 1)) return false; if (twins(i)) return true; if (!maps[i]) { maps[i] = {}; ask({ do: "map", seq, a: pages[i].id, b: pages[i + 1].id }); } return !!(maps[i].tex || maps[i].plain); };
const can = (i) => fresh(cur) && fresh(i) && joined(Math.min(i, cur)); // the way from this page to the page i is ready
function near() { for (const i of [cur, cur + 1, cur - 1]) want(i); joined(cur); if (cur) joined(cur - 1); if (can(cur + 1)) want(cur + 2); }
function forget(all) {
  const keep = (i) => !all && (Math.abs(i - cur) <= 2 || (turn && (turn.from === i || turn.to === i))), alive = (p, i) => keep(i) || pages.some((o, j) => keep(j) && world(p) && world(o) === world(p));
  pages.forEach((p, i) => { if (p.pic && !alive(p, i)) { G.free(p.pic.f); p.pic = null; p.asked = null; } }); maps.forEach((m, i) => { if (m?.tex && (all || Math.abs(i - cur) > 2)) { G.drop(m.tex); maps[i] = null; } });
  for (const k in towns) if (!pages.some((p, i) => world(p) === k && alive(p, i))) { if (towns[k].f) G.free(towns[k].f); else loads = loads.filter(([o]) => o !== towns[k]); delete towns[k]; }
}
// Pages that cannot be shown leave the film
function drop(group) {
  if (turn) return void setTimeout(() => drop(group), 300); const now = pages[cur]; maps.forEach((m) => m?.tex && G.drop(m.tex)); maps = []; wish = null; pages = pages.filter((p) => !group.includes(p));
  if (!pages.length) return failed("no pages"); if (group.includes(now)) { cur = Math.min(cur, pages.length - 1); want(cur); if (open && !busy) until(() => fresh(cur)).then(() => enter(cur)); } else { cur = pages.indexOf(now); if (now.shown) ui.bars(pages.length, cur); }
}
function load(i) { forget(true); tries.clear(); late.length = 0; person = i; F = facts(PROFILES[i]); const w = phrases(F, ALL); seq++; pages = ORDER.filter((k) => w[k]).map((id) => ({ id, ...w[id], pic: null, asked: null })); maps = []; loads = []; turn = wish = null; cur = 0; ask({ do: "start", seq, language: language(), person: PROFILES[i], all: ALL, ids: pages.map((p) => p.id), digits }); }
// Waits until a condition holds, the builder keeps working
const until = async (f) => { for (let i = 0; !f(); i++) { if (!chore()) await new Promise((r) => setTimeout(r, 4)); pour(); if (window.TROUBLE) throw new Error(window.TROUBLE); } };
const pour = (all) => { while (loads.length) { const [o, step] = loads[0], f = step(); if (f) { o.f = f; o.born = clock; loads.shift(); } if (!all) return true; } return false; };
const show = (p) => { p.shown = true; const s = p.pic; ui.show({ ...p, plates: s.plates, ink: INK, plate: s.look.plate, plateInk: s.look.plateInk, foot: p.id === "final" ? 100 : 30, world: !!s.world }); p.bottom = ui.bottom; };
function enter(i, { back = false, whole = false } = {}) { for (const p of pages) p.shown = false; cur = i; const p = pages[i], s = p.pic; p.whole = whole; t = back || calm ? s.rest || 0 : 0; show(p); ui.bars(pages.length, i); if (busy) return; document.body.classList.toggle("last", i === pages.length - 1); document.body.classList.toggle("first", !i); $("meta[name=theme-color]").content = css(s.look.bg); history.replaceState(null, "", "#" + p.id); }
// Kinds of flights. fly: share of the time standing still at the start, spread in time, bend of the streams, how early the colour changes
const PLAIN = { len: FLY, fly: [0, .45, .16, 0] }, WAYS = { "intro hours": { len: 3.4, fly: [0, .55, .05, 0] }, "lessons subjects": { len: 3, fly: [0, .6, .12, 0] }, "subjects teachers": { len: 3, fly: [0, .5, .20, 0] }, "teachers session": { len: 2.8, fly: [0, .4, .18, .0] }, "streams friends": { len: 3.2, fly: [.22, .25, .12, .92] } };
const lenOf = (a, b) => ({ "people final": 3.6, "hours room": 2.7, "hours buildings": 2.7, "room buildings": 2.7 })[a + " " + b] || (WAYS[a + " " + b] || PLAIN).len; // seconds of a flight
const kind = (a) => { const A = pages[a].pic, B = pages[a + 1].pic, w = WAYS[pages[a].id + " " + pages[a + 1].id] || PLAIN, shared = !!A.world && A.world === B.world, same = !!A.same && A.same === B.same; return { shared, same, grows: same || !!B.candles, // the next picture lights up by itself, otherwise it comes complete
     fly: w.fly, len: calm ? .6 : lenOf(pages[a].id, pages[a + 1].id) }; };
function go(i) { // only to a neighbour
  i = clamp(i, cur - 1, cur + 1); if (turn || i === cur || !pages[i]) return; if (!can(i)) return want(i); const a = Math.min(cur, i), w = kind(a);
  normal(); pinch = null; turn = { from: cur, to: i, k: 0, t0: t, half: false, ...w, map: w.same || calm ? null : maps[a].tex || null };
}
// A tap: one page on or back. Taps during a flight are remembered: it hurries up, then the next one starts.
const tap = (d) => { if (busy || !open) return; document.body.classList.add("going"); wish = clamp((wish ?? (turn ? turn.to : cur)) + d, 0, pages.length - 1); if (!turn && wish === cur) wish = null; };
// Zoom. Closer than 1 the finished picture gets bigger like a photo, around the point between the fingers, and the big text makes room for it.
// Farther than 1 the camera moves away and more of the city comes in. A turn of the page brings it back. lens: now, aim: where it goes
const lens = { z: 1, x: 0, y: 0 }, aim = { z: 1, x: 0, y: 0 }, clear = () => smooth(1.08, 1.45, lens.z), dist = (c) => c.r / Math.max(1, lens.z);
const bounds = () => { const s = pages[cur].pic; return s.world ? [clamp(camAt(s.cam, t, s.rest || 0).r / 7000, .38, .8), 6] : [.7, 4]; };
// z: the new zoom; c: the point of the picture (as it lies without zoom) that comes to n on the screen
const place = (z, c, n) => { const m = Math.max(0, z - 1); aim.z = z; aim.x = clamp(n[0] - z * c[0], -m, m); aim.y = clamp(n[1] - z * c[1], -m, m); }, under_ = (n) => aim.z < 1 ? n : [(n[0] - aim.x) / aim.z, (n[1] - aim.y) / aim.z];
const calmDown = () => { const [lo, hi] = bounds(), z = Math.abs(aim.z - 1) < .07 ? 1 : clamp(aim.z, lo, hi); if (z !== aim.z) place(z, under_([0, 0]), [0, 0]); }, normal = (now) => { Object.assign(aim, { z: 1, x: 0, y: 0 }); if (now) Object.assign(lens, aim); };
// One picture in the state of the moment
const camOf = (i, t) => { const s = pages[i].pic, c = camAt(s.cam, t, s.rest || 0), wide = Math.max(1, .462 / shape(), s.world ? 1 + .8 * (shape() - .462) : 1); return { ...c, r: c.r * wide / Math.min(1, lens.z), az: c.az + pull[0], el: clamp(c.el + pull[1], -.6, 1.5) }; };
const view = (i, t, cam = camOf(i, t), whole = pages[i].whole) => { const s = pages[i].pic; return { f: s.f, cam, t, order: s.order && !whole ? curveAt(s.order, t) : 1, fade: s.fade, dof: s.dof, size: s.world ? thick({ r: dist(cam) }) : Math.pow(Math.max(1, lens.z), -.45) }; };
// The city under the pages that stand in it: comes up when it is ready
const under = (v, s, gain) => { const c = towns[s.world]; return c?.f && gain > 0 ? { ...v, f: c.f, gain: s.gain * gain * smooth(0, 1.2, clock - c.born), order: detail({ r: dist(v.cam) }) } : null; };
const mixLook = (a, b, k) => { const o = { ...a }; for (const q of ["bg", "bg2", "glow", "spot"]) o[q] = a[q].map((v, i) => mix(v, b[q][i], k)); for (const q of ["bloom", "gain", "exp"]) o[q] = mix(a[q], b[q], k); return o; };
let last = 0; const line = (i) => (pages[i].bottom ?? last) / ui.height, HALF = .56;
// The icon of the app on the last page: when everything else is there, it gathers over the river between the fortress and
// the bridge (pic.badge: a place in the world)
function icon() {
  const i = pages.length - 1, here = turn ? (turn.half ? turn.to : turn.from) === i : cur === i, B = pages[i].pic?.badge; if (!here || !B) return null;
  const k = calm ? 1 : clamp((t - 1.7) / 2.8), light = turn && !turn.half ? 1 - smooth(0, HALF * .6, turn.k) : 1, move = calm ? 0 : 1, c = camOf(i, t), { R } = eye(c), v = [0, 1, 2].map((q) => (R[q] * (B[0] - c.t[0]) + R[3 + q] * (B[1] - c.t[1]) + R[6 + q] * (B[2] - c.t[2])) / c.r), z = 1 - v[2], ty = Math.tan(.36);
  return { x: v[0] / (z * ty * shape()) + (c.sx || 0), y: v[1] / (z * ty) + (c.sy || 0) + Math.sin(t * .9) * .010 * move, size: .069 * Math.min(1, lens.z), light, turn: [Math.sin(t * .6) * .32 * move, Math.sin(t * .75 + 1) * .12 * move, k] };
}
// Everything that depends on time is computed here from the state, so a frame can be repeated.
function step(dt) {
  clock += dt; const q = Math.min(1, dt * (pinch ? 28 : down?.pan ? 20 : 8)); if (aim.z < 1 && !pinch && !turn) aim.z = Math.max(aim.z, bounds()[0]); /* the camera has flown up meanwhile */ for (const k in lens) lens[k] = Math.abs(aim[k] - lens[k]) < 1e-4 ? aim[k] : mix(lens[k], aim[k], q);
  if (!held) t += dt * (turn || t < Math.max(6, pages[cur].pic.rest || 0) ? 1 : 1 - clear()); /* what is looked at closely does not move away */ for (const i of [0, 1]) pull[i] += (drag[i] - pull[i]) * Math.min(1, dt * 7); let textK = 1, o;
  if (turn) { turn.k += dt / turn.len * (wish === null || wish === turn.to ? 1 : 2.5 + 1.5 * Math.min(3, Math.abs(wish - turn.to))); if (!held) turn.t0 += dt; const back = turn.to < turn.from; if (!turn.half && turn.k > HALF) { turn.half = true; enter(turn.to, { back, whole: back || !turn.grows }); } if (!turn.half) textK = 1 - smooth(0, .22, turn.k); if (turn.k >= 1) { turn = null; forget(); late.splice(0).forEach(got); } }
  if (!turn && wish !== null) { if (wish === cur) wish = null; else { const i = cur + Math.sign(wish - cur); if (can(i)) go(i); else want(i); } }
  if (turn) { // drawn from the earlier page to the later one, in both directions
    const back = turn.to < turn.from, A = pages[turn.from].pic, B = pages[turn.to].pic, tb = turn.half ? t : back || calm ? B.rest || 0 : 0, look = mixLook(A.look, B.look, smooth(.15, .85, turn.k)), text = mix(line(turn.from), turn.half ? ui.bottom / ui.height : line(turn.from), smooth(.56, .95, turn.k)), k = clamp(turn.k), whole = back || !turn.grows;
    let a, b, u, km = k; if (turn.shared) { // one world: the camera travels; the building is closed before the camera leaves it
      const opens = pages[turn.to].id === "room" && turn.same, closes = pages[turn.from].id === "room" && turn.same; km = opens ? smooth(back ? .5 : .12, 1, k) : closes ? smooth(0, back ? .8 : .55, k) : k; const kc = ease(closes && !back ? (k - .28) / .72 : opens && back ? k / .85 : k), cam = mixCam(camOf(turn.from, turn.t0), camOf(turn.to, tb), kc); a = view(turn.from, turn.t0, cam); b = view(turn.to, tb, cam, whole); u = under({ ...a, fade: mix(A.fade, B.fade, kc), dof: mix(A.dof, B.dof, kc) }, A, 1); if (u) u.gain *= mix(A.gain, B.gain, kc) / A.gain; }
    else { const rest = A.rest || 0, cam = camOf(turn.from, turn.t0); // left in the middle of the way over the city: the camera goes up from where it is
      a = view(turn.from, turn.t0, back || turn.t0 > rest ? cam : mixCam(cam, camOf(turn.from, rest), ease(k / .6))); b = view(turn.to, tb, undefined, whole); u = under(a, A, 1 - smooth(rest ? .15 : 0, rest ? .55 : .40, k)) || under(b, B, smooth(.30, .85, k)); }
    const same = turn.same; o = { a: back ? b : a, b: back ? a : b, k: back ? 1 - km : km, map: same ? null : turn.map, fly: turn.fly, look, text, layer: u }; if (!turn.half) t = turn.t0; }
  else { const a = view(cur, t); o = { a, look: pages[cur].pic.look, text: ui.bottom / ui.height, layer: under(a, pages[cur].pic, 1) }; }
  last = ui.bottom; return { o: { ...o, icon: icon(), t: clock, text: o.text * (1 - clear()), lens: { ...lens, z: Math.max(1, lens.z) } }, textK };
}
let paper = "#000", pinch = null, down = null; // what the fingers do
function draw(dt, out = null) { const { o, textK } = step(dt); paper = css(o.look.bg2); root.setProperty("--bg", paper); root.setProperty("--ink", INK); G.render(o, out); const second = !!turn && turn.half !== turn.to < turn.from; ui.frame(t, textK, (q) => G.project(q, ui.width, ui.height, second), dt || 1, lens, clear()); }

// ---------- size, loop, quality ----------
let shaped = 0, was = 0, checks = 30;
function fit() { const w = stage.clientWidth, h = stage.clientHeight, d = Math.min(devicePixelRatio || 1, 2) * scale; ui.size(w, h); G.resize(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d))); if (shape() !== was) { was = shape(); shaped = performance.now(); } }
let prev = 0, slow = 0, times = [], frozen = query.has("still"), open = false, lost = false;
// Fewer points and a smaller picture when frames are slow. A phone that saves power shows 30 frames a second whatever is drawn: a cheap picture is
// tried for a moment, and when it is no faster, everything goes back and this pace counts as normal.
let pace = 0, trial = null; const lower = () => { if (G.use > .7) G.use = G.use > .9 ? .8 : .6; else if (scale > .55) scale *= .85; };
function tune(gap) {
  times.push(gap); if (times.length > 45) times.shift(); if (times.length < 45) return; const m = [...times].sort((a, b) => a - b)[22];
  if (trial) { G.use = trial.use; scale = trial.scale; if (m < trial.m * .85) lower(); pace = m; trial = null; times = []; }
  else if (m < Math.max(24, pace * 1.2) || m > 250) slow = 0;
  else if (++slow > 45) { slow = 0; times = []; if (pace) lower(); else { trial = { m, use: G.use, scale }; G.use = .5; scale *= .75; } }
}
// The card has thrown everything away (a phone short of memory, a tab in the background): the page starts again where it was
const revive = () => { if (!lost || document.hidden) return; if (performance.now() < 8000) sorry("Телефону не хватает памяти. Закрой лишние вкладки и попробуй ещё раз"); else location.reload(); };
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; setTimeout(revive, 300); });
document.addEventListener("visibilitychange", () => { times = []; revive(); });
function loop(now) {
  requestAnimationFrame(loop); if (frozen || busy || !open || lost) { prev = now; times = []; return; } const gap = now - prev; prev = now; const dt = Math.min(.05, gap / 1000 || 0); tune(gap);
  // lists are made for the shape of the screen: made again when it has settled
  fit(); if (now - shaped > 250 || !pages[cur + 1]?.pic) near(); draw(dt); if (checks && --checks % 6 === 5 && G.mend()) draw(0); pour() || chore();
}

// ---------- gestures: tap or swipe turns the page, drag turns the city, a long press stops time, two fingers zoom, then one finger moves the picture ----------
const fingers = new Map(), let_go = () => { down = pinch = null; held = false; drag = [0, 0]; }, spot = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2, e.clientX, e.clientY]; };
const two = () => { const [a, b] = [...fingers.values()]; return { n: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: Math.max(20, Math.hypot(a[2] - b[2], a[3] - b[3])) }; }, soft = (z, [lo, hi]) => z > hi ? hi * Math.pow(z / hi, .3) : z < lo ? lo * Math.pow(z / lo, .3) : z;
const panning = (e, moved) => { const n = spot(e); return { id: e.pointerId, pan: true, x: e.clientX, y: e.clientY, at: performance.now(), moved, c: under_(n), v: [0, 0], last: [...n, performance.now()] }; };
stage.addEventListener("pointerdown", (e) => { if (busy) return; if (e.isPrimary) fingers.clear(); fingers.set(e.pointerId, spot(e)); stage.setPointerCapture(e.pointerId);
  if (!e.isPrimary) { if (pinch) return; let_go(); if (fingers.size !== 2 || turn) return; const q = two(); pinch = { d: q.d, z: aim.z, c: under_(q.n), lim: bounds() }; held = true; return; } // a second finger: neither a tap nor a swipe
  if (aim.z > 1.02 && !turn) down = panning(e, 0); else down = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), moved: 0, base: [...drag] }; held = true; });
stage.addEventListener("pointermove", (e) => { if (!fingers.has(e.pointerId)) return; const n = spot(e); fingers.set(e.pointerId, n); if (pinch) { if (fingers.size > 1) { const q = two(); place(soft(pinch.z * q.d / pinch.d, pinch.lim), pinch.c, q.n); } return; } if (down?.id !== e.pointerId) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down.moved = Math.max(down.moved, Math.hypot(dx, dy)); if (down.pan) { if (down.moved > 8) place(aim.z, down.c, n); const now = performance.now(), s = Math.max(1, now - down.last[4]) / 1000; down.v = [0, 1].map((i) => mix(down.v[i], (n[i] - down.last[i]) / s, .4)); down.last = [...n, now]; } else if (down.moved > 8) drag = [-dx * .0032, clamp(dy * .0016, -.3, .3)]; });
const up = (e) => { fingers.delete(e.pointerId); if (pinch) { if (fingers.size > 1) return; calmDown(); const [id, n] = [...fingers][0] || []; let_go(); if (n && aim.z > 1.02) { down = panning({ pointerId: id, clientX: n[2], clientY: n[3] }, 99); held = true; } return; } if (down?.id !== e.pointerId) return; const dx = e.clientX - down.x, dy = e.clientY - down.y, ms = performance.now() - down.at, r = stage.getBoundingClientRect(); held = false; if (down.pan && down.moved >= 8) { if (performance.now() - down.last[4] < 60) { const c = under_([0, 0]); place(aim.z, c, down.v.map((v) => v * .14)); } } else if (down.moved < 8 && ms < 350) tap(e.clientX - r.left < r.width * .28 ? -1 : 1); else if (ms < 320 && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) tap(dx < 0 ? 1 : -1); else if (ms < 320 && Math.abs(dy) > 60) tap(dy < 0 ? 1 : -1); let_go(); };
stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", (e) => { fingers.delete(e.pointerId); if (pinch) calmDown(); let_go(); });
addEventListener("keydown", (e) => { if (["ArrowRight", " ", "ArrowDown"].includes(e.key) && e.target === document.body) tap(1); if (["ArrowLeft", "ArrowUp"].includes(e.key)) tap(-1); if (!e.metaKey && !e.ctrlKey && !busy && open && !turn) { if ("+=".includes(e.key)) zoom(1.4); if (e.key === "-") zoom(1 / 1.4); if (e.key === "0") normal(); } });

// On a computer: the wheel and a pinch on a trackpad zoom around the cursor, a swipe to the side turns the page. On the way back it stops at 1 until the wheel rests
let rolled = 0, stood = 0; const zoom = (k, n = [0, 0]) => { const now = performance.now(), [lo, hi] = bounds(); if (now - stood < 260) { stood = now; return; } let z = clamp(aim.z * k, lo, hi); if (aim.z !== 1 && (aim.z > 1 ? z < 1.01 : z > .99)) { z = 1; stood = now; } place(z, under_(n), n); };
addEventListener("wheel", (e) => { e.preventDefault(); if (busy || !open) return; const now = performance.now(), unit = e.deltaMode ? 30 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit; if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy)) { if (now - rolled < 700 || Math.abs(dx) < 12) return; rolled = now; return tap(dx > 0 ? 1 : -1); } if (!turn && now - rolled > 700) zoom(Math.exp(-clamp(dy, -120, 120) * (e.ctrlKey ? .012 : .0022)), spot(e)); }, { passive: false });
let grip = 1; for (const s of ["gesturestart", "gesturechange"]) addEventListener(s, (e) => { e.preventDefault(); if (fingers.size || busy || !open || turn) return; if (s === "gesturechange") zoom(e.scale / grip, spot(e)); grip = e.scale || 1; }); // Safari on a computer

// ---------- sharing ----------
const save = (blob, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
const phone = /Android|iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
// On a phone a file goes to the share sheet, which opens only right after a tap; elsewhere it is saved. "saved", "shared", "closed" without sending, "late": a new tap is needed
async function give(blob, name) { if (inApp) return handOver(blob, name); const f = new File([blob], name, { type: blob.type }); if (phone && navigator.canShare?.({ files: [f] })) { if (navigator.userActivation && !navigator.userActivation.isActive) return "late"; try { await navigator.share({ files: [f] }); return "shared"; } catch (e) { if (e.name === "AbortError") return "closed"; if (e.name === "NotAllowedError") return "late"; } } save(blob, name); return "saved"; }
// Runs f with everything laid out for a w x h picture. The text for it stands in a hidden room of its own and the screen keeps its text; over the
// picture on the screen lies its copy (still) or, when a video is made, the frames that go into it.
const room = document.createElement("div"); room.id = "room"; document.body.append(room); const inside = createUI(room);
async function studio(w, h, live, f) {
  if (busy) return null;
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"), k = 390, was = pages[cur], keep = t; let over = c; if (!live) { over = document.createElement("canvas"); over.width = G.W; over.height = G.H; over.getContext("2d").drawImage(canvas, 0, 0); }
  over.className = live ? "take" : "copy"; busy = true; normal(true); fingers.clear(); let_go(); canvas.after(over); document.body.classList.toggle("taking", live); room.style.width = k + "px"; room.style.height = k * h / w + "px"; ui = inside; ui.size(k, Math.round(k * h / w)); G.resize(w, h);
  try { return await f(c, x, w / k); } finally { ui = screen; fit(); turn = wish = null; late.splice(0).forEach(got); cur = Math.max(0, pages.indexOf(was)); want(cur); try { await until(() => fresh(cur)); busy = false; enter(cur, { back: true, whole: true }); t = keep; near(); draw(0); } finally { busy = false; over.remove(); document.body.classList.remove("taking"); } }
}
function compose(x, w, h, s) { x.drawImage(canvas, 0, 0, w, h); ui.paint(x, s, { bg: paper }); }
async function picture() { return studio(1080, 1920, false, async (c, x, s) => { turn = wish = null; near(); const soon = performance.now() + 6000; await until(() => fresh(cur) && (!world(pages[cur]) || towns[world(pages[cur])]?.f || performance.now() > soon)); show(pages[cur]); t = Math.max(t, pages[cur].pic.rest || 0, 8); clock += 2; draw(0); compose(x, 1080, 1920, s); return new Promise((r) => c.toBlob(r, "image/png")); }); }
// The whole year as a video: every page for a couple of seconds, without sound, a minute at most (that is how long a story can be).
let stop = false; // the student has changed their mind
async function video(progress) {
  const type = ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((q) => window.MediaRecorder && MediaRecorder.isTypeSupported(q)); if (!type) return null; const w = 720, h = 1280;
  stop = false; return studio(w, h, true, async (c, x, s) => { turn = wish = null; want(0); await until(() => fresh(0)); cur = 0; near(); const soon = performance.now() + 6000; await until(() => stop || (can(1) && (towns.journey?.f || performance.now() > soon))); if (stop) return null; const rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 7e6 }), parts = [], all = new Promise((r) => rec.onstop = rec.onerror = r); rec.ondataavailable = (e) => parts.push(e.data);
    // the screen stays on; while the page is hidden the recorder waits
    let lock = null; const awake = () => navigator.wakeLock?.request("screen").then((l) => lock = l, () => {}), seen = () => { if (document.hidden) { if (rec.state === "recording") rec.pause(); } else { if (rec.state === "paused") rec.resume(); awake(); } }; awake(); document.addEventListener("visibilitychange", seen);
    enter(0); clock += 2; draw(0); compose(x, w, h, s); rec.start();
    const each = new Map(pages.map((p) => [p, p.id === "final" ? 6.5 : p.pic?.watch || (p.id === "buildings" ? 11 : 3.6)])), total = [...each.values()].reduce((a, b) => a + b, 0), ids = pages.map((p) => p.id), flights = [...ids].reduce((a, b, i) => a + (i ? lenOf(ids[i - 1], b) : 0), 0) * HALF, rate = Math.max(1, (total + flights) / 55.5); let done = 0, now = performance.now(), best = 0;
    await new Promise((end, bad) => { const f = () => { try { if (stop) return end(); if (rec.state === "inactive" || lost || window.TROUBLE) throw new Error("the recorder has stopped"); const n = performance.now(), dt = Math.min(.1, (n - now) / 1000) * rate; now = n; near(); pour() || chore(); if (t > (pages[cur].pic.watch || each.get(pages[cur])) && !turn) { if (cur === pages.length - 1) return end(); if (can(cur + 1)) { done += each.get(pages[cur]); go(cur + 1); } } draw(dt); compose(x, w, h, s); progress?.(best = Math.max(best, clamp((done + (turn && !turn.half ? 0 : Math.min(t, each.get(pages[cur])))) / total))); requestAnimationFrame(f); } catch (e) { bad(e); } }; f(); }).finally(() => { document.removeEventListener("visibilitychange", seen); lock?.release(); });
    if (rec.state !== "inactive") { rec.stop(); await all; } return stop ? null : new Blob(parts, { type }); });
}
// The two buttons. A video for a phone waits for a second tap: a share sheet does not open by itself a minute after the first one,
// and it stays when the sheet has been closed
const pic = $("#pic"), vid = $("#vid"), halt = $("#stop"), end = $("#end"), name = (b, s) => b.firstElementChild.textContent = s, names = [pic, vid, halt].map((b) => b.textContent); let ready = null;
const hands = (off) => { pic.disabled = vid.disabled = off; }, told = async (b, s) => { name(b, s); await wait(2500); name(b, names[b === pic ? 0 : 1]); };
function keep(file) { ready = file; document.body.classList.toggle("got", !!file); name(vid, file ? file.label : names[1]); name(halt, file ? say("Не сейчас", "Not now") : names[2]); }
async function hand(b, blob, file, label) { const r = await give(blob, file); if (r === "late" || (r === "closed" && b === vid)) keep({ blob, file, label }); else { if (ready) keep(null); if (r === "saved") await told(b, say("Сохранено", "Saved")); } }
pic.onclick = async () => { hands(true); try { const p = await picture(); if (p) await hand(pic, p, "itmo-2026.png", say("Отправить", "Send")); } catch (e) { console.error(e); await told(pic, say("Не получилось", "Didn’t work")); } finally { hands(false); } };
halt.onclick = () => { if (ready) keep(null); else stop = true; }; addEventListener("keydown", (e) => { if (e.key === "Escape") halt.onclick(); });
vid.onclick = async () => {
  hands(true); try { if (ready) return await hand(vid, ready.blob, ready.file, ready.label);
    const v = await video((k) => { name(vid, `${say("Записываю", "Recording")}, ${Math.round(k * 100)}%`); end.style.setProperty("--done", k); }); end.style.removeProperty("--done"); name(vid, names[1]);
    if (v) await hand(vid, v, "itmo-2026." + (v.type.includes("mp4") ? "mp4" : "webm"), say("Отправить видео", "Send the video")); else if (!stop) await told(vid, say("Здесь не записать", "Can’t record here")); }
  catch (e) { console.error(e); await told(vid, say("Не получилось", "Didn’t work")); } finally { hands(false); end.style.removeProperty("--done"); }
};

// ---------- start ----------
const who = $("#who select"); PROFILES.forEach((p, i) => who.add(new Option(p.label, i))); const at = (id) => Math.max(0, nth(id));
async function begin(i, id) { open = false; normal(true); load(i); cur = at(id); fit(); want(cur); await until(() => fresh(cur)); wish = null; enter(cur); open = true; }
who.onchange = async () => { const id = pages[cur].id; who.blur(); await begin(+who.value, id); if (frozen) draw(0); };
who.value = Math.max(0, PROFILES.findIndex((p) => p.id === (query.get("p") || "me"))); await begin(+who.value, location.hash.slice(1)); addEventListener("hashchange", () => { const i = at(location.hash.slice(1)); if (i !== cur && !turn && !busy) { wish = null; Math.abs(i - cur) === 1 ? tap(i - cur) : begin(person, pages[i].id); } });
// Tests: film.shot("hours", 4) draws that page at 4 s; film.between("hours", .5) the middle of the flight to the next page, film.between("hours", .5, 5, -1) to the one before.
const settle = async (i) => { cur = i; fit(); want(i); await until(() => fresh(i)); near(); await until(() => !pages[i].pic.world || towns[pages[i].pic.world]?.f); pour(true); };
window.film = { G, lens, aim, bounds, zoom(z, x = 0, y = 0) { place(z, [x, y], [x, y]); Object.assign(lens, aim); draw(0); return { ...lens, clear: clear() }; }, get ui() { return ui; }, get pages() { return pages; }, get cur() { return cur; }, get turn() { return turn; }, get t() { return t; }, go, picture, video, near, can, freeze(v = true) { frozen = v; },
  async shot(id, s = 5) { frozen = true; turn = wish = null; await settle(at(id)); enter(cur); t = s; clock = 20 + s; for (const k in towns) towns[k].born = -9; draw(0); draw(0); const p = pages[cur].pic; return { id: pages[cur].id, bottom: ui.bottom, used: p.used, ms: p.ms, info: p.found || p.made, plates: ui.placed().map((q) => [q.a, q.on]), lines: ui.lines().map((l) => [l.s, Math.round(l.x + l.w)]) }; },
  async between(id, k, from = 5, dir = 1) { await film.shot(id, from); near(); await until(() => can(cur + dir)); await until(() => { const w = pages[cur + dir].pic.world; return !w || towns[w]?.f; }); for (const q in towns) towns[q].born = -9; go(cur + dir); const len = turn.len; for (let s = 0, n = Math.round(k * len / .04); s < n; s++) step(.04); draw(0); return { turn: !!turn }; },
  bench(n = 30) { const px = new Uint8Array(4), a = performance.now(); for (let i = 0; i < n; i++) draw(.016); G.gl.readPixels(0, 0, 1, 1, G.gl.RGBA, G.gl.UNSIGNED_BYTE, px); return { ms: +((performance.now() - a) / n).toFixed(2), err: G.gl.getError() }; } };
draw(0); requestAnimationFrame(loop); document.body.classList.add("ready"); window.READY = true;
