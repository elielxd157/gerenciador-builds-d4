"use strict";
const test = require("node:test"), assert = require("node:assert"), T = require("../web/testar.js");
const af = (t, k = "e") => ({ t, en: "", k, ga: false, ok: false }), it = (cat, name, l, o = {}) => ({ name, type: "", rarity: "legendary", cat, power: 800, affixes: l.map((x) => (typeof x === "string" ? af(x) : x)), sockets: [], ...o });
const row = (r, re) => r.rows.find((x) => re.test(x.t));
test("defesa: soma base e afixos, e diz a diferença", () => {
  const old = it("helm", "A", ["+1.225 de vida máxima", "+300 de resistência a fogo"], { base: "1.000 de armadura" }), neu = it("helm", "A", ["+1.500 de vida máxima", "+100 de resistência a todos os elementos"], { base: "900 de armadura" });
  const r = T.swap({ helm: old }, "helm", neu, { sheet: { armor: 5000 } });
  assert.equal(row(r, /vida máxima/).t, "+275 de vida máxima"); const a = row(r, /armadura/); assert.equal(a.t, "−100 de armadura"); assert.equal(a.then, 4900);
  assert.equal(row(r, /a fogo/).n, -200); assert.equal(row(r, /a gelo/).n, 100); assert.ok(!r.powers.in.length && !r.powers.out.length);
});
test("resistência igual em todos vira uma linha só", () => { const r = T.swap({}, "helm", it("helm", "A", ["+50 de resistência a todos os elementos"])); assert.deepEqual(r.rows.map((x) => x.t), ["+50 de resistência a todos os elementos"]); });
test("linhas iguais viram diferença; as outras, ganho e perda", () => {
  const r = T.swap({ gloves: it("gloves", "A", ["+8,5% de chance de acerto crítico [6 - 9]%", "+3 para Bola de Fogo", af("+40% de dano a inimigos próximos", "t")]) }, "gloves", it("gloves", "B", ["+7% de chance de acerto crítico", "x28% de multiplicador de dano vulnerável"]));
  assert.equal(row(r, /acerto crítico/).t, "−1,5% de chance de acerto crítico"); assert.equal(row(r, /Bola de Fogo/).n, -3); assert.equal(row(r, /multiplicador/).t, "+28% de multiplicador de dano vulnerável"); assert.ok(row(r, /próximos/).temper);
  assert.deepEqual(r.powers, { out: ["A"], in: ["B"] });
});
test("arma de duas mãos tira a mão secundária, menos no Bárbaro", () => {
  const g = { weapon1: it("weapon", "V", [], { type: "Varinha Lendária" }), offhand: it("offhand", "F", ["+10% de dano"]) }, staff = it("weapon", "C", [], { type: "Cajado Lendário" });
  const r = T.swap(g, "weapon1", staff, { cls: 0 }); assert.deepEqual(r.off, ["offhand"]); assert.equal(row(r, /dano/).n, -10);
  assert.deepEqual(T.swap(g, "weapon1", staff, { cls: 2 }).off, []); assert.deepEqual(T.swap({ weapon1: staff }, "offhand", g.offhand, { cls: 0 }).off, ["weapon1"]);
  assert.deepEqual(T.places(staff, 0), ["weapon1"]); assert.equal(T.places(staff, 2).length, 4); assert.deepEqual(T.places({ cat: "ring" }, 0), ["ring1", "ring2"]);
});
test("marca o que a build pede e quanto ela muda", () => {
  const want = { ring1: it("ring", "", ["+7% de chance de acerto crítico", "+20% de dano"]) }; want.ring1.rarity = "common";
  const r = T.swap({ ring1: it("ring", "", ["+20% de dano"], { rarity: "rare" }) }, "ring1", it("ring", "", ["+20% de dano", "+7% de chance de acerto crítico"], { rarity: "rare" }), { want });
  assert.deepEqual([r.fit.was, r.fit.now], [50, 100]); assert.ok(row(r, /crítico/).ask); assert.equal(r.rows.length, 1);
});
test("bônus de conjunto que desliga e qualidade diferente", () => {
  const J = require("../web/conjuntos.js"), s = J.SETS[0], charm = (i) => it("charm", s.m[i], [], { orig: s.m[i], rarity: "set" }), g = { charm1: charm(0), charm2: charm(1) };
  const r = T.swap(g, "charm2", it("charm", "Outro", [])); assert.ok(r.sets.some((x) => !x.on && x.set === s.p && x.need === 2));
  assert.match(T.swap({ helm: it("helm", "", [], { q: 20 }) }, "helm", it("helm", "", [])).notes[0], /qualidade 20 e a nova na 0/);
});
