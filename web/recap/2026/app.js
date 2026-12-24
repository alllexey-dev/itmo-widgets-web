// The page inside the ITMO.Widgets app (docs/features/recap.md of the app): the app hands over the year of one student, hears when the first page is
// drawn and takes the files to share. In a browser `inside` is false: the prototype shows the students of profiles.js, the site asks to open the app (boot.js).
// Messages are JSON with a type. To the app: ready; drawn; ahead; failed { reason: offline | broken | old }; file { name, mime, size }, piece { data }, share.
// From the app: start { year: { student, all }, top, bottom, language: ru | en }, next, shared { done }, refused.
import { speak, language } from "./words.js";
const port = window.itmoRecap || window.webkit?.messageHandlers?.itmoRecap; // Android puts the first one on the page of its own origin only, iOS the second one
export const inside = !!port;
export const edge = { top: 0, bottom: 0 }; // the bars of the system over the page, in CSS pixels
export const tell = (type, more) => port.postMessage(JSON.stringify({ type, ...more }));

const waiting = new Map(), wait = (...types) => new Promise((r) => types.forEach((t) => waiting.set(t, r)));
const hear = (text) => { const m = JSON.parse(text), f = waiting.get(m.type); waiting.delete(m.type); f?.(m); };
if (inside) { window.itmoRecapHear = hear; if (window.itmoRecap) window.itmoRecap.onmessage = (e) => hear(e.data); }

// ---------- the year ----------
const known = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== null && v !== undefined));
// Whatever is unknown becomes an empty list or a missing number, and the pages about it are left out (phrases in facts.js)
const whole = (s) => { s = known(s); return { start: 0, subjects: [], teachers: [], lessons: [], grades: [], friends: [], ...s, hours: s.hours?.n ? known(s.hours) : null, sport: s.sport?.visits?.length && s.sport.points !== null ? s.sport : null, widgets: { auto: {}, line: {}, ...known(s.widgets) } }; };
export async function year() {
  if (!inside) return import("./profiles.js");
  const start = wait("start"); tell("ready"); const { year: { student, all }, top, bottom, language } = await start; speak(language); Object.assign(edge, { top, bottom }); translate(); dress();
  return { PROFILES: [whole(student)], ALL: all?.students ? { growth: [all.students], caught: all.sportSignUps || 0 } : null };
}
// index.html is in Russian; everything else is said by the scripts
export function translate() {
  if (language() === "ru") return; document.documentElement.lang = language(); document.title = "Your year at ITMO, 2026"; const $ = (q) => document.querySelector(q);
  for (const [id, text, label] of [["#pic", "Share", "Share a picture"], ["#vid", "Video", "Save a video"], ["#stop", "Cancel"]]) { $(id).firstElementChild.textContent = text; if (label) $(id).setAttribute("aria-label", label); } $("#cue").firstChild.textContent = "Next ";
}
// The picture goes under the bars of the system, the words keep clear of them; between the line of pages and the title there is room for the close button of the app
function dress() {
  const { top } = edge, low = Math.min(edge.bottom, 8), under = top + 62; // the strip of gestures is thin and in the middle: a few pixels are enough, and the pictures keep their size
  const sheet = [...document.styleSheets].find((s) => /film\.css/.test(s.href)); // rules go through the object model: the site forbids <style> in the page
  for (const rule of ["#who { display: none !important; }", `.bars { top: ${top + 12}px; }`, `.sign { bottom: ${low + 8}px; }`, `#end { bottom: ${low + 32}px; }`, `#cue { bottom: ${low + 44}px; }`, `#stage > .take { top: ${under}px; width: min(92%, calc((100vh - ${under + low + 108}px) * .5625)); }`]) sheet.insertRule(rule, sheet.cssRules.length);
}

// ---------- the end of loading ----------
// Two frames later the first page is on the screen and not only asked for
export const drawn = () => requestAnimationFrame(() => requestAnimationFrame(() => tell("drawn")));
export const failed = (retry) => tell("failed", { reason: !retry ? "old" : navigator.onLine ? "broken" : "offline" });
// index.html#ahead: the files of the page go to the cache of the web view, nothing is drawn. Names of the files are found in the scripts themselves
export async function ahead() {
  const seen = new Set(["profiles.js"]), get = async (name) => { if (seen.has(name)) return; seen.add(name); const r = await fetch(new URL(name, import.meta.url)); if (!name.endsWith(".js")) return r.arrayBuffer(); const dir = name.slice(0, name.lastIndexOf("/") + 1), text = await r.text(), list = JSON.parse(text.match(/const FILES = (\[.*?\])/)?.[1] || "[]"); // the list is of figures/index.js
    await Promise.all([...list.map((q) => `${dir}${q}.js`), ...[...text.matchAll(/["'](\.\/)?([\w/-]+\.(?:js|json))["']/g)].map(([, near, q]) => (near ? dir : "") + q)].map(get)); };
  await Promise.allSettled([...["film.js", "worker.js", "dots.json", "dots.bin"].map(get), ...["700 100px 'Noto Serif Display'", "500 20px 'Golos Text'", "600 14px 'Golos Text'"].flatMap((f) => [document.fonts.load(f, "0123"), document.fonts.load(f, "Год")])]); tell("ahead");
}

// ---------- files ----------
const PIECE = 768 * 1024, code = (blob) => new Promise((r, bad) => { const f = new FileReader(); f.onload = () => r(f.result.slice(f.result.indexOf(",") + 1)); f.onerror = () => bad(f.error); f.readAsDataURL(blob); });
// One piece at a time: the next one goes when the last one is on the disk. "closed": the share sheet was closed or the app cannot tell, the page keeps a video for another try
export async function hand(blob, name) {
  const step = async (type, more, answer) => { const a = wait(answer, "refused"); tell(type, more); const m = await a; if (m.type === "refused") throw new Error("the app has not taken the file"); return m; };
  await step("file", { name, mime: blob.type.split(";")[0], size: blob.size }, "next");
  for (let at = 0; at < blob.size; at += PIECE) await step("piece", { data: await code(blob.slice(at, at + PIECE)) }, "next");
  return (await step("share", {}, "shared")).done ? "shared" : "closed";
}
