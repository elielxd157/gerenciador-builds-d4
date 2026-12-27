"use strict";
// Gemas e runas desenhadas em cima da peça, como no jogo: acesa, a que está na sua peça; apagada, a que a build pede;
// círculo preto, engaste vazio.
const GEM_COLOR = { Ruby: "#d2352b", Emerald: "#2fae55", Topaz: "#e3a92c", Sapphire: "#3b74e0", Amethyst: "#9150d6", Skull: "#d8d1c2", Diamond: "#dcebf5", Mythic: "#f0c14b" };
let sockIndex = null;
// Nome guardado na peça ou na build, em português ou inglês
function sockOf(name) {
  if (!sockIndex) {
    sockIndex = new Map(); const put = (x, o) => [x.p, x.e].forEach((n) => { const k = fold(n || ""); if (k && !sockIndex.has(k)) sockIndex.set(k, o); });
    cat.gems.forEach((gem) => gem.l.forEach((l, i) => put(l, { p: l.p, g: l.g, v: l.v, gem, grade: i, k: gem.k })));
    cat.runes.forEach((r) => put(r, { p: r.p, g: r.g, rune: r, k: "rune " + r.e }));
  }
  const k = fold(name).trim(); return sockIndex.get(k) || sockIndex.get(k.replace(/^(runa|rune)( d[eo]| of)? /, "")) || { p: name, k };
}
// O que a gema faz nesta peça. Na mão secundária não dá para saber de que lado ela conta, então não diz
function sockEffect(o, slot) {
  if (o.rune) return o.rune.d.replace(/#/g, "…"); // número que o jogo calcula na hora
  const n = CHAR.sideOf(slot.replace(/\d$/, "")); return o.gem?.t.length && n >= 0 ? o.gem.t[n][0].replace("#", o.v[n].toLocaleString("pt-BR")) : "";
}
// Junta o que a peça tem com o que a build pede. has: na peça; want: pedido pela build; hole: engaste vazio
function sockRows(it, w) {
  const known = !!it?.socks, left = (w?.sockets || []).map(sockOf), rows = known ? it.sockets.map((n) => (n === CHAR.EMPTY ? { hole: true } : { has: sockOf(n) })) : [];
  for (const r of rows) { const i = r.has ? left.findIndex((x) => x.k === r.has.k) : -1; if (i >= 0) { r.want = left.splice(i, 1)[0]; r.ok = true; } }
  for (const r of rows) if (r.hole && left.length) r.want = left.shift();
  for (const r of rows) if (r.has && !r.ok && left.length) r.want = left.shift();
  return [...rows, ...left.map((want) => ({ want, more: known }))];
}
const sockDraw = (o) => h("i", { className: "sock-d" + (o.rune ? " rune " + (o.rune.k || "") : ""), style: o.gem ? "--gem:" + GEM_COLOR[o.gem.k] : "" }, o.gem ? "" : o.p.slice(0, 4));
const sockPic = (o) => (o.g ? h("img", { src: `/img/d4-tools/images/webp/${o.g}.webp`, alt: "", loading: "lazy", onerror: (e) => e.target.replaceWith(sockDraw(o)) }) : sockDraw(o));
const sockDot = (r) => { const o = r.has || r.want; return h("span", { className: "sock" + (r.has ? "" : r.want ? " want" : " hole"), "aria-hidden": "true" }, o && sockPic(o)); };
const socks = (rows) => rows.length > 0 && h("span", { className: "socks n" + Math.min(3, rows.length), "aria-hidden": "true" }, rows.slice(0, 3).map(sockDot));
// Desenho da peça com os engastes por cima
const sockIcon = (icon, rows) => (rows.length ? h("span", { className: "sockbox" }, icon, socks(rows)) : icon);
const sockLabel = (rows) => { const has = rows.filter((r) => r.has).map((r) => r.has.p), want = rows.filter((r) => r.want && !r.ok).map((r) => r.want.p); return (has.length ? ", engastes: " + has.join(" e ") : "") + (want.length ? ", a build pede " + want.join(" e ") : ""); };
// "Topázio Real e 1 vazio"
function socketText(it) {
  const has = it.sockets.filter((n) => n !== CHAR.EMPTY), no = it.sockets.length - has.length;
  return [...has, no && (no === 1 ? "1 vazio" : no + " vazios")].filter(Boolean).join(" e ") || "nenhum";
}
// Lista com nome e efeito. it: a peça da pessoa; w: a da build. Sem it, é a página da própria build
function sockLines(it, w, slot, mine) {
  const rows = sockRows(it, w), unread = !!it && !it.socks; if (!rows.length) return null;
  const line = (r) => {
    const o = r.has || r.want, asks = r.want && !r.ok && r.want.p;
    const note = !mine ? "" : r.ok ? "✓ Serve para a build" + (r.want.grade > r.has.grade ? `, que usa ${r.want.p}` : "") : r.has ? (!w ? "" : asks ? `A build pede ${asks} aqui` : "Fora da build") : r.hole ? (asks ? "Engaste vazio, a build pede esta" : "") : r.more ? "A build pede, mas não vi outro engaste na sua peça" : "A build pede";
    const about = o && sockEffect(o, slot);
    return h("li", { className: r.ok ? "good" : r.has || !mine ? "" : "miss" }, sockDot(mine ? r : { has: o }), h("span", {}, o ? o.p : "Engaste vazio", about && h("span", { className: "small dim" }, " " + about), note && h("small", {}, note)));
  };
  return h("section", { className: "socklist" }, h("b", {}, "Engastes"), h("ul", {}, rows.map(line)), mine && unread && h("p", { className: "small dim" }, "Ainda não li os engastes da sua peça. Pare o mouse nela dentro do jogo."));
}
// Embaixo do boneco: o que quer dizer aceso e apagado
function sockKey(mine, want) {
  const all = [...new Set([...Object.keys(mine), ...Object.keys(want)])].flatMap((s) => sockRows(mine[s], want[s])); if (!all.length) return null;
  const late = Object.values(mine).filter((it) => !it.socks && CHAR.canSocket(it.cat)).length;
  return h("p", { className: "small dim sock-key" }, all.some((r) => r.want && !r.ok) ? "Engastes: aceso, já está na sua peça. Apagado, a build pede." : "Engastes: aceso, já está na sua peça.", late === 1 ? " Falta ler os engastes de 1 peça: pare o mouse nela dentro do jogo." : late > 1 && ` Falta ler os engastes de ${late} peças: pare o mouse em cada uma dentro do jogo.`);
}
