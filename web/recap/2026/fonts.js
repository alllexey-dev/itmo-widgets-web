// Fonts of the film. The page gets them from the style sheet in index.html, the worker loads the same files itself.
export const DISPLAY = "'Noto Serif Display','Playfair Display',Georgia,serif", TEXT = "'Golos Text','Segoe UI',Roboto,sans-serif";
export async function workerFonts(sheet) {
  const css = await (await fetch(sheet)).text(), faces = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, b]) => { const get = (k) => new RegExp(k + "\\s*:\\s*([^;]+)").exec(b)?.[1].trim(); return new FontFace(get("font-family").replace(/['"]/g, ""), get("src").replace(/url\(([^)]+)\)/g, (_, u) => `url(${new URL(u, sheet)})`), { weight: get("font-weight"), stretch: get("font-stretch") || "normal", unicodeRange: get("unicode-range") || "U+0-10FFFF" }); });
  for (const f of faces) self.fonts.add(f); await self.fonts.load("800 20px 'Golos Text'", "Qa0Яя");
}
