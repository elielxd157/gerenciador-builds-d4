"use strict";
const test = require("node:test"), assert = require("node:assert");
require("../web/jornada-dados.js"); const J = globalThis.JORNADA, { seen, learn, flip, flipPart, isDone, rankNow, best, points, key } = require("../web/jornada.js");
const it = (rarity, type = "", o = {}) => ({ name: "x", rarity, type, affixes: [], ...o }), all = (r, t, two) => Object.fromEntries([...["helm", "chest", "gloves", "pants", "boots", "amulet", "ring1", "ring2"].map((s) => [s, it(r, t)]), ["weapon1", it(r, two ? "Cajado " + t : "Varinha " + t)], ...(two ? [] : [["offhand", it(r, t)]])]);
const find = (i) => J.ranks.flatMap((r) => r.l).find((x) => x.i === i);
test("os dados da jornada têm a forma certa", () => {
  assert.equal(J.ranks.length, 9); const ids = J.ranks.flatMap((r) => [r.cap.i, ...r.l.map((x) => x.i)]); assert.equal(new Set(ids).size, ids.length); assert.equal(ids.length, 87);
  for (const x of J.ranks.flatMap((r) => r.l)) { assert.ok(x.t && x.k, x.i); for (const p of x.l || []) assert.ok(typeof p[0] === "string" && (p[1] === undefined || p[1] > 0)); }
});
test("equipamento completo só conta com todos os espaços lidos", () => {
  const who = { cls: 0, gear: all("legendary", "Lendário") };
  assert.deepEqual(seen(["set", "rare"], 1, who), { n: 10, of: 10 }); assert.equal(seen(["set", "ancestral"], 1, who).n, 0);
  delete who.gear.offhand; assert.deepEqual(seen(["set", "rare"], 1, who), { n: 9, of: 10 });
  assert.deepEqual(seen(["set", "ancestral"], 1, { cls: 0, gear: all("unique", "Ancestral Único", true) }), { n: 9, of: 9 });
  delete who.gear.weapon1; const g = seen(["set", "magic"], 1, who); assert.ok(g.n < g.of);
  assert.ok(seen(["set", "magic"], 1, { cls: 2, gear: all("rare", "Raro", true) }).n < 12);
});
test("o que a leitura mostra é marcado sozinho, e o que a pessoa desmarcou não volta", () => {
  const done = new Set(), no = new Set(), who = { cls: 0, gear: all("rare", "Raro"), glyphs: { a: 21, b: 20, c: 33 }, hunt: [{ b: "varshan" }] };
  const got = learn(J, done, no, who, []).map((x) => x.i);
  for (const i of ["EquipmentFullSet_Magic", "EquipmentFullSet_Rare", "Pit_02", "Pit_03", "LairBosses"]) assert.ok(got.includes(i), i);
  assert.ok(!got.includes("EquipmentFullSet_Legendary") && !got.includes("Pit_04")); assert.ok(!isDone(done, find("LairBosses")) && done.has("LairBosses.0") && done.has("Pit_03.1") && !done.has("Pit_03.0"));
  flip(done, no, find("EquipmentFullSet_Rare")); assert.ok(!learn(J, done, no, who, []).length && !done.has("EquipmentFullSet_Rare"));
  who.gear = {}; learn(J, done, no, who, []); assert.ok(done.has("EquipmentFullSet_Magic"));
});
test("item horádrico e bônus de conjunto", () => {
  const ring = it("legendary", "Anel Ancestral Horádrico Lendário", { cat: "ring" }), who = { cls: 0, gear: { ring1: ring } };
  assert.equal(seen(["hora"], 1, who).n, 1); assert.equal(seen(["hora", "jewel"], 1, who).n, 1); assert.equal(seen(["hora", "weapon"], 1, who).n, 0);
  assert.equal(seen(["hora"], 1, { gear: { seal: it("legendary", "Selo Horádrico Lendário", { cat: "seal" }) } }).n, 0);
  assert.equal(seen(["charms", 3], 1, who, [{ n: 3, less: 0, bonus: [{ need: 2, on: true }, { need: 3, on: true }] }]).n, 3); assert.equal(seen(["charms", 3], 1, who, [{ n: 2, less: 0, bonus: [{ need: 2, on: true }, { need: 3, on: false }] }]).n, 2);
});
test("classificação, pontos por pegar e o que fazer primeiro", () => {
  const done = new Set(), no = new Set(), who = { cls: 0, gear: {} }; assert.equal(rankNow(J, done), 0);
  ["Chapter01", "Chapter02"].forEach((i) => done.add(i)); assert.equal(rankNow(J, done), 2);
  assert.equal(points(J, done).h, 3 - 1 + 4 - 2 + 4); assert.equal(points(J, done).e, 6); assert.ok(best(J, done, who, []).every((o) => o.x.h));
  const last = J.ranks[8]; J.ranks.slice(0, 8).forEach((r) => done.add(r.cap.i)); assert.equal(rankNow(J, done), 8);
  last.l.slice(0, 10).forEach((x) => flip(done, no, x)); assert.equal(rankNow(J, done), 9);
  const x = find("Helltide"), d = new Set(), n = new Set(); [0, 1, 2].forEach((i) => flipPart(d, n, key(x, i))); assert.ok(!isDone(d, x)); flipPart(d, n, key(x, 3)); assert.ok(isDone(d, x)); flip(d, n, x); assert.equal(d.size, 0);
});
