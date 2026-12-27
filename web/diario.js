"use strict";
// Diário de chefes: cada prêmio aberto, o que caiu e as chaves. Só contas, sem tela.
(function (root) {
  // Quanto custa abrir o prêmio, por tipo de chave
  const COST = { lair: 1, great: 1, belial: 1, astaroth: 1, bartuc: 1, moo: 5 };
  const have = (who, key) => Math.max(0, Math.floor(who.keys?.[key] || 0));
  const setKeys = (who, key, n) => { (who.keys ||= {})[key] = Math.min(9999, Math.max(0, Math.round(n) || 0)); };
  const enough = (who, key) => have(who, key) >= COST[key];
  // got: códigos dos únicos que caíram. As chaves descontam só até zero: a pessoa pode não ter contado antes
  function add(who, { boss, key, got = [], at = Date.now() }) {
    const paid = Math.min(have(who, key), COST[key] || 0), e = { id: at.toString(36) + (who.hunt?.length || 0).toString(36), at, b: boss, k: key, got: [...new Set(got)], paid };
    if (paid) setKeys(who, key, have(who, key) - paid);
    (who.hunt ||= []).push(e); return e;
  }
  function remove(who, id) {
    const i = (who.hunt || []).findIndex((e) => e.id === id); if (i < 0) return;
    const [e] = who.hunt.splice(i, 1); if (e.paid) setKeys(who, e.k, have(who, e.k) + e.paid);
  }
  // Uma linha por chefe: prêmios, quantos trouxeram algum único da lista, quantas vezes cada um caiu, chaves gastas
  function stats(hunt = []) {
    const m = new Map();
    for (const e of hunt) {
      const s = m.get(e.b) || { b: e.b, n: 0, hit: 0, items: {}, last: 0 }; m.set(e.b, s);
      s.n++; if (e.got.length) s.hit++; for (const x of e.got) s.items[x] = (s.items[x] || 0) + 1; s.last = Math.max(s.last, e.at);
    }
    return [...m.values()].sort((a, b) => b.n - a.n || b.last - a.last);
  }
  const spent = (hunt = []) => { const o = {}; for (const e of hunt) if (COST[e.k]) o[e.k] = (o[e.k] || 0) + COST[e.k]; return o; };
  // Prêmios já abertos dos chefes que dão este item, e em quantos ele veio
  const tries = (hunt, bosses, id) => { const l = (hunt || []).filter((e) => bosses.includes(e.b)); return { n: l.length, hit: l.filter((e) => e.got.includes(id)).length }; };
  const FEW = 20; // com menos que isso, a conta ainda muda muito
  const rate = (hit, n) => (!n ? "" : `${hit} de ${n}` + (n >= FEW ? ` (${((100 * hit) / n).toFixed(hit && hit / n < 0.1 ? 1 : 0).replace(".", ",")}%)` : ""));
  // O que veio de um backup ou arquivo mexido
  function clean(c) {
    const keys = Object.fromEntries(Object.keys(COST).map((k) => [k, Math.min(9999, Math.max(0, Math.floor(+c.keys?.[k] || 0)))]).filter(([, n]) => n));
    const hunt = (Array.isArray(c.hunt) ? c.hunt : []).filter((e) => e && typeof e.id === "string" && typeof e.b === "string" && Array.isArray(e.got) && +e.at > 0).map((e) => ({ id: e.id, at: +e.at, b: e.b, k: String(e.k || ""), got: e.got.filter((x) => typeof x === "string"), paid: Math.max(0, +e.paid || 0) }));
    return { keys, hunt };
  }
  const api = { COST, FEW, have, setKeys, enough, add, remove, stats, spent, tries, rate, clean };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DIARY = api;
})(typeof self !== "undefined" ? self : globalThis);
