"use strict";
// Baú: os itens guardados, que valem para todos os personagens da conta. Aqui ficam só as contas; a tela está em tela-bau.js.
(function (root) {
  const node = typeof module !== "undefined" && module.exports, C = node ? require("./personagem.js") : root.CHAR;
  const MOST = 600, RANK = /\b(ancestra(l|is)|lendari[oa]s?|rar[oa]s?|magic[oa]s?|unic[oa]s?|mitic[oa]s?|comu(m|ns)|horadric[oa]s?|sagrad[oa]s?|legendary|rare|unique|mythic|magic|common|horadric|sacred)\b/g;
  const kindOf = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(RANK, " ").replace(/[^a-z]+/g, " ").trim(), ARM = /^(weapon|ranged|offhand|shield|focus|totem)$/;
  // No baú há armas de todas as classes: uma arma só serve se for do tipo que a pessoa usa ou que a build pede
  function usable(it, gear, want) {
    if (!ARM.test(it.cat)) return true;
    const all = [gear, want].flatMap((g) => Object.entries(g || {})).filter(([s]) => /^(weapon|ranged|offhand)/.test(s)).map(([, x]) => x), k = kindOf(it.type); if (!k) return false;
    return all.some((x) => x && (kindOf(x.type) === k || (C.isUnique(x) && x.name === it.name)));
  }
  const fits = (it, gear, wants) => { const l = wants.filter((w) => usable(it, gear, w)); return l.length ? C.helps(it, gear, l) : ""; };
  // now: { gear, want } da etapa que a pessoa segue; mine: outras etapas e builds da classe dela; others: os outros personagens, { name, gear, want }
  // aspect: o que dizer do aspecto da peça, se ele falta no Códice. Devolve { k: now|later|other|look|sell, t }
  function judge(it, { now, mine = [], others = [], aspect = "" }) {
    const a = now?.want ? fits(it, now.gear, [now.want]) : ""; if (a === "up") return { k: "now", t: "Melhora o que você usa" };
    const o = others.find((x) => fits(it, x.gear, [x.want]) === "up"), m = mine.find((x) => fits(it, now?.gear || {}, [x.want]) === "up");
    if (m) return { k: "later", t: `Serve para ${m.name}` }; if (o) return { k: "other", t: `Serve para ${o.name}` };
    if (aspect) return { k: "look", t: aspect };
    if (a) return { k: "look", t: "Empata com o seu: compare" };
    if (C.isUnique(it)) return { k: "look", t: "É único: pode ter valor" };
    if (it.affixes.some((x) => x.ga)) return { k: "look", t: "Tem afixo maior: pode ter valor" };
    return { k: "sell", t: "Não melhora nenhuma build sua" };
  }
  const twin = (a, b) => C.alike(a, b) && a.power === b.power;
  // Tira da lista a peça igual a esta, que apareceu em outro lugar. Devolve a que saiu
  function take(list, it) { const i = list.findIndex((x) => twin(x, it)); return i < 0 ? null : list.splice(i, 1)[0]; }
  // Põe na lista; se já estava, fica com a leitura nova e diz "same" quando nada mudou
  function put(list, it, now = Date.now()) {
    const i = list.findIndex((x) => twin(x, it));
    if (i >= 0) { const old = list[i], same = C.covers(old, it); if (same) old.vi = now; else list[i] = { ...it, at: old.at || now, vi: now, ...(old.sale && { sale: old.sale, price: old.price }) }; return same ? "same" : "fresh"; }
    list.push({ ...it, at: now, vi: now }); if (list.length > MOST) list.shift(); return "new";
  }
  const api = { usable, judge, take, put, kindOf, MOST };
  if (node) module.exports = api; else root.STASH = api;
})(typeof self !== "undefined" ? self : globalThis);
