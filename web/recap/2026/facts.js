// One student's year -> numbers and phrases of the pages. No drawing here.
import { ROOMS } from "./rooms.js";
export const num = (n, d = 0) => n.toLocaleString("ru-RU", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: n >= 1e4 }).replace(/\s/g, "\u00a0");
export const plural = (n, a, b, c) => { const t = Math.abs(n) % 100, o = t % 10; return t > 10 && t < 20 ? c : o === 1 ? a : o > 1 && o < 5 ? b : c; };
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export const date = (d) => { const t = new Date(Date.UTC(2026, 0, 1 + d)); return t.getUTCDate() + "\u00a0" + MONTHS[t.getUTCMonth()]; };
export const BUILDINGS = { 13: "Кронверкский, 49", 273: "Ломоносова, 9", 275: "Биржевая, 14", 279: "Гривцова, 14", 15: "Песочная, 14" };
const ON = { 13: "Кронверкском", 273: "Ломоносова", 275: "Биржевой", 279: "Гривцова", 15: "Песочной" }; // "на ..."
const count = (list) => { const m = new Map(); for (const x of list) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
export const pairs = (n) => `${num(n)}\u00a0${plural(n, "пара", "пары", "пар")}`;
// "Математический анализ (продвинутый уровень)" -> "Математический анализ"
const short = (s) => s.replace(/\s*\(.*?\)\s*/g, " ").split(" / ")[0].trim();

export function facts(p) {
  const L = p.lessons, known = L.filter((l) => BUILDINGS[l[1]]), b = count(known.map((l) => l[1])).filter(([, n]) => n >= 3).slice(0, 5), top = b[0]?.[0] || 13;
  const every = count(L.filter((l) => l[2] && BUILDINGS[l[1]]).map((l) => l[1] + "|" + l[2])).map(([k, n]) => ({ b: +k.split("|")[0], room: k.split("|")[1], n })), rooms = every.filter((r) => ROOMS[r.b].has(r.room) || ROOMS[r.b].has(r.room.split("/")[0])), main = b.some(([id]) => id === rooms[0]?.b) ? rooms[0].b : top; // the film starts at the building of the room of the year
  const byDay = new Map(); for (const l of known) (byDay.get(l[0]) || byDay.set(l[0], new Set()).get(l[0])).add(l[1]); const moves = [...byDay.values()].filter((s) => s.size > 1).length;
  const subjects = count(L.map((l) => short(p.subjects[l[3]]))).map(([name, n]) => ({ name, n })), byTeacher = count(L.filter((l) => l[4] >= 0).map((l) => l[4])), teachers = byTeacher.map(([i, n]) => { const [last, first, ...mid] = p.teachers[i].split(" "); return { last, first: first || "", mid: mid.join(" "), n }; });
  const nth = new Map(subjects.map((s, i) => [s.name, i])), grades = [...p.grades].map((g) => ({ ...g, name: short(g.name), s: nth.get(short(g.name)) ?? -1 })).sort((a, c) => c.points - a.points), kinds = [0, 1, 2].map((k) => L.filter((l) => l[5] === k).length);
  // every lesson with the numbers of its subject and teacher in the lists above, the teacher is -1 when nobody is named
  const who = new Map(byTeacher.map(([i], k) => [i, k])), all = L.map((l) => ({ day: l[0], b: l[1], s: nth.get(short(p.subjects[l[3]])), t: who.get(l[4]) ?? -1, kind: l[5] }));
  const { auto, line } = p.widgets, sum = (o, name) => Object.keys(o).reduce((a, k) => a + (short(k) === name ? o[k] : 0), 0), places = [...new Set([...Object.keys(auto), ...Object.keys(line)].map(short))].map((name) => ({ name, auto: sum(auto, name), line: sum(line, name) })).sort((a, c) => c.auto + c.line - a.auto - a.line);
  return { p, all, lessons: L.length, bars: p.bars || 0, buildings: b.map(([id, n]) => ({ id, n })), main, here: rooms.filter((r) => r.b === main), most: every[0]?.n || 0, tie: every.length > 1 && every[0].n === every[1].n, moves, subjects, teachers, grades, kinds, sport: p.sport, visits: p.sport?.visits.reduce((a, v) => a + v[1], 0) || 0, friends: p.friends.map((q) => ({ n: q.n, name: [q.first, q.last].filter(Boolean).join(" ") })), widgets: p.widgets, places, caught: places.reduce((a, s) => a + s.auto + s.line, 0), people: p.people || 0, hours: p.hours?.n >= 10 ? p.hours : null, start: p.start };
}

// The number of the student among the students of ITMO.Widgets, null when it is not known yet. all: null when the totals of all of them are not known
export const place = (f, all) => { const k = f.widgets.rank; return all && k >= 1 && k <= all.growth[all.growth.length - 1] ? k : null; };

const GOOD = 3000; // a place in the university below this one is not told
// The phrases. title: lines of the big text, lead: a sentence under it. A page is left out when its fact is poor.
const balls = (n) => n % 1 ? "балла" : plural(n, "балл", "балла", "баллов");
export function phrases(f, all) {
  const o = {}, W = plural, n = all ? all.growth[all.growth.length - 1] : 0, rank = place(f, all);
  o.intro = { title: ["Твой год", "в ИТМО"], lead: `вместе с\u00a0ITMO.Widgets${f.start > 5 ? `, с\u00a0${date(f.start)} по 23\u00a0декабря` : ""}` };
  if (f.hours) o.hours = { title: [num(f.hours.n), W(f.hours.n, "час", "часа", "часов")], lead: `в корпусах ИТМО${f.hours.n >= 72 ? `, это ${num(Math.round(f.hours.n / 24))}\u00a0${W(Math.round(f.hours.n / 24), "сутки", "суток", "суток")} без перерыва` : ""}${f.hours.place && f.hours.place <= GOOD ? `. ${num(f.hours.place)}-е\u00a0место в университете` : ""}` };
  if (f.lessons >= 3) { const k = [["лекция", "лекции", "лекций"], ["практика", "практики", "практик"], ["лабораторная", "лабораторные", "лабораторных"]].map((w, i) => f.kinds[i] ? `${num(f.kinds[i])}\u00a0${W(f.kinds[i], ...w)}` : "").filter(Boolean); o.lessons = { title: [num(f.lessons), W(f.lessons, "пара", "пары", "пар")], lead: (k.length > 1 ? k.slice(0, -1).join(", ") + " и " + k[k.length - 1] : k[0] || "") }; }
  if (f.here.length >= 3) { const r = f.here[0]; o.room = { title: [r.room, "аудитория"], lead: r.n < f.most ? `${pairs(r.n)} за год` : `Аудитория года: ${pairs(r.n)}${f.tie ? "" : ", больше, чем где-либо ещё"}` }; }
  const nb = f.buildings.length; if (nb >= 2) o.buildings = { title: [num(nb), W(nb, "корпус", "корпуса", "корпусов")], lead: f.moves >= 2 ? `${num(f.moves)}\u00a0${W(f.moves, "день", "дня", "дней")} с парами в разных корпусах` : `Больше всего пар на ${ON[f.buildings[0].id]}` };
  const s = f.subjects; if (s.length >= 3) o.subjects = { title: [num(s.length), W(s.length, "предмет", "предмета", "предметов")], lead: `${num(f.lessons)}\u00a0${W(f.lessons, "пара", "пары", "пар")}, это ${num(f.lessons * 1.5, f.lessons % 2 ? 1 : 0)}\u00a0${f.lessons % 2 ? "часа" : W(f.lessons * 1.5, "час", "часа", "часов")}` };
  const t = f.teachers; if (t.length >= 3) o.teachers = { title: [num(t.length), W(t.length, "преподаватель", "преподавателя", "преподавателей")], lead: `Чаще всех ${[t[0].last, t[0].first, t[0].mid].filter(Boolean).join(" ")}: ${pairs(t[0].n)}` };
  const g = f.grades; if (g.length >= 3) { const best = `Лучший результат: ${g[0].name}, ${num(g[0].points, g[0].points % 1 ? 1 : 0)}`, d = W(g.length, "дисциплина", "дисциплины", "дисциплин"); o.session = f.bars ? { title: [num(f.bars, f.bars % 1 ? 1 : 0), `${balls(f.bars)} в БАРС`], lead: `${num(g.length)}\u00a0${d} ${W(g.length, "закрыта", "закрыты", "закрыто")} за год. ${best}` } : { title: [num(g.length), d], lead: `${W(g.length, "Закрыта", "Закрыты", "Закрыто")} за год. ${best}` }; }
  if (f.visits >= 3) o.sport = { title: [num(f.sport.points), W(f.sport.points, "балл", "балла", "баллов")], lead: `за физкультуру: ${num(f.visits)}\u00a0${W(f.visits, "занятие", "занятия", "занятий")}${f.sport.visits.length > 6 ? ` по ${num(f.sport.visits.length)}\u00a0${W(f.sport.visits.length, "виду", "видам", "видам")} спорта` : ""}${f.sport.contests ? ` и ${num(f.sport.contests)}\u00a0${W(f.sport.contests, "соревнование", "соревнования", "соревнований")}` : ""}` };
  const fr = f.friends; if (fr.length >= 3) o.friends = { title: [num(fr.length), W(fr.length, "друг", "друга", "друзей")], lead: `на одних парах с тобой${fr[0].name ? `. Чаще всех ${fr[0].name}: ${num(fr[0].n)}\u00a0${W(fr[0].n, "раз", "раза", "раз")}` : ""}` };
  if (f.people >= 10) o.streams = { title: [num(f.people), W(f.people, "человек", "человека", "человек")], lead: "на твоих потоках, считая тебя" };
  if (f.caught >= 3 && all?.caught) o.widgets = { title: [num(f.caught), W(f.caught, "запись", "записи", "записей")], lead: "на физкультуру через ITMO.Widgets" };
  if (n) o.people = { title: [num(n), W(n, "студент", "студента", "студентов")], lead: `теперь в ITMO.Widgets${f.widgets.faculty >= 3 ? `, ${num(f.widgets.faculty)} из них с твоего факультета` : ""}${rank ? `. Твой номер — ${num(rank)}` : ""}` };
  const row = { subjects: [s.length, W(s.length, "предмет", "предмета", "предметов")], teachers: [t.length, W(t.length, "преподаватель", "преподавателя", "преподавателей")] }, list = [f.hours && [f.hours.n, `${W(f.hours.n, "час", "часа", "часов")} в корпусах`], [f.lessons, W(f.lessons, "пара", "пары", "пар")], f.hours?.nights >= 3 ? [f.hours.nights, `${W(f.hours.nights, "ночь", "ночи", "ночей")} в ИТМО`] : row.subjects, f.bars ? [f.bars, `${balls(f.bars)} в БАРС`] : row.teachers, f.visits >= 3 && [f.sport.points, `${W(f.sport.points, "балл", "балла", "баллов")} за спорт`]].filter((q) => q && q[0]);
  for (const q of [row.subjects, row.teachers, [nb, W(nb, "корпус", "корпуса", "корпусов")]]) if (list.length < 4 && q[0] && !list.some((v) => v[1] === q[1])) list.push(q);
  o.final = { title: ["Мой год", "в ИТМО"], list: list.map(([v, a]) => [num(v, v % 1 ? 1 : 0), a]) };
  return o;
}
