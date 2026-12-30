"use strict";
// Comparar duas builds, ou duas etapas da mesma: o que muda nos itens, nas habilidades e na excelência,
// e quanto do que a pessoa já tem serve em cada uma. Não diz qual é mais forte: isso o programa não sabe.
(function (root) {
  const node = typeof module !== "undefined" && module.exports, C = node ? require("./personagem.js") : root.CHAR, SLOTS = (node ? require("./importar.js") : root.D4).SLOTS;
  const id = (x) => C.fold(x.en || x.n || x.name || ""), same = (a, b) => id(a) === id(b) || C.fold(a.n || a.name || "") === C.fold(b.n || b.name || "");
  const minus = (a, b, eq) => { const left = [...b]; return a.filter((x) => { const i = left.findIndex((y) => eq(x, y)); if (i >= 0) left.splice(i, 1); return i < 0; }); };
  const sameAffix = (a, b) => (a.k || "e") === (b.k || "e") && C.same(a, b), eqText = (x, y) => C.fold(x) === C.fold(y);

  // Uma linha por espaço. moved: a mesma peça está nas duas, em outro espaço
  function gear(a, b) {
    const other = C.align(b, a); // anéis, armas e amuletos do Talismã podem estar em outra ordem
    return Object.keys(SLOTS).filter((s) => a[s] || other[s]).map((s) => {
      const x = a[s] || null, y = other[s] || null; if (!x || !y) return { slot: s, a: x, b: y, kind: "only", na: [], nb: [] };
      const na = minus(x.affixes, y.affixes, sameAffix), nb = minus(y.affixes, x.affixes, sameAffix), sock = minus(x.sockets || [], y.sockets || [], eqText).length + minus(y.sockets || [], x.sockets || [], eqText).length;
      return { slot: s, a: x, b: y, kind: !same(x, y) ? "other" : na.length || nb.length || sock ? "affix" : "same", na, nb, sock };
    });
  }
  function skills(a, b) {
    const rows = a.map((x) => { const y = b.find((q) => same(x, q)) || null; return { a: x, b: y, kind: !y ? "only" : x.r !== y.r || minus(x.mods, y.mods, eqText).length || minus(y.mods, x.mods, eqText).length ? "affix" : "same" }; });
    return [...rows, ...minus(b, a, same).map((y) => ({ a: null, b: y, kind: "only" }))];
  }
  // A excelência vem em passos; vale o último
  function boards(a, b) {
    const x = a.at(-1)?.boards || [], y = b.at(-1)?.boards || [];
    const rows = x.map((p) => { const q = y.find((o) => same(p, o)) || null; return { a: p, b: q, kind: !q ? "only" : C.fold(p.g) !== C.fold(q.g) || p.nodes.length !== q.nodes.length || p.nodes.some((n) => !q.nodes.includes(n)) ? "affix" : "same" }; });
    return [...rows, ...minus(y, x, same).map((q) => ({ a: null, b: q, kind: "only" }))];
  }
  const points = (l) => (l.at(-1)?.boards || []).reduce((n, x) => n + x.nodes.length, 0);

  // Quanto do que a pessoa tem serve: ready são as peças que já dão para usar; hunt, os únicos que faltam
  function mine(items, want) {
    const f = C.fit(items, want), all = Object.keys(want).length, rare = (g) => g.rarity === "unique" || g.rarity === "mythic";
    // Serve: o único pedido, ou metade dos afixos pedidos, no mínimo dois quando ela pede dois ou mais
    const ok = ([s, p]) => (rare(want[s]) ? p.c.name : p.c.hits >= Math.min(p.c.all, Math.max(2, Math.ceil(p.c.all / 2))));
    const ready = Object.entries(f.slots).filter(ok).map(([s, p]) => ({ slot: s, item: p.it, hits: p.c.hits, all: p.c.all }));
    return { pct: f.pct, all, ready, hunt: Object.values(want).filter((g) => rare(g) && !items.some((it) => same(it, g))) };
  }
  function diff(a, b, items) {
    const count = (l) => l.filter((x) => x.kind !== "same").length, g = gear(a.gear, b.gear), s = skills(a.skills, b.skills), p = boards(a.paragon, b.paragon);
    return { gear: g, skills: s, boards: p, moved: { gear: count(g), skills: count(s), boards: count(p) }, points: [points(a.paragon), points(b.paragon)], fit: items && [mine(items, a.gear), mine(items, b.gear)] };
  }
  const api = { diff, mine, gear };
  if (node) module.exports = api; else root.COMPARE = api;
})(typeof self !== "undefined" ? self : this);
