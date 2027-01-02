"use strict";
// Janela Testar a troca: a peça de agora, a nova e o que muda, antes de equipar ou pagar.
// from: lista de onde a peça sai ao equipar (inventário ou baú). Sem ela, é anúncio ou leitura: só mostra
function tryOn(it, v, from, at) {
  const l = TRYON.places(it, me.cls), want = v && Object.keys(v.gear).length ? v.gear : null; if (!l.length) return;
  const first = want && CHAR.suggestions(it, me.gear, want).map((s) => s.slot).find((s) => l.includes(s)), slot = at || first || l.find((s) => !me.gear[s]) || l[0];
  const r = TRYON.swap(me.gear, slot, it, { cls: me.cls, want, sheet: sheetOf(me) }), ups = r.rows.filter((x) => x.n > 0), downs = r.rows.filter((x) => x.n < 0);
  const mini = (t, x, s) => h("div", { className: "tside" }, h("span", { className: "small dim" }, t), x ? h("div", { className: "row" }, itemIcon(x, s), h("div", { className: "grow" }, h("b", { className: "r-" + x.rarity }, called(x)), x.power > 0 && h("span", { className: "small dim" }, "Poder " + x.power))) : h("p", { className: "dim" }, "Nada lido"));
  const row = (x) => h("li", { className: x.n > 0 ? "up" : "down" }, h("span", { className: "grow" }, x.t, x.ask && h("b", { className: "tag" }, "da build"), x.temper && h("span", { className: "small dim" }, " têmpera, dá para refazer")), x.now && h("span", { className: "small dim" }, `${nf(x.now)} → ${nf(x.then)}`));
  const list = (t, rows) => rows.length > 0 && h("div", {}, h("h3", {}, t), h("ul", { className: "trows" }, rows.map(row)));
  const f = r.fit, d = f && f.now - f.was, word = f && (d > 0 ? `Aproxima da build: ${f.was}% → ${f.now}%` : d < 0 ? `Afasta da build: ${f.was}% → ${f.now}%` : `Na build fica igual: ${f.now}%`);
  const sets = r.sets.map((s) => h("p", { className: s.on ? "better" : "warn" }, `${s.on ? "Liga" : "Desliga"} o bônus de ${s.need} do conjunto ${s.set}.`)), power = [...r.powers.in.map((n) => h("p", { className: "better" }, "Entra o poder: " + n)), ...r.powers.out.map((n) => h("p", { className: "warn" }, "Sai o poder: " + n))];
  const notes = [!r.old && `Ainda não li o que você usa em ${SLOTS[slot]}: aqui está só o que a peça dá.`, r.off.length > 0 && `Também sai ${r.off.map((s) => `${SLOTS[s]} (${called(me.gear[s])})`).join(" e ")}, porque não cabe junto.`, ...r.notes, r.old?.socks && r.old.sockets.some((n) => n !== CHAR.EMPTY) && "Conto que as gemas passam para a nova."].filter(Boolean);
  dialog(h("div", { className: "stack tryon" }, h("h2", {}, "Testar a troca"),
    l.length > 1 && field("No lugar de", h("select", { onchange: (e) => tryOn(it, v, from, e.target.value) }, l.map((s) => h("option", { value: s, selected: s === slot }, SLOTS[s] + (me.gear[s] ? ": " + called(me.gear[s]) : ""))))),
    h("div", { className: "tpair" }, mini("Sai", r.old, slot), h("span", { className: "tgo", "aria-hidden": "true" }, "→"), mini("Entra", it, slot)),
    word && h("p", { className: "sjudge " + (d > 0 ? "good" : d < 0 ? "look" : "none") }, word), sets, power, list("Ganha", ups), list("Perde", downs), !r.rows.length && h("p", { className: "dim" }, "Os números são os mesmos."),
    notes.length > 0 && h("ul", { className: "small dim" }, notes.map((t) => h("li", {}, t))),
    h("div", { className: "end" }, from && h("button", { onclick: () => { const i = from.indexOf(it); if (i >= 0) from.splice(i, 1); for (const s of r.off) { me.bag.push(me.gear[s]); delete me.gear[s]; } equip(it, slot); close(); changed(); } }, "Já equipei no jogo"), h("button", { className: "primary", onclick: close }, "Fechar"))));
}
const tryButton = (it, v, from) => !it.unsure && TRYON.places(it, me.cls).length > 0 && h("button", { onclick: () => tryOn(it, v, from) }, "Testar a troca");
