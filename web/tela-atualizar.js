"use strict";
// Botão "Atualizar do Maxroll": busca a build de novo, mostra o que mudou e só troca quando a pessoa aceita.
let renewed = null, renewing = false; // renewed: a build como era antes da última atualização, para desfazer
const canRenew = (b) => b.source === "Maxroll" && /^https:\/\/maxroll\.gg\/d4\//.test(b.url || "");
async function renewBuild(b, btn) {
  if (renewing) return;
  renewing = true; btn.disabled = true; const label = btn.textContent;
  try {
    const fresh = await D4.importMaxroll(b.url, pageText, cat, (t) => { btn.textContent = t; });
    if (fresh.cls !== b.cls) throw new Error(`Esse link agora leva a uma build de ${CLASSES[fresh.cls]}. A sua não foi mudada.`);
    const r = RENEW.merge(b, fresh);
    if (!r.changed) { b.got = Date.now(); save(b); if (cur === b) draw(); toast("Sua build já está igual ao guia."); } else renewDialog(b, r);
  } catch (e) { console.error(e); toast(e.message, 6000); }
  renewing = false; btn.disabled = false; btn.textContent = label;
}
function putBuild(old, b) { builds[builds.indexOf(old)] = b; save(b); if (cur === old) cur = b; draw(); }
function renewDialog(b, r) {
  dialog(h("div", { className: "stack renew" }, h("h2", {}, "O guia mudou"),
    h("p", { className: "small dim" }, "O que você já marcou nas peças que continuam, as suas notas e o seu personagem não mudam."),
    h("div", { className: "renew-l" }, r.news.map((n) => h("section", {}, h("h3", {}, n.name || "Na build toda"), h("ul", {}, n.l.map((t) => h("li", {}, t)))))),
    h("div", { className: "end" }, cancel(), h("button", { className: "primary", onclick: () => { close(); const at = builds.find((x) => x.id === b.id); if (!at) return; renewed = at; putBuild(at, r.b); toast("Build atualizada"); } }, "Atualizar a build"))));
}
// Botões do alto da build
function renewButtons(b) {
  const undo = renewed?.id === b.id && renewed !== b && h("button", { onclick: () => { const was = renewed; renewed = null; putBuild(b, was); toast("A build voltou ao que era"); } }, "Desfazer atualização");
  return [undo, canRenew(b) && h("button", { onclick: (e) => renewBuild(b, e.currentTarget) }, "Atualizar do Maxroll")];
}
