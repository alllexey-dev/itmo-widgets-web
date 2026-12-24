import { builder } from "./builder.js"; import { workerFonts } from "./fonts.js";
// Work goes in pieces, new questions are heard between them.
const wake = new MessageChannel(), B = builder((m, list) => postMessage(m, list)); let on = false, fonts = null;
const run = () => { if (on) return; on = true; wake.port2.postMessage(0); };
wake.port1.onmessage = () => { on = false; try { B.work(); } catch (e) { postMessage({ error: String(e.stack || e) }); } if (B.busy) run(); };
onmessage = ({ data }) => { if (data.sheet) fonts = workerFonts(data.sheet).catch(() => {}); else B.on(data); Promise.all([fonts, B.ready]).then(run, (e) => postMessage({ error: String(e) })); };
postMessage({ hello: true }); // messages sent before this line would be lost: the figures are loaded with a top-level await
