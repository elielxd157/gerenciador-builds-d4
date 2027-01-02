"use strict";
// Peças pequenas da tela: a explicação atrás do "?", partes que abrem e fecham e a descrição ao passar o mouse.
// A explicação só aparece para quem quer ler. Cada pedaço é um parágrafo
function helpMark(...text) { return h("details", { className: "more qm" }, h("summary", { "aria-label": "Como funciona", title: "Como funciona" }, "?"), h("div", { className: "pop" }, text.filter(Boolean).map((t) => h("p", {}, t)))); }
// Parte recolhida, que lembra se a pessoa deixou aberta
const foldSaid = (() => { try { const x = JSON.parse(localStorage.partes || "{}"); return x && typeof x === "object" ? x : {}; } catch { return {}; } })();
const foldStay = new Set(); // quem está escolhendo nesta parte continua com ela aberta
function foldPart(id, title, kids, { open = false, note, help } = {}) {
  const was = foldSaid[id] ?? (foldStay.has(id) || open);
  return h("details", { className: "part", "data-part": id, open: was, ontoggle: (e) => { if ((foldSaid[id] ?? was) === e.target.open) return; foldSaid[id] = e.target.open; localStorage.partes = JSON.stringify(foldSaid); } },
    h("summary", {}, h("span", { className: "grow" }, title, note && h("span", { className: "small dim" }, " " + note))), help && h("p", { className: "small dim" }, help), kids);
}
// Descrição da peça ao lado do que está sob o mouse, como no jogo
function hoverCard(el, make) {
  let tip = null; const hide = () => { tip?.remove(); tip = null; };
  el.addEventListener("mouseenter", () => {
    const kid = make(); if (!kid) return; hide(); tip = h("div", { className: "item-tip", role: "presentation" }, kid); el.parentNode.append(tip);
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    tip.style.left = (r.right + 10 + t.width < innerWidth ? r.right + 10 : Math.max(8, r.left - 10 - t.width)) + "px";
    tip.style.top = Math.max(8, Math.min(r.top, innerHeight - t.height - 8)) + "px";
  });
  el.addEventListener("mouseleave", hide); el.addEventListener("click", hide); return el;
}
// Linha curta: desenho, texto e botões à direita
const shortRow = (kind, text, ...btns) => h("li", { className: "qrow" }, disc(kind), h("div", { className: "grow" }, text), btns);
