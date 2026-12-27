"use strict";
// Maximização: em qual peça gastar os materiais primeiro. A qualidade aumenta o atributo da peça e todos os afixos dela,
// então rende mais na peça que fica e que tem mais afixos da build. Só contas.
(function (root) {
  const TOP = 25; // qualidade máxima do item no jogo
  // p: { slot, hits, all, power, done, temper, stays, later, q, qmax, ga, lack }
  //   done: já tem tudo o que a build pede; stays: a build não pede outra peça no lugar; later: também serve nas etapas seguintes (null: não há)
  function rank(list) {
    const go = [], wait = [], full = [];
    for (const p of list) {
      const max = p.qmax || TOP;
      if (p.q >= max) { full.push(p); continue; }
      const why = !p.stays ? "swap" : p.power === false ? "power" : p.temper ? "temper" : !p.done ? "lack" : p.later === false ? "stage" : "";
      if (why) { wait.push({ ...p, why }); continue; }
      go.push({ ...p, score: p.hits * 10 + (p.ga || 0) * 4 + (/^(weapon|ranged)/.test(p.slot) ? 15 : 0) + (p.q || 0) * 0.5 });
    }
    const near = { lack: 0, temper: 1, power: 2, stage: 3, swap: 4 };
    return { go: go.sort((a, b) => b.score - a.score), wait: wait.sort((a, b) => near[a.why] - near[b.why] || b.hits / (b.all || 1) - a.hits / (a.all || 1)), full };
  }
  const api = { TOP, rank };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.QUALITY = api;
})(typeof self !== "undefined" ? self : globalThis);
