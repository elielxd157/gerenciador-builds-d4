"use strict";
const test = require("node:test"), assert = require("node:assert"), C = require("../web/personagem.js"), cat = require("../web/catalog.json"), ix = C.prepare(cat);
const read = (power, ...l) => C.parseItem(["ANEL VIGOROSO", "Anel Raro", "Poder do item: " + power, ...l, "Nível necessário: 30"], ix);
const LIFE = (n) => `+${n} da vida máxima [17 - 22]`, CRIT = (n) => `+${n}% de chance de acerto crítico [3 - 9]%`, KILL = "6 de vida ao matar [4 - 8]", INT = "48 de Inteligência [40 - 50]";
const w = (...t) => ({ name: "", rarity: "common", affixes: t.map((x) => ({ t: x, k: "e" })), sockets: [] });
const want = { ring1: w("+# da vida máxima", "+#% de chance de acerto crítico", "# de Inteligência") };
const worn = read(400, LIFE(20), CRIT(4), KILL), gear = { ring1: worn };

test("guarda a faixa e o número de cada afixo", () => {
  assert.deepEqual(worn.affixes.map((a) => a.r), [[17, 22, 20], [3, 9, 4], [4, 8, 6]]);
  assert.deepEqual(worn.affixes.map((a) => a.t), ["+20 da vida máxima", "+4% de chance de acerto crítico", "6 de vida ao matar"]);
  assert.equal(read(400, "+20 da vida máxima", CRIT(4)).affixes[0].r, undefined);
  // Sem fechar o colchete o "]" pode ter virado número: não vale
  assert.equal(read(400, "+20 da vida máxima [17 - 221", CRIT(4), KILL).affixes.find((a) => /vida máxima/.test(a.t)).r, undefined);
});
test("número abaixo do mínimo é leitura errada, acima do máximo não é", () => {
  const low = read(400, LIFE(2), CRIT(4), KILL), high = read(400, LIFE(27), CRIT(4), KILL);
  assert.equal(low.affixes[0].r, undefined); assert.equal(C.trust(low, ix), 1);
  assert.equal(high.affixes[0].r, undefined); assert.equal(C.trust(high, ix), 2);
});
test("mesmos afixos com números maiores: guardar, nunca vender", () => {
  const good = read(400, LIFE(22), CRIT(9), KILL), a = C.advise(good, gear, want);
  assert.equal(a.kind, "better"); assert.equal(C.rollList(a.by.ups), "+22 da vida máxima (o seu: 20); +9% de chance de acerto crítico (o seu: 4%)");
  assert.equal(C.useful(good, gear, [want]), true);
  const s = C.plan(gear, [good], want)[0]; assert.deepEqual([s.kind, s.item, s.by.ups.length], ["swap", good, 2]);
  assert.ok(!C.goals(gear, [good], want).some((g) => g.kind === "swap")); // meta é chegar mais perto da build
});
test("números menores ou iguais: pode vender", () => {
  for (const it of [read(400, LIFE(18), CRIT(3), KILL), read(400, LIFE(20), CRIT(4), INT.replace("Inteligência", "Força"))]) { assert.equal(C.advise(it, gear, want).kind, "sell"); assert.equal(C.helps(it, gear, [want]), ""); }
  assert.deepEqual(C.plan(gear, [read(400, LIFE(18), CRIT(3), KILL)], want).filter((s) => s.kind === "swap"), []);
});
test("uns sobem e outros descem, ou são outros afixos: manda olhar", () => {
  const mix = read(400, LIFE(22), CRIT(3), KILL), swap = read(400, LIFE(22), INT, KILL), weak = read(300, LIFE(22), CRIT(9), KILL);
  for (const [it, why] of [[mix, "rolls"], [swap, "swap"], [weak, "rolls"]]) { const a = C.advise(it, gear, want); assert.deepEqual([a.kind, a.why], ["look", why]); assert.equal(C.helps(it, gear, [want]), "look"); }
  assert.deepEqual(C.advise(weak, gear, want).by.weak, [300, 400]);
});
test("com dois anéis, compara com o que ele supera", () => {
  const two = { ring1: read(400, LIFE(22), CRIT(8), KILL), ring2: read(400, LIFE(18), CRIT(5), KILL) }, both = { ring1: want.ring1, ring2: want.ring1 };
  const a = C.advise(read(400, LIFE(20), CRIT(6), KILL), two, both); assert.equal(a.kind, "better"); assert.equal(a.worn, two.ring2);
});
test("tipo diferente de número não é comparado", () => {
  const v = (t) => ({ cat: "ring", power: 400, name: "A", rarity: "common", sockets: [], affixes: [{ t, k: "e" }] }), q = { ring1: w("+# da vida máxima") };
  assert.equal(C.advise(v("+30% da vida máxima"), { ring1: v("+200 da vida máxima") }, q).kind, "look");
});
test("aprende a faixa de uma peça antiga só quando as duas leituras batem", () => {
  const old = read(400, "+20 da vida máxima", "+4% de chance de acerto crítico", "6 de vida ao matar"), a = read(400, LIFE(20), CRIT(4), KILL), b = read(400, LIFE(20), "+4% de chance de acerto crítico [3 - 8]%", KILL);
  assert.equal(C.rolls(old, a), 3); assert.equal(C.rolls(old, C.sureRolls(a, b), true), 2);
  assert.deepEqual(old.affixes.map((x) => x.r), [[17, 22, 20], undefined, [4, 8, 6]]);
});
test("repetido só é o que não tem número maior", () => {
  assert.ok(C.noBetter(read(400, LIFE(18), CRIT(4), KILL), worn)); assert.ok(!C.noBetter(read(400, LIFE(21), CRIT(4), KILL), worn));
});
