// Starts the film and says so when it cannot start: the page never stays dark without a word. In the app the app says it.
import { inside, ahead, drawn, failed } from "./app.js";
const box = document.querySelector("#fail"), [text, again] = box.children;
const show = (on) => { box.hidden = !on; document.body.classList.toggle("failed", on); }; // the words of the page do not lie under the message
window.sorry = (s, retry = true) => { if (inside) return failed(retry); text.textContent = s; again.hidden = !retry; show(true); };
again.onclick = () => location.reload();
const late = inside ? 0 : setTimeout(() => sorry("Загрузка идёт дольше обычного"), 25000);
if (inside && location.hash === "#ahead") ahead();
else if (!inside && !("samples" in document.body.dataset)) { clearTimeout(late); sorry("«Год в ИТМО» открывается в приложении ITMO.Widgets", false); } // on the site nobody's year is known without the app
else import("./film.js").then(() => { clearTimeout(late); if (inside) drawn(); else show(false); }, (e) => { clearTimeout(late); console.error(e); if (box.hidden || !again.hidden) sorry("Не получилось открыть. Проверь интернет и попробуй ещё раз"); });
