"use strict";
// Tela Curiosidades: a pessoa escolhe os aspectos e vê em qual peça gastar os óbolos.
let obol = (() => { try { const o = JSON.parse(localStorage.curio || "{}"); return { cls: o.cls ?? null, want: Array.isArray(o.want) ? o.want : [], power: +o.power || 0 }; } catch { return { cls: null, want: [], power: 0 }; } })(), obolQ = "";
const saveObol = () => { localStorage.curio = JSON.stringify(obol); };
const OBOL_SLOT = { helm: ["Elmo", "Helm"], chest: ["Peitoral", "ChestArmor"], pants: ["Calças", "Legs"], gloves: ["Luvas", "Gloves"], boots: ["Botas", "Boots"], amulet: ["Amuleto", "Amulet"], ring: ["Anel", "Ring"], weapon: ["Arma de uma mão", "Sword"], weapon2: ["Arma de duas mãos", "Mace2H"], shield: ["Escudo", "Shield"] };
const typeArt = (t) => { const g = cat.icons.find((x) => x.t === t)?.g; return g ? picture("d4-tools/images/webp/" + g, "thumb") : ""; };
const obolId = (x) => CURIOS.drop(x)?.id || x.i[0];
const aspectBy = (id) => cat.aspects.find((x) => x.i.includes(id));
const listOf = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " ou " + l.at(-1));
// Aspectos pedidos pela etapa da build da classe escolhida, primeiro os que faltam
function buildWants() {
  const c = me && me.cls === obol.cls ? me : null, b = c ? target().b : cur && cur.cls === obol.cls ? cur : null, v = b && (c ? target().v : b.variants[b.active] || b.variants[0]);
  if (!v) return null;
  const list = [];
  for (const [s, g] of Object.entries(v.gear)) {
    if (!g.name.startsWith("Aspecto: ")) continue;
    const x = byName(cat.aspects, g.name.slice(9)); if (!x || list.some((o) => o.x === x)) continue;
    list.push({ x, have: g.own || (!!c && !!codexSource(c, x)) || (!!c && Object.values(c.gear).some((it) => it.name === g.name)) });
  }
  return { name: b.name, stage: b.variants.length > 1 ? v.name : "", list: list.sort((a, b) => a.have - b.have) };
}
function showObol(want) {
  if (obol.cls === null) obol.cls = me?.cls ?? cur?.cls ?? 0;
  if (want) { obol.want = [...new Set([...obol.want, want])]; saveObol(); }
  goTool("obol");
}
const obolText = (r) => { const n = 1 / r.p; return n < 1.05 ? "todo lendário" : `1 em cada ${n >= 9.95 ? Math.round(n) : n.toFixed(1).replace(".", ",").replace(",0", "")} lendários`; };
function drawObol() {
  const m = $("#main"), cls = obol.cls, mine = cat.aspects.filter((x) => x.c & (1 << cls)), chosen = obol.want.map(aspectBy).filter((x) => x && x.c & (1 << cls));
  const toggle = (x) => { const id = obolId(x), on = obol.want.some((w) => x.i.includes(w)); obol.want = on ? obol.want.filter((w) => !x.i.includes(w)) : [...obol.want, id]; saveObol(); drawObol(); };
  const found = h("div", { className: "ofound" });
  const search = h("input", { type: "search", value: obolQ, placeholder: "Nome ou efeito do aspecto", "aria-label": "Buscar aspecto", oninput: (e) => { obolQ = e.target.value; seek(); } });
  // Sem busca, mostra os da build; com busca, os da classe
  function seek() {
    const q = fold(obolQ.trim()), hit = q ? mine.filter((x) => fold(x.p + " " + x.e).includes(q)) : [], more = q ? mine.filter((x) => !hit.includes(x) && fold(x.d + " " + x.de).includes(q)) : [], l = [...hit, ...more];
    // Primeiro os que caem de item comum
    l.sort((a, b) => !!CURIOS.why(a, cls) - !!CURIOS.why(b, cls));
    found.replaceChildren(...(q ? l.slice(0, 12).map((x) => h("button", { "aria-pressed": String(chosen.includes(x)), onclick: () => toggle(x) }, h("b", {}, x.p), h("span", { className: "small dim" }, CURIOS.why(x, cls) ? "Não sai no Provedor. " + POWER.text(x.d, x.n) : POWER.text(x.d, x.n)))) : []));
    if (q && !l.length) found.append(h("p", { className: "small dim" }, "Nenhum aspecto dessa classe com esse texto."));
    if (q && l.length > 12) found.append(h("p", { className: "small dim" }, `E mais ${l.length - 12}. Escreva mais para achar.`));
  }
  seek();
  const wants = buildWants(), ok = chosen.filter((x) => !CURIOS.why(x, cls, obol.power)), rows = CURIOS.rows(cls, ok.map(obolId), obol.power), live = rows.filter((r) => r.p);
  const cheap = live.filter((r) => r.cheap), likely = live.filter((r) => r.likely), names = (l) => listOf(l.map((r) => OBOL_SLOT[r.slot][0].toLowerCase()));
  const WHY = { none: "não está entre os que os itens comuns sorteiam. Procure no Códice do Poder, nas masmorras e nas atividades.", class: "não é da sua classe.", unsure: "tem uma marca diferente nos arquivos do jogo, e não dá para saber se ainda sai. Deixei fora da conta." };
  const same = cheap.some((r) => likely.includes(r));
  m.replaceChildren(h("div", { className: "head" }, h("div", { className: "grow" }, h("h2", { className: "gt" }, "Curiosidades"), h("p", { className: "dim" }, "Em qual peça gastar óbolos para achar o aspecto que você quer")), h("button", { onclick: () => showMap("shop") }, "Onde fica o Provedor")), seasonNote(),
    h("div", { className: "ogrid" }, h("section", { className: "stack" },
      h("div", { className: "row" }, field("Classe", h("select", { onchange: (e) => { obol.cls = +e.target.value; obolQ = ""; saveObol(); drawObol(); } }, CLASSES.map((n, i) => h("option", { value: i, selected: i === cls }, n)))),
        field("Poder dos itens que caem", h("input", { type: "number", min: 0, max: 1000, step: 10, value: obol.power || "", placeholder: "todos", style: "width:110px", onchange: (e) => { obol.power = Math.max(0, +e.target.value || 0); saveObol(); drawObol(); } }))),
      field("Aspecto que você quer", search), found,
      wants && wants.list.length > 0 && h("div", {}, h("p", { className: "small dim" }, `Da build ${wants.name}${wants.stage ? ", etapa " + wants.stage : ""}. Marcados com ✓ você já tem.`), h("div", { className: "chips" }, wants.list.map(({ x, have }) => h("button", { "aria-pressed": String(chosen.includes(x)), title: POWER.text(x.d, x.n), onclick: () => toggle(x) }, (have ? "✓ " : "") + x.p))),
        wants.list.some((o) => !o.have && !chosen.includes(o.x)) && h("button", { className: "link", onclick: () => { obol.want = [...new Set([...obol.want, ...wants.list.filter((o) => !o.have).map((o) => obolId(o.x))])]; saveObol(); drawObol(); } }, "Escolher todos os que faltam"))),
    h("section", { className: "stack" },
      chosen.length ? h("div", { className: "stack" }, h("div", { className: "row" }, h("h3", { className: "grow" }, chosen.length === 1 ? "Aspecto escolhido" : `${chosen.length} aspectos escolhidos`), chosen.length > 1 && h("button", { className: "link", onclick: () => { obol.want = []; saveObol(); drawObol(); } }, "Limpar")),
        chosen.map((x) => { const w = CURIOS.why(x, cls, obol.power); return h("div", { className: "owant" + (w ? " off" : "") }, h("div", { className: "grow" }, h("b", {}, x.p), h("div", { className: "small dim" }, POWER.text(x.d, x.n)), w && h("div", { className: "small warn" }, "Este aspecto " + (w === "power" ? `só aparece em item de poder ${CURIOS.min(x)} ou mais.` : WHY[w]))), h("button", { className: "quiet", "aria-label": "Tirar " + x.p, onclick: () => toggle(x) }, "×")); }))
        : h("div", { className: "empty-state" }, h("p", {}, "Escolha um aspecto para ver em qual peça ele sai mais.")),
      live.length > 0 && h("div", { className: "obest" }, same && cheap.length === 1 ? h("p", {}, "Compre ", h("b", {}, names(cheap)), ": é onde ", ok.length > 1 ? "eles saem" : "ele sai", " mais e também onde custa menos óbolos.")
        : [h("p", {}, "Para gastar menos óbolos: ", h("b", {}, names(cheap)), `. ${obolText(cheap[0])[0].toUpperCase() + obolText(cheap[0]).slice(1)}, a ${cheap[0].price} óbolos por item.`), !same && h("p", {}, "Maior chance em cada item: ", h("b", {}, names(likely)), `. ${obolText(likely[0])[0].toUpperCase() + obolText(likely[0]).slice(1)}, a ${likely[0].price} óbolos por item.`)]),
      live.length > 0 && h("table", { className: "otab" }, h("thead", {}, h("tr", {}, h("th", {}, "Peça"), h("th", {}, "Preço"), h("th", {}, "Chance por lendário"), h("th", {}, "Gasto em óbolos"))), h("tbody", {}, rows.map((r) => h("tr", { className: r.p ? (r.cheap ? "best" : "") : "off" },
        h("td", {}, h("div", { className: "row" }, typeArt(r.slot === "weapon2" && CURIOS.two[cls].includes("Arco") ? "Bow" : r.slot === "weapon2" && cls === 5 ? "Quarterstaff" : r.slot === "weapon2" && cls < 2 ? "Staff" : OBOL_SLOT[r.slot][1]), h("div", {}, OBOL_SLOT[r.slot][0], (r.slot === "weapon" || r.slot === "weapon2") && h("div", { className: "small dim" }, listOf(CURIOS[r.slot === "weapon" ? "one" : "two"][cls]))))),
        h("td", {}, r.price), h("td", {}, r.p ? [h("b", {}, (100 * r.p).toFixed(1).replace(".", ",") + "%"), h("div", { className: "small dim" }, `${r.hits.length} de ${r.pool} aspectos`), ok.length > 1 && r.hits.length < ok.length && h("div", { className: "small dim" }, r.hits.map((i) => aspectBy(i)?.p).join(", "))] : "Não sai aqui"),
        h("td", {}, r.p ? (r.cheap ? "O menor" : `${r.times.toFixed(1).replace(".", ",")} vezes o menor`) : ""))))),
      h("div", { className: "small dim stack", style: "gap:4px" }, h("p", {}, "A conta usa os arquivos do jogo, versão 3.3.1: quais aspectos cada peça pode trazer para a sua classe, e o preço de cada peça no Provedor. Dentro de uma peça, todos têm praticamente a mesma chance."),
        h("p", {}, "O que não dá para saber: quantos itens do Provedor vêm lendários. A Blizzard não publica isso. A comparação entre as peças supõe que essa parte é igual em todas."), h("p", {}, "O Provedor também vende por preço três vezes maior. A ordem das peças não muda.")))));
}
