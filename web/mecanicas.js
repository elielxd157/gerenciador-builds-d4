"use strict";
// Escolhas próprias de cada classe: encantamentos, bênçãos, técnica, juramento... Só contas, sem tela.
(function (root) {
  const ARSENAL = { blunt: "Concussão", slash: "Corte", dual: "Empunhadura dupla" };
  const BEASTS = ["jaguar", "eagle", "gorilla", "centipede"];
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const id = (o) => o.i[0];
  // Todas as opções da classe, com o grupo delas
  const all = (m) => (m ? m.g.flatMap((g, k) => g.o.map((o) => ({ g: k, o }))) : []);
  const find = (m, x) => all(m).find(({ o }) => o.i.some((i) => same(i, x)));
  // O que o guia pede. odd: escolhas que vieram no guia e o programa não conhece
  function wanted(m, ids = []) {
    const list = [], odd = [];
    ids.forEach((x, k) => {
      let r = find(m, x);
      // Natispírito: pode vir só o nome do animal, primeiro o primário e depois o secundário
      if (!r && m?.g.length === 2 && ids.length <= 2) { const b = BEASTS.find((n) => same(n, x)); const o = b && m.g[k]?.o.find((y) => same(y.e, b)); if (o) r = { g: k, o }; }
      if (!r) odd.push(x); else if (!list.some((y) => y.o === r.o)) list.push(r);
    });
    return { list, odd };
  }
  const level = (o, g, k) => o.q || g.q?.[k] || 0;
  // Compara com o que o personagem usa. Em cada grupo: want e mine são as opções; go: o que pôr agora; wait: só abre em um nível maior; drop: o que sai para dar lugar
  function status(m, ids, mine = [], lv = 0) {
    const w = wanted(m, ids), has = wanted(m, mine);
    const groups = (m?.g || []).map((g, k) => {
      const want = w.list.filter((x) => x.g === k).map((x) => x.o), own = has.list.filter((x) => x.g === k).map((x) => x.o), need = want.filter((o) => !own.includes(o)), other = want.length ? own.filter((o) => !want.includes(o)) : [];
      const room = Math.max(g.n, g.x ? want.length : 0), open = lv && g.q ? Math.max(0, room - g.q.filter((q) => q > lv).length) : room;
      let free = open - (own.length - other.length); const go = [], wait = [];
      for (const o of need) if (lv && o.q > lv) wait.push({ o, q: o.q }); else if (free > 0) { go.push(o); free--; } else wait.push({ o, q: g.q?.find((q) => lv && q > lv) || 0 });
      const drop = go.length && own.length + go.length > open ? other.slice(0, own.length + go.length - open) : [];
      return { g, k, want, own, go, wait, drop };
    });
    return { groups, odd: w.odd, total: w.list.length, have: groups.reduce((n, x) => n + x.want.filter((o) => x.own.includes(o)).length, 0) };
  }
  // Liga ou desliga uma opção, respeitando quantas cabem. Devolve a lista nova
  function toggle(m, ids, x) {
    const r = find(m, x); if (!r) return ids;
    const now = wanted(m, ids).list, g = m.g[r.g];
    if (now.some((y) => y.o === r.o)) return now.filter((y) => y.o !== r.o && !(y.o.u && same(y.o.u, id(r.o)))).map((y) => id(y.o));
    let keep = now; const here = () => keep.filter((y) => y.g === r.g);
    // Druida: um grupo só pode ter uma a mais, pelo vínculo espiritual
    const bond = g.x && !m.g.some((o, k) => k !== r.g && now.filter((y) => y.g === k).length > o.n) ? 1 : 0, max = g.n + bond;
    while (here().length >= max) { const out = here()[0]; keep = keep.filter((y) => y !== out); }
    // O fragmento é do estilhaço: trocar um troca o outro
    if (r.o.u) { const p = find(m, r.o.u); if (p) keep = [...keep.filter((y) => y.g !== p.g), p]; } else keep = keep.filter((y) => !y.o.u || same(y.o.u, id(r.o)) || !m.g[y.g].o.some((z) => z.u && same(z.u, id(r.o))));
    return [...keep, r].map((y) => id(y.o));
  }
  // Encantamentos vistos na tela do jogo: seen[i] é o código da habilidade do espaço i, ou "" se não deu para ter certeza.
  // was: o que foi lido em cada espaço da última vez. Só mexe no que foi visto
  function place(m, ids, seen, was = []) {
    let out = wanted(m, ids).list.map((x) => id(x.o)); const slots = [0, 1].map((i) => seen[i] || was[i] || "");
    seen.forEach((x, i) => { if (!x) return; const old = was[i]; if (old && old !== x && !seen.includes(old)) out = out.filter((y) => y !== old); });
    for (const x of seen) if (x && !out.includes(x)) out.push(x);
    const cap = m.g[0].n; while (out.length > cap) { const k = out.findIndex((x) => !seen.includes(x)); out.splice(k < 0 ? 0 : k, 1); }
    return { ids: out, slots: slots.map((x) => (out.includes(x) ? x : "")) };
  }
  const clean = (m, ids) => wanted(m, Array.isArray(ids) ? ids.filter((x) => typeof x === "string") : []).list.map((x) => id(x.o));
  const api = { ARSENAL, id, find, wanted, status, toggle, place, clean, level };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MECH = api;
})(typeof self !== "undefined" ? self : globalThis);
