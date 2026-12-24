// The language of the page: Russian unless the app says "en". The page and its worker each keep it and learn it before the first phrase is made
// (app.js, builder.js), so words are looked up when they are needed and not when a file is loaded.
let en = false;
export const speak = (language) => { en = language === "en"; };
export const language = () => en ? "en" : "ru";
export const say = (ru, english) => en ? english : ru;
// n: 1 пара, 2 пары, 5 пар; 1 class, 2 classes
export const plural = (n, a, b, c, one, many) => { if (en) return n === 1 ? one : many; const t = Math.abs(n) % 100, o = t % 10; return t > 10 && t < 20 ? c : o === 1 ? a : o > 1 && o < 5 ? b : c; };
export const num = (n, d = 0) => n.toLocaleString(en ? "en-US" : "ru-RU", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: n >= 1e4 }).replace(/\s/g, "\u00a0");
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"], ENGLISH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const date = (d) => { const t = new Date(Date.UTC(2026, 0, 1 + d)), day = t.getUTCDate(), m = t.getUTCMonth(); return en ? `${ENGLISH[m]}\u00a0${day}` : `${day}\u00a0${MONTHS[m]}`; };
export const month = (m) => en ? ENGLISH[m].slice(0, 3) : ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"][m];
// 1st, 2nd, 3rd, 11th; in Russian 1-е
export const nth = (n) => num(n) + (en ? n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th" : "-е");
const STREETS = { 13: ["Кронверкский, 49", "Kronverksky 49", "на Кронверкском", "at Kronverksky"], 273: ["Ломоносова, 9", "Lomonosova 9", "на Ломоносова", "at Lomonosova"], 275: ["Биржевая, 14", "Birzhevaya 14", "на Биржевой", "at Birzhevaya"], 279: ["Гривцова, 14", "Grivtsova 14", "на Гривцова", "at Grivtsova"], 15: ["Песочная, 14", "Pesochnaya 14", "на Песочной", "at Pesochnaya"] };
export const known = (id) => id in STREETS, building = (id) => STREETS[id][+en], at = (id) => STREETS[id][2 + en];
export const more = (n, a, b, c, one, many) => en ? `${num(n)} more ${n === 1 ? one : many}` : `Ещё ${num(n)} ${plural(n, a, b, c)}`;
export const pairs = (n) => `${num(n)}\u00a0${plural(n, "пара", "пары", "пар", "class", "classes")}`;
