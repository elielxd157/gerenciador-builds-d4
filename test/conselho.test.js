const test = require("node:test"), assert = require("node:assert"), C = require("../web/personagem.js");
const a = (t, k = "e", ga = false) => ({ t, en: t, k, ga, ok: false });
const want = (cat, ...l) => ({ name: cat, type: "", en: "", cat, rarity: "common", affixes: l.map((t) => a(t)) });
const it = (cat, power, l, x = {}) => ({ name: x.name || "X" + power, orig: x.name || "X" + power, en: "", type: "", cat, rarity: "rare", power, affixes: l.map((t) => (typeof t === "string" ? a(t) : t)), ...x });
const W = { boots: want("boots", "um", "dois", "tres", "quatro"), helm: want("helm", "um", "dois") };

test("conselho: guardar, vender, olhar antes, outra etapa e sem opinião", () => {
  const gear = { boots: it("boots", 700, ["um", "zzz"]) }, kind = (x, w = W, o = []) => { const r = C.advise(x, gear, w, o); return r.why ? r.kind + ":" + r.why : r.kind; };
  const best = C.advise(it("boots", 700, ["um", "dois", "tres"]), gear, W); assert.deepEqual([best.kind, best.slot, best.now.hits, best.then.hits, best.then.all], ["better", "boots", 1, 3, 4]);
  assert.equal(kind(it("helm", 700, ["um"])), "first"); // nunca li o elmo em uso
  assert.equal(kind(it("helm", 700, ["zzz"])), "", "sem o elmo em uso não dá para mandar vender");
  assert.equal(kind(it("boots", 690, ["um"])), "sell"); assert.equal(kind(it("boots", 690, ["yyy"])), "sell");
  assert.equal(kind(it("boots", 800, ["yyy"])), "look:power"); assert.equal(kind(it("boots", 690, [a("yyy", "e", true)])), "look:ga"); assert.equal(kind(it("boots", 690, ["yyy"], { rarity: "unique" })), "look:unique");
  const late = [{ name: "Mago, Endgame", gear: { boots: want("boots", "yyy", "xxx") } }];
  const r = C.advise(it("boots", 690, ["yyy", "xxx"]), gear, W, late); assert.deepEqual([r.kind, r.build], ["other", "Mago, Endgame"]);
  assert.equal(kind(it("boots", 690, ["um", "dois"]), W, late), "better", "a etapa de agora vem primeiro");
  assert.equal(kind(it("boots", 690, ["yyy"]), null, []), "", "sem build, sem opinião"); assert.equal(kind(it("boots", 690, ["yyy"], { unsure: true })), "");
});

test("metas: até 3, trocar não repete, e só contam quando a leitura mostra", () => {
  const gear = { boots: it("boots", 700, ["um", "zzz"]) }, good = it("boots", 700, ["um", "dois", "tres"]), pt = { path: "A", i: 4, x: {} }, o = { point: pt, board: { board: "b1", target: 5 } };
  const g = C.goals(gear, [good], W, o); assert.deepEqual(g.map((x) => x.kind), ["swap", "point", "read"]); assert.ok(g[0].pct > 0 && g[0].pct <= 100);
  assert.deepEqual(C.goals(gear, [good], W, { ...o, skip: [g[0].key, g[1].key] }).map((x) => x.kind), ["read", "board"]);
  const done = (x, now, more) => C.goalDone(x, now, W, more);
  assert.ok(!done(g[0], gear)); assert.ok(done(g[0], { boots: good })); assert.ok(!done(g[0], { boots: it("boots", 900, ["zzz"]) }));
  assert.ok(!done(g[1], gear, { point: pt })); assert.ok(done(g[1], gear, { point: { path: "A", i: 5 } })); assert.ok(!done(g[1], gear, { point: { path: "B", i: 9 } }), "outro roteiro não conta"); assert.ok(!done(g[1], gear, {}));
  assert.ok(!done(g[2], gear)); assert.ok(done(g[2], { ...gear, helm: it("helm", 1, []) }));
  assert.ok(!done({ kind: "board", board: "b1", target: 5 }, gear, { nodes: () => 4 })); assert.ok(done({ kind: "board", board: "b1", target: 5 }, gear, { nodes: () => 5 }));
  // O item saiu do inventário sem ser equipado: a meta some do plano, mas não conta como feita
  assert.ok(!C.goals(gear, [], W, o).some((x) => x.key === g[0].key)); assert.ok(!done(g[0], gear));
});
