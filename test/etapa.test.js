"use strict";
const test = require("node:test"), assert = require("node:assert"), CHAR = require("../web/personagem.js"), AGORA = require("../web/agora.js");
const SL = ["helm", "chest", "gloves", "pants", "boots", "amulet"], CAT = { helm: "helm", chest: "chest", gloves: "gloves", pants: "pants", boots: "boots", amulet: "amulet" };
const want = (l) => Object.fromEntries(SL.map((s) => [s, { name: "", affixes: l.map((n) => ({ t: "+# de " + n, en: "", k: "e" })) }]));
const item = (s, l) => ({ cat: CAT[s], name: "", power: 800, affixes: l.map((n) => ({ t: "+10 de " + n, en: "", k: "e" })) });
const wear = (l, n = 6) => Object.fromEntries(SL.slice(0, n).map((s) => [s, item(s, l)]));
const A = ["Força", "Vida", "Armadura"], B = ["Chance", "Dano", "Pressa"];
const stages = [{ id: "a", name: "Starter", gear: want(A) }, { id: "b", name: "Midgame", gear: want(B) }, { id: "c", name: "Endgame", gear: want(B) }];
const next = (worn, cur = "a", bag = [], l = stages) => CHAR.nextStage(worn, bag, l, cur);

test("avisa quando os itens combinam mais com uma etapa adiante", () => {
  const s = next(wear(["Chance", "Dano"])); assert.equal(s.id, "b", "empate fica com a mais próxima"); assert.equal(s.why, "fit"); assert.ok(s.pct > s.now + 5); assert.equal(s.from, "Starter");
  assert.equal(next(wear(["Força", "Vida"])), null, "a de agora ainda combina mais");
  assert.equal(next(wear(["Força", "Chance"])), null, "empate não é motivo para trocar");
});
test("conta também o que está no inventário", () => {
  assert.equal(next(wear(["Força"]), "a", SL.map((s) => item(s, B))).id, "b");
});
test("com pouca coisa lida não opina, e nunca sugere voltar", () => {
  assert.equal(next(wear(B, 2)), null); assert.equal(next({}), null);
  assert.equal(next(wear(A), "c"), null); assert.equal(next(wear(B), "zzz"), null);
  assert.equal(next(wear(B), "a", [], [stages[0], { id: "v", name: "Vazia", gear: {} }]), null, "etapa sem equipamento");
});
test("etapa quase completa aponta a seguinte", () => {
  const s = next(wear(A)); assert.equal(s.why, "done"); assert.equal(s.id, "b"); assert.equal(s.now, 100);
});
test("a troca de etapa vem antes de gastar com a etapa antiga", () => {
  const away = { on: false, start: 9e6, end: 9.9e6 }, l = AGORA.list({ now: 0, target: true, stage: { id: "b" }, steps: [1], point: {}, ev: { hell: away, boss: away, legion: away } });
  assert.deepEqual(l.map((x) => x.kind), ["stage", "point", "step"]);
});
