"use strict";
const test = require("node:test"), assert = require("node:assert"), CODEXSCAN = require("../web/codice-print.js"), cat = require("../web/catalog.json");
const mage = cat.aspects.filter((x) => x.c & 1), got = (...l) => CODEXSCAN.find(l, mage).map((x) => x.e), A = (e) => mage.find((x) => x.e === e);

test("acha os nomes, com ou sem a palavra Aspecto, no masculino ou no feminino", () => {
  assert.deepEqual(got("Aspecto Acelerador"), ["Accelerating"]); assert.deepEqual(got("ASPECTO ACELERADORA 12/16"), ["Accelerating"]);
  assert.deepEqual(got("Aspecto do Duelista"), ["Duelist's"]); assert.deepEqual(got("do Duelista"), ["Duelist's"]);
  assert.deepEqual(got("Aspecto do Duelista Aspecto Acelerador").sort(), ["Accelerating", "Duelist's"], "duas colunas na mesma linha");
  assert.deepEqual(got("Aspecto do Duelisla"), ["Duelist's"], "uma letra trocada");
});
test("não inventa: nome cortado, frase comum e telas sem aspecto", () => {
  assert.deepEqual(got("Aspecto do Duelista de Sangue"), []); assert.deepEqual(got("Aspecto da", "Aspecto", "CÓDICE DO PODER", "Buscar", "Todos os aspectos", "Ofensivo", "Defensivo"), []);
  assert.deepEqual(got("+45 de Inteligência", "Poder do Item: 800", "Equipar", "Luvas Lendárias"), []);
  assert.deepEqual(got(), []);
});
test("acha pelo texto do efeito", () => {
  const x = A("Accelerating"), t = x.d.replace(/#/g, "41"), w = t.split(" "), half = Math.ceil(w.length / 2);
  assert.deepEqual(got(w.slice(0, half).join(" "), w.slice(half).join(" ")), ["Accelerating"], "em duas linhas");
  assert.deepEqual(got(w.slice(0, 4).join(" ")), [], "só o começo não basta");
});
test("todo nome da classe é achado sozinho e nunca vira outro", () => {
  for (let c = 0; c < 8; c++) {
    const l = cat.aspects.filter((x) => x.c & (1 << c)); let miss = 0;
    for (const x of l) { const r = CODEXSCAN.find(["Aspecto " + x.p], l); if (!r.length) miss++; else assert.deepEqual(r.map((y) => y.p), [x.p]); }
    assert.ok(miss <= 4, `classe ${c}: ${miss} sem achar`);
  }
});
