"use strict";
const { test } = require("node:test"), assert = require("node:assert");
const X = require("../web/comparar.js");
const af = (t, k = "e") => ({ t, en: "", k, ga: false, ok: false }), it = (name, l, x = {}) => ({ name, en: "", type: "", rarity: "legendary", sockets: [], affixes: l.map((t) => (Array.isArray(t) ? af(...t) : af(t))), ...x });
const HELM = ["8% de redução de recarga", "+100 de Força", "+400 de armadura", "+900 da vida máxima"];
const V = (o) => ({ gear: {}, skills: [], paragon: [], extra: [], ...o });

test("itens: igual, em parte, outra peça e só em uma", () => {
  const a = { helm: it("Aspecto: A", HELM), chest: it("Aspecto: B", HELM), gloves: it("Aspecto: C", HELM), boots: it("Aspecto: D", HELM) };
  const b = { helm: it("Aspecto: A", HELM), chest: it("Aspecto: B", [...HELM.slice(0, 3), "+50 de Vigor"]), gloves: it("Outro", HELM), pants: it("Aspecto: E", HELM) };
  const g = Object.fromEntries(X.gear(a, b).map((r) => [r.slot, r])); assert.deepEqual(Object.fromEntries(Object.entries(g).map(([s, r]) => [s, r.kind])), { helm: "same", chest: "affix", gloves: "other", pants: "only", boots: "only" });
  assert.deepEqual([g.chest.na.map((x) => x.t), g.chest.nb.map((x) => x.t)], [["+900 da vida máxima"], ["+50 de Vigor"]]); assert.equal(g.pants.a, null); assert.equal(g.boots.b, null);
});
test("itens: anéis trocados de lado são os mesmos, e engaste diferente conta", () => {
  const r1 = it("Aspecto: A", HELM), r2 = it("Aspecto: B", ["10% de chance de acerto crítico", "+5% de velocidade de ataque"]);
  assert.deepEqual(X.gear({ ring1: r1, ring2: r2 }, { ring1: r2, ring2: r1 }).map((r) => r.kind), ["same", "same"]);
  assert.equal(X.gear({ helm: it("A", HELM, { sockets: ["Rubi"] }) }, { helm: it("A", HELM, { sockets: ["Safira"] }) })[0].kind, "affix");
});
test("habilidades e excelência", () => {
  const s = (n, r, mods = []) => ({ n, en: "", r, mods }), bd = (n, g, nodes) => ({ n, en: "", g, nodes });
  const d = X.diff(V({ skills: [s("Salto", 5), s("Fúria", 5, ["Berserk"]), s("Grito", 1)], paragon: [{ boards: [bd("Fora", "X", [9])] }, { boards: [bd("Iniciar", "Ira", [1, 2]), bd("Carnificina", "Marechal", [1])] }] }), V({ skills: [s("Fúria", 5, ["Tornado"]), s("Grito", 1), s("Pele", 1)], paragon: [{ boards: [bd("Iniciar", "Ira", [1, 2]), bd("Sangue", "Ciclone", [4, 5, 6])] }] }));
  assert.deepEqual(d.skills.map((x) => [(x.a || x.b).n, x.kind]), [["Salto", "only"], ["Fúria", "affix"], ["Grito", "same"], ["Pele", "only"]]);
  assert.deepEqual(d.boards.map((x) => [(x.a || x.b).n, x.kind]), [["Iniciar", "same"], ["Carnificina", "only"], ["Sangue", "only"]]); assert.deepEqual(d.points, [3, 5]); assert.deepEqual(d.moved, { gear: 0, skills: 3, boards: 2 }); assert.equal(d.fit, null);
});
test("o que a pessoa tem: metade dos afixos serve, único só o certo", () => {
  const want = { helm: it("Aspecto: A", HELM), chest: it("Peito do Rei", ["+400 de armadura"], { rarity: "unique" }), boots: it("Botas do Rei", ["+400 de armadura"], { rarity: "unique" }) }, own = (cat, name, l, x) => it(name, l, { cat, power: 800, ...x });
  const m = X.mine([own("helm", "Elmo", HELM.slice(0, 2)), own("chest", "Peito do Rei", ["+400 de armadura"], { rarity: "unique" }), own("boots", "Botas", ["+400 de armadura"])], want);
  assert.deepEqual(m.ready.map((x) => x.slot).sort(), ["chest", "helm"]); assert.deepEqual(m.hunt.map((x) => x.name), ["Botas do Rei"]); assert.equal(m.all, 3);
  assert.equal(X.mine([own("helm", "Elmo", HELM.slice(0, 1))], want).ready.length, 0, "um afixo só não serve");
});
