"use strict";
// Quanto vale: o que outras pessoas pedem por itens parecidos, pelos anúncios que já passaram pela tela do programa.
const SEENDOC = "precosvistos"; let asked = [], askTimer = null;
function setAsked(k) { asked = WORTH.trim((Array.isArray(k?.vistos) ? k.vistos : []).filter(WORTH.okRow)); }
// Junta as gravações: uma página traz dezenas de anúncios de uma vez
function saveAsked() { clearTimeout(askTimer); askTimer = setTimeout(() => { askTimer = null; asked = WORTH.trim(asked); call("/api/marks/" + SEENDOC, { method: "PUT", body: JSON.stringify({ id: SEENDOC, vistos: asked }) }).catch((e) => console.error(e)); }, 1500); }
function sawPrices(items) { let n = 0; for (const it of items) if (WORTH.add(asked, it)) n++; if (n) saveAsked(); }
const worthRange = (w) => (w.lo === w.hi ? CHAR.goldText(w.lo) : `${CHAR.goldText(w.lo)} a ${CHAR.goldText(w.hi)}`);
// Frase curta para uma lista; vazia quando não há anúncios parecidos que bastem
const worthShort = (it) => { const w = WORTH.find(asked, it); return w.ok ? "Pedem " + worthRange(w) : ""; };
function worthLine(it, set) {
  const w = WORTH.find(asked, it), slot = CHAR.slotsOf(it.cat)[0], go = h("button", { className: "quiet small", onclick: () => { close(); site.pick = null; siteOpen(LISTING.searchLink(it, slot)); } }, "Ver parecidos no site");
  return h("div", { className: "worth" }, w.ok ? h("p", {}, h("span", { className: "small dim" }, "Parecidos pedem "), h("b", {}, worthRange(w)), h("span", { className: "small dim" }, ` · ${w.n} anúncios`)) : h("p", { className: "small dim" }, w.n ? `Só vi ${w.n === 1 ? "1 anúncio parecido" : w.n + " anúncios parecidos"}: é pouco para dizer o preço.` : "Ainda não vi anúncio parecido com este."),
    h("div", { className: "row" }, w.ok && set && it.price !== w.mid && h("button", { className: "small", title: "O preço do meio entre os parecidos", onclick: () => set(w.mid) }, "Usar " + CHAR.goldText(w.mid)), go));
}
// No site: o preço deste anúncio perto do que pedem os parecidos
function worthJudge(it) { const w = WORTH.find(asked, it), a = it.offer?.ask; if (!w.ok || !a) return null; return h("p", { className: "small " + (a < w.lo ? "ok" : a > w.hi ? "warn" : "dim") }, `${a < w.lo ? "Abaixo" : a > w.hi ? "Acima" : "Dentro"} do que pedem nos parecidos: ${worthRange(w)}.`); }
