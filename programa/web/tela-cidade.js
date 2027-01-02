"use strict";
// Aba "Cidade": uma viagem só, separada por quem atende, com o que já foi feito marcado.
let cityUndo = null;
const CITY_TOWN = { smith: "ferreiro", occult: "ocultista", jewel: "joalheiro" };
const keepsPiece = (steps, slot) => !steps.some((s) => s.slot === slot && ["better", "hunt", "swap"].includes(s.kind));
// Peças do inventário que não servem para vestir: as que levam um aspecto pedido saem uma a uma, o resto sai junto
function citySalvage(who) {
  const out = [], seen = new Set();
  for (const it of who.bag) {
    if (it.sale || it.gone) continue;
    const s = cxStrong(who, it), x = cxNew(who, it) || (s?.kind === "strong" ? s.x : null); if (!x || seen.has(x) || !cxAsked(who, x).any) continue;
    seen.add(x); out.push({ kind: "salvage", it, x, s });
  }
  return out;
}
function cityTasks(who) {
  const { v } = target(who); if (!v || !Object.keys(v.gear).length) return [];
  const steps = CHAR.plan(who.gear, looseOf(who, v.gear), v.gear), mine = CHAR.align(who.gear, v.gear), out = [], junk = who === me ? cleanRows().filter((r) => ["none", "dup"].includes(r.kind) && who.bag.includes(r.it)).map((r) => r.it) : [];
  const gold = citySalvage(who).filter((t) => !steps.some((s) => s.kind === "swap" && s.item === t.it)), loose = junk.filter((it) => !gold.some((t) => t.it === it));
  out.push(...steps.filter((s) => s.kind === "swap"), ...gold);
  if (loose.length) out.push({ kind: "junk", list: loose });
  out.push(...steps.filter((s) => ["temper", "imprint", "enchant"].includes(s.kind)));
  for (const [slot, w] of Object.entries(v.gear)) {
    const it = mine[slot]; if (!it?.socks || !w.sockets?.length || steps.some((s) => s.kind === "swap" && s.slot === slot)) continue;
    const rows = sockRows(it, w), keep = keepsPiece(steps, slot), need = CITY.sockets(rows, keep); if (need) out.push({ kind: "plug", slot, it, need, next: CITY.plugged(rows, keep) });
  }
  const q = who.level >= 70 && qualityRows(who)?.go[0]; if (q) out.push({ kind: "quality", slot: q.slot, it: q.it });
  const o = obolPick(who, v); if (o) out.push({ kind: "obol", key: "obol", o });
  return out;
}
// A tela O que fazer agora pergunta a cada segundo: refaz a conta só quando algo mudou, ou a cada minuto
let cityMemo = { key: "", l: [] };
function cityTrip(who) {
  const key = [who.id, who.updated, who.build, who.variant, target(who).b?.updated, builds.length, Math.floor(Date.now() / 6e4)].join();
  if (cityMemo.key !== key) cityMemo = { key, l: CITY.trip(cityTasks(who), who.cityDone, Date.now()) };
  return cityMemo.l;
}
// [título, explicação, botão de pronto, o que o botão faz, outros botões]
function cityLine(t) {
  if (t.kind === "salvage") return [`Desmanche ${called(t.it)}`, t.s?.kind === "strong" ? `O aspecto ${t.x.p} dela é mais forte: ${cxSay(t.x, t.s.n)}, e o seu é ${cxSay(t.x, t.s.k)}.` : `Põe o aspecto ${t.x.p} no seu Códice.`, "Já desmanchei", () => { cxTake(me, t.it); me.bag.splice(me.bag.indexOf(t.it), 1); }];
  if (t.kind === "junk") return [t.list.length === 1 ? "Desmanche ou venda 1 peça que não ajuda" : `Desmanche ou venda ${t.list.length} peças que não ajudam`, "Nenhuma build sua melhora com elas. Confira a lista antes.", "", null, [["Ver a lista", () => startClean(t.list)]]];
  if (t.kind === "quality") return [`Maximize ${called(t.it)}`, `${SLOTS[t.slot]}. É a peça que mais aproveita os materiais agora${t.it.q ? `: está em ${t.it.q} de ${t.it.qmax || QUALITY.TOP}` : ""}.`, "Já está no máximo", () => { t.it.q = t.it.qmax || QUALITY.TOP; }, [["Ver a ordem", () => { gearTab = "max"; goTab("gear"); }]]];
  if (t.kind === "plug") {
    const n = t.need, many = (l) => names2([...new Set(l)].map((x) => { const k = l.filter((y) => y === x).length; return k > 1 ? `${k} ${x}` : x; })), two = (l, f) => l.length > 0 && many(l.map(f)) + ".";
    return [`${SLOTS[t.slot]}: ${n.put.length + n.swap.length + n.open.length ? "ponha " + many([...n.put, ...n.swap.map((s) => s[1]), ...n.open].map((x) => x.p)) : "melhore " + many(n.raise.map((s) => s[0].p))}`,
      [n.swap.length > 0 && "Tire " + two(n.swap, (s) => s[0].p), n.open.length > 0 && `Falta ${n.open.length === 1 ? "1 engaste" : n.open.length + " engastes"}: peça para abrir.`, n.raise.length > 0 && "Quando der, " + two(n.raise, ([a, b]) => `${a.p} vira ${b.p}`)].filter(Boolean).join(" "), "Já pus", () => { t.it.sockets = t.next.map((x) => x || CHAR.EMPTY); }];
  }
  if (t.kind === "obol") return [`Gaste óbolos em ${listOf(t.o.slots)}`, `${t.o.names.length === 1 ? "Aspecto" : "Aspectos"} ${names2(t.o.names)}. ${obolText(t.o.r)[0].toUpperCase() + obolText(t.o.r).slice(1)}, a ${t.o.r.price} óbolos por item.`, "Já gastei", () => {}, [["Ver em Curiosidades", () => { obol.cls = me.cls; obol.want = t.o.ids; saveObol(); goTool("obol"); }]]];
  const [a, d, done] = stepText(t); return [a, d, done, null];
}
const cityState = () => JSON.stringify([me.gear, me.bag, me.codex, me.codexN, me.cityDone]);
function cityMark(t) {
  const old = cityState(), [a, , , run] = cityLine(t); if (t.key) me.cityDone = { ...me.cityDone, [t.key]: Date.now() };
  if (run) run(); else stepDone(t);
  cityUndo = { id: me.id, old, now: cityState(), a, n: (cityUndo?.id === me.id ? cityUndo.n : 0) + 1 }; changed();
}
// Só desfaz se nada mudou depois: uma leitura do jogo vale mais que a volta atrás
function cityBack() { const [gear, bag, codex, codexN, cityDone] = JSON.parse(cityUndo.old), n = cityUndo.n - 1; Object.assign(me, { gear, bag, codex: codex || [], codexN: codexN || {}, cityDone: cityDone || {} }); cityUndo = n ? { id: me.id, n, old: "", now: "" } : null; changed(); }
function cityView(b, v) {
  if (!v || !Object.keys(v.gear).length) return h("section", {}, h("p", { className: "dim" }, "Escolha acima uma build com equipamento para eu montar a lista da cidade."));
  const groups = cityTrip(me), n = CITY.count(groups), buy = CITY.shopping(groups.flatMap((g) => g.tasks)), u = cityUndo?.id === me.id ? cityUndo : null, mine = CHAR.align(me.gear, v.gear);
  const blind = Object.entries(v.gear).filter(([s, w]) => w.sockets?.length && mine[s] && !mine[s].socks).length;
  const line = (t) => { const [a, d, done, , more] = cityLine(t), src = t.want && stepSource(me, t); return h("li", {}, h("div", { className: "grow" }, h("b", {}, a), d && h("p", { className: "small dim" }, d), src && h("p", { className: "small dim" }, src.t)), h("div", { className: "row" }, (more || []).map(([x, f]) => btn(x, f)), done && h("button", { className: "tick", onclick: () => cityMark(t) }, done))); };
  const where = (g) => g.id === "curio" ? h("button", { className: "link", onclick: () => showMap("shop") }, "Ver no mapa") : CITY_TOWN[g.id] && h("span", { className: "small dim", title: townText(CITY_TOWN[g.id]) }, g.tasks.length === 1 ? "1 coisa" : g.tasks.length + " coisas");
  return h("section", { className: "city" },
    h("div", { className: "row" }, h("p", { className: "grow" }, n ? h("b", {}, n === 1 ? "1 coisa para fazer na cidade." : `${n} coisas para fazer em uma viagem só.`) : groups.length ? "Só falta equipar o que está no inventário." : "Nada para fazer na cidade agora.", u && h("span", { className: "small dim" }, ` Feitas agora: ${u.n}.`)),
      u?.old && u.now === cityState() && h("button", { onclick: cityBack }, "Desfazer a última")),
    !groups.length && !Object.keys(me.gear).length && h("p", { className: "dim" }, "Ainda não li o que você usa. Ligue Acompanhar o jogo e pare o mouse em cada peça."),
    groups.map((g, i) => h("div", { className: "panel shop-" + g.id }, h("div", { className: "bar-title" }, h("span", {}, disc(g.tasks[0].kind), g.name), where(g)),
      g.id === "jewel" && buy.length > 0 && h("p", { className: "small need" }, "Leve: ", h("b", {}, buy.map(([p, k]) => (k > 1 ? `${k} ${p}` : p)).join(", ")), ". Se faltar, ele junta gemas e runas menores."),
      h("ul", {}, g.tasks.map(line)))),
    blind > 0 && h("p", { className: "small dim" }, blind === 1 ? "Falta ler os engastes de 1 peça sua. Pare o mouse nela no jogo para eu incluir gemas e runas." : `Falta ler os engastes de ${blind} peças suas. Pare o mouse nelas no jogo para eu incluir gemas e runas.`));
}
// Cartão curto para O que fazer agora
function cityShort(who) { const g = cityTrip(who).filter((x) => x.id !== "bag"), n = CITY.count(g); return n >= 3 ? { n, text: g.map((x) => `${x.name}: ${x.tasks.length}`).join(", ") } : null; }
