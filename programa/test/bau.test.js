"use strict";
const test = require("node:test"), assert = require("node:assert"), S = require("../web/bau.js");
const af = (t) => ({ t, en: "", k: "e", ga: false, ok: false }), it = (cat, name, l, o = {}) => ({ name, orig: name, type: "", rarity: "legendary", cat, power: 800, affixes: l.map(af), sockets: [], ...o });
const A = ["+10% de dano", "+5% de velocidade de ataque", "+900 de vida máxima"];
test("arma só serve se for do tipo que a pessoa usa ou que a build pede", () => {
  const axe = it("weapon", "M", A, { type: "Machado de Duas Mãos Lendário Ancestral" }), wand = it("weapon", "V", A, { type: "Varinha Rara" });
  assert.equal(S.usable(axe, { weapon1: wand }, {}), false); assert.equal(S.usable(it("weapon", "W", A, { type: "Varinha Lendária" }), { weapon1: wand }, {}), true);
  assert.equal(S.usable(axe, {}, { weapon1: it("weapon", "", [], { type: "Machado de Duas Mãos" }) }), true); assert.equal(S.usable(it("helm", "E", A), {}, {}), true);
});
test("diz para quem serve", () => {
  const want = (l) => ({ helm: it("helm", "", l, { rarity: "common" }) }), helm = it("helm", "E", A), now = { gear: {}, want: want(["+20% de dano", "+1.000 de vida máxima"]) }, no = { gear: {}, want: want(["+5 de destreza"]) };
  assert.equal(S.judge(helm, { now }).k, "now"); assert.deepEqual(S.judge(helm, { now: no, mine: [{ name: "B, Fim", want: now.want }] }), { k: "later", t: "Serve para B, Fim" });
  assert.deepEqual(S.judge(helm, { now: no, others: [{ name: "Outro", gear: {}, want: now.want }] }), { k: "other", t: "Serve para Outro" });
  assert.equal(S.judge(helm, { now: no }).k, "sell"); assert.equal(S.judge(helm, { now: no, aspect: "Não venda" }).k, "look");
  const ga = it("helm", "E", A); ga.affixes[0].ga = true; assert.equal(S.judge(ga, { now: no }).k, "look"); assert.equal(S.judge(it("helm", "U", A, { rarity: "unique" }), { now: no }).k, "look"); assert.equal(S.judge(helm, {}).k, "sell");
});
test("a mesma peça não entra duas vezes, e sai quando aparece em outro lugar", () => {
  const l = []; assert.equal(S.put(l, it("helm", "Elmo Um", A), 5), "new"); assert.equal(S.put(l, it("helm", "Elmo Um", A), 9), "same"); assert.equal(l.length, 1); assert.deepEqual([l[0].at, l[0].vi], [5, 9]);
  assert.equal(S.put(l, it("boots", "Bota", ["+12% de velocidade", "+3 de força"])), "new"); assert.equal(S.take(l, it("helm", "Elmo Um", A)).name, "Elmo Um"); assert.equal(l.length, 1); assert.equal(S.take(l, it("helm", "Elmo Um", A)), null);
});
