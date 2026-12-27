"use strict";
// Lógica do mapa: o que a tela do jogo prova sobre cada lugar e o caminho pelos lugares que faltam.
(function (root) {
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // Fortalezas que viram cidade ganham um teletransporte dentro delas
  const GATE = 70, gateOf = (camp, spots) => spots.find((p) => p.c === "wp" && far(p, camp) < GATE);
  // was: { ways: { id: "free" | "shut" }, held: [ids], auto: [ids], no: [ids que a pessoa desmarcou à mão] }. seen: resposta de MAPEYE.places. done: Set do que está marcado
  // Lugar sem a caveira não basta: pode ser uma área que a pessoa ainda não descobriu ou um filtro do mapa ligado.
  function learn(was, seen, spots, done) {
    const ways = { ...was.ways }, held = new Set(was.held), auto = new Set(was.auto), no = new Set(was.no), add = [], drop = [], skulls = Object.values(seen).includes("held");
    let changed = false; const put = (set, id, on) => { if (set.has(id) !== on) { on ? set.add(id) : set.delete(id); changed = true; } };
    for (const p of spots) {
      const v = seen[p.id]; if (!v) continue;
      if (p.c === "wp") { if (ways[p.id] !== v) { ways[p.id] = v; changed = true; } continue; }
      if (p.c !== "camp") continue;
      if (v === "held") { put(held, p.id, true); put(no, p.id, false); if (auto.has(p.id)) { put(auto, p.id, false); if (done.has(p.id)) drop.push(p.id); } continue; }
      const gate = gateOf(p, spots); if (done.has(p.id) || no.has(p.id) || !((gate && seen[gate.id]) || (held.has(p.id) && skulls))) continue;
      put(held, p.id, false); put(auto, p.id, true); add.push(p.id);
    }
    return { ways, held: [...held], auto: [...auto], no: [...no], add, drop, changed };
  }
  // Quanto vale um teleporte, em distância do mapa: parar, abrir o mapa e esperar carregar
  const JUMP = 180;
  // Os teletransportes que dá para usar. Sem ter visto o mapa do jogo, vale qualquer um
  const gates = (spots, ways = {}) => spots.filter((p) => p.c === "wp" && ways[p.id] !== "shut");
  const nearest = (p, l) => l.reduce((b, w) => { const d = far(p, w); return !b || d < b.d ? { w, d } : b; }, null);
  // Ida de a até b: a cavalo ou pelo teletransporte mais perto de b. a vazio: a pessoa pode estar em qualquer lugar
  function leg(a, b, g) { const n = nearest(b, g), ride = a ? far(a, b) : Infinity; return n && JUMP + n.d < ride ? { p: b, via: n.w, cost: JUMP + n.d } : { p: b, via: null, cost: a ? ride : 0 }; }
  // As idas de uma ordem já decidida
  const legs = (order, at, g) => order.map((p, i) => leg(i ? order[i - 1] : at, p, g));
  // Ordem curta para passar por todos: começa pelo vizinho mais perto e melhora virando e mudando trechos de lugar
  function plan(stops, g, at = null) {
    const n = stops.length; if (n < 2) return [...stops];
    const go = stops.map((a) => stops.map((b) => (a === b ? 0 : leg(a, b, g).cost))), from = stops.map((b) => leg(at, b, g).cost);
    const cost = (o) => { let c = from[o[0]]; for (let i = 1; i < o.length; i++) c += go[o[i - 1]][o[i]]; return c; };
    const better = (o) => {
      let best = cost(o);
      for (let on = true, turns = 0; on && turns < 40; turns++) {
        on = false;
        for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
          const part = o.slice(i, j + 1), rest = [...o.slice(0, i), ...o.slice(j + 1)], back = [...part].reverse(), tries = j > i ? [[...o.slice(0, i), ...back, ...o.slice(j + 1)]] : [];
          if (part.length <= 4) for (let k = 0; k <= rest.length; k++) { if (k !== i) tries.push([...rest.slice(0, k), ...part, ...rest.slice(k)]); if (j > i) tries.push([...rest.slice(0, k), ...back, ...rest.slice(k)]); }
          for (const t of tries) { const c = cost(t); if (c < best - 1e-6) { best = c; o = t; on = true; } }
        }
      }
      return [best, o];
    };
    let top = null;
    const starts = [...from.keys()].sort((a, b) => from[a] - from[b]).slice(0, 4);
    for (const s of starts) {
      const o = [s], left = new Set(from.keys()); left.delete(s);
      while (left.size) { const a = o[o.length - 1]; let b = -1; for (const k of left) if (b < 0 || go[a][k] < go[a][b]) b = k; o.push(b); left.delete(b); }
      const r = better(o); if (!top || r[0] < top[0]) top = r;
    }
    return top[1].map((i) => stops[i]);
  }
  // Para que lado ir, com o norte para cima, como no mapa do jogo
  const SIDES = ["leste", "sudeste", "sul", "sudoeste", "oeste", "noroeste", "norte", "nordeste"];
  const side = (a, b) => SIDES[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8];
  const api = { learn, gateOf, gates, leg, legs, plan, side, JUMP };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ROTA = api;
})(typeof self !== "undefined" ? self : this);
