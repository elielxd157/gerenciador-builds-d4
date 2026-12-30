"use strict";
// Contas da tela Únicos: de qual chefe sai cada peça e em qual chefe ir primeiro.
(function (root) {
  const LOOT = typeof module !== "undefined" && module.exports ? require("./unicos-dados.js") : root.LOOT;
  const has = (l, x) => x.i.some((i) => l.includes(i));
  const TYPES = { helm: ["Helm"], chest: ["ChestArmor"], gloves: ["Gloves"], pants: ["Legs"], boots: ["Boots"], amulet: ["Amulet"], ring: ["Ring"], offhand: ["Shield", "Focus", "FocusBookOffHand", "OffHandTotem"] };
  const slotOf = (x) => Object.keys(TYPES).find((k) => TYPES[k].includes(x.t)) || "weapon";
  const boss = (k) => LOOT.bosses.find((b) => b.k === k);
  // kind: "mythic" sai de todo chefe da tabela; "boss" tem lista própria; "shared" os sites discordam; "" nenhum site diz
  function from(x) {
    if (has(LOOT.mythic, x)) return { kind: "mythic", bosses: LOOT.bosses.filter((b) => b.m) };
    const l = LOOT.bosses.filter((b) => has(b.u, x));
    return l.length ? { kind: "boss", bosses: l } : { kind: has(LOOT.shared, x) ? "shared" : "", bosses: [] };
  }
  const sure = (b, x) => !has(b.one || [], x);
  // Chefes que têm mais peças da lista primeiro. No empate, o que tem menos únicos da classe na lista
  function rank(list, all, cls) {
    return LOOT.bosses.map((b) => ({ b, hits: list.filter((x) => has(b.u, x)), size: all.filter((x) => has(b.u, x) && (cls < 0 || x.c & (1 << cls))).length }))
      .filter((r) => r.hits.length).sort((a, b) => b.hits.length - a.hits.length || a.size - b.size);
  }
  const api = { LOOT, has, slotOf, boss, from, sure, rank };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.UNIQ = api;
})(typeof self !== "undefined" ? self : this);
