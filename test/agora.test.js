"use strict";
const test = require("node:test"), assert = require("node:assert");
const AGORA = require("../web/agora.js"), DIARY = require("../web/diario.js");
const M = 6e4, away = { on: false, start: 90 * M, end: 150 * M }, on = { on: true, start: -M, end: 20 * M };
const base = { now: 0, level: 0, target: true, steps: [], empty: [], ev: { hell: away, boss: away, legion: away } };
const boss = (have, cost = 1) => ({ key: "lair", cost, have, gives: ["x"] });
const kinds = (c) => AGORA.list({ ...base, ...c }).map((x) => x.kind);

test("ordem do que fazer agora", () => {
  assert.deepEqual(kinds({}), []);
  assert.deepEqual(kinds({ target: false }), ["build"]);
  assert.deepEqual(kinds({ point: { n: "Nevasca" }, steps: [1, 2, 3], obol: {}, empty: ["helm"] }), ["point", "step", "step", "obol", "read"]);
  assert.deepEqual(kinds({ nothing: true, empty: ["helm"] }), ["read"], "não pede para ler duas vezes");
});
test("chefe: com chave enfrenta, sem chave junta, e antes do último nível espera", () => {
  assert.deepEqual(kinds({ boss: boss(1) }), ["lair"]);
  assert.deepEqual(kinds({ boss: boss(4, 5) }), ["key"], "5 costelinhas, e só tem 4");
  const l = AGORA.list({ ...base, boss: boss(0), ev: { ...base.ev, hell: on } }); assert.deepEqual(l.map((x) => [x.kind, x.from]), [["key", "hell"]], "a Maré já está no passo das chaves");
  const low = AGORA.list({ ...base, level: 20, boss: boss(3) }); assert.equal(low[0].later, true);
  assert.deepEqual(kinds({ level: 70, boss: boss(3) }), ["lair"]);
});
test("evento perto passa na frente", () => {
  const near = (m) => ({ on: false, start: m * M, end: (m + 15) * M });
  assert.equal(kinds({ point: {}, ev: { ...base.ev, boss: near(8) } })[0], "boss");
  assert.deepEqual(kinds({ ev: { ...base.ev, boss: near(11), legion: near(6) } }), []);
  assert.deepEqual(kinds({ ev: { ...base.ev, legion: near(4) } }), ["legion"]);
});
test("diário: chaves, taxa, apagar e limpar", () => {
  const w = {}; DIARY.setKeys(w, "lair", 2);
  const a = DIARY.add(w, { boss: "urivar", key: "lair", got: ["A", "A"], at: 1000 }); DIARY.add(w, { boss: "urivar", key: "lair", at: 2000 }); DIARY.add(w, { boss: "urivar", key: "lair", at: 3000 });
  assert.equal(DIARY.have(w, "lair"), 0, "nunca fica negativo"); assert.deepEqual(a.got, ["A"]);
  assert.deepEqual(DIARY.stats(w.hunt), [{ b: "urivar", n: 3, hit: 1, items: { A: 1 }, last: 3000 }]);
  assert.deepEqual(DIARY.spent(w.hunt), { lair: 3 }); assert.deepEqual(DIARY.tries(w.hunt, ["urivar", "duriel"], "A"), { n: 3, hit: 1 });
  DIARY.remove(w, w.hunt[2].id); assert.equal(DIARY.have(w, "lair"), 0, "este não tinha descontado"); DIARY.remove(w, a.id); assert.equal(DIARY.have(w, "lair"), 1); assert.equal(w.hunt.length, 1);
  DIARY.setKeys(w, "moo", 4); assert.equal(DIARY.enough(w, "moo"), false); DIARY.setKeys(w, "moo", 5); assert.equal(DIARY.enough(w, "moo"), true);
  assert.equal(DIARY.rate(1, 3), "1 de 3"); assert.equal(DIARY.rate(1, 40), "1 de 40 (2,5%)"); assert.equal(DIARY.rate(10, 20), "10 de 20 (50%)"); assert.equal(DIARY.rate(0, 0), "");
  assert.equal(new Set([1, 1, 1].map(() => DIARY.add(w, { boss: "x", key: "lair", at: 5 }).id)).size, 3, "códigos diferentes no mesmo instante");
  assert.deepEqual(DIARY.clean({ keys: "x", hunt: { a: 1 } }), { keys: {}, hunt: [] });
});

test("escolha da classe: na frente quando já sei o que a pessoa usa", () => {
  const l = (mech) => require("../web/agora.js").list({ now: 0, target: true, mech, steps: [{ id: 1 }] }).map((x) => x.kind);
  assert.deepEqual(l({ sure: true }), ["step", "mech"]); assert.deepEqual(l(null), ["step"]);
});
