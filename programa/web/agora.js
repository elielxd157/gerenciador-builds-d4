"use strict";
// O que fazer agora: junta eventos, chaves e o que falta na build, em ordem. Só contas, sem tela.
(function (root) {
  const MIN = 6e4;
  // c: { now, level, stage, point, steps, town, empty, board, mech: { sure }, boss: { name, key, cost, have, gives }, bosses, obol, ev: { hell, boss, legion } }. Cada evento: { on, start, end }
  // Devolve [{ kind, rank, ... }], do mais urgente para o que pode esperar. later: ainda não dá, mas vale saber
  function list(c) {
    const out = [], put = (kind, rank, x = {}) => out.push({ kind, rank, ...x }), low = !!c.level && c.level < 70, wait = (e) => (e.on ? 0 : e.start - c.now), hell = c.ev?.hell, wb = c.ev?.boss, lg = c.ev?.legion;
    // Evento com hora marcada passa na frente quando está perto
    if (wb && (wb.on || wait(wb) <= 10 * MIN)) put("boss", 96, { on: wb.on });
    if (lg && (lg.on || wait(lg) <= 5 * MIN)) put("legion", 72, { on: lg.on });
    if (!c.target) put("build", 99);
    if (c.nothing) put("read", 94, { first: true });
    if (c.stage) put("stage", 93, { stage: c.stage });
    if (c.point) put("point", 92, { x: c.point });
    // Com várias coisas para fazer na cidade, uma viagem só no lugar de um cartão para cada uma
    if (c.town) put("town", 87);
    (c.steps || []).filter((s) => !c.town || !["imprint", "enchant", "temper"].includes(s.kind)).slice(0, 2).forEach((s, i) => put("step", 90 - i, { step: s }));
    if (c.mech) put("mech", c.mech.sure ? 88 : 58);
    if (c.board) put("board", 86, { board: c.board });
    if (c.boss) {
      const ready = c.boss.have >= c.boss.cost;
      // Antes do último nível ainda não há covil: fica para depois
      if (low) put("lair", 20, { later: true, ready });
      else if (ready) put("lair", 82, { ready });
      else put("key", hell?.on ? 80 : 66, { from: hell?.on ? "hell" : "" });
    }
    if (hell?.on && !out.some((x) => x.kind === "key" && x.from === "hell")) put("hell", low ? 60 : 50);
    if (c.obol) put("obol", 55);
    if (c.empty?.length && !c.nothing) put("read", 45, { slots: c.empty });
    return out.sort((a, b) => b.rank - a.rank);
  }
  const api = { list };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AGORA = api;
})(typeof self !== "undefined" ? self : globalThis);
