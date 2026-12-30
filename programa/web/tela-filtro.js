"use strict";
// Aba "Filtros de loot" de uma build: o filtro feito para o personagem e os que vieram no guia.
const lootPrefs = (() => { try { return { hide: "", short: null, ...JSON.parse(localStorage.filtro || "{}") }; } catch { return { hide: "", short: null }; } })();
const dayText = (iso) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const lootOwner = (b) => (me?.cls === b.cls ? me : chars.find((c) => c.build === b.id) || chars.find((c) => c.cls === b.cls) || null);
const ACT_TEXT = { 0: "Mostrar", 2: "Recolorir", 3: "Esconder tudo" };
const OUT_TEXT = { unique: "é único, mas não achei no filtro do jogo: marque à mão", set: "não achei o conjunto no filtro do jogo: marque à mão", affix: "os afixos pedidos não vêm em item do chão", type: "não reconheci o tipo da peça", done: "a sua já está completa, com afixo maior" };

function filtersView(b, v) {
  const made = b.filters.length > 0 && h("section", { className: "stack" }, h("h3", { className: "gt" }, "Filtros que vieram no guia"),
    b.filters.map((f) => h("div", { className: "item" }, h("div", { className: "row" }, h("h3", { className: "grow" }, f.name), h("button", { onclick: () => copy(f.code, "Código copiado") }, "Copiar código")), h("p", { className: "code" }, f.code))));
  if (!v || !Object.keys(v.gear).length) return h("div", { className: "stack" }, h("p", { className: "dim" }, "Esta variante não tem equipamento, então não dá para montar um filtro para ela."), made);
  return h("div", { className: "stack" }, myFilter(b, v), made);
}
function myFilter(b, v) {
  const who = lootOwner(b), broken = TEMPORADA.filtro.quebrado, short = lootPrefs.short ?? broken, set = (k, x) => { lootPrefs[k] = x; localStorage.filtro = JSON.stringify(lootPrefs); draw(); };
  const { rules, out } = FILTRO.make({ gear: who?.gear, bag: who?.bag, want: v.gear, cat, ix: index(), hide: lootPrefs.hide, short }), code = FILTRO.encode({ name: "Gerenciador D4", rules });
  // As regras já criadas no jogo ficam marcadas até o filtro mudar
  let did = {}; try { did = JSON.parse(localStorage.filtroFeito || "{}"); } catch { /* recomeça */ } if (did.code !== code) did = { code, l: [] };
  const row = (r) => {
    const box = h("input", { type: "checkbox", checked: did.l.includes(r.name), "aria-label": "Já criei no jogo: " + r.name, onchange: (e) => { did.l = did.l.filter((n) => n !== r.name).concat(e.target.checked ? r.name : []); localStorage.filtroFeito = JSON.stringify(did); line.classList.toggle("done", e.target.checked); count(); } });
    const line = h("li", { className: "item loot" + (did.l.includes(r.name) ? " done" : "") }, h("div", { className: "row" }, h("label", { className: "own-l grow" }, box, h("b", {}, r.name)),
      r.act === FILTRO.PAINT ? h("span", { className: "row small" }, h("span", { className: "sw", style: "background:#" + r.color, "aria-hidden": "true" }), "Recolorir ", h("code", {}, "#" + r.color)) : h("span", { className: "small" }, ACT_TEXT[r.act])),
      h("p", { className: "small dim" }, r.say + "."), h("dl", {}, r.when.map((c) => { const [k, t, en] = FILTRO.words(c); return [h("dt", {}, k, english.on && h("span", { className: "small dim" }, ` (${en})`)), h("dd", {}, t)]; }).flat()));
    return line;
  };
  const left = h("p", { className: "small dim", role: "status" }), count = () => { left.textContent = did.l.length ? `${did.l.length} de ${rules.length} regras prontas.` : `São ${rules.length} regras.`; }; count();
  return h("section", { className: "stack" }, h("h3", { className: "gt" }, "Filtro feito para você"), seasonNote(),
    h("p", {}, who ? `Pinta no chão o que melhora o equipamento de ${who.name} para a etapa ${v.name}. O que já é igual ou pior fica com a cor normal.` : `Pinta no chão o que a etapa ${v.name} pede. Com um personagem criado em Meu personagem, ele passa a comparar com o que você usa.`),
    broken && h("p", { className: "note warn" }, `O jogo está recusando todos os códigos de filtro desde ${dayText(TEMPORADA.filtro.desde)}, até os que ele mesmo gera. A Blizzard ainda não corrigiu (conferido em ${dayText(TEMPORADA.filtro.visto)}). Enquanto isso, crie as regras à mão: a versão curta leva poucos minutos. O código fica pronto para quando voltar a funcionar.`),
    h("div", { className: "tools" },
      h("label", {}, "Tamanho", h("select", { onchange: (e) => set("short", e.target.value === "s") }, h("option", { value: "s", selected: short }, "Curto, para criar à mão"), h("option", { value: "l", selected: !short }, "Completo, uma regra por peça"))),
      h("label", {}, "Esconder", h("select", { onchange: (e) => set("hide", e.target.value) }, [["", "Nada, só pintar"], ["low", "Brancos e azuis"], ["mid", "Brancos, azuis e amarelos"]].map(([k, t]) => h("option", { value: k, selected: k === lootPrefs.hide }, t)))),
      enToggle(), h("button", { className: broken ? "" : "primary", onclick: () => copy(code, "Código copiado") }, "Copiar código")),
    h("p", { className: "small dim" }, broken ? "No jogo, aperte Esc, abra o filtro de loot e crie um filtro novo. Siga a lista de cima para baixo: cada regra nova entra no topo, e a ordem final fica certa. No fim, salve e escolha o filtro."
      : "No jogo, aperte Esc, abra o filtro de loot, crie um filtro novo, escolha importar e cole o código. Depois salve e escolha o filtro. As regras abaixo são o que ele faz, na ordem em que valem."),
    left, h("ol", { className: "loots" }, (broken ? [...rules].reverse() : rules).map(row)),
    out.filter((o) => o.name).length > 0 && h("div", {}, h("p", { className: "small dim" }, "Fora do filtro:"), h("ul", { className: "small dim" }, out.filter((o) => o.name).map((o) => h("li", {}, `${SLOTS[o.slot] || ""}, ${o.name}: ${OUT_TEXT[o.why]}`)))),
    who && h("p", { className: "small dim" }, "O filtro não muda sozinho dentro do jogo. Quando trocar várias peças, volte aqui e refaça."));
}
