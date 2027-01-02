"use strict";
// Limpar inventário: tira vários itens da lista de uma vez, porque o programa não vê quando algo é vendido no jogo.
const ROOM = 33; // espaços da aba Equipamento no jogo
let cleaning = null, undoBag = null;
// Nome ou tipo com palavras que o jogo não tem: a leitura saiu torta. O que a pessoa corrigiu à mão está certo
const oddRead = (it) => !it.hand && CHAR.trust(it, index()) < 2;
// Pode ter valor: não entra na marcação de uma vez só porque o nome saiu estranho
const prized = (it) => it.affixes.some((a) => a.ga) || CHAR.isUnique(it);
const lastSaw = (it) => it.vi || it.at || 0;
function sawText(t) {
  if (!t) return "Não sei quando vi";
  const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? "Visto agora" : m < 60 ? `Visto há ${m} min` : m < 1440 ? `Visto há ${Math.round(m / 60)} h` : m < 2880 ? "Visto ontem" : `Visto há ${Math.floor(m / 1440)} dias`;
}
function startClean(list) { cleaning = new Set(Array.isArray(list) ? list : []); ctab = "bag"; draw(); $(".clean")?.scrollIntoView({ block: "start" }); }
// Por que cada item está na lista: odd, dup e none são os que podem sair
function cleanRows() {
  const wants = builds.filter((x) => x.cls === me.cls).flatMap((x) => x.variants.map((y) => y.gear)).filter((g) => Object.keys(g).length), seenKeys = new Map();
  const twinKey = (it) => [it.cat, CHAR.fold(it.orig || it.name), it.power, ...it.affixes.map((a) => CHAR.keyOf(a.t)).sort()].join("|");
  const all = [...me.bag, ...me.inbox].sort((a, b) => lastSaw(b) - lastSaw(a)).map((it) => {
    let help, adv; const k = twinKey(it), twin = seenKeys.get(k), dup = !!twin && CHAR.noBetter(it, twin); if (!dup) seenKeys.set(k, it);
    const [why, kind] = it.gone && !it.sale ? [it.gone === 1 ? "Não está mais no inventário do jogo" : "Deve ter saído: a lista tem mais itens que o jogo", "gone"] : it.sale ? ["Você pôs à venda", ""] : oddRead(it) && !prized(it) ? ["Leitura estranha", "odd"] : dup ? ["Parece repetido", "dup"] : (help = wants.length ? CHAR.helps(it, me.gear, wants) : "") === "up" ? ["Ajuda em uma build sua", ""] : (adv = cxAdvice(me, it)) ? [/^Não venda/.test(adv[0]) ? "Desmanche: a build pede o aspecto" : adv[0], ""] : help ? ["Compare com o seu antes", ""] : it.affixes.some((a) => a.ga) ? ["Tem afixo maior", ""] : CHAR.isUnique(it) ? ["É único", ""] : wants.length ? ["Não melhora nenhuma build sua", "none"] : ["Sem build para comparar", ""];
    const pay = kind === "none" && !it.bound && worthShort(it); // há quem pague: não é para o vendedor da cidade
    return pay ? { it, why: `${pay} no diablo.trade`, kind: "" } : { it, why, kind };
  });
  // Além do que cabe no jogo: os que faz mais tempo que não aparecem já devem ter saído
  const worn = all.filter((r) => me.bag.includes(r.it) && !/^(charm|seal)$/.test(r.it.cat) && !r.it.sale); worn.slice(ROOM).forEach((r) => { r.old = true; });
  const rank = { gone: -1, odd: 0, dup: 1, none: 2, "": 3 };
  return all.sort((a, b) => rank[a.kind] - rank[b.kind] || lastSaw(a.it) - lastSaw(b.it));
}
// O que o inventário do jogo mostrou da última vez que apareceu inteiro na tela
const goneOnes = () => me.bag.filter((it) => it.gone && !it.sale);
function goneBox() {
  const l = goneOnes(), at = Math.max(me.game?.amulet?.at || 0, me.game?.charm?.at || 0); if (!l.length) return null;
  return h("div", { className: "read gone" }, h("div", { className: "row" }, h("div", { className: "grow" }, h("b", {}, l.length === 1 ? "1 item desta lista já saiu do inventário do jogo" : `${l.length} itens desta lista já saíram do inventário do jogo`),
    h("p", { className: "small dim" }, `${sawText(at).replace("Visto", "Olhei o seu inventário")}. Só saem daqui se você confirmar.`)),
    h("button", { className: "primary", onclick: () => startClean(l) }, "Ver e tirar")));
}
const undoBtn = () => undoBag?.id === me.id && h("button", { onclick: () => { me.bag.push(...undoBag.bag); me.inbox.push(...undoBag.inbox); undoBag = null; changed(); } }, ((n) => n === 1 ? "Desfazer: voltar 1 item" : `Desfazer: voltar ${n} itens`)(undoBag.bag.length + undoBag.inbox.length));
// Botões da aba Inventário: limpar, desfazer e pôr no Códice o que foi desmanchado
function cleanTools() {
  // O programa não sabe se foi vendido ou desmanchado: quem diz é a pessoa
  const fresh = undoBag?.id === me.id ? [...new Set([...undoBag.bag, ...undoBag.inbox].filter((it) => cxNew(me, it) || cxStrong(me, it)?.kind === "strong"))] : [], kinds = [...new Set(fresh.map((it) => cxOf(it.name)))];
  const broke = fresh.length > 0 && h("button", { title: kinds.map((x) => x.p).join(", "), onclick: () => { fresh.forEach((it) => cxTake(me, it)); changed(); toast(kinds.length === 1 ? `${kinds[0].p} está no Códice` : `${kinds.length} aspectos estão no Códice`); } }, kinds.length === 1 ? `Desmanchei: pôr ${kinds[0].p} no Códice` : `Desmanchei: pôr ${kinds.length} aspectos no Códice`);
  return [undoBtn(), broke, me.bag.length > 0 && h("button", { onclick: () => startClean() }, "Limpar inventário")];
}
function cleanBox() {
  const rows = cleanRows(), boxes = new Map(); for (const x of cleaning) if (!rows.some((r) => r.it === x)) cleaning.delete(x);
  const none = h("button", { className: "quiet", onclick: () => { cleaning.clear(); show(); } }, "Desmarcar todos"), go = h("button", { className: "primary", onclick: take }), stay = h("button", { onclick: () => { const l = [...cleaning]; cleaning = null; toStash(me, l); toast(l.length === 1 ? "1 item foi para a lista do baú" : l.length + " itens foram para a lista do baú"); } }, "Foram para o baú");
  // Marcar não redesenha a tela: só acerta as caixas e o botão
  function show() { const n = cleaning.size; go.disabled = !n; go.textContent = !n ? "Marque o que quer tirar" : n === 1 ? "Tirar 1 item da lista" : `Tirar ${n} itens da lista`; none.disabled = stay.disabled = !n; for (const [it, b] of boxes) b.checked = cleaning.has(it); }
  function take() {
    const out = (l) => l.filter((x) => cleaning.has(x)), n = cleaning.size; undoBag = { id: me.id, bag: out(me.bag), inbox: out(me.inbox) };
    me.bag = me.bag.filter((x) => !cleaning.has(x)); me.inbox = me.inbox.filter((x) => !cleaning.has(x)); cleaning = null; changed();
    $("#main .tabs")?.scrollIntoView({ block: "start" }); toast(n === 1 ? "Tirei 1 item da lista" : `Tirei ${n} itens da lista`);
  }
  const pick = (label, l) => l.length > 0 && h("button", { onclick: () => { l.forEach((r) => cleaning.add(r.it)); show(); } }, `${label} (${l.length})`), of = (k) => rows.filter((r) => r.kind === k), old = rows.filter((r) => r.old);
  const line = ({ it, why }) => {
    const b = h("input", { type: "checkbox", checked: cleaning.has(it), onchange: () => { b.checked ? cleaning.add(it) : cleaning.delete(it); show(); } }); boxes.set(it, b);
    return h("tr", {}, h("td", {}, h("label", { className: "own-l" }, b, h("span", { className: "r-" + it.rarity }, called(it)))), h("td", { className: "small dim" }, [it.type, it.power > 0 && "poder " + it.power].filter(Boolean).join(", ")), h("td", { className: "small dim" }, why), h("td", { className: "small dim" }, sawText(lastSaw(it)) + (me.inbox.includes(it) ? ", sem lugar certo" : "")));
  };
  const box = h("div", { className: "read clean" },
    h("div", { className: "row" }, h("b", { className: "grow" }, "Limpar inventário"), h("button", { className: "quiet", onclick: () => { cleaning = null; draw(); } }, "Fechar")),
    h("p", { className: "small dim" }, "Marque o que você já vendeu ou desmanchou. Só sai da lista deste programa, nada muda no jogo."),
    h("div", { className: "row" }, pick("Marcar os que saíram do jogo", of("gone")), pick("Marcar todos", rows), pick("Marcar leituras estranhas", of("odd")), pick("Marcar repetidos", of("dup")), pick("Marcar os que não melhoram nenhuma build", of("none")), !of("gone").length && pick(`Marcar os mais antigos, porque no jogo só cabem ${ROOM}`, old), undoBtn()),
    h("table", {}, h("tbody", {}, rows.map(line))),
    h("div", { className: "row clean-bar" }, none, stay, go)); // presa embaixo da tela: com muitos itens, o fim da lista fica longe
  show(); return box;
}
