// Every sport of the catalog -> its figure. figureOf(name) always answers: an unknown sport gets the medal.
// Files: { figures: { key: (F) => {...} }, rules: [[/regex/i, "key"], ...] }; the first rule that fits wins, files go in this order.
const FILES = ["blocks", "esports", "dance", "fight", "outdoor", "travel", "fields", "tables", "samples"];
export const FIGURES = {}, RULES = [], OWNER = {};
for (const f of FILES) { try { const m = (await import(`./${f}.js`)).default; for (const k in m.figures) { FIGURES[k] = m.figures[k]; OWNER[k] = f; } RULES.push(...m.rules); } catch (e) { if (!/fetch|find module|404/i.test(String(e))) console.error(f, e); } }
export const figureOf = (name) => { const r = RULES.find(([q, k]) => q.test(name) && FIGURES[k]); return r ? r[1] : "medal"; };
FIGURES.medal ||= (F) => { F.c("#ffc24a").ball(.2); };
