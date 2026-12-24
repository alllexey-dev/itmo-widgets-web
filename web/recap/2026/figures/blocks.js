// A block of grass: a cube of 16 x 16 squares on every face, seen the way games show blocks: turned by 45 degrees, from 30 degrees above.
// The pattern of the squares is our own.
import { rng } from "../engine.js";
const W = .60, S = 16, GRASS = ["#78c44a", "#5ea238", "#97dd68", "#4a8a2b"], DIRT = ["#a56d48", "#7d4f33", "#cb9468", "#55351f", "#99958f"], HANG = [3, 2, 3, 4, 3, 2, 2, 3, 4, 2, 3, 3, 2, 4, 3, 2];
const pickFrom = (r, w) => { let v = r(), i = 0; while (i < w.length - 1 && v > w[i]) v -= w[i++]; return i; };
function grass(F) {
  const r = rng(16), grid = (f) => Array.from({ length: S * S }, (_, i) => f(i % S, Math.floor(i / S))), green = () => GRASS[pickFrom(r, [.36, .30, .20, .14])], dirt = () => DIRT[pickFrom(r, [.40, .27, .17, .12, .04])], top = grid(green), side = (o) => grid((x, y) => y < HANG[(x + o) % S] ? green() : dirt());
  // one face: squares of an even colour, a thin seam between them; light: how much light the face gets
  const face = (cells, at, light) => { const by = new Map(); cells.forEach((c, i) => by.set(c, [...(by.get(c) || []), i])); for (const [c, list] of by) F.add(W * W * list.length / cells.length, (q) => { const i = list[Math.floor(q() * list.length)], u = (i % S + .04 + .92 * q()) / S - .5, v = .5 - (Math.floor(i / S) + .04 + .92 * q()) / S; return { p: at(u * W, v * W), b: light }; }, { c, d: 3, s: .82 }); };
  F.put([0, 0, 0], { rx: .5236 }, () => F.put([0, 0, 0], { ry: -Math.PI / 4 }, () => { const h = W / 2; face(top, (u, v) => [u, h, -v], 1); face(side(0), (u, v) => [u, v, h], .60); face(side(7), (u, v) => [h, v, -u], .30); }));
}
export default { figures: { grass }, rules: [[/minecraft|майнкрафт/i, "grass"]] };
