const test = require("node:test"), assert = require("node:assert"), C = require("../web/curiosidades.js"), POINTS = require("../web/pontos-dados.js"), MAP = require("../web/mapa-dados.js"), cat = require("../web/catalog.json");
const by = (e) => cat.aspects.find((x) => x.e === e), id = (x) => C.drop(x).id, row = (l, s) => l.find((r) => r.slot === s);

test("chance de um aspecto por peça e gasto comparado", () => {
  const x = cat.aspects.find((a) => a.p === "Explosiva"), l = C.rows(0, [id(x)]);
  assert.equal(row(l, "weapon").pool, 39); assert.equal(row(l, "amulet").pool, 98);
  assert.ok(Math.abs(row(l, "weapon").p - 1 / 39) < 1e-9);
  assert.equal(row(l, "boots").p, 0); assert.equal(row(l, "boots").times, Infinity);
  // A mesma chance pela metade do preço ganha
  assert.equal(l[0].slot, "weapon"); assert.ok(l[0].cheap && !row(l, "weapon2").cheap && row(l, "weapon2").likely);
  assert.ok(Math.abs(row(l, "weapon2").times - 2) < 1e-9);
});
test("vários aspectos somam a chance na mesma peça", () => {
  const l = cat.aspects.filter((a) => C.drop(a) && !C.why(a, 0)), one = C.rows(0, [id(l[0])]), two = C.rows(0, l.map(id));
  for (const r of two) assert.ok(r.p >= row(one, r.slot).p && r.p <= 1 + 1e-9);
});
test("cada classe só compra o que usa", () => {
  assert.ok(!C.slotsFor(5).includes("weapon"), "Natispírito só tem arma de duas mãos");
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].filter((c) => C.slotsFor(c).includes("shield")), [4, 6]);
  for (let c = 0; c < 8; c++) for (const r of C.rows(c, [])) assert.ok(r.pool > 20 && r.p === 0 && !r.cheap && !r.likely);
});
test("diz por que um aspecto não entra", () => {
  assert.equal(C.why(by("Juggernaut's"), 2), "none"); assert.equal(C.why(by("Balanced"), 1), "unsure");
  const x = cat.aspects.find((a) => a.p === "Explosiva"); assert.equal(C.why(x, 2), "class"); assert.equal(C.why(x, 0), "");
  const hard = cat.aspects.find((a) => C.min(a) >= 700 && !C.why(a, [0, 1, 2, 3, 4, 5, 6, 7].find((c) => !C.why(a, c)))), cls = [0, 1, 2, 3, 4, 5, 6, 7].find((c) => !C.why(hard, c));
  assert.equal(C.why(hard, cls, 300), "power"); assert.ok(C.rows(cls, [id(hard)], 300).every((r) => r.p === 0)); assert.ok(C.rows(cls, [id(hard)], 900).some((r) => r.p > 0));
});
test("pontos do mapa interativo", () => {
  const n = (c, r) => POINTS.filter((p) => p.c === c && (!r || p.r === r)).length;
  // As contas que o jogo mostra por região
  assert.deepEqual(["fractured", "scosglen", "steppes", "kehjistan", "hawezar"].map((r) => n("altar", r)), [28, 34, 33, 31, 34]);
  assert.equal(n("camp"), 21); assert.equal(n("dgn"), 147); assert.equal(n("lair"), 12);
  assert.equal(new Set(POINTS.map((p) => p.id)).size, POINTS.length);
  for (const p of POINTS) { assert.ok(p.x > 0 && p.x < MAP.w && p.y > 0 && p.y < MAP.h, p.id); assert.ok(p.n || p.c === "altar", p.id); const [a, b, c, d] = MAP.box[p.r]; assert.ok(p.x > a - 60 && p.x < c + 60 && p.y > b - 60 && p.y < d + 60, `${p.id} fora de ${p.r}: ${p.x},${p.y} em ${MAP.box[p.r]}`); }
  assert.equal(POINTS.filter((p) => p.c === "altar" && /Força de Vontade/.test(p.g)).length, 34);
});
