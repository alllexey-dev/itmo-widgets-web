// Builds pictures and pairs of points away from the page. It works in a worker (worker.js); where a worker cannot start, the page runs it between frames.
// Asks: { do: "start", seq, language, person, all, ids, digits } a student, the totals of all of them and the pages to show; { do: "page", seq, id, aspect, text, height } a picture, text: where the
// text of the page ends (share of the height, which is in CSS pixels); { do: "map", seq, a, b } pairs between two pages. Answers: { page, pic, cloud }, { layer, cloud }, { map, pairs },
// { error, q: the question that failed }.
import { Cloud, loadCity, grab } from "./cloud.js"; import { PICTURES } from "./pictures.js"; import { journey } from "./journey.js"; import { finale } from "./finale.js"; import { facts } from "./facts.js"; import { track, curve, camAt } from "./track.js"; import { keys, match } from "./match.js"; import { speak } from "./words.js";
const WORLD = { intro: journey, hours: journey, room: journey, buildings: journey, people: finale, final: finale };
export function builder(post) {
  let S = null, D = null; const asks = [], later = [], clock = () => performance.now(), json = (u) => grab(u).then((r) => r.json()), trouble = (e, q) => { const { do: what, id, a, b, seq } = q; post({ seq, error: String(e?.stack || e), q: { do: what, id, a, b } }); };
  const ready = Promise.all([loadCity(), json("plans.json"), json("routes.json")]).then(([city, plans, routes]) => D = { city, plans, routes });
  // functions of time become tables; what the flights need stays here
  const pack = (id, s, cl) => { cl.done(); const cam = track(s.cam), at = s.rest || 4; S.keys[id] = keys(cl, camAt(cam, at)); const { cl: _, cam: __, order, ...rest } = s; return { ...rest, plates: s.plates || [], cam, order: order ? curve(order) : null, at: S.shape[id] }; };
  const send = (page, pic, cl, copy) => { const c = copy ? { p: cl.p.slice(), c: cl.c.slice(), m: cl.m.slice() } : { p: cl.p, c: cl.c, m: cl.m }; post({ seq: S.seq, page, pic, cloud: c }, [c.p.buffer, c.c.buffer, c.m.buffer, pic.cam.buffer, ...(pic.order ? [pic.order.buffer] : [])]); };
  function build(id, quiet) { // quiet: only the names and places for the pairs
    const a = clock(), at = S.shape[id] || { aspect: .4621, text: .3, height: 844 }, world = WORLD[id], ctx = { ...D, ...at, digits: S.digits, prev: S.prev, next: S.next };
    if (!world) { const cl = new Cloud(S.ids.indexOf(id) + 7), s = PICTURES[id](cl, S.f, S.all, ctx); s.used = cl.n; const pic = pack(id, s, cl); pic.ms = Math.round(clock() - a); if (!quiet) send(id, pic, cl); return; }
    const w = world(S.f, S.all, ctx), mine = S.ids.filter((q) => WORLD[q] === world), seq = S.seq; for (const q of mine) { const s = w.pics[q]; s.used ??= s.cl.n; const pic = pack(q, s, s.cl); pic.ms = Math.round(clock() - a); if (!quiet) send(q, pic, s.cl, mine.some((o) => o !== q && w.pics[o].cl === s.cl)); } if (quiet) return;
    for (const f of w.jobs) later.push([seq, f]); later.push([seq, () => { w.layer.done(); const { p, c, m } = w.layer; post({ seq, layer: w.pics[mine[0]].world, cloud: { p, c, m } }, [p.buffer, c.buffer, m.buffer]); }]);
  }
  const act = { start({ seq, language, person, all, ids, digits }) { speak(language); later.length = 0; S = { seq, f: facts(person), all, ids, digits, keys: {}, shape: {}, prev: Object.fromEntries(ids.map((q, i) => [q, ids[i - 1]])), next: Object.fromEntries(ids.map((q, i) => [q, ids[i + 1]])) }; },
    page({ id, aspect, text, height }) { S.shape[id] = { aspect, text, height }; build(id); },
    map({ a, b }) { for (const q of [a, b]) if (!S.keys[q]) build(q, true); const m = match(S.keys[a], S.keys[b], { wave: a === "intro" ? "bottom" : "top" }); post({ seq: S.seq, map: [a, b], pairs: m }, [m.buffer]); } };
  return { ready, on(q) { if (q.do === "start") asks.length = 0; asks.push(q); }, get busy() { return !!(D && (asks.length || later.length)); },
    // one piece of work
    work() { if (!D) return false; const q = asks.shift(); if (q) { if (q.do === "start" || q.seq === S?.seq) try { act[q.do](q); } catch (e) { trouble(e, q); } return true; } const j = later.shift(); if (!j) return false; if (j[0] === S.seq) try { j[1](); } catch (e) { trouble(e, { do: "layer", seq: S.seq }); } return true; } };
}
