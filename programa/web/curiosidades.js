"use strict";
// Provedor de Curiosidades: em qual peça o aspecto procurado sai mais. Só contas, sem tela.
(function (root) {
  const DATA = root.CURIO || require("./curiosidades-dados.js");
  const bit = (n) => 1 << n, slotBit = Object.fromEntries(DATA.slots.map((s, i) => [s, bit(i)]));
  const ALL = DATA.aspects.map(([id, cls, slots, min, w, unsure]) => ({ id: String(id), cls, slots, min, w: w || 100, unsure: !!unsure }));
  const BY = new Map(ALL.map((a) => [a.id, a]));
  // O aspecto do catálogo pode ter mais de um código; vale o que o jogo ainda sorteia
  const drop = (x) => { const l = x.i.map((i) => BY.get(i)).filter(Boolean); return l.find((a) => !a.unsure) || l[0] || null; };
  const fits = (a, cls, power) => !!(a.cls & bit(cls)) && (!power || a.min <= power);
  function slotsFor(cls) {
    const out = ["helm", "chest", "gloves", "pants", "boots", "amulet", "ring"];
    if (DATA.one[cls].length) out.push("weapon");
    if (DATA.two[cls].length) out.push("weapon2");
    if (cls === 4 || cls === 6) out.push("shield");
    return out;
  }
  // Uma linha por peça que a classe compra. p: chance de um lendário dessa peça vir com um dos procurados
  function rows(cls, want, power) {
    const w = new Set(want);
    const list = slotsFor(cls).map((slot) => {
      const b = slotBit[slot === "weapon2" ? "weapon" : slot], pool = ALL.filter((a) => !a.unsure && a.slots & b && fits(a, cls, power));
      const hits = pool.filter((a) => w.has(a.id)), sum = (l) => l.reduce((n, a) => n + a.w, 0), p = pool.length ? sum(hits) / sum(pool) : 0, price = DATA.price[slot];
      return { slot, price, pool: pool.length, hits: hits.map((a) => a.id), p, cost: p ? price / p : Infinity };
    });
    const low = Math.min(...list.map((r) => r.cost)), top = Math.max(...list.map((r) => r.p));
    // Chances que só mudam na casa dos milésimos (peso 101 em vez de 100) contam como iguais
    for (const r of list) { r.times = r.cost / low; r.cheap = r.p > 0 && r.times < 1.02; r.likely = r.p > 0 && r.p / top > 0.98; }
    return list.sort((a, b) => a.cost - b.cost || a.price - b.price);
  }
  // Por que um aspecto não entra na conta
  function why(x, cls, power) {
    const a = drop(x);
    if (!a) return "none";
    if (!(a.cls & bit(cls))) return "class";
    if (a.unsure) return "unsure";
    return power && a.min > power ? "power" : "";
  }
  const api = { rows, why, drop, slotsFor, one: DATA.one, two: DATA.two, min: (x) => drop(x)?.min || 0 };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CURIOS = api;
})(typeof self !== "undefined" ? self : globalThis);
