const test = require("node:test"), assert = require("node:assert"), R = require("../web/rota.js"), P = require("../web/pontos-dados.js");
const wp = (id, x, y) => ({ id, c: "wp", x, y }), camp = (id, x, y) => ({ id, c: "camp", x, y }), altar = (id, x, y) => ({ id, c: "altar", x, y });
const spots = [wp("wA", 0, 0), camp("cA", 30, 0), camp("cB", 900, 0), camp("cC", 0, 900), wp("wD", 500, 500)], none = { ways: {}, held: [], auto: [], no: [] };
test("fortaleza só conta como conquistada com prova", () => {
  let r = R.learn(none, { cA: "bare", cB: "bare" }, spots, new Set()); assert.deepEqual([r.add, r.changed], [[], false], "lugar sem caveira pode ser só não descoberto");
  r = R.learn(none, { cA: "bare", wA: "shut", cB: "bare" }, spots, new Set()); assert.deepEqual([r.add, r.ways], [["cA"], { wA: "shut" }], "o teletransporte dela já aparece");
  r = R.learn(none, { cB: "held", cC: "held", wD: "free" }, spots, new Set()); assert.deepEqual([r.held, r.add], [["cB", "cC"], []]);
  assert.deepEqual(R.learn(r, { cB: "bare" }, spots, new Set()).add, [], "sem outra caveira na tela, pode ser o filtro do mapa");
  assert.deepEqual(R.learn(r, { cB: "bare", cC: "held" }, spots, new Set()).add, ["cB"]);
});
test("a caveira de volta desfaz só o que o programa marcou, e o desmarcado à mão fica", () => {
  const was = { ways: {}, held: [], auto: ["cB"], no: ["cA"] };
  assert.deepEqual(R.learn(was, { cB: "held", cC: "held" }, spots, new Set(["cB", "cC"])).drop, ["cB"]);
  assert.deepEqual(R.learn(was, { cA: "bare", wA: "free" }, spots, new Set()).add, []);
  assert.equal(R.learn({ ...none, ways: { wA: "free" } }, { wA: "free" }, spots, new Set()).changed, false, "nada novo não grava de novo");
});
test("a rota passa uma vez em cada parada e usa o teletransporte quando compensa", () => {
  const l = [altar("a", 100, 0), altar("b", 3000, 0), altar("c", 200, 0), altar("d", 2900, 0)], g = [wp("w1", 80, 0), wp("w2", 2880, 0)], o = R.plan(l, g), s = R.legs(o, null, g);
  assert.deepEqual(o.map((p) => p.id).sort(), ["a", "b", "c", "d"]); assert.equal(s.filter((x) => x.via).length, 2, "um teleporte para cada ponta");
  assert.ok(["ac", "db"].includes(o[0].id + o[1].id) && ["ac", "db"].includes(o[2].id + o[3].id), o.map((p) => p.id).join(""));
  assert.deepEqual(R.gates(g, { w1: "shut" }).map((w) => w.id), ["w2"]); assert.equal(R.leg(null, l[0], []).via, null); assert.deepEqual(R.plan([], g), []);
});
test("todas as regiões: caminho completo, curto e rápido de calcular", () => {
  const g = R.gates(P), sum = (o) => R.legs(o, null, g).reduce((a, l) => a + l.cost, 0);
  for (const r of new Set(P.map((p) => p.r))) {
    const l = P.filter((p) => p.r === r && (p.c === "altar" || p.c === "camp")), t = Date.now(), o = R.plan(l, g); if (!l.length) continue;
    assert.equal(new Set(o).size, l.length); assert.ok(sum(o) < sum(l) * 0.85, r); assert.ok(Date.now() - t < 1500, r);
  }
});
test("lados do mapa", () => { const o = { x: 0, y: 0 }; assert.deepEqual([[1, 0], [0, 1], [-1, 0], [0, -1], [1, -1]].map(([x, y]) => R.side(o, { x, y })), ["leste", "sul", "oeste", "norte", "nordeste"]); });
