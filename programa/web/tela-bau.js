"use strict";
// Baú, dentro da aba Inventário: ler os itens guardados, dizer para quem serve cada um e o que pode ser vendido.
const STASHDOC = "bauitens", STASH_IDLE = 6e5;
let stash = [], stashTab = false, stashQ = ""; const stashShut = new Set();
// Modo de ler o baú: até quando, e quantos já foram lidos nesta vez
const chest = { on: false, last: 0, n: 0, save: null };
function setStash(k) { stash = (Array.isArray(k?.itens) ? k.itens : []).filter(okItem); }
const saveStash = () => { clearTimeout(chest.save); chest.save = setTimeout(stashWrite, 250); };
function stashWrite() { clearTimeout(chest.save); chest.save = null; return call("/api/marks/" + STASHDOC, { method: "PUT", body: JSON.stringify({ id: STASHDOC, itens: stash }) }).catch((e) => toast("Não salvei o baú: " + e.message)); }
// O que a pessoa tem fora do corpo: o inventário dela e o que no baú serve para a classe
const looseOf = (who, want) => [...who.bag, ...stash.filter((it) => STASH.usable(it, who.gear, want))];
const inStash = (it) => stash.includes(it), whereIs = (it) => (inStash(it) ? "no seu baú" : "no seu inventário");
// A peça saiu de onde estava: inventário ou baú
function dropLoose(who, it) { const i = who.bag.indexOf(it), j = stash.indexOf(it); if (i >= 0) who.bag.splice(i, 1); else if (j >= 0) { stash.splice(j, 1); saveStash(); } }
function toStash(who, list) { for (const it of list) { for (const l of [who.bag, who.inbox]) { const i = l.indexOf(it); if (i >= 0) l.splice(i, 1); } delete it.gone; STASH.put(stash, it); } saveStash(); changed(); }
// Lendo o baú? Desliga sozinho depois de um tempo sem ler nada
function chestOn() { if (chest.on && Date.now() - chest.last > STASH_IDLE) { chest.on = false; say("Parei de ler o baú, porque fazia 10 minutos que não aparecia item novo."); } return chest.on; }
// Item visto com o baú aberto, fora do corpo e do inventário. Devolve o que dizer
function stashSaw(who, it) {
  for (const l of [who.bag, who.inbox]) { const old = STASH.take(l, it); if (old?.sale) Object.assign(it, { sale: old.sale, price: old.price }); }
  const r = STASH.put(stash, it); chest.last = Date.now(); if (r === "new") chest.n++; saveStash(); if (r !== "same") keep(who);
  return r === "same" ? `${called(it)}: já estava na lista do baú.` : `${called(it)}: guardado na lista do baú.`;
}
function chestToggle() {
  chest.on = !chest.on; chest.last = Date.now(); chest.n = 0; if (chest.on && !watching) toggleWatch();
  say(chest.on ? "Abra o baú no jogo e pare o mouse em cada item." : chest.n ? `Li ${chest.n} itens do baú.` : ""); draw();
}
// Quem pode usar: a etapa de agora, as outras builds da classe e os outros personagens
function stashUse(who) {
  const { v } = target(who), full = (g) => g && Object.keys(g).length > 0;
  return { now: v && full(v.gear) ? { gear: who.gear, want: v.gear } : { gear: who.gear }, mine: otherStages(who, v).map((x) => ({ name: x.name, want: x.gear })), others: chars.filter((c) => c !== who).map((c) => ({ name: c.name, gear: c.gear, want: target(c).v?.gear })).filter((x) => full(x.want)) };
}
const stashAspect = (who, it) => { const a = cxAdvice(who, it); return a ? a[0] + (cxOf(it.name) ? ", pelo aspecto " + cxOf(it.name).p : "") : ""; };
const STASH_GROUPS = [["now", "Serve agora"], ["later", "Serve para outra etapa ou build sua"], ["other", "Serve para outro personagem"], ["look", "Olhe antes de vender"], ["sell", "Pode vender"]];
const bagTabs = () => h("div", { className: "seg geartabs" }, [[false, `Inventário (${me.bag.length})`], [true, `Baú (${stash.length})`]].map(([k, t]) => h("button", { "aria-pressed": String(stashTab === k), onclick: () => { stashTab = k; draw(); } }, t)));
function stashDialog(it, v) {
  const end = (f) => () => { f(); close(); changed(); };
  dialog(h("div", { className: "stack" }, h("article", { className: "item q-" + it.rarity }, title(it), affixList(it), sockLines(it, null, it.cat, true), h("p", { className: "power" }, powerText(it, it.cat)), STASH.usable(it, me.gear, v?.gear) && verdict(it, v)), !it.bound && worthLine(it),
    h("div", { className: "end" }, h("button", { className: "quiet small", onclick: end(() => dropLoose(me, it)) }, "Tirar da lista"), h("button", { onclick: end(() => { dropLoose(me, it); me.bag.push(it); }) }, "Está no inventário"),
      STASH.usable(it, me.gear, v?.gear) && tryButton(it, v, stash), h("button", { className: "primary", onclick: close }, "Fechar"))));
}
// Descrição inteira de um item guardado, para aparecer ao passar o mouse
const looseFace = (it, v) => h("article", { className: "item q-" + it.rarity }, title(it), affixList(it), sockLines(it, null, it.cat, true), h("p", { className: "power" }, powerText(it, it.cat)), !it.unsure && STASH.usable(it, me.gear, v?.gear) && verdict(it, v));
// Inventário e baú usam os mesmos grupos. Devolve { it, k, t } de cada item
function looseKinds(list, bag) {
  const use = stashUse(me);
  return list.map((it) => {
    if (bag && it.gone && !it.sale) return { it, k: "gone", t: sawText(lastSaw(it)) }; if (bag && oddRead(it)) return { it, k: "odd", t: "Confira ou descarte" };
    const r = STASH.judge(it, { ...use, aspect: stashAspect(me, it) }), pay = /^(look|sell)$/.test(r.k) && !it.bound && worthShort(it);
    return { it, ...r, ...(pay && { k: "look", t: pay, pay: true }), ...(it.sale && { t: "À venda" + (it.price ? " por " + CHAR.goldText(it.price) : "") }) }; // tem preço no site: não é para o vendedor da cidade
  });
}
const LOOSE_GROUPS = [["gone", "Já saiu do inventário do jogo"], ["odd", "Leitura estranha"], ...STASH_GROUPS];
function looseRow({ it, t, k, pay }, v, onclick) {
  const s = k === "now" && v && CHAR.suggestions(it, CHAR.align(me.gear, v.gear), v.gear)[0], say1 = s ? `${SLOTS[s.slot]}: ${s.then.hits} de ${s.then.all}` : k === "sell" && !it.sale ? "" : t.replace(/^Serve para /, "");
  return h("li", {}, hoverCard(h("button", { className: "srow", onclick }, itemIcon(it), h("span", { className: "grow" }, h("b", { className: "r-" + it.rarity }, called(it)), h("small", {}, [it.type, it.power > 0 && "poder " + it.power].filter(Boolean).join(", "))), say1 && h("span", { className: "small " + (k === "now" ? "better" : pay ? "" : "dim") }, say1)), () => looseFace(it, v)));
}
const looseGroups = (rows, v, pick, foot = () => null) => LOOSE_GROUPS.map(([k, t]) => { const x = rows.filter((r) => r.k === k); return x.length > 0 && h("details", { className: "sgroup g-" + k, open: !stashShut.has(k), ontoggle: (e) => { e.target.open ? stashShut.delete(k) : stashShut.add(k); } }, h("summary", {}, t, h("span", { className: "small dim" }, ` ${x.length}`)), h("ul", {}, x.map((r) => looseRow(r, v, () => pick(r.it)))), foot(k, x)); });
// Item do inventário aberto em uma janela: a descrição e tudo o que dá para fazer com ele
function bagDialog(it, v) {
  const body = h("div", { className: "stack loose" }), fill = () => body.replaceChildren(looseCard(me.bag, it, v, true), ...[!it.bound && worthLine(it)].filter(Boolean), h("div", { className: "end" }, h("button", { onclick: () => { close(); toStash(me, [it]); toast(`${called(it)} foi para a lista do baú`); } }, "Está no baú"), h("button", { className: "primary", onclick: close }, "Fechar")));
  // Equipou ou descartou: a janela não tem mais o que mostrar
  body.addEventListener("click", (e) => { if (e.target.closest("button")) queueMicrotask(() => { if (body.isConnected && $("#dlg").open) me.bag.includes(it) ? fill() : close(); }); });
  fill(); dialog(body);
}
function stashView(b, v) {
  const q = CHAR.fold(stashQ), l = looseKinds(stash).filter((r) => !q || CHAR.fold([called(r.it), r.it.name, r.it.type, ...r.it.affixes.map((a) => a.t)].join(" ")).includes(q));
  const foot = (k, x) => k === "sell" && x.length > 1 && h("button", { className: "quiet small", onclick: () => confirmDialog(`Tirar ${x.length} itens da lista do baú?`, "Use depois de vender ou desmanchar no jogo. Nada muda no jogo.", "Tirar da lista", () => { const gone = new Set(x.map((r) => r.it)); stash = stash.filter((it) => !gone.has(it)); saveStash(); changed(); }) }, "Já me livrei de todos estes");
  const on = chestOn(), find = h("input", { type: "search", placeholder: "Procurar no baú", "aria-label": "Procurar no baú", value: stashQ, oninput: (e) => { stashQ = e.target.value; const at = e.target.selectionStart; draw(); const n = $("#main [aria-label='Procurar no baú']"); n?.focus(); n?.setSelectionRange(at, at); } });
  return h("section", {}, h("div", { className: "row tools" }, bagTabs(), h("span", { className: "grow" }), stash.length > 8 && find, helpMark("No jogo, abra o baú e pare o mouse em cada item. Eu digo o que serve para você, para os seus outros personagens e o que pode ser vendido.", "O que você veste e o inventário continuam sendo lidos como sempre. A leitura do baú para sozinha depois de 10 minutos sem item novo."), h("button", { className: on ? "" : "primary", onclick: chestToggle }, on ? "Parar de ler o baú" : "Ler o baú")),
    on && h("div", { className: "read" }, h("b", {}, chest.n ? `Lendo o baú: ${chest.n === 1 ? "1 item novo" : chest.n + " itens novos"}` : "Lendo o baú: pare o mouse em cada item no jogo")),
    !stash.length && !on && h("p", { className: "dim" }, "Nada lido ainda. Clique em Ler o baú, abra o baú no jogo e pare o mouse em cada item."),
    stash.length > 0 && !l.length && h("p", { className: "dim" }, "Nada com esse nome."), looseGroups(l, v, (it) => stashDialog(it, v), foot));
}
