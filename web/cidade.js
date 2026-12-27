"use strict";
// Lista da cidade: o que fazer com cada artesão, na ordem de uma viagem só. Só contas, sem tela.
(function (root) {
  // Primeiro o Ferreiro: o que ele desmancha põe no Códice o aspecto que o Ocultista imprime em seguida
  const WHO = [["bag", "Antes de sair, no inventário"], ["smith", "Ferreiro"], ["occult", "Ocultista"], ["jewel", "Joalheiro"], ["curio", "Provedor de Curiosidades"]];
  const AT = { swap: "bag", salvage: "smith", junk: "smith", temper: "smith", quality: "smith", imprint: "occult", enchant: "occult", plug: "jewel", obol: "curio" };
  // O que falta nos engastes de uma peça. rows: [{ has, want, ok, hole, more }], com nomes { p, grade, k }.
  // keep: a peça continua no personagem. Só nela vale pagar por engaste novo
  function sockets(rows, keep) {
    const out = { put: [], swap: [], raise: [], open: [] };
    for (const r of rows) {
      if (r.hole && r.want) out.put.push(r.want);
      else if (r.has && r.want && !r.ok) out.swap.push([r.has, r.want]);
      else if (r.ok && r.want.grade > r.has.grade) out.raise.push([r.has, r.want]);
      else if (r.more && r.want && keep) out.open.push(r.want);
    }
    return out.put.length + out.swap.length + out.raise.length + out.open.length ? out : null;
  }
  // Os engastes da peça depois de feito o que sockets() pediu
  function plugged(rows, keep) {
    const got = rows.filter((r) => r.has || r.hole).map((r) => (r.want ? (r.ok && !(r.want.grade > r.has.grade) ? r.has.p : r.want.p) : r.has ? r.has.p : null));
    return keep ? [...got, ...rows.filter((r) => r.more && r.want).map((r) => r.want.p)] : got;
  }
  // Tudo o que a pessoa precisa ter na mão: [["Rubi Real", 2]], do que mais aparece para o que menos aparece
  function shopping(tasks) {
    const n = new Map(); for (const t of tasks) if (t.kind === "plug") for (const x of [...t.need.put, ...t.need.swap.map((s) => s[1]), ...t.need.raise.map((s) => s[1]), ...t.need.open]) n.set(x.p, (n.get(x.p) || 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]);
  }
  // tasks: [{ kind, key, ... }]. done: { chave: hora } do que a pessoa disse que fez e o programa não tem como conferir
  function trip(tasks, done = {}, now = 0, rest = 3 * 36e5) {
    const left = tasks.filter((t) => !(t.key && done[t.key] && now - done[t.key] < rest));
    return WHO.map(([id, name]) => ({ id, name, tasks: left.filter((t) => AT[t.kind] === id) })).filter((g) => g.tasks.length);
  }
  const count = (groups) => groups.reduce((n, g) => n + (g.id === "bag" ? 0 : g.tasks.length), 0);
  const api = { WHO, AT, sockets, plugged, shopping, trip, count };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.CITY = api;
})(typeof self !== "undefined" ? self : globalThis);
