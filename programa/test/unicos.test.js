"use strict";
const test = require("node:test"), assert = require("node:assert"), U = require("../web/unicos.js"), cat = require("../web/catalog.json"), points = require("../web/pontos-dados.js");
const by = (e) => cat.uniques.find((x) => x.e === e);

test("toda peça das listas existe no catálogo e serve para alguma classe", () => {
  for (const id of [...U.LOOT.bosses.flatMap((b) => b.u), ...U.LOOT.mythic, ...U.LOOT.shared]) { const x = cat.uniques.filter((o) => o.i.includes(id)); assert.equal(x.length, 1, id); assert.ok(x[0].c > 0 && x[0].t && x[0].p, id); }
  for (const b of U.LOOT.bosses) { assert.equal(new Set(b.u).size, b.u.length, b.k); assert.ok((b.one || []).every((i) => b.u.includes(i)), b.k); if (b.lair) assert.ok(points.some((p) => p.id === "lair:" + b.lair), b.k); }
});
test("nenhuma peça está em duas situações ao mesmo tempo", () => {
  const boss = new Set(U.LOOT.bosses.flatMap((b) => b.u));
  for (const i of [...U.LOOT.mythic, ...U.LOOT.shared]) assert.ok(!boss.has(i), i);
  assert.equal(U.LOOT.mythic.length, 13);
});
test("diz de onde vem cada peça", () => {
  assert.deepEqual(U.from(by("Flamescar")).bosses.map((b) => b.k), ["urivar"]);
  assert.equal(U.from(by("Harlequin Crest")).kind, "mythic"); assert.equal(U.from(by("Harlequin Crest")).bosses.length, 11);
  assert.equal(U.from(by("Rakanoth's Wake")).kind, "shared"); assert.equal(U.from(by("The Furnace")).kind, "");
  assert.equal(U.sure(U.boss("varshan"), by("Black River")), false); assert.equal(U.sure(U.boss("varshan"), by("Onyx Soul")), true);
});
test("o chefe com mais peças que faltam vem primeiro; no empate, o de lista menor", () => {
  const r = U.rank([by("Flameweaver"), by("Tal Rasha's Iridescent Loop"), by("Flamescar"), by("Harlequin Crest")], cat.uniques, 0);
  assert.deepEqual(r.map((x) => [x.b.k, x.hits.length]), [["harbinger", 2], ["urivar", 1]]);
  assert.ok(r[1].size > 0 && r[1].size < U.boss("urivar").u.length);
  assert.deepEqual(U.rank([], cat.uniques, 0), []);
});
test("classe e nome corrigidos pelo arquivo do jogo", () => {
  assert.equal(by("Skyhunter").c, 8); assert.equal(by("Flamescar").c, 1);
  assert.equal(by("Esu's Heirloom").p, "Relíquia de Esu"); assert.equal(by("Bucrani's Tread").p, "Botina de Bucrani");
  assert.equal(by("Unsung Ascetic's Wraps").p, "Ataduras do Ascético Anônimo"); assert.ok(!cat.uniques.some((x) => /Unique Druid/.test(x.p + x.e)));
  assert.equal(U.slotOf(by("Onyx Soul")), "offhand"); assert.equal(U.slotOf(by("Flamescar")), "weapon");
});
