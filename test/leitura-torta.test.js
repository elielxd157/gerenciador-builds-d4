"use strict";
const test = require("node:test"), assert = require("node:assert"), C = require("../web/personagem.js"), cat = require("../web/catalog.json"), ix = C.prepare(cat);
const real = ["equipment", "charms", "seals"].flatMap((f) => require(`./amostras/parser_${f}.json`)).map((c) => C.parseItem(c.input, ix)).filter(Boolean);
const read = (head, power, ...l) => C.parseItem([...head, "Poder do item: " + power, ...l, "Nível necessário: 30"], ix);

test("toda descrição real do jogo é de confiança", () => {
  assert.ok(real.length > 40);
  for (const it of real) assert.equal(C.trust(it, ix), 2, it.orig + " / " + it.type);
  for (const [n, t] of [["CAJADO NODOSO PERSISTENTE DA SABEDORIA", "Cajado Mágico"], ["TOSADORA CAÓTICA", "Espada Rara"], ["ANEL VIGOROSO", "Anel Mágico"], ["MAGIA EQUIPADA", "Varinha Rara"], ["CROCODILIANO CONTORCIDO", "Amuleto Lendário"], ["TÚNICA DE COURO", "Peitoral"]]) {
    const it = read([n, t], 340, "48 de Inteligência"); assert.deepEqual([it.orig, it.type, C.trust(it, ix)], [n, t, 2]);
  }
});
test("leituras tortas de verdade não são de confiança", () => {
  assert.equal(C.trust(read(["ER GÊNESE A", "pECAMINOSA"], 344, "+5 de dano de arma"), ix), 0);
  assert.equal(C.trust(read(["E BO", "Piá Atribut Erardo Nome Query", "Danodcama Amulcto Lendário"], 483, "+4% de chance de acerto crítico"), ix), 0);
  assert.equal(C.trust(read(["CONTORCIDO", "ado peoccama AmuletoLenáário"], 483, "2 de Inteligência"), ix), 1);
  // As que uma versão antiga já tinha guardado
  const kept = (orig, type, cat) => C.trust({ orig, name: orig, type, cat, power: 483, affixes: [] }, ix);
  assert.deepEqual([kept("ER GÊNESE A", "pECAMINOSA", ""), kept("E BO", "Piá Atribut Erardo Nome Query Danodcama Amulcto Lendário", "amulet"), kept("CONTORCIDO", "ado peoccama AmuletoLenáário", "amulet"), kept("ANEL VIGOROSO", "Anel Mágico", "ring")], [0, 0, 1, 2]);
});
test("conserta letra errada do nome e do tipo sem inventar", () => {
  const it = read(["ER CROCODILLANO CONTORCIDO A", "AmuletoLenáário"], 483, "+4% de chance de acerto crítico");
  assert.deepEqual([it.orig, it.type, it.cat, it.rarity], ["CROCODILIANO CONTORCIDO", "Amuleto Lendário", "amulet", "legendary"]);
  assert.equal(read(["GÊNESE", "pECAMINOSA", "Foco Raro"], 344, "+5 de dano de arma").orig, "GÊNESE PECAMINOSA");
  assert.deepEqual(C.tidyWords("XPTOZZ VIGOROSO", ix), { name: "XPTOZZ VIGOROSO", odd: 1, n: 1 }); // palavra desconhecida fica como veio
});
test("leitura ruim da peça que já está anotada não é outra peça", () => {
  const mine = read(["CROCODILIANO CONTORCIDO", "Amuleto Lendário"], 483, "42 de Inteligência", "+4% de chance de acerto crítico", "+17% de velocidade de movimento", "x16% de multiplicador de dano do tipo Eletricidade");
  const a = read(["E BO", "Piá Atribut Erardo Nome Query", "Danodcama Amulcto Lendário"], 483, "+4% de chance de acerto crítico"), b = read(["CONTORCIDO", "ado peoccama AmuletoLenáário"], 483, "2 de Inteligência", "+4,5% de Força");
  assert.ok(C.blurred(mine, a, ix) && C.blurred(mine, b, ix));
  assert.ok(!C.blurred({ ...mine, power: 480 }, b, ix));
  // Dois anéis bons, do mesmo nome e poder, com afixos diferentes, são dois anéis
  assert.ok(!C.blurred(read(["ANEL VIGOROSO", "Anel Mágico"], 330, "+36 da vida máxima"), read(["ANEL VIGOROSO", "Anel Mágico"], 330, "+31 da vida máxima"), ix));
});
test("encantar uma peça de nome fora da lista é mudança, não leitura ruim", () => {
  const z = (...x) => read(["XPTOZZ VIGOROSO", "Anel Raro"], 400, "20 de Inteligência", "+8% de velocidade de ataque", ...x), old = z("+4% de chance de acerto crítico"), now = z("+30 da vida máxima");
  assert.equal(C.trust(now, ix), 1);
  assert.ok(!C.blurred(old, now, ix, true));  // duas leituras iguais: mudou mesmo
  assert.ok(C.blurred(old, now, ix, false));  // não bateram: não dá para saber
});
